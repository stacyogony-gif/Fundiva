from datetime import datetime, time, timedelta
from pathlib import Path
from io import BytesIO
import tempfile
from unittest.mock import patch

from django.core.files.uploadedfile import SimpleUploadedFile
from django.core import mail
from django.core.management import call_command
from django.test import override_settings
from django.utils import timezone
from PIL import Image
from rest_framework.test import APITestCase

from accounts.models import User

from .models import (
    BookingEvent,
    BookingIssue,
    BookingRequest,
    Category,
    Notification,
    ProviderAvailability,
    ProviderPortfolioItem,
    ProviderProfile,
    ProviderReport,
)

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
        self.assertEqual(response.data["provider_id"], profile.id)
        booking_id = response.data["id"]
        self.assertEqual(response.data["status"], BookingRequest.Status.REQUESTED)
        duplicate = self.client.post(f"/api/providers/{profile.id}/bookings/", {
            "preferred_datetime": preferred.isoformat(),
        }, format="json")
        self.assertEqual(duplicate.status_code, 400)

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
    def test_provider_can_reaccept_declined_booking_if_no_other_active_booking(self):
        profile = ProviderProfile.objects.create(user=self.prov, status=ProviderProfile.Status.VERIFIED)
        declined = BookingRequest.objects.create(
            provider=profile,
            customer=self.cust,
            preferred_datetime=timezone.now() + timedelta(days=2),
            status=BookingRequest.Status.DECLINED,
        )
        self.client.force_authenticate(self.prov)
        accepted = self.client.post(f"/api/providers/me/bookings/{declined.id}/respond/", {
            "action": "accept",
        }, format="json")
        self.assertEqual(accepted.status_code, 200)
        self.assertEqual(accepted.data["status"], BookingRequest.Status.ACCEPTED)

        declined.status = BookingRequest.Status.DECLINED
        declined.save(update_fields=["status"])
        BookingRequest.objects.create(
            provider=profile,
            customer=self.cust,
            preferred_datetime=timezone.now() + timedelta(days=3),
            status=BookingRequest.Status.REQUESTED,
        )
        conflict = self.client.post(f"/api/providers/me/bookings/{declined.id}/respond/", {
            "action": "accept",
        }, format="json")
        self.assertEqual(conflict.status_code, 400)
        declined.refresh_from_db()
        self.assertEqual(declined.status, BookingRequest.Status.DECLINED)

    @override_settings(EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend")
    def test_declining_booking_requires_reason_and_shows_it_to_customer(self):
        profile = ProviderProfile.objects.create(user=self.prov, status=ProviderProfile.Status.VERIFIED)
        booking = BookingRequest.objects.create(
            provider=profile,
            customer=self.cust,
            preferred_datetime=timezone.now() + timedelta(days=2),
        )
        self.client.force_authenticate(self.prov)
        missing_reason = self.client.post(f"/api/providers/me/bookings/{booking.id}/respond/", {
            "action": "decline",
        }, format="json")
        self.assertEqual(missing_reason.status_code, 400)
        self.assertIn("reason", missing_reason.data)

        declined = self.client.post(f"/api/providers/me/bookings/{booking.id}/respond/", {
            "action": "decline",
            "reason": "I’m unavailable at that time.",
        }, format="json")
        self.assertEqual(declined.status_code, 200)
        self.assertEqual(declined.data["decline_reason"], "I’m unavailable at that time.")

        self.client.force_authenticate(self.cust)
        customer_booking = self.client.get("/api/providers/my-bookings/").data[0]
        self.assertEqual(customer_booking["decline_reason"], "I’m unavailable at that time.")
        decline_notification = Notification.objects.get(user=self.cust, booking=booking, title__contains="declined")
        self.assertIn("I’m unavailable at that time.", decline_notification.message)

    @override_settings(EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend")
    def test_booking_contacts_are_hidden_until_accepted(self):
        profile = ProviderProfile.objects.create(user=self.prov, status=ProviderProfile.Status.VERIFIED)
        self.cust.phone = "0712345678"
        self.cust.save(update_fields=["phone"])
        self.prov.phone = "+254712345679"
        self.prov.save(update_fields=["phone"])
        booking = BookingRequest.objects.create(
            provider=profile,
            customer=self.cust,
            preferred_datetime=timezone.now() + timedelta(days=2),
        )

        self.client.force_authenticate(self.prov)
        provider_view = self.client.get("/api/providers/me/bookings/").data[0]
        self.assertEqual(provider_view["customer_phone"], "")
        self.assertEqual(provider_view["provider_phone"], "")

        self.client.force_authenticate(self.cust)
        customer_view = self.client.get("/api/providers/my-bookings/").data[0]
        self.assertEqual(customer_view["customer_phone"], "")
        self.assertEqual(customer_view["provider_phone"], "")

        self.client.force_authenticate(self.prov)
        accepted = self.client.post(
            f"/api/providers/me/bookings/{booking.id}/respond/",
            {"action": "accept"},
            format="json",
        )
        self.assertEqual(accepted.status_code, 200)
        self.assertEqual(accepted.data["customer_phone"], self.cust.phone)
        self.assertEqual(accepted.data["provider_phone"], self.prov.phone)
        self.assertIsNotNone(accepted.data["accepted_at"])
        self.assertEqual(accepted.data["history"][-1]["event_type"], BookingEvent.Type.ACCEPTED)

        self.client.force_authenticate(self.cust)
        customer_view = self.client.get("/api/providers/my-bookings/").data[0]
        self.assertEqual(customer_view["provider_phone"], self.prov.phone)

    def test_provider_sees_exact_start_time_conflicts_without_blocking_acceptance(self):
        profile = ProviderProfile.objects.create(user=self.prov, status=ProviderProfile.Status.VERIFIED)
        preferred = timezone.now() + timedelta(days=2)
        requested = BookingRequest.objects.create(
            provider=profile,
            customer=self.cust,
            preferred_datetime=preferred,
        )
        BookingRequest.objects.create(
            provider=profile,
            customer=make("customer", "conflict@x.co"),
            preferred_datetime=preferred,
            status=BookingRequest.Status.ACCEPTED,
            accepted_at=timezone.now(),
        )

        self.client.force_authenticate(self.prov)
        provider_items = self.client.get("/api/providers/me/bookings/").data
        requested_data = next(item for item in provider_items if item["id"] == requested.id)
        self.assertTrue(requested_data["has_time_conflict"])
        accepted = self.client.post(
            f"/api/providers/me/bookings/{requested.id}/respond/",
            {"action": "accept"},
            format="json",
        )
        self.assertEqual(accepted.status_code, 200)
        self.assertTrue(accepted.data["has_time_conflict"])

        self.client.force_authenticate(self.cust)
        customer_data = self.client.get("/api/providers/my-bookings/").data[0]
        self.assertFalse(customer_data["has_time_conflict"])

    @override_settings(EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend")
    def test_booking_participant_can_cancel_before_appointment(self):
        profile = ProviderProfile.objects.create(user=self.prov, status=ProviderProfile.Status.VERIFIED)
        booking = BookingRequest.objects.create(
            provider=profile,
            customer=self.cust,
            preferred_datetime=timezone.now() + timedelta(days=2),
        )
        self.client.force_authenticate(self.cust)
        cancelled = self.client.post(
            f"/api/providers/bookings/{booking.id}/cancel/",
            {"reason": "Plans changed."},
            format="json",
        )
        self.assertEqual(cancelled.status_code, 200)
        self.assertEqual(cancelled.data["status"], BookingRequest.Status.CANCELLED)
        self.assertEqual(cancelled.data["history"][-1]["event_type"], BookingEvent.Type.CANCELLED)
        self.assertEqual(cancelled.data["history"][-1]["details"], "Plans changed.")
        self.assertEqual(BookingIssue.objects.count(), 0)

        self.client.force_authenticate(self.prov)
        self.assertEqual(self.client.post(
            f"/api/providers/bookings/{booking.id}/cancel/", {}, format="json"
        ).status_code, 400)

        past_booking = BookingRequest.objects.create(
            provider=profile,
            customer=make("customer", "past-cancel@x.co"),
            preferred_datetime=timezone.now() - timedelta(hours=1),
            status=BookingRequest.Status.ACCEPTED,
            accepted_at=timezone.now() - timedelta(days=1),
        )
        self.client.force_authenticate(past_booking.customer)
        rejected = self.client.post(
            f"/api/providers/bookings/{past_booking.id}/cancel/", {}, format="json"
        )
        self.assertEqual(rejected.status_code, 400)
        past_booking.refresh_from_db()
        self.assertEqual(past_booking.status, BookingRequest.Status.ACCEPTED)

        provider_cancelled = BookingRequest.objects.create(
            provider=profile,
            customer=self.cust,
            preferred_datetime=timezone.now() + timedelta(days=3),
            status=BookingRequest.Status.ACCEPTED,
            accepted_at=timezone.now(),
        )
        self.client.force_authenticate(self.prov)
        provider_response = self.client.post(
            f"/api/providers/bookings/{provider_cancelled.id}/cancel/", {}, format="json"
        )
        self.assertEqual(provider_response.status_code, 200)
        self.assertEqual(provider_response.data["status"], BookingRequest.Status.CANCELLED)

    @override_settings(EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend")
    def test_no_show_and_dispute_are_reviewable_and_in_history(self):
        profile = ProviderProfile.objects.create(user=self.prov, status=ProviderProfile.Status.VERIFIED)
        booking = BookingRequest.objects.create(
            provider=profile,
            customer=self.cust,
            preferred_datetime=timezone.now() - timedelta(hours=1),
            status=BookingRequest.Status.ACCEPTED,
            accepted_at=timezone.now() - timedelta(days=1),
        )
        self.client.force_authenticate(self.cust)
        no_show = self.client.post(
            f"/api/providers/bookings/{booking.id}/issues/",
            {"issue_type": "no_show", "details": "The provider did not arrive."},
            format="json",
        )
        self.assertEqual(no_show.status_code, 201)
        self.assertEqual(no_show.data["status"], BookingRequest.Status.NO_SHOW)
        self.assertEqual(no_show.data["issues"][0]["issue_type"], BookingIssue.Type.NO_SHOW)

        future_booking = BookingRequest.objects.create(
            provider=profile,
            customer=make("customer", "future-noshow@x.co"),
            preferred_datetime=timezone.now() + timedelta(days=1),
            status=BookingRequest.Status.ACCEPTED,
            accepted_at=timezone.now(),
        )
        self.client.force_authenticate(future_booking.customer)
        early_report = self.client.post(
            f"/api/providers/bookings/{future_booking.id}/issues/",
            {"issue_type": "no_show", "details": "Too early."},
            format="json",
        )
        self.assertEqual(early_report.status_code, 400)
        self.assertFalse(BookingIssue.objects.filter(booking=future_booking).exists())

        completed_booking = BookingRequest.objects.create(
            provider=profile,
            customer=self.cust,
            preferred_datetime=timezone.now() - timedelta(days=1),
            status=BookingRequest.Status.COMPLETED,
            accepted_at=timezone.now() - timedelta(days=2),
        )
        self.client.force_authenticate(self.cust)
        completed_dispute = self.client.post(
            f"/api/providers/bookings/{completed_booking.id}/issues/",
            {"issue_type": "dispute", "details": "The repair did not last."},
            format="json",
        )
        self.assertEqual(completed_dispute.status_code, 201)
        self.assertEqual(completed_dispute.data["issues"][0]["issue_type"], BookingIssue.Type.DISPUTE)

        self.client.force_authenticate(self.prov)
        dispute = self.client.post(
            f"/api/providers/bookings/{booking.id}/issues/",
            {"issue_type": "dispute", "details": "I attended the appointment."},
            format="json",
        )
        self.assertEqual(dispute.status_code, 201)
        self.assertEqual(len(dispute.data["issues"]), 2)

        self.client.force_authenticate(self.admin)
        pending = self.client.get("/api/providers/admin/booking-issues/")
        self.assertEqual(pending.status_code, 200)
        self.assertEqual(len(pending.data), 3)
        reviewed = self.client.post(
            f"/api/providers/admin/booking-issues/{dispute.data['issues'][1]['id']}/review/",
            {"status": "resolved", "admin_note": "Reviewed both accounts."},
            format="json",
        )
        self.assertEqual(reviewed.status_code, 200)
        self.assertEqual(reviewed.data["status"], BookingIssue.Status.RESOLVED)

        self.client.force_authenticate(self.cust)
        customer_booking = next(
            item for item in self.client.get("/api/providers/my-bookings/").data if item["id"] == booking.id
        )
        self.assertEqual(customer_booking["history"][-1]["event_type"], BookingEvent.Type.ISSUE_RESOLVED)
        self.assertEqual(customer_booking["issues"][1]["admin_note"], "Reviewed both accounts.")

    def test_provider_availability_blocks_requests_outside_configured_hours(self):
        profile = ProviderProfile.objects.create(user=self.prov, status=ProviderProfile.Status.VERIFIED)
        local_date = timezone.localtime(timezone.now() + timedelta(days=5)).date()
        weekday = local_date.weekday()
        self.client.force_authenticate(self.prov)
        saved = self.client.put("/api/providers/me/availability/", [{
            "weekday": weekday,
            "start_time": "09:00",
            "end_time": "17:00",
        }], format="json")
        self.assertEqual(saved.status_code, 200)
        self.assertTrue(saved.data["configured"])
        self.assertEqual(ProviderAvailability.objects.filter(provider=profile).count(), 1)

        self.client.force_authenticate(self.cust)
        outside = timezone.make_aware(
            datetime.combine(local_date, time(8, 0)),
            timezone.get_current_timezone(),
        )
        rejected = self.client.post(f"/api/providers/{profile.id}/bookings/", {
            "preferred_datetime": outside.isoformat(),
        }, format="json")
        self.assertEqual(rejected.status_code, 400)
        self.assertIn("preferred_datetime", rejected.data)
        self.assertEqual(BookingRequest.objects.count(), 0)

        inside = timezone.make_aware(
            datetime.combine(local_date, time(12, 0)),
            timezone.get_current_timezone(),
        )
        accepted = self.client.post(f"/api/providers/{profile.id}/bookings/", {
            "preferred_datetime": inside.isoformat(),
        }, format="json")
        self.assertEqual(accepted.status_code, 201)
        public = self.client.get(f"/api/providers/{profile.id}/availability/")
        self.assertTrue(public.data["configured"])
        self.assertEqual(public.data["slots"][0]["weekday"], weekday)

    @override_settings(EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend")
    def test_reschedule_proposal_requires_other_party_approval(self):
        profile = ProviderProfile.objects.create(user=self.prov, status=ProviderProfile.Status.VERIFIED)
        booking = BookingRequest.objects.create(
            provider=profile,
            customer=self.cust,
            preferred_datetime=timezone.now() + timedelta(days=2),
            status=BookingRequest.Status.ACCEPTED,
            same_day_reminder_sent_at=timezone.now(),
        )
        proposed_time = timezone.now() + timedelta(days=4)
        self.client.force_authenticate(self.cust)
        proposed = self.client.post(f"/api/providers/bookings/{booking.id}/reschedule/", {
            "preferred_datetime": proposed_time.isoformat(),
        }, format="json")
        self.assertEqual(proposed.status_code, 200)
        self.assertEqual(proposed.data["reschedule_proposed_by_id"], self.cust.id)

        own_response = self.client.post(f"/api/providers/bookings/{booking.id}/reschedule/respond/", {
            "action": "accept",
        }, format="json")
        self.assertEqual(own_response.status_code, 400)

        self.client.force_authenticate(self.prov)
        accepted = self.client.post(f"/api/providers/bookings/{booking.id}/reschedule/respond/", {
            "action": "accept",
        }, format="json")
        self.assertEqual(accepted.status_code, 200)
        self.assertIsNone(accepted.data["proposed_datetime"])
        self.assertEqual(
            datetime.fromisoformat(accepted.data["preferred_datetime"]),
            proposed_time,
        )
        booking.refresh_from_db()
        self.assertIsNone(booking.same_day_reminder_sent_at)

    @override_settings(EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend")
    def test_appointment_reminder_command_is_idempotent(self):
        profile = ProviderProfile.objects.create(user=self.prov, status=ProviderProfile.Status.VERIFIED)
        due = BookingRequest.objects.create(
            provider=profile,
            customer=self.cust,
            preferred_datetime=timezone.now() + timedelta(hours=6),
            status=BookingRequest.Status.ACCEPTED,
            same_day_reminder_sent_at=timezone.now(),
        )
        BookingRequest.objects.create(
            provider=profile,
            customer=make("customer", "later@x.co"),
            preferred_datetime=timezone.now() + timedelta(days=2),
            status=BookingRequest.Status.ACCEPTED,
        )
        BookingRequest.objects.create(
            provider=profile,
            customer=make("customer", "requested@x.co"),
            preferred_datetime=timezone.now() + timedelta(hours=5),
            status=BookingRequest.Status.REQUESTED,
        )

        call_command("send_booking_reminders")
        due.refresh_from_db()
        self.assertIsNotNone(due.reminder_sent_at)
        self.assertEqual(Notification.objects.filter(title="Appointment reminder").count(), 2)
        self.assertEqual(len(mail.outbox), 2)
        call_command("send_booking_reminders")
        self.assertEqual(Notification.objects.filter(title="Appointment reminder").count(), 2)
        self.assertEqual(len(mail.outbox), 2)

    @override_settings(EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend")
    def test_appointment_day_reminder_is_sent_once_to_both_participants(self):
        profile = ProviderProfile.objects.create(user=self.prov, status=ProviderProfile.Status.VERIFIED)
        local_now = timezone.make_aware(
            datetime.combine(timezone.localdate(), time(9, 0)),
            timezone.get_current_timezone(),
        )
        booking = BookingRequest.objects.create(
            provider=profile,
            customer=self.cust,
            preferred_datetime=local_now + timedelta(hours=2),
            status=BookingRequest.Status.ACCEPTED,
            reminder_sent_at=local_now,
        )

        with patch(
            "providers.management.commands.send_booking_reminders.timezone.now",
            return_value=local_now,
        ):
            call_command("send_booking_reminders")
            booking.refresh_from_db()
            self.assertIsNotNone(booking.same_day_reminder_sent_at)
            self.assertEqual(Notification.objects.filter(title="Appointment today").count(), 2)
            self.assertEqual(len(mail.outbox), 2)

            call_command("send_booking_reminders")

        self.assertEqual(Notification.objects.filter(title="Appointment today").count(), 2)
        self.assertEqual(len(mail.outbox), 2)

    def test_customer_can_report_provider_for_admin_review(self):
        profile = ProviderProfile.objects.create(user=self.prov, status=ProviderProfile.Status.VERIFIED)
        self.client.force_authenticate(self.cust)
        report = self.client.post(f"/api/providers/{profile.id}/reports/", {
            "reason": ProviderReport.Reason.MISREPRESENTATION,
            "details": "The listed service does not match the work offered.",
        }, format="json")
        self.assertEqual(report.status_code, 201)
        duplicate = self.client.post(f"/api/providers/{profile.id}/reports/", {
            "reason": ProviderReport.Reason.OTHER,
            "details": "Another concern.",
        }, format="json")
        self.assertEqual(duplicate.status_code, 400)

        self.client.force_authenticate(self.admin)
        pending = self.client.get("/api/providers/admin/reports/")
        self.assertEqual(pending.status_code, 200)
        self.assertEqual(pending.data[0]["id"], report.data["id"])
        reviewed = self.client.post(f"/api/providers/admin/reports/{report.data['id']}/review/", {
            "status": ProviderReport.Status.RESOLVED,
            "admin_note": "Reviewed and followed up.",
        }, format="json")
        self.assertEqual(reviewed.status_code, 200)
        self.assertEqual(reviewed.data["status"], ProviderReport.Status.RESOLVED)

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
        customer_notification = Notification.objects.get(user=self.cust, booking_id=booking_id)
        self.assertIn("pending", customer_notification.title.lower())
        self.assertIn("waiting for the provider", customer_notification.message)
        self.assertEqual(mail.outbox[1].to, [self.cust.email])

        self.client.force_authenticate(self.prov)
        self.assertEqual(self.client.get("/api/providers/notifications/").data[0]["id"], provider_notification.id)
        response = self.client.post(
            f"/api/providers/me/bookings/{booking_id}/respond/", {"action": "accept"}, format="json"
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(mail.outbox[2].to, [self.cust.email])

        customer_notification = Notification.objects.get(user=self.cust, booking_id=booking_id, title__contains="accepted")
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
        self.assertTrue(Notification.objects.filter(user=self.cust, title="Booking request pending").exists())
        self.assertEqual(send_mail.call_count, 2)

    @override_settings(EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend")
    def test_customer_can_review_only_completed_booking_once(self):
        profile = ProviderProfile.objects.create(user=self.prov, status=ProviderProfile.Status.VERIFIED)
        self.client.force_authenticate(self.cust)
        preferred = (timezone.now() + timedelta(days=1)).isoformat()
        created = self.client.post(f"/api/providers/{profile.id}/bookings/", {
            "preferred_datetime": preferred,
        }, format="json")
        booking_id = created.data["id"]

        premature = self.client.post(f"/api/providers/my-bookings/{booking_id}/review/", {
            "rating": 5,
            "comment": "Great work.",
        }, format="json")
        self.assertEqual(premature.status_code, 400)

        self.client.force_authenticate(self.prov)
        accepted = self.client.post(f"/api/providers/me/bookings/{booking_id}/respond/", {
            "action": "accept",
        }, format="json")
        self.assertEqual(accepted.data["status"], BookingRequest.Status.ACCEPTED)
        completed = self.client.post(f"/api/providers/me/bookings/{booking_id}/respond/", {
            "action": "complete",
        }, format="json")
        self.assertEqual(completed.data["status"], BookingRequest.Status.COMPLETED)

        self.client.force_authenticate(self.cust)
        review = self.client.post(f"/api/providers/my-bookings/{booking_id}/review/", {
            "rating": 5,
            "comment": "Great work.",
        }, format="json")
        self.assertEqual(review.status_code, 201)
        self.assertEqual(self.client.post(
            f"/api/providers/my-bookings/{booking_id}/review/",
            {"rating": 4, "comment": "Second attempt"},
            format="json",
        ).status_code, 400)
        self.assertTrue(self.client.get("/api/providers/my-bookings/").data[0]["has_review"])

        public = self.client.get(f"/api/providers/{profile.id}/reviews/")
        self.assertEqual(public.status_code, 200)
        self.assertEqual(public.data["count"], 1)
        self.assertEqual(public.data["average_rating"], 5)
        self.assertEqual(public.data["results"][0]["comment"], "Great work.")

    def test_portfolio_crud_and_verified_public_visibility(self):
        profile = ProviderProfile.objects.create(user=self.prov, status=ProviderProfile.Status.VERIFIED)
        self.client.force_authenticate(self.prov)
        response = self.client.post("/api/providers/me/portfolio/", {
            "image": work_image(), "caption": "Kitchen sink repair",
        }, format="multipart")
        self.assertEqual(response.status_code, 201)
        item_id = response.data["id"]
        work = self.client.get("/api/providers/work/")
        self.assertEqual(work.status_code, 200)
        self.assertEqual(work.data["results"][0]["provider_id"], profile.id)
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
