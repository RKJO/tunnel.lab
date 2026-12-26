"""One flight: where the manikin was at every moment, looked for in all films at once.

A single frame is easily read wrong (a dark suit before a dark door, white shoes taken for a white helmet), so nothing
is settled frame by frame. Several bodies are kept for every moment, carried forward and backward through the flight, and
the cheapest way through all of them wins. Arms and legs, which hide in front of the trunk, come after it: every way of
holding them is drawn, and again the whole flight decides.
"""
import ctypes as ct

import numpy as np

from .model import (ALL_MOVES, ANKLE_L, ANKLE_R, ELBOW_L, ELBOW_R, FRONT, GAZE, HAND_L, HAND_R, HEAD, HEEL_L, HEEL_R, HIP_L, HIP_R, HIPS, JOINTS, KNEE_L,
                    KNEE_R, MID, NECK, POINTS, SHOULDER_L, SHOULDER_R, TOE_L, TOE_R, WRIST_L, WRIST_R, Wish, from_points, here, held, joints, lib, matrix,
                    nearby, row, spun, state, turns, unit, upended, views)
from . import model

PICTURE = 0.02  # what a nat of a picture weighs against the rest: neighbouring pixels say much the same thing
SAID = 0.35  # what the detector's points weigh
KEPT = 6  # bodies carried on from every moment
BEGINS = 6  # bodies every moment begins from
CLEAR = 0.05  # of 1: silhouettes that say less than this about how he lies are not asked (cuts.py's `lying`)

# How far (metres, one sigma) each joint may go from one moment to the next beyond how the whole body flies.
MOVES = np.zeros(JOINTS)
MOVES[[HIP_L, HIP_R, NECK, SHOULDER_L, SHOULDER_R, HEAD, GAZE, FRONT, MID]] = 0.06
MOVES[[KNEE_L, KNEE_R, ELBOW_L, ELBOW_R]] = 0.09
MOVES[[ANKLE_L, ANKLE_R, WRIST_L, WRIST_R]] = 0.13
FREE = np.divide(1, 2 * MOVES ** 2, out=np.zeros(JOINTS), where=MOVES > 0)
# What tells two bodies apart when only different ones are to be kept.
TELLING = [NECK, HEAD, GAZE, FRONT, HIPS, KNEE_L, KNEE_R]
# Smoothing: how near (metres, one sigma) a joint keeps to where its neighbours in time would have it, round after round.
SMOOTHER = ((0.07, 260, 0.7), (0.055, 260, 0.55), (0.045, 260, 0.45), (0.035, 260, 0.35), (0.03, 260, 0.3))
LOOSER = {**dict.fromkeys((ANKLE_L, ANKLE_R, TOE_L, TOE_R, HEEL_L, HEEL_R), 0.35), **dict.fromkeys((WRIST_L, WRIST_R, HAND_L, HAND_R), 0.14),
          **dict.fromkeys((KNEE_L, KNEE_R), 0.6), **dict.fromkeys((ELBOW_L, ELBOW_R), 0.3)}


