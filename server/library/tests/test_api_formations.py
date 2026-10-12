from django.contrib.auth.models import User
from django.db import connection
from django.test import TestCase
from django.test.utils import CaptureQueriesContext

from library.models import Clip, Formation, Pose
from library.tests.test_validate import CLIP_DATA, FORMATION_DATA, POSE_DATA


class FormationApiTest(TestCase):
    def setUp(self):
        self.alice = User.objects.create_user("alice", "alice@example.com", "haslo")
        self.client.force_login(self.alice)
        Pose.objects.create(slug="sit-fly", name="Sit fly", category="sit",
                            data=POSE_DATA, author=self.alice)
        Clip.objects.create(slug="carving", label="Carving", author=self.alice, data=CLIP_DATA)

    def save(self, name="Duo", data=None):
        return self.client.post(
            "/api/formations/",
            {"label": name, "data": data or FORMATION_DATA},
            content_type="application/json",
        )

    def test_formation_saves(self):
        res = self.save()
        self.assertEqual(res.status_code, 201)
        self.assertEqual(res.json()["slug"], "duo")

    def test_formation_overwrite_keeps_single_record(self):
        self.save(data=FORMATION_DATA)
        other_data = {
            **FORMATION_DATA,
            "flyers": [
                {"clipId": "carving", "offset": {"x": 0, "z": -0.45}},
                {"clipId": "carving", "offset": {"x": 0, "z": 0.45}},
            ],
        }
        self.save(data=other_data)
        self.assertEqual(Formation.objects.count(), 1)
        self.assertEqual(Formation.objects.get().data["flyers"], other_data["flyers"])

    def test_can_delete_own_formation(self):
        Formation.objects.create(slug="duo", label="Duo", author=self.alice, data=FORMATION_DATA)
        self.assertEqual(self.client.delete("/api/formations/duo/").status_code, 204)
        self.assertEqual(Formation.objects.count(), 0)

    def test_unknown_clip_id_is_400(self):
        # Kontrola negatywna: bez sprawdzenia FK to by przeszlo jako 201.
        data = {
            **FORMATION_DATA,
            "flyers": [
                {"clipId": "nie-ma-takiego", "offset": {"x": -0.4, "z": 0}},
                {"clipId": "carving", "offset": {"x": 0.4, "z": 0}},
            ],
        }
        res = self.save(data=data)
        self.assertEqual(res.status_code, 400)
        self.assertEqual(Formation.objects.count(), 0)

    def test_count_flyers_mismatch_is_400(self):
        res = self.save(data={**FORMATION_DATA, "count": 4})
        self.assertEqual(res.status_code, 400)
        self.assertEqual(Formation.objects.count(), 0)

    def test_blank_label_is_400(self):
        res = self.save(name="")
        self.assertEqual(res.status_code, 400)
        self.assertEqual(Formation.objects.count(), 0)

    def test_figure_fields_round_trip(self):
        data = {**FORMATION_DATA, "code": "S-1", "group": "snake",
                "flyers": [{**FORMATION_DATA["flyers"][0], "dt": 0},
                           {**FORMATION_DATA["flyers"][1], "dt": 0.8}]}
        res = self.client.post("/api/formations/",
                               {"label": "S-1 D2W", "data": data, "disciplines": ["dynamic"]},
                               content_type="application/json")
        self.assertEqual(res.status_code, 201)
        body = res.json()
        self.assertEqual(body["disciplines"], ["dynamic"])
        self.assertTrue(body["mine"])
        fig = Formation.objects.get()
        self.assertEqual((fig.group, fig.code, fig.count), ("snake", "S-1", 2))

    def test_post_without_disciplines_keeps_them(self):
        # Zapis bez klucza (stary klient, import) nie czyści działów.
        self.client.post("/api/formations/",
                         {"label": "Duo", "data": FORMATION_DATA, "disciplines": ["dynamic"]},
                         content_type="application/json")
        body = self.save().json()
        self.assertEqual(body["disciplines"], ["dynamic"])

    def test_post_with_empty_disciplines_clears_them(self):
        # Karta Figury wysyła `disciplines` zawsze: pusta lista to świadome odznaczenie wszystkich.
        self.client.post("/api/formations/",
                         {"label": "Duo", "data": FORMATION_DATA, "disciplines": ["dynamic"]},
                         content_type="application/json")
        res = self.client.post("/api/formations/",
                               {"label": "Duo", "data": FORMATION_DATA, "disciplines": []},
                               content_type="application/json")
        self.assertEqual(res.json()["disciplines"], [])
        self.assertEqual(Formation.objects.get().disciplines.count(), 0)

    def test_upsert_updates_copied_columns(self):
        # update_or_create zapisuje tylko `defaults` — kolumny liczone w clean()
        # muszą pójść razem z nimi (Record.derived).
        self.save(data={**FORMATION_DATA, "group": "snake", "code": "S-1"})
        self.save(data={**FORMATION_DATA, "group": "vertical", "code": "V-1"})
        fig = Formation.objects.get()
        self.assertEqual((fig.group, fig.code), ("vertical", "V-1"))

    def test_old_formation_without_group_reads_as_free(self):
        self.save()
        self.assertEqual(Formation.objects.get().group, "free")

    def test_negative_dt_is_400(self):
        data = {**FORMATION_DATA, "flyers": [{**FORMATION_DATA["flyers"][0], "dt": -1},
                                             FORMATION_DATA["flyers"][1]]}
        self.assertEqual(self.save(data=data).status_code, 400)

    def test_unknown_group_is_400(self):
        self.assertEqual(self.save(data={**FORMATION_DATA, "group": "layout"}).status_code, 400)

    def test_list_query_count_does_not_grow_with_figures(self):
        # prefetch_related("disciplines") — bez niego każda Figura to osobne zapytanie.
        def count_list():
            with CaptureQueriesContext(connection) as ctx:
                self.client.get("/api/formations/")
            return len(ctx.captured_queries)

        self.save(name="A")
        one = count_list()
        self.save(name="B")
        self.save(name="C")
        self.assertEqual(count_list(), one)


class FormationOwnershipTest(TestCase):
    """Formacje maja te same granice co tory i pozycje: anonim nie zapisze, obcy nie ruszy."""

    def setUp(self):
        self.alice = User.objects.create_user("alice", "alice@example.com", "haslo")
        self.bob = User.objects.create_user("bob", "bob@example.com", "haslo")
        Clip.objects.create(slug="carving", label="Carving", author=self.alice, data=CLIP_DATA)
        self.client.force_login(self.alice)
        self.client.post("/api/formations/", {"label": "Duo", "data": FORMATION_DATA},
                         content_type="application/json")
        self.client.logout()

    def test_anonymous_cannot_save_formation(self):
        res = self.client.post("/api/formations/", {"label": "Obca", "data": FORMATION_DATA},
                               content_type="application/json")
        self.assertEqual(res.status_code, 403)

    def test_cannot_delete_others_formation(self):
        self.client.force_login(self.bob)
        self.assertEqual(self.client.delete("/api/formations/duo/").status_code, 403)
        self.assertEqual(Formation.objects.count(), 1)
