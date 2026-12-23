import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { KEYPOINT_JOINTS, rigPoints, project, nelderMead, levenbergMarquardt, fitPose, fitSequence, headDepth, spineBend } from './fit.mjs';
import { backNeutral } from '../../src/poses/back/neutral.js';
import { TUNABLE, applyOverrides, readAngle } from '../../src/poses/tunable.js';

// Deterministic noise: the thresholds below are tight enough that a seed matters.
function rng(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { next, gauss: () => Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(2 * Math.PI * next()) };
}

/** Synthetic RTMPose output: the pose seen through `camera`, `noise` px per coordinate, eyes marked missing. */
function synth(pose, camera, noise, seed) {
  const r = rng(seed);
  const points = rigPoints(pose);
  const kps = Array.from({ length: 26 }, () => [0, 0, 0]);
  for (const [i, name] of Object.entries(KEYPOINT_JOINTS)) {
    const [u, v] = project([points[name]], camera)[0];
    kps[i] = [u + noise * r.gauss(), v + noise * r.gauss(), 0.9];
  }
  return kps;
}

/** What detect.py's `z` holds: how far the 17 COCO points lie towards the camera, in metres from the hips. */
function depths(pose, camera) {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(camera.rx, camera.ry, camera.rz));
  const points = rigPoints(pose);
  const z = (name) => new THREE.Vector3(...points[name]).applyQuaternion(q).z;
  const hips = (z('hip_left') + z('hip_right')) / 2;
  return Array.from({ length: 17 }, (_, i) => (KEYPOINT_JOINTS[i] ? z(KEYPOINT_JOINTS[i]) - hips : null));
}
const noseDepth = (fit) => depths(applyOverrides(backNeutral, fit.tune), fit.camera)[0];
const turnedRound = (z) => z.map((v) => (v === null ? null : -v));

const swapLR = (kps) => {
  const out = kps.map((p) => [...p]);
  // Odd-even pairs up to the ankles, then toes and heels; head top (17), neck (18) and mid-hip (19) have no pair.
  for (const l of [1, 3, 5, 7, 9, 11, 13, 15, 20, 22, 24]) [out[l], out[l + 1]] = [kps[l + 1], kps[l]];
  return out;
};

const control = (path) => TUNABLE.find((c) => c.path === path);
const CAMERA = { rx: 0.3, ry: 1.1, rz: -0.2, s: 300, tx: 900, ty: 500 };
/** Knee_L -25°, shoulder_R abduct +20° on top of `base`. */
const perturb = (base) => ({
  joints: {
    left: { knee: { bend: readAngle(base, control('joints.knee.bend'), 'left') - 25 } },
    right: { shoulder: { abduct: readAngle(base, control('joints.shoulder.abduct'), 'right') + 20 } },
  },
});
const PERTURBED = perturb(backNeutral);
const MOVED = ['knee_left.bend', 'shoulder_right.abduct'];

test('nelderMead: Rosenbrock minimum at (1, 1)', () => {
  const rosen = ([x, y]) => (1 - x) ** 2 + 100 * (y - x * x) ** 2;
  const { x, fx } = nelderMead(rosen, [-1.2, 1], { iterations: 400 });
  assert.ok(Math.abs(x[0] - 1) < 0.01 && Math.abs(x[1] - 1) < 0.01, `got ${x}`);
  assert.ok(fx < 1e-4);
});

test('levenbergMarquardt: Rosenbrock as residuals', () => {
  const { x } = levenbergMarquardt(([x, y]) => [1 - x, 10 * (y - x * x)], [-1.2, 1]);
  assert.ok(Math.abs(x[0] - 1) < 1e-4 && Math.abs(x[1] - 1) < 1e-4, `got ${x}`);
});

test('project: scale and offset, image y grows downwards', () => {
  const [[u, v]] = project([[1, 2, 5]], { rx: 0, ry: 0, rz: 0, s: 100, tx: 10, ty: 20 });
  assert.deepEqual([u, v], [110, -180]);
});

