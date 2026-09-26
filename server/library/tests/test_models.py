"""
Tożsamość rekordu nadaje serwer.

Front liczy dziś `id = 'custom-' + slug(name)` (`src/poses/store.js:40`). Na
wspólnej bazie oznacza to, że dwóch instruktorów zapisujących "Sit fly" celuje
w ten sam rekord — jeden bezgłośnie nadpisuje pracę drugiego. Te testy
przypinają regułę, która to rozcina.
"""
from django.contrib.auth.models import User
from django.core.exceptions import ValidationError
from django.test import TestCase

from library.models import Clip, Formation, Pose, unique_slug
from library.tests.test_validate import CLIP_DATA, FORMATION_DATA, POSE_DATA


class UniqueSlugTest(TestCase):
    def setUp(self):
        self.alice = User.objects.create_user("alice", "alice@example.com")
        self.bob = User.objects.create_user("bob", "bob@example.com")

    def test_free_slug_has_no_suffix(self):
        self.assertEqual(unique_slug(Pose, "Sit fly", self.alice), "sit-fly")

    def test_own_slug_stays_same(self):
        # Zapis pod tą samą nazwą ma NADPISAĆ własną pozycję, nie tworzyć drugiej.
        Pose.objects.create(slug="sit-fly", name="Sit fly", category="sit",
                            data=POSE_DATA, author=self.alice)
        self.assertEqual(unique_slug(Pose, "Sit fly", self.alice), "sit-fly")

    def test_foreign_slug_gets_suffix(self):
        Pose.objects.create(slug="sit-fly", name="Sit fly", category="sit",
                            data=POSE_DATA, author=self.alice)
        self.assertEqual(unique_slug(Pose, "Sit fly", self.bob), "sit-fly-2")

    def test_suffix_counts_past_taken(self):
        for user, slug in ((self.alice, "sit-fly"), (self.bob, "sit-fly-2")):
            Pose.objects.create(slug=slug, name="Sit fly", category="sit",
                                data=POSE_DATA, author=user)
        carol = User.objects.create_user("carol", "c@example.com")
        self.assertEqual(unique_slug(Pose, "Sit fly", carol), "sit-fly-3")

    def test_own_record_found_by_name_even_with_unrelated_slug(self):
        # Kontrola na realny stan bazy: import_poses zasiewa slug wprost z id
        # wzorca ("back-neutral"), a slugify("Neutral Back") daje "neutral-back"
        # (odwrócona kolejność słów) — bez wyszukania po nazwie zapis pod tą
        # nazwą tworzyłby osierocony duplikat zamiast nadpisać oryginał.
        Pose.objects.create(slug="back-neutral", name="Neutral Back", category="back",
                            data=POSE_DATA, author=self.alice)
        self.assertEqual(unique_slug(Pose, "Neutral Back", self.alice), "back-neutral")

    def test_diacritics_and_empty_name(self):
        # Kontrola negatywna na "ł": bez POLISH_ASCII slugify daje "cwiczenie-zow",
        # bo "ł" jako jedyna polska litera nie ma dekompozycji NFKD i wypada.
        self.assertEqual(unique_slug(Pose, "Ćwiczenie ŻÓŁW", self.alice), "cwiczenie-zolw")
        self.assertEqual(unique_slug(Pose, "Głowa w dół", self.alice), "glowa-w-dol")
        self.assertEqual(unique_slug(Pose, "!!!", self.alice), "unnamed")


class SaveValidationTest(TestCase):
    def setUp(self):
        self.alice = User.objects.create_user("alice", "alice@example.com")

    def test_save_overwrites_id_with_slug(self):
        pose = Pose.objects.create(slug="sit-fly", name="Sit fly", category="sit",
                                   data={**POSE_DATA, "id": "podszyte"}, author=self.alice)
        pose.refresh_from_db()
        self.assertEqual(pose.data["id"], "sit-fly")
        self.assertEqual(pose.data["name"], "Sit fly")

    def test_unknown_joint_not_saved(self):
        # Kontrola negatywna: gdyby `save()` nie wołało `clean()`, to by przeszło.
        with self.assertRaises(ValidationError):
            Pose.objects.create(slug="zly", name="Zły", category="sit",
                                data={**POSE_DATA, "joints": {"skrzydlo": {"bend": 1}}},
                                author=self.alice)

    def test_clip_saves_with_label(self):
        clip = Clip.objects.create(slug="carving", label="Carving",
                                   data=CLIP_DATA, author=self.alice)
        clip.refresh_from_db()
        self.assertEqual(clip.data["id"], "carving")
        self.assertEqual(clip.data["label"], "Carving")

    def test_formation_saves_with_label(self):
        formation = Formation.objects.create(slug="duo", label="Duo",
                                             data=FORMATION_DATA, author=self.alice)
        formation.refresh_from_db()
        self.assertEqual(formation.data["id"], "duo")
        self.assertEqual(formation.data["label"], "Duo")

    def test_formation_count_mismatch_not_saved(self):
        # Kontrola negatywna: gdyby `save()` nie wolalo `clean()`, to by przeszlo.
        with self.assertRaises(ValidationError):
            Formation.objects.create(slug="zla", label="Zla",
                                     data={**FORMATION_DATA, "count": 1}, author=self.alice)


class PoseOrientationColumnTest(TestCase):
    def test_sit_category_fills_head_up_column_and_upsert_updates_it(self):
        from library.models import Pose
        from library.tests.test_validate import POSE_DATA

        alice = User.objects.create_user("orient", "o@example.com", "haslo")
        pose = Pose.objects.create(slug="s", name="S", category="sit",
                                   data={**POSE_DATA, "category": "sit"}, author=alice)
        self.assertEqual(pose.orientation, "head-up")
        # Task 12: orientacja ląduje też w `data`, a `category` zostaje na starej liście.
        self.assertEqual((pose.data["orientation"], pose.category), ("head-up", "sit"))
        Pose.objects.update_or_create(slug="s", author=alice, defaults={
            "name": "S", "category": "back", "data": {**POSE_DATA, "category": "back"}})
        self.assertEqual(Pose.objects.get(slug="s").orientation, "back")
