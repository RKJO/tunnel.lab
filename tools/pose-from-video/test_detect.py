import os
import sys
import unittest

import cv2
import numpy as np

sys.path.insert(0, os.path.dirname(__file__))
from detect import ROTATE, best_in_chamber, merge_duplicates, parse_ranges, unrotate, wanted


def person(cx, cy, size, score=0.8):
    """17 COCO points on a square around (cx, cy); hips (11, 12) at the centre."""
    kps = np.zeros((17, 3))
    kps[:, 0] = cx + np.linspace(-size / 2, size / 2, 17)
    kps[:, 1] = cy + np.linspace(-size / 2, size / 2, 17)
    kps[11, :2] = kps[12, :2] = (cx, cy)
    kps[:, 2] = score
    return kps, score


class Unrotate(unittest.TestCase):
    def test_roundtrip_against_cv2(self):
        w, h = 100, 50
        img = np.zeros((h, w), np.uint8)
        img[20, 10] = 255
        for rot in (90, 180, 270):
            ys, xs = np.nonzero(cv2.rotate(img, ROTATE[rot]))
            kps = np.array([[xs[0], ys[0], 1.0]])
            back = unrotate(kps, rot, w, h)
            self.assertEqual(tuple(back[0, :2]), (10, 20), rot)

    def test_zero_is_identity(self):
        kps = np.array([[3.5, 7.25, 0.9]])
        np.testing.assert_array_equal(unrotate(kps, 0, 100, 50), kps)


class BestInChamber(unittest.TestCase):
    def test_ignores_outside(self):
        outside = person(50, 50, 300, score=0.95)  # bigger and surer, but hips outside
        inside = person(500, 400, 100, score=0.6)
        best = best_in_chamber([outside, inside], (200, 200, 800, 600))
        self.assertIs(best[0], inside[0])

    def test_largest_inside_wins(self):
        small = person(400, 400, 80, score=0.9)
        big = person(600, 400, 200, score=0.5)
        self.assertIs(best_in_chamber([small, big], (0, 0, 1000, 1000))[0], big[0])

    def test_small_sure_flyer_beats_a_guess_as_big_as_the_chamber(self):
        # Wide shot through the glass: the detector "sees" a person in the chamber's frame, score ~0.2.
        phantom = person(500, 500, 500, score=0.19)
        flyer = person(450, 300, 150, score=0.69)
        self.assertIs(best_in_chamber([phantom, flyer], (0, 0, 1000, 1000))[0], flyer[0])
        # Nobody surely seen: the surest guess, so the frame's score says how little there is.
        other = person(300, 300, 100, score=0.25)
        self.assertIs(best_in_chamber([phantom, other], (0, 0, 1000, 1000))[0], other[0])

    def test_none(self):
        self.assertIsNone(best_in_chamber([person(50, 50, 10)], (200, 200, 800, 600)))
        self.assertIsNone(best_in_chamber([], (0, 0, 10, 10)))


class MergeDuplicates(unittest.TestCase):
    def test_same_person_from_two_rotations_keeps_higher_score(self):
        a, b = person(500, 400, 200, 0.5), person(505, 400, 200, 0.7)
        other = person(100, 100, 50, 0.6)
        out = merge_duplicates([(a[0], a[1], 0), (b[0], b[1], 180), (other[0], other[1], 0)])
        self.assertEqual(sorted(r for _, _, r in out), [0, 180])
        self.assertIn(0.7, [s for _, s, _ in out])


class Ranges(unittest.TestCase):
    def test_only_the_listed_seconds_are_read(self):
        ranges = parse_ranges('0.5-9,12-15.5')
        self.assertEqual(ranges, [(0.5, 9.0), (12.0, 15.5)])
        self.assertEqual([wanted(t, ranges) for t in (0.4, 0.5, 8.9, 9.0, 12.0, 15.5)], [False, True, True, False, True, False])

    def test_no_ranges_means_the_whole_film(self):
        self.assertIsNone(parse_ranges(None))
        self.assertTrue(wanted(123.0, None))


if __name__ == '__main__':
    unittest.main()
