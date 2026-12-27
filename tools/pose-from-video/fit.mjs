/**
 * Fit the rig to 2D keypoints of one video frame, or of a run of frames (`fitSequence`).
 *
 * Input: a catalog pose (the label picked by the owner) and Halpe26 keypoints from RTMPose
 * (pixels + confidence). Output: a `tune` fragment the app already understands (`applyOverrides`),
 * holding the joint angles that lay the projected rig on the detected points, plus the weak
 * perspective camera that did it. No 3D human model: the rig from `src/scene/rig.js` IS the model,
 * the catalog pose is the prior, the ranges from `tunable.js` are the hard limits.
 *
 * Camera (D6): rotation (Euler XYZ, radians) + scale (px/m) + offset (px); `body.*` of the base
 * pose is not searched. Image y grows downwards, so `v = ty - s * y'`. A run of frames fitted with a camera
 * distance (`fitSequence`) also draws what is nearer bigger; the scale is then the one at the hips.
 */
import * as THREE from 'three';
import { poseRig, makeRigBuffer } from '../../src/scene/rig.js';
import { JOINTS, JOINT_TIPS } from '../../src/poses/joints.js';
import { SEG } from '../../src/scene/segments.js';
import { TUNABLE, applyOverrides, readAngle, setAngle } from '../../src/poses/tunable.js';
import { resolvePose } from '../../src/poses/schema.js';
import { confidenceKey } from '../../src/poses/diff.js';

/**
 * Halpe26 index -> rig point; the first 17 are COCO, so COCO-17 input works too. Eyes (1, 2) have no
 * counterpart, mid-hip (19) is the rig's pelvis, which the two hips already pin. Nose, ears, toes and
 * heels are virtual points in the frame of the head / ankle joint (see VIRTUAL).
 */
export const KEYPOINT_JOINTS = {
  0: 'nose',
  3: 'ear_left',
  4: 'ear_right',
  5: 'shoulder_left',
  6: 'shoulder_right',
  7: 'elbow_left',
  8: 'elbow_right',
  9: 'wrist_left',
  10: 'wrist_right',
  11: 'hip_left',
  12: 'hip_right',
  13: 'knee_left',
  14: 'knee_right',
  15: 'ankle_left',
  16: 'ankle_right',
  17: 'headtop',
  18: 'neckbase',
  20: 'bigtoe_left',
  21: 'bigtoe_right',
  22: 'smalltoe_left',
  23: 'smalltoe_right',
  24: 'heel_left',
  25: 'heel_right',
};

/**
 * name -> [joint, offset in metres in that joint's frame]: where the detector puts its points on a flyer in
 * a helmet, measured on player renders with the pose known (research 3.8). The `head` joint is the base of
 * the skull; the detector's "head top" sits on the front of the helmet's crown and its "neck" a little
 * above the rig's neck joint. The foot hangs on the ankle: the sole is `ankleDrop` below it, the heel under
 * it, the toes a foot's length ahead (toe points scatter by 10 cm, so no finer than that).
 */
const VIRTUAL = {
  nose: ['head', [0, 0.02, 0.105]],
  ear_left: ['head', [0.08, 0.065, 0.03]],
  ear_right: ['head', [-0.08, 0.065, 0.03]],
  headtop: ['head', [0, 0.19, 0.08]],
  neckbase: ['neck', [0, 0.045, 0]],
};
for (const [side, sign] of [['left', 1], ['right', -1]]) {
  for (const [name, x, z] of [['bigtoe', -0.03, 0.2], ['smalltoe', 0.04, 0.17], ['heel', 0, -0.01]]) {
    VIRTUAL[`${name}_${side}`] = [`ankle_${side}`, [sign * x, -SEG.ankleDrop, z]];
  }
}

/**
 * Angles searched by default. 23 points give 46 numbers, so the search space has to stay below
 * that: pelvis-local angles duplicate what both hips do, the clavicle duplicates what the spine does
 * to the shoulder points, and wrists have no observed point downstream (dropped automatically, like the
 * ankles on COCO-17 input). The three vertebrae are searched as ONE bend/twist/side-bend
 * (`confidenceKey`): there are no spine points.
 */
export const DEFAULT_CONTROLS = TUNABLE.filter((c) => c.group && !['pelvis', 'clavicle'].includes(c.group));

const swapSide = (name) =>
  name.endsWith('_left') ? name.replace(/_left$/, '_right') : name.replace(/_right$/, '_left');
export const MIRRORED_JOINTS = Object.fromEntries(Object.entries(KEYPOINT_JOINTS).map(([i, n]) => [i, swapSide(n)]));

const scratch = { v: new THREE.Vector3(), q: new THREE.Quaternion(), e: new THREE.Euler() };
const HALF_TURN = new THREE.Quaternion(0, 0, 1, 0); // about the viewing axis

/** Position of one rig point (joint, tip or virtual point) into `out`. */
function pointOf(buf, name, out) {
  const virtual = VIRTUAL[name];
  if (!virtual) return out.copy(buf.position[name]);
  const [joint, offset] = virtual;
  return out.fromArray(offset).applyQuaternion(buf.quaternion[joint]).add(buf.position[joint]);
}

