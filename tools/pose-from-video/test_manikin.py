"""The manikin on a flight whose every joint is known: drawn into three films by hand, with none of model.c in the drawing."""
import json
import os
import subprocess
import sys
import tempfile
import unittest

import cv2
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from manikin import again, model, run, search
from manikin.clock import crossing, shifts, ways_at
from manikin.cuts import Film, Flight, Lens, glimpses, lying, trunks
from manikin.facing import ANGLES, WAYS, round_him, settled, zeros
from manikin.model import (ANKLE_L, ANKLE_R, ELBOW_L, ELBOW_R, FRONT, HAND_L, HAND_R, HEAD, HEEL_L, HEEL_R, HIP_L, HIP_R, HIPS, KNEE_L, KNEE_R, MID, NECK,
                           SHOULDER_L, SHOULDER_R, TOE_L, TOE_R, WRIST_L, WRIST_R, from_points, held, joints, limb_turn, quaternion, spun, standing, turns,
                           unit, upended)

FPS = 25
SMALL = 0.5  # the films are half the size the cameras were measured in
SUIT, RED, SHOE, SHELL, VISOR = (40, 38, 42), (50, 45, 190), (225, 228, 230), (232, 235, 238), (45, 35, 30)


def camera(name):
    with open(os.path.join(HERE, 'cameras', f'flyspot-{name}.json')) as f:
        c = json.load(f)
    return {**c, 'width': int(c['width'] * SMALL), 'height': int(c['height'] * SMALL), 'focal': c['focal'] * SMALL, 'centre': [v * SMALL for v in c['centre']]}


CAMERAS = [camera(n) for n in ('centreline', 'ring', 'sideline')]


def posed(at, up, ahead, arms=((0.75, 0.6, 0.25), (0.75, 0.6, 0.25)), legs=((0.12, -1, 0.15), (0.12, -1, 0.35)), knees=(0.3, 0.7)):
    """A body there, along `up`, its chest looking `ahead`; arms and thighs along directions of his own frame (out, up, ahead)."""
    body = np.zeros(model.SIZE_OF_STATE, np.float32)
    q = body[3:31].reshape(7, 4)
    q[:, 3] = 1
    axes = standing(np.array(up, float), np.cross(np.array(up, float), np.array(ahead, float)))
    q[0] = quaternion(axes)
    body[:3] = at
    body[31:] = 0.3, 0.3, *knees, 0.6, 0.6
    for k, (arm, leg) in enumerate(zip(arms, legs)):
        side = np.array([1 - 2 * k, 1, 1])
        q[3 + k], q[5 + k] = limb_turn(unit(np.array(arm, float) * side)), limb_turn(unit(np.array(leg, float) * side))
    return body


