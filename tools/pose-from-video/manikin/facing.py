"""Which way the chest and the face are turned all along the flights: inface or outface is the figure.

A body read back to front covers the films almost as well as the right one, so no single picture is believed. Four things are asked
of every moment: the way his knees and feet bend (search.py's `outlines`), which side the detector called left, where it
saw the nose and the ears, and the helmet itself. A helmet has a dark visor and a printed shell, and it is the same helmet
all through the training: its looks are learnt from the films as a map on a ball, first from the detector's own face
points, then from every moment read with that map. No flight teaches the map it is read with, so a mistake cannot confirm
itself. A helmet lit from above looks different the other way up, and so there are two maps.

Then the chest and the face are settled together over the whole flight: a neck turns only so far, and nobody spins round
in one frame.
"""
import cv2
import numpy as np

from .cuts import HEAD_AROUND, HX
from .model import HEAD, HIPS, NECK, MID, SHOULDER_L, SHOULDER_R, HIP_L, HIP_R, here, joints, lib, turns, unit

WAYS = 36  # directions round the body's length
ANGLES = np.arange(WAYS) * 2 * np.pi / WAYS
RADIUS = 0.14 / HEAD_AROUND * HX / 2  # the helmet's, pixels of its cut
MAP, SHADES, KINDS = 24 * 24, 9, 4  # model.c's TX * TX places; steps of brightness; grey, blue, red, other
COLOURS = SHADES * KINDS
UPRIGHT = 0.45  # his length's height for a flyer that counts as head up (its minus: head down)

# How the pieces of evidence are trusted. Upright, the detector tells a chest from a back well and the ceiling's lights
# swim on the visor; head down the helmet is lit from below and says it better than the detector does.
OUTLINE_SAYS = {'up': 0.3, 'down': 0.4}
OUTLINE_MOST = 12.0  # cost: a body that fits this much worse is as wrong as one can be
CHEST_SAYS = {'up': 1.8, 'down': 0.8}
FACE_SAYS = {'up': 1.4, 'down': 0.4}
HELMET_SAYS = {'up': 0.15, 'down': 1.0}
HELMET_MOST = 12.0  # log odds: moments next to one another show it in the same light, and are wrong together
ROUNDS = 3  # how many times the helmet's looks are learnt anew from what was read with them
NECK_TURNS = 38.0  # degrees, one sigma, between the chest and the face
STEADY = 10.0, 14.0  # degrees from one moment to the next: the chest, the face
JUMPS = 30.0, 20.0  # the most a turn may cost: some moments are misread, but nobody turns round and back in half a second


def wrap(a):
    return (a + np.pi) % (2 * np.pi) - np.pi


def zeros(bodies):
    """For every moment his length (hips to neck) and two directions square to it that do not turn about it from moment to
    moment: angles round him are counted from them."""
    out, before = [], None
    for body in bodies:
        J = joints(body).astype(float)
        u = unit(J[NECK] - J[HIPS])
        if before is None:
            e = np.array([1.0, 0, 0]) if abs(u[0]) < 0.9 else np.array([0, 0, 1.0])
            x = unit(e - u * (e @ u))
        else:
            a, b = before
            v, c = np.cross(a, u), a @ u
            x = b + np.cross(v, b) + np.cross(v, np.cross(v, b)) / (1 + c) if c > -0.99 else b
            x = unit(x - u * (x @ u))
        out.append((u, x, np.cross(u, x)))
        before = u, x
    return out


# ---- what the detector called left, and where it saw the face ----

