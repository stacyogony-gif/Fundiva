import tempfile

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from rest_framework.test import APITestCase

from accounts.models import User

from .models import Category

PNG = b"\x89PNG\r\n\x1a\n" + b"0" * 20


def make(role, email):
    return User.objects.create_user(email=email, password="x", first_name="T", last_name="U", role=role)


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