def painted(picture, lens, body):
    """The flyer drawn as rows of discs along his bones, the far ones first, and his helmet as a ball with a dark visor."""
    J = joints(body).astype(float)
    s = model.size
    bones = [(HIPS, NECK, 0.1, 0.09, SUIT), (HIP_L, SHOULDER_L, 0.085, 0.06, SUIT), (HIP_R, SHOULDER_R, 0.085, 0.06, SUIT)]
    for a, b, c, d in ((SHOULDER_L, ELBOW_L, WRIST_L, HAND_L), (SHOULDER_R, ELBOW_R, WRIST_R, HAND_R)):
        bones += [(a, b, 0.052, 0.045, SUIT), (b, c, 0.045, 0.036, RED), (c, d, 0.04, 0.036, SHOE)]
    for a, b, c, d, e in ((HIP_L, KNEE_L, ANKLE_L, HEEL_L, TOE_L), (HIP_R, KNEE_R, ANKLE_R, HEEL_R, TOE_R)):
        bones += [(a, b, 0.085, 0.06, SUIT), (b, c, 0.058, 0.045, RED), (d, e, 0.045, 0.04, SHOE)]
    discs = [(J[a] + (J[b] - J[a]) * k / 14, (p + (q - p) * k / 14) * s, colour) for a, b, p, q, colour in bones for k in range(15)]
    _, head = turns(body)
    k = np.arange(1500) + 0.5
    high, way = np.arccos(1 - 2 * k / 1500), np.pi * (1 + 5 ** 0.5) * k
    ball = np.stack([np.cos(way) * np.sin(high), np.cos(high), np.sin(way) * np.sin(high)], 1)
    seen = ball[(ball @ head.T) @ (J[HEAD] - lens.at) < 0]
    for spot in seen:
        visor = spot[2] > 0 and (spot[0] / 0.9) ** 2 + ((spot[1] + 0.08) / 0.44) ** 2 < 1
        discs.append((J[HEAD] + 0.132 * head @ spot, 0.014, VISOR if visor else SHELL))
    discs.sort(key=lambda d: -np.linalg.norm(d[0] - lens.at))
    pixels, ahead = lens.draw(np.array([d[0] for d in discs]))
    for (place, radius, colour), pixel, far in zip(discs, pixels, ahead):
        if far > 0.2 and (np.abs(pixel) < 4000).all():
            scale = lens.focal / np.linalg.norm(place - lens.at)
            cv2.circle(picture, tuple(int(round(v * 8)) for v in pixel), max(4, int(radius * scale * 8)), colour, -1, cv2.LINE_AA, 3)
    return picture


