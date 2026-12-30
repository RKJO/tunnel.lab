"""One way into the tunnel out of the same way flown several times: what entrance.mjs asks of Python.

    python entrance.py job.json

A flyer comes in by a way he has learnt, so four entrances into head down are four readings of one movement, each with its own
mistakes. The runs are laid over one another in time (a run may start later and go a little faster or slower) and every point of
the body goes where the middle one of them has it. A hand misread in one run is outvoted, which no single run could tell.

The job (entrance.mjs writes it): `{ points, ways: [{ name, runs: [{ t0, from, to }], out }] }`. `points` is the manikin's file of
the whole film; `t0` is the second he has left the doorway, `from`-`to` what is wanted of the run around it. `out` is a file of the
same shape with one run in it, second 0 = `from`; it names the runs, and how far they lie from the middle, in `runs`.
"""
import json
import sys
import warnings

import numpy as np

RATE = 25  # moments a second: the runs' own fall between one another's
SURE = 0.9
CAP = 0.35  # metres: a point farther off than this is a misreading, and how far does not matter
PACES = np.linspace(0.85, 1.18, 12)
LATE = 0.3  # seconds a run may be moved by
STRANGE = 0.25  # metres from the middle (the median over the run): this is another way in, and it is left out
TRUNK = [5, 6, 11, 12]


def track(frames, at):
    """`at.shape x points x 3` of a run at seconds `at`, straight lines between its frames; NaN outside it and where a point is missing."""
    own = [f for f in frames if f.get('points')]
    times = np.array([f['t'] for f in own])
    body = np.array([[p[:3] if p else [np.nan] * 3 for p in f['points']] for f in own], float)
    k = np.clip(np.searchsorted(times, at) - 1, 0, len(times) - 2)
    part = (at - times[k]) / (times[k + 1] - times[k])
    out = body[k] + part[:, None, None] * (body[k + 1] - body[k])
    # The ends of the run may fall half a frame short: there it stands still.
    out[(at < times[0] - 0.1) | (at > times[-1] + 0.1)] = np.nan
    out[(part < 0) & (at >= times[0] - 0.1)] = body[0]
    out[(part > 1) & (at <= times[-1] + 0.1)] = body[-1]
    return out


def apart(a, b):
    """How far two runs lie from each other, moment by moment: metres, the mean over the body's points."""
    far = np.minimum(np.linalg.norm(a - b, axis=2), CAP)
    known = np.isfinite(far)
    return np.where(known.any(1), np.where(known, far, 0).sum(1) / np.maximum(known.sum(1), 1), np.nan)


def laid(run, frames, grid, onto):
    """`(late, pace)` that lay a run best over `onto` (moments `grid` seconds from t0)."""
    best = (np.inf, 0.0, 1.0)
    for lates, paces in ((np.arange(-LATE, LATE + 1e-9, 0.04), PACES), (None, None)):
        if lates is None:
            lates, paces = best[1] + np.linspace(-0.04, 0.04, 9), best[2] + np.linspace(-0.03, 0.03, 7)
        for late in lates:
            for pace in paces:
                far = apart(track(frames, run['t0'] + late + pace * grid), onto)
                if np.isfinite(far).mean() > 0.8 and (cost := np.nanmean(far)) < best[0]:
                    best = (cost, late, pace)
    return best[1], best[2]


def middle(runs, frames):
    """The runs laid over one another: `(grid, body, kept)`, `kept` = for every run `{ late, pace, off, left_out }`."""
    grid = np.arange(max(r['from'] - r['t0'] for r in runs), min(r['to'] - r['t0'] for r in runs) + 1e-9, 1 / RATE)
    own = [[f for f in frames if r['from'] - LATE - 0.5 <= f['t'] <= r['to'] + LATE + 0.5] for r in runs]
    plain = [track(f, r['t0'] + grid) for r, f in zip(runs, own)]
    # The run the others are nearest to comes first; then all of them are laid over their middle, twice.
    onto = plain[int(np.argmin([sum(np.nanmean(apart(a, b)) for b in plain) for a in plain]))]
    for _ in range(3):
        ways = [laid(r, f, grid, onto) for r, f in zip(runs, own)]
        ways = [(a - np.mean([w[0] for w in ways]), b / np.mean([w[1] for w in ways])) for a, b in ways]  # the middle keeps the runs' own pace
        bodies = [track(f, r['t0'] + a + b * grid) for (a, b), r, f in zip(ways, runs, own)]
        onto = np.nanmedian(bodies, axis=0)
        off = [float(np.nanmedian(apart(body, onto))) for body in bodies]
        fine = [o <= STRANGE for o in off]
        if sum(fine) >= 2:
            onto = np.nanmedian([body for body, ok in zip(bodies, fine) if ok], axis=0)
    kept = [{'late': round(a, 3), 'pace': round(b, 3), 'off': round(o, 3), 'left_out': not ok} for (a, b), o, ok in zip(ways, off, fine)]
    return grid, onto, kept


def smooth(body, sigma=0.04):
    """A median of an even number of runs jumps when they change places: a short bell over time takes that out."""
    reach = np.arange(-3, 4)
    bell = np.exp(-0.5 * (reach / RATE / sigma) ** 2)
    wide = np.pad(body, ((3, 3), (0, 0), (0, 0)), mode='edge')
    rows = np.stack([wide[3 + r:len(wide) - 3 + r] for r in reach])
    known = np.isfinite(rows)
    weight = (bell[:, None, None, None] * known).sum(0)
    return np.where(weight > 0, np.where(known, rows, 0).transpose(1, 2, 3, 0) @ bell / np.where(weight > 0, weight, 1), np.nan)


def main():
    warnings.filterwarnings('ignore', 'All-NaN slice')  # a point no run saw at a moment stays unknown
    with open(sys.argv[1]) as f:
        job = json.load(f)
    with open(job['points']) as f:
        film = json.load(f)
    for way in job['ways']:
        grid, body, kept = middle(way['runs'], film['frames'])
        body = smooth(body)
        frames = [{
            'i': k, 't': round(k / RATE, 3), 'rot': 0, 'score': SURE, 'kps': [[0, 0, 0]] * len(row), 'persons': [], 'films': 3,
            'points': [[*(round(float(v), 3) for v in p), SURE] if np.isfinite(p).all() else None for p in row],
        } for k, row in enumerate(body)]
        trunk = np.nanmean(body[:, TRUNK], axis=1)
        out = {**{k: film[k] for k in ('video', 'fps', 'width', 'height', 'chamber', 'stature')}, 'seconds': [], 'step': 1,
               't0': round(float(-grid[0]), 3), 'runs': [{**r, **k} for r, k in zip(way['runs'], kept)], 'frames': frames}
        with open(way['out'], 'w') as f:
            json.dump(out, f)
        said = ', '.join(f"{100 * k['off']:.0f} cm" + (' (pominięty)' if k['left_out'] else '') for k in kept)
        print(f"{way['name']}: {len(kept)} przelotów, od środka {said}; {np.linalg.norm(np.diff(trunk, axis=0), axis=1).sum():.1f} m w {grid[-1] - grid[0]:.1f} s")


if __name__ == '__main__':
    main()
