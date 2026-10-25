import json
import tempfile
from pathlib import Path

from django.contrib.auth.models import User
from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import TestCase

from library.models import Clip, Pose
from library.tests.test_validate import CLIP_DATA, POSE_DATA


def dump(items):
    with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False) as fh:
        json.dump(items, fh)
        return fh.name


CLIP_ITEM = {**CLIP_DATA, "id": "solo-speed", "label": "Solo Speed"}


class ImportClipsTest(TestCase):
    def setUp(self):
        self.alice = User.objects.create_user("alice", "alice@example.com")

    def load(self, items, author="alice"):
        path = dump(items)
        try:
            call_command("import_clips", path, author=author)
        finally:
            Path(path).unlink()

    def test_imported_clip_is_published_with_author(self):
        self.load([CLIP_ITEM])
        clip = Clip.objects.get(slug="solo-speed")
        self.assertTrue(clip.published)
        self.assertEqual(clip.author, self.alice)
        self.assertEqual(clip.data["waypoints"], CLIP_ITEM["waypoints"])

    def test_unknown_pose_reference_aborts_import(self):
        # Kontrola negatywna: martwe odniesienie wywalaloby sie dopiero
        # u tego, kto wczyta tor w przegladarce.
        broken = {
            **CLIP_ITEM,
            "waypoints": [{**CLIP_ITEM["waypoints"][0], "poseId": "nie-ma-takiej"}],
        }
        with self.assertRaisesMessage(CommandError, "nie-ma-takiej"):
            self.load([broken])
        self.assertEqual(Clip.objects.count(), 0)

    def test_known_pose_reference_passes(self):
        # Kontrola pozytywna do testu wyzej. Pozycja opublikowana jak z import_poses — import
        # publikuje Tor, a ten wymaga opublikowanych Pozycji.
        Pose.objects.create(slug=POSE_DATA["id"], name=POSE_DATA["name"],
                            category=POSE_DATA["category"], data=POSE_DATA,
                            author=self.alice, published=True)
        ok = {
            **CLIP_ITEM,
            "waypoints": [{**CLIP_ITEM["waypoints"][0], "poseId": POSE_DATA["id"]}],
        }
        self.load([ok])
        self.assertEqual(Clip.objects.count(), 1)

    def test_import_does_not_steal_someone_elses_clip(self):
        # Ta sama zasada co w import_poses: cudzy slug to glosny blad,
        # nie cicha zmiana wlasciciela.
        from django.db import IntegrityError

        bob = User.objects.create_user("bob", "bob@example.com")
        Clip.objects.create(slug="solo-speed", label="Solo Speed",
                            data=CLIP_ITEM, author=bob)
        with self.assertRaises(IntegrityError):
            self.load([CLIP_ITEM])
        self.assertEqual(Clip.objects.get(slug="solo-speed").author, bob)