/**
 * How the back bends: the signed angle (radians) between the lower and the upper third of a chain of points from
 * the pelvis to the neck, thirds taken along the chain, about `side` (from the left hip to the right). Any skeleton
 * gives it alike whatever its vertebrae: ours four points, SAM's MHR six.
 */
export function spineBend(chain, side) {
  const lengths = chain.slice(1).map((p, k) => p.distanceTo(chain[k]));
  const total = lengths.reduce((a, b) => a + b, 0);
  const at = (fraction) => {
    let left = fraction * total;
    let k = 0;
    while (k < lengths.length - 1 && left > lengths[k]) left -= lengths[k++];
    return chain[k].clone().lerp(chain[k + 1], Math.min(1, left / lengths[k]));
  };
  const lower = at(1 / 3).sub(chain[0]);
  const upper = chain.at(-1).clone().sub(at(2 / 3));
  return Math.atan2(scratch.v.crossVectors(lower, upper).dot(side.clone().normalize()), lower.dot(upper));
}

/** Joint positions in metres, tunnel frame (`body` applied), plus the virtual points. */
export function rigPoints(pose) {
  const buf = poseRig(pose, makeRigBuffer(), { applyBodyOrientation: true });
  const names = [...Object.keys(buf.position), ...Object.keys(VIRTUAL)];
  return Object.fromEntries(names.map((n) => [n, pointOf(buf, n, scratch.v).toArray()]));
}

/**
 * Weak perspective: rotate, drop z, scale, shift. `points3` = [[x,y,z], ...]. With a focal length (px) the
 * camera stands `focal / s` metres from the origin and what is nearer is drawn bigger.
 */
export function project(points3, camera, focal = Infinity) {
  const q = cameraQuaternion(camera, scratch.q);
  const nearness = camera.s / focal;
  return points3.map((p) => {
    scratch.v.set(p[0], p[1], p[2]).applyQuaternion(q);
    const s = camera.s / (1 - nearness * scratch.v.z);
    return [s * scratch.v.x + camera.tx, camera.ty - s * scratch.v.y];
  });
}

function cameraQuaternion({ rx, ry, rz }, out) {
  return out.setFromEuler(scratch.e.set(rx, ry, rz, 'XYZ'));
}

/**
 * Nelder–Mead downhill simplex. `step` is the initial simplex size, one number or one per
 * coordinate (camera angles and pixels live on different scales).
 */
export function nelderMead(f, x0, { iterations = 400, step = 0.1, tol = 1e-12 } = {}) {
  const n = x0.length;
  const steps = Array.isArray(step) ? step : x0.map(() => step);
  let pts = [x0.slice()];
  for (let i = 0; i < n; i++) {
    const p = x0.slice();
    p[i] += steps[i];
    pts.push(p);
  }
  let vals = pts.map(f);
  const towards = (centre, t) => centre.map((c, j) => c + t * (pts[n][j] - c));

  for (let it = 0; it < iterations; it++) {
    const idx = vals.map((_, i) => i).sort((a, b) => vals[a] - vals[b]);
    pts = idx.map((i) => pts[i]);
    vals = idx.map((i) => vals[i]);
    if (vals[n] - vals[0] <= tol) break;

    const centre = new Array(n).fill(0);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) centre[j] += pts[i][j] / n;

    const xr = towards(centre, -1);
    const fr = f(xr);
    if (fr < vals[0]) {
      const xe = towards(centre, -2);
      const fe = f(xe);
      [pts[n], vals[n]] = fe < fr ? [xe, fe] : [xr, fr];
    } else if (fr < vals[n - 1]) {
      [pts[n], vals[n]] = [xr, fr];
    } else {
      const xc = towards(centre, fr < vals[n] ? -0.5 : 0.5);
      const fc = f(xc);
      if (fc < Math.min(fr, vals[n])) {
        [pts[n], vals[n]] = [xc, fc];
      } else {
        for (let i = 1; i <= n; i++) {
          pts[i] = pts[i].map((v, j) => pts[0][j] + 0.5 * (v - pts[0][j]));
          vals[i] = f(pts[i]);
        }
      }
    }
  }
  const best = vals.indexOf(Math.min(...vals));
  return { x: pts[best], fx: vals[best] };
}

/**
 * Levenberg–Marquardt on a residual vector with a forward-difference Jacobian. `h` = step per
 * coordinate. The multi-start camera search needs Nelder–Mead; the final fit is a smooth least
 * squares problem in ~30 unknowns, where a simplex crawls and this converges in a dozen steps.
 */
