import math
import os
import sys
import unittest

import numpy as np

sys.path.insert(0, os.path.dirname(__file__))
from camera import CUT, cuts, focal_from_homography, up_direction, vanishing


def towards(point, n=24, stray=6, seed=3):
    """`n` segments scattered over a 960 x 540 picture, each aiming at `point`, and `stray` that aim anywhere."""
    rng = np.random.default_rng(seed)
    lines = []
    for k in range(n + stray):
        start = rng.uniform((0, 0), (960, 540))
        aim = np.asarray(point, dtype=float) - start if k < n else rng.normal(size=2)
        end = start + aim / np.linalg.norm(aim) * rng.uniform(60, 160)
        lines.append([*start, *end])
    return np.array(lines)


def turned(axis, degrees):
    a = math.radians(degrees)
    c, s = math.cos(a), math.sin(a)
    return {'x': np.array([[1, 0, 0], [0, c, -s], [0, s, c]]), 'y': np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])}[axis]


class Vanishing(unittest.TestCase):
    def test_finds_the_point_the_lines_aim_at(self):
        # A camera looking up the tunnel: the verticals meet above the picture's middle, inside the frame.
        point, share = vanishing(towards((500, 120)))
        self.assertLess(np.linalg.norm(point[:2] / point[2] - (500, 120)), 2)
        self.assertGreater(share, 0.7)

    def test_parallel_lines_meet_at_infinity(self):
        lines = np.array([[x, 50, x, 400] for x in range(100, 900, 80)], dtype=float)
        point, share = vanishing(lines)
        # Straight up the picture and nowhere near it: the camera is level.
        d = up_direction(point, 480, 270, 960)
        np.testing.assert_allclose(d, [0, -1, 0], atol=1e-6)
        self.assertAlmostEqual(share, 1.0)

    def test_too_few_lines_say_nothing(self):
        self.assertEqual(vanishing(np.zeros((3, 4))), (None, 0.0))


class UpDirection(unittest.TestCase):
    def test_tilt_comes_back_for_the_lens_it_was_seen_through(self):
        # A camera 40° up with a focal length of 700 px sees the vanishing point f / tan(40°) above the middle.
        f, width = 700, 960
        d = up_direction(np.array([480, 270 - f / math.tan(math.radians(40)), 1.0]), 480, 270, width)
        true = np.array([d[0] * width / f, d[1] * width / f, d[2]])
        true /= np.linalg.norm(true)
        self.assertAlmostEqual(math.degrees(math.asin(true[2])), 40, places=6)
        self.assertLess(true[1], 0)

    def test_of_two_opposite_directions_the_upright_one(self):
        np.testing.assert_allclose(up_direction(np.array([0, 5, 0.0]), 0, 0, 960), [0, -1, 0])
        # Straight along the tunnel "up" is ahead, not behind.
        np.testing.assert_allclose(up_direction(np.array([0, 0, -1.0]), 0, 0, 960), [0, 0, 1])


class Cuts(unittest.TestCase):
    def test_a_jump_far_above_its_surroundings_is_a_cut(self):
        steps = [0.1] * 100
        steps[40] = 1.2
        self.assertEqual(cuts(steps, 25), [40])

    def test_a_camera_swinging_up_the_tunnel_is_not(self):
        # Half a second of steps as large as a slow cut's, but all alike: nothing stands out.
        steps = [0.1] * 40 + [CUT + 0.1] * 12 + [0.1] * 40
        self.assertEqual(cuts(steps, 25), [])


class Focal(unittest.TestCase):
    def test_a_camera_that_only_turned_gives_its_focal_length_back(self):
        f = 555.0
        k = np.diag([f, f, 1.0])
        h = k @ turned('x', 7) @ turned('y', 3) @ np.linalg.inv(k)
        first, second = focal_from_homography(h * 3.7)  # a homography comes with any scale
        self.assertAlmostEqual(first, f, places=3)
        self.assertAlmostEqual(second, f, places=3)

    def test_no_turn_settles_nothing(self):
        self.assertEqual(focal_from_homography(np.eye(3)), (None, None))


if __name__ == '__main__':
    unittest.main()
