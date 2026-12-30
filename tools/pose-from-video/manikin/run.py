"""One training filmed by two or more measured cameras -> the flyer's body in space, moment by moment, for draft.mjs.

    python -m manikin work/stala/<film>/manikin.json

join.mjs crosses the detector's points and knows about where he was; a body put together out of single points turns back
to front, loses its arms before a dark suit and takes white shoes for a white helmet. Here a whole manikin is laid on all
the films at once (search.py), and which way its chest and face are turned is read off the detector's sides, the face and
the helmet's own looks (facing.py). It knows nothing of the figures: what he flew comes out of the films alone.

The job (fixed.mjs writes it): `{ films: [{ video, camera, keypoints, silhouettes, sync }], joined, flights: [{ from, to }],
radius, door, out }`, the main film first, `camera` a camera file at the film's size, `keypoints` detect.py's file of that film,
`silhouettes` flights.py's, `joined` join.mjs's file; `detector` (rtmpose or blaze) is asked once more about a body that stands. `out` is `joined` over again with the manikin's points where the flights are, and `bodies` in
the frames says so. Progress goes to stderr as `done/todo`.
"""
import json
import multiprocessing
import os
import pickle
import shutil
import sys
import tempfile
import time
from concurrent.futures import ProcessPoolExecutor, as_completed

import cv2
import numpy as np

from . import model
from .again import detector, faces, standing
from .clock import balls, shifts
from .cuts import Film, Flight, glimpses, lying, trunks
from .facing import ROUNDS, Heads, maps_without, white_of, zeros
from .model import (ANKLE_L, ELBOW_L, HEAD, HEEL_L, HIP_L, HIPS, KNEE_L, MID, NECK, SHOULDER, SHOULDER_L, SHOULDER_UP, TOE_L, WRIST_L, camera, from_points,
                    joints, learnt, setup, turns, unit)
from .search import Search

SURE = 0.9  # what draft.mjs is told of every point of a manikin
# A poor reading leaves the films lined up badly, his height wrong and his way astray. What the first search makes of it tells
# better, and when it parts from what was thought by more than this, everything is cut and searched once more.
LATE = 0.03  # seconds between the films: at 3 m/s a hand's breadth
TALLER = 0.03  # of his height
ASTRAY = 0.5, 0.02  # metres from the way he was cut out by, and the share of moments that may be farther
SIZES = (0.9, 0.95, 1.0, 1.05)  # of his height, tried on LOOKS moments of every flight
LOOKS = 16


def points_of(body):
    """The body as the detector's 26 points (Halpe26) in the tunnel. The arms hang from shoulders at rest and are as long
    as the avatar's: a raised arm reaches farther than his, and would pull the whole draft up."""
    J, (chest, head), s = joints(body).astype(float), turns(body), model.size
    at = [None] * 26
    ear = J[HEAD]
    at[0] = ear + head @ [0, -0.045 * s, 0.075 * s]
    at[3], at[4] = ear + head @ [0.08 * s, 0, 0], ear - head @ [0.08 * s, 0, 0]
    at[17], at[18] = ear + head @ [0, 0.125 * s, 0.05 * s], J[NECK] + chest @ [0, 0.045 * s, 0]
    for k in (0, 1):
        shoulder = J[MID] + chest @ [(SHOULDER if k == 0 else -SHOULDER) * s, SHOULDER_UP * s, 0]
        elbow = shoulder + 0.287 * s * unit(J[ELBOW_L + k] - J[SHOULDER_L + k])
        at[5 + k], at[7 + k], at[9 + k] = shoulder, elbow, elbow + 0.258 * s * unit(J[WRIST_L + k] - J[ELBOW_L + k])
        at[11 + k], at[13 + k], at[15 + k] = J[HIP_L + k], J[KNEE_L + k], J[ANKLE_L + k]
        along = unit(J[TOE_L + k] - J[HEEL_L + k])
        heel = J[HEEL_L + k] + 0.05 * s * along
        at[20 + k], at[22 + k], at[24 + k] = heel + 0.2 * s * along, heel + 0.17 * s * along, heel
    return [p if p is None else [*(round(float(v), 3) for v in p), SURE] for p in at]


def nearest(frames, times, field, within):
    """`field` of the frame nearest to each of `times`, None farther than `within` seconds."""
    own = [f for f in frames if f.get(field)]
    if not own:
        return [None] * len(times)
    at = np.array([f['t'] for f in own])
    out = []
    for t in times:
        k = int(np.abs(at - t).argmin())
        out.append(own[k][field] if abs(at[k] - t) <= within else None)
    return out


