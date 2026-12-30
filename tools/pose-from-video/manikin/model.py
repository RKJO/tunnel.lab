"""The manikin of model.c from the Python side: its state, how it is turned about, and the pictures it is laid on.

A body is a row of 37 numbers (`State` in model.c): where the hips are, seven turns (hips, chest, neck, both shoulders,
both hip joints; quaternions xyzw, each in the frame it hangs on) and six bends (elbows, knees, ankles).
"""
import ctypes as ct
import hashlib
import os
import platform
import subprocess

import cv2
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
PX = 112  # a cut of a film is PX x PX pixels
RATE = 25  # the search's steps in time are set for films of about this many frames a second

(HIPS, HIP_L, HIP_R, MID, NECK, SHOULDER_L, SHOULDER_R, ELBOW_L, ELBOW_R, WRIST_L, WRIST_R, HAND_L, HAND_R, KNEE_L, KNEE_R,
 ANKLE_L, ANKLE_R, TOE_L, TOE_R, HEEL_L, HEEL_R, HEAD, GAZE, FRONT) = range(24)
JOINTS = 24
TRUNK, UPPER_ARM, FOREARM, HAND, THIGH, SHIN, FOOT, HELMET = range(1, 9)
PARTS = 9
# The detector's points (Halpe26) the body is held to, in the order of `Wish.point`; the head's is the middle of the face's five.
POINTS = (None, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16)
# Kinds of small move, by their bit in model.c.
ALL_MOVES = 0xffffff
ARM_MOVES = (1 << 6 | 1 << 8 | 1 << 14, 1 << 7 | 1 << 9 | 1 << 15)
LEG_MOVES = 1 << 10 | 1 << 11 | 1 << 12 | 1 << 13 | 1 << 16 | 1 << 17 | 1 << 18 | 1 << 19
AVATAR = 1.8  # metres: the avatar's height, whose lengths model.c has
SHOULDER, SHOULDER_UP = 0.2, 0.266  # metres of the avatar: a shoulder at rest from the middle of the trunk

F, I, P = ct.c_float, ct.c_int, ct.c_void_p


class Camera(ct.Structure):
    _fields_ = [('focal', F), ('cx', F), ('cy', F), ('bend', F * 4), ('fold', F), ('at', F * 3), ('turn', F * 9), ('fisheye', I)]


class View(ct.Structure):
    _fields_ = [('seen', I), ('zoom', F), ('u', F), ('v', F), ('late', F), ('weight', F), ('looks', P), ('wide', P)]


class State(ct.Structure):
    _fields_ = [('at', F * 3), ('turn', F * 4 * 7), ('bend', F * 6)]


SIZE_OF_STATE = 37


class Wish(ct.Structure):
    _fields_ = [('place', F * 3 * JOINTS), ('hold', F * JOINTS), ('point', F * 4 * 13), ('points', F), ('speed', F * 3), ('picture', F),
                ('chest', F * 3), ('chest_hold', F), ('face', F * 3), ('face_hold', F)]


def built():
    """model.c as a library: compiled once for this computer and this text of it, kept in work/ beside the films."""
    source = os.path.join(HERE, 'model.c')
    with open(source, 'rb') as f:
        name = hashlib.sha256(f.read() + platform.platform().encode()).hexdigest()[:12]
    folder = os.path.join(HERE, '..', 'work')
    library = os.path.join(folder, f'manikin-{name}.so')
    if not os.path.exists(library):
        os.makedirs(folder, exist_ok=True)
        half = f'{library}.{os.getpid()}'
        command = [os.environ.get('CC', 'cc'), '-O3', '-ffast-math', '-shared', '-fPIC', '-o', half, source, '-lm']
        try:
            # Not every compiler knows its own machine by this name; without it the search is a little slower.
            if subprocess.run([*command, '-march=native'], capture_output=True).returncode:
                subprocess.run(command, check=True, capture_output=True, text=True)
        except FileNotFoundError:
            raise SystemExit('Brak kompilatora C (cc). Ubuntu: sudo apt install gcc, macOS: xcode-select --install.') from None
        except subprocess.CalledProcessError as err:
            raise SystemExit(f'ERROR: model.c się nie kompiluje: {err.stderr.strip()[-300:]}') from None
        os.replace(half, library)
    return library