test('closed loop without noise: the two moved angles come back, nothing else moves', () => {
  const truth = applyOverrides(backNeutral, PERTURBED);
  const kps = synth(truth, CAMERA, 0, 1);
  const t0 = performance.now();
  const r = fitPose({ base: backNeutral, keypoints: kps });
  const ms = performance.now() - t0;

  assert.ok(r.residualPx < 1, `residual ${r.residualPx.toFixed(2)} px`);
  assert.equal(r.mirrored, false);
  // The prior still pulls a little towards the catalog (λ): under 2.5° on a 20–25° change.
  assert.ok(Math.abs(r.deltas['knee_left.bend'] + 25) <= 2.5, `knee_left ${r.deltas['knee_left.bend']}`);
  assert.ok(Math.abs(r.deltas['shoulder_right.abduct'] - 20) <= 2.5, `shoulder_right ${r.deltas['shoulder_right.abduct']}`);
  for (const [k, d] of Object.entries(r.deltas)) if (!MOVED.includes(k)) assert.ok(Math.abs(d) <= 1, `${k} moved ${d}`);
  assert.ok(r.tune.joints.left.knee && r.tune.joints.right.shoulder, 'the moved joints are in the tune');
  for (const c of [0.3, 1.1, -0.2]) assert.ok([r.camera.rx, r.camera.ry, r.camera.rz].some((v) => Math.abs(v - c) < 0.02));

  // Angles without an observed point downstream are not searched: nothing to say about them.
  assert.equal(r.deltas['wrist_left.bend'], undefined);
  assert.ok(Math.abs(r.deltas['ankle_left.point']) <= 1, 'feet are seen: the ankle is searched and stays');
  assert.equal(fitPose({ base: backNeutral, keypoints: kps.slice(0, 17) }).deltas['ankle_left.point'], undefined);
  assert.ok(r.projected[0] && r.projected[1] === null && r.projected[25], 'projected is Halpe-indexed, eyes null');
  assert.ok(r.confidence.knee_left > 0.8 && r.confidence.knee_left <= 0.9, `confidence ${r.confidence.knee_left}`);
  assert.ok(ms < 1000, `${ms.toFixed(0)} ms per frame (both mirror runs)`);
});

test('closed loop with 2 px noise: unbiased over noise realisations', () => {
  // In this view an elbow moves the picture by ~0.6 px per degree, so a single noisy frame can be
  // off by 3° on an elbow and 5° on the shoulder abduction by noise alone. What must hold is the
  // mean over realisations (Task 3 averages over the frames of a segment the same way): the moved
  // angles come back within 5°, the untouched ones stay within 3°, the residual stays at the noise.
  const truth = applyOverrides(backNeutral, PERTURBED);
  const seeds = [1, 2, 3, 4, 5];
  const sum = {};
  let residual = 0;
  for (const seed of seeds) {
    const r = fitPose({ base: backNeutral, keypoints: synth(truth, CAMERA, 2, seed), mirror: false });
    residual = Math.max(residual, r.residualPx);
    for (const [k, d] of Object.entries(r.deltas)) sum[k] = (sum[k] ?? 0) + d / seeds.length;
  }
  assert.ok(residual <= 4, `residual ${residual.toFixed(2)} px`);
  assert.ok(Math.abs(sum['knee_left.bend'] + 25) <= 5, `knee_left mean ${sum['knee_left.bend']}`);
  assert.ok(Math.abs(sum['shoulder_right.abduct'] - 20) <= 5, `shoulder_right mean ${sum['shoulder_right.abduct']}`);
  for (const [k, d] of Object.entries(sum)) if (!MOVED.includes(k)) assert.ok(Math.abs(d) <= 3, `${k} mean ${d}`);
});