class Job:
    """What every process of the run knows; the pictures lie in files, a flight at a time."""

    def __init__(self, job, folder):
        self.folder = folder
        with open(job['joined']) as f:
            self.joined = json.load(f)
        self.films = [Film(f['video'], f['camera'], f.get('sync')) for f in job['films']]
        self.cameras = (model.Camera * len(self.films))(*(camera(f['camera']) for f in job['films']))
        self.stature, self.radius = job.get('stature') or self.joined['stature'] or model.AVATAR, job['radius']
        places = trunks(self.joined['frames'])
        shapes = [None] * len(self.films)
        for c, own in enumerate(job['films']):
            if own.get('silhouettes'):
                with open(own['silhouettes']) as f:
                    shapes[c] = json.load(f)['frames']
        places += glimpses(self.films, shapes, np.array([f['t'] for f in self.joined['frames']]), self.radius)
        self.job, self.places = job, places
        self.flights = [Flight(s['from'], s['to'], self.films[0].fps, places) for s in job['flights']]
        self.lost = [n for n, f in enumerate(self.flights) if f.middle is None or len(f.times) < 5]
        self.flights = [f for n, f in enumerate(self.flights) if n not in self.lost]
        for flight, middle in zip(self.flights, job.get('middles') or []):
            flight.middle = np.array(middle)
        # Each film's own points on the main film's clock, for whoever is asked which side is left.
        self.points = [nearest(self.joined['frames'], f.times, 'points', 0.4 / f.rate) for f in self.flights]
        self.film_points = []
        for film, own in zip(self.films, job['films']):
            with open(own['keypoints']) as f:
                frames = [{**k, 't': (k['t'] - film.start) / film.pace} for k in json.load(f)['frames']]
            self.film_points.append([nearest(frames, f.times, 'kps', 0.03) for f in self.flights])

    def path(self, *name):
        return os.path.join(self.folder, '-'.join(str(n) for n in name) + '.pkl')

    def save(self, what, *name):
        with open(self.path(*name), 'wb') as f:
            pickle.dump(what, f, protocol=5)

    def load(self, *name):
        with open(self.path(*name), 'rb') as f:
            return pickle.load(f)

    def cuts(self, n):
        return [self.load('body', c, n) for c in range(len(self.films))]

    # The stages; each runs in a process of its own and leaves its result in a file.

    def cut_bodies(self, c):
        film = self.films[c]
        for n, cuts in enumerate(film.bodies(self.flights, film.empties(self.flights))):
            self.save(cuts, 'body', c, n)

    def cut_heads(self, c):
        places, speeds = [], []
        for n, flight in enumerate(self.flights):
            at = np.array([joints(b)[HEAD] for b in self.load('found', n)], float)
            places.append(at)
            speeds.append(np.gradient(at, axis=0) * flight.rate)
        for n, cuts in enumerate(self.films[c].heads(self.flights, places, speeds)):
            self.save(cuts, 'head', c, n)

    def find(self, n):
        flight, cuts = self.flights[n], self.cuts(n)
        search = Search(self.cameras, cuts, self.load('colours'), self.points[n], flight.rate, len(flight.times))
        before = self.load('found', n) if os.path.exists(self.path('found', n)) else None  # the second time round
        self.save(search.body(flight.middle, lying([f.lens for f in self.films], cuts, flight.middle), before), 'found', n)

    def judge(self, n):
        """What tells the films' clocks and his height better than the detector did: where each film has the helmet, and what
        bodies of other SIZES cost."""
        flight, cuts, colours, found = self.flights[n], self.cuts(n), self.load('colours'), self.load('found', n)
        seen = [balls(film.lens, own, colours[c].looks, found, flight.rate) for c, (film, own) in enumerate(zip(self.films, cuts))]
        search = Search(self.cameras, cuts, colours, [None] * len(flight.times), flight.rate, len(flight.times))
        at = np.unique(np.linspace(0, len(found) - 1, LOOKS).astype(int))
        costs = np.zeros(len(SIZES))
        for i, times in enumerate(SIZES):
            setup(self.stature * times, self.radius)
            for k in at:
                costs[i] += search.fit(k, found[k], 260, 0.7, seed=int(k))[1]
        setup(self.stature, self.radius)
        self.save((seen, costs, len(at)), 'judged', n)

    def outline(self, n):
        flight = self.flights[n]
        search = Search(self.cameras, self.cuts(n), self.load('colours'), [None] * len(flight.times), flight.rate, len(flight.times))
        found = self.load('found', n)
        self.save(search.outlines(found, zeros(found)), 'outlines', n)

    def finish(self, n):
        flight = self.flights[n]
        search = Search(self.cameras, self.cuts(n), self.load('colours'), self.points[n], flight.rate, len(flight.times))
        self.save(search.limbed(search.turned(self.load('found', n), self.load('facing')[n])), 'bodies', n)

    def cut_again(self, c):
        try:
            read = detector(self.job.get('detector'))
        except (ImportError, OSError, SystemExit) as err:
            print(f'the detector could not be asked again: {err}', file=sys.stderr)
            read = None
        bodies = [self.load('found', n) for n in range(len(self.flights))]
        self.save(standing(self.films[c], read, self.flights, bodies, self.stature) if read else [{} for _ in bodies], 'again', c)

    def heads(self, n):
        lenses = [f.lens for f in self.films]
        moments = len(self.flights[n].times)
        again = [self.load('again', c)[n] for c in range(len(self.films))]
        points = [[more.get(k, own) for k, own in enumerate(first[n])] for first, more in zip(self.film_points, again)]
        joined = [new or old for new, old in zip(faces(lenses, again, moments), self.points[n])]
        return Heads(self.load('found', n), [self.load('head', c, n) for c in range(len(self.films))], self.load('whites'), lenses, points, joined, self.load('outlines', n))

    def look(self, n):
        heads = self.heads(n)
        counts = self.load('counts')
        chest, face, own = heads.look({side: maps_without(counts[side], n) for side in counts})
        self.save((heads.teaches(own), heads.ways(chest, face)), 'looked', n)

    def first_looks(self, n):
        heads = self.heads(n)
        self.save(heads.teaches(heads.first), 'looked', n)

    # What needs all flights at once.

    def learn(self, bodies):
        """The colours of him in every film, out of the bodies known so far."""
        samples = [[] for _ in self.films]
        for n, own in bodies.items():
            for c, s in enumerate(learnt(own, self.cameras, self.cuts(n))):
                samples[c].append(s)
        self.save([model.Colours({part: [p for s in own for p in s[part]] for part in range(1, model.PARTS)}) for own in samples], 'colours')

    def better(self):
        """The job as the first search says it should have been, and in words what was wrong; `(None, '')` when nothing was."""
        judged = [self.load('judged', n) for n in range(len(self.flights))]
        late, middle, _, _ = shifts([f.lens for f in self.films], [(f.times, j[0]) for f, j in zip(self.flights, judged)])
        ends = [t for f in self.flights for t in (f.times[0], f.times[-1])]
        worst = max(abs(at + rate * (t - middle)) for at, rate in late for t in (min(ends), max(ends)))
        # A curve through the costs of the sizes: its lowest place, no farther than the sizes tried.
        bend, slope, _ = np.polyfit(SIZES, sum(j[1] for j in judged) / sum(j[2] for j in judged), 2)
        times = float(np.clip(-slope / (2 * bend), SIZES[0], SIZES[-1])) if bend > 0 else 1.0
        middles = [[(J[HIPS] + J[NECK]) / 2 for J in (joints(b) for b in self.load('found', n))] for n in range(len(self.flights))]
        off = np.concatenate([np.linalg.norm(np.array(m) - f.middle, axis=1) for m, f in zip(middles, self.flights)])
        said = [f'zegary o {1000 * worst:.0f} ms'] if worst > LATE else []
        said += [f'wzrost {self.stature * times:.2f} m zamiast {self.stature:.2f}'] if abs(times - 1) > TALLER else []
        said += ['droga lotu'] if (off > ASTRAY[0]).mean() > ASTRAY[1] else []
        if not said:
            return None, ''
        clocks = [{'at': film.start - film.pace * (at - rate * middle), 'rate': film.pace * (1 - rate)} for film, (at, rate) in zip(self.films, late)]
        films = [{**own, 'sync': {**(own.get('sync') or {}), **clock}} if c else own for c, (own, clock) in enumerate(zip(self.job['films'], clocks))]
        # Where the first search strayed for a moment, its neighbours and the silhouettes hold the way.
        ways = [Flight(f.times[0], f.times[-1], self.films[0].fps, [(t, *m, 1.0) for t, m in zip(f.times, own)] + [p for p in self.places if p[4] < 1]).middle
                for f, own in zip(self.flights, middles)]
        return {**self.job, 'films': films, 'stature': self.stature * times, 'middles': [w.tolist() for w in ways]}, ', '.join(said)

    def gather(self, first=False):
        looked = {n: self.load('looked', n) for n in range(len(self.flights))}
        taught = {n: v if first else v[0] for n, v in looked.items()}
        self.save({side: {n: v[side] for n, v in taught.items()} for side in ('up', 'down')}, 'counts')
        if not first:
            self.save([looked[n][1] for n in range(len(self.flights))], 'facing')

    def written(self, out):
        """`joined` with every flight's bodies in it."""
        found = {}
        for n, flight in enumerate(self.flights):
            for i, body in zip(flight.frames, self.load('bodies', n)):
                found[int(i)] = points_of(body)
        at = np.array(sorted(found))
        frames = []
        for f in self.joined['frames']:
            i = int(at[np.abs(at - f['i']).argmin()]) if len(at) else -9
            near = abs(i - f['i']) <= 1
            frames.append({**f, 'points': found[i], 'score': SURE, 'manikin': True} if near else f)
        # The clocks as they were read by in the end: whoever puts the films side by side asks for them.
        sync = [{**was, 'at': round(film.start, 4), 'rate': round(film.pace, 6)} for was, film in zip(self.joined.get('sync', []), self.films[1:])]
        with open(out, 'w') as f:
            json.dump({**self.joined, 'stature': round(self.stature, 3), **({'sync': sync} if sync else {}), 'frames': frames}, f)


