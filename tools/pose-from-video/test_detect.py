import json
import os
import sys
import tempfile
import unittest

import cv2
import numpy as np

sys.path.insert(0, os.path.dirname(__file__))
import blaze
from detect import (
    ROTATE,
    SPARE,
    best_in_chamber,
    body_depth,
    detect_frame,
    frame_people,
    merge_duplicates,
    parse_ranges,
    silhouettes,
    to_rotated,
    unrotate,
    wanted,
)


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


class ToRotated(unittest.TestCase):
    def test_undoes_unrotate(self):
        w, h = 100, 50
        kps = np.array([[10.0, 20.0, 1.0], [99.0, 0.0, 0.5]])
        for rot in (0, 90, 180, 270):
            np.testing.assert_array_equal(unrotate(to_rotated(kps, rot, w, h), rot, w, h), kps, str(rot))


class InTheSilhouettesBox(unittest.TestCase):
    def test_the_pose_model_reads_the_box_in_every_rotation_and_the_surest_counts(self):
        # The flyer hangs head down: a bright square at (30, 40) in the frame's box, read surest upside down.
        frame = np.zeros((100, 200, 3), np.uint8)
        frame[40, 30] = 255
        boxes = []

        class Body:
            def __call__(self, img):
                raise AssertionError('nobody is to be looked for')

            def pose_model(self, img, bboxes):
                (x0, y0, x1, y1), = bboxes
                boxes.append((x0, y0, x1, y1))
                ys, xs = np.nonzero(img[int(y0):int(y1), int(x0):int(x1), 0])
                kps = np.tile([[x0 + xs[0], y0 + ys[0]]], (26, 1)).astype(float)
                return kps[None], np.full((1, 26), 0.9 if len(boxes) == 3 else 0.4)

        (pts, score, rot), = detect_frame(frame, Body(), box=[20, 30, 60, 90])
        self.assertEqual((rot, score), (180, 0.9))
        np.testing.assert_array_equal(pts[0, :2], (30, 40))
        self.assertEqual([(x1 - x0, y1 - y0) for x0, y0, x1, y1 in boxes], [(40, 60), (60, 40), (40, 60), (60, 40)])

    def test_the_box_between_two_silhouettes_and_none_far_from_any(self):
        with tempfile.TemporaryDirectory() as folder:
            path = os.path.join(folder, 'flights.json')
            with open(path, 'w') as f:
                json.dump({'frames': [{'t': 1.0, 'box': [0, 10, 100, 210]}, {'t': 1.08, 'box': [8, 10, 108, 250]}, {'t': 1.16}]}, f)
            box_at = silhouettes(path)
        room = SPARE * 220
        np.testing.assert_allclose(box_at(1.04), [4 - room, 10 - room, 104 + room, 230 + room])
        room = SPARE * 240
        np.testing.assert_allclose(box_at(1.2), [8 - room, 10 - room, 108 + room, 250 + room])
        self.assertIsNone(box_at(1.5))


class BodyDepth(unittest.TestCase):
    def test_metres_towards_the_camera_from_the_surest_rotation(self):
        calls = []

        def pose3d(img, bboxes):
            """A stand-in for RTMW3D, sure only of its third look (the frame turned by 180): nose 36 bins before the hips."""
            calls.append((img.shape[:2], bboxes[0]))
            sure = len(calls) == 3
            simcc = np.full((1, 133, 3), 144.0)
            simcc[0, 0, 2] = 144 - 36 if sure else 144 + 36
            scores = np.full((1, 133), 0.9 if sure else 0.4)
            scores[0, 9] = 0.1  # a wrist the model did not see
            return None, scores, simcc, None

        kps, _ = person(40, 20, 20)
        z = body_depth(np.zeros((50, 100, 3), np.uint8), kps, pose3d)
        self.assertEqual(len(z), 17)
        self.assertAlmostEqual(z[0], 36 / 144 * 2.1744869, places=3)  # a lower bin is nearer: positive
        self.assertEqual((z[11], z[12]), (0.0, 0.0))
        self.assertIsNone(z[9])
        # The box follows the frame's rotation, with a margin around the points.
        shape, box = calls[1]  # turned by 90 the 100 x 50 frame stands 50 wide
        self.assertEqual(shape, (100, 50))
        self.assertTrue(0 <= box[0] < box[2] <= 50 and box[3] - box[1] > 20)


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


