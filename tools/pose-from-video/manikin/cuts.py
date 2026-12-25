"""The flyer cut out of every film, moment by moment, with the empty chamber as it was behind him.

A flight is a row of moments, one for every frame of the main film (every other one of a film with 50 a second). For
each of them every film gives the frame nearest to it: small cuts of one size in metres, so a body drawn by model.c and
the film it is laid on have the same scale whether he was half a metre from the lens or six.
"""
import cv2
import numpy as np

from .clock import crossing, ways_at
from .model import PX, RATE, unit

WIDTH = 960  # the films are read at about this size, and their backgrounds kept
AROUND = 1.2  # metres from his middle to the edge of a body's cut
BEHIND = 41  # frames whose median is the empty chamber behind one flight
LONG = 12.0  # seconds before and after the flight they come from: light drifts, and he covers no place for half of so long
HX, HEAD_AROUND = 64, 0.2  # the head's cut: pixels, metres from its middle to the edge
GLIMPSE = 0.3  # what the middle of the silhouettes weighs against the middle of the joined trunk: it is rough, but it does not stray far


class Flight:
    """`from`-`to` seconds of the main film as moments 0, 1, 2…: `times`, and `middle[k]`, about where he was (metres; None when
    `places`, rows `t, x, y, z, weight`, are too few to tell)."""

    def __init__(self, start, end, fps, places):
        step = max(1, round(fps / RATE))
        self.frames = np.arange(int(np.ceil(start * fps / step - 1e-6)) * step, end * fps + 1e-6, step).astype(int)
        self.times = self.frames / fps
        self.rate = fps / step
        self.middle = path(places, self.times)


def trunks(frames):
    """Rows for `Flight` out of joined points: the middle of the shoulders and hips that are known."""
    out = []
    for f in frames:
        own = [p[:3] for i in (5, 6, 11, 12) if f.get('points') and (p := f['points'][i]) and p[3] >= 0.25]
        if len(own) >= 2:
            out.append((f['t'], *np.mean(own, 0), 1.0))
    return out


def glimpses(films, silhouettes, times, radius):
    """Rows for `Flight` out of the silhouettes' middles (flights.py's frames of every film, None for a film without them):
    where their lines of sight cross at `times`."""
    ways = []
    for film, frames in zip(films, silhouettes):
        own = [f for f in frames or [] if f.get('middle')]
        at = np.array([(f['t'] - film.start) / film.pace for f in own])
        ways.append(ways_at((at, film.lens.ways(np.array([f['middle'] for f in own], float).reshape(-1, 2))), times, pause=0.2))
    places, _ = crossing([film.lens for film in films], ways)
    inside = (np.hypot(places[:, 0], places[:, 2]) < radius + 0.2) & (places[:, 1] > 0) & (places[:, 1] < 6)
    return [(t, *p, GLIMPSE) for t, p, ok in zip(times, places, inside) if ok]


def path(places, times):
    """Where the middle of the trunk was at `times`: a line through the places of 0.8 s either way, the strays left out;
    None when the flight has too few of them."""
    seen = np.array(sorted(p for p in places if times[0] - 1 <= p[0] <= times[-1] + 1)).reshape(-1, 5)
    if len(seen) < 8:
        return None
    out = np.full((len(times), 3), np.nan)
    for k, t in enumerate(times):
        own = seen[np.abs(seen[:, 0] - t) <= 0.8]
        if len(own) < 3:
            continue
        off = own[:, 0] - t
        bell = own[:, 4] * np.exp(-(off / max(0.12, 1.3 * np.abs(off).min())) ** 2 / 2)
        line, trust = np.stack([np.ones_like(off), off], 1), np.ones(len(own))
        for _ in range(6):
            w = np.sqrt(bell * trust)[:, None]
            fit = np.linalg.lstsq(line * w, own[:, 1:4] * w, rcond=None)[0]
            trust = 1 / (1 + (np.linalg.norm(own[:, 1:4] - line @ fit, axis=1) / 0.08) ** 2)
        out[k] = fit[0]
    known = np.isfinite(out[:, 0])
    if not known.any():
        return None
    return np.stack([np.interp(times, times[known], out[known, a]) for a in range(3)], 1)