test('mirror: swapped left/right labels are recognised when the base pose is asymmetric', () => {
  // Weak perspective cannot tell a flyer seen from the left with labels swapped from one seen from the
  // right: for a symmetric catalog pose both assignments cost the same. The catalog prior decides as
  // soon as the pose itself is asymmetric — so the test uses one leg bent more than the other.
  const base = applyOverrides(backNeutral, { joints: { left: { knee: { bend: 95 } } } });
  const truth = applyOverrides(base, perturb(base));
  const kps = synth(truth, CAMERA, 2, 11);

  const plain = fitPose({ base, keypoints: kps });
  const swapped = fitPose({ base, keypoints: swapLR(kps) });
  assert.equal(plain.mirrored, false);
  assert.equal(swapped.mirrored, true);
  for (const [k, d] of Object.entries(plain.deltas)) {
    assert.ok(Math.abs(swapped.deltas[k] - d) <= 2, `${k}: ${d} vs ${swapped.deltas[k]}`);
  }
  assert.ok(Math.abs(swapped.residualPx - plain.residualPx) < 0.5);
});

test('mirror: for a symmetric base the swap is a tie and the fit is the mirror image', () => {
  const truth = applyOverrides(backNeutral, PERTURBED);
  const kps = synth(truth, CAMERA, 0, 1);
  const plain = fitPose({ base: backNeutral, keypoints: kps, mirror: false });
  const swapped = fitPose({ base: backNeutral, keypoints: swapLR(kps), mirror: false });
  assert.ok(Math.abs(swapped.residualPx - plain.residualPx) < 0.5);
  assert.ok(Math.abs(swapped.deltas['knee_right.bend'] + 25) <= 3, `knee_right ${swapped.deltas['knee_right.bend']}`);
  assert.ok(Math.abs(swapped.deltas['shoulder_left.abduct'] - 20) <= 3, `shoulder_left ${swapped.deltas['shoulder_left.abduct']}`);
});

test('fitSequence: a pose that lies on a blurred film is sure, a limb the frame alone puts elsewhere is not', () => {
  // Points the detector half trusts (0.55), exactly where the body is: the doubt is no ceiling for the joint.
  const blurred = (seed, noise) => synth(applyOverrides(backNeutral, PERTURBED), CAMERA, noise, seed).map(([x, y]) => [x, y, 0.55]);
  const run = (noise) => fitSequence({ base: backNeutral, frames: Array.from({ length: 5 }, (_, k) => ({ t: k * 0.1, kps: blurred(k, noise) })) });
  for (const f of run(0)) assert.ok(f.confidence.knee_left > 0.8 && f.confidence.shoulder_right > 0.8, JSON.stringify(f.confidence));
  const least = (fits) => Math.min(...fits.flatMap((f) => [f.confidence.knee_left, f.confidence.shoulder_right]));
  assert.ok(least(run(40)) < 0.5, 'points thrown about by noise leave a joint unsure');
});

test('fitSequence: a steady pose seen by a turning camera stops jumping between frames', () => {
  // 5 cm of noise at this scale, as much as the detector is off on a real flyer: alone, every frame picks
  // its own depth for the limbs; followed from frame to frame the pose holds still and stays nearer the truth.
  const truth = applyOverrides(backNeutral, PERTURBED);
  const frames = Array.from({ length: 10 }, (_, k) => ({
    t: k * 0.1,
    kps: synth(truth, { ...CAMERA, ry: CAMERA.ry + (k * Math.PI) / 12 }, 15, 20 + k),
  }));
  const alone = frames.map(({ kps }) => fitPose({ base: backNeutral, keypoints: kps }));
  const followed = fitSequence({ base: backNeutral, frames });

  const ids = Object.keys(alone[0].deltas);
  const want = (id) => ({ 'knee_left.bend': -25, 'shoulder_right.abduct': 20 })[id] ?? 0;
  const error = (fits) => fits.reduce((sum, f) => sum + ids.reduce((s, id) => s + Math.abs(f.deltas[id] - want(id)), 0), 0) / fits.length / ids.length;
  const jump = (fits) => Math.max(...fits.slice(1).flatMap((f, i) => ids.map((id) => Math.abs(f.deltas[id] - fits[i].deltas[id]))));
  assert.ok(jump(followed) < jump(alone) / 2, `largest jump ${jump(followed).toFixed(0)}° followed, ${jump(alone).toFixed(0)}° alone`);
  assert.ok(error(followed) < error(alone), `mean error ${error(followed).toFixed(1)}° followed, ${error(alone).toFixed(1)}° alone`);
  for (const f of followed) {
    assert.ok(f.camera.s > 0, `scale ${f.camera.s}`);
    for (const c of Object.values(f.confidence)) assert.ok(c >= 0 && c <= 1, `confidence ${c}`);
  }
});

