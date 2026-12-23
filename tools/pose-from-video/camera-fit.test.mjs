import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { KEYPOINT_JOINTS, median, rigPoints } from './fit.mjs';
import { settleCamera } from './camera-fit.mjs';
import { defineClip, sampleClip } from '../../src/anim/clip.js';
import { applyOverrides } from '../../src/poses/tunable.js';
import { backNeutral } from '../../src/poses/back/neutral.js';

const FILM = { width: 1080, height: 1920 };
const TIMES = Array.from({ length: 11 }, (_, k) => k / 10);
const poseOf = () => backNeutral;
const clip = defineClip({
  id: 'tor',
  label: 'Tor',
  waypoints: [
    { t: 0, at: { x: -0.3, y: 1.6, z: 0 }, heading: 20, poseId: 'back-neutral' },
    { t: 1, at: { x: 0.3, y: 2.1, z: 0.2 }, heading: 60, poseId: 'back-neutral' },
  ],
});

/** A camera at `at` that looks at `to`, tilted sideways by `roll` radians. */
function camera(at, to, fov, roll = 0) {
  const eye = new THREE.PerspectiveCamera(fov, FILM.width / FILM.height);
  eye.position.set(...at);
  eye.lookAt(...to);
  eye.rotateZ(roll);
  return { at: eye.position.clone(), turn: eye.quaternion.clone(), fov };
}

/** Where the picture (0..1 of the height, from its middle) shows a flyer's joints. */
function drawn(sample, { at, turn, fov }) {
  const inverse = turn.clone().invert();
  const lens = 1 / (2 * Math.tan(THREE.MathUtils.degToRad(fov) / 2));
  const points = rigPoints({ ...sample.pose, body: { pitch: 0, yaw: 0, roll: 0 } });
  return Array.from({ length: 26 }, (_, i) => {
    const name = KEYPOINT_JOINTS[i];
    if (!points[name]) return null;
    const p = new THREE.Vector3(...points[name]).applyQuaternion(sample.orientation).add(sample.at).sub(at).applyQuaternion(inverse);
    return [(lens * p.x) / -p.z, (lens * p.y) / -p.z];
  });
}
const at = (t, pose = backNeutral) => ({ ...sampleClip(clip, t, null, { poseOf }), pose });
const pixels = (points) => points.map((p) => (p ? [FILM.width / 2 + p[0] * FILM.height, FILM.height / 2 - p[1] * FILM.height, 0.9] : [0, 0, 0]));
const parted = (a, b, i) => Math.hypot(a[i][0] - b[i][0], a[i][1] - b[i][1]);

const real = camera([3.4, 1.2, 1.6], [0.1, 1.9, 0], 52, 0.12);
const guess = camera([4.2, 1.5, 0], [0, 1.5, 0], 38);
const placed = (pose) => TIMES.map((t) => ({ t: 5 + t, shot: 0, kps: pixels(drawn(at(t, pose), real)), eye: guess }));

test('settleCamera: a camera started from a wrong side ends where the avatar lies on the flyer', () => {
  const settled = settleCamera(placed(), { clip, poseOf, film: FILM, start: 5 });
  assert.equal(settled.length, TIMES.length);
  const misses = settled.flatMap((s) => {
    const [seen, shown] = [drawn(at(s.t - 5), real), drawn(at(s.t - 5), s.eye)];
    return [5, 6, 9, 10, 11, 12, 15, 16].map((i) => parted(seen, shown, i));
  });
  assert.ok(median(misses) < 0.01, `${(100 * median(misses)).toFixed(2)}% of the height`);
  assert.ok(new Set(settled.map((s) => s.eye.at.toArray().join())).size === 1, 'one place for the whole shot');
});

test('settleCamera: a wrong arm stays visible, it does not pull the camera to itself', () => {
  const other = applyOverrides(backNeutral, { joints: { right: { shoulder: { abduct: 10 }, elbow: { bend: 0 } } } });
  const settled = settleCamera(placed(other), { clip, poseOf, film: FILM, start: 5 });
  const s = settled[5];
  const [seen, shown] = [drawn(at(0.5, other), real), drawn(at(0.5), s.eye)];
  const rest = median([5, 9, 11, 12, 13, 14, 15, 16].map((i) => parted(seen, shown, i)));
  assert.ok(parted(seen, shown, 10) > 4 * rest, `wrist ${parted(seen, shown, 10).toFixed(3)}, rest ${rest.toFixed(3)}`);
});

test('settleCamera: frames with too few seen points and frames outside the Track take no part', () => {
  const frames = placed();
  frames[3].kps = frames[3].kps.map(([x, y]) => [x, y, 0.1]);
  frames.push({ ...frames[0], t: 7 });
  const settled = settleCamera(frames, { clip, poseOf, film: FILM, start: 5 });
  assert.deepEqual(settled.map((s) => s.t), TIMES.filter((_, k) => k !== 3).map((t) => 5 + t));
});
