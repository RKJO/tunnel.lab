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

    def test_klatka_przyjmuje_orientacje_ciala(self):
        """Orientacja wzgledem tunelu nalezy do toru, wiec klatka musi ja uniesc."""
        validate_clip(
            {
                **CLIP_DATA,
                "keys": [
                    {
                        "t": 0,
                        "at": {"x": 0, "y": 1.2, "z": 0},
                        "body": {"pitch": 90, "yaw": -30, "roll": 0},
                    }
                ],
            }
        )

    def test_orientacja_przyjmuje_sama_jedna_os(self):
        """Punkt zmiany bywa czesciowy: sam obrot, bez ruszania pochylenia."""
        validate_clip(
            {
                **CLIP_DATA,
                "keys": [{"t": 0, "at": {"x": 0, "y": 1.2, "z": 0}, "body": {"yaw": 45}}],
            }
        )

    # Kontrola negatywna: `additionalProperties` ma nadal pilnowac reszty, inaczej
    # dopuszczenie `body` otworzyloby klatke na literowki i pola z przyszlosci.
    def test_nieznane_pole_klatki_nadal_odrzucone(self):
        with self.assertRaises(ValidationError):
            validate_clip(
                {
                    **CLIP_DATA,
                    "keys": [{"t": 0, "at": {"x": 0, "y": 1.2, "z": 0}, "skrzydlo": 1}],
                }
            )

    # Kontrola negatywna: w samej orientacji tez, zeby "ptich" nie przeszlo po cichu.
    def test_nieznana_os_orientacji_odrzucona(self):
        with self.assertRaises(ValidationError):
            validate_clip(
                {
                    **CLIP_DATA,
                    "keys": [
                        {"t": 0, "at": {"x": 0, "y": 1.2, "z": 0}, "body": {"ptich": 90}}
                    ],
                }
            )
