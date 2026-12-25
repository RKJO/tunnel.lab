/**
 * One flight filmed by two or more measured cameras at once (fixed-camera.mjs) -> where every point of the body was in
 * the tunnel. One camera shows across and up well and how far the flyer is badly; where the lines of sight of two
 * cameras cross there is nothing left to guess: not the distance, not which end of the body is nearer, not how tall
 * he is.
 *
 *   node join.mjs work/centreline.keypoints.json work/ring.keypoints.json work/sideline.keypoints.json \
 *     --cameras flyspot-centreline,flyspot-ring,flyspot-sideline --out work/lot.keypoints.json
 *
 * The films need not start together nor count the seconds alike (FlySpot's three files say 25.06, 25.05 and 24.86
 * frames a second for one flight): `syncOf` finds the moment of one film that shows what another does from the body's
 * own motion. The first film is the main one: its frames, its seconds and its camera are the result's.
 *
 * The result is a keypoints file as detect.py's, which draft.mjs reads with the main film's camera. Its frames also carry
 * `points` (26 x [x, y, z, sureness], metres in the tunnel; null where fewer than two films saw the point) and the
 * file `stature` (the flyer's height, metres) and `sync` (what `syncOf` found for every film).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import * as THREE from 'three';
import { CHAMBER, DOOR, FLYER_HEIGHT } from '../../src/scene/dimensions.js';
import { SEG } from '../../src/scene/segments.js';
import { median, solve } from './fit.mjs';
import { cameraFor, loadCamera, onWall, viewOf } from './fixed-camera.mjs';

const POINTS = 26; // Halpe26, as detect.py gives them
const SEEN = 0.3; // below this the detector guessed the point (fit.mjs)
const SURE = 0.5; // the films are lined up in time only on what was seen this well
// Left and right points of the body, for a detector that took one side for the other.
const PAIRS = [[1, 2], [3, 4], [5, 6], [7, 8], [9, 10], [11, 12], [13, 14], [15, 16], [20, 21], [22, 23], [24, 25]];
const LIMBS = [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16];
const TWIN = Array.from({ length: POINTS }, (_, i) => PAIRS.find((p) => p.includes(i))?.find((k) => k !== i) ?? i);
// Body places that do not care which side is which: the films are lined up in time on these.
const MIDDLES = [[5, 6], [11, 12], [0, 0]];

const APART = 0.2; // seconds between two frames of a film that may still be read across
const LOST = 0.4; // metres: lines of sight that pass this far apart, or farther, do not look at one point at all
const OTHER = 0.3; // metres, the median: another flight, or a camera that stands elsewhere. A detector that often takes his feet for his head gives 0.2
const CLOSE = 0.12; // metres: lines that cross this well say the most about the moment, the others only that they missed
const REACH = 5; // seconds the films may start apart
const WINDOW = 6; // seconds of flight lined up at a time: their clocks part by less than a frame in it
const STRAY = 0.12; // metres: a line of sight this far from where the others cross may be a wrong reading
const TWO = 0.25; // metres: two lines of sight farther apart than this saw two different things
// Read upside down, a body lies the same way in every film, so the lines of sight cross as well as ever. But nobody goes
// over and back in half a second: a torso turned away from how it lies through most of the 0.8 s on both sides of it was
// misread. On the FlySpot films of 23.12 such readings came where the dark suit was lost against the dark door.
const OVER = { around: 0.8, most: 0.3 };

const _w = new THREE.Vector3();

/** How far apart two lines of sight pass (metres); LOST when they cross behind a camera. */
function gap(from, way, from2, way2) {
  _w.copy(from).sub(from2);
  const b = way.dot(way2);
  const [d, e] = [way.dot(_w), way2.dot(_w)];
  const k = 1 - b * b;
  if (k < 1e-6) return LOST;
  const [s, t] = [(b * e - d) / k, (e - b * d) / k];
  if (s <= 0 || t <= 0) return LOST;
  return _w.addScaledVector(way, s).addScaledVector(way2, -t).length();
}

/**
 * The point nearest to all lines of sight, `rays` = [{ from, way, c }] (Vector3s, `c` how surely it was seen):
 * `{ point, off }`, `off` = each line's distance from it in metres. A line counts for more the nearer its camera is,
 * as the same pixel is there a smaller piece of the body.
 */