_job = None


def begin(job, folder):
    global _job
    cv2.setNumThreads(1)
    _job = Job(job, folder)
    setup(_job.stature, _job.radius)
    model.doorway(job.get('door'))


def work(stage, n):
    getattr(_job, stage)(n)


class Crew:
    """Processes that do the stages, a film or a flight each, and say how far they are. `todo` is in seconds of work, about."""
    WEIGHT = {'cut_bodies': 3, 'find': 22, 'judge': 2, 'outline': 8, 'cut_heads': 2, 'cut_again': 24, 'first_looks': 1, 'look': 3, 'finish': 24}

    def __init__(self):
        self.done, self.todo, self.pool = 0, 0, None

    def begin(self, job, folder):
        self.end()
        begin(job, folder)
        cores = os.cpu_count() or 2
        self.pool = ProcessPoolExecutor(cores - 1 if cores > 3 else cores, multiprocessing.get_context('spawn'), begin, (job, folder))
        # The longest flights first, so that nobody waits for the last one alone.
        self.flights = sorted(range(len(_job.flights)), key=lambda n: -len(_job.flights[n].times))

    def end(self):
        if self.pool:
            self.pool.shutdown()

    def whose(self, stage):
        return range(len(_job.films)) if stage.startswith('cut') else self.flights

    def plan(self, *stages):
        self.todo += sum(self.WEIGHT[s] * len(self.whose(s)) for s in stages)

    def run(self, stage):
        for one in as_completed([self.pool.submit(work, stage, n) for n in self.whose(stage)]):
            one.result()
            self.done += self.WEIGHT[stage]
            print(f'{self.done}/{self.todo}', file=sys.stderr, flush=True)


