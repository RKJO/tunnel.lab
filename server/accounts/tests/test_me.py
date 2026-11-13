"""
GET /api/me/ — kształt odpowiedzi i cookie csrftoken.

Front (Task 7) opiera się na tym kształcie i na tym, że to jedyne miejsce
ustawiające `csrftoken`, więc ma to być pokryte testem wprost.
"""
from django.contrib.auth.models import User
from django.test import TestCase


class MeEndpointTest(TestCase):
    def test_anonymous_user(self):
        response = self.client.get("/api/me/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"authenticated": False, "name": None, "role": None})
        self.assertIn("csrftoken", response.cookies)

    def test_authenticated_user(self):
        user = User.objects.create_user("alice", "alice@example.com", first_name="Alice")
        self.client.force_login(user)
        response = self.client.get("/api/me/")
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertTrue(body["authenticated"])
        self.assertEqual(body["name"], "Alice")

    def test_role_in_response(self):
        self.assertIsNone(self.client.get("/api/me/").json()["role"])
        self.client.force_login(User.objects.create_user("bob", "bob@example.com"))
        self.assertEqual(self.client.get("/api/me/").json()["role"], "instructor")