export function levenbergMarquardt(residuals, x0, { iterations = 40, h = 1e-4, tol = 1e-9 } = {}) {
  const n = x0.length;
  const steps = Array.isArray(h) ? h : x0.map(() => h);
  let x = x0.slice();
  let r = residuals(x);
  let cost = dot(r, r);
  let mu = 1e-3;

  for (let it = 0; it < iterations; it++) {
    const m = r.length;
    const J = Array.from({ length: n }, () => new Float64Array(m));
    for (let j = 0; j < n; j++) {
      const xj = x.slice();
      xj[j] += steps[j];
      const rj = residuals(xj);
      for (let i = 0; i < m; i++) J[j][i] = (rj[i] - r[i]) / steps[j];
    }
    const A = J.map((a) => J.map((b) => dot(a, b)));
    const g = J.map((a) => -dot(a, r));

    let improved = false;
    for (let attempt = 0; attempt < 8 && !improved; attempt++) {
      const D = A.map((row, i) => row.map((v, j) => (i === j ? v * (1 + mu) + 1e-12 : v)));
      const d = solve(D, g);
      const xn = x.map((v, i) => v + d[i]);
      const rn = residuals(xn);
      const cn = dot(rn, rn);
      if (cn < cost) {
        improved = cost - cn > tol * cost;
        [x, r, cost] = [xn, rn, cn];
        mu = Math.max(mu / 3, 1e-9);
        if (!improved) return { x, fx: cost };
      } else {
        mu *= 4;
      }
    }
    if (!improved) break;
  }
  return { x, fx: cost };
}

function dot(a, b) {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
}