lib = ct.CDLL(built())
lib.setup.argtypes = [F, F]
lib.joints.argtypes = lib.frames.argtypes = [P, P]
lib.draw.argtypes = [P] * 5
lib.energy.argtypes = [P, P, I, P, P]
lib.improve.argtypes = [P, P, I, P, P, I, F, ct.c_uint, ct.c_uint]
lib.doorway.argtypes = [F, F, F]
lib.energy.restype = lib.improve.restype = F
lib.ways.argtypes = [P, P, I, P, I, I, P, P, I, P]
lib.pairs.argtypes = [P, P, I, P, I, P, P, I, P, I, P, P, P]
lib.helmet_fits.argtypes = [P, P, I, P, P, I, P, I, F, P]
lib.helmet_learns.argtypes = [P, P, P, I, I, F, I, P]


def here(array):
    return array.ctypes.data_as(P)


size = 1.0  # the flyer's over the avatar's


def setup(stature, radius):
    """Every length of the body from here on: `stature` metres tall, in a chamber of `radius` metres."""
    global size
    size = stature / AVATAR
    lib.setup(size, radius)


def doorway(door=None):
    """The gap in the glass a flyer comes in by, `{ angle, width }` of `DOOR` in src/scene/dimensions.js; without one there is none."""
    lib.doorway(*((np.cos(door['angle']), np.sin(door['angle']), door['width'] / 2) if door else (1, 0, 0)))


# ---- bodies ----

def state(row):
    s = State()
    ct.memmove(ct.byref(s), np.asarray(row, np.float32).ctypes.data, 4 * SIZE_OF_STATE)
    return s


def row(s):
    return np.frombuffer(bytes(s), np.float32).copy()


def joints(body):
    """Where its 24 joints are, metres."""
    out = np.zeros((JOINTS, 3), np.float32)
    lib.joints(ct.byref(state(body)), here(out))
    return out


def turns(body):
    """The chest's and the head's axes in the tunnel (columns: his left, up, ahead)."""
    out = np.zeros(8, np.float32)
    lib.frames(ct.byref(state(body)), here(out))
    return matrix(out[:4]), matrix(out[4:])


def unit(v):
    return v / max(1e-9, float(np.linalg.norm(v)))


def matrix(q):
    x, y, z, w = (float(v) for v in q)
    return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                     [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                     [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])


def quaternion(m):
    m = np.asarray(m, float)
    q = np.zeros(4)
    trace = np.trace(m)
    if trace > 0:
        s = 2 * np.sqrt(trace + 1)
        q[:] = (m[2, 1] - m[1, 2]) / s, (m[0, 2] - m[2, 0]) / s, (m[1, 0] - m[0, 1]) / s, s / 4
    else:
        i = int(np.argmax(np.diag(m)))
        j, k = (i + 1) % 3, (i + 2) % 3
        s = 2 * np.sqrt(max(1e-9, 1 + m[i, i] - m[j, j] - m[k, k]))
        q[i], q[3], q[j], q[k] = s / 4, (m[k, j] - m[j, k]) / s, (m[j, i] + m[i, j]) / s, (m[k, i] + m[i, k]) / s
    return q / np.linalg.norm(q)


def times(a, b):
    x, y, z, w = a
    X, Y, Z, W = b
    return np.array([w * X + x * W + y * Z - z * Y, w * Y - x * Z + y * W + z * X, w * Z + x * Y - y * X + z * W, w * W - x * X - y * Y - z * Z], np.float32)


def standing(up, left):
    """The axes (columns: left, up, ahead) of something that stands along `up` with its left side towards `left`."""
    u = unit(up)
    side = unit(left - u * (left @ u))
    return np.stack([side, u, np.cross(side, u)], 1)


def limb_turn(along, ahead=np.array([0, 0, 1.0])):
    """A shoulder's or a hip joint's turn that points the limb along `along` (its own frame), bending towards `ahead`."""
    y = -unit(along)
    z = ahead - y * (ahead @ y)
    if np.linalg.norm(z) < 0.2:
        z = np.array([0, 1.0, 0]) - y * y[1]
    z = unit(z)
    return quaternion(np.stack([np.cross(y, z), y, z], 1)).astype(np.float32)


def held(body, legs, side, upper, lower):
    """`body` with one arm or leg along these two directions (unit vectors in the tunnel)."""
    out = body.copy()
    frame = matrix(body[3:7]) if legs else turns(body)[0]
    a, b = frame.T @ upper, frame.T @ lower
    bend = float(np.arccos(np.clip(a @ b, -1, 1)))
    towards = (-1 if legs else 1) * (b - a * (a @ b))  # an elbow bends ahead, a knee back
    out[3:31].reshape(7, 4)[(5 if legs else 3) + side] = limb_turn(a, towards) if np.linalg.norm(towards) > 0.17 else limb_turn(a)
    out[31 + (2 if legs else 0) + side] = min(bend, 2.4)
    return out


