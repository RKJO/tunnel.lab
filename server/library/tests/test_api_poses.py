from types import SimpleNamespace

from django.contrib.auth.models import User
from django.db import IntegrityError, transaction
from django.test import TestCase

from library.models import Pose
from library.serializers import PoseSerializer
from library.tests.test_validate import POSE_DATA


class PoseApiTest(TestCase):
    def setUp(self):
        self.alice = User.objects.create_user("alice", "alice@example.com", "haslo")
        self.bob = User.objects.create_user("bob", "bob@example.com", "haslo")

    def save(self, name="Sit fly", category="sit", data=None):
        return self.client.post(
            "/api/poses/",
            {"name": name, "category": category, "data": data or POSE_DATA},
            content_type="application/json",
        )

    def test_anonymous_cannot_save(self):
        self.assertEqual(self.save().status_code, 403)

    def test_authenticated_save_returns_slug(self):
        self.client.force_login(self.alice)
        res = self.save()
        self.assertEqual(res.status_code, 201)
        self.assertEqual(res.json()["slug"], "sit-fly")
        self.assertEqual(res.json()["data"]["id"], "sit-fly")

    def test_same_name_overwrites(self):
        self.client.force_login(self.alice)
        self.save()
        self.save(data={**POSE_DATA, "joints": {"elbow": {"bend": 45}}})
        self.assertEqual(Pose.objects.count(), 1)
        self.assertEqual(Pose.objects.get().data["joints"]["elbow"]["bend"], 45)

    def test_same_name_two_authors_two_records(self):
        self.client.force_login(self.alice)
        self.save()
        self.client.force_login(self.bob)
        self.assertEqual(self.save().json()["slug"], "sit-fly-2")
        self.assertEqual(Pose.objects.count(), 2)

    def test_unknown_joint_is_400(self):
        # Kontrola negatywna. Test, który nie potrafi upaść, nie jest testem.
        self.client.force_login(self.alice)
        res = self.save(data={**POSE_DATA, "joints": {"skrzydlo": {"bend": 1}}})
        self.assertEqual(res.status_code, 400)
        self.assertEqual(Pose.objects.count(), 0)

    def test_zeros_survive_round_trip(self):
        self.client.force_login(self.alice)
        res = self.save(data={**POSE_DATA, "body": {"pitch": 0, "roll": 0, "yaw": 0}})
        self.assertEqual(res.json()["data"]["body"], {"pitch": 0, "roll": 0, "yaw": 0})

    def test_anonymous_sees_published_only(self):
        Pose.objects.create(slug="jawna", name="Jawna", category="sit",
                            data=POSE_DATA, author=self.alice, published=True)
        Pose.objects.create(slug="skryta", name="Skryta", category="sit",
                            data=POSE_DATA, author=self.alice, published=False)
        slugs = [p["slug"] for p in self.client.get("/api/poses/").json()]
        self.assertEqual(slugs, ["jawna"])

    def test_instructor_sees_all(self):
        Pose.objects.create(slug="skryta", name="Skryta", category="sit",
                            data=POSE_DATA, author=self.alice)
        self.client.force_login(self.bob)
        self.assertEqual(len(self.client.get("/api/poses/").json()), 1)

    def test_cannot_delete_others_pose(self):
        Pose.objects.create(slug="ala-ma", name="Ala ma", category="sit",
                            data=POSE_DATA, author=self.alice)
        self.client.force_login(self.bob)
        self.assertEqual(self.client.delete("/api/poses/ala-ma/").status_code, 403)
        self.assertEqual(Pose.objects.count(), 1)

    def test_can_delete_own_pose(self):
        Pose.objects.create(slug="ala-ma", name="Ala ma", category="sit",
                            data=POSE_DATA, author=self.alice)
        self.client.force_login(self.alice)
        self.assertEqual(self.client.delete("/api/poses/ala-ma/").status_code, 204)
        self.assertEqual(Pose.objects.count(), 0)

    def test_locked_pose_cannot_be_deleted(self):
        # Blokada z admina: nie usunie jej nikt z aplikacji, także autor i superuser.
        Pose.objects.create(slug="ala-ma", name="Ala ma", category="sit",
                            data=POSE_DATA, author=self.alice, locked=True)
        self.alice.is_superuser = True
        self.alice.save()
        self.client.force_login(self.alice)
        res = self.client.delete("/api/poses/ala-ma/")
        self.assertEqual(res.status_code, 409)
        self.assertTrue(res.json()["locked"])
        self.assertEqual(Pose.objects.count(), 1)

    def test_locked_is_read_only_in_api(self):
        # Zdjąć blokadę można tylko w adminie — PATCH z aplikacji jej nie rusza.
        pose = Pose.objects.create(slug="ala-ma", name="Ala ma", category="sit",
                                   data=POSE_DATA, author=self.alice, locked=True)
        self.client.force_login(self.alice)
        self.client.patch("/api/poses/ala-ma/", {"locked": False}, content_type="application/json")
        pose.refresh_from_db()
        self.assertTrue(pose.locked)
        self.assertTrue(self.client.get("/api/poses/ala-ma/").json()["locked"])