/** Gaussian elimination with partial pivoting; `A` is n×n (rows), `b` length n. */
export function solve(A, b) {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    const pivot = M[c][c] || 1e-300;
    for (let r = c + 1; r < n; r++) {
      const f = M[r][c] / pivot;
      if (f === 0) continue;
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  const x = new Array(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let s = M[r][n];
    for (let k = r + 1; k < n; k++) s -= M[r][k] * x[k];
    x[r] = s / (M[r][r] || 1e-300);
  }
  return x;
}

/* --- search space --- */

const TREE = [...JOINTS, ...JOINT_TIPS];
const parentOf = Object.fromEntries(TREE.map((j) => [j.name, j.parent]));
for (const [name, [joint]] of Object.entries(VIRTUAL)) parentOf[name] = joint;

// Proper descendant: a joint's own position does not move with its own angles.
const isUnder = (name, ancestor) => {
  for (let n = parentOf[name]; n; n = parentOf[n]) if (n === ancestor) return true;
  return false;
};

/** Rig points (among `names`) moved by the control's joint(s) — the subtree of every joint in that group and side. */
function movedBy(control, side, names) {
  const roots = JOINTS.filter((j) => j.group === control.group && (j.side ?? null) === side).map((j) => j.name);
  return names.filter((n) => roots.some((r) => isUnder(n, r)));
}

// Controls sharing a key move together as one parameter (the three vertebrae): `confidenceKey`.
export { confidenceKey };

/**
 * One parameter per (tied group, side, angle) that moves at least one observed point. A parameter
 * is a delta in degrees applied to every target control on top of its base value.
 */
function searchParams(controls, base, observed) {
  const params = new Map();
  for (const control of controls) {
    if (!control.group) continue; // body orientation: given by the label (D6)
    for (const side of control.sided ? ['left', 'right'] : [null]) {
      const moves = movedBy(control, side, observed);
      if (moves.length === 0) continue;
      const key = confidenceKey(control.group, side);
      const id = `${key}.${control.angle}`;
      const param = params.get(id) ?? { id, key, range: control.max - control.min, targets: [], moves: new Set() };
      param.targets.push({ control, side, base: readAngle(base, control, side ?? 'left') });
      moves.forEach((m) => param.moves.add(m));
      params.set(id, param);
    }
  }
  return [...params.values()];
}

// Below this confidence the detector is guessing a hidden point (feet behind the body land 0.3-1.2 m off).
const SEEN = 0.3;

// Reweighting floor, as a fraction of an angle's range (0.005 of 180° ≈ 1°): below it an angle counts as untouched.
const SPARSITY = 0.005;

/** Camera starts: 8 azimuths around the tunnel axis, plus from above and from below. */
const CAMERA_STARTS = [
  ...Array.from({ length: 8 }, (_, k) => [0, (k * Math.PI) / 4, 0]),
  [Math.PI / 2, 0, 0],
  [-Math.PI / 2, 0, 0],
];

/**
 * Which end of the body is nearer. One camera draws the same picture of a flyer whose head points at it and of one
 * whose head points away (seen from above and from below), and the 2D fit picked between them by noise: half a
 * turn wrong for a second at a time (research 3.9). The 3D detector (`z` of detect.py) is no good limb by limb,
 * but it does see where the head is: nearer than the hips or farther (research 3.11).
 */
const HEAD = [0, 1, 2, 3, 4]; // COCO: nose, eyes, ears
const HEAD_POINTS = ['nose', 'ear_left', 'ear_right'];
// The detector is believed only when it puts the head this far (metres) before or behind the hips: a body leaning
// well out of the picture's plane. Such readings were right every time, 10 of 10 on renders with the pose known
// and 41 of 41 on the close-up reel; at 0.3 m six of ten on the render of a moving flyer are already wrong.
const HEAD_TOLD = 0.35;
// A fit with its head this far (metres) on the detector's side of the hips lies the right way round.
const HEAD_CLEAR = 0.2;
// What lying the wrong way round costs, in the units of the data term (m²): well over the 0.007 by which the
// wrong way was the cheaper one on the close-up reel and over the price of a sudden turn (TURNED), under a fit
// that misses the picture (20 cm off costs 0.06). It is a ceiling: the term chooses between solutions that draw
// the picture alike, it never bends one.
const WRONG_WAY = 0.05;
// How long one frame's reading is compared with its neighbours' (seconds each way): the 3D model misreads single frames.
const HEAD_HOLD = 0.15;
// Weight of the depth a body model (SAM 3D Body, `depth` of a frame) gives each point, against the picture's m².
// On the truth renders 0.1 to 3 all brought the depth error to 7–13 cm. On the whole-chamber reel 0.3 still let
// the fit turn the body round against SAM for a frame or two (3 times), 1 did not (research 3.16).
const DEPTH = 1;
// The back: our chain for `spineBend`. SAM's MHR spine has its own natural curves and bends its own way: on the
// truth renders its bend was SAM_BEND.at + SAM_BEND.per × ours (radians), the straight line through 79 frames,
// 7° off it on average and up to 10° for a whole pose (sitting). Hence a light weight (per radian², against the
// picture's m²): it left the back's bend 6.6° off against 8.6° without it; 0.01 gave 6.7° (research 3.15, 3.16).
const SPINE_CHAIN = ['spineA', 'spineB', 'spineC', 'neck'];
const SAM_BEND = { at: THREE.MathUtils.degToRad(-26.7), per: 1.12 };
const BEND = 0.003;

/** The bend (`spineBend`, radians) our skeleton takes to look as SAM's MHR spine does: body3d.py's `spine` and `side`. */
export const samBend = (chain, side) => (spineBend(chain.map((p) => new THREE.Vector3(...p)), new THREE.Vector3(...side)) - SAM_BEND.at) / SAM_BEND.per;

/** How far the head lies towards the camera, in metres from the hips, out of detect.py's `z`; undefined when unseen. */
export function headDepth(z) {
  const seen = HEAD.map((i) => z?.[i]).filter((v) => typeof v === 'number');
  return seen.length ? seen.reduce((a, b) => a + b, 0) / seen.length : undefined;
}

/** `headDepth` of every frame as the median of the frames within HEAD_HOLD of it. */
function steadyHeads(frames) {
  const own = frames.map((f) => headDepth(f.z));
  return frames.map((f, i) => {
    if (own[i] === undefined) return undefined;
    return median(own.filter((head, k) => head !== undefined && Math.abs(frames[k].t - f.t) <= HEAD_HOLD + 1e-9));
  });
}

/**
 * Fit one frame. `keypoints` = 26 (or 17) × [x, y, c].
 *
 * Cost = Σ c‖proj − kp‖² / (Σc · s0²) + λ Σ w_j (δ_j / range_j)²: the data term is in metres²
 * (s0 = initial scale, fixed), so λ does not depend on the resolution. The prior is reweighted
 * between passes, w_j = ε / (|δ_j|/range_j + ε): a quadratic prior spreads one 20° change over every
 * angle that can mimic it a little, the reweighted one (L1-like) keeps untouched angles at zero and
 * lets the few that explain the picture move all the way.
 *
 * `mirror`: also try the left/right-swapped assignment and keep the cheaper one. Under weak
 * perspective a flyer seen from the left with swapped labels looks exactly like one seen from the
 * right, so for a symmetric base pose this is a tie and the detector's labels win; an asymmetric
 * base pose (prior) breaks the tie.
 *
 * `near` = { deltas, camera, mu }: the neighbouring frame's result (`fitSequence`). The search starts
 * from its angles and that camera instead of the multi-start, and pays `mu` Σ ((δ_j − near δ_j) / range_j)²
 * for moving away from the angles.
 *
 * `head` = `headDepth(z)`: of two fits that draw the picture alike the one whose head lies on the detector's side
 * of the hips wins (`wrongWay` in the result: 0 = as the detector saw it, 1 = the other way round).
 *
 * `torso` = how the standing figure is turned in front of the camera (Quaternion), when several cameras have shown it
 * (`torsoTurn` of draft.mjs): a lone fit then starts from it and tries no other way round, and the back pays for all
 * of its bend.
 */
export function fitPose({ base, keypoints, controls = DEFAULT_CONTROLS, lambda = 0.02, mirror = true, passes = 4, near, focal, head, depth, bend, torso }) {
  const plain = fitOnce({ base, keypoints, controls, lambda, passes, near, focal, head, depth, bend, torso, mapping: KEYPOINT_JOINTS });
  if (!mirror) return { ...plain, mirrored: false };
  const swapped = fitOnce({ base, keypoints, controls, lambda, passes, near, focal, head, depth, bend, torso, mapping: MIRRORED_JOINTS });
  const both = [{ ...plain, mirrored: false }, { ...swapped, mirrored: true }];
  const [stay, turn] = near?.mirrored ? both.reverse() : both;
  // A symmetric base pose makes this an exact tie up to optimizer noise, hence the margin.
  return turn.cost < (near ? STAY : 0.98) * stay.cost ? turn : stay;
}

// Followed through a run of frames, a frame keeps the run's left/right assignment (`near.mirrored`) unless the
// other one is this much cheaper: the detector does swap its labels in single frames. Seen exactly from the
// side both assignments draw the same picture, and a switch there sent the body turning the other way from
// then on (path.mjs reads the heading from this camera).
const STAY = 0.8;

export const median = (values) => {
  const s = [...values].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

// Followed through a run, the body does not turn round between two frames: a camera more than `angle` away from
// the neighbour's (plus `spin` for every second between them; a flyer was seen turning 190° a second) pays
// `price`, in the units of the cost. Without it a frame whose look-alike was cheaper by a hair lay the other way
// round for a tenth of a second. A cut in the film still gets its new camera: the old one misses the picture by more.
const TURNED = { angle: Math.PI / 3, spin: (300 * Math.PI) / 180, price: 0.015 };
const turnOf = ({ rx, ry, rz }) => new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'XYZ'));

