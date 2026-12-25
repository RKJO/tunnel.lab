import os
import sys
import unittest

import numpy as np

sys.path.insert(0, os.path.dirname(__file__))
from flights import LEAD, Eye, background, cut, in_chamber

METRE = 50  # pixels
SIZE = (200, 320)  # height, width
# The chamber takes the picture's middle; the doorway stands at its right-hand side.
REGIONS = {'width': 320, 'height': 200, 'metre': METRE, 'chamber': [[60, -400], [260, -400], [260, 190], [60, 190]], 'door': [[220, 90], [260, 90], [260, 190], [220, 190]]}


def hall(seed=1):
    """The empty chamber: an uneven dark picture with a bright post across it."""
    rng = np.random.default_rng(seed)
    picture = np.repeat(np.repeat(rng.integers(40, 80, (20, 32, 3)), 10, axis=0), 10, axis=1).astype(np.uint8)
    picture[:, 150:153] = 200
    return picture


def filmed(back, box=None, colour=(20, 30, 180), noise=3, light=1.0, seed=0):
    """A frame of the film: the flyer as a filled box over the chamber, the camera's noise and its exposure."""
    picture = back.astype(float)
    if box:
        x0, y0, x1, y1 = box
        picture[y0:y1, x0:x1] = colour
    rng = np.random.default_rng(seed)
    return np.clip(picture * light + rng.normal(0, noise, picture.shape), 0, 255).astype(np.uint8)


def flying(k):
    """The flyer's box in frame `k`: 20 x 40 px, somewhere else in every frame."""
    x, y = 70 + 37 * k % 130, 30 + 53 * k % 110
    return x, y, x + 20, y + 40


class Background(unittest.TestCase):
    def test_a_flyer_in_every_frame_leaves_no_trace(self):
        back = hall()
        found, restless = background([filmed(back, flying(k), seed=k) for k in range(31)])
        self.assertLess(np.abs(found.astype(int) - back).mean(), 2)
        self.assertLess(np.abs(found.astype(int) - back).max(), 12)
        self.assertLess(np.median(restless), 8)

    def test_a_light_that_wavers_is_restless(self):
        back = hall()
        frames = [filmed(back, seed=k) for k in range(31)]
        for k, frame in enumerate(frames):
            frame[20:40, 100:120] = 130 + 40 * np.sin(k)
        _, restless = background(frames)
        self.assertGreater(restless[20:40, 100:120].min(), 5 * np.median(restless))