export function crossing(rays) {
  let weights = rays.map((r) => r.c);
  let point;
  for (let pass = 0; pass < 2; pass++) {
    const A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    const b = [0, 0, 0];
    rays.forEach(({ from, way }, k) => {
      const [w, f] = [way.toArray(), from.toArray()];
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
        const q = weights[k] * ((i === j ? 1 : 0) - w[i] * w[j]);
        A[i][j] += q;
        b[i] += q * f[j];
      }
    });
    point = new THREE.Vector3(...solve(A, b));
    weights = rays.map((r) => r.c / Math.max(0.25, point.distanceToSquared(r.from)));
  }
  const off = rays.map(({ from, way }) => _w.copy(point).sub(from).cross(way).length());
  return { point, off };
}

/** `crossing` without the line of sight that spoils it: with three or more, one reading may be of something else. */
export function settled(rays) {
  let best = crossing(rays);
  let kept = rays;
  while (kept.length > 2 && Math.max(...best.off) > STRAY) {
    const tries = kept.map((_, k) => kept.filter((_, i) => i !== k)).map((some) => ({ some, ...crossing(some) }));
    const next = tries.reduce((a, b) => (Math.max(...b.off) < Math.max(...a.off) ? b : a));
    if (Math.max(...next.off) > 0.5 * Math.max(...best.off)) break;
    [best, kept] = [next, next.some];
  }
  return { ...best, rays: kept };
}

const swapped = (kps) => kps.map((_, i) => kps[TWIN[i]]);

/**
 * A film ready to be asked about any moment: `at(t)` = its 26 points there [x, y, c], read between the two frames
 * around `t`, or null where it has none. Between frames that took one side of the body for the other the later one is
 * turned back first.
 */
export function reader(frames) {
  const own = frames.filter((f) => f.kps).sort((a, b) => a.t - b.t);
  const far = (a, b) => LIMBS.reduce((sum, i) => sum + Math.min(a[i][2], b[i][2]) * Math.hypot(a[i][0] - b[i][0], a[i][1] - b[i][1]), 0);
  return {
    from: own[0]?.t ?? 0,
    to: own.at(-1)?.t ?? 0,
    at(t) {
      let [lo, hi] = [0, own.length];
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (own[mid].t <= t) lo = mid + 1; else hi = mid;
      }
      const [a, b] = [own[lo - 1], own[lo]];
      if (a && Math.abs(a.t - t) < 1e-6) return a.kps;
      if (!a || !b || b.t - a.t > APART) return null;
      const k = (t - a.t) / (b.t - a.t);
      const turned = swapped(b.kps);
      const next = far(a.kps, turned) < 0.7 * far(a.kps, b.kps) ? turned : b.kps;
      return a.kps.map(([x, y, c], i) => [x + k * (next[i][0] - x), y + k * (next[i][1] - y), Math.min(c, next[i][2])]);
    },
  };
}

/** The lines of sight to the body's MIDDLES (null where not surely seen). */
const middles = (view, kps) =>
  MIDDLES.map(([a, b]) => (kps && kps[a][2] >= SURE && kps[b][2] >= SURE ? view.ray([(kps[a][0] + kps[b][0]) / 2, (kps[a][1] + kps[b][1]) / 2]) : null));

/**
 * When `other` shows what `main` shows at its second `t`: `{ at, rate, off }`, the second `at + rate * t`, and `off`, how
 * far apart (metres, the median) the lines of sight to the body then pass. Both are `{ view, frames }`. Every WINDOW
 * of the flight looks for its own shift, since the files' seconds may run up to a second apart over two minutes; the
 * line through most of them is then settled on the whole film. Throws when nothing fits: other flights, or a camera
 * that has moved.
 */
