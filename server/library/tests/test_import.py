import json
import tempfile
from pathlib import Path

from django.contrib.auth.models import User
from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import TestCase

from library.models import Clip, Pose
from library.tests.test_validate import POSE_DATA


class ImportPosesTest(TestCase):
    def setUp(self):
        self.alice = User.objects.create_user("alice", "alice@example.com")

    def load_dump(self, items, *flags):
        with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False) as fh:
            json.dump(items, fh)
            path = fh.name
        try:
            call_command("import_poses", path, *flags, author="alice")
        finally:
            Path(path).unlink()

    def test_imported_pose_is_published(self):
        self.load_dump([POSE_DATA])
        pose = Pose.objects.get(slug="belly-neutral")
        self.assertTrue(pose.published)
        self.assertEqual(pose.author, self.alice)

    def test_round_trip_keeps_zeros(self):
        self.load_dump([POSE_DATA])
        self.assertEqual(Pose.objects.get(slug="belly-neutral").data,
                         {**POSE_DATA, "orientation": "belly"})

    def test_reimport_does_not_duplicate(self):
        self.load_dump([POSE_DATA])
        self.load_dump([POSE_DATA])
        self.assertEqual(Pose.objects.count(), 1)

    def test_if_empty_skips_filled_library(self):
        # Wdrożenie importuje z `--if-empty`: Pozycja usunięta w aplikacji nie wraca z katalogu.
        self.load_dump([POSE_DATA])
        Pose.objects.get(slug="belly-neutral").delete()
        Pose.objects.create(slug="inna", name="Inna", category="sit", data=POSE_DATA,
                            author=self.alice)
        self.load_dump([POSE_DATA], "--if-empty")
        self.assertFalse(Pose.objects.filter(slug="belly-neutral").exists())

    def test_if_empty_imports_into_empty_library(self):
        self.load_dump([POSE_DATA], "--if-empty")
        self.assertTrue(Pose.objects.filter(slug="belly-neutral").exists())

    def test_unknown_joint_aborts_import(self):
        # Kontrola negatywna: zły zrzut nie ma prawa po cichu wejść do bazy.
        from django.core.exceptions import ValidationError

        with self.assertRaises(ValidationError):
            self.load_dump([{**POSE_DATA, "joints": {"skrzydlo": {"bend": 1}}}])
        self.assertEqual(Pose.objects.count(), 0)

    def test_bad_item_rolls_back_good_ones(self):
        # Zrzut wchodzi w całości albo wcale. Jeśli jeden element zawiera błąd,
        # ani on ani wcześniejsze nie powinny zostać w bazie.
        from django.core.exceptions import ValidationError

        with self.assertRaises(ValidationError):
            self.load_dump([
                POSE_DATA,  # poprawna pozycja
                {**POSE_DATA, "joints": {"skrzydlo": {"bend": 1}}}  # zła
            ])
        self.assertEqual(Pose.objects.count(), 0)  # żaden nie przetrwał


class ImportForeignSlugTest(TestCase):
    def test_import_does_not_steal_someone_elses_pose(self):
        # Ta sama klasa błędu, którą zamyka PoseSerializer.create: slug zajęty
        # przez cudzy rekord ma być głośnym IntegrityError, nie cichą zmianą
        # właściciela. Przed poprawką (author w defaults) import przepisywał
        # rekord Boba na Alice bez słowa.
        from django.db import IntegrityError

        bob = User.objects.create_user("bob", "bob@example.com")
        Pose.objects.create(
            slug=POSE_DATA["id"], name=POSE_DATA["name"],
            category=POSE_DATA["category"], data=POSE_DATA, author=bob,
        )
        User.objects.create_user("alice", "alice@example.com")
        with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False) as fh:
            json.dump([POSE_DATA], fh)
            path = fh.name
        try:
            with self.assertRaises(IntegrityError):
                call_command("import_poses", path, author="alice")
        finally:
            Path(path).unlink()
        self.assertEqual(Pose.objects.get(slug=POSE_DATA["id"]).author, bob)

    def test_reimport_own_pose_updates_in_place(self):
        # Kontrola pozytywna: własny slug nadal się aktualizuje, bez duplikatu.
        alice = User.objects.create_user("alice", "alice@example.com")
        Pose.objects.create(
            slug=POSE_DATA["id"], name=POSE_DATA["name"],
            category=POSE_DATA["category"], data=POSE_DATA, author=alice,
        )
        with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False) as fh:
            json.dump([POSE_DATA], fh)
            path = fh.name
        try:
            call_command("import_poses", path, author="alice")
        finally:
            Path(path).unlink()
        self.assertEqual(Pose.objects.count(), 1)
        self.assertEqual(Pose.objects.get(slug=POSE_DATA["id"]).author, alice)