class Silhouette(unittest.TestCase):
    def setUp(self):
        self.back = hall()
        self.eye = Eye(self.back, np.full(SIZE, 3, np.float32), REGIONS)

    def test_the_flyer_comes_back_with_his_size_and_place(self):
        s = self.eye.silhouette(filmed(self.back, (100, 50, 120, 90)))
        self.assertAlmostEqual(s['area'], 20 * 40 / METRE ** 2, delta=0.04)
        np.testing.assert_allclose(s['box'], (100, 50, 120, 90), atol=2)
        np.testing.assert_allclose(s['middle'], (109.5, 69.5), atol=1)
        self.assertTrue(in_chamber(s))

    def test_a_camera_that_changed_its_exposure_sees_nobody_new(self):
        self.assertIsNone(self.eye.silhouette(filmed(self.back, light=1.25)))

    def test_nobody_outside_the_chamber_counts(self):
        self.assertIsNone(self.eye.silhouette(filmed(self.back, (10, 50, 40, 120))))

    def test_a_post_across_him_does_not_cut_him_in_two(self):
        frame = filmed(self.back, (135, 50, 170, 90))
        frame[:, 146:157] = self.back[:, 146:157]
        s = self.eye.silhouette(frame)
        np.testing.assert_allclose(s['box'], (135, 50, 170, 90), atol=2)

    def test_dark_legs_belong_to_him_but_a_faint_shadow_alone_is_nobody(self):
        frame = filmed(self.back, noise=0)
        frame[90:130, 102:118] = np.clip(self.back[90:130, 102:118].astype(int) - 16, 0, 255)  # legs
        self.assertIsNone(self.eye.silhouette(frame))
        frame[50:92, 100:120] = (20, 30, 180)
        np.testing.assert_allclose(self.eye.silhouette(frame)['box'], (100, 50, 120, 130), atol=2)

    def test_regions_of_a_larger_picture_fit_a_smaller_film(self):
        double = {'width': 640, 'height': 400, 'metre': 2 * METRE, **{k: (2 * np.array(REGIONS[k])).tolist() for k in ('chamber', 'door')}}
        s = Eye(self.back, np.full(SIZE, 3, np.float32), double).silhouette(filmed(self.back, (100, 50, 120, 90)))
        self.assertAlmostEqual(s['area'], 20 * 40 / METRE ** 2, delta=0.04)

    def test_somebody_in_the_doorway_is_not_in_the_chamber(self):
        self.assertFalse(in_chamber(self.eye.silhouette(filmed(self.back, (228, 110, 252, 185)))))
        self.assertFalse(in_chamber(self.eye.silhouette(filmed(self.back))))

    def test_the_flyer_goes_before_the_ghost_he_left_at_the_door(self):
        # He stood there for most of the film: the background holds him, and his place differs while he flies.
        back = self.back.copy()
        back[100:188, 224:256] = (20, 30, 180)
        eye = Eye(back, np.full(SIZE, 3, np.float32), REGIONS)
        s = eye.silhouette(filmed(self.back, (100, 50, 120, 90)))
        np.testing.assert_allclose(s['box'], (100, 50, 120, 90), atol=2)
        self.assertTrue(in_chamber(s))


def film(*parts, rate=12.5):
    """Frames for `cut` from (seconds, what he does): 'fly', 'door' or 'gone'."""
    frames = []
    for seconds, does in parts:
        for _ in range(round(seconds * rate)):
            t = len(frames) / rate
            middle = [160 + 60 * np.sin(2 * t), 100] if does == 'fly' else [240, 140]
            frames.append({'t': round(t, 3), 'inside': does == 'fly', **({} if does == 'gone' else {'middle': middle})})
    return frames


class Cut(unittest.TestCase):
    def test_a_flight_runs_from_the_door_to_the_door(self):
        frames = film((5, 'door'), (8, 'fly'), (3, 'door'), (4, 'gone'), (3, 'door'), (6, 'fly'), (5, 'door'))
        (a, b), (c, d) = cut(frames, METRE)
        np.testing.assert_allclose([a, b, c, d], [5 - LEAD, 13 + LEAD, 23 - LEAD, 29 + LEAD], atol=0.15)

    def test_nobody_seen_ends_the_reach(self):
        (a, b), = cut(film((4, 'gone'), (0.8, 'door'), (6, 'fly'), (0.4, 'door'), (4, 'gone')), METRE)
        np.testing.assert_allclose([a, b], [4, 11.2], atol=0.15)

    def test_passing_in_front_of_the_door_does_not_cut(self):
        frames = film((3, 'door'), (4, 'fly'), (0.7, 'door'), (4, 'fly'), (3, 'door'))
        self.assertEqual(len(cut(frames, METRE)), 1)

    def test_a_short_moment_at_the_door_is_shared(self):
        (_, b), (c, _) = cut(film((3, 'door'), (5, 'fly'), (2, 'door'), (5, 'fly'), (3, 'door')), METRE)
        self.assertAlmostEqual(b, c, delta=0.1)
        self.assertAlmostEqual(b, 9, delta=0.1)

    def test_leaning_in_or_hanging_in_one_place_is_not_a_flight(self):
        self.assertEqual(cut(film((3, 'door'), (1.5, 'fly'), (3, 'door')), METRE), [])
        still = film((3, 'door'), (6, 'fly'), (3, 'door'))
        for f in still:
            f['middle'] = [200, 100]
        self.assertEqual(cut(still, METRE), [])


if __name__ == '__main__':
    unittest.main()