// Temporal prior of `fitSequence`: a joint may drift by about a twelfth of its range (15° of 180°) in 0.1 s
// for the price of one noisy point. Tuned on orbit renders with the pose known (research 3.8): stiffer keeps
// lowering the error of a steady pose, but a real flyer moves.
const DRIFT = 0.003;
// A limb the detector is sure of (`seen` 1) may part this many degrees from what its frame says alone before no
// confidence is left; a blurred one proportionally less. The detector's score is no ceiling: tuned on renders with
// the pose known, where joints it saw at 0.4–0.6 were right whenever the two fits agreed (README).
const DISAGREE = 70;
// The points each joint swings: two sets of angles that send them the same way are the same limb.
const SWINGS = { shoulder: ['elbow', 'wrist'], elbow: ['wrist'], hip: ['knee', 'ankle'], knee: ['ankle'] };

/** Degrees by which joint `key` of the fit `a` parts from the fit `b`: of the limb it swings, else of its angles. */
function partsBy(key, base, a, b) {
  const [group, side] = key.split('_');
  if (!SWINGS[group]) return Math.max(...Object.keys(a.deltas).filter((id) => id.startsWith(`${key}.`)).map((id) => Math.abs(a.deltas[id] - (b.deltas[id] ?? 0))));
  const [mine, other] = [a, b].map(({ tune }) => applyOverrides(base, tune));
  const joints = { left: resolvePose(mine, 'left'), right: resolvePose(mine, 'right') };
  const swapped = { ...joints, [side]: { ...joints[side], [group]: resolvePose(other, side)[group] } };
  const [p, q] = [joints, swapped].map((j) => rigPoints({ ...mine, joints: j }));
  const way = (points, name) => new THREE.Vector3(...points[`${name}_${side}`]).sub(scratch.v.fromArray(points[key]));
  return Math.max(...SWINGS[group].map((name) => THREE.MathUtils.radToDeg(way(p, name).angleTo(way(q, name)))));
}

/**
 * Fit a run of frames of one labelled segment, in time order: `frames` = [{ t, kps }, ...].
 *
 * A single frame leaves every limb two depths that project alike, and noise picks between them anew
 * in each frame: the same steady pose comes out 40° apart in neighbouring frames. So each frame is first
 * fitted alone, the median of those fits is taken as the segment's consensus, the frame nearest to it is
 * refitted from the consensus, and from there the fit walks outwards both ways: every frame starts from
 * its neighbour's result and pays for moving away from it (DRIFT over the time between them). The camera
 * starts from the neighbour's and from the frame's own lone fit (a cut in the film), the cheaper one stays;
 * one that has the body turned round since the neighbouring frame pays for it (TURNED).
 *
 * `distance` (metres from the camera to the flyer, an assumption) gives the walk a focal length, `distance` ×
 * the median scale of the lone fits: without it a flyer pointing at the camera comes out nearer than it is
 * (research 3.9). A lens measured on the film (`focal`, pixels) goes before that assumption. The left/right assignment is one for the run, the one most lone fits chose; a frame leaves
 * it only when the other one is clearly cheaper (STAY). Frames with `z` (detect.py) are also held to the side of
 * the hips the 3D detector saw the head on (`headDepth`), steadied over the neighbouring frames.
 *
 * Confidence of a joint = how well its tracked limb agrees with the lone fit of the same frame (`partsBy`); how
 * surely the detector saw its points (`seen`) sets how much they may differ. The lone fit's own measure (how close the rig lies to
 * the points) would punish tracking for not chasing the noise.
 */