def hall(lens, seed):
    """The chamber behind him: a coarse coloured pattern, so that he crosses light places and dark ones."""
    rng = np.random.default_rng(seed)
    small = rng.integers(60, 190, (lens.height // 30, lens.width // 30, 3)).astype(np.uint8)
    return cv2.resize(small, (lens.width, lens.height), interpolation=cv2.INTER_CUBIC)


def flown(t):
    """The test's flight: a carve head up, inface all along, the arms raised, one of them coming down half way."""
    way = 0.6 + 1.5 * t
    at = np.array([1.1 * np.cos(way), 1.5 + 0.15 * np.sin(2 * t), 1.1 * np.sin(way)])
    inwards = np.array([-np.cos(way), 0, -np.sin(way)])
    down = np.clip((t - 1.0) / 0.4, 0, 1)
    return posed(at, np.array([0, 1.0, 0]) + 0.25 * inwards, inwards - np.array([0, 0.25, 0]), arms=((0.6, 0.8 - 1.0 * down, 0.2 + 0.3 * down), (0.5, 0.85, 0.15)))


def seen_by(lens, body, rng, size=112):
    """What cuts.py cuts out of a film that shows `body`, and the empty hall behind it."""
    back = hall(lens, 9)
    picture = np.clip(painted(back.copy(), lens, body) + rng.normal(0, 3, back.shape), 0, 255).astype(np.uint8)
    place = (joints(body)[HIPS] + joints(body)[NECK]).astype(float) / 2
    pixel = lens.draw(place)[0][0]
    zoom = size / (2 * 1.2 * lens.focal / np.linalg.norm(place - lens.at))
    take = np.float32([[zoom, 0, size / 2 - pixel[0] * zoom], [0, zoom, size / 2 - pixel[1] * zoom]])
    cut = lambda p, how=cv2.INTER_AREA: cv2.warpAffine(p, take, (size, size), flags=how)
    return {'picture': cut(picture), 'empty': cut(back), 'inside': cut(np.full(back.shape[:2], 255, np.uint8), cv2.INTER_NEAREST), 'zoom': float(zoom), 'at': np.float32(pixel), 'late': 0.0}


def off(a, b):
    return float(np.degrees(np.arccos(np.clip(unit(a) @ unit(b), -1, 1))))


class Body(unittest.TestCase):
    def setUp(self):
        model.setup(1.7, 2.1336)
        self.bodies = [flown(t) for t in (0, 0.8, 1.6)] + [posed((0.3, 1.8, -0.4), (0.1, -1, 0.2), (1, 0.1, 0.1))]

    def test_a_limb_points_where_it_is_told(self):
        rng = np.random.default_rng(3)
        for body in self.bodies:
            for legs, (a, b, c) in ((False, (SHOULDER_L, ELBOW_L, WRIST_L)), (True, (HIP_L, KNEE_L, ANKLE_L))):
                for side in (0, 1):
                    upper = unit(rng.normal(size=3))
                    lower = unit(upper + 0.8 * unit(rng.normal(size=3)))
                    J = joints(held(body, legs, side, upper, lower))
                    self.assertLess(off(J[b + side] - J[a + side], upper), 1.5)
                    self.assertLess(off(J[c + side] - J[b + side], lower), 1.5)

    def test_half_a_turn_changes_sides_and_leaves_the_limbs(self):
        for body in self.bodies:
            J, K = joints(body), joints(spun(body, 180))
            self.assertGreater(off(J[FRONT] - J[MID] - (J[NECK] - J[MID]) * 0.86, K[FRONT] - K[MID] - (K[NECK] - K[MID]) * 0.86), 170)
            self.assertLess(np.linalg.norm(J[HEAD] - K[HEAD]), 0.05)
            for a, b in ((KNEE_L, KNEE_R), (ELBOW_L, ELBOW_R)):
                self.assertLess(np.linalg.norm(J[a] - K[b]), 0.12)

    def test_upended_puts_the_head_where_the_feet_were(self):
        J, K = joints(self.bodies[0]), joints(upended(self.bodies[0]))
        self.assertLess(np.linalg.norm(K[HEAD] - (J[ANKLE_L] + J[ANKLE_R]) / 2), 0.25)
        self.assertLess(np.linalg.norm(J[HEAD] - (K[ANKLE_L] + K[ANKLE_R]) / 2), 0.25)

    def test_points_out_of_a_body_and_back(self):
        for body in self.bodies:
            points = run.points_of(body)
            self.assertIsNone(points[1])
            again = from_points(points)
            J, K = joints(body), joints(again)
            for j in (HIPS, NECK, KNEE_L, KNEE_R, ANKLE_L, ANKLE_R):
                self.assertLess(np.linalg.norm(J[j] - K[j]), 0.06)
            self.assertLess(off(turns(body)[0][:, 2], turns(again)[0][:, 2]), 5)
        self.assertIsNone(from_points([None] * 26))

    def test_model_c_draws_where_the_lens_does(self):
        radial = {**CAMERAS[0], 'lens': 'radial', 'distortion': [0.05, -0.01]}
        for file in (*CAMERAS, radial):
            lens = Lens(file)
            for body in self.bodies:
                J = joints(body).astype(float)
                pixels, ahead = lens.draw(J)
                if ahead.min() < 0.5 or np.degrees(np.arctan2(np.linalg.norm(pixels[HIPS] - lens.centre), lens.focal)) > 50:
                    continue
                cut = {'zoom': 0.25, 'at': np.float32(pixels[HIPS]), 'late': 0.0}
                own = model.drawn(body, (model.Camera * 1)(model.camera(file)), [{0: cut}], 0)[0]
                rows, cols = np.nonzero(own == model.HELMET)
                if len(rows) > 12:  # the shoulders may hide some of the ball, so its middle is that of the circle round what is seen
                    found = np.array(cv2.minEnclosingCircle(np.stack([cols, rows], 1).astype(np.float32))[0])
                    self.assertLess(np.linalg.norm(found - model.PX / 2 - 0.25 * (pixels[HEAD] - pixels[HIPS])), 1.2)


class Silhouettes(unittest.TestCase):
    def test_they_say_how_he_lies_whichever_way_up(self):
        model.setup(1.7, 2.1336)
        rng = np.random.default_rng(2)
        lenses = [Lens(c) for c in CAMERAS]
        bodies = [flown(0.4), posed((0.4, 1.5, -0.3), (0.3, -1, 0.1), (1, 0.2, 0.1)), posed((-0.2, 1.4, 0.3), (1, 0.15, 0.2), (0, -1, 0))]  # head up, head down, on his belly
        cuts = [{k: seen_by(lens, b, rng) for k, b in enumerate(bodies)} for lens in lenses]
        middle = [(joints(b)[HIPS] + joints(b)[NECK]) / 2 + np.array([0.15, 0.1, -0.1]) for b in bodies]  # known only about
        for body, (where, along, clear) in zip(bodies, lying(lenses, cuts, middle)):
            J = joints(body).astype(float)
            self.assertLess(min(off(along, J[NECK] - J[HIPS]), off(-along, J[NECK] - J[HIPS])), 25)
            self.assertLess(np.linalg.norm(where - J[[HIPS, NECK, HEAD, KNEE_L, KNEE_R]].mean(0)), 0.25)
            self.assertGreater(clear, search.CLEAR)
            K = joints(model.lain(where, along if off(along, J[NECK] - J[HIPS]) < 90 else -along)).astype(float)
            self.assertLess(np.linalg.norm(K[HEAD] - J[HEAD]), 0.4)

    def test_one_film_alone_says_nothing(self):
        cut = seen_by(Lens(CAMERAS[0]), flown(0.4), np.random.default_rng(2))
        self.assertEqual(lying([Lens(c) for c in CAMERAS], [{0: cut}, {}, {}], [np.array([1.0, 1.5, 0.6])]), [None])


class Clocks(unittest.TestCase):
    def setUp(self):
        self.lenses = [Lens(c) for c in CAMERAS]
        self.way = lambda t: np.stack([1.1 * np.cos(2.4 * t), 1.6 + 0.4 * np.sin(1.7 * t), 1.1 * np.sin(2.4 * t)], 1)

    def lines(self, late, noise, seed=0):
        rng, out = np.random.default_rng(seed), []
        for start in (3.0, 40.0, 90.0):
            t = start + np.arange(0, 5, 0.04)
            seen = []
            for lens, d in zip(self.lenses, late):
                way = self.way(t) + rng.normal(0, noise, (len(t), 3)) - lens.at  # shown at t, but thought to be shown d(t) sooner
                seen.append((t - t[0] - d(t), way / np.linalg.norm(way, axis=1)[:, None]))
            out.append((t, seen))
        return out

    def test_the_films_are_lined_up_on_the_helmet(self):
        late = [lambda t: 0 * t, lambda t: 0.06 - 0.0004 * t, lambda t: -0.05 + 0 * t]
        found, middle, before, after = shifts(self.lenses, self.lines(late, 0.02))
        for (at, rate), d in zip(found, late):
            for t in (3.0, 50.0, 95.0):
                self.assertLess(abs(at + rate * (t - middle) - d(np.array(t))), 0.012)
        self.assertLess(after, 0.6 * before)

    def test_lines_of_sight_cross_where_he_is(self):
        t = np.arange(0, 1, 0.1)
        ways = [(self.way(t) - lens.at) / np.linalg.norm(self.way(t) - lens.at, axis=1)[:, None] for lens in self.lenses]
        ways[0][2] = ways[1][2] = np.nan
        place, off_ = crossing(self.lenses, ways)
        self.assertLess(np.nanmax(np.abs(place - self.way(t))), 1e-6)
        self.assertEqual(np.isnan(off_).tolist(), [k == 2 for k in range(len(t))])
        self.assertTrue(np.isnan(ways_at((t, ways[2]), np.array([-0.1, 0.35, 1.2]), pause=0.2)[[0, 2]]).all())

    def test_a_lens_reads_back_what_it_draws(self):
        for file in (*CAMERAS, {**CAMERAS[0], 'lens': 'radial', 'distortion': [0.05, -0.01]}):
            lens = Lens(file)
            places = lens.at + (self.way(np.arange(0, 3, 0.3)) - lens.at) * 1.0
            pixels, ahead = lens.draw(places)
            seen = ahead > 1
            true = (places - lens.at) / np.linalg.norm(places - lens.at, axis=1)[:, None]
            self.assertLess(np.abs(lens.ways(pixels)[seen] - true[seen]).max(), 1e-6)


class Again(unittest.TestCase):
    """The detector asked once more about a body whose place is known."""

    def setUp(self):
        model.setup(1.7, 2.1336)
        self.bodies = [flown(0.4), posed((0.4, 1.5, -0.3), (0.3, -1, 0.1), (1, 0.2, 0.1))]  # head up, head down
        self.points = [run.points_of(b) for b in self.bodies]

    def test_he_stands_in_the_square_he_is_read_in(self):
        class Shown:
            lens = Lens(CAMERAS[1])
            wanted = staticmethod(lambda flights: {7: [(0, 0, 0.0)], 9: [(0, 1, 0.0)]})
            read = staticmethod(lambda wanted: ((j, 'picture') for j in sorted(wanted)))
        asked = []
        out = again.standing(Shown, lambda *square: asked.append(square) or 'read', [None], [self.bodies], 1.7)
        self.assertEqual(out, [{0: 'read', 1: 'read'}])
        for body, (picture, x, y, side, angle) in zip(self.bodies, asked):
            self.assertEqual(picture, 'picture')
            J = joints(body).astype(float)
            pixels = Shown.lens.draw(J)[0] - [x, y]
            turned = pixels @ np.array([[np.cos(angle), -np.sin(angle)], [np.sin(angle), np.cos(angle)]])  # into the square's own axes
            self.assertLess(turned[HEAD][1], turned[HIPS][1] - 0.2 * side)
            self.assertGreater((turned[ANKLE_L] + turned[ANKLE_R])[1] / 2, turned[HIPS][1] + 0.2 * side)
            self.assertLess(np.abs(turned[[HEAD, ANKLE_L, ANKLE_R, KNEE_L, KNEE_R]]).max(), side / 2)

    def test_the_face_is_where_the_films_agree_on_it(self):
        lenses = [Lens(c) for c in CAMERAS]
        read = []
        for lens in lenses:
            own = {}
            for k, points in enumerate(self.points):
                kps = np.zeros((26, 3))
                for i in (0, 3, 4):
                    kps[i] = [*lens.draw(np.array(points[i][:3]))[0][0], 0.8]
                own[k] = kps
            read.append(own)
        read[0][1][3, :2] = lenses[0].draw(np.array(self.points[1][15][:3]))[0][0]  # one film took a foot for an ear
        found = again.faces(lenses, read, 3)
        for i in (0, 3, 4):
            self.assertLess(np.linalg.norm(np.array(found[0][i][:3]) - self.points[0][i][:3]), 0.01)
        self.assertEqual([f is None for f in found], [False, True, True])


class Pictures(unittest.TestCase):
    def test_a_blurred_arm_is_an_arm_and_an_empty_wall_is_not(self):
        rng = np.random.default_rng(0)
        wall = np.full((model.PX, model.PX, 3), 170, np.uint8)
        picture = wall.astype(float)
        picture[40:50] = 0.5 * 170 + 0.5 * np.array(SUIT)  # an arm that crossed these rows in half of the exposure
        picture = np.clip(picture + rng.normal(0, 3, picture.shape), 0, 255).astype(np.uint8)
        cut = {'picture': picture, 'empty': wall, 'inside': np.full(wall.shape[:2], 255, np.uint8)}
        suit = np.clip(rng.normal(SUIT, 6, (3000, 3)), 0, 255).astype(np.uint8)
        looks = model.Colours({part: [suit] for part in range(1, model.PARTS)}).looks(cut)
        self.assertGreater(np.median(looks[model.FOREARM - 1][42:48]), 60)
        self.assertLess(np.median(looks[model.FOREARM - 1][70:]), -60)
        cut['inside'][:, :20] = 0
        self.assertTrue((model.Colours({part: [suit] for part in range(1, model.PARTS)}).looks(cut)[:, :, :20] == 0).all())

    def test_evidence_nearby_counts_a_little_less(self):
        looks = np.full((model.PARTS - 1, model.PX, model.PX), -90, np.int8)
        looks[model.HAND - 1, 50, 50] = 100
        wide = model.nearby(looks, 2, (12, 30))
        self.assertEqual([int(wide[model.HAND - 1, 50, x]) for x in (50, 51, 52, 53)], [100, 88, 70, -60])
        self.assertEqual(int(wide[model.TRUNK - 1, 50, 51]), -90)


class Facing(unittest.TestCase):
    def test_a_few_wrong_moments_do_not_turn_him_round(self):
        right = np.array([3 * np.cos(ANGLES - 1.0)] * 60)
        right[20:26] = 3 * np.cos(ANGLES - 1.0 - np.pi)
        way = settled(list(right), [np.zeros(WAYS)] * 60)
        self.assertLess(max(abs((ANGLES[p] - 1.0 + np.pi) % (2 * np.pi) - np.pi) for p, _ in way), 0.6)

    def test_a_pirouette_is_followed(self):
        true = np.linspace(0, 2 * np.pi, 40)
        way = settled([4 * np.cos(ANGLES - a) for a in true], [2 * np.cos(ANGLES - a) for a in true])
        self.assertLess(max(abs((ANGLES[p] - a + np.pi) % (2 * np.pi) - np.pi) for (p, _), a in zip(way, true)), 0.55)

    def test_costs_round_him_become_odds(self):
        odds = round_him(np.array([0, 4.0, 90, 4]))
        self.assertEqual(int(odds.argmax()), 0)
        self.assertAlmostEqual(float(odds[WAYS // 4]), -4, 5)
        self.assertAlmostEqual(float(odds[WAYS // 2]), -12, 5)

    def test_the_zero_direction_does_not_turn_about_him(self):
        model.setup(1.7, 2.1336)
        Z = zeros([flown(t) for t in np.arange(0, 2, 0.04)])
        for (u, x, _), (v, y, _) in zip(Z, Z[1:]):
            self.assertLess(off(x, y), off(u, v) + 0.2)


class WholeFlight(unittest.TestCase):
    """The program itself on three films of one flight, read as badly as a weak detector reads them: the clocks a few
    hundredths of a second off, the flyer 8 % too tall, half of the bodies upside down."""
    CLOCKS = [None, {'at': 0.21, 'rate': 1.001}, {'at': -0.13, 'rate': 0.999}]
    THOUGHT = [None, {'at': 0.265, 'rate': 1.001}, {'at': -0.17, 'rate': 0.999}]
    TALL, SAID = 1.7, 1.84

    @classmethod
    def setUpClass(cls):
        cls.folder = tempfile.TemporaryDirectory()
        model.setup(1.7, 2.1336)
        at = lambda name: os.path.join(cls.folder.name, name)
        rng = np.random.default_rng(5)
        cls.start, seconds = 3.0, 2.0
        cls.times = np.arange(0, 3.0 + seconds + 3.0, 1 / FPS)
        fly = lambda t: flown(t - cls.start) if 0 <= t - cls.start <= seconds else None
        films = []
        for c, (file, clock, thought) in enumerate(zip(CAMERAS, cls.CLOCKS, cls.THOUGHT)):
            lens, back = Lens(file), None
            back = hall(lens, c)
            writer = cv2.VideoWriter(at(f'{c}.avi'), cv2.VideoWriter_fourcc(*'MJPG'), FPS, (lens.width, lens.height))
            frames, shapes = [], []
            for j in range(len(cls.times)):
                t = (j / FPS - (clock['at'] if clock else 0)) / (clock['rate'] if clock else 1)
                picture, body = back.copy(), fly(t)
                if body is not None:
                    painted(picture, lens, body)
                    if j % 2 == 0:
                        frames.append({'i': j, 't': j / FPS, 'kps': cls.read(lens, body, rng, swapped=rng.random() < 0.35, upended=rng.random() < 0.3)})
                        shapes.append({'i': j, 't': j / FPS, 'middle': (lens.draw(joints(body)[HIPS].astype(float))[0][0] + rng.normal(0, 15, 2)).tolist()})
                writer.write(np.clip(picture + rng.normal(0, 3, picture.shape), 0, 255).astype(np.uint8))
            writer.release()
            for name, what in (('', frames), ('-shapes', shapes)):
                with open(at(f'{c}{name}.json'), 'w') as f:
                    json.dump({'frames': what}, f)
            films.append({'video': at(f'{c}.avi'), 'camera': file, 'keypoints': at(f'{c}.json'), 'silhouettes': at(f'{c}-shapes.json'), **({'sync': thought} if thought else {})})
        joined = []
        for j in range(0, len(cls.times), 2):
            body = fly(j / FPS)
            joined.append({'i': j, 't': j / FPS, 'score': 0.6, **({'points': cls.crossed(body, rng, j)} if body is not None else {})})
        with open(at('joined.json'), 'w') as f:
            json.dump({'video': 'test', 'fps': FPS, 'stature': cls.SAID, 'sync': cls.THOUGHT[1:], 'frames': joined}, f)
        job = {'films': films, 'joined': at('joined.json'), 'flights': [{'from': cls.start + 0.04, 'to': cls.start + seconds - 0.04}], 'radius': 2.1336, 'out': at('out.json')}
        with open(at('job.json'), 'w') as f:
            json.dump(job, f)
        done = subprocess.run([sys.executable, '-m', 'manikin', at('job.json')], cwd=HERE, capture_output=True, text=True)
        if done.returncode:
            raise AssertionError(done.stderr[-2000:])
        cls.said, cls.progress = done.stdout, done.stderr
        with open(at('out.json')) as f:
            cls.out = json.load(f)
        cls.frames = [f for f in cls.out['frames'] if f.get('manikin')]
        model.setup(cls.TALL, 2.1336)  # `flown` from here on as he truly is

    @classmethod
    def tearDownClass(cls):
        cls.folder.cleanup()

    @staticmethod
    def read(lens, body, rng, swapped, upended):
        """The detector's 26 points of one picture: a few pixels off, now and then with left for right or feet for a head."""
        body = model.upended(body) if upended else body
        out = [[0, 0, 0]] * 26
        for i, p in enumerate(run.points_of(body)):
            if p:
                pixel, ahead = lens.draw(np.array(p[:3]))
                seen = ahead[0] > 0.3 and 0 < pixel[0][0] < lens.width and 0 < pixel[0][1] < lens.height
                out[i] = [*(pixel[0] + rng.normal(0, 3, 2)).tolist(), 0.7 if seen else 0.1]
        return [out[i + 1 if i % 2 else i - 1] if swapped and 5 <= i < 17 else p for i, p in enumerate(out)]

    @staticmethod
    def crossed(body, rng, j):
        """The points where the lines of sight cross: 8 cm off, the arms hardly ever found, for half of the flight upside down."""
        body = model.upended(body) if j % 50 < 25 else body
        points = [p and [*(np.array(p[:3]) + rng.normal(0, 0.08, 3)).tolist(), 0.6] for p in run.points_of(body)]
        for i in (7, 8, 9, 10):
            points[i] = points[i] if rng.random() < 0.2 else None
        return points

    def test_every_frame_of_the_flight_has_a_body(self):
        self.assertEqual([f['i'] for f in self.frames], list(range(76, 125, 2)))
        self.assertRegex(self.said, 'manekin w 1 lotach .poprawione: zegary o [0-9]+ ms')
        done, todo = self.progress.strip().split('\n')[-1].split('/')
        self.assertEqual(done, todo)

    def test_the_clocks_and_his_height_come_out_right(self):
        for found, true in zip(self.out['sync'], self.CLOCKS[1:]):
            self.assertLess(abs(found['at'] + found['rate'] * 4 - true['at'] - true['rate'] * 4), 0.035)
        self.assertLess(abs(self.out['stature'] - self.TALL), 0.1)

    def test_the_body_is_where_it_was_and_the_right_way_round(self):
        body_off, hands, chest, noses = [], [], [], []
        for f in self.frames:
            true, found = run.points_of(flown(f['t'] - self.start)), f['points']
            away = lambda i: np.linalg.norm(np.array(true[i][:3]) - np.array(found[i][:3]))
            body_off += [away(i) for i in (5, 6, 11, 12, 13, 14, 15, 16)]
            hands += [away(i) for i in (9, 10)]
            ahead = lambda p: np.cross(np.array(p[5][:3]) - np.array(p[6][:3]), np.array(p[18][:3]) - (np.array(p[11][:3]) + np.array(p[12][:3])) / 2)
            chest.append(off(ahead(true), ahead(found)))
            noses.append(off(np.array(true[0][:3]) - (np.array(true[3][:3]) + np.array(true[4][:3])) / 2, np.array(found[0][:3]) - (np.array(found[3][:3]) + np.array(found[4][:3])) / 2))
        got = {'body': np.median(body_off), 'worst': np.percentile(body_off, 95), 'hands': np.median(hands), 'chest': np.percentile(chest, 95), 'nose': np.median(noses)}
        for what, most in {'body': 0.07, 'worst': 0.17, 'hands': 0.12, 'chest': 40, 'nose': 35}.items():
            self.assertLess(got[what], most, f'{what}: {got}')


class Reading(unittest.TestCase):
    def test_a_flight_is_every_frame_and_its_way_goes_past_strays(self):
        points = lambda t, stray: [None] * 5 + [[0.2 * t, 1.5, 0.1 + stray, 0.6]] * 2 + [None] * 4 + [[0.2 * t, 1.1, 0.1 + stray, 0.6]] * 2 + [None] * 13
        frames = [{'t': k / 12.5, 'points': points(k / 12.5, 0.9 if k == 20 else 0)} for k in range(50) if not 28 <= k < 33]
        flight = Flight(0.5, 3.0, 50, trunks(frames))  # fifty frames a second: every other one is enough
        self.assertEqual((flight.rate, len(flight.times)), (25, 63))
        self.assertLess(np.abs(flight.middle - np.stack([0.2 * flight.times, np.full(63, 1.3), np.full(63, 0.1)], 1)).max(), 0.03)
        self.assertIsNone(Flight(0.5, 3.0, 25, trunks(frames[:4])).middle)

    def test_the_silhouettes_hold_the_way_where_no_points_are(self):
        class Shown:
            start, pace = 0.0, 1.0
        films = []
        for file in CAMERAS:
            film = Shown()
            film.lens = Lens(file)
            films.append(film)
        way = lambda t: np.array([0.2 * t, 1.3, 0.1])
        times = np.arange(0, 4, 0.08)
        shapes = [[{'t': t, 'middle': film.lens.draw(way(t))[0][0].tolist()} for t in times] for film in films]
        rows = glimpses(films, [shapes[0], None, shapes[2]], times[1:-1], 2.1336)
        flight = Flight(0.5, 3.0, 25, rows)
        self.assertLess(np.abs(flight.middle - np.array([way(t) for t in flight.times])).max(), 0.01)
        self.assertEqual({r[4] for r in rows}, {0.3})

    def test_an_unreadable_film_is_said_in_words(self):
        with self.assertRaisesRegex(SystemExit, 'nie da się odczytać'):
            Film('nie-ma-takiego.mp4', CAMERAS[0])

    def test_ways_to_hold_a_limb_keep_to_what_a_body_can(self):
        axes = np.eye(3)
        for side in (1, -1):
            ways, soft = search.arm_ways(axes, side)
            self.assertEqual(ways.shape[1], 9)
            np.testing.assert_allclose(np.linalg.norm(ways[:, :3], axis=1), 1, atol=1e-5)
            self.assertGreater((ways[:, 0] * side).min(), -0.51)
            legs, liked = search.leg_ways(axes, side)
            self.assertLess(legs[:, 1].max(), 0.31)
            # The way legs are liked best: thighs a little ahead, knees bending back.
            best = legs[int(liked.argmin())]
            self.assertTrue(best[1] < -0.7 and best[5] < best[2])


if __name__ == '__main__':
    unittest.main()