def silhouette(cut):
    """The middle (pixels from the cut's own) and the longer axis of what differs from the empty chamber in one cut, and how
    much longer it is (0-1); None when hardly anything does."""
    unlike = (np.abs(cut['picture'].astype(np.int16) - cut['empty']).max(2) > 30) & (cut['inside'] > 127)
    unlike = cv2.morphologyEx(unlike.astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    rows, cols = np.nonzero(cv2.morphologyEx(unlike, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8)))
    if len(rows) < 60:
        return None
    at = np.stack([cols, rows], 1) - PX / 2
    near = np.exp(-(at ** 2).sum(1) / (2 * 45 ** 2))  # far from the middle it may be somebody behind the glass
    middle = near @ at / near.sum()
    spread, axes = np.linalg.eigh((at - middle).T * near @ (at - middle) / near.sum())
    return middle, axes[:, 1], (1 - spread[0] / spread[1]) * min(1, np.sqrt(spread[1]) * 2 * AROUND / PX / 0.25)


def lying(lenses, cuts, middle):
    """How he lies as the silhouettes alone show it, moment by moment: `(where, along, clear)`, his middle in space, a unit
    vector along him, head or feet first, and how clear that is (0-1); None where fewer than two films show him. It asks
    no detector, so it is right also where a body upside down was read as one that stands."""
    out = []
    for k, place in enumerate(middle):
        square, aside, way, seen = [], np.zeros((3, 3)), np.zeros(3), 0
        for lens, own in zip(lenses, cuts):
            cut, there = own.get(k), lens.facing(place)
            shape = silhouette(cut) if cut is not None and there is not None else None
            if shape is None:
                continue
            right, down, away, pixel, metres = there
            back = np.linalg.inv(metres * cut['zoom'])  # pixels of the cut -> metres right and down
            long, at = back @ shape[1], back @ (shape[0] - (pixel - cut['at']) * cut['zoom'])
            # His length lies in the plane of the line of sight and of the axis it shows as.
            square.append(shape[2] * np.cross(away, unit(right * long[0] + down * long[1])))
            look = unit(place + right * at[0] + down * at[1] - lens.at)
            flat = np.eye(3) - np.outer(look, look)
            aside, way, seen = aside + flat, way + flat @ lens.at, seen + 1
        if seen < 2:
            out.append(None)
            continue
        square = np.array(square)
        spread, axes = np.linalg.eigh(square.T @ square)
        out.append((np.linalg.solve(aside, way), axes[:, 0], float(min(1, spread[1]))))
    return out


class Lens:
    """A camera file (fixed-camera.mjs) at the film's size, for numpy: where it draws places of the tunnel."""

    def __init__(self, file):
        from .model import matrix
        self.focal, self.centre, self.bend = file['focal'], np.array(file['centre'], float), file['distortion']
        self.at = np.array(file['at'], float)
        self.axes = matrix(np.array(file['turn'], float) / np.linalg.norm(file['turn']))
        self.fisheye = file.get('lens') == 'fisheye'
        self.width, self.height = file['width'], file['height']

    def draw(self, places):
        """Pixels (n x 2) of `places` (n x 3), and how far ahead of the camera each is."""
        v = (np.atleast_2d(places) - self.at) @ self.axes
        aside, ahead = np.hypot(v[:, 0], v[:, 1]), -v[:, 2]
        u = np.arctan2(aside, ahead) if self.fisheye else aside / np.maximum(ahead, 1e-6)
        k = self.focal * u * (1 + sum(b * u ** (2 * n + 2) for n, b in enumerate(self.bend))) / np.maximum(aside, 1e-9)
        return np.stack([self.centre[0] + k * v[:, 0], self.centre[1] - k * v[:, 1]], 1), ahead

    def ways(self, pixels):
        """The lines of sight through `pixels` (n x 2) as unit vectors of the tunnel: `draw` the other way round."""
        aside = np.atleast_2d(pixels) - self.centre
        far = np.linalg.norm(aside, axis=1)
        u = far / self.focal
        for _ in range(12):
            bent = u * (1 + sum(b * u ** (2 * n + 2) for n, b in enumerate(self.bend)))
            u = u - (bent - far / self.focal) / (1 + sum((2 * n + 3) * b * u ** (2 * n + 2) for n, b in enumerate(self.bend)))
        off = u if self.fisheye else np.arctan(u)
        k = np.sin(off) / np.maximum(far, 1e-9)
        return np.stack([k * aside[:, 0], -k * aside[:, 1], -np.cos(off)], 1) @ self.axes.T

    def facing(self, place):
        """At `place`: right and down of the picture there and the way away from the camera (unit vectors of the tunnel), its
        pixel, and the 2 x 2 matrix that turns metres right and down into pixels; None where the lens does not reach."""
        far = np.linalg.norm(place - self.at)
        away = (place - self.at) / far
        right = self.axes[:, 0] - away * (self.axes[:, 0] @ away)
        right /= np.linalg.norm(right)
        down = np.cross(away, right)
        pixels, ahead = self.draw(np.stack([place, place + 0.02 * right, place + 0.02 * down]))
        if ahead.min() < 0.12:
            return None
        return right, down, away, pixels[0], ((pixels[1:] - pixels[0]) / 0.02).T