class Search:
    """The flight's pictures and points, and the bodies tried on them. `cuts[film][moment]`, `points[moment]` or None."""

    def __init__(self, cameras, cuts, colours, points, rate, moments):
        self.cameras, self.cuts, self.rate, self.moments = cameras, cuts, rate, moments
        self.points = points
        self.looks = {(c, k): colours[c].looks(cut) for c, own in enumerate(cuts) for k, cut in own.items()}
        self.wide = None
        self.wish = [self.wish_at(k) for k in range(moments)]
        self.look_at(self.looks)

    def look_at(self, looks, wide=None):
        self.kept_alive = looks, wide  # the views hold only their addresses
        self.views = [views(self.cuts, k, looks, wide) for k in range(self.moments)]

    def wish_at(self, k):
        w = Wish(picture=PICTURE)
        points = self.points[k]
        if not points:
            return w
        w.points = SAID
        face = [p for p in points[:5] if p and p[3] > 0.3]
        if face:
            w.point[0][:] = [*np.average([p[:3] for p in face], 0, [p[3] for p in face]), float(np.mean([p[3] for p in face]))]
        for n, i in enumerate(POINTS):
            if i and points[i] and points[i][3] > 0.2:
                w.point[n][:] = points[i][:4]
        return w

    # ---- one moment ----

    def cost(self, k, body):
        return float(lib.energy(self.cameras, self.views[k], len(self.cuts), ct.byref(self.wish[k]), ct.byref(state(body))))

    def fit(self, k, body, tries, scale=1.0, place=None, hold=None, speed=None, seed=0, moves=ALL_MOVES):
        """`body` moved to where it covers moment `k` better, and what it then costs. `place`, `hold`: where its joints should
        stay about, which the returned cost leaves out. `speed`: how fast he flies there (m/s)."""
        wish = Wish.from_buffer_copy(self.wish[k])
        if speed is not None:
            wish.speed[:] = [float(np.clip(v, -9, 9)) for v in speed]
        alone = Wish.from_buffer_copy(wish)
        if place is not None:
            np.ctypeslib.as_array(wish.place)[:] = place
            np.ctypeslib.as_array(wish.hold)[:] = hold
        s = state(body)
        lib.improve(self.cameras, self.views[k], len(self.cuts), ct.byref(wish), ct.byref(s), tries, scale, int(seed) & 0x7fffffff, moves)
        return row(s), float(lib.energy(self.cameras, self.views[k], len(self.cuts), ct.byref(alone), ct.byref(s)))

    # ---- the whole flight ----

    def starts(self, middle, lies, before=None):
        """Bodies to begin from: the detector's points turned all four ways round and upended, bodies laid along the
        silhouettes either way up, and those an earlier search found (`before`), as they are, back to front and upended.
        After a short look the most promising ones are kept, of both ways up."""
        known = {k: body for k, p in enumerate(self.points) if p and (body := from_points(p)) is not None}
        found = [[] for _ in range(self.moments)]
        for k in range(self.moments):
            tried = []
            near = min(known, key=lambda q: abs(q - k)) if known else None
            if near is not None and (near == k or abs(near - k) % 5 == 0 or k in (0, self.moments - 1)):
                body = known[near].copy()
                body[:3] += (middle[k] - middle[near]).astype(np.float32)
                tried += [spun(body, d) for d in ((0, 90, 180, 270) if near == k else (0, 180))] + [spun(upended(body), d) for d in (0, 180)]
            if lies[k] is not None and lies[k][2] >= CLEAR:
                where, along, _ = lies[k]
                tried += [spun(model.lain(where, way * along), d) for way in (1, -1) for d in (0, 90, 180, 270)]
            if before is not None:
                tried += [before[k], spun(before[k], 180), upended(before[k])]
            if len(tried) > BEGINS:
                looked = sorted((self.fit(k, body, 90, 1.2, seed=k * 31 + n) for n, body in enumerate(tried)), key=lambda f: f[1])
                up = [(lambda J: (J[NECK] - J[HIPS])[1] > 0)(joints(f[0])) for f in looked]
                least = [f for f, u in zip(looked, up) if u][:2] + [f for f, u in zip(looked, up) if not u][:2]
                tried = [f[0] for f in (least + [f for f in looked if not any(f is one for one in least)])[:BEGINS]]
            for n, body in enumerate(tried):
                fitted, cost = self.fit(k, body, 340, 1, seed=k * 17 + n)
                found[k].append((fitted, cost, joints(fitted)))
        return found if any(found) else None

    @staticmethod
    def going(before, after):
        """What going from each of `before` (n x joints x 3) to `after` costs: the body's own speed is free up to 5 m/s, its shape is not."""
        moved = after[None] - before
        whole = moved[:, HIPS]
        shape = ((moved - whole[:, None]) ** 2).sum(2)
        return np.minimum(shape * FREE, 5).sum(1) + np.maximum(0, np.linalg.norm(whole, axis=1) - 0.2) ** 2 / (2 * 0.04 ** 2)

    def carried(self, found, backward=False):
        """Bodies carried on from moment to moment one way, the best KEPT different ones; `{moment: [(body, cost, joints)]}`."""
        out, before = {}, []
        way = -1 if backward else 1
        for k in range(self.moments)[::way]:
            tried = [(*f, None) for f in found[k]]
            for n, (body, _, J, _, speed) in enumerate(before):
                on = body.copy()
                on[:3] += 0.85 * speed
                fitted, cost = self.fit(k, on, 170, 0.7, J + 0.85 * speed, np.where(FREE > 0, 45.0, 0), speed=way * speed * self.rate, seed=k * 17 + n)
                tried.append((fitted, cost, joints(fitted), n))
            scored = []
            for body, cost, J, _ in tried:
                if before:
                    total = np.array([b[3] for b in before]) + self.going(np.stack([b[2] for b in before]), J)
                    n = int(np.argmin(total))
                    scored.append((body, cost, J, cost + total[n], J[HIPS] - before[n][2][HIPS]))
                else:
                    scored.append((body, cost, J, cost, np.zeros(3)))
            scored.sort(key=lambda s: s[3])
            kept = []
            for s in scored:
                if all(np.linalg.norm(s[2] - q[2], axis=1)[TELLING].max() > 0.07 for q in kept):
                    kept.append(s)
                if len(kept) == KEPT:
                    break
            if kept:
                least = kept[0][3]
                before = [(b, c, J, total - least, np.clip(speed, -0.25, 0.25)) for b, c, J, total, speed in kept]
            out[k] = [s[:3] for s in kept]
        return out

    def way(self, *sets):
        """The cheapest way through the flight, one body for every moment."""
        choice = [sum((s[k] for s in sets), []) for k in range(self.moments)]
        cost, back = np.array([c[1] for c in choice[0]]), []
        for before, after in zip(choice, choice[1:]):
            places, came, total = np.stack([c[2] for c in before]), [], []
            for _, own, J in after:
                t = cost + self.going(places, J)
                came.append(int(np.argmin(t)))
                total.append(t[came[-1]] + own)
            back.append(came)
            cost = np.array(total)
        n = int(np.argmin(cost))
        order = [n]
        for came in back[::-1]:
            n = came[n]
            order.append(n)
        return [c[n][0] for c, n in zip(choice, order[::-1])]

    def smooth(self, bodies, rounds=SMOOTHER):
        """Every body once more on its pictures, drawn towards where its neighbours in time would have it."""
        bodies = [b.copy() for b in bodies]
        J = [joints(b) for b in bodies]
        loose = np.ones(JOINTS)
        loose[list(LOOSER)] = list(LOOSER.values())
        for near, tries, scale in rounds:
            for part in range(3):
                for k in range(part, self.moments, 3):
                    a, b, c, d = (J[k + n] if 0 <= k + n < self.moments else None for n in (-2, -1, 1, 2))
                    if b is not None and c is not None:
                        place, sure = ((4 * b + 4 * c - a - d) / 6, 6) if a is not None and d is not None else ((b + c) / 2, 4)
                        speed = (c[HIPS] - b[HIPS]) / 2
                    elif c is not None and d is not None:
                        place, sure, speed = 2 * c - d, 1, d[HIPS] - c[HIPS]
                    elif b is not None and a is not None:
                        place, sure, speed = 2 * b - a, 1, b[HIPS] - a[HIPS]
                    else:
                        continue
                    bodies[k], _ = self.fit(k, bodies[k], tries, scale, place, loose * sure / (2 * near * near), speed=speed * self.rate, seed=k * 13 + int(near * 1e4) + part)
                    J[k] = joints(bodies[k])
        return bodies

    def body(self, middle, lies, before=None):
        """The flight's first reading, arms and legs still rough; None when no moment has anything to begin from."""
        found = self.starts(middle, lies, before)
        if found is None:
            return None
        return self.smooth(self.way(found, self.carried(found), self.carried(found, backward=True)))

    def outlines(self, bodies, zeros, ways=12, every=2):
        """What the pictures alone say about the way of the chest: moment by moment the cost of the body turned each of `ways`
        ways round its length (`zeros` of facing.py) and laid on them anew. Back to front the outline is nearly the same, but
        knees and feet then bend the wrong way. Every way begins from limbs held alike, or the first reading would win by
        having been worked on the longest."""
        J = [joints(b) for b in bodies]
        out = np.full((self.moments, ways), np.nan)
        at = sorted({*range(0, self.moments, every), self.moments - 1})
        for k in at:
            a, b = max(0, k - 1), min(self.moments - 1, k + 1)
            speed = (J[b][HIPS] - J[a][HIPS]) * self.rate / max(1, b - a)
            _, x, y = zeros[k]
            now = turns(bodies[k])[0][:, 2]
            now = np.arctan2(now @ y, now @ x)
            wish = self.wish[k]
            for n in range(ways):
                way = 2 * np.pi * n / ways
                turn = (np.degrees(way - now) + 180) % 360 - 180
                body = spun(bodies[k], 180) if abs(turn) > 90 else bodies[k]
                body = spun(body, turn - 180 * np.sign(turn) if abs(turn) > 90 else turn)
                q = body[3:31].reshape(7, 4)
                q[1] = q[2] = 0, 0, 0, 1
                for leg in (5, 6):
                    q[leg] = model.limb_turn(-matrix(q[leg])[:, 1])
                body[31:] = 0.6, 0.6, 0.45, 0.45, 0.55, 0.55
                points, wish.points = wish.points, 0  # what the detector says of it is asked elsewhere (facing.said)
                wish.chest[:], wish.chest_hold = [float(v) for v in x * np.cos(way) + y * np.sin(way)], 30.0
                body, _ = self.fit(k, body, 400, 0.8, speed=speed, seed=k * 7 + n)
                wish.chest_hold = 0.0
                out[k, n] = self.cost(k, body)
                wish.points = points
        for n in range(ways):
            out[:, n] = np.interp(np.arange(self.moments), at, out[at, n])
        return out

    # ---- arms and legs ----

    def turned(self, bodies, facing):
        """`facing[k]` = the way of the chest and of the face (facing.py): from here on the body keeps them."""
        out = []
        for k, body in enumerate(bodies):
            chest, face = facing[k]
            axes, _ = turns(body)
            J = joints(body)
            along = unit(J[NECK] - J[HIPS])
            across = lambda v: v - along * (v @ along)
            now, wanted = across(axes[:, 2]), across(np.asarray(chest, float))
            turn = np.degrees(np.arctan2(np.cross(now, wanted) @ along, now @ wanted))
            if abs(turn) > 120:  # read back to front: his sides change places, his limbs stay
                body, turn = spun(body, 180), turn - 180 * np.sign(turn)
            body = spun(body, turn) if abs(turn) > 4 else body.copy()
            # The head stays where the films show it and only turns: how far it nods is known from its place over the neck.
            up = unit(J[HEAD] - J[NECK]).astype(float)
            head = model.standing(up, np.cross(up, np.asarray(face, float)))
            axes, _ = turns(body)
            body[3:31].reshape(7, 4)[2] = model.quaternion(axes.T @ head)
            wish = self.wish[k]
            wish.chest[:], wish.chest_hold = [float(v) for v in chest], 14.0
            wish.face[:], wish.face_hold = [float(v) for v in head[:, 2]], 16.0
            out.append(body)
        return out

    def limbs(self, bodies, legs):
        """Both arms or both legs over the whole flight, out of every way to hold them."""
        choice = [self.options(k, body, legs) for k, body in enumerate(bodies)]
        cost, back = choice[0]['cost'], []
        for p, q in zip(choice, choice[1:]):
            left, right = limb_going(p, q, 0, legs), limb_going(p, q, 1, legs)
            by_left = cost[:, None, :] + left[:, :, None]
            came_left = by_left.argmin(0)
            by_left = by_left.min(0)
            both = by_left[:, :, None] + right[None]
            came_right = both.argmin(1)
            cost = both.min(1) + q['cost']
            cost -= cost.min()
            back.append((came_left, came_right))
        a, b = np.unravel_index(int(cost.argmin()), cost.shape)
        order = [(a, b)]
        for came_left, came_right in back[::-1]:
            b0 = came_right[a, b]
            a, b = came_left[a, b0], b0
            order.append((a, b))
        out = []
        for body, c, (a, b) in zip(bodies, choice, order[::-1]):
            for side, way in ((0, c['ways'][0][a]), (1, c['ways'][1][b])):
                body = held(body, legs, side, way[:3], way[3:6])
            out.append(body)
        return out

    def options(self, k, body, legs, most=36):
        """The best different ways to hold each arm (leg) at one moment, and the cost of every pair of them."""
        axes = matrix(body[3:7]) if legs else turns(body)[0]
        s, speed, films = state(body), self.wish[k].speed, len(self.cuts)
        found = []
        for side in (0, 1):
            ways, soft = LIMB_WAYS[legs](axes, 1 - 2 * side)
            gain = np.zeros(len(ways), np.float32)
            lib.ways(self.cameras, self.views[k], films, ct.byref(s), int(legs), side, speed, here(ways), len(ways), here(gain))
            cost = soft - PICTURE * gain
            own, ends = [], []
            for n in np.argsort(cost)[:4000]:
                middle, end = limb_ends(ways[n], legs)
                if all(max(np.linalg.norm(middle - m), 0.8 * np.linalg.norm(end - e)) > 0.07 for m, e in ends):
                    own.append(n)
                    ends.append((middle, end))
                if len(own) == most:
                    break
            J = joints(body)
            a, b, c = (HIP_L, KNEE_L, ANKLE_L) if legs else (SHOULDER_L, ELBOW_L, WRIST_L)
            now = with_end(np.concatenate([unit(J[b + side] - J[a + side]), unit(J[c + side] - J[b + side])])[None], axes, legs)
            found.append(np.ascontiguousarray(np.concatenate([ways[own], now]), np.float32))
        left, right = found
        gl, gr, twice = np.zeros(len(left), np.float32), np.zeros(len(right), np.float32), np.zeros((len(left), len(right)), np.float32)
        lib.pairs(self.cameras, self.views[k], films, ct.byref(s), int(legs), speed, here(left), len(left), here(right), len(right), here(gl), here(gr), here(twice))
        rest = []
        for side, ways in enumerate(found):
            # What the joints and the detector's points say, without the pictures.
            own = np.array([lib.energy(self.cameras, self.views[k], 0, ct.byref(self.wish[k]), ct.byref(state(held(body, legs, side, w[:3], w[3:6])))) for w in ways])
            rest.append(own + (0 if legs else hugging(ways[:, :3] @ axes[:, 1])))
        cost = (rest[0] - PICTURE * gl)[:, None] + (rest[1] - PICTURE * gr)[None] + PICTURE * twice
        return {'cost': cost - cost.min(), 'ways': found, 'ends': [np.stack([np.stack(limb_ends(w, legs)) for w in ways]) for ways in found], 'axes': axes}

    def alone(self, bodies, tries, scale):
        """Every body moved to where it covers its own moment best, whatever its neighbours do."""
        J = [joints(b) for b in bodies]
        out = []
        for k, body in enumerate(bodies):
            a, b = max(0, k - 1), min(self.moments - 1, k + 1)
            self.wish[k].speed[:] = [float(np.clip(v, -9, 9)) for v in (J[b][HIPS] - J[a][HIPS]) * self.rate / max(1, b - a)]
            out.append(self.fit(k, body, tries, scale, seed=k)[0])
        return out

    def limbed(self, bodies):
        """The flight's last reading, out of `turned`'s. Legs before arms: they are larger and hide less."""
        bodies = self.alone(bodies, 500, 1.0)
        self.look_at(self.looks, {at: nearby(own, 2, (12, 30)) for at, own in self.looks.items()})
        bodies = self.limbs(self.limbs(bodies, legs=True), legs=False)
        self.look_at({at: nearby(own, 1, (10,), model.ARM_PARTS) for at, own in self.looks.items()})
        return self.smooth(self.alone(bodies, 300, 0.6))


