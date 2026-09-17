from django.contrib.auth.models import User
from django.test import TestCase

from library.models import Clip, Pose
from library.tests.test_validate import CLIP_DATA, POSE_DATA


class ClipApiTest(TestCase):
    def setUp(self):
        self.alice = User.objects.create_user("alice", "alice@example.com", "haslo")
        self.client.force_login(self.alice)
        Pose.objects.create(slug="sit-fly", name="Sit fly", category="sit",
                            data=POSE_DATA, author=self.alice)

    def save(self, name="Carving", data=None):
        return self.client.post(
            "/api/clips/",
            {"label": name, "data": data or CLIP_DATA},
            content_type="application/json",
        )

    def test_clip_saves(self):
        res = self.save()
        self.assertEqual(res.status_code, 201)
        self.assertEqual(res.json()["slug"], "carving")

    def test_waypoints_survive_round_trip(self):
        # Odpowiednik `test_zeros_survive_round_trip` dla Pose: `data` musi
        # wrócić jako CAŁY obiekt, nie tylko przejść walidację przy zapisie.
        clip_data = {
            **CLIP_DATA,
            "waypoints": [
                {"t": 0, "at": {"x": 0, "y": 1.2, "z": 0}},
                {"t": 1, "at": {"x": 0.5, "y": 1.0, "z": 0.2}},
            ],
        }
        res = self.save(data=clip_data)
        self.assertEqual(res.json()["data"]["waypoints"], clip_data["waypoints"])

    def test_clip_overwrite_keeps_single_record(self):
        self.save(data=CLIP_DATA)
        other_data = {**CLIP_DATA, "waypoints": [{"t": 0, "at": {"x": 9, "y": 9, "z": 9}}]}
        self.save(data=other_data)
        self.assertEqual(Clip.objects.count(), 1)
        self.assertEqual(Clip.objects.get().data["waypoints"], other_data["waypoints"])

    def test_can_delete_own_clip(self):
        Clip.objects.create(slug="carving", label="Carving", author=self.alice, data=CLIP_DATA)
        self.assertEqual(self.client.delete("/api/clips/carving/").status_code, 204)
        self.assertEqual(Clip.objects.count(), 0)

    def test_waypoint_may_reference_pose(self):
        clip_data = {**CLIP_DATA, "waypoints": [{**CLIP_DATA["waypoints"][0], "poseId": "sit-fly"}]}
        self.assertEqual(self.save(data=clip_data).status_code, 201)

    def test_unknown_pose_id_is_400(self):
        # Kontrola negatywna: bez sprawdzenia FK to by przeszło jako 201.
        clip_data = {
            **CLIP_DATA,
            "waypoints": [{**CLIP_DATA["waypoints"][0], "poseId": "nie-ma-takiej"}],
        }
        res = self.save(data=clip_data)
        self.assertEqual(res.status_code, 400)
        self.assertEqual(Clip.objects.count(), 0)

    def test_null_pose_id_allowed(self):
        clip_data = {**CLIP_DATA, "waypoints": [{**CLIP_DATA["waypoints"][0], "poseId": None}]}
        self.assertEqual(self.save(data=clip_data).status_code, 201)

    def test_blank_label_is_400(self):
        # Kontrola negatywna: pusta etykieta slugifikuje się do "unnamed" i bez
        # tej walidacji każdy nienazwany klip tego samego autora upsertowałby
        # się na jeden rekord — server-owned slug ma gwarantować tożsamość.
        res = self.save(name="")
        self.assertEqual(res.status_code, 400)
        self.assertEqual(Clip.objects.count(), 0)


class DeleteUsedPoseTest(TestCase):
    def setUp(self):
        self.alice = User.objects.create_user("alice", "alice@example.com", "haslo")
        self.client.force_login(self.alice)
        Pose.objects.create(slug="sit-fly", name="Sit fly", category="sit",
                            data=POSE_DATA, author=self.alice)

    def test_used_pose_returns_409(self):
        Clip.objects.create(
            slug="carving", label="Carving", author=self.alice,
            data={**CLIP_DATA, "waypoints": [{**CLIP_DATA["waypoints"][0], "poseId": "sit-fly"}]},
        )
        res = self.client.delete("/api/poses/sit-fly/")
        self.assertEqual(res.status_code, 409)
        self.assertEqual(res.json()["clips"], ["carving"])
        self.assertEqual(Pose.objects.count(), 1)

    def test_unused_pose_deletes(self):
        Clip.objects.create(slug="carving", label="Carving", author=self.alice, data=CLIP_DATA)
        self.assertEqual(self.client.delete("/api/poses/sit-fly/").status_code, 204)


class ClipOwnershipTest(TestCase):
    """Tory maja te same granice co pozycje: anonim nie zapisze, obcy nie ruszy."""

    def setUp(self):
        self.alice = User.objects.create_user("alice", "alice@example.com", "haslo")
        self.bob = User.objects.create_user("bob", "bob@example.com", "haslo")
        Pose.objects.create(slug="sit-fly", name="Sit fly", category="sit",
                            data=POSE_DATA, author=self.alice)
        self.client.force_login(self.alice)
        self.client.post("/api/clips/", {"label": "Carving", "data": CLIP_DATA},
                         content_type="application/json")
        self.client.logout()

    def test_anonymous_cannot_save_clip(self):
        res = self.client.post("/api/clips/", {"label": "Obcy", "data": CLIP_DATA},
                               content_type="application/json")
        self.assertEqual(res.status_code, 403)

    def test_cannot_delete_others_clip(self):
        self.client.force_login(self.bob)
        self.assertEqual(self.client.delete("/api/clips/carving/").status_code, 403)
        self.assertEqual(Clip.objects.count(), 1)

    def test_cannot_patch_others_clip(self):
        self.client.force_login(self.bob)
        res = self.client.patch("/api/clips/carving/", {"label": "Bob"},
                                content_type="application/json")
        self.assertEqual(res.status_code, 403)
        self.assertEqual(Clip.objects.get().label, "Carving")

    def test_anonymous_sees_published_only(self):
        # Odpowiednik testu widocznosci dla Pose — ta sama logika w
        # ClipViewSet.get_queryset nie miala wlasnego pokrycia.
        Clip.objects.filter(slug="carving").update(published=True)
        Clip.objects.create(slug="szkic", label="Szkic",
                            data={**CLIP_DATA, "id": "szkic", "label": "Szkic"},
                            author=self.alice, published=False)
        slugs = [c["slug"] for c in self.client.get("/api/clips/").json()]
        self.assertEqual(slugs, ["carving"])
        # Kontrola negatywna: zalogowany widzi takze niewypuszczone.
        self.client.force_login(self.bob)
        slugs = [c["slug"] for c in self.client.get("/api/clips/").json()]
        self.assertCountEqual(slugs, ["carving", "szkic"])
