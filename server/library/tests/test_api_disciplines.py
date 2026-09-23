from django.contrib.auth.models import User
from django.test import TestCase


class DisciplineApiTest(TestCase):
    def test_seeded_disciplines_in_order(self):
        res = self.client.get("/api/disciplines/")
        self.assertEqual(res.status_code, 200)
        self.assertEqual([d["slug"] for d in res.json()], ["static", "dynamic", "fs", "vfs"])

    def test_disciplines_are_read_only(self):
        User.objects.create_user("alice", "a@example.com", "haslo")
        self.client.login(username="alice", password="haslo")
        res = self.client.post("/api/disciplines/", {"slug": "x", "name": "X"},
                               content_type="application/json")
        self.assertEqual(res.status_code, 405)