def said(lens, points, J, zero):
    """What one film's own points (26 x [x, y, sureness]) say about the way of the chest and of the face: two rows of WAYS
    log odds. A pair of points seen edge on fits two ways, which another film tells apart."""
    u, x, y = zero
    ways = np.cos(ANGLES)[:, None] * x + np.sin(ANGLES)[:, None] * y  # the way ahead
    left = np.cross(u, ways)
    chest, face = np.zeros(WAYS), np.zeros(WAYS)
    seen = lens.facing(((J[HIPS] + J[NECK]) / 2).astype(float))
    if seen is None or points is None:
        return chest, face
    right, down, _, _, metres = seen
    flat = np.stack([right, down])  # what the picture shows of a direction, metres
    scale = np.linalg.inv(metres)
    points = np.asarray(points, float)
    for (a, b), (p, q), width in (((5, 6), (SHOULDER_L, SHOULDER_R), 0.34), ((11, 12), (HIP_L, HIP_R), 0.19)):
        sure = min(points[a, 2], points[b, 2])
        if sure < 0.3:
            continue
        # Points of somebody else, or of a body read upside down, say nothing about this one.
        here_ = lens.draw(((J[p] + J[q]) / 2)[None].astype(float))[0][0]
        if np.linalg.norm(scale @ ((points[a, :2] + points[b, :2]) / 2 - here_)) > 0.3:
            continue
        apart = scale @ (points[a, :2] - points[b, :2])
        off = np.linalg.norm(apart - width * left @ flat.T, axis=1)
        chest += sure * np.log(0.2 + 0.8 * np.exp(-(off / 0.12) ** 2 / 2))
    ears = points[[3, 4]]
    if points[0, 2] >= 0.3 and ears[:, 2].min() >= 0.3:
        here_ = lens.draw(J[HEAD][None].astype(float))[0][0]
        if np.linalg.norm(scale @ (ears[:, :2].mean(0) - here_)) < 0.25:
            sure = min(points[0, 2], ears[:, 2].min())
            nose = scale @ (points[0, :2] - ears[:, :2].mean(0))
            sides = scale @ (ears[0, :2] - ears[1, :2])
            off = np.hypot(np.linalg.norm(nose - 0.1 * (ways - 0.3 * u) @ flat.T, axis=1), np.linalg.norm(sides - 0.16 * left @ flat.T, axis=1))
            face += sure * np.log(0.25 + 0.75 * np.exp(-(off / 0.09) ** 2 / 2))
    return chest, face


# ---- the helmet ----

def headings(ups=300, spins=30):
    """Ways a head may be turned: `up` (ups x 3) and for each of them `spins` turns about it (rows: left, up, ahead)."""
    k = np.arange(ups) + 0.5
    high, round_ = np.arccos(1 - 2 * k / ups), np.pi * (1 + 5 ** 0.5) * k
    up = np.stack([np.cos(round_) * np.sin(high), np.cos(high), np.sin(round_) * np.sin(high)], 1)
    out = []
    for u in up:
        x = unit(np.cross(np.eye(3)[np.argmin(np.abs(u))], u))
        z = np.cross(x, u)
        for a in np.arange(spins) * 2 * np.pi / spins:
            left = np.cos(a) * x + np.sin(a) * z
            out.append([left, u, np.cross(left, u)])
    return up, np.array(out, np.float32), spins


UPS, HEADINGS, SPINS = headings()
SHIFTS = np.array([(x, y) for y in (-4, -2, 0, 2, 4) for x in (-4, -2, 0, 2, 4)], np.int32)  # pixels the head may be off
LIKED = -(SHIFTS ** 2).sum(1) / (2 * 4.5 ** 2)


def coded(cut, white):
    """Every pixel's colour as a number: its brightness against the film's own white, and its kind."""
    hsv = cv2.cvtColor(cut['picture'], cv2.COLOR_BGR2HSV)
    shade = np.clip(hsv[..., 2] / white * (SHADES - 1), 0, SHADES - 1).astype(int)
    hue = hsv[..., 0]
    kind = np.where(hsv[..., 1] < 62, 0, np.where((hue > 95) & (hue < 165), 1, np.where((hue < 25) | (hue >= 165), 2, 3)))
    out = (shade * KINDS + kind).astype(np.uint8)
    out[cut['inside'] < 128] = 255
    return np.ascontiguousarray(out)


def white_of(cuts):
    """How bright the helmet's light parts are in one film."""
    yy, xx = np.mgrid[:HX, :HX] - HX / 2
    ball = np.hypot(xx, yy) < 0.8 * RADIUS
    lit = [np.percentile(cut['picture'].max(2)[m], 85) for cut in cuts if (m := (cut['inside'] > 127) & ball).sum() > 200]
    return float(np.percentile(lit, 60)) if lit else 200.0


def _folded():
    g = (np.arange(24) + 0.5) / 24 * 2 - 1
    u, v = np.meshgrid(g, g)
    z = 1 - abs(u) - abs(v)
    x = np.where(z >= 0, u, (1 - abs(v)) * np.where(u >= 0, 1, -1))
    y = np.where(z >= 0, v, (1 - abs(u)) * np.where(v >= 0, 1, -1))
    d = np.stack([x, y, z], -1).reshape(-1, 3)
    d /= np.linalg.norm(d, axis=1, keepdims=True)
    return np.exp((d @ d.T - 1) * 70.0)


NEIGHBOURS = _folded()  # places of the map near one another lend each other what was seen there


def odds_of(counts, few=400.0):
    """How much likelier each colour is at each place of the helmet than anywhere on it."""
    counts = NEIGHBOURS @ counts
    whole = counts.sum(0) / max(1, counts.sum()) + 1e-4
    whole /= whole.sum()
    own = (counts + few * whole) / (counts.sum(1, keepdims=True) + few)
    return np.ascontiguousarray(np.clip(np.log(own) - np.log(whole), -2.5, 2.5), np.float32)


