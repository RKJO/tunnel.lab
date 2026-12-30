import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as THREE from 'three';
import { filmId, headUp, tiltOff, printOf } from './fixed.mjs';
import { KEYPOINT_JOINTS, rigPoints } from './fit.mjs';
import { loadCamera, viewOf } from './fixed-camera.mjs';
import { headDownNeutral } from '../../src/poses/head-down/neutral.js';
import { sitNeutral } from '../../src/poses/sit/neutral.js';

const CENTRELINE = loadCamera('flyspot-centreline');
const { degToRad: rad } = THREE.MathUtils;

/** Frames of detect.py with `pose` seen by `camera`, turning round and moving about the chamber. */
function seen(pose, camera, n = 12) {
  const { toPicture } = viewOf(camera);
  const points = rigPoints(pose);
  return Array.from({ length: n }, (_, k) => {
    const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rad(30 * k));
    const at = new THREE.Vector3(1.2 * Math.cos(k), 1.6, 1.2 * Math.sin(k));
    const kps = Array.from({ length: 26 }, (_, i) => {
      const p = KEYPOINT_JOINTS[i] && toPicture(new THREE.Vector3(...points[KEYPOINT_JOINTS[i]]).applyQuaternion(turn).add(at));
      return p ? [...p, 0.8] : [0, 0, 0];
    });
    return { t: k / 10, kps };
  });
}

test('headUp: tułów mówi, którą stroną do góry leci flyer, a kilka odwróconych klatek tego nie zmienia', () => {
  const [down, up] = [seen(headDownNeutral, CENTRELINE), seen(sitNeutral, CENTRELINE)];
  assert.equal(headUp(down, CENTRELINE), false);
  assert.equal(headUp(up, CENTRELINE), true);
  assert.equal(headUp([...down, ...up.slice(0, 4), { t: 3, kps: null }], CENTRELINE), false);
});

test('headUp: kamera z góry nie wie, więc nie zgaduje', () => {
  const at = [0, 7, 0];
  const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2).toArray();
  const top = { ...CENTRELINE, id: 'top', at, turn };
  assert.equal(headUp(seen(sitNeutral, top), top), null);
  assert.equal(headUp([], CENTRELINE), null);
});

test('tiltOff: tło z pionami jak w kalibracji zgadza się z kamerą, przechylona kamera wychodzi na jaw', () => {
  // The vertical as camera.py reads it: for a lens as long as the picture is wide, y down and z ahead.
  const upOf = (camera) => {
    const v = new THREE.Vector3(0, 1, 0).applyQuaternion(new THREE.Quaternion(...camera.turn).normalize().invert());
    const k = camera.focal / camera.width;
    return new THREE.Vector3(v.x * k, -v.y * k, -v.z).normalize().toArray();
  };
  assert.ok(tiltOff({ up: upOf(CENTRELINE), share: 0.7 }, CENTRELINE) < 0.01);
  const tilted = { ...CENTRELINE, turn: new THREE.Quaternion(...CENTRELINE.turn).normalize().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), rad(4))).toArray() };
  assert.ok(Math.abs(tiltOff({ up: upOf(tilted), share: 0.7 }, CENTRELINE) - 4) < 0.1);
  assert.equal(tiltOff({ up: upOf(tilted), share: 0.2 }, CENTRELINE), null);
  assert.equal(tiltOff({ up: null, share: 0 }, CENTRELINE), null);
});

test('filmId: nazwa filmu nadaje się na katalog i na id szkicu', () => {
  assert.equal(filmId('/filmy/snakes_20261223_173747 - centerline.mp4'), 'snakes_20261223_173747-centerline');
  assert.equal(filmId('Łuki, próba #2.MOV'), 'Luki-proba-2');
  assert.equal(filmId('???.mp4'), 'film');
});

test('films of one name are told apart, the same film is the same', () => {
  const dir = mkdtempSync(join(tmpdir(), 'print-'));
  const [a, b, c] = ['a', 'b', 'c'].map((n) => join(dir, n));
  writeFileSync(a, 'film'); writeFileSync(b, 'film'); writeFileSync(c, 'other');
  assert.equal(printOf(a), printOf(b));
  assert.notEqual(printOf(a), printOf(c));
  assert.match(printOf(a), /^[0-9a-f]{6}$/);
});