# ---- every way to hold a limb ----

def evenly(n):
    """`n` directions spread evenly over a ball."""
    k = np.arange(n) + 0.5
    high, round_ = np.arccos(1 - 2 * k / n), np.pi * (1 + 5 ** 0.5) * k
    return np.stack([np.cos(round_) * np.sin(high), np.cos(high), np.sin(round_) * np.sin(high)], 1)


EVENLY = evenly(160)


def hugging(up):
    """An arm along the body shows in no film, so it is said only when the films say it."""
    return 0.7 * np.clip((-up - 0.55) / 0.35, 0, 1)


def with_end(two, axes, legs):
    """The limb's third piece added: a hand goes on along the forearm, a foot points down and ahead of the shin."""
    lower = two[:, 3:6]
    if not legs:
        return np.concatenate([two, lower], 1)
    ahead = axes[:, 2] - lower * (lower @ axes[:, 2])[:, None]
    ahead /= np.maximum(1e-6, np.linalg.norm(ahead, axis=1))[:, None]
    return np.concatenate([two, 0.6 * lower + 0.8 * ahead], 1)


def arm_ways(axes, side):
    """All ways to hold an arm (n x 9: the directions of its three pieces in the tunnel) and how little each is liked."""
    upper = EVENLY * [side, 1, 1]
    upper = upper[(EVENLY[:, 0] > -0.5) & (EVENLY[:, 2] > -0.7)]
    lower = EVENLY @ axes.T
    pairs, along = pairs_of(upper @ axes.T, lower, -0.8)
    bend = np.arccos(np.clip(along, -1, 1))
    ahead = pairs[:, 3:6] @ axes[:, 2] - pairs[:, :3] @ axes[:, 2] * along
    soft = 0.5 * (bend - 0.7) ** 2 + np.where(bend > 0.35, 3 * np.clip(-ahead - 0.25, 0, None), 0) + hugging(pairs[:, :3] @ axes[:, 1])
    return np.ascontiguousarray(with_end(pairs, axes, False), np.float32), soft