export function fitSequence({ base, frames, drift = DRIFT, distance = Infinity, focal: lens, ...options }) {
  const heads = steadyHeads(frames);
  const alone = frames.map(({ kps, depth, bend, torso }, i) => fitPose({ base, keypoints: kps, ...options, head: heads[i], depth, bend, torso }));
  if (frames.length < 2 || !(drift > 0)) return alone;
  const focal = lens ?? distance * median(alone.map((fit) => fit.camera.s));

  const ids = [...new Set(alone.flatMap((fit) => Object.keys(fit.deltas)))];
  const consensus = Object.fromEntries(ids.map((id) => [id, median(alone.map((fit) => fit.deltas[id] ?? 0))]));
  // One left/right assignment for the run, the one most lone frames chose; the anchor is one of those frames,
  // and not one lying the wrong way round while any other is left.
  const mirrored = alone.filter((fit) => fit.mirrored).length * 2 > alone.length;
  const apart = (fit) =>
    fit.mirrored === mirrored
      ? ids.reduce((sum, id) => sum + Math.abs((fit.deltas[id] ?? 0) - consensus[id]), 0) + (fit.wrongWay > 0.5 ? 1e9 : 0)
      : Infinity;
  const anchor = alone.reduce((best, fit, i) => (apart(fit) < apart(alone[best]) ? i : best), 0);

  const out = new Array(frames.length);
  const follow = (i, near, dt) => {
    const mu = drift / Math.max(dt, 0.04);
    const from = turnOf(near.camera);
    const limit = TURNED.angle + TURNED.spin * Math.max(0, dt - 0.1);
    const price = (fit) =>
      fit.cost * (fit.mirrored === mirrored ? STAY : 1) + (turnOf(fit.camera).angleTo(from) > limit ? TURNED.price : 0);
    const fit = [near.camera, alone[i].camera]
      .map((camera) => fitPose({ base, keypoints: frames[i].kps, ...options, focal, head: heads[i], depth: frames[i].depth, bend: frames[i].bend, torso: frames[i].torso, near: { deltas: near.deltas, camera, mu, mirrored } }))
      .reduce((a, b) => (price(b) < price(a) ? b : a));
    const confidence = {};
    for (const [key, seen] of Object.entries(fit.seen)) {
      confidence[key] = seen && Math.round(Math.max(0, 1 - partsBy(key, base, fit, alone[i]) / (DISAGREE * seen)) * 100) / 100;
    }
    return { ...fit, confidence };
  };
  out[anchor] = follow(anchor, { deltas: consensus, camera: alone[anchor].camera }, 0.1);
  for (let i = anchor + 1; i < frames.length; i++) out[i] = follow(i, out[i - 1], frames[i].t - frames[i - 1].t);
  for (let i = anchor - 1; i >= 0; i--) out[i] = follow(i, out[i + 1], frames[i + 1].t - frames[i].t);
  return out;
}

