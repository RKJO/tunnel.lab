import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildRig, bodyAxisFrames } from './rig.js';
import { definePose, deg } from '../poses/schema.js';

const pose = (joints = {}) => definePose({ id: 't', name: 't', orientation: 'belly', body: { pitch: 0, yaw: 0, roll: 0 }, joints });
const near = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;
const same = (a, b) => ['x', 'y', 'z'].every((k) => near(a[k], b[k]));

test('podwinięcie miednicy obraca miednicę z nogami, a tułów zostaje w miejscu', () => {
  const zero = buildRig(pose());
  const tucked = buildRig(pose({ pelvis: { tuck: 30 } }));

  // Tułów: pozycje i obroty kręgosłupa, głowy i rąk bez zmian.
  for (const name of ['spineA', 'spineB', 'spineC', 'neck', 'head', 'headTop', 'shoulder_left', 'wrist_right']) {
    assert.ok(same(zero.position[name], tucked.position[name]), `pozycja ${name}`);
    assert.ok(near(Math.abs(zero.quaternion[name].dot(tucked.quaternion[name])), 1), `obrót ${name}`);
  }

  // Miednica obrócona o 30°, nogi idą z nią: dodatnie podwinięcie niesie kolana do PRZODU (+Z).
  const turn = 2 * Math.acos(Math.min(1, Math.abs(zero.quaternion.pelvis.dot(tucked.quaternion.pelvis))));
  assert.ok(near(turn, Math.PI / 6, 1e-6));
  for (const knee of ['knee_left', 'knee_right']) {
    assert.ok(tucked.position[knee].z > zero.position[knee].z + 0.1, `${knee} do przodu`);
  }
});

test('pozostałe kąty miednicy dalej obracają całą sylwetkę (stare Pozycje bez zmian)', () => {
  const zero = buildRig(pose());
  const tilted = buildRig(pose({ pelvis: { tilt: 20 } }));
  assert.ok(!same(zero.position.head, tilted.position.head));
  // Podwinięcie nie zmienia tego obrotu tułowia — składa się z nim, nie zamiast niego.
  const both = buildRig(pose({ pelvis: { tilt: 20, tuck: 30 } }));
  assert.ok(same(tilted.position.head, both.position.head));
  assert.ok(near(Math.abs(tilted.quaternion.spineA.dot(both.quaternion.spineA)), 1));
});

test('osie „Ciała": ruch suwaka to obrót wokół narysowanej osi, w stronę dodatnią', () => {
  const up = new THREE.Vector3(0, 1, 0);
  const orient = (heading, { pitch, yaw, roll }) =>
    new THREE.Quaternion()
      .setFromEuler(new THREE.Euler(deg(pitch), deg(yaw), deg(roll)))
      .premultiply(new THREE.Quaternion().setFromAxisAngle(up, deg(heading)));
  const frames = { x: new THREE.Quaternion(), y: new THREE.Quaternion(), z: new THREE.Quaternion() };
  const unit = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
  const slider = { x: 'pitch', y: 'yaw', z: 'roll' };

  for (const [heading, body] of [
    [0, { pitch: 0, yaw: 0, roll: 0 }],
    [40, { pitch: 90, yaw: 0, roll: 0 }],
    [-120, { pitch: 35, yaw: -70, roll: 110 }],
    [15, { pitch: -90, yaw: 90, roll: 20 }],
  ]) {
    bodyAxisFrames(heading, body, frames);
    for (const k of ['x', 'y', 'z']) {
      const axis = new THREE.Vector3(...unit[k]).applyQuaternion(frames[k]);
      const moved = orient(heading, { ...body, [slider[k]]: body[slider[k]] + 10 });
      const expected = new THREE.Quaternion().setFromAxisAngle(axis, deg(10)).multiply(orient(heading, body));
      assert.ok(moved.angleTo(expected) < 1e-6, `oś ${k} przy kursie ${heading}, ${JSON.stringify(body)}`);
    }
  }
});