def maps_without(counts, flight):
    """Each film's map learnt from every other flight; from its own when there is no other. The films lend each other a little."""
    films = len(next(iter(counts.values())))
    own = [sum((c[f] for n, c in counts.items() if n != flight), np.zeros((MAP, COLOURS), np.float32)) for f in range(films)]
    if not sum(o.sum() for o in own):
        own = [counts[flight][f] for f in range(films)]
    together = sum(own)
    return [odds_of(0.7 * o + 0.3 * together * (o.sum() / max(1, together.sum()))) for o in own]


def seen_ways(codes, axes, maps, zero):
    """For a head turned every one of WAYS round his length, how well the helmet repeats what the films show (log odds),
    the best such turn, and by how many pixels it is off in each film. `codes`, `axes`: by film, None where it shows no head."""
    u, x, y = zero
    near = np.nonzero(UPS @ u > np.cos(np.radians(52)))[0]
    ids = (near[:, None] * SPINS + np.arange(SPINS)).ravel()
    heads = np.ascontiguousarray(HEADINGS[ids])
    total, shift = np.zeros(len(ids), np.float32), {}
    for f, code in enumerate(codes):
        if code is None:
            continue
        fits = np.zeros((len(ids), len(SHIFTS)), np.float32)
        lib.helmet_fits(here(code), here(maps[f]), COLOURS, here(axes[f]), here(heads), len(ids), here(SHIFTS), len(SHIFTS), RADIUS, here(fits))
        fits = 0.075 * fits + LIKED
        shift[f] = fits.argmax(1)
        total += fits.max(1)
    lean = np.degrees(np.arccos(np.clip(UPS[near] @ u, -1, 1)))
    total -= np.repeat((lean / 32) ** 2 / 2, SPINS).astype(np.float32)
    ahead = heads[:, 2]
    way = np.round(np.arctan2(ahead @ y, ahead @ x) / (2 * np.pi / WAYS)).astype(int) % WAYS
    best = np.full(WAYS, -np.inf)
    turn = np.zeros(WAYS, int)
    order = np.lexsort((total, way))
    last = np.nonzero(np.r_[way[order][1:] != way[order][:-1], True])[0]
    best[way[order][last]] = total[order][last]
    turn[way[order][last]] = order[last]
    best[~np.isfinite(best)] = total.min()
    return best, ids[turn], {f: s[turn] for f, s in shift.items()}


def counted(codes, axes, heads):
    """What the helmet showed where, in every film: `heads` = `(moment, head's turn (3 x 3 rows), {film: shift})`."""
    out = [np.zeros((MAP, COLOURS), np.float32) for _ in codes]
    for k, turn, shift in heads:
        turn = np.ascontiguousarray(turn, np.float32)
        for f, own in enumerate(codes):
            if own.get(k) is not None:
                ox, oy = SHIFTS[shift[f]] if f in shift else (0, 0)
                lib.helmet_learns(here(own[k]), here(axes[f][k]), here(turn), int(ox), int(oy), RADIUS, COLOURS, here(out[f]))
    return out


def face_points(points, body):
    """The head's turn out of the joined nose and ears of one moment, None where they do not make a face."""
    if not points or any(points[i] is None or points[i][3] < 0.35 for i in (0, 3, 4)):
        return None
    nose, left, right = (np.array(points[i][:3], float) for i in (0, 3, 4))
    J = joints(body)
    if np.linalg.norm((left + right) / 2 - J[HEAD]) > 0.22 or not 0.06 < np.linalg.norm(left - right) < 0.32:
        return None
    x = unit(left - right)
    ahead = nose - (left + right) / 2
    ahead -= x * (ahead @ x)
    if np.linalg.norm(ahead) < 0.04:
        return None
    ahead = unit(ahead)
    down = np.radians(31)  # a nose is that far below the way ahead, seen from the ears
    z = ahead * np.cos(down) + np.cross(ahead, x) * np.sin(down)
    y = np.cross(z, x)
    return np.array([x, y, z], np.float32) if y @ unit(J[NECK] - J[HIPS]) > 0.5 else None


def round_him(costs):
    """`outlines`' costs of a few ways round him as log odds of all WAYS."""
    costs = np.minimum(costs - costs.min(), OUTLINE_MOST)
    return -np.interp(ANGLES, np.arange(len(costs) + 1) * 2 * np.pi / len(costs), np.append(costs, costs[0]))


# ---- both together ----

