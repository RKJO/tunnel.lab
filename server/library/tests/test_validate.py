"""Walidator jest bramką: przepuszcza poprawną pozycję, odrzuca zmyślony staw."""
from django.core.exceptions import ValidationError
from django.test import SimpleTestCase

from library.validate import validate_clip, validate_formation, validate_pose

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
    "waypoints": [{"t": 0, "at": {"x": 0, "y": 1.2, "z": 0}}],
}

FORMATION_DATA = {
    "id": "duo",
    "label": "Duo",
    "count": 2,
    "flyers": [
        {"clipId": "carving", "offset": {"x": -0.4, "z": 0}},
        {"clipId": "carving", "offset": {"x": 0.4, "z": 0}},
    ],
}


class ValidatePoseTest(SimpleTestCase):
    # Task 12: schemat wymaga `orientation`; POSE_DATA to dane starego frontu (sama `category`).
    VALID = {**POSE_DATA, "orientation": "belly"}

    def test_valid_pose_passes(self):
        validate_pose(self.VALID)  # brak wyjątku to cały wynik

    def test_meta_accepted_by_validation(self):
        # Szkic z filmu niesie analizę w `meta` (źródło, pewność per staw); bez niej też przechodzi.
        meta = {"source": {"video": "youtube:x"}, "residual_px": 6.2}
        validate_pose({**self.VALID, "meta": meta})
        validate_clip({**CLIP_DATA, "meta": {"confidence": {"knee_L": 0.8}}})

    def test_pose_without_orientation_and_category_rejected(self):
        # Kontrola negatywna: bez obu pól fizyka nie ma z czego wziąć orientacji.
        bare = {k: v for k, v in self.VALID.items() if k not in ("orientation", "category")}
        with self.assertRaises(ValidationError):
            validate_pose(bare)

    def test_old_front_pose_with_category_only_passes(self):
        # Okno wdrożenia (final review I1): stary serwer czyta już nowy schemat z dysku, a stary
        # front wysyła `data` bez `orientation`.
        validate_pose(POSE_DATA)

    def test_pose_without_category_passes(self):
        validate_pose({k: v for k, v in self.VALID.items() if k != "category"})

    def test_unknown_joint_rejected(self):
        # Kontrola negatywna: bez niej test nie potrafi upaść.
        bad = {**self.VALID, "joints": {**POSE_DATA["joints"], "skrzydlo": {"bend": 10}}}
        with self.assertRaises(ValidationError):
            validate_pose(bad)

    def test_zero_angles_are_valid(self):
        # Zero to wartość, nie brak — schemat nie ma prawa jej odrzucić.
        validate_pose({**self.VALID, "joints": {"elbow": {"bend": 0}}})


class ValidateClipTest(SimpleTestCase):
    def test_valid_clip_passes(self):
        validate_clip(CLIP_DATA)

    def test_clip_without_waypoints_rejected(self):
        with self.assertRaises(ValidationError):
            validate_clip({**CLIP_DATA, "waypoints": []})

    def test_waypoint_przyjmuje_kurs(self):
        """Kurs w tunelu nalezy do toru: waypoint niesie `heading`."""
        validate_clip(
            {**CLIP_DATA, "waypoints": [{"t": 0, "at": {"x": 0, "y": 1.2, "z": 0}, "heading": -30}]}
        )

    def test_waypoint_nie_niesie_ulozenia_ciala(self):
        """Ulozenie (belly, back...) nalezy do pozycji, nie do waypointu toru."""
        with self.assertRaises(ValidationError):
            validate_clip(
                {
                    **CLIP_DATA,
                    "waypoints": [
                        {"t": 0, "at": {"x": 0, "y": 1.2, "z": 0}, "body": {"pitch": 90}}
                    ],
                }
            )

    # Kontrola negatywna: `additionalProperties` pilnuje waypointu przed literowkami
    # i polami z przyszlosci.
    def test_nieznane_pole_waypointu_nadal_odrzucone(self):
        with self.assertRaises(ValidationError):
            validate_clip(
                {
                    **CLIP_DATA,
                    "waypoints": [{"t": 0, "at": {"x": 0, "y": 1.2, "z": 0}, "skrzydlo": 1}],
                }
            )

    # Kontrola negatywna: w samej orientacji tez, zeby "ptich" nie przeszlo po cichu.
    def test_nieznana_os_orientacji_odrzucona(self):
        with self.assertRaises(ValidationError):
            validate_clip(
                {
                    **CLIP_DATA,
                    "waypoints": [
                        {"t": 0, "at": {"x": 0, "y": 1.2, "z": 0}, "body": {"ptich": 90}}
                    ],
                }
            )


class ValidateFormationTest(SimpleTestCase):
    def test_valid_formation_passes(self):
        validate_formation(FORMATION_DATA)

    # Kontrola negatywna: `count` musi zgadzac sie z dlugoscia `flyers` — inaczej
    # zapis z dwoma flyerami mogilby sie podac za solo.
    def test_count_not_matching_flyers_length_rejected(self):
        with self.assertRaises(ValidationError):
            validate_formation({**FORMATION_DATA, "count": 1})

    # Kontrola negatywna: sztywno 1/2/4, zgodnie z decyzja wlasciciela — zadne
    # inne N.
    def test_unsupported_count_rejected(self):
        with self.assertRaises(ValidationError):
            validate_formation({**FORMATION_DATA, "count": 3})
