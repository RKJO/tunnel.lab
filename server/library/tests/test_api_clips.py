from django.contrib.auth.models import User
from django.test import TestCase

from library.models import Clip, Pose
from library.tests.test_validate import POSE_DATA, CLIP_DATA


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

    def test_key_may_reference_pose(self):
        clip_data = {**CLIP_DATA, "keys": [{**CLIP_DATA["keys"][0], "poseId": "sit-fly"}]}
        self.assertEqual(self.save(data=clip_data).status_code, 201)

    def test_unknown_pose_id_is_400(self):
        # Kontrola negatywna: bez sprawdzenia FK to by przeszło jako 201.
        clip_data = {**CLIP_DATA, "keys": [{**CLIP_DATA["keys"][0], "poseId": "nie-ma-takiej"}]}
        res = self.save(data=clip_data)
        self.assertEqual(res.status_code, 400)
        self.assertEqual(Clip.objects.count(), 0)

    def test_null_pose_id_allowed(self):
        clip_data = {**CLIP_DATA, "keys": [{**CLIP_DATA["keys"][0], "poseId": None}]}
        self.assertEqual(self.save(data=clip_data).status_code, 201)


class DeleteUsedPoseTest(TestCase):
    def setUp(self):
        self.alice = User.objects.create_user("alice", "alice@example.com", "haslo")
        self.client.force_login(self.alice)
        Pose.objects.create(slug="sit-fly", name="Sit fly", category="sit",
                            data=POSE_DATA, author=self.alice)

    def test_used_pose_returns_409(self):
        Clip.objects.create(
            slug="carving", label="Carving", author=self.alice,
            data={**CLIP_DATA, "keys": [{**CLIP_DATA["keys"][0], "poseId": "sit-fly"}]},
        )
        res = self.client.delete("/api/poses/sit-fly/")
        self.assertEqual(res.status_code, 409)
        self.assertEqual(res.json()["clips"], ["carving"])
        self.assertEqual(Pose.objects.count(), 1)

    def test_unused_pose_deletes(self):
        Clip.objects.create(slug="carving", label="Carving", author=self.alice, data=CLIP_DATA)
        self.assertEqual(self.client.delete("/api/poses/sit-fly/").status_code, 204)
