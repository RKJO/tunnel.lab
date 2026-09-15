"""Testy podziału kąta kręgosłupa na trzy niezależne kręgi (migracja 0004)."""
from django.test import SimpleTestCase

from library.spine_split import split_arch


class SplitArchTest(SimpleTestCase):
    def test_belly_neutral(self):
        self.assertEqual(split_arch(22), (9, 8, 5))

    def test_back_neutral(self):
        self.assertEqual(split_arch(-6), (-2, -2, -2))

    def test_sit_neutral(self):
        self.assertEqual(split_arch(-8), (-3, -3, -2))

    def test_head_down_neutral(self):
        self.assertEqual(split_arch(4), (2, 1, 1))

    def test_back_fly_real_pose(self):
        self.assertEqual(split_arch(27), (11, 9, 7))

    def test_suma_zawsze_rowna_wejsciu(self):
        for value in range(-90, 91):
            lower, mid, upper = split_arch(value)
            self.assertEqual(lower + mid + upper, value)