class Film:
    """One film with its camera and its clock (`sync` of join.mjs: its second for second t of the main film is at + rate * t)."""

    def __init__(self, video, camera, sync=None):
        self.video, self.lens = video, Lens(camera)
        self.start, self.pace = (sync['at'], sync['rate']) if sync else (0.0, 1.0)
        cap = cv2.VideoCapture(video)
        self.fps, self.total = cap.get(cv2.CAP_PROP_FPS), int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
        if not self.fps or self.total < 1:
            raise SystemExit(f'ERROR: {video}: nie da się odczytać filmu.')
        self.small = min(1.0, WIDTH / max(self.lens.width, self.lens.height)) if max(self.lens.width, self.lens.height) > WIDTH else 1.0

    def frame_at(self, t):
        """The film's frame nearest to second `t` of the main film, and how much later than `t` it was taken."""
        j = int(np.clip(round((self.start + self.pace * t) * self.fps), 0, self.total - 1))
        return j, (j / self.fps - self.start) / self.pace - t

    def read(self, wanted):
        """`(number, picture)` of the wanted frames, in the film's order."""
        cap, wanted = cv2.VideoCapture(self.video), set(wanted)
        for j in range(max(wanted, default=-1) + 1):
            if not cap.grab():
                return
            if j in wanted:
                ok, picture = cap.retrieve()
                if not ok:
                    return
                yield j, picture

    def shrink(self, picture):
        return picture if self.small == 1 else cv2.resize(picture, None, fx=self.small, fy=self.small, interpolation=cv2.INTER_AREA)

    def empties(self, flights):
        """The empty chamber behind each flight: the median of BEHIND frames around it."""
        spans = [sorted({self.frame_at(t)[0] for t in np.linspace(max(0, f.times[0] - LONG), f.times[-1] + LONG, BEHIND)}) for f in flights]
        out, kept = [None] * len(flights), {}
        for j, picture in self.read(set().union(*spans)):
            kept[j] = self.shrink(picture)
            for n, span in enumerate(spans):
                if out[n] is None and j >= span[-1]:
                    out[n] = middle_of([kept[i] for i in span if i in kept])
            needed = set().union(*(span for n, span in enumerate(spans) if out[n] is None), ())
            kept = {i: p for i, p in kept.items() if i in needed}
        return [middle_of([kept[i] for i in span if i in kept] or [np.zeros((2, 2, 3), np.uint8)]) if own is None else own for own, span in zip(out, spans)]

    def wanted(self, flights):
        """`{frame number: [(flight, moment, lateness)]}`"""
        out = {}
        for n, flight in enumerate(flights):
            for k, t in enumerate(flight.times):
                j, late = self.frame_at(t)
                out.setdefault(j, []).append((n, k, late))
        return out

    def bodies(self, flights, empties):
        """For every flight `{moment: cut}`: `picture` and `empty` (PX x PX x 3), `inside` (255 where the film goes that far),
        `zoom` (the cut's pixels per pixel of the film), `at` (the film's pixel in its middle) and `late`."""
        out = [{} for _ in flights]
        wanted = self.wanted(flights)
        for j, picture in self.read(wanted):
            small, inside = self.shrink(picture), None
            inside = np.full(small.shape[:2], 255, np.uint8)
            for n, k, late in wanted[j]:
                place = flights[n].middle[k]
                pixels, ahead = self.lens.draw(place)
                if ahead[0] < 0.1:
                    continue
                around = AROUND * self.lens.focal / max(0.55, np.linalg.norm(place - self.lens.at))
                u, v = pixels[0]
                if not (-around < u < self.lens.width + around and -around < v < self.lens.height + around):
                    continue
                zoom = PX / (2 * around)
                take = np.float32([[zoom / self.small, 0, PX / 2 - u * zoom], [0, zoom / self.small, PX / 2 - v * zoom]])
                cut = lambda p, flags=cv2.INTER_LINEAR: warped(p, take, PX, flags)
                out[n][k] = {'picture': cut(small), 'empty': cut(empties[n]), 'inside': cut(inside, cv2.INTER_NEAREST),
                             'zoom': float(zoom), 'at': np.float32([u, v]), 'late': float(late)}
        return out

    def heads(self, flights, places, speeds):
        """For every flight `{moment: cut}` of the head, whose place and speed are known by now, out of the full-size film:
        HX x HX pixels, 2 * HEAD_AROUND metres across the line of sight. `axes`: right, down and away of the cut."""
        out = [{} for _ in flights]
        wanted = self.wanted(flights)
        for j, picture in self.read(wanted):
            for n, k, late in wanted[j]:
                seen = self.lens.facing(places[n][k] + speeds[n][k] * late)
                if seen is None:
                    continue
                right, down, away, pixel, metres = seen
                if not (-60 < pixel[0] < self.lens.width + 60 and -60 < pixel[1] < self.lens.height + 60):
                    continue
                q = 2 * HEAD_AROUND / HX
                take = np.zeros((2, 3))
                take[:, :2] = np.linalg.inv(metres * q)
                take[:, 2] = HX / 2 - take[:, :2] @ pixel
                out[n][k] = {'picture': warped(picture, take, HX), 'inside': warped(np.full(picture.shape[:2], 255, np.uint8), take, HX, cv2.INTER_NEAREST),
                             'axes': np.concatenate([right, down, away]).astype(np.float32)}
        return out


