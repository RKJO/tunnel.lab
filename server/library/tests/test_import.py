import json
import tempfile
from pathlib import Path

from django.contrib.auth.models import User
from django.core.management import call_command
from django.test import TestCase

from library.models import Pose
from library.tests.test_validate import POSE_DATA


class ImportPosesTest(TestCase):
    def setUp(self):
        self.alice = User.objects.create_user("alice", "alice@example.com")

    def load_dump(self, items):
        with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False) as fh:
            json.dump(items, fh)
            path = fh.name
        try:
            call_command("import_poses", path, author="alice")
        finally:
            Path(path).unlink()

    def test_imported_pose_is_published(self):
        self.load_dump([POSE_DATA])
        pose = Pose.objects.get(slug="belly-neutral")
        self.assertTrue(pose.published)
        self.assertEqual(pose.author, self.alice)

    def test_round_trip_keeps_zeros(self):
        self.load_dump([POSE_DATA])
        self.assertEqual(Pose.objects.get(slug="belly-neutral").data, POSE_DATA)

    def test_reimport_does_not_duplicate(self):
        self.load_dump([POSE_DATA])
        self.load_dump([POSE_DATA])
        self.assertEqual(Pose.objects.count(), 1)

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