export function syncOf(main, other) {
  const film = reader(other.frames);
  const own = main.frames.filter((f) => f.kps).map((f) => ({ t: f.t, rays: middles(main.view, f.kps) })).filter((f) => f.rays.some(Boolean)).sort((a, b) => a.t - b.t);
  const cache = new Map();
  // Every hundredth of a second of the other film once, however many shifts ask for it.
  const raysAt = (t) => {
    const key = Math.round(t * 100);
    if (!cache.has(key)) cache.set(key, middles(other.view, film.at(key / 100)));
    return cache.get(key);
  };
  /** How far apart the lines pass for every place the main film saw; null where the other film did not see it then. */
  const misses = (frames, when) => {
    const out = [];
    for (const { t, rays } of frames) {
      const theirs = raysAt(when(t));
      rays.forEach((way, k) => way && out.push(theirs[k] ? Math.min(LOST, gap(main.view.at, way, other.view.at, theirs[k])) : null));
    }
    return out;
  };
  // What the other film did not see costs as much as a miss: else a shift at which it hardly sees him would win.
  const cost = (frames, when, most = LOST) => {
    const all = misses(frames, when);
    return all.length ? all.reduce((sum, v) => sum + Math.min(most, v ?? most), 0) / all.length : most;
  };

  const windows = [];
  for (const f of own) {
    if (!windows.length || f.t - windows.at(-1)[0].t > WINDOW) windows.push([]);
    windows.at(-1).push(f);
  }
  const found = windows.filter((frames) => frames.length >= 20).map((frames) => {
    let best = { shift: 0, cost: Infinity };
    const all = [];
    for (let shift = -REACH; shift <= REACH + 1e-9; shift += 0.04) {
      const c = cost(frames, (t) => t + shift);
      all.push(c);
      if (c < best.cost) best = { shift, cost: c };
    }
    return { t: (frames[0].t + frames.at(-1).t) / 2, ...best, clear: median(all) - best.cost };
  });
  const lines = found.flatMap((a, i) => [{ at: a.shift, slope: 0 }, ...found.slice(i + 1).filter((b) => b.t - a.t > 2 * WINDOW).map((b) => {
    const slope = (b.shift - a.shift) / (b.t - a.t);
    return { at: a.shift - slope * a.t, slope };
  })]).filter(({ slope }) => Math.abs(slope) < 0.03);
  if (!lines.length) throw new Error('Za mało wspólnego lotu, żeby zgrać filmy w czasie.');
  const votes = ({ at, slope }) => found.reduce((sum, f) => sum + f.clear * Math.exp(-(((at + slope * f.t - f.shift) / 0.06) ** 2)), 0);
  let line = lines.reduce((a, b) => (votes(b) > votes(a) + 1e-9 ? b : a));
  // Around that line the whole film decides, down to a few milliseconds: a body at 4 m/s moves 16 cm from frame to frame.
  const whole = ({ at, slope }) => cost(own, (t) => at + (1 + slope) * t, CLOSE);
  const middle = (own[0].t + own.at(-1).t) / 2;
  const span = Math.max(1, (own.at(-1).t - own[0].t) / 2);
  let least = whole(line);
  for (let step = 0.04; step >= 0.004; step /= 2) {
    for (let moved = true; moved; ) {
      moved = false;
      for (const [d, tilt] of [[step, 0], [-step, 0], [0, step], [0, -step]]) {
        const next = { slope: line.slope + tilt / span, at: line.at + d - (tilt / span) * middle };
        const c = whole(next);
        if (c < least - 1e-6) [line, least, moved] = [next, c, true];
      }
    }
  }
  const met = misses(own, (t) => line.at + (1 + line.slope) * t).filter((v) => v !== null);
  const off = met.length < 3 * 20 ? LOST : median(met);
  if (off > OTHER) throw new Error(`Filmy nie pokazują tego samego lotu albo kamera stoi inaczej niż w kalibracji (linie wzroku mijają się o ${(100 * off).toFixed(0)} cm).`);
  return { at: line.at, rate: 1 + line.slope, off };
}

/** Rig lengths (metres) between points a detector gives; the rig's shoulders stand 0.92 of the torso above its hips. */
const BONES = [
  [[11, 13], SEG.thigh], [[12, 14], SEG.thigh], [[13, 15], SEG.shin], [[14, 16], SEG.shin],
  [[5, 7], SEG.upperArm], [[6, 8], SEG.upperArm], [[7, 9], SEG.forearm], [[8, 10], SEG.forearm],
];
const TORSO = 0.92 * SEG.torso;

/**
 * `films` = [{ view, frames, sync }], the main one first (its `sync` is left out) -> `{ frames, stature }`: for every
 * frame of the main film `{ i, t, points, films }`, and the flyer's height (metres) out of his limbs.
 *
 * Which side is left is settled for the flight as a whole: the lines of sight say when two films took different sides
 * for left, the body moving on says when both changed their mind at once, and of the two ways round that remain the
 * one more readings call it by wins.
 */
