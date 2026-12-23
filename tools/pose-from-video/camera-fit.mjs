/**
 * The film's camera settled on the finished draft, so that the avatar lies on the flyer in the film's picture.
 *
 * `path.mjs` reads a camera from each frame; the Track then smooths the place and the turn, so the two part. Here the
 * camera is asked the other way round: given the Track as the player will fly it, where did it stand? A shot has ONE
 * place, ONE lens and ONE roll; a frame may only pan, tilt and zoom, steadied in time. That makes up for a flyer whose
 * place in the chamber is a little off (a phone did not really zoom), but cannot hide a wrong limb or a wrong turn.
 */
import * as THREE from 'three';
import { applyOverrides } from '../../src/poses/tunable.js';
import { sampleClip } from '../../src/anim/clip.js';
import { KEYPOINT_JOINTS, MIRRORED_JOINTS, levenbergMarquardt, median, rigPoints } from './fit.mjs';

const { degToRad: rad, radToDeg: deg } = THREE.MathUtils;

// Shoulders, elbows, wrists, hips, knees, ankles and the neck. Head and foot points are guesses about a helmet and a shoe.
const POINTS = [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 18];
const SEEN = 0.35; // a point the detector is less sure of says nothing here
const FEWEST = 4; // points in a frame that can hold a camera
// A miss this large (part of the picture's height) starts to lose its say: one wrong limb must not pull the camera.
const MISS = 0.03;
// How far the shot's camera may wander from the starting one before it has to pay: metres, part of the lens, roll.
const LOOSE = { at: 2, lens: 0.2, roll: rad(20) };
const HOLD = 0.02; // what wandering that far costs, as a miss in every point
const SMALL = 0.05; // a flyer drawn about this small (part of the picture's height) hardly says how near he is
const STEADY = 0.1; // pan, tilt and zoom listen to frames this close in time (the sigma of a bell, seconds)

/** The avatar's points in the chamber at the frame's instant, as the player draws them, each with the film's point. */
function pairsOf(frame, clip, poseOf, start, film) {
  const sample = sampleClip(clip, frame.t - start, null, { poseOf });
  const points = rigPoints({ ...sample.pose, body: { pitch: 0, yaw: 0, roll: 0 } });
  const names = frame.mirrored ? MIRRORED_JOINTS : KEYPOINT_JOINTS;
  return POINTS.filter((i) => frame.kps[i]?.[2] >= SEEN).map((i) => {
    const [x, y, sure] = frame.kps[i];
    return {
      p: new THREE.Vector3(...points[names[i]]).applyQuaternion(sample.orientation).add(sample.at),
      // From the middle of the picture, y up, in picture heights: the same for a phone's 4K and a reel.
      u: (x - film.width / 2) / film.height,
      v: (film.height / 2 - y) / film.height,
      sure: Math.min(1, sure),
    };
  });
}

const [_p, _q, _e] = [new THREE.Vector3(), new THREE.Quaternion(), new THREE.Euler()];
/** `turn` with the camera's own roll, then pan and tilt (radians) laid over it. */
const turned = (turn, pan, tilt, roll, out = new THREE.Quaternion()) => out.setFromEuler(_e.set(tilt, pan, roll, 'ZYX')).premultiply(turn);

/** Misses `[du, dv]` of a frame's points in picture heights; `lens` = focal length in picture heights. */
function misses(pairs, at, turn, lens) {
  const inverse = _q.copy(turn).invert();
  return pairs.map(({ p, u, v }) => {
    _p.copy(p).sub(at).applyQuaternion(inverse);
    const depth = Math.max(0.15, -_p.z);
    return [(lens * _p.x) / depth - u, (lens * _p.y) / depth - v];
  });
}
const say = ([du, dv]) => 1 / Math.sqrt(1 + (du * du + dv * dv) / MISS ** 2);