def leg_ways(axes, side):
    """The same for a leg: the thigh from a little back to well ahead, the knee bending back."""
    own = EVENLY * [side, 1, 1]
    own = own[(EVENLY[:, 1] < 0.3) & (EVENLY[:, 0] > -0.4) & (EVENLY[:, 0] < 0.9) & (EVENLY[:, 2] > -0.65)]
    pairs, along = pairs_of(own @ axes.T, EVENLY @ axes.T, -0.75)
    bend = np.arccos(np.clip(along, -1, 1))
    ahead = pairs[:, 3:6] @ axes[:, 2] - pairs[:, :3] @ axes[:, 2] * along
    x, y, z = (pairs[:, :3] @ axes).T
    soft = 0.5 * ((bend - 0.5) / 0.8) ** 2 + np.where(bend > 0.3, 4 * np.clip(ahead - 0.1, 0, None), 0) + 0.5 * ((np.arctan2(z, -y) - 0.25) / 0.7) ** 2 + 0.5 * ((x * side - 0.12) / 0.35) ** 2
    return np.ascontiguousarray(with_end(pairs, axes, True), np.float32), soft


LIMB_WAYS = {False: arm_ways, True: leg_ways}


def pairs_of(upper, lower, least):
    along = upper @ lower.T
    a, b = np.nonzero(along >= least)
    return np.concatenate([upper[a], lower[b]], 1), along[a, b]


def limb_ends(way, legs):
    """Where the elbow (knee) and the hand (ankle) are from the shoulder (hip), metres."""
    upper, lower = (0.463, 0.429) if legs else (0.344, 0.394)
    middle = upper * model.size * way[:3]
    return middle, middle + lower * model.size * way[3:6]


def limb_going(p, q, side, legs):
    """What a limb going from each way of one moment to each of the next costs: how far its two ends move against the
    tunnel or against the body, whichever is less. A flyer who spins takes his arms along."""
    out = 0
    for end, near in ((0, 0.06), (1, 0.10)) if legs else ((0, 0.07), (1, 0.11)):
        a, b = p['ends'][side][:, end], q['ends'][side][:, end]
        still = ((a[:, None] - b[None]) ** 2).sum(2)
        along = (((a @ p['axes'])[:, None] - (b @ q['axes'])[None]) ** 2).sum(2)
        out = out + np.minimum(np.minimum(still, along) / (2 * near * near), 6)
    return out