test('garbage in: every angle stays inside its tunable range', () => {
  const r = rng(3);
  for (let trial = 0; trial < 3; trial++) {
    const kps = Array.from({ length: 17 }, () => [r.next() * 1920, r.next() * 1080, 0.3 + 0.7 * r.next()]);
    const fit = fitPose({ base: backNeutral, keypoints: kps, controls: TUNABLE, mirror: false });
    const pose = applyOverrides(backNeutral, fit.tune);
    for (const c of TUNABLE) {
      if (!c.group) continue;
      for (const side of c.sided ? ['left', 'right'] : [null]) {
        const v = readAngle(pose, c, side);
        assert.ok(v >= c.min && v <= c.max, `${c.path} ${side ?? ''} = ${v}`);
      }
    }
    assert.ok(Number.isFinite(fit.residualPx));
  }
});

test('śledzone dopasowanie zostaje przy przypisaniu lewa/prawa sąsiada, gdy oba rysują ten sam obraz', () => {
  // Exactly from the side a symmetric pose hides its far limbs behind the near ones: either assignment fits.
  const side = { rx: 0, ry: Math.PI / 2, rz: 0, s: 300, tx: 900, ty: 500 };
  const keypoints = synth(backNeutral, side, 2, 11);
  for (const mirrored of [false, true]) {
    const fit = fitPose({ base: backNeutral, keypoints, near: { deltas: {}, camera: side, mu: 0, mirrored } });
    assert.equal(fit.mirrored, mirrored);
  }
});

// The flyer lies along the view, seen a little from above: head away from the camera, feet towards it.
const ALONG = { rx: 0.35, ry: 0, rz: 0, s: 300, tx: 900, ty: 500 };

test('głowa w głębi: z dwóch dopasowań rysujących ten sam obraz wygrywa to z głową po stronie, którą widział detektor', () => {
  const kps = synth(backNeutral, ALONG, 0, 1);
  const z = depths(backNeutral, ALONG);
  assert.ok(headDepth(z) < -0.4, `the head is ${headDepth(z).toFixed(2)} m behind the hips`);

  const seen = fitPose({ base: backNeutral, keypoints: kps, head: headDepth(z) });
  const other = fitPose({ base: backNeutral, keypoints: kps, head: headDepth(turnedRound(z)) });
  // Both lie on the picture: the points alone cannot tell them apart.
  assert.ok(seen.residualPx < 1 && other.residualPx < 1, `residuals ${seen.residualPx.toFixed(2)} and ${other.residualPx.toFixed(2)} px`);
  assert.ok(noseDepth(seen) < -0.3, `head ${noseDepth(seen).toFixed(2)} m, wanted behind the hips`);
  assert.ok(noseDepth(other) > 0.3, `head ${noseDepth(other).toFixed(2)} m, wanted before the hips`);
  assert.equal(seen.wrongWay, 0);
});

test('głowa w głębi: słaby odczyt nie jest pytany, a plik bez głębi liczy się jak dotąd', () => {
  const kps = synth(backNeutral, ALONG, 0, 1);
  const plain = fitPose({ base: backNeutral, keypoints: kps });
  assert.equal(plain.wrongWay, undefined);
  // 0.3 m is within what the detector gets wrong on a flyer: the fit is the one without any reading.
  const weak = fitPose({ base: backNeutral, keypoints: kps, head: -Math.sign(noseDepth(plain)) * 0.3 });
  assert.equal(weak.wrongWay, undefined);
  assert.deepEqual(weak.camera, plain.camera);
  assert.equal(headDepth(undefined), undefined);
  assert.equal(headDepth([0.5, null, null, 0.25, 0.75]), 0.5);
});

