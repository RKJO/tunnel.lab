"""Zapis orientacji Pozycji (Task 12): `data.orientation` zawsze, `category` jako lustro."""
import json
import tempfile
from pathlib import Path

from django.contrib.auth.models import User
from django.core.management import call_command
from django.test import TestCase

from library.models import Pose, PoseKind
from library.tests.test_validate import POSE_DATA


class PoseOrientationApiTest(TestCase):
    def setUp(self):
        self.alice = User.objects.create_user("alice", "alice@example.com", "haslo")
        self.client.force_login(self.alice)

    def save(self, name="Sit fly", **fields):
        # POSE_DATA to dane starego frontu: `category: belly`, bez `orientation`.
        payload = {"name": name, "data": POSE_DATA, **fields}
        return self.client.post("/api/poses/", payload, content_type="application/json")

    def test_new_front_orientation_lands_in_data_and_column(self):
        res = self.save(kind="head-up", data={**POSE_DATA, "orientation": "head-up"})
        self.assertEqual(res.status_code, 201)
        body = res.json()
        self.assertEqual(body["data"]["orientation"], "head-up")
        self.assertEqual((body["category"], body["data"]["category"]), ("sit", "sit"))
        self.assertEqual(Pose.objects.get().orientation, "head-up")

    def test_category_is_optional(self):
        res = self.save(kind="back", data={**POSE_DATA, "orientation": "back"})
        self.assertEqual(res.status_code, 201)
        self.assertEqual(res.json()["category"], "back")

    def test_old_front_payload_gets_orientation_from_kind(self):
        # Review Focus 1: v3 wysyła `kind` i `category`, a `data` bez `orientation`.
        body = self.save(category="belly", kind="head-down").json()
        self.assertEqual(body["data"]["orientation"], "head-down")
        self.assertEqual(body["category"], "head-down")

    def test_pending_copy_without_kind_uses_category_alias(self):
        # Review Focus 2: kopia awaryjna sprzed Taska 12 — tylko `category`.
        body = self.save(category="sit", data={**POSE_DATA, "category": "sit"}).json()
        self.assertEqual(body["data"]["orientation"], "head-up")
        self.assertEqual(body["category"], "sit")

    def test_data_orientation_wins_over_category_without_kind(self):
        body = self.save(category="belly", data={**POSE_DATA, "orientation": "back"}).json()
        self.assertEqual((body["category"], body["data"]["orientation"]), ("back", "back"))

    def test_kind_wins_over_data_orientation(self):
        body = self.save(kind="door", data={**POSE_DATA, "orientation": "belly"}).json()
        self.assertEqual(body["data"]["orientation"], "door")

    def test_no_orientation_anywhere_is_400(self):
        # Kontrola negatywna: bez `kind`, `category` i `data.orientation` rekord nie powstaje.
        data = {k: v for k, v in POSE_DATA.items() if k != "category"}
        res = self.save(data=data)
        self.assertEqual(res.status_code, 400)
        self.assertEqual(Pose.objects.count(), 0)

    def test_non_object_data_is_400_not_500(self):
        res = self.save(data=["nie", "obiekt"])
        self.assertEqual(res.status_code, 400)

    def test_non_string_orientation_is_400_not_500(self):
        res = self.save(data={**POSE_DATA, "orientation": ["belly"]})
        self.assertEqual(res.status_code, 400)
        self.assertEqual(Pose.objects.count(), 0)

    def test_side_kind_mirrors_to_belly(self):
        # Review Focus 5: `side` wraca do kategorii (Task 12), stary front czyta `belly`.
        PoseKind.objects.create(slug="sideways", name="Sideways", orientation="side", order=9)
        body = self.save(name="Side fly", kind="sideways").json()
        self.assertEqual((body["category"], body["data"]["category"]), ("belly", "belly"))
        self.assertEqual(body["data"]["orientation"], "side")
        self.assertEqual(Pose.objects.get().orientation, "side")

    def test_kind_orientation_choices_include_side(self):
        from django.core.exceptions import ValidationError

        PoseKind(slug="sideways", name="Sideways", orientation="side", order=9).full_clean()
        # Kontrola negatywna: layout to nie orientacja (ustalenie 1).
        with self.assertRaises(ValidationError):
            PoseKind(slug="lay", name="Lay", orientation="layout", order=9).full_clean()


class PoseOrientationModelTest(TestCase):
    def setUp(self):
        self.alice = User.objects.create_user("alice", "alice@example.com", "haslo")

    def test_admin_kind_change_moves_orientation_category_and_data(self):
        # KT11: przegląd Pozycji z `kind = NULL` w adminie — ustawienie kategorii naprawia wszystko.
        pose = Pose.objects.create(slug="hu-inface", name="HU inface", category="belly",
                                   data=POSE_DATA, author=self.alice)
        self.assertEqual(pose.data["orientation"], "belly")
        pose.kind = PoseKind.objects.get(slug="head-up")
        pose.save()
        pose.refresh_from_db()
        self.assertEqual((pose.orientation, pose.category), ("head-up", "sit"))
        self.assertEqual((pose.data["orientation"], pose.data["category"]), ("head-up", "sit"))

    def test_non_string_orientation_is_validation_error_not_type_error(self):
        from django.core.exceptions import ValidationError

        with self.assertRaises(ValidationError):
            Pose.objects.create(slug="zla", name="Zla", category="belly",
                                 data={**POSE_DATA, "orientation": {"a": 1}}, author=self.alice)


class ImportOrientationTest(TestCase):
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

    def test_dump_without_category_imports(self):
        item = {k: v for k, v in POSE_DATA.items() if k != "category"}
        self.load_dump([{**item, "orientation": "head-up"}])
        pose = Pose.objects.get(slug="belly-neutral")
        self.assertEqual((pose.orientation, pose.category), ("head-up", "sit"))

    def test_reimport_keeps_orientation_from_kind(self):
        # Review Focus 3: deploy importuje zrzut co wdrożenie; kategoria z admina zostaje.
        self.load_dump([{**POSE_DATA, "orientation": "belly"}])
        pose = Pose.objects.get()
        pose.kind = PoseKind.objects.get(slug="back")
        pose.save()
        self.load_dump([{**POSE_DATA, "orientation": "belly"}])
        pose.refresh_from_db()
        self.assertEqual((pose.kind.slug, pose.orientation, pose.data["orientation"]),
                         ("back", "back", "back"))
