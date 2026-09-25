"""
Migracja 0006 i okno rollbacku.

Rollback = ponowne odpalenie poprzedniego zielonego pipeline'u: STARY kod na
NOWYM schemacie bazy. Stary kod nie zna kolumn orientation/group/code/count ani
tabeli dyscyplin, więc jego INSERT i DELETE muszą przejść bez nich — stąd
`db_default` i M2M bez FK. Modele historyczne ze stanu 0005 robią dokładnie to,
co zrobiłby stary kod (bez `save()`/`clean()` z nowego models.py).
"""

from importlib import import_module

from django.contrib.auth.models import User
from django.db import connection
from django.db.migrations.executor import MigrationExecutor
from django.test import TestCase

from library.models import Discipline, Formation, Pose

seed = import_module("library.migrations.0006_discipline_figure_sequence").seed

POSE = {"id": "p", "name": "P", "category": "sit", "body": {"pitch": 0, "roll": 0, "yaw": 0},
        "joints": {}}
DUO = {"id": "duo", "count": 2, "flyers": [
    {"clipId": "c", "offset": {"x": 0, "z": 0}},
    {"clipId": "c", "offset": {"x": 0, "z": 0}},
]}


def apps_at(migration):
    return MigrationExecutor(connection).loader.project_state(("library", migration)).apps


class RollbackWindowTest(TestCase):
    def setUp(self):
        self.old = apps_at("0005_keys_to_waypoints")
        self.alice = User.objects.create_user("alice", "a@example.com", "haslo")

    def test_old_code_inserts_pose_and_formation_without_new_columns(self):
        OldPose = self.old.get_model("library", "Pose")
        OldFormation = self.old.get_model("library", "Formation")
        OldPose.objects.create(slug="p", name="P", category="sit", data=POSE,
                               author_id=self.alice.pk)
        OldFormation.objects.create(slug="duo", label="Duo", data=DUO, author_id=self.alice.pk)
        # Kontrola: bez `db_default` oba INSERT-y padają na NOT NULL.
        self.assertEqual(Pose.objects.get(slug="p").orientation, "")
        fig = Formation.objects.get(slug="duo")
        self.assertEqual((fig.group, fig.count), ("free", 1))

    def test_old_code_deletes_formation_with_discipline(self):
        fig = Formation.objects.create(slug="duo", label="Duo", data=DUO, author=self.alice)
        fig.disciplines.set([Discipline.objects.get(slug="dynamic")])
        OldFormation = self.old.get_model("library", "Formation")
        OldFormation.objects.filter(slug="duo").delete()
        self.assertFalse(Formation.objects.filter(slug="duo").exists())


class SeedTest(TestCase):
    def test_seed_fills_copies_of_existing_records(self):
        alice = User.objects.create_user("alice", "a@example.com", "haslo")
        new = apps_at("0006_discipline_figure_sequence")
        P = new.get_model("library", "Pose")
        F = new.get_model("library", "Formation")
        P.objects.create(slug="s", name="S", category="sit", data=POSE, author_id=alice.pk)
        P.objects.create(slug="d", name="D", category="dynamic", data=POSE, author_id=alice.pk)
        P.objects.create(slug="x", name="X", category="back",
                         data={**POSE, "orientation": "side"}, author_id=alice.pk)
        F.objects.create(slug="s1", label="S1", author_id=alice.pk,
                         data={**DUO, "code": "S-1", "group": "snake"})
        F.objects.create(slug="q", label="Q", author_id=alice.pk,
                         data={**DUO, "count": 4, "flyers": DUO["flyers"] * 2})
        seed(new, None)
        self.assertEqual(
            dict(Pose.objects.values_list("slug", "orientation")),
            {"s": "head-up", "d": "belly", "x": "side"},
        )
        self.assertEqual(
            {f.slug: (f.group, f.code, f.count) for f in Formation.objects.all()},
            {"s1": ("snake", "S-1", 2), "q": ("free", "", 4)},
        )
        self.assertEqual(Discipline.objects.count(), 4)
