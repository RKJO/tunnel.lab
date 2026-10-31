/**
 * Fit the rig to 2D keypoints of one video frame.
 *
 * Input: a catalog pose (the label picked by the owner) and COCO-17 keypoints from RTMPose
 * (pixels + confidence). Output: a `tune` fragment the app already understands (`applyOverrides`),
 * holding the joint angles that lay the projected rig on the detected points, plus the weak
 * perspective camera that did it. No 3D human model: the rig from `src/scene/rig.js` IS the model,
 * the catalog pose is the prior, the ranges from `tunable.js` are the hard limits.
 *
 * Camera (D6): rotation (Euler XYZ, radians) + scale (px/m) + offset (px); `body.*` of the base
 * pose is not searched. Image y grows downwards, so `v = ty - s * y'`.
 *
 *   node tools/pose-from-video/fit.mjs KEYPOINTS.json --pose BASE.json --frame N [--out result.json] [--no-mirror]
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { poseRig, makeRigBuffer } from '../../src/scene/rig.js';
import { JOINTS, JOINT_TIPS } from '../../src/poses/joints.js';
import { SEG } from '../../src/scene/segments.js';
import { TUNABLE, readAngle, setAngle } from '../../src/poses/tunable.js';
import { resolvePose } from '../../src/poses/schema.js';

/**
 * COCO index -> rig point. Eyes (1, 2) have no counterpart and are ignored. The rig's `head` joint
 * is the base of the skull, so nose and ears are virtual points on a sphere of `headRadius` around
 * the skull centre, in the head frame (see HEAD_POINTS).
 */
export const COCO_JOINTS = {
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
};

// Offsets from the `head` joint in head frame, in units of headRadius: up to the centre, then front / side.
const HEAD_POINTS = { nose: [0, 1, 1], ear_left: [1, 1, 0], ear_right: [-1, 1, 0] };

/**
 * Angles searched by default. 15 points give 30 numbers, so the search space has to stay below
 * that: pelvis-local angles duplicate what both hips do, the clavicle duplicates what the spine does
 * to the shoulder points, and wrists/ankles have no observed point downstream (dropped automatically).
 * The three vertebrae are searched as ONE bend/twist/side-bend (see `tie`): COCO has no spine points.
 */
export const DEFAULT_CONTROLS = TUNABLE.filter((c) => c.group && !['pelvis', 'clavicle'].includes(c.group));

const swapSide = (name) =>
  name.endsWith('_left') ? name.replace(/_left$/, '_right') : name.replace(/_right$/, '_left');
const MIRRORED_JOINTS = Object.fromEntries(Object.entries(COCO_JOINTS).map(([i, n]) => [i, swapSide(n)]));

const scratch = { v: new THREE.Vector3(), q: new THREE.Quaternion(), e: new THREE.Euler() };

/** Position of one rig point (joint, tip or virtual head point) into `out`. */
function pointOf(buf, name, out) {
  const head = HEAD_POINTS[name];
  if (!head) return out.copy(buf.position[name]);
  return out
    .set(head[0], head[1], head[2])
    .multiplyScalar(SEG.headRadius)
    .applyQuaternion(buf.quaternion.head)
    .add(buf.position.head);
}

/** Joint positions in metres, tunnel frame (`body` applied), plus the virtual head points. */
export function rigPoints(pose) {
  const buf = poseRig(pose, makeRigBuffer(), { applyBodyOrientation: true });
  const names = [...Object.keys(buf.position), ...Object.keys(HEAD_POINTS)];
  return Object.fromEntries(names.map((n) => [n, pointOf(buf, n, scratch.v).toArray()]));
}

