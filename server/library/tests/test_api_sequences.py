from django.contrib.auth.models import User
from django.test import TestCase

from library.models import Clip, Formation, Pose, Sequence
from library.tests.test_validate import CLIP_DATA, FORMATION_DATA, POSE_DATA

SOLO = {"id": "solo", "count": 1, "flyers": [{"clipId": "carving", "offset": {"x": 0, "z": 0}}]}
MOVED = {"waypoints": [{"t": 0, "at": {"x": 0.3, "y": 1.2, "z": 0}},
                       {"t": 1, "at": {"x": 0.3, "y": 1.2, "z": 0.4}}]}


class SequenceApiTest(TestCase):
    def setUp(self):
        self.alice = User.objects.create_user("alice", "a@example.com", "haslo")
        self.client.force_login(self.alice)
        Pose.objects.create(slug="sit-fly", name="Sit fly", category="sit",
                            data=POSE_DATA, author=self.alice)
        Clip.objects.create(slug="carving", label="Carving", author=self.alice, data=CLIP_DATA)
        Formation.objects.create(slug="duo", label="Duo", author=self.alice, data=FORMATION_DATA)
        Formation.objects.create(slug="solo", label="Solo", author=self.alice, data=SOLO)

    def save(self, steps, count=2, label="Speed"):
        return self.client.post(
            "/api/sequences/",
            {"label": label, "data": {"id": "x", "count": count, "steps": steps},
             "disciplines": ["dynamic"]},
            content_type="application/json",
        )

    def local(self, clip, idx="0"):
        return self.save([{"figure": "duo", "pinned": True, "local": {idx: clip}}], label="Lok")

    def test_sequence_saves_with_step_fields(self):
        steps = [{"figure": "duo"}, {"figure": "duo", "mirror": True, "rotate": 180, "lead": 1}]
        res = self.save(steps)
        self.assertEqual(res.status_code, 201)
        self.assertEqual(Sequence.objects.get().data["steps"], steps)
        self.assertEqual(res.json()["disciplines"], ["dynamic"])
        self.assertEqual(Sequence.objects.get().count, 2)

    def test_unknown_figure_is_400(self):
        self.assertEqual(self.save([{"figure": "nie-ma"}]).status_code, 400)

    def test_count_mismatch_is_400(self):
        # Kontrola negatywna: solo w Sekwencji D2W nie ma prawa przejść.
        self.assertEqual(self.save([{"figure": "duo"}, {"figure": "solo"}]).status_code, 400)
        self.assertEqual(Sequence.objects.count(), 0)

    def test_count_is_read_from_data_not_stale_column(self):
        Formation.objects.filter(slug="duo").update(count=1)  # kolumna po oknie rollbacku
        self.assertEqual(self.save([{"figure": "duo"}]).status_code, 201)

    def test_empty_steps_and_negative_lead_are_400(self):
        self.assertEqual(self.save([]).status_code, 400)
        self.assertEqual(self.save([{"figure": "duo", "lead": -1}]).status_code, 400)

    def test_local_clip_saves_and_leaves_library_clip_untouched(self):
        before = Clip.objects.get(slug="carving").data
        self.assertEqual(self.local(MOVED).status_code, 201)
        self.assertEqual(Clip.objects.get(slug="carving").data, before)
        local = Sequence.objects.get().data["steps"][0]["local"]["0"]
        self.assertEqual(local["waypoints"][0]["at"]["x"], 0.3)

    def test_bad_local_clips_are_400(self):
        self.assertEqual(self.local({"waypoints": [{"t": 0}]}).status_code, 400)
        not_rising = {"waypoints": [MOVED["waypoints"][0], {**MOVED["waypoints"][1], "t": 0}]}
        self.assertEqual(self.local(not_rising).status_code, 400)
        unknown = {"waypoints": [{**MOVED["waypoints"][0], "poseId": "nie-ma"}]}
        self.assertEqual(self.local(unknown).status_code, 400)
        self.assertEqual(self.local(MOVED, idx="3").status_code, 400)  # flyer poza count
        self.assertEqual(Sequence.objects.count(), 0)

    def test_delete_figure_used_by_sequence_is_409(self):
        self.save([{"figure": "duo"}])
        res = self.client.delete("/api/formations/duo/")
        self.assertEqual(res.status_code, 409)
        self.assertEqual(res.json()["sequences"], ["speed"])
        self.assertTrue(Formation.objects.filter(slug="duo").exists())
        # Kontrola: nieużywana Figura dalej się usuwa.
        self.assertEqual(self.client.delete("/api/formations/solo/").status_code, 204)

    def test_changing_count_of_used_figure_is_409(self):
        self.save([{"figure": "duo"}])
        solo = {**SOLO, "id": "duo"}
        res = self.client.post("/api/formations/", {"label": "Duo", "data": solo},
                               content_type="application/json")
        self.assertEqual(res.status_code, 409)
        self.assertEqual(Formation.objects.get(slug="duo").data["count"], 2)

    def test_delete_pose_used_only_in_local_clip_is_409(self):
        Clip.objects.all().delete()  # bez torów — blokuje wyłącznie lokalna wersja
        Formation.objects.all().delete()
        Clip.objects.create(slug="carving", label="Carving", author=self.alice, data=CLIP_DATA)
        Formation.objects.create(slug="duo", label="Duo", author=self.alice, data=FORMATION_DATA)
        with_pose = {"waypoints": [{**MOVED["waypoints"][0], "poseId": "sit-fly"}]}
        self.assertEqual(self.local(with_pose).status_code, 201)
        res = self.client.delete("/api/poses/sit-fly/")
        self.assertEqual(res.status_code, 409)
        self.assertEqual(res.json()["sequences"], ["lok"])

    def test_delete_clip_used_by_figure_is_409(self):
        res = self.client.delete("/api/clips/carving/")
        self.assertEqual(res.status_code, 409)
        self.assertEqual(res.json()["formations"], ["duo", "solo"])


class SequenceOwnershipTest(TestCase):
    """Te same granice co Figury: anonim nie zapisze, obcy nie ruszy."""

    def setUp(self):
        self.alice = User.objects.create_user("alice", "a@example.com", "haslo")
        self.bob = User.objects.create_user("bob", "b@example.com", "haslo")
        Clip.objects.create(slug="carving", label="Carving", author=self.alice, data=CLIP_DATA)
        Formation.objects.create(slug="duo", label="Duo", author=self.alice, data=FORMATION_DATA)
        Sequence.objects.create(slug="speed", label="Speed", author=self.alice,
                                data={"id": "speed", "count": 2, "steps": [{"figure": "duo"}]})

    def test_anonymous_cannot_save(self):
        res = self.client.post("/api/sequences/", {"label": "X", "data": {}},
                               content_type="application/json")
        self.assertEqual(res.status_code, 403)

    def test_anonymous_sees_only_published(self):
        self.assertEqual(self.client.get("/api/sequences/").json(), [])

    def test_stranger_cannot_delete(self):
        self.client.force_login(self.bob)
        self.assertEqual(self.client.delete("/api/sequences/speed/").status_code, 403)