export function joinFilms(films) {
  const readers = films.map((f) => reader(f.frames));
  const when = films.map(({ sync }) => (t) => (sync ? sync.at + sync.rate * t : t));
  const ways = Array.from({ length: 2 ** films.length }, (_, w) => films.map((_, k) => Boolean((w >> k) & 1)));

  // Every moment of the main film counts, also one where it lost him itself: the others may have him.
  const moments = [...films[0].frames].sort((a, b) => a.t - b.t).map((f) => {
    const kps = readers.map((r, k) => r.at(when[k](f.t)));
    const rays = kps.map((own, k) => own?.map(([x, y, c]) => (c >= SEEN ? { from: films[k].view.at, way: films[k].view.ray([x, y]), c } : null)));
    const at = (way) => (i) => rays.map((own, k) => own?.[way[k] ? TWIN[i] : i]).filter(Boolean);
    const states = ways.map((way) => {
      const limbs = LIMBS.map((i) => { const seen = at(way)(i); return seen.length > 1 ? settled(seen) : null; });
      const off = limbs.map((l) => (l ? Math.min(LOST, Math.max(...l.off)) : null)).filter((v) => v !== null);
      const called = rays.filter((own, k) => own && way[k]).length / Math.max(1, rays.filter(Boolean).length);
      return { limbs, cost: (off.length ? off.reduce((a, b) => a + b, 0) / off.length : 0) / 0.05 + 0.3 * called };
    });
    return { i: f.i, t: f.t, seen: kps.filter(Boolean).length, at, states };
  });

  // The cheapest way through the flight: limbs that cross well and go on from where they were.
  const step = (a, b, dt) => {
    const moved = a.limbs.map((l, k) => (l && b.limbs[k] ? Math.min(0.6, l.point.distanceTo(b.limbs[k].point)) : null)).filter((v) => v !== null);
    return moved.length ? (moved.reduce((x, y) => x + y, 0) / moved.length / 0.1) * Math.min(1, 0.08 / Math.max(dt, 0.02)) : 0;
  };
  let total = moments[0]?.states.map((s) => s.cost) ?? [];
  const back = moments.slice(1).map((m, k) => {
    const before = moments[k];
    const from = m.states.map((s) => before.states.reduce((best, p, j) => {
      const c = total[j] + step(p, s, m.t - before.t);
      return c < best[0] ? [c, j] : best;
    }, [Infinity, 0]));
    total = from.map(([c], j) => c + m.states[j].cost);
    return from.map(([, j]) => j);
  });
  let state = total.indexOf(Math.min(...total));
  const chosen = new Array(moments.length);
  for (let k = moments.length - 1; k >= 0; k--) {
    chosen[k] = state;
    if (k) state = back[k - 1][state];
  }

  const frames = moments.map((m, k) => {
    const lines = m.at(ways[chosen[k]]);
    const points = Array.from({ length: POINTS }, (_, i) => {
      const seen = lines(i);
      if (seen.length < 2) return null;
      const { point, off, rays } = settled(seen);
      const worst = Math.max(...off);
      if (rays.length === 2 && worst > TWO) return null;
      const c = rays.reduce((sum, r) => sum + r.c, 0) / rays.length;
      return [...point.toArray(), c * Math.exp(-((worst / 0.2) ** 2))];
    });
    return { i: m.i, t: m.t, films: m.seen, points };
  });
  dropWrongTurns(frames);
  const size = sizeOf(frames);
  clean(frames, size);
  if (size) reachOut(frames, moments.map((m, k) => m.at(ways[chosen[k]])), size);
  return { frames, stature: size && size * FLYER_HEIGHT };
}

const between = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);

/**
 * A knee or a hand only one film saw: it lies on that line of sight, a thigh's or a forearm's length from the joint it
 * hangs on. There are two such places; the one nearer to where the point was a moment before or after is taken, and
 * none when no such moment is known and the two lie apart. `lines[k](i)` = the lines of sight to point `i` in frame `k`.
 */
