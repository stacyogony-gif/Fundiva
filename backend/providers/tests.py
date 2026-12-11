from datetime import timedelta
from pathlib import Path
from io import BytesIO
import tempfile
from unittest.mock import patch

from django.core.files.uploadedfile import SimpleUploadedFile
from django.core import mail
from django.test import override_settings
from django.utils import timezone
from PIL import Image
from rest_framework.test import APITestCase

from accounts.models import User

from .models import BookingRequest, Category, Notification, ProviderPortfolioItem, ProviderProfile

PNG = b"\x89PNG\r\n\x1a\n" + b"0" * 20


def make(role, email):
    return User.objects.create_user(email=email, password="x", first_name="T", last_name="U", role=role)


def work_image(name="work.png"):
    image = BytesIO()
    Image.new("RGB", (2, 2), color="teal").save(image, format="PNG")
    return SimpleUploadedFile(name, image.getvalue(), content_type="image/png")


@override_settings(MEDIA_ROOT=tempfile.mkdtemp())
class ProviderTests(APITestCase):
    def setUp(self):
        self.cat = Category.objects.create(name="Plumbing", slug="plumbing")
        self.prov, self.admin, self.cust = make("provider", "p@x.co"), make("admin", "a@x.co"), make("customer", "c@x.co")

    def fill(self):
        self.client.force_authenticate(self.prov)
        doc = SimpleUploadedFile("id.png", PNG, content_type="image/png")
        return self.client.patch("/api/providers/me/", {
            "category": self.cat.id, "county": "Nairobi", "bio": "Fixes pipes", "id_number": "12345678",
            "id_document": doc}, format="multipart")

    def test_submit_requires_complete_profile(self):
        self.client.force_authenticate(self.prov)
        self.assertEqual(self.client.post("/api/providers/me/submit/").status_code, 400)

    def test_profile_fields_can_be_cleared(self):
        self.assertEqual(self.fill().status_code, 200)
        response = self.client.patch("/api/providers/me/", {
            "category": "", "county": "", "bio": "", "starting_price": "", "id_number": "",
        }, format="multipart")
        self.assertEqual(response.status_code, 200)
        self.assertIsNone(response.data["category"])
        self.assertEqual(response.data["county"], "")
        self.assertEqual(response.data["bio"], "")
        self.assertIsNone(response.data["starting_price"])
        self.assertEqual(response.data["id_number"], "")

    def test_other_service_requires_name_and_is_publicly_searchable(self):
        other = Category.objects.get(slug="other")
        self.client.force_authenticate(self.prov)
        incomplete = self.client.patch("/api/providers/me/", {
            "category": other.id,
            "other_service": "",
        }, format="json")
        self.assertEqual(incomplete.status_code, 400)
        self.assertIn("other_service", incomplete.data)

        updated = self.client.patch("/api/providers/me/", {
            "category": other.id,
            "other_service": "Tailoring",
        }, format="json")
        self.assertEqual(updated.status_code, 200)
        self.assertEqual(updated.data["other_service"], "Tailoring")
        profile = ProviderProfile.objects.get(user=self.prov)
        profile.other_service = ""
        profile.save(update_fields=["other_service"])
        self.assertIn("other_service", self.client.post("/api/providers/me/submit/").data)
        profile.other_service = "Tailoring"
        profile.status = ProviderProfile.Status.VERIFIED
        profile.save(update_fields=["other_service", "status"])
        self.client.force_authenticate(None)
        result = self.client.get("/api/providers/?q=tailoring")
        self.assertEqual(result.data["count"], 1)
        self.assertEqual(result.data["results"][0]["other_service"], "Tailoring")

    def test_full_verification_flow(self):
        self.assertEqual(self.fill().status_code, 200)
        self.assertEqual(self.client.get("/api/providers/").data["count"], 0)
        r = self.client.post("/api/providers/me/submit/")
        self.assertEqual(r.data["status"], "pending")
        self.assertEqual(self.client.patch("/api/providers/me/", {"bio": "x"}, format="json").status_code, 400)

        self.client.force_authenticate(self.admin)
        pid = self.client.get("/api/providers/admin/").data[0]["id"]
        self.assertEqual(self.client.post(f"/api/providers/admin/{pid}/review/", {"action": "verify"}).data["status"], "verified")

        self.client.force_authenticate(None)
        res = self.client.get("/api/providers/").data
        self.assertEqual(res["count"], 1)
        self.assertNotIn("id_number", res["results"][0])
        self.assertEqual(self.client.get("/api/providers/?county=Mombasa").data["count"], 0)

    def test_reject_needs_reason_and_allows_resubmit(self):
        self.fill(); self.client.post("/api/providers/me/submit/")
        self.client.force_authenticate(self.admin)
        pid = self.client.get("/api/providers/admin/").data[0]["id"]
        self.assertEqual(self.client.post(f"/api/providers/admin/{pid}/review/", {"action": "reject"}).status_code, 400)
        self.client.post(f"/api/providers/admin/{pid}/review/", {"action": "reject", "reason": "Blurry ID"})
        self.client.force_authenticate(self.prov)
        self.assertEqual(self.client.get("/api/providers/me/").data["rejection_reason"], "Blurry ID")
        self.assertEqual(self.client.post("/api/providers/me/submit/").data["status"], "pending")

    def test_role_guards_and_bad_input(self):
        self.client.force_authenticate(self.cust)
        self.assertEqual(self.client.get("/api/providers/me/").status_code, 403)
        self.assertEqual(self.client.get("/api/providers/admin/").status_code, 403)
        self.client.force_authenticate(self.prov)
        self.assertEqual(self.client.patch("/api/providers/me/", {"id_number": "abc"}, format="json").status_code, 400)
        bad = SimpleUploadedFile("id.exe", b"x")
        self.assertEqual(self.client.patch("/api/providers/me/", {"id_document": bad}, format="multipart").status_code, 400)

    @override_settings(EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend")
    def test_booking_request_customer_provider_flow(self):
        profile = ProviderProfile.objects.create(user=self.prov, status=ProviderProfile.Status.VERIFIED)
        preferred = timezone.now() + timedelta(days=2)
        self.client.force_authenticate(self.cust)
        response = self.client.post(f"/api/providers/{profile.id}/bookings/", {
            "preferred_datetime": preferred.isoformat(),
            "message": "Please fix a leaking kitchen tap.",
        }, format="json")
        self.assertEqual(response.status_code, 201)
        booking_id = response.data["id"]
        self.assertEqual(response.data["status"], BookingRequest.Status.REQUESTED)

        self.assertEqual(self.client.get("/api/providers/my-bookings/").data[0]["id"], booking_id)
        other_provider = make("provider", "other-provider@x.co")
        self.client.force_authenticate(other_provider)
        self.assertEqual(self.client.get("/api/providers/me/bookings/").data, [])
        self.assertEqual(self.client.post(
            f"/api/providers/me/bookings/{booking_id}/respond/", {"action": "accept"}, format="json"
        ).status_code, 404)

        self.client.force_authenticate(self.prov)
        self.assertEqual(self.client.get("/api/providers/me/bookings/").data[0]["customer_name"], "T U")

        accepted = self.client.post(f"/api/providers/me/bookings/{booking_id}/respond/", {
            "action": "accept",
        }, format="json")
        self.assertEqual(accepted.status_code, 200)
        self.assertEqual(accepted.data["status"], BookingRequest.Status.ACCEPTED)
        self.assertEqual(self.client.post(
            f"/api/providers/me/bookings/{booking_id}/respond/", {"action": "decline"}, format="json"
        ).status_code, 400)

        self.client.force_authenticate(self.cust)
        self.assertEqual(self.client.get("/api/providers/my-bookings/").data[0]["status"], "accepted")

    @override_settings(EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend")
    def test_booking_requests_require_verified_provider_and_future_date(self):
        profile = ProviderProfile.objects.create(user=self.prov)
        self.client.force_authenticate(self.cust)
        future = (timezone.now() + timedelta(days=1)).isoformat()
        self.assertEqual(self.client.post(f"/api/providers/{profile.id}/bookings/", {
            "preferred_datetime": future,
        }, format="json").status_code, 404)

        profile.status = ProviderProfile.Status.VERIFIED
        profile.save(update_fields=["status"])
        past = (timezone.now() - timedelta(days=1)).isoformat()
        self.assertEqual(self.client.post(f"/api/providers/{profile.id}/bookings/", {
            "preferred_datetime": past,
        }, format="json").status_code, 400)

        self.client.force_authenticate(self.prov)
        self.assertEqual(self.client.post(f"/api/providers/{profile.id}/bookings/", {
            "preferred_datetime": future,
        }, format="json").status_code, 403)

    @override_settings(EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend")
    def test_booking_notifications_in_app_and_by_email(self):
        profile = ProviderProfile.objects.create(user=self.prov, status=ProviderProfile.Status.VERIFIED)
        preferred = timezone.now() + timedelta(days=2)
        self.client.force_authenticate(self.cust)
        created = self.client.post(f"/api/providers/{profile.id}/bookings/", {
            "preferred_datetime": preferred.isoformat(),
            "message": "Please call before arriving.",
        }, format="json")
        self.assertEqual(created.status_code, 201)
        booking_id = created.data["id"]
        provider_notification = Notification.objects.get(user=self.prov)
        self.assertFalse(provider_notification.is_read)
        self.assertIn("New booking request", provider_notification.title)
        self.assertEqual(mail.outbox[0].to, [self.prov.email])

        self.client.force_authenticate(self.prov)
        self.assertEqual(self.client.get("/api/providers/notifications/").data[0]["id"], provider_notification.id)
        response = self.client.post(
            f"/api/providers/me/bookings/{booking_id}/respond/", {"action": "accept"}, format="json"
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(mail.outbox[1].to, [self.cust.email])

        customer_notification = Notification.objects.get(user=self.cust)
        self.client.force_authenticate(self.cust)
        marked = self.client.post(f"/api/providers/notifications/{customer_notification.id}/read/")
        self.assertEqual(marked.status_code, 200)
        self.assertTrue(marked.data["is_read"])

    @patch("providers.notifications.send_mail", side_effect=OSError("SMTP unavailable"))
    def test_booking_email_failure_does_not_block_request(self, send_mail):
        profile = ProviderProfile.objects.create(user=self.prov, status=ProviderProfile.Status.VERIFIED)
        self.client.force_authenticate(self.cust)
        preferred = (timezone.now() + timedelta(days=1)).isoformat()

        with self.assertLogs("providers.notifications", level="ERROR"):
            response = self.client.post(f"/api/providers/{profile.id}/bookings/", {
                "preferred_datetime": preferred,
            }, format="json")

        self.assertEqual(response.status_code, 201)
        self.assertTrue(Notification.objects.filter(user=self.prov).exists())
        send_mail.assert_called_once()

    def test_portfolio_crud_and_verified_public_visibility(self):
        profile = ProviderProfile.objects.create(user=self.prov, status=ProviderProfile.Status.VERIFIED)
        self.client.force_authenticate(self.prov)
        response = self.client.post("/api/providers/me/portfolio/", {
            "image": work_image(), "caption": "Kitchen sink repair",
        }, format="multipart")
        self.assertEqual(response.status_code, 201)
        item_id = response.data["id"]
        stored_image_path = Path(ProviderPortfolioItem.objects.get(pk=item_id).image.path)
        self.assertTrue(stored_image_path.exists())
        self.assertEqual(self.client.get("/api/providers/me/portfolio/").data[0]["caption"], "Kitchen sink repair")

        updated = self.client.patch(f"/api/providers/me/portfolio/{item_id}/", {
            "caption": "Completed sink repair",
        }, format="json")
        self.assertEqual(updated.status_code, 200)
        self.assertEqual(updated.data["caption"], "Completed sink repair")

        self.client.force_authenticate(None)
        public = self.client.get(f"/api/providers/{profile.id}/portfolio/")
        self.assertEqual(public.status_code, 200)
        self.assertEqual(public.data[0]["caption"], "Completed sink repair")

        self.client.force_authenticate(self.prov)
        self.assertEqual(self.client.delete(f"/api/providers/me/portfolio/{item_id}/").status_code, 204)
        self.assertEqual(self.client.get("/api/providers/me/portfolio/").data, [])
        self.assertFalse(ProviderPortfolioItem.objects.filter(pk=item_id).exists())
        self.assertFalse(stored_image_path.exists())

    def test_portfolio_is_owner_only_and_not_public_until_verified(self):
        profile = ProviderProfile.objects.create(user=self.prov)
        self.client.force_authenticate(self.prov)
        created = self.client.post("/api/providers/me/portfolio/", {
            "image": work_image(), "caption": "Work sample",
        }, format="multipart")
        self.assertEqual(created.status_code, 201)
        item_id = created.data["id"]
        self.assertEqual(self.client.get(f"/api/providers/{profile.id}/portfolio/").data, [])

        other_provider = make("provider", "other@x.co")
        self.client.force_authenticate(other_provider)
        self.assertEqual(self.client.patch(
            f"/api/providers/me/portfolio/{item_id}/", {"caption": "Taken over"}, format="json"
        ).status_code, 404)
        self.assertEqual(self.client.delete(f"/api/providers/me/portfolio/{item_id}/").status_code, 404)

        self.client.force_authenticate(self.cust)
        self.assertEqual(self.client.get("/api/providers/me/portfolio/").status_code, 403)

    def test_portfolio_rejects_non_image_uploads(self):
        self.client.force_authenticate(self.prov)
        response = self.client.post("/api/providers/me/portfolio/", {
            "image": SimpleUploadedFile("not-an-image.png", b"not an image", content_type="image/png"),
        }, format="multipart")
        self.assertEqual(response.status_code, 400)
