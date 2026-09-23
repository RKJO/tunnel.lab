from django.contrib.auth.models import User
from django.test import TestCase

from library.models import Clip, Discipline, Formation, Pose
from library.tests.test_validate import CLIP_DATA, FORMATION_DATA, POSE_DATA


class CopyApiTest(TestCase):
    def setUp(self):
        self.alice = User.objects.create_user("alice", "a@example.com", "haslo")
        self.bob = User.objects.create_user("bob", "b@example.com", "haslo")
        Pose.objects.create(slug="sit-fly", name="Sit fly", category="sit",
                            data=POSE_DATA, author=self.alice, published=True)
        Clip.objects.create(slug="carving", label="Carving", author=self.alice, data=CLIP_DATA)
        fig = Formation.objects.create(slug="duo", label="Duo", author=self.alice,
                                       data=FORMATION_DATA, published=True)
        fig.disciplines.set([Discipline.objects.get(slug="dynamic")])

    def test_bob_copies_alice_figure(self):
        self.client.force_login(self.bob)
        res = self.client.post("/api/formations/duo/copy/")
        self.assertEqual(res.status_code, 201)
        copy = Formation.objects.get(slug=res.json()["slug"])
        self.assertEqual(copy.author, self.bob)
        self.assertEqual(copy.label, "Duo")
        self.assertNotEqual(copy.slug, "duo")
        self.assertEqual(list(copy.disciplines.values_list("slug", flat=True)), ["dynamic"])
        self.assertFalse(copy.published)
        self.assertTrue(res.json()["mine"])
        # Kontrola negatywna: oryginał nietknięty.
        self.assertEqual(Formation.objects.get(slug="duo").author, self.alice)

    def test_second_copy_does_not_overwrite_first(self):
        self.client.force_login(self.bob)
        first = self.client.post("/api/formations/duo/copy/").json()["slug"]
        res = self.client.post("/api/formations/duo/copy/")
        self.assertEqual(res.status_code, 409)
        self.assertEqual(res.json()["slug"], first)
        self.assertEqual(Formation.objects.filter(author=self.bob).count(), 1)

    def test_copy_of_own_record_is_400(self):
        self.client.force_login(self.alice)
        self.assertEqual(self.client.post("/api/formations/duo/copy/").status_code, 400)

    def test_anonymous_cannot_copy(self):
        self.assertEqual(self.client.post("/api/formations/duo/copy/").status_code, 403)

    def test_clip_and_pose_copy_work_too(self):
        self.client.force_login(self.bob)
        self.assertEqual(self.client.post("/api/clips/carving/copy/").status_code, 201)
        res = self.client.post("/api/poses/sit-fly/copy/")
        self.assertEqual(res.status_code, 201)
        copy = Pose.objects.get(slug=res.json()["slug"])
        self.assertEqual(
            (copy.name, copy.author, copy.orientation), ("Sit fly", self.bob, "head-up")
        )