function reachOut(frames, lines, size) {
  const known = (k, i) => frames[k]?.points[i]?.[3] >= SEEN;
  const measured = frames.map((_, k) => BONES.map(([[, b]]) => known(k, b)));
  BONES.forEach(([[a, b], length], bone) => frames.forEach((frame, k) => {
    if (known(k, b) || !known(k, a)) return;
    const [ray] = lines[k](b).sort((p, q) => q.c - p.c);
    if (!ray) return;
    const from = new THREE.Vector3(...frame.points[a]);
    const along = _w.copy(from).sub(ray.from).dot(ray.way);
    const nearest = ray.from.clone().addScaledVector(ray.way, along);
    const [aside, reach] = [nearest.distanceTo(from), length * size];
    if (aside > 1.3 * reach || along <= 0) return;
    const half = Math.sqrt(Math.max(0, reach * reach - aside * aside));
    const two = [half, -half].map((d) => nearest.clone().addScaledVector(ray.way, d));
    const beside = frames.map((f, j) => (measured[j][bone] && Math.abs(f.t - frame.t) <= APART ? f : null)).filter(Boolean).sort((p, q) => Math.abs(p.t - frame.t) - Math.abs(q.t - frame.t))[0];
    if (!beside && half > 0.08) return;
    const there = beside ? two.reduce((p, q) => (between(q.toArray(), beside.points[b]) < between(p.toArray(), beside.points[b]) ? q : p)) : nearest;
    frame.points[b] = [...there.toArray(), 0.6 * ray.c];
  }));
}

/** The flyer's size over the rig's: the median of his limbs' lengths over the rig's, limb by limb; null when unseen. */
export function sizeOf(frames) {
  const ratios = BONES.map(([[a, b], length]) => frames.map(({ points }) => (points[a]?.[3] >= SURE && points[b]?.[3] >= SURE ? between(points[a], points[b]) / length : null)).filter(Boolean));
  const torso = frames.map(({ points: p }) => ([5, 6, 11, 12].every((i) => p[i]?.[3] >= SURE) ? between([0, 1, 2].map((k) => (p[5][k] + p[6][k]) / 2), [0, 1, 2].map((k) => (p[11][k] + p[12][k]) / 2)) / TORSO : null)).filter(Boolean);
  const known = [...ratios, torso, torso].filter((r) => r.length >= 5).map(median); // the torso is seen best, so it counts twice
  return known.length ? median(known) : null;
}

/** The way from his hips to his shoulders (a unit Vector3), null where the torso is not known. */
function torsoOf({ points: p }) {
  if (![5, 6, 11, 12].every((i) => p?.[i]?.[3] >= SEEN)) return null;
  return new THREE.Vector3(...[0, 1, 2].map((k) => p[5][k] + p[6][k] - p[11][k] - p[12][k])).normalize();
}

/** Forgets the body in the frames read upside down (OVER). */
function dropWrongTurns(frames) {
  const ways = frames.map(torsoOf);
  const wrong = frames.map(({ t }, k) => {
    if (!ways[k]) return false;
    const near = ways.filter((way, j) => way && j !== k && Math.abs(frames[j].t - t) <= OVER.around);
    if (near.length < 6) return false;
    const mean = near.reduce((sum, way) => sum.add(way), new THREE.Vector3()).divideScalar(near.length);
    return mean.length() > OVER.most && mean.dot(ways[k]) < 0;
  });
  frames.forEach((f, k) => wrong[k] && f.points.fill(null));
}

/** Whether he flies head up for most of these joined frames: his shoulders above his hips. Null when no torso is known. */
export function headAbove(frames) {
  const rises = frames.map(torsoOf).filter(Boolean).map((way) => way.y);
  return rises.length ? rises.reduce((a, b) => a + b, 0) > 0 : null;
}

// A flight begins and ends at the door: this far (metres, across the net) from its middle his torso has left it. In the
// picture the door hides half the chamber, so flights.py adds two seconds at each end; in space they can go again.
const LEFT = 0.9;
const LEAVES = 0.25; // seconds kept before he has left it and after he is back
const HOLE = 1.5; // seconds: longer than this near the door, or unseen, and what comes after is not the same flight

