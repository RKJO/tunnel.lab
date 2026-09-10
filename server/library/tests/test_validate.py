"""Walidator jest bramką: przepuszcza poprawną pozycję, odrzuca zmyślony staw."""
from django.core.exceptions import ValidationError
from django.test import SimpleTestCase

from library.validate import validate_clip, validate_pose

POZA = {
    "id": "belly-neutral",
    "name": "Belly neutral",
    "category": "belly",
    "body": {"pitch": 0, "roll": 0, "yaw": 0},
    "joints": {"elbow": {"bend": 90}},
    "cues": [],
}

TOR = {
    "id": "carving",
    "label": "Carving",
    "keys": [{"t": 0, "at": {"x": 0, "y": 1.2, "z": 0}}],
}


class ValidatePoseTest(SimpleTestCase):
    def test_poprawna_poza_przechodzi(self):
        validate_pose(POZA)  # brak wyjątku to cały wynik

    def test_zmyslony_staw_odrzucony(self):
        # Kontrola negatywna: bez niej test nie potrafi upaść.
        bad = {**POZA, "joints": {**POZA["joints"], "skrzydlo": {"bend": 10}}}
        with self.assertRaises(ValidationError):
            validate_pose(bad)

    def test_zerowe_katy_sa_poprawne(self):
        # Zero to wartość, nie brak — schemat nie ma prawa jej odrzucić.
        validate_pose({**POZA, "joints": {"elbow": {"bend": 0}}})


class ValidateClipTest(SimpleTestCase):
    def test_poprawny_tor_przechodzi(self):
        validate_clip(TOR)

    def test_tor_bez_klatek_odrzucony(self):
        with self.assertRaises(ValidationError):
            validate_clip({**TOR, "keys": []})