def main():
    with open(sys.argv[1]) as f:
        job = json.load(f)
    if len(job['films']) < 2:
        raise SystemExit('ERROR: manekin potrzebuje co najmniej dwóch filmów tego samego lotu.')
    started = time.time()
    with tempfile.TemporaryDirectory(dir=os.path.dirname(os.path.abspath(sys.argv[1]))) as folder:
        crew = Crew()
        crew.begin(job, folder)
        if not _job.flights:
            raise SystemExit('ERROR: za mało punktów ciała, żeby ustawić manekina.')
        found = lambda: {n: dict(enumerate(_job.load('found', n))) for n in crew.flights}
        first = ('cut_bodies', 'find', 'judge')
        rest = ('outline', 'cut_heads', 'cut_again', 'first_looks', *['look'] * ROUNDS, 'finish')
        crew.plan(*first, *rest)

        crew.run('cut_bodies')
        _job.learn({n: {k: b for k, p in enumerate(_job.points[n]) if p and (b := from_points(p)) is not None} for n in crew.flights})
        crew.run('find')
        _job.learn(found())
        crew.run('judge')
        better, wrong = _job.better()
        if better:
            crew.begin(better, folder)
            crew.plan(*first[:2])
            crew.run('cut_bodies')
            crew.run('find')
            _job.learn(found())
        crew.run('outline')
        crew.run('cut_heads')
        crew.run('cut_again')
        _job.save([white_of([cut for n in crew.flights for cut in _job.load('head', c, n).values()]) for c in range(len(_job.films))], 'whites')
        crew.run('first_looks')
        _job.gather(first=True)
        for _ in range(ROUNDS):
            crew.run('look')
            _job.gather()
        crew.run('finish')
        crew.end()
        _job.written(job['out'])
        if os.environ.get('MANIKIN_KEEP'):  # every stage's files, to look into a run that went wrong
            shutil.copytree(folder, os.environ['MANIKIN_KEEP'], dirs_exist_ok=True)
        lost = f', bez punktów: {len(_job.lost)}' if _job.lost else ''
        again = f' (poprawione: {wrong})' if wrong else ''
        print(f"{job['out']}: manekin w {len(_job.flights)} lotach{lost}{again}, {time.time() - started:.0f} s")