def spun(body, degrees):
    """The same body turned about its own length; the limbs stay about where they are, so half a turn swaps their sides."""
    a = np.radians(degrees) / 2
    d = np.array([0, np.sin(a), 0, np.cos(a)], np.float32)
    back = d * np.array([1, -1, 1, 1], np.float32)
    out = body.copy()
    q = out[3:31].reshape(7, 4)
    q[0] = times(q[0], d)
    for k in (3, 4, 5, 6):
        q[k] = times(back, q[k])
    if degrees % 360 == 180:
        q[[3, 4]], q[[5, 6]] = q[[4, 3]], q[[6, 5]]
        out[31:] = out[31:][[1, 0, 3, 2, 5, 4]]
        out[33:35] = 0.3
    return out


def upended(body):
    """The same body the other way up, its head where the feet were: white shoes and a white helmet are easily taken for one another."""
    J = joints(body)
    middle = (J[HEAD] + (J[ANKLE_L] + J[ANKLE_R]) / 2) / 2
    out = body.copy()
    q = out[3:31].reshape(7, 4)
    q[0] = times(q[0], np.array([1, 0, 0, 0], np.float32))  # half a turn about his left-right line
    out[:3] += middle - (lambda K: (K[HEAD] + (K[ANKLE_L] + K[ANKLE_R]) / 2) / 2)(joints(out))
    return out


def from_points(points):
    """A body out of one moment's joined points (join.mjs: 26 x [x, y, z, sureness] or None); None without a trunk."""
    at = {i: np.array(p[:3], float) for i, p in enumerate(points) if p and p[3] >= 0.2}
    if 11 not in at or 12 not in at or not (5 in at or 6 in at):
        return None
    hips = (at[11] + at[12]) / 2
    up = np.mean([at[i] for i in (5, 6) if i in at], 0) - hips
    if np.linalg.norm(up) < 0.15:
        return None
    left = (at[11] - at[12]) / 0.22 + ((at[5] - at[6]) / 0.4 if 5 in at and 6 in at else 0)
    if np.linalg.norm(np.cross(left, up)) < 1e-3:
        return None
    body = np.zeros(SIZE_OF_STATE, np.float32)
    body[:3] = hips
    q = body[3:31].reshape(7, 4)
    q[:, 3] = 1
    q[0] = quaternion(standing(up, left))
    body[31:] = 0.6, 0.6, 0.5, 0.5, 0.5, 0.5
    for side in (0, 1):
        out = np.array([0.8 - 1.6 * side, -0.3, 0.1])  # an arm nobody saw is held out
        for legs, (a, b, c) in ((0, (5 + side, 7 + side, 9 + side)), (1, (11 + side, 13 + side, 15 + side))):
            if a in at and b in at and np.linalg.norm(at[b] - at[a]) > 1e-3:
                upper = unit(at[b] - at[a])
                body = held(body, legs, side, upper, unit(at[c] - at[b]) if c in at and np.linalg.norm(at[c] - at[b]) > 1e-3 else upper)
            elif not legs:
                body[3:31].reshape(7, 4)[3 + side] = limb_turn(out)
    return body


def lain(where, up):
    """A body along `up` with its middle there, its arms out and its legs a little apart: what a silhouette alone allows."""
    body = np.zeros(SIZE_OF_STATE, np.float32)
    q = body[3:31].reshape(7, 4)
    q[:, 3] = 1
    side = np.eye(3)[int(np.argmin(np.abs(up)))]
    q[0] = quaternion(standing(up, side))
    body[31:] = 0.6, 0.6, 0.5, 0.5, 0.5, 0.5
    for k in (0, 1):
        q[3 + k], q[5 + k] = limb_turn(np.array([0.8 - 1.6 * k, 0.1, 0.2])), limb_turn(np.array([0.15 - 0.3 * k, -1, 0.2]))
    J = joints(body)
    body[:3] = where - J[[HIPS, NECK, HEAD, KNEE_L, KNEE_R, ANKLE_L, ANKLE_R]].mean(0)
    return body


# ---- pictures ----

BINS = 16  # steps of each colour channel in the tables of colours