class ImportUnknownAuthorTest(TestCase):
    def test_unknown_author_is_a_command_error(self):
        from django.core.management import call_command
        from django.core.management.base import CommandError

        # Prawdziwy plik: bez niego CommandError rzuca argparse (brak argumentu),
        # a nie kod pod testem — test przechodzilby, nie mierzac niczego.
        with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False) as f:
            json.dump([], f)
        with self.assertRaisesMessage(CommandError, "nie-ma-takiego"):
            call_command("import_poses", f.name, "--author", "nie-ma-takiego")


class ImportDraftTest(TestCase):
    """`--draft`: a video sketch comes in unpublished, under a new slug, never over a taken one."""

    DRAFT = {**POSE_DATA, "id": "belly-neutral-wideo-W_gkJxJ_eFM",
             "meta": {"source": {"video": "youtube:W_gkJxJ_eFM", "t": [4, 45]}}}

    def setUp(self):
        User.objects.create_user("alice", "alice@example.com")

    def load(self, items, command="import_poses"):
        with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False) as fh:
            json.dump(items, fh)
        try:
            call_command(command, fh.name, "--draft", author="alice")
        finally:
            Path(fh.name).unlink()

    def test_draft_import_is_unpublished(self):
        self.load([self.DRAFT])
        pose = Pose.objects.get(slug=self.DRAFT["id"])
        self.assertFalse(pose.published)
        self.assertFalse(pose.locked)
        self.assertEqual(pose.data["meta"], self.DRAFT["meta"])

    def test_draft_refuses_existing_slug(self):
        self.load([self.DRAFT])
        with self.assertRaisesMessage(CommandError, "draft exists"):
            self.load([{**self.DRAFT, "id": "belly-neutral-wideo-other"}, self.DRAFT])
        self.assertEqual(Pose.objects.count(), 1)

    def test_draft_refuses_duplicate_or_missing_id_in_one_file(self):
        with self.assertRaisesMessage(CommandError, "twice"):
            self.load([self.DRAFT, self.DRAFT])
        with self.assertRaisesMessage(CommandError, "-wideo-"):
            self.load([{k: v for k, v in self.DRAFT.items() if k != "id"}])
        self.assertEqual(Pose.objects.count(), 0)

    def test_draft_requires_wideo_suffix(self):
        with self.assertRaisesMessage(CommandError, "-wideo-"):
            self.load([POSE_DATA])
        self.assertEqual(Pose.objects.count(), 0)

    def test_draft_clip_is_unpublished_and_may_point_at_draft_pose(self):
        self.load([self.DRAFT])
        waypoint = {"t": 0, "at": {"x": 0, "y": 1.2, "z": 0}, "poseId": self.DRAFT["id"]}
        clip = {"id": "carving-wideo-W_gkJxJ_eFM", "label": "Carving (wideo)",
                "waypoints": [waypoint],
                "meta": {"source": {"video": "youtube:W_gkJxJ_eFM"}}}
        self.load([clip], "import_clips")
        self.assertFalse(Clip.objects.get(slug=clip["id"]).published)
        with self.assertRaisesMessage(CommandError, "draft exists"):
            self.load([clip], "import_clips")