class FramePeople(unittest.TestCase):
    def test_everyone_surely_seen_in_the_chamber_gets_depth_and_the_flyer_is_one_of_them(self):
        looks = []

        def pose3d(img, bboxes):
            looks.append(bboxes[0])
            return None, np.full((1, 133), 0.9), np.full((1, 133, 3), 144.0), None

        flyer = person(600, 400, 200, 0.7)
        other = person(300, 300, 100, 0.5)
        guess = person(500, 500, 400, 0.2)  # a reflection in the glass
        outside = person(50, 50, 100, 0.9)
        found = [(k, s, r) for (k, s), r in zip([flyer, other, guess, outside], (0, 90, 0, 0))]
        best, chosen, persons = frame_people(np.zeros((800, 1000, 3), np.uint8), found, (200, 200, 900, 700), pose3d)
        self.assertIs(best[0], flyer[0])
        self.assertEqual([p['rot'] for p in persons], [0, 90])
        self.assertEqual(persons[0], chosen)
        self.assertEqual(chosen['score'], 0.7)
        self.assertEqual(len(chosen['kps']), 17)
        self.assertEqual(chosen['z'][11], 0.0)
        self.assertEqual(len(looks), 2 * 4)  # body_depth once per person, four rotations each

    def test_only_a_guess_is_chosen_but_not_listed(self):
        def pose3d(img, bboxes):
            return None, np.full((1, 133), 0.9), np.full((1, 133, 3), 144.0), None

        guess = person(500, 500, 400, 0.2)
        best, chosen, persons = frame_people(np.zeros((800, 1000, 3), np.uint8), [(guess[0], 0.2, 0)], (0, 0, 1000, 800), pose3d)
        self.assertEqual((chosen['score'], persons), (0.2, []))
        self.assertEqual(frame_people(np.zeros((8, 10, 3), np.uint8), [], (0, 0, 10, 8), pose3d), (None, None, []))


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


class BrightestSpot:
    """Stands in for BlazePose's network: every one of its points is the brightest spot of the picture it is given."""
    def set_tensor(self, _, picture):
        self.picture = picture[0].mean(axis=2)

    def invoke(self):
        pass

    def get_tensor(self, which):
        if which == 'anybody':
            return np.array([[0.9]])
        y, x = np.unravel_index(self.picture.argmax(), self.picture.shape)
        return np.tile([x, y, 0, 4.0, 4.0], 39)[None]


class BlazePose(unittest.TestCase):
    def reader(self):
        r = blaze.Blaze.__new__(blaze.Blaze)
        r.net, r.takes, r.gives, r.lighter = BrightestSpot(), 0, {(1, 195): 'points', (1, 1): 'anybody'}, np.arange(256, dtype=np.uint8)
        return r

    def test_points_go_back_to_the_film_whatever_the_turn(self):
        picture = np.zeros((300, 400, 3), np.uint8)
        cv2.circle(picture, (230, 120), 3, (255, 255, 255), -1)
        for degrees in (0, 37, 90, 180, 270):
            points, seen, anybody = self.reader().look(picture, 200, 150, 260, np.radians(degrees))
            np.testing.assert_allclose(points[0], (230, 120), atol=2.5, err_msg=str(degrees))
            self.assertAlmostEqual(seen[0], blaze.sure(4.0) ** 2)
            self.assertEqual(anybody, 0.9)

    def test_the_surest_way_up_is_read_again_and_put_in_halpes_order(self):
        r = self.reader()
        asked = []

        def look(_, x, y, side, angle):
            asked.append((x, y, side, round(np.degrees(angle)) % 360))
            points = np.column_stack([np.arange(39.0), 2 * np.arange(39.0)])
            points[33], points[34] = (100, 100), (200, 100)  # his length lies to the right: he stands when the square is turned by 90
            again = side != 1.25 * 80
            return points, np.full(39, 0.95 if again else 0.8), 1.0 if again or asked[-1][3] == 90 else 0.3
        r.look = look
        kps, score, rotation = r.read(np.zeros((10, 10, 3), np.uint8), [60, 80, 140, 120])
        self.assertEqual([a[3] for a in asked[:4]], [0, 270, 180, 90])
        self.assertEqual((asked[4][:3], asked[4][3], rotation), ((100, 100, 250), 90, 270))
        self.assertAlmostEqual(score, 0.95)
        self.assertEqual(kps[5].tolist(), [11, 22, 0.95])  # the left shoulder
        self.assertEqual(kps[18][:2].tolist(), [11.5, 23])  # the neck, halfway between the shoulders
        self.assertEqual(kps[17][2], 0)  # nobody told him where the crown is


if __name__ == '__main__':
    unittest.main()