def camera(file):
    """model.c's camera out of a camera file at the film's size (fixed-camera.mjs)."""
    c = Camera(focal=file['focal'], cx=file['centre'][0], cy=file['centre'][1], fisheye=int(file.get('lens') == 'fisheye'))
    bend = [*file['distortion'], 0, 0, 0][:4]
    c.bend[:] = bend
    c.at[:] = file['at']
    c.turn[:] = matrix(np.array(file['turn'], float) / np.linalg.norm(file['turn'])).ravel().tolist()
    # Farther aside than this the lens' curve folds back and would draw a point from behind its edge.
    u = np.linspace(0, np.pi / 2 if c.fisheye else 5, 2001)
    grows = 1 + sum((2 * k + 3) * b * u ** (2 * k + 2) for k, b in enumerate(bend))
    c.fold = float(u[int(np.argmax(grows <= 0.05))] if (grows <= 0.05).any() else u[-1])
    return c


def empty_odds(cut, sigma=11.0, spoiled=0.03):
    """How likely each pixel is the empty chamber's, up to a pixel off; the mass of one bin of colours."""
    picture = cut['picture'].astype(np.float32)
    behind = cut['empty'].astype(np.float32)
    off = np.full(picture.shape[:2], 1e9, np.float32)
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            off = np.minimum(off, ((picture - np.roll(behind, (dy, dx), (0, 1))) ** 2).sum(2))
    alike = np.exp(-off / (2 * sigma * sigma)) / (15.75 * sigma ** 3) * (256 / BINS) ** 3
    return (1 - spoiled) * np.minimum(alike, 0.5) + spoiled * 8 / BINS ** 3


def streak_odds(cut, colours, shares, sigma=12.0):
    """How likely each pixel is one of his colours seen through a moving limb: anywhere on the way from the empty picture
    to the colour. A hand crosses its own width in a frame, and without this a blurred arm counts as empty air."""
    picture = cut['picture'].astype(np.float32)
    behind = cut['empty'].astype(np.float32)
    moved = picture - behind
    odds = np.zeros(picture.shape[:2], np.float32)
    for colour, share in zip(colours, shares):
        way = colour - behind
        long = (way * way).sum(2) + 1e-3
        along = (moved * way).sum(2) / long
        aside = ((moved - np.clip(along, 0, 1.05)[..., None] * way) ** 2).sum(2)
        length = np.sqrt(long + (2.5 * sigma) ** 2) * 0.8
        enough = 1 / (1 + np.exp(np.clip((0.3 - along) / 0.05, -40, 40)))
        odds += share * np.exp(-aside / (2 * sigma * sigma)) / (2 * np.pi * sigma * sigma) / length * enough
    return odds * (256 / BINS) ** 3


ARM_PARTS, LEG_PARTS = (UPPER_ARM, FOREARM, HAND), (THIGH, SHIN, FOOT)


def nearby(looks, reach, costs, parts=ARM_PARTS + LEG_PARTS):
    """`looks` where what a limb has up to `reach` pixels off still counts, a little less: a fast hand is in two places
    in films a few centimetres and milliseconds apart."""
    out = looks.copy()
    for part in parts:
        own = looks[part - 1].astype(np.int16)
        best = own.copy()
        for r in range(1, reach + 1):
            best = np.maximum(best, cv2.dilate(own, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1))) - costs[r - 1])
        out[part - 1] = np.clip(np.where(own == 0, 0, best), -60, 120).astype(np.int8)
    return out


