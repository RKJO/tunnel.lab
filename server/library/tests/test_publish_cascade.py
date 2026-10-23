"""Publikacja ciągnie zależności (plan strony, D11): oglądający nie dostaje pustej Figury."""
from django.contrib.auth.models import User
from django.test import TestCase

from library.models import Clip, Formation, Pose, Sequence
from library.tests.test_validate import CLIP_DATA, FORMATION_DATA, POSE_DATA

CLIP_WITH_POSE = {**CLIP_DATA, "waypoints": [{**CLIP_DATA["waypoints"][0], "poseId": "sit-fly"}]}


class PublishCascadeTests(TestCase):
    def setUp(self):
        self.alice = User.objects.create_user("alice", password="x")
        self.pose = Pose.objects.create(
            slug="sit-fly", name="Sit fly", category="sit", data=POSE_DATA, author=self.alice
        )
        self.other = Pose.objects.create(
            slug="other", name="Other", category="sit", data=POSE_DATA, author=self.alice
        )
        self.clip = Clip.objects.create(
            slug="carving", label="Carving", data=CLIP_WITH_POSE, author=self.alice
        )
        self.figure = Formation.objects.create(
            slug="duo", label="Duo", data=FORMATION_DATA, author=self.alice
        )

    def published(self, *records):
        return [type(r).objects.get(pk=r.pk).published for r in records]

    def publish(self, record):
        record.published = True
        record.save()

    def test_publikacja_toru_publikuje_pozycje(self):
        self.publish(self.clip)
        self.assertEqual(self.published(self.pose, self.other), [True, False])

    def test_publikacja_figury_publikuje_tory_i_pozycje(self):
        self.publish(self.figure)
        self.assertEqual(self.published(self.clip, self.pose, self.other), [True, True, False])

    def test_publikacja_sekwencji_publikuje_figury_i_lokalne_pozycje(self):
        local = {**CLIP_DATA, "waypoints": [{**CLIP_DATA["waypoints"][0], "poseId": "other"}]}
        sequence = Sequence.objects.create(
            slug="speed", label="Speed", author=self.alice,
            data={"id": "speed", "count": 2, "steps": [
                {"figure": "duo", "pinned": True, "local": {"0": local}},
            ]},
        )
        self.publish(sequence)
        self.assertEqual(
            self.published(self.figure, self.clip, self.pose, self.other), [True, True, True, True]
        )

    def test_cofniecie_publikacji_nie_rusza_zaleznosci(self):
        self.publish(self.figure)
        self.figure.published = False
        self.figure.save()
        self.assertEqual(self.published(self.figure, self.clip, self.pose), [False, True, True])

    def test_brakujaca_zaleznosc_nie_wywraca_zapisu(self):
        ghost = {**CLIP_DATA, "waypoints": [{**CLIP_DATA["waypoints"][0], "poseId": "nie-ma"}]}
        clip = Clip.objects.create(slug="ghost", label="Ghost", data=ghost, author=self.alice)
        self.publish(clip)
        self.assertEqual(self.published(clip), [True])

    def test_zapis_nieopublikowanego_nic_nie_publikuje(self):
        self.figure.label = "Duo 2"
        self.figure.save()
        self.assertEqual(self.published(self.clip, self.pose), [False, False])

    def test_kolejny_zapis_nie_wraca_cofnietej_publikacji(self):
        self.publish(self.clip)
        Pose.objects.filter(pk=self.pose.pk).update(published=False)
        self.clip.label = "Carving 2"
        self.clip.save()
        self.assertEqual(self.published(self.pose), [False])
