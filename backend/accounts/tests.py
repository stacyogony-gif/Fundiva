from rest_framework.test import APITestCase

REG = {"email": "a@b.co", "first_name": "Amina", "last_name": "K", "phone": "0712345678",
       "role": "customer", "password": "Str0ng!Pass99"}


class AuthTests(APITestCase):
    def test_register_login_me(self):
        r = self.client.post("/api/auth/register/", REG, format="json")
        self.assertEqual(r.status_code, 201)
        r = self.client.post("/api/auth/login/", {"email": "a@b.co", "password": REG["password"]}, format="json")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data["user"]["role"], "customer")
        self.client.credentials(HTTP_AUTHORIZATION="Bearer " + r.data["access"])
        self.assertEqual(self.client.get("/api/auth/me/").data["email"], "a@b.co")

    def test_cannot_self_register_admin(self):
        r = self.client.post("/api/auth/register/", {**REG, "role": "admin"}, format="json")
        self.assertEqual(r.status_code, 400)

    def test_bad_phone_and_weak_password(self):
        self.assertEqual(self.client.post("/api/auth/register/", {**REG, "phone": "123"}, format="json").status_code, 400)
        self.assertEqual(self.client.post("/api/auth/register/", {**REG, "password": "12345678"}, format="json").status_code, 400)

    def test_me_requires_auth(self):
        self.assertEqual(self.client.get("/api/auth/me/").status_code, 401)