/** The flight `{ from, to }` without the moments he still stood at the door; as it was when he is never seen away from it. */
export function awayFromDoor(frames, { from, to }) {
  const [x, , z] = onWall(DOOR.angle, 0, CHAMBER.radius);
  const away = frames.filter(({ t, points: p }) => {
    const seen = t >= from && t <= to ? [5, 6, 11, 12].filter((i) => p?.[i]?.[3] >= SEEN) : [];
    return seen.length > 1 && Math.hypot(...[[0, x], [2, z]].map(([k, door]) => seen.reduce((sum, i) => sum + p[i][k], 0) / seen.length - door)) > LEFT;
  });
  const runs = [];
  for (const { t } of away) {
    if (runs.length && t - runs.at(-1)[1] <= HOLE) runs.at(-1)[1] = t; else runs.push([t, t]);
  }
  if (!runs.length) return { from, to };
  const [first, last] = runs.reduce((a, b) => (b[1] - b[0] > a[1] - a[0] ? b : a));
  return { from: Math.max(from, first - LEAVES), to: Math.min(to, last + LEAVES) };
}

/** Points that cannot be: a limb far too long or short, or one that jumps out for a frame, lose most of their say. */
function clean(frames, size) {
  if (size) {
    for (const { points } of frames) for (const [[a, b], length] of BONES) {
      if (!points[a] || !points[b]) continue;
      const k = between(points[a], points[b]) / (length * size);
      if (k < 0.6 || k > 1.45) points[b][3] *= 0.3;
    }
  }
  for (let i = 0; i < POINTS; i++) for (let k = 1; k < frames.length - 1; k++) {
    const [a, p, b] = [frames[k - 1].points[i], frames[k].points[i], frames[k + 1].points[i]];
    if (!a || !p || !b || frames[k + 1].t - frames[k - 1].t > APART) continue;
    const there = [0, 1, 2].map((j) => (a[j] + b[j]) / 2);
    if (between(p, there) > 0.12 + 0.75 * between(a, b)) p[3] *= 0.3;
  }
}

/** The whole job on files read by detect.py: the main film's keypoints file with the joined body in it. */
export function joinKeypoints(files, cameras) {
  const films = files.map((file, k) => ({ view: viewOf(cameraFor(cameras[k], file)), frames: file.frames }));
  const [main, ...others] = films;
  for (const film of others) film.sync = syncOf(main, film);
  const { frames, stature } = joinFilms(films);
  const by = new Map(frames.map((f) => [f.i, f]));
  const { frames: own, ...rest } = files[0];
  return {
    ...rest,
    stature: stature && Number(stature.toFixed(3)),
    sync: others.map(({ sync }, k) => ({ video: files[k + 1].video, camera: cameras[k + 1].id, at: Number(sync.at.toFixed(4)), rate: Number(sync.rate.toFixed(6)), off: Number(sync.off.toFixed(3)) })),
    frames: own.map((f) => {
      const joined = by.get(f.i);
      const points = joined?.points.map((p) => p && [...p.slice(0, 3).map((v) => Number(v.toFixed(3))), Number(p[3].toFixed(2))]);
      if (!points?.some(Boolean)) return f;
      return { ...f, score: Number((LIMBS.reduce((sum, i) => sum + (points[i]?.[3] ?? 0), 0) / LIMBS.length).toFixed(3)), films: joined.films, points };
    }),
  };
}

function main() {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { cameras: { type: 'string' }, out: { type: 'string' } } });
  const names = values.cameras?.split(',') ?? [];
  if (positionals.length < 2 || positionals.length !== names.length || !values.out) {
    throw new Error('Podaj co najmniej dwa pliki punktów i tyle samo kamer: node join.mjs a.keypoints.json b.keypoints.json --cameras <a>,<b> --out lot.keypoints.json');
  }
  const joined = joinKeypoints(positionals.map((file) => JSON.parse(readFileSync(file, 'utf8'))), names.map(loadCamera));
  writeFileSync(values.out, JSON.stringify(joined));
  for (const { video, at, rate, off } of joined.sync) console.log(`${video}: ta sama chwila po ${at.toFixed(3)} s, zegar ×${rate.toFixed(5)}, linie wzroku mijają się o ${(100 * off).toFixed(1)} cm`);
  const seen = joined.frames.filter((f) => f.points);
  console.log(`${values.out}: ciało w przestrzeni w ${seen.length} z ${joined.frames.length} klatek, wzrost ${joined.stature ? `${joined.stature.toFixed(2)} m` : 'nieznany'}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch (err) {
    console.error(err.message);
    process.exitCode = 1;
  }
}
