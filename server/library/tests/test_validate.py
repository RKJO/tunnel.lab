"""Walidator jest bramką: przepuszcza poprawną pozycję, odrzuca zmyślony staw."""
from django.core.exceptions import ValidationError
from django.test import SimpleTestCase

from library.validate import validate_clip, validate_pose

POSE_DATA = {
    "id": "belly-neutral",
    "name": "Belly neutral",
    "category": "belly",
    "body": {"pitch": 0, "roll": 0, "yaw": 0},
    "joints": {"elbow": {"bend": 90}},
    "cues": [],
}

CLIP_DATA = {
    "id": "carving",
    "label": "Carving",
    "keys": [{"t": 0, "at": {"x": 0, "y": 1.2, "z": 0}}],
}


class ValidatePoseTest(SimpleTestCase):
    def test_valid_pose_passes(self):
        validate_pose(POSE_DATA)  # brak wyjątku to cały wynik

    def test_unknown_joint_rejected(self):
        # Kontrola negatywna: bez niej test nie potrafi upaść.
        bad = {**POSE_DATA, "joints": {**POSE_DATA["joints"], "skrzydlo": {"bend": 10}}}
        with self.assertRaises(ValidationError):
            validate_pose(bad)

    def test_zero_angles_are_valid(self):
        # Zero to wartość, nie brak — schemat nie ma prawa jej odrzucić.
        validate_pose({**POSE_DATA, "joints": {"elbow": {"bend": 0}}})


class ValidateClipTest(SimpleTestCase):
    def test_valid_clip_passes(self):
        validate_clip(CLIP_DATA)

    def test_clip_without_keys_rejected(self):
        with self.assertRaises(ValidationError):
            validate_clip({**CLIP_DATA, "keys": []})
