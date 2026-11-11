import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { eyeAt, filmPlane, fovFor } from './filmEye.js';

const turned = (degrees) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), THREE.MathUtils.degToRad(degrees)).toArray();
const out = () => ({ position: new THREE.Vector3(), quaternion: new THREE.Quaternion() });
const tilt = (q) => THREE.MathUtils.radToDeg(2 * Math.atan2(q.x, q.w));

const eye = {
  aspect: 16 / 9,
  keys: [
    { t: 0, shot: 0, at: [3, 1, 0], turn: turned(0), fov: 50 },
    { t: 1, shot: 0, at: [3, 1, 0], turn: turned(40), fov: 50 },
    { t: 3, shot: 1, at: [0, 1, 3], turn: turned(10), fov: 60 },
  ],
};

test('eyeAt: w jednym ujęciu kamera przechodzi płynnie od klatki do klatki', () => {
  const half = eyeAt(eye, 0.5, out());
  assert.ok(Math.abs(tilt(half.quaternion) - 20) < 0.01, `${tilt(half.quaternion)}`);
  assert.deepEqual(half.position.toArray(), [3, 1, 0]);
  assert.equal(half.fov, 50);
  assert.equal(half.aspect, 16 / 9);
});

test('eyeAt: przez cięcie kamera stoi na ostatniej klatce ujęcia i przeskakuje razem z filmem', () => {
  const before = eyeAt(eye, 2.9, out());
  assert.ok(Math.abs(tilt(before.quaternion) - 40) < 0.01);
  assert.deepEqual(before.position.toArray(), [3, 1, 0]);
  const after = eyeAt(eye, 3, out());
  assert.ok(Math.abs(tilt(after.quaternion) - 10) < 0.01);
  assert.deepEqual(after.position.toArray(), [0, 1, 3]);
  assert.equal(after.fov, 60);
});

test('eyeAt: przed pierwszą i po ostatniej klatce kamera stoi na skrajnej', () => {
  assert.ok(Math.abs(tilt(eyeAt(eye, -5, out()).quaternion)) < 0.01);
  assert.ok(Math.abs(tilt(eyeAt(eye, 99, out()).quaternion) - 10) < 0.01);
});

test('fovFor: okno węższe niż film otwiera kąt, aż zmieści się cała szerokość filmu', () => {
  assert.equal(fovFor(50, 16 / 9, 2), 50);
  const narrow = fovFor(50, 16 / 9, 1);
  // The film's horizontal field of view becomes the pane's, and a square pane has the same one vertically.
  const across = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(25)) * (16 / 9)));
  assert.ok(Math.abs(narrow - across) < 1e-9, `${narrow} != ${across}`);
});

test('filmPlane: film leży przed kamerą filmu i zajmuje dokładnie jej pole widzenia', () => {
  const plane = () => ({ position: new THREE.Vector3(), quaternion: new THREE.Quaternion(), scale: new THREE.Vector3() });
  const ahead = filmPlane({ position: new THREE.Vector3(0, 1, 0), quaternion: new THREE.Quaternion(), fov: 90, aspect: 2 }, 1, plane());
  assert.ok(ahead.position.distanceTo(new THREE.Vector3(0, 1, -1)) < 1e-9);
  assert.ok(ahead.scale.distanceTo(new THREE.Vector3(4, 2, 1)) < 1e-9, `${ahead.scale.toArray()}`);
  // A camera turned a quarter to the left looks along -X, and the film turns with it.
  const left = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2);
  const turned = filmPlane({ position: new THREE.Vector3(), quaternion: left, fov: 90, aspect: 2 }, 3, plane());
  assert.ok(turned.position.distanceTo(new THREE.Vector3(-3, 0, 0)) < 1e-9, `${turned.position.toArray()}`);
  assert.ok(turned.quaternion.angleTo(left) < 1e-9);
});
