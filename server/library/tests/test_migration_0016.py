"""Migracja 0016: „waypoint” w opisach pozycji wraca do „klatki” (klatki piersiowej)."""
from importlib import import_module

from django.apps import apps
from django.contrib.auth.models import User
from django.test import TestCase

from library.models import Pose

fix = import_module("library.migrations.0016_cues_chest").fix_cues

POSE = {"id": "p", "name": "P", "category": "belly", "orientation": "belly",
        "body": {"pitch": 0, "roll": 0, "yaw": 0}, "joints": {}}


class ChestCuesTest(TestCase):
    def pose(self, slug, **data):
        author = User.objects.get_or_create(username="alice")[0]
        return Pose.objects.create(slug=slug, name=slug, category="belly", author=author,
                                   data={**POSE, **data})

    def test_wrong_cues_fixed_other_text_and_updated_kept(self):
        pose = self.pose("belly-neutral", cues=[
            "Łuk w plecach — biodra najniżej, waypoint i kolana wyżej.",
            "Broda lekko do waypointu, nie odchylaj głowy do tyłu.",
            "Waypoint otwarta, nie garb się do przodu.",
            "Mój waypoint toru.",
        ])
        fix(apps, None)
        after = Pose.objects.get(pk=pose.pk)
        self.assertEqual(after.data["cues"], [
            "Łuk w plecach — biodra najniżej, klatka i kolana wyżej.",
            "Broda lekko do klatki, nie odchylaj głowy do tyłu.",
            "Klatka otwarta, nie garb się do przodu.",
            "Mój waypoint toru.",
        ])
        self.assertEqual({**after.data, "cues": None}, {**pose.data, "cues": None})
        self.assertEqual(after.updated, pose.updated)

    def test_pose_without_cues(self):
        pose = self.pose("bare")
        Pose.objects.filter(pk=pose.pk).update(data=POSE)
        fix(apps, None)
        self.assertEqual(Pose.objects.get(pk=pose.pk).data, POSE)
