"""Testy przekształcenia pustych `poseId` w jawne neutralne."""
from django.test import SimpleTestCase

from library.backfill import fill_inherited_poses

CATEGORIES = {"back-fly": "back", "sit-drill": "sit"}


def waypoint(t, pose_id=None):
    at = {"x": 0, "y": 1.2, "z": 0}
    return {"t": t, "at": at, "poseId": pose_id} if pose_id else {"t": t, "at": at}


class FillInheritedPosesTest(SimpleTestCase):
    def test_puste_poseid_staje_sie_neutralna_kategorii_poprzednika(self):
        waypoints = [waypoint(0), waypoint(1, "back-fly"), waypoint(2), waypoint(3)]
        filled = fill_inherited_poses(waypoints, CATEGORIES)
        self.assertEqual(
            [k["poseId"] for k in filled],
            ["back-neutral", "back-fly", "back-neutral", "back-neutral"],
        )

    def test_luka_na_poczatku_bierze_kategorie_z_pierwszej_ulozonej(self):
        waypoints = [waypoint(0), waypoint(1, "sit-drill")]
        filled = fill_inherited_poses(waypoints, CATEGORIES)
        self.assertEqual([k["poseId"] for k in filled], ["sit-neutral", "sit-drill"])

    def test_kazda_luka_bierze_swojego_poprzednika(self):
        waypoints = [waypoint(0, "back-fly"), waypoint(1), waypoint(2, "sit-drill"), waypoint(3)]
        filled = fill_inherited_poses(waypoints, CATEGORIES)
        self.assertEqual(
            [k["poseId"] for k in filled],
            ["back-fly", "back-neutral", "sit-drill", "sit-neutral"],
        )

    # Kontrola negatywna: bez niej test przechodziłby także funkcji, która
    # przepisuje KAŻDY waypoint i gubi wybór autora.
    def test_tor_z_pelnymi_pozycjami_wychodzi_nietkniety(self):
        waypoints = [waypoint(0, "back-fly"), waypoint(1, "sit-drill")]
        self.assertEqual(fill_inherited_poses(waypoints, CATEGORIES), waypoints)

    # Kontrola negatywna: nie ma z czego wyprowadzić kategorii, więc nic nie zgadujemy.
    def test_tor_bez_zadnego_ulozonego_waypointu_zostaje_bez_zmian(self):
        waypoints = [waypoint(0), waypoint(1)]
        self.assertEqual(fill_inherited_poses(waypoints, CATEGORIES), waypoints)

    # Osierocone odniesienie nie jest zrodlem kategorii — nie ma takiej pozycji.
    def test_nieznana_pozycja_nie_sluzy_za_zrodlo(self):
        waypoints = [waypoint(0), waypoint(1, "skasowana")]
        self.assertEqual(fill_inherited_poses(waypoints, CATEGORIES), waypoints)
