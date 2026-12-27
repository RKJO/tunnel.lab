"""Which moment of each film is which moment of the main one, once more and better than from the detector's points.

join.mjs lines the films up on points that a poor reading puts up to a hand's breadth beside the body, or on its other end; then
the clocks part by up to a tenth of a second, and at 3 m/s that is a third of a metre. A helmet is one round thing that every
film shows, so with the bodies known about, the clocks are set where the lines of sight to it cross best.
"""
import cv2
import numpy as np

from .model import HEAD, HELMET, PX, joints

BALL = 0.132  # metres: the helmet's radius
CLEARLY = 60  # 1/30 nat: how much more like a helmet the disc must look than the ring round it
MISS = 0.12  # metres: lines farther apart say only that one of them is wrong
PAUSE = 0.09  # seconds between two frames that may still be read across


def balls(lens, cuts, looks, bodies, rate):
    """Where one film alone has the helmet, near where `bodies` have it: `(times, ways)`, seconds from each moment's own to
    when the film shows it added to the moment's number / rate, and unit vectors of the lines of sight."""
    heads = np.array([joints(b)[HEAD] for b in bodies], float)
    speeds = np.gradient(heads, axis=0) * rate
    times, pixels = [], []
    for k, cut in sorted(cuts.items()):
        place = heads[k] + speeds[k] * cut['late']
        at = (lens.draw(place)[0][0] - cut['at']) * cut['zoom'] + PX / 2
        r = BALL * lens.focal / np.linalg.norm(place - lens.at) * cut['zoom']
        reach = int(np.ceil(1.6 * r))
        x, y = (int(round(v)) for v in at)
        if not (reach + 1 < x < PX - reach - 2 and reach + 1 < y < PX - reach - 2):
            continue
        yy, xx = np.mgrid[-reach - 1:reach + 2, -reach - 1:reach + 2]
        far = np.hypot(xx, yy)
        disc = np.clip(r + 0.5 - far, 0, 1)
        ring = np.clip(1.55 * r + 0.5 - far, 0, 1) - disc
        own = looks(cut)[HELMET - 1].astype(np.float32)
        like = cv2.filter2D(own, -1, (disc / disc.sum() - ring / ring.sum()).astype(np.float32), borderType=cv2.BORDER_CONSTANT)
        near = like[y - reach:y + reach + 1, x - reach:x + reach + 1]
        b, a = np.unravel_index(int(near.argmax()), near.shape)
        if near[b, a] < CLEARLY or not (0 < a < 2 * reach and 0 < b < 2 * reach):
            continue
        # Between the pixels: the top of a curve through the best one and its neighbours.
        dx, dy = (0.5 * (p - q) / (p - 2 * near[b, a] + q) if p - 2 * near[b, a] + q < 0 else 0 for p, q in ((near[b, a - 1], near[b, a + 1]), (near[b - 1, a], near[b + 1, a])))
        times.append(k / rate + cut['late'])
        pixels.append((np.array([x - reach + a + dx, y - reach + b + dy]) - PX / 2) / cut['zoom'] + cut['at'])
    return np.array(times), lens.ways(np.array(pixels).reshape(-1, 2))


def ways_at(seen, t, pause=PAUSE):
    """Lines of sight `(times, ways)` read at the seconds `t`, between the two frames around each; nan where there are none."""
    times, ways = seen
    if len(times) < 2:
        return np.full((len(t), 3), np.nan)
    j = np.clip(np.searchsorted(times, t), 1, len(times) - 1)
    a, b = times[j - 1], times[j]
    k = ((t - a) / np.maximum(b - a, 1e-9))[:, None]
    out = ways[j - 1] * (1 - k) + ways[j] * k
    out /= np.linalg.norm(out, axis=1)[:, None]
    out[(t < a) | (t > b) | (b - a > pause)] = np.nan
    return out


def crossing(lenses, ways):
    """The places nearest to all films' lines of sight, moment by moment, and how far (metres, rms) the lines pass from them; nan
    with fewer than two."""
    n = len(ways[0])
    square, side, seen, parts = np.zeros((n, 3, 3)), np.zeros((n, 3)), np.zeros(n, int), []
    for lens, way in zip(lenses, ways):
        known = np.isfinite(way[:, 0])
        flat = np.eye(3) - np.einsum('ni,nj->nij', np.nan_to_num(way), np.nan_to_num(way))
        flat[~known] = 0
        square, side, seen = square + flat, side + flat @ lens.at, seen + known
        parts.append((flat, lens.at))
    place, off = np.full((n, 3), np.nan), np.full(n, np.nan)
    good = seen >= 2
    if good.any():
        place[good] = np.linalg.solve(square[good], side[good][..., None])[..., 0]
        off[good] = np.sqrt(sum((np.einsum('nij,nj->ni', flat[good], place[good] - at) ** 2).sum(1) for flat, at in parts))
    return place, off


def shifts(lenses, flights):
    """How much later than thought each film's frames were taken: for every film `(at, rate)`, the seconds at `middle` of the
    training and those gained per second from there. `flights` = `[(seconds of its moments, [balls' answer by film])]`, the main film's
    clock left as it is. Returns `(shifts, middle, miss before, miss after)`."""
    middle = float(np.mean([t.mean() for t, _ in flights]))
    span = max(1.0, max(t[-1] for t, _ in flights) - min(t[0] for t, _ in flights)) / 2
    turned = lambda x, c, t: 0.0 if c == 0 else x[2 * c - 2] + x[2 * c - 1] * (t.mean() - middle) / span

    def cost(x):
        all_ = []
        for t, own in flights:
            _, e = crossing(lenses, [ways_at((times + t[0] + turned(x, c, t), ways), t) for c, (times, ways) in enumerate(own)])
            all_.append(np.minimum(np.nan_to_num(e, nan=MISS), MISS) ** 2)  # not seen costs as much as a miss
        all_ = np.concatenate(all_)
        return float(all_.mean()), float(np.sqrt(np.median(all_)))

    x = np.zeros(2 * (len(lenses) - 1))
    first = best = cost(x)
    step = 0.04
    while step >= 0.001:
        moved = False
        for i in range(len(x)):
            for d in (step, -step):
                y = x.copy()
                y[i] += d
                c = cost(y)
                if c[0] < best[0] - 1e-12:
                    best, x, moved = c, y, True
        step = step if moved else step / 2
    return [(0.0, 0.0)] + [(float(x[2 * c]), float(x[2 * c + 1] / span)) for c in range(len(lenses) - 1)], middle, first[1], best[1]