function fitOnce({ base, keypoints, controls, lambda, passes, mapping, near, focal = Infinity, head, depth, bend: bendGoal, torso }) {
  const indices = Object.keys(mapping).map(Number).filter((i) => keypoints[i]?.[2] >= SEEN);
  const names = indices.map((i) => mapping[i]);
  const kp = indices.map((i) => keypoints[i]);
  // [point, metres towards the camera from the middle of the hips] for every seen point the body model measured.
  const deep = depth ? indices.map((i, k) => [k, depth[i]]).filter(([, d]) => typeof d === 'number') : [];
  const weightSum = kp.reduce((sum, p) => sum + p[2], 0);
  if (weightSum === 0) throw new Error(`fitPose: no keypoints with confidence >= ${SEEN}`);

  const params = searchParams(controls, base, names);
  const CAM = 6;
  const x = new Array(CAM + params.length).fill(0);

  // Working pose: both sides resolved once, angles written in place inside the loop.
  const work = { ...base, joints: { left: resolvePose(base, 'left'), right: resolvePose(base, 'right') } };
  const buf = makeRigBuffer();
  const p3 = names.map(() => new THREE.Vector3());
  const uv = new Float64Array(names.length * 2);

  /** Writes base + delta (clamped to the range) into `work`; returns the squared overshoot. */
  const writeAngles = (xs) => {
    let penalty = 0;
    params.forEach(({ targets, range }, i) => {
      for (const { control, side, base: b } of targets) {
        const raw = b + xs[CAM + i];
        const value = Math.min(control.max, Math.max(control.min, raw));
        penalty += ((raw - value) / range) ** 2;
        for (const s of side ? [side] : ['left', 'right']) work.joints[s][control.group][control.angle] = value;
      }
    });
    return penalty;
  };

  const rigPoints3 = (xs) => {
    const penalty = writeAngles(xs);
    poseRig(work, buf, { applyBodyOrientation: true });
    names.forEach((n, i) => pointOf(buf, n, p3[i]));
    return penalty;
  };

  const toward = new Float64Array(names.length); // metres towards the camera from the middle of the hips
  const projectInto = (xs) => {
    const q = cameraQuaternion({ rx: xs[0], ry: xs[1], rz: xs[2] }, scratch.q);
    const nearness = xs[3] / focal; // as in `project`, in place
    for (let i = 0; i < p3.length; i++) {
      scratch.v.copy(p3[i]).applyQuaternion(q);
      const s = xs[3] / (1 - nearness * scratch.v.z);
      uv[2 * i] = s * scratch.v.x + xs[4];
      uv[2 * i + 1] = xs[5] - s * scratch.v.y;
      toward[i] = scratch.v.z;
    }
    if (deep.length) {
      const hips = (pointOf(buf, 'hip_left', scratch.v).applyQuaternion(q).z + pointOf(buf, 'hip_right', scratch.v).applyQuaternion(q).z) / 2;
      for (let i = 0; i < toward.length; i++) toward[i] -= hips;
    }
  };

  // Mean squared miss (m²) between the rig's depth and the body model's, for the pose and camera last projected.
  const depthTerm = () => deep.reduce((sum, [k, d]) => sum + (toward[k] - d) ** 2, 0) / Math.max(1, deep.length);
  // How far (radians) the back of the pose last posed bends from the body model's; 0 without a model.
  const chain = SPINE_CHAIN.map(() => new THREE.Vector3());
  const [hipL, hipR] = [new THREE.Vector3(), new THREE.Vector3()];
  const bendMiss = () =>
    bendGoal === undefined
      ? 0
      : spineBend(SPINE_CHAIN.map((n, k) => pointOf(buf, n, chain[k])), pointOf(buf, 'hip_right', hipR).sub(pointOf(buf, 'hip_left', hipL))) - bendGoal;

  const dataTerm = () => {
    let sum = 0;
    for (let i = 0; i < kp.length; i++) {
      const dx = uv[2 * i] - kp[i][0];
      const dy = uv[2 * i + 1] - kp[i][1];
      sum += kp[i][2] * (dx * dx + dy * dy);
    }
    return sum / weightSum;
  };

  // 0 when the rig's head lies on the side of the hips where the detector saw it, 1 when clearly on the other;
  // for the pose last posed (`rigPoints3`) under the camera in `xs`.
  const asked = Math.abs(head ?? 0) >= HEAD_TOLD;
  const wrongWay = (xs) => {
    if (!asked) return 0;
    const q = cameraQuaternion({ rx: xs[0], ry: xs[1], rz: xs[2] }, scratch.q);
    const depth = (names) => names.reduce((sum, n) => sum + pointOf(buf, n, scratch.v).applyQuaternion(q).z, 0) / names.length;
    const ahead = (depth(HEAD_POINTS) - depth(['hip_left', 'hip_right'])) * Math.sign(head);
    return (1 - Math.min(1, Math.max(-1, ahead / HEAD_CLEAR))) / 2;
  };

  const target = params.map(({ id }) => near?.deltas[id]);
  target.forEach((v, i) => (x[CAM + i] = v ?? 0));
  const mu = near?.mu ?? 0;
  const drift = (xs) =>
    target.reduce((sum, v, i) => (v === undefined ? sum : sum + ((xs[CAM + i] - v) / params[i].range) ** 2), 0);

  // --- camera init on the starting pose: closed-form scale and offset per start, refine the best three ---
  rigPoints3(x);
  const closedFormCamera = (rot) => {
    const q = cameraQuaternion({ rx: rot[0], ry: rot[1], rz: rot[2] }, scratch.q);
    const Q = p3.map((p) => {
      scratch.v.copy(p).applyQuaternion(q);
      return [scratch.v.x, -scratch.v.y];
    });
    const mean = (pts, k) => pts.reduce((sum, p, i) => sum + kp[i][2] * p[k], 0) / weightSum;
    const [qx, qy, kx, ky] = [mean(Q, 0), mean(Q, 1), mean(kp, 0), mean(kp, 1)];
    let num = 0;
    let den = 0;
    Q.forEach(([px, py], i) => {
      num += kp[i][2] * ((px - qx) * (kp[i][0] - kx) + (py - qy) * (kp[i][1] - ky));
      den += kp[i][2] * ((px - qx) ** 2 + (py - qy) ** 2);
    });
    const s = Math.max(1, num / den);
    // Q holds -y', and v = ty - s*y' = ty + s*Q_y, so matching the means gives ty = ky - s*qy.
    return [rot[0], rot[1], rot[2], s, kx - s * qx, ky - s * qy];
  };
  // In pixels², the depth miss under this camera's scale.
  const camOnly = (xs) => {
    projectInto(xs);
    return dataTerm() + (deep.length ? DEPTH * depthTerm() * xs[3] ** 2 : 0);
  };
  let s0;
  if (near) {
    const { rx, ry, rz, s, tx, ty } = near.camera;
    [rx, ry, rz, s, tx, ty].forEach((v, i) => (x[i] = v));
    s0 = s;
  } else if (torso) {
    // The camera turns the base pose as it lies (`body`), `torso` the figure standing up.
    const { pitch, yaw, roll } = { pitch: 0, yaw: 0, roll: 0, ...base.body };
    const lying = new THREE.Quaternion().setFromEuler(new THREE.Euler(...[pitch, yaw, roll].map(THREE.MathUtils.degToRad), 'XYZ'));
    const { x: rx, y: ry, z: rz } = new THREE.Euler().setFromQuaternion(torso.clone().multiply(lying.invert()), 'XYZ');
    closedFormCamera([rx, ry, rz]).forEach((v, i) => (x[i] = v));
    s0 = x[3];
  } else {
    // In pixels² like `camOnly`; with no head to hold to this is `camOnly` itself.
    const camWays = (cam) => camOnly(cam) + WRONG_WAY * wrongWay(cam) * cam[3] ** 2;
    const starts = CAMERA_STARTS.map(closedFormCamera).sort((a, b) => camWays(a) - camWays(b));
    s0 = starts[0][3];
    const camStep = [0.15, 0.15, 0.15, 0.05 * s0, 0.03 * s0, 0.03 * s0];
    const best = starts
      .slice(0, 3)
      .map((cam) => nelderMead(camOnly, cam, { iterations: 300, step: camStep }).x)
      .reduce((a, b) => (camWays(b) < camWays(a) ? b : a));
    best.forEach((v, i) => (x[i] = v));
  }

  // --- joints and camera together: Levenberg–Marquardt, prior reweighted between passes ---
  const reweight = () =>
    params.forEach(({ range }, i) => (weights[i] = SPARSITY / (Math.abs(x[CAM + i]) / range + SPARSITY)));
  const weights = params.map(() => 1);
  if (near) reweight(); // the start already holds a fit: its moved angles are not pulled back quadratically
  // The three vertebrae turn as one angle, so 20° of it turn the chest 60° against the hips and used to cost as little as
  // 20° of a knee. One camera needs that slack; where several measured the hips and the shoulders it only let the
  // hips stay 50-90° behind the chest for seconds.
  const joints = params.map(({ targets }) => (torso ? targets.length : 1));
  const residuals = (xs) => {
    const penalty = rigPoints3(xs);
    projectInto(xs);
    const out = new Float64Array(2 * kp.length + 2 * params.length + 1 + deep.length + 1);
    out[out.length - 1] = Math.sqrt(BEND) * bendMiss();
    for (let i = 0; i < kp.length; i++) {
      const w = Math.sqrt(kp[i][2] / weightSum) / s0;
      out[2 * i] = w * (uv[2 * i] - kp[i][0]);
      out[2 * i + 1] = w * (uv[2 * i + 1] - kp[i][1]);
    }
    const wz = Math.sqrt(DEPTH / Math.max(1, deep.length));
    deep.forEach(([k, d], j) => (out[2 * kp.length + 2 * params.length + 1 + j] = wz * (toward[k] - d)));
    params.forEach(({ range }, i) => {
      out[2 * kp.length + i] = Math.sqrt(lambda * weights[i]) * joints[i] * (xs[CAM + i] / range);
      if (target[i] !== undefined) out[2 * kp.length + params.length + i] = Math.sqrt(mu) * ((xs[CAM + i] - target[i]) / range);
    });
    out[2 * kp.length + 2 * params.length] = Math.sqrt(penalty);
    return out;
  };
  const h = [1e-4, 1e-4, 1e-4, 1e-3 * s0, 1e-2, 1e-2, ...params.map(() => 0.05)];
  for (let pass = 0; pass < passes; pass++) {
    const lm = levenbergMarquardt(residuals, x, { iterations: 40, h });
    lm.x.forEach((v, i) => (x[i] = v));
    reweight();
  }

  // A negative scale draws the same picture as a half-turn about the viewing axis: keep the scale positive,
  // the next frame starts from this camera and the confidence divides by it. With a focal length the turned
  // camera draws a slightly different picture; the cost below is the turned camera's, so such a fit loses.
  if (x[3] < 0) {
    const q = cameraQuaternion({ rx: x[0], ry: x[1], rz: x[2] }, scratch.q).premultiply(HALF_TURN);
    scratch.e.setFromQuaternion(q, 'XYZ');
    [x[0], x[1], x[2], x[3]] = [scratch.e.x, scratch.e.y, scratch.e.z, -x[3]];
  }

  // Unweighted cost, comparable between the plain and the mirrored run.
  const penalty = rigPoints3(x);
  projectInto(x);
  const prior = params.reduce((sum, { range }, i) => sum + ((joints[i] * x[CAM + i]) / range) ** 2, 0);
  const ways = wrongWay(x);
  const cost = dataTerm() / (s0 * s0) + lambda * prior + penalty + mu * drift(x) + WRONG_WAY * ways + DEPTH * depthTerm() + BEND * bendMiss() ** 2;

  // --- result ---
  const residual = kp.map((p, i) => Math.hypot(uv[2 * i] - p[0], uv[2 * i + 1] - p[1]));
  const residualPx = Math.sqrt(dataTerm());

  let tune = {};
  const deltas = {};
  const seen = {};
  const confidence = {};
  params.forEach(({ id, key, targets, moves }, i) => {
    deltas[id] = Math.round(x[CAM + i] * 10) / 10;
    // Below half a degree it is noise, not a correction: keep the draft readable.
    for (const { control, side, base: b } of targets) {
      const value = work.joints[side ?? 'left'][control.group][control.angle];
      if (Math.abs(value - b) >= 0.5) tune = setAngle(tune, control, side, Math.round(value * 10) / 10);
    }
    if (confidence[key] === undefined) {
      const ids = [...moves].map((n) => names.indexOf(n));
      // RTMPose scores run a little over 1.
      const c = (seen[key] = Math.min(1, ids.reduce((s, j) => s + kp[j][2], 0) / ids.length));
      const local = Math.sqrt(ids.reduce((s, j) => s + residual[j] ** 2, 0) / ids.length);
      // Local error in metres (over the fitted scale), so close-ups and wide shots are judged alike:
      // 10 cm off = no confidence left.
      confidence[key] = Math.round(c * Math.max(0, 1 - local / x[3] / 0.1) * 100) / 100;
    }
  });

  // Every mapped index gets a projection (also where the detector gave c = 0), so a report can draw the rig.
  const camera = { rx: x[0], ry: x[1], rz: x[2], s: x[3], tx: x[4], ty: x[5] };
  const projected = Array.from({ length: 26 }, () => null);
  for (const [index, name] of Object.entries(mapping)) {
    projected[index] = project([pointOf(buf, name, scratch.v).toArray()], camera, focal)[0];
  }

  return { tune, deltas, camera, residualPx, seen, confidence, cost, projected, ...(asked && { wrongWay: Math.round(ways * 100) / 100 }) };
}
