"""
Migracja 0008 (Task 12): `data.orientation` dla Pozycji zapisanych przed Taskiem 12.

Rekordy powstają przez model historyczny ze stanu 0008 — INSERT bez `clean()`, czyli tak, jak
leżą w bazie produkcyjnej zapisane starym kodem.
"""
from importlib import import_module

from django.contrib.auth.models import User
from django.db import connection
from django.db.migrations.executor import MigrationExecutor
from django.test import TestCase

from library.models import Pose, PoseKind

fill = import_module("library.migrations.0008_pose_orientation").fill_orientation

POSE = {"id": "p", "name": "P", "body": {"pitch": 0, "roll": 0, "yaw": 0}, "joints": {}}


class FillOrientationTest(TestCase):
    def setUp(self):
        state = MigrationExecutor(connection).loader.project_state(
            ("library", "0008_pose_orientation")
        )
        self.apps = state.apps
        self.alice = User.objects.create_user("alice", "a@example.com", "haslo")

    def old(self, slug, category, kind=None, **data):
        OldPose = self.apps.get_model("library", "Pose")
        return OldPose.objects.create(
            slug=slug, name=slug, category=category, author_id=self.alice.pk,
            kind_id=PoseKind.objects.get(slug=kind).pk if kind else None,
            data={**POSE, "id": slug, "name": slug, "category": category, **data},
        )

    def orientations(self):
        return {p.slug: (p.orientation, p.data["orientation"]) for p in Pose.objects.all()}

    def test_alias_from_legacy_category(self):
        self.old("s", "sit")
        self.old("d", "dynamic")
        self.old("b", "back")
        fill(self.apps, None)
        self.assertEqual(self.orientations(), {
            "s": ("head-up", "head-up"), "d": ("belly", "belly"), "b": ("back", "back"),
        })

    def test_kind_wins_over_category(self):
        # Review Focus 4: `hu-inface` z `category: belly` poprawiony w adminie kategorią.
        self.old("hu-inface", "belly", kind="head-up")
        fill(self.apps, None)
        self.assertEqual(self.orientations()["hu-inface"], ("head-up", "head-up"))

    def test_existing_data_orientation_kept(self):
        self.old("x", "belly", orientation="side")
        fill(self.apps, None)
        self.assertEqual(self.orientations()["x"], ("side", "side"))

    def test_category_and_updated_untouched(self):
        # Review Focus 4: stary front czyta `category`, a lista „ostatnio zmienione” — `updated`.
        before = self.old("s", "sit")
        fill(self.apps, None)
        after = Pose.objects.get(slug="s")
        self.assertEqual((after.category, after.data["category"]), ("sit", "sit"))
        self.assertEqual(after.updated, before.updated)
