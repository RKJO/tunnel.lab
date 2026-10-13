import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildRig } from './rig.js';
import { definePose } from '../poses/schema.js';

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