def warped(picture, take, side, flags=cv2.INTER_LINEAR):
    """`picture` through the 2 x 3 matrix `take`, softened first where it is made smaller; only the needed part is touched."""
    back = cv2.invertAffineTransform(np.asarray(take, np.float64))
    corners = np.array([[0, 0, 1], [side, 0, 1], [0, side, 1], [side, side, 1]]) @ back.T
    shrinks = np.sqrt(abs(np.linalg.det(back[:, :2])))
    h, w = picture.shape[:2]
    room = 3 * shrinks + 3
    x0, y0 = (int(max(0, v)) for v in np.floor(corners.min(0) - room))
    x1, y1 = (int(min(e, v)) for e, v in zip((w, h), np.ceil(corners.max(0) + room)))
    if x1 - x0 < 2 or y1 - y0 < 2:
        return np.zeros((side, side) + picture.shape[2:], picture.dtype)
    part = picture[y0:y1, x0:x1]
    if flags == cv2.INTER_LINEAR and shrinks > 1.35:
        part = cv2.GaussianBlur(part, (0, 0), 0.45 * shrinks)
    moved = np.array(take, np.float64)
    moved[:, 2] += moved[:, :2] @ [x0, y0]
    return cv2.warpAffine(part, moved, (side, side), flags=flags, borderValue=0)


def middle_of(pictures):
    """The median of pictures, in bands: a copy of all of them at once would not always fit."""
    stack = np.stack(pictures)
    out = np.empty(stack.shape[1:], np.uint8)
    for y in range(0, stack.shape[1], 64):
        out[y:y + 64] = np.partition(stack[:, y:y + 64], len(stack) // 2, axis=0)[len(stack) // 2]
    return out
