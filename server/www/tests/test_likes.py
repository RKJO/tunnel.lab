"""Polubienia kart „Zobacz w 3D” — `POST /api/likes/` (anonimowy licznik przy rekordzie)."""
from unittest import mock

from django.contrib.auth.models import User
from django.core.cache import cache
from django.test import TestCase

from library.models import Clip, Formation, Pose, Sequence
from library.tests.test_validate import CLIP_DATA, FORMATION_DATA, POSE_DATA
from www.models import Like

URL = "/api/likes/"


class LikeApiTests(TestCase):
    def setUp(self):
        cache.clear()
        alice = User.objects.create_user("alice", password="x")
        Pose.objects.create(
            slug="a", name="A", category="belly", data=POSE_DATA, author=alice, published=True
        )
        Pose.objects.create(
            slug="draft", name="Draft", category="belly", data=POSE_DATA, author=alice
        )
        Clip.objects.create(slug="c", label="C", data=CLIP_DATA, author=alice, published=True)
        Formation.objects.create(
            slug="f", label="F", data=FORMATION_DATA, author=alice, published=True
        )
        Sequence.objects.create(
            slug="s", label="S", data={"count": 1, "steps": [{"figure": "f"}]}, author=alice,
            published=True,
        )

    def post(self, target, liked=True):
        return self.client.post(
            URL, {"target": target, "liked": liked}, content_type="application/json"
        )

    def count(self, target):
        return Like.objects.get(target=target).count

    def test_polubienie_i_cofniecie(self):
        self.assertEqual(self.post("pose:a").json(), {"count": 1})
        self.assertEqual(self.post("pose:a").json(), {"count": 2})
        self.assertEqual(self.post("pose:a", liked=False).json(), {"count": 1})
        self.assertEqual(self.count("pose:a"), 1)

    def test_cztery_typy_rekordow(self):
        for target in ("pose:a", "track:c", "figure:f", "sequence:s"):
            with self.subTest(target=target):
                self.assertEqual(self.post(target).status_code, 200)
                self.assertEqual(self.count(target), 1)

    def test_cofniecie_nie_schodzi_ponizej_zera(self):
        self.assertEqual(self.post("pose:a", liked=False).json(), {"count": 0})
        self.post("pose:a")
        self.post("pose:a", liked=False)
        self.assertEqual(self.post("pose:a", liked=False).json(), {"count": 0})

    def test_nieznany_cel_400(self):
        for target in ("pose:nope", "pose:draft", "pose", "pose:", ":a", "article:a", "track:a"):
            with self.subTest(target=target):
                self.assertEqual(self.post(target).status_code, 400)
        self.assertEqual(Like.objects.count(), 0)

    def test_zly_ladunek_400(self):
        for body in (
            {}, {"target": "pose:a"}, {"liked": True}, {"target": "", "liked": True},
            {"target": "pose:a", "liked": "może"},
            {"target": ["pose:a"], "liked": True}, [],
        ):
            with self.subTest(body=body):
                response = self.client.post(URL, body, content_type="application/json")
                self.assertEqual(response.status_code, 400)
        self.assertEqual(Like.objects.count(), 0)

    def test_limit_na_adres_429(self):
        with mock.patch("www.api.LIKE_LIMIT", 3):
            for _ in range(3):
                self.assertEqual(self.post("pose:a").status_code, 200)
            self.assertEqual(self.post("pose:a").status_code, 429)
        self.assertEqual(self.count("pose:a"), 3)

    def test_bez_ciasteczek_i_tylko_post(self):
        self.assertFalse(self.post("pose:a").cookies)
        self.assertEqual(self.client.get(URL).status_code, 405)
