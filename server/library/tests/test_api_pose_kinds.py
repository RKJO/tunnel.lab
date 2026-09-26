"""Kategorie Pozycji z admina (pasek v2, KT1–KT5, KT10)."""
from django.contrib.auth.models import User
from django.db.models import ProtectedError
from django.test import TestCase

from library.models import Pose, PoseKind
from library.tests.test_validate import POSE_DATA


class PoseKindApiTest(TestCase):
    def setUp(self):
        self.alice = User.objects.create_user("alice", "alice@example.com", "haslo")
        self.bob = User.objects.create_user("bob", "bob@example.com", "haslo")
        self.client.force_login(self.alice)

    def save(self, name="Sit fly", category="sit", **extra):
        return self.client.post(
            "/api/poses/",
            {"name": name, "category": category, "data": POSE_DATA, **extra},
            content_type="application/json",
        )

    def test_seeded_kinds_in_order_for_anyone(self):
        self.client.logout()
        res = self.client.get("/api/pose-kinds/")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(
            [k["slug"] for k in res.json()], ["belly", "back", "head-up", "head-down", "door"]
        )
        self.assertEqual(
            res.json()[2],
            {"slug": "head-up", "name": "Head up", "orientation": "head-up", "order": 3},
        )

    def test_kinds_are_read_only(self):
        res = self.client.post(
            "/api/pose-kinds/",
            {"slug": "x", "name": "X", "orientation": "belly"},
            content_type="application/json",
        )
        self.assertEqual(res.status_code, 405)

    def test_kind_mirrors_into_legacy_category(self):
        res = self.save(kind="head-up")
        self.assertEqual(res.status_code, 201)
        body = res.json()
        self.assertEqual(body["kind"], "head-up")
        # Stary front (także main sprzed A1) zna tylko starą listę — `head-up` byłby odrzucony.
        self.assertEqual(body["category"], "sit")
        self.assertEqual(body["data"]["category"], "sit")
        self.assertEqual(Pose.objects.get().orientation, "head-up")

    def test_kind_wins_over_client_category(self):
        body = self.save(category="belly", kind="door").json()
        self.assertEqual((body["kind"], body["category"]), ("door", "door"))

    def test_save_without_kind_keeps_kind(self):
        self.save(kind="back")
        body = self.save(category="back").json()  # stary front: bez `kind`
        self.assertEqual(body["kind"], "back")
        self.assertEqual(Pose.objects.count(), 1)

    def test_old_front_new_pose_has_no_kind(self):
        body = self.save(category="dynamic").json()
        self.assertIsNone(body["kind"])
        # `dynamic` to dyscyplina, nie orientacja (ustalenie 1): lustro to jej odczyt, `belly`.
        self.assertEqual(body["category"], "belly")

    def test_unknown_kind_is_400(self):
        # Kontrola negatywna: nieznany slug nie wchodzi, rekord nie powstaje.
        res = self.save(kind="skrzydlo")
        self.assertEqual(res.status_code, 400)
        self.assertEqual(Pose.objects.count(), 0)

    def test_admin_added_kind_flies_by_its_orientation(self):
        PoseKind.objects.create(slug="knee-fly", name="Knee fly", orientation="head-up", order=9)
        body = self.save(name="Knee Fly", category="belly", kind="knee-fly").json()
        self.assertEqual(body["category"], "sit")
        self.assertEqual(Pose.objects.get(slug=body["slug"]).orientation, "head-up")

    def test_kind_in_use_cannot_be_deleted(self):
        self.save(kind="back")
        with self.assertRaises(ProtectedError):
            PoseKind.objects.get(slug="back").delete()

    def test_copy_keeps_kind(self):
        slug = self.save(kind="head-down").json()["slug"]
        self.client.force_login(self.bob)
        res = self.client.post(f"/api/poses/{slug}/copy/")
        self.assertEqual(res.status_code, 201)
        self.assertEqual(res.json()["kind"], "head-down")