test('głębia z modelu ciała: każdy punkt awatara kładzie się na głębi, którą zmierzył model', () => {
  const truth = applyOverrides(backNeutral, PERTURBED);
  const kps = synth(truth, ALONG, 0, 1);
  const z = depths(truth, ALONG);
  const miss = (fit) => {
    const got = depths(applyOverrides(backNeutral, fit.tune), fit.camera);
    const seen = z.map((v, i) => [v, got[i]]).filter(([v]) => v !== null);
    return Math.sqrt(seen.reduce((sum, [v, g]) => sum + (g - v) ** 2, 0) / seen.length);
  };
  const fit = fitPose({ base: backNeutral, keypoints: kps, depth: z });
  assert.ok(fit.residualPx < 1, `residual ${fit.residualPx.toFixed(2)} px`);
  assert.ok(miss(fit) < 0.02, `depth off by ${miss(fit).toFixed(3)} m`);
  // The same picture with every depth turned round: the fit turns round with it, the picture still holds.
  const other = fitPose({ base: backNeutral, keypoints: kps, depth: turnedRound(z) });
  assert.ok(other.residualPx < 1 && noseDepth(other) > 0.3, `head ${noseDepth(other).toFixed(2)} m, wanted before the hips`);
});

test('plecy z modelu ciała: dopasowanie wygina plecy do wygięcia, które podał model', () => {
  const V = (p) => new THREE.Vector3(...p);
  const bendOf = (pose) => {
    const p = rigPoints(pose);
    return spineBend(['spineA', 'spineB', 'spineC', 'neck'].map((n) => V(p[n])), V(p.hip_right).sub(V(p.hip_left)));
  };
  const arched = { joints: Object.fromEntries(['spineLower', 'spineMid', 'spineUpper'].map((g) => [g, { arch: 15 }])) };
  const truth = applyOverrides(backNeutral, arched);
  const deg = THREE.MathUtils.radToDeg;
  assert.ok(deg(bendOf(truth) - bendOf(backNeutral)) > 25, 'the truth bends the back well away from the catalog');
  // With 3 px of noise the points alone leave the bend a degree or two off; held to the model's bend it stays on it.
  const miss = (fits) => deg(Math.sqrt(fits.reduce((sum, fit) => sum + (bendOf(applyOverrides(backNeutral, fit.tune)) - bendOf(truth)) ** 2, 0) / fits.length));
  const noisy = [1, 2, 3].map((seed) => synth(truth, CAMERA, 3, seed));
  const plain = miss(noisy.map((kps) => fitPose({ base: backNeutral, keypoints: kps })));
  const held = noisy.map((kps) => fitPose({ base: backNeutral, keypoints: kps, bend: bendOf(truth) }));
  assert.ok(miss(held) < 1 && miss(held) < plain / 2, `bend off by ${miss(held).toFixed(2)}° held, ${plain.toFixed(2)}° from the points alone`);
  for (const fit of held) assert.ok(fit.residualPx < 6, `residual ${fit.residualPx.toFixed(2)} px`);
});

test('głowa w głębi w czasie: klatkę odczytaną na opak przegłosowują sąsiednie', () => {
  const z = depths(backNeutral, ALONG);
  const frames = Array.from({ length: 5 }, (_, k) => ({ t: k * 0.1, kps: synth(backNeutral, ALONG, 3, 40 + k), z: k === 2 ? turnedRound(z) : z }));
  for (const fit of fitSequence({ base: backNeutral, frames })) assert.ok(noseDepth(fit) < -0.3, `head ${noseDepth(fit).toFixed(2)} m`);
});