def settled(chest, face):
    """The likeliest ways of the chest and the face through a flight: two rows of indices into ANGLES out of two lists of
    WAYS log odds."""
    neck = (np.degrees(wrap(ANGLES[:, None] - ANGLES[None])) / NECK_TURNS) ** 2 / 2
    goes = [np.minimum((wrap(ANGLES[:, None] - ANGLES[None]) / np.radians(s)) ** 2 / 2, most) for s, most in zip(STEADY, JUMPS)]
    total, back = None, []
    for c, f in zip(chest, face):
        own = neck - c[:, None] - f[None]
        if total is None:
            total = own
            continue
        by_chest = goes[0][:, :, None] + total[None]
        came_chest = by_chest.argmin(1)
        by_chest = by_chest.min(1)
        by_face = goes[1][None] + by_chest[:, None, :]
        came_face = by_face.argmin(2)
        total = by_face.min(2) + own
        total -= total.min()
        back.append((came_chest, came_face))
    p, q = np.unravel_index(int(total.argmin()), total.shape)
    out = [(p, q)]
    for came_chest, came_face in back[::-1]:
        q0 = came_face[p, q]
        p, q = came_chest[p, q0], q0
        out.append((p, q))
    return out[::-1]


class Heads:
    """One flight for the helmet: its bodies, and what every film shows of the head. `cuts[film][moment]`."""

    def __init__(self, bodies, cuts, whites, lenses, film_points, points, outlines):
        self.bodies = bodies
        self.zeros = zeros(bodies)
        self.codes = [{k: coded(cut, white) for k, cut in own.items() if (cut['inside'] > 127).mean() >= 0.35} for own, white in zip(cuts, whites)]
        self.axes = [{k: cut['axes'] for k, cut in own.items()} for own in cuts]
        self.upright = np.array([np.clip((u[1] + UPRIGHT) / (2 * UPRIGHT), 0, 1) for u, _, _ in self.zeros])  # 1 head up, 0 head down
        chest, face = [], []
        for k, body in enumerate(bodies):
            J = joints(body)
            rows = [said(lens, own[k], J, self.zeros[k]) for lens, own in zip(lenses, film_points)]
            chest.append(np.sum([r[0] for r in rows], 0))
            face.append(np.sum([r[1] for r in rows], 0))
        self.chest = [self.trust(CHEST_SAYS, k) * c + self.trust(OUTLINE_SAYS, k) * round_him(o) for k, (c, o) in enumerate(zip(chest, outlines))]
        self.face = [self.trust(FACE_SAYS, k) * f for k, f in enumerate(face)]
        self.first = [(k, turn, {}) for k, p in enumerate(points) if (turn := face_points(p, bodies[k])) is not None]

    def trust(self, says, k):
        return says['up'] * self.upright[k] + says['down'] * (1 - self.upright[k])

    def side(self, k):
        """Which of the two maps a moment teaches: 'up', 'down', or neither while he goes over."""
        return 'up' if self.upright[k] >= 1 else 'down' if self.upright[k] <= 0 else None

    def teaches(self, heads):
        """`{side: counts}` of the moments in `heads`."""
        return {side: counted(self.codes, self.axes, [h for h in heads if self.side(h[0]) == side]) for side in ('up', 'down')}

    def look(self, maps):
        """The flight read with these maps: `(chest, face, heads)`, the first two indices into ANGLES moment by moment."""
        self.seen = []
        for k, zero in enumerate(self.zeros):
            up = self.upright[k]
            own = maps['up'] if up >= 1 else maps['down'] if up <= 0 else [(up * a + (1 - up) * b).astype(np.float32) for a, b in zip(maps['up'], maps['down'])]
            codes = [c.get(k) for c in self.codes]
            self.seen.append(seen_ways(codes, [a.get(k) for a in self.axes], own, zero) if any(c is not None for c in codes) else (np.zeros(WAYS), None, {}))
        way = settled(self.chest, [f + self.trust(HELMET_SAYS, k) * np.maximum(s[0] - s[0].max(), -HELMET_MOST) for k, (f, s) in enumerate(zip(self.face, self.seen))])
        heads = []
        for k, (p, q) in enumerate(way):
            total, turn, shift = self.seen[k]
            if turn is None or abs(np.degrees(wrap(ANGLES[p] - ANGLES[q]))) > 75:
                continue
            against = max(total[(q + d) % WAYS] for d in range(WAYS // 2 - 6, WAYS // 2 + 7))
            if self.side(k) == 'down' and total[q] - against < 2:
                continue  # head down only sure moments teach: there the helmet leads
            heads.append((k, HEADINGS[turn[q]], {f: s[q] for f, s in shift.items()}))
        return [p for p, _ in way], [q for _, q in way], heads

    def ways(self, chest, face):
        """The way of the chest and of the face for every moment, as directions of the tunnel."""
        return [tuple(x * np.cos(ANGLES[a]) + y * np.sin(ANGLES[a]) for a in (p, q)) for (_, x, y), p, q in zip(self.zeros, chest, face)]