class SlugRaceOwnershipTest(TestCase):
    """
    `unique_slug` gwarantuje wolny slug w chwili SPRAWDZENIA, nie zapisu.
    W oknie między sprawdzeniem a `update_or_create` ktoś inny mógł zająć ten
    sam slug — `create()` ma wtedy dostać IntegrityError, a NIE po cichu
    przepisać cudzy rekord na siebie.
    """

    def setUp(self):
        self.alice = User.objects.create_user("alice", "alice@example.com", "haslo")
        self.bob = User.objects.create_user("bob", "bob@example.com", "haslo")

    def test_race_does_not_reassign_foreign_pose(self):
        Pose.objects.create(slug="sit-fly", name="Sit fly", category="sit",
                            data=POSE_DATA, author=self.alice)

        # Symulujemy przegraną wyścigu: Bob dostaje od `unique_slug` slug,
        # który w międzyczasie zajęła Alice — dokładnie to, co `validate()`
        # normalnie przygotowuje, tylko spóźnione o jedno żądanie.
        serializer = PoseSerializer(context={"request": SimpleNamespace(user=self.bob)})
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                serializer.create({
                    "slug": "sit-fly",
                    "name": "Sit fly",
                    "category": "sit",
                    "data": {**POSE_DATA, "id": "sit-fly"},
                    "author": self.bob,
                })

        # Rekord Alice zostaje NIETKNIĘTY i wciąż jej — żadnej cichej kradzieży.
        pose = Pose.objects.get(slug="sit-fly")
        self.assertEqual(pose.author_id, self.alice.pk)
        self.assertEqual(pose.name, "Sit fly")


class ForeignEditTest(TestCase):
    """
    Obcy nie zmieni cudzej pozycji ani toru — także przez PATCH, nie tylko DELETE.

    `IsAuthorOrReadOnly` pilnuje dziś wszystkich metod naraz, ale test był tylko
    na DELETE: zmiana, która potraktowałaby update osobno, przeszłaby po cichu.
    """

    def setUp(self):
        self.alice = User.objects.create_user("alice", "alice@example.com", "haslo")
        self.bob = User.objects.create_user("bob", "bob@example.com", "haslo")
        Pose.objects.create(slug="ala-ma", name="Ala ma", category="sit",
                            data=POSE_DATA, author=self.alice)
        self.client.force_login(self.bob)

    def test_cannot_patch_others_pose(self):
        res = self.client.patch("/api/poses/ala-ma/", {"name": "Bob ma"},
                                content_type="application/json")
        self.assertEqual(res.status_code, 403)
        self.assertEqual(Pose.objects.get().name, "Ala ma")

    # Kontrola negatywna: autor MOZE zmienic swoja pozycje, wiec 403 wyzej to
    # uprawnienia, a nie zepsuty endpoint.
    def test_author_can_patch_own_pose(self):
        self.client.force_login(self.alice)
        res = self.client.patch("/api/poses/ala-ma/", {"published": False},
                                content_type="application/json")
        self.assertEqual(res.status_code, 200)


class PoseReorderTest(TestCase):
    """Ręczna kolejność w kategorii: zapis w bazie, tylko własne Pozycje (albo superuser)."""

    def setUp(self):
        self.alice = User.objects.create_user("alice", "alice@example.com", "haslo")
        self.bob = User.objects.create_user("bob", "bob@example.com", "haslo")
        self.client.force_login(self.alice)
        for name in ("Alfa", "Beta", "Gamma"):
            self.client.post(
                "/api/poses/",
                {"name": name, "category": "sit", "data": POSE_DATA},
                content_type="application/json",
            )

    def reorder(self, slugs):
        return self.client.post(
            "/api/poses/reorder/", {"slugs": slugs}, content_type="application/json"
        )

    def orders(self):
        return {p["slug"]: p["order"] for p in self.client.get("/api/poses/").json()}

    def test_new_poses_have_no_order(self):
        self.assertEqual(self.orders(), {"alfa": 0, "beta": 0, "gamma": 0})

    def test_reorder_is_stored_and_listed(self):
        res = self.reorder(["gamma", "alfa", "beta"])
        self.assertEqual(res.status_code, 200)
        self.assertEqual(self.orders(), {"gamma": 1, "alfa": 2, "beta": 3})

    def test_plain_save_keeps_order(self):
        # Kontrola negatywna: zapis Pozycji (upsert) nie wolno, żeby kasował ułożenie.
        self.reorder(["gamma", "alfa", "beta"])
        self.client.post(
            "/api/poses/",
            {"name": "Alfa", "category": "sit", "data": POSE_DATA, "order": 9},
            content_type="application/json",
        )
        self.assertEqual(self.orders()["alfa"], 2)

    def test_foreign_pose_rejects_whole_reorder(self):
        self.client.force_login(self.bob)
        res = self.reorder(["gamma", "alfa"])
        self.assertEqual(res.status_code, 403)
        self.assertEqual(self.orders(), {"alfa": 0, "beta": 0, "gamma": 0})

    def test_superuser_may_reorder_foreign_poses(self):
        User.objects.create_superuser("root", "root@example.com", "haslo")
        self.client.login(username="root", password="haslo")
        self.assertEqual(self.reorder(["beta", "alfa"]).status_code, 200)
        self.assertEqual(self.orders()["beta"], 1)

    def test_bad_requests_are_400(self):
        for body in ([], ["alfa", "alfa"], ["alfa", "nie-ma"], "alfa"):
            self.assertEqual(self.reorder(body).status_code, 400, body)

    def test_anonymous_cannot_reorder(self):
        self.client.logout()
        self.assertEqual(self.reorder(["alfa"]).status_code, 403)