class Colours:
    """What each part of him looks like in one film: a table of colours per part, and the few colours he is made of."""

    def __init__(self, samples, few=4):
        """`samples[part]` = lists of N x 3 pixels."""
        self.odds = np.full((PARTS, BINS ** 3), 1 / BINS ** 3, np.float32)
        for part, own in samples.items():
            table = np.zeros((BINS,) * 3, np.float32)
            if own:
                k = np.concatenate(own).astype(int) * BINS // 256
                np.add.at(table, (k[:, 0], k[:, 1], k[:, 2]), 1)
            for axis in range(3):
                wide = np.pad(table, [(1, 1) if a == axis else (0, 0) for a in range(3)], mode='edge')
                table = 0.22 * wide.take(range(0, BINS), axis) + 0.56 * wide.take(range(1, BINS + 1), axis) + 0.22 * wide.take(range(2, BINS + 2), axis)
            self.odds[part] = 0.97 * table.ravel() / max(1, table.sum()) + 0.03 / BINS ** 3
        suit = np.concatenate([p for part, own in samples.items() if part != HELMET for p in own] or [np.zeros((few, 3), np.uint8)]).astype(np.float32)
        suit = suit[np.random.default_rng(1).permutation(len(suit))[:40000]]
        cv2.setRNGSeed(1)
        stop = (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 40, 0.5)
        _, which, self.few = cv2.kmeans(suit, few, None, stop, 4, cv2.KMEANS_PP_CENTERS)
        self.shares = np.bincount(which.ravel(), minlength=few) / len(which)
        self.light = self.few.mean(1) > 140
        o = self.odds
        # Limbs borrow from one another: a part hidden most of the time would else be known by what was behind it.
        cloth = 0.25 * o[TRUNK] + 0.35 * o[THIGH] + 0.4 * o[SHIN]
        shoes = o[FOOT].copy()
        self.odds = np.stack([o[0], o[TRUNK], 0.5 * o[UPPER_ARM] + 0.5 * cloth, 0.35 * o[FOREARM] + 0.25 * o[UPPER_ARM] + 0.4 * cloth,
                              0.25 * o[HAND] + 0.45 * shoes + 0.1 * o[HELMET] + 0.2 * cloth, o[THIGH], o[SHIN], 0.8 * shoes + 0.2 * o[HELMET], o[HELMET]])

    def looks(self, cut):
        """For every part and pixel, how much likelier it is that part of him than the empty chamber: 1/30 nat, int8."""
        k = cut['picture'].astype(int) * BINS // 256
        k = k[..., 0] * BINS * BINS + k[..., 1] * BINS + k[..., 2]
        empty = np.log(empty_odds(cut))
        out = np.zeros((PARTS - 1, PX, PX), np.float32)
        limb = self.shares * np.where(self.light, 0.3, 1)
        glove = self.shares * self.light
        limb = limb / limb.sum()
        glove = 0.55 * self.shares / self.shares.sum() + 0.45 * (glove / glove.sum() if glove.any() else limb)
        streaks = {False: streak_odds(cut, self.few, limb), True: streak_odds(cut, self.few, glove)}
        for part in range(1, PARTS):
            odds = self.odds[part][k]
            if UPPER_ARM <= part <= FOOT:
                odds = 0.5 * odds + 0.5 * streaks[part in (HAND, FOOT)] + 0.03 / BINS ** 3
            out[part - 1] = np.log(odds) - empty
        out = np.clip(out, -4, 4) * 30
        out[:, cut['inside'] < 128] = 0
        return out.astype(np.int8).copy()


def views(cuts, i, looks, wide=None, weights=None):
    """model.c's views of moment `i`: `cuts[film][i]`, `looks[film, i]` (kept alive by the caller)."""
    out = (View * len(cuts))()
    for c, own in enumerate(cuts):
        cut = own.get(i)
        if cut is None or (c, i) not in looks:
            continue
        v = out[c]
        v.seen, v.zoom, v.late, v.weight = 1, cut['zoom'], cut['late'], 1 if weights is None else weights[c]
        v.u, v.v = float(cut['at'][0]), float(cut['at'][1])
        v.looks = looks[c, i].ctypes.data
        v.wide = (wide or looks)[c, i].ctypes.data
    return out


def drawn(body, cameras, cuts, i, speed=(0, 0, 0)):
    """Which part of him each pixel of each film's cut shows: `{film: PX x PX}`."""
    out = {}
    s, v = state(body), (F * 3)(*speed)
    for c, own in enumerate(cuts):
        cut = own.get(i)
        if cut is None:
            continue
        view = View(seen=1, zoom=cut['zoom'], u=float(cut['at'][0]), v=float(cut['at'][1]), late=cut['late'], weight=1)
        out[c] = np.zeros((PX, PX), np.uint8)
        lib.draw(ct.byref(cameras, c * ct.sizeof(Camera)), ct.byref(view), ct.byref(s), v, here(out[c]))
    return out


def learnt(bodies, cameras, cuts, differs=36):
    """Pixels of every part of him in each film (`Colours`' samples) out of bodies `{moment: body}` known about well: only
    what is unlike the empty chamber, and of the larger parts only what is not at their edge."""
    samples = [{part: [] for part in range(1, PARTS)} for _ in cuts]
    for i, body in bodies.items():
        for c, own in drawn(body, cameras, cuts, i).items():
            cut = cuts[c][i]
            unlike = np.abs(cut['picture'].astype(int) - cut['empty']).max(2) > differs
            own = np.where(cut['inside'] > 127, own, 0)
            core = cv2.erode((own > 0).astype(np.uint8), np.ones((3, 3), np.uint8)) > 0
            for part in range(1, PARTS):
                m = (own == part) & unlike & (core if part in (TRUNK, THIGH, HELMET) else True)
                if m.any():
                    samples[c][part].append(cut['picture'][m])
    return samples