/** Pan, tilt and zoom (logarithm) that lay the avatar on this frame's flyer: least-squares shift and stretch, repeated. */
function aim(frame, at, lens, roll) {
  let [pan, tilt, zoom] = [0, 0, 0];
  const sure = frame.pairs.map((p) => p.sure);
  for (let step = 0; step < 8; step++) {
    const [now, long] = [Math.exp(zoom), lens * Math.exp(zoom)];
    const miss = misses(frame.pairs, at, turned(frame.turn, pan, tilt, roll), long);
    const w = miss.map((m, i) => say(m) * sure[i]);
    const sum = w.reduce((a, b) => a + b, 0);
    const mean = (pick) => miss.reduce((s, m, i) => s + w[i] * pick(m, frame.pairs[i]), 0) / sum;
    const drawn = [(m, p) => m[0] + p.u, (m, p) => m[1] + p.v]; // where the avatar's point is now
    const seen = [(_, p) => p.u, (_, p) => p.v];
    let [along, spread] = [SMALL ** 2 * now, (SMALL * now) ** 2];
    drawn.forEach((a, k) => {
      const [ma, mu] = [mean(a), mean(seen[k])];
      along += mean((m, p) => (a(m, p) - ma) * (seen[k](m, p) - mu));
      spread += mean((m, p) => (a(m, p) - ma) ** 2);
    });
    const stretch = Math.min(1.25, Math.max(0.8, along / spread));
    const [du, dv] = [0, 1].map((k) => stretch * mean(drawn[k]) - mean(seen[k]));
    pan -= Math.atan(du / long);
    tilt += Math.atan(dv / long);
    zoom += Math.log(stretch);
    if (Math.hypot(du, dv) + Math.abs(stretch - 1) < 1e-4) break;
  }
  return { pan, tilt, zoom };
}

function settleShot(frames, fixedLens) {
  const [from, long] = [frames[0].at, 0.5 / Math.tan(rad(frames[0].fov) / 2)];
  // Unknowns in units of LOOSE: the place, the roll, the lens (unless the film's own lens was measured).
  const place = (x) => new THREE.Vector3(x[0], x[1], x[2]).multiplyScalar(LOOSE.at).add(from);
  const read = (x) => ({ at: place(x), roll: x[3] * LOOSE.roll, lens: long * Math.exp((x[4] ?? 0) * LOOSE.lens) });
  const count = frames.reduce((sum, f) => sum + f.pairs.length, 0);
  const residuals = (x) => {
    const { at, roll, lens } = read(x);
    const out = x.map((v) => v * HOLD * Math.sqrt(count));
    for (const f of frames) {
      const { pan, tilt, zoom } = aim(f, at, lens, roll);
      misses(f.pairs, at, turned(f.turn, pan, tilt, roll), lens * Math.exp(zoom)).forEach((m, i) => {
        const w = Math.sqrt(say(m) * f.pairs[i].sure);
        out.push(w * m[0], w * m[1]);
      });
    }
    return out;
  };
  const { x } = levenbergMarquardt(residuals, new Array(fixedLens ? 4 : 5).fill(0), { iterations: 30, h: 1e-3, tol: 1e-5 });
  const { at, roll, lens } = read(x);
  const aims = frames.map((f) => {
    const own = aim(f, at, lens, roll);
    const off = median(misses(f.pairs, at, turned(f.turn, own.pan, own.tilt, roll), lens * Math.exp(own.zoom)).map((m) => Math.hypot(...m)));
    return { t: f.t, ...own, weight: f.pairs.reduce((sum, p) => sum + p.sure, 0) ** 2 / (1 + (off / MISS) ** 2) };
  });
  return frames.map((f) => {
    const bell = aims.map((a) => a.weight * Math.exp(-0.5 * ((a.t - f.t) / STEADY) ** 2));
    const sum = bell.reduce((a, b) => a + b, 0);
    const [pan, tilt, zoom] = ['pan', 'tilt', 'zoom'].map((k) => aims.reduce((s, a, i) => s + bell[i] * a[k], 0) / sum);
    return { t: f.t, shot: f.shot, eye: { at, turn: turned(f.turn, pan, tilt, roll), fov: deg(2 * Math.atan(0.5 / lens / Math.exp(zoom))) } };
  });
}

/**
 * `placed` = the frames of `flightPath` with `kps` and `eye` (the starting camera), `clip` = the Track drafted from
 * them, `start` the film second its clock starts at. Returns `[{ t, shot, eye: { at, turn, fov } }]` for `eyeTrack`.
 */
export function settleCamera(placed, { clip, poseOf, film, start }) {
  const tuned = clip.waypoints.map((w) => applyOverrides(poseOf(w.poseId), w.tune ?? {}));
  const last = clip.waypoints.at(-1).t;
  const shots = new Map();
  for (const f of placed) {
    if (!f.eye || f.t < start || f.t - start > last + 1e-6) continue;
    const pairs = pairsOf(f, clip, (_, i) => tuned[i], start, film);
    const shot = f.shot ?? 0;
    shots.set(shot, [...(shots.get(shot) ?? []), { t: f.t, shot, pairs, eye: f.eye, ...f.eye }]);
  }
  return [...shots.values()].flatMap((frames) => {
    const held = frames.filter((f) => f.pairs.length >= FEWEST);
    return held.length ? settleShot(held, Boolean(film.focal)) : frames; // nothing seen in the shot: its starting camera stays
  });
}