/** Weak perspective: rotate, drop z, scale, shift. `points3` = [[x,y,z], ...]. */
export function project(points3, camera) {
  const q = cameraQuaternion(camera, scratch.q);
  return points3.map((p) => {
    scratch.v.set(p[0], p[1], p[2]).applyQuaternion(q);
    return [camera.s * scratch.v.x + camera.tx, camera.ty - camera.s * scratch.v.y];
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
function solve(A, b) {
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
for (const name of Object.keys(HEAD_POINTS)) parentOf[name] = 'head';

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

// Controls sharing a key move together as one parameter (the three vertebrae).
const tie = (group) => (group.startsWith('spine') ? 'spine' : group);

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
      const key = side ? `${tie(control.group)}_${side}` : tie(control.group);
      const id = `${key}.${control.angle}`;
      const param = params.get(id) ?? { id, key, range: control.max - control.min, targets: [], moves: new Set() };
      param.targets.push({ control, side, base: readAngle(base, control, side ?? 'left') });
      moves.forEach((m) => param.moves.add(m));
      params.set(id, param);
    }
  }
  return [...params.values()];
}

// Reweighting floor, as a fraction of an angle's range (0.005 of 180° ≈ 1°): below it an angle counts as untouched.
const SPARSITY = 0.005;

/** Camera starts: 8 azimuths around the tunnel axis, plus from above and from below. */
const CAMERA_STARTS = [
  ...Array.from({ length: 8 }, (_, k) => [0, (k * Math.PI) / 4, 0]),
  [Math.PI / 2, 0, 0],
  [-Math.PI / 2, 0, 0],
];

/**
 * Fit one frame. `keypoints` = 17 × [x, y, c].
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
 */
export function fitPose({ base, keypoints, controls = DEFAULT_CONTROLS, lambda = 0.02, mirror = true, passes = 4 }) {
  const plain = fitOnce({ base, keypoints, controls, lambda, passes, mapping: COCO_JOINTS });
  if (!mirror) return { ...plain, mirrored: false };
  const swapped = fitOnce({ base, keypoints, controls, lambda, passes, mapping: MIRRORED_JOINTS });
  // A symmetric base pose makes this an exact tie up to optimizer noise, hence the margin.
  return swapped.cost < 0.98 * plain.cost ? { ...swapped, mirrored: true } : { ...plain, mirrored: false };
}

function fitOnce({ base, keypoints, controls, lambda, passes, mapping }) {
  const indices = Object.keys(mapping).map(Number).filter((i) => keypoints[i]?.[2] > 0);
  const names = indices.map((i) => mapping[i]);
  const kp = indices.map((i) => keypoints[i]);
  const weightSum = kp.reduce((sum, p) => sum + p[2], 0);
  if (weightSum === 0) throw new Error('fitPose: no keypoints with confidence > 0');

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

  const projectInto = (xs) => {
    const q = cameraQuaternion({ rx: xs[0], ry: xs[1], rz: xs[2] }, scratch.q);
    for (let i = 0; i < p3.length; i++) {
      scratch.v.copy(p3[i]).applyQuaternion(q);
      uv[2 * i] = xs[3] * scratch.v.x + xs[4];
      uv[2 * i + 1] = xs[5] - xs[3] * scratch.v.y;
    }
  };

  const dataTerm = () => {
    let sum = 0;
    for (let i = 0; i < kp.length; i++) {
      const dx = uv[2 * i] - kp[i][0];
      const dy = uv[2 * i + 1] - kp[i][1];
      sum += kp[i][2] * (dx * dx + dy * dy);
    }
    return sum / weightSum;
  };

  // --- camera init on the base pose: closed-form scale and offset per start, refine the best three ---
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
    return [rot[0], rot[1], rot[2], s, kx - s * qx, ky + s * qy];
  };
  const camOnly = (xs) => {
    projectInto(xs);
    return dataTerm();
  };
  const starts = CAMERA_STARTS.map(closedFormCamera).sort((a, b) => camOnly(a) - camOnly(b));
  const s0 = starts[0][3];
  const camStep = [0.15, 0.15, 0.15, 0.05 * s0, 0.03 * s0, 0.03 * s0];
  const best = starts
    .slice(0, 3)
    .map((cam) => nelderMead(camOnly, cam, { iterations: 300, step: camStep }))
    .reduce((a, b) => (b.fx < a.fx ? b : a));
  best.x.forEach((v, i) => (x[i] = v));

  // --- joints and camera together: Levenberg–Marquardt, prior reweighted between passes ---
  const weights = params.map(() => 1);
  const residuals = (xs) => {
    const penalty = rigPoints3(xs);
    projectInto(xs);
    const out = new Float64Array(2 * kp.length + params.length + 1);
    for (let i = 0; i < kp.length; i++) {
      const w = Math.sqrt(kp[i][2] / weightSum) / s0;
      out[2 * i] = w * (uv[2 * i] - kp[i][0]);
      out[2 * i + 1] = w * (uv[2 * i + 1] - kp[i][1]);
    }
    params.forEach(({ range }, i) => {
      out[2 * kp.length + i] = Math.sqrt(lambda * weights[i]) * (xs[CAM + i] / range);
    });
    out[2 * kp.length + params.length] = Math.sqrt(penalty);
    return out;
  };
  const h = [1e-4, 1e-4, 1e-4, 1e-3 * s0, 1e-2, 1e-2, ...params.map(() => 0.05)];
  for (let pass = 0; pass < passes; pass++) {
    const lm = levenbergMarquardt(residuals, x, { iterations: 40, h });
    lm.x.forEach((v, i) => (x[i] = v));
    params.forEach(({ range }, i) => (weights[i] = SPARSITY / (Math.abs(x[CAM + i]) / range + SPARSITY)));
  }

  // Unweighted cost, comparable between the plain and the mirrored run.
  const penalty = rigPoints3(x);
  projectInto(x);
  const prior = params.reduce((sum, { range }, i) => sum + (x[CAM + i] / range) ** 2, 0);
  const cost = dataTerm() / (s0 * s0) + lambda * prior + penalty;

  // --- result ---
  const residual = kp.map((p, i) => Math.hypot(uv[2 * i] - p[0], uv[2 * i + 1] - p[1]));
  const residualPx = Math.sqrt(dataTerm());

  let tune = {};
  const deltas = {};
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
      const c = ids.reduce((s, j) => s + kp[j][2], 0) / ids.length;
      const local = Math.sqrt(ids.reduce((s, j) => s + residual[j] ** 2, 0) / ids.length);
      confidence[key] = Math.round(c * Math.max(0, 1 - local / 50) * 100) / 100;
    }
  });

  // Every mapped COCO index gets a projection (also where the detector gave c = 0), so a report can draw the rig.
  const camera = { rx: x[0], ry: x[1], rz: x[2], s: x[3], tx: x[4], ty: x[5] };
  const projected = Array.from({ length: 17 }, () => null);
  for (const [cocoIdx, name] of Object.entries(mapping)) {
    projected[cocoIdx] = project([pointOf(buf, name, scratch.v).toArray()], camera)[0];
  }

  return { tune, deltas, camera, residualPx, confidence, cost, projected };
}

/* --- CLI --- */

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const args = process.argv.slice(2);
  const opt = (name) => {
    const i = args.indexOf(name);
    return i >= 0 ? args[i + 1] : undefined;
  };
  const file = args[0];
  if (!file || file.startsWith('--') || !opt('--pose') || opt('--frame') === undefined) {
    console.error('usage: node fit.mjs KEYPOINTS.json --pose BASE.json --frame N [--out result.json] [--no-mirror]');
    process.exit(2);
  }
  const data = JSON.parse(readFileSync(file, 'utf8'));
  const base = JSON.parse(readFileSync(opt('--pose'), 'utf8'));
  const frameNo = Number(opt('--frame'));
  const frame = data.frames.find((f) => f.i === frameNo);
  if (!frame) {
    console.error(`frame ${frameNo} not in ${file}`);
    process.exit(1);
  }
  const t0 = performance.now();
  const result = fitPose({ base, keypoints: frame.kps, mirror: !args.includes('--no-mirror') });
  const ms = Math.round(performance.now() - t0);
  const out = { video: data.video, frame: frame.i, t: frame.t, pose: base.id, ...result, ms };
  if (opt('--out')) writeFileSync(opt('--out'), `${JSON.stringify(out, null, 2)}\n`);
  console.log(JSON.stringify({ tune: result.tune, residualPx: Math.round(result.residualPx * 10) / 10, mirrored: result.mirrored, ms }, null, 2));
}
