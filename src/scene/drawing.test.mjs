import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { PARTS, across, baseOf, drawingAt, handlesOf, moveHandle, pointsOf, shotFor, snapDeg, toLocal, toWorld, turnedAway } from './drawing.js';
import { NODE_BONES } from './retarget.js';

/** Flyer z prawym przedramieniem od `elbow` do `wrist`, obrócony o `q`. */
const frame = (elbow, wrist, q = new THREE.Quaternion()) => {
  const at = { elbow_right: elbow, wrist_right: wrist };
  return { q, at: (n) => (at[n] ? new THREE.Vector3(...at[n]) : null) };
};
const close = (v, [x, y, z]) => assert.ok(v.distanceTo(new THREE.Vector3(x, y, z)) < 1e-3, `${v.toArray()} ≠ ${[x, y, z]}`);
const arrow = { type: 'arrow', part: 'forearm_right', k: 0.5, a: [0, 0, 0], m: [0, 0.5, 0], b: [0, 1, 0] };

test('każda część ciała stoi na kościach, które model ma', () => {
  for (const { from, to } of Object.values(PARTS)) assert.ok(NODE_BONES[from] && NODE_BONES[to], `${from} ${to}`);
});

test('poprawiona ręka zabiera strzałkę ze sobą, a kierunek zostaje', () => {
  const before = pointsOf(arrow, baseOf(arrow, frame([0, 0, 0], [1, 0, 0])));
  const after = pointsOf(arrow, baseOf(arrow, frame([2, 1, 0], [3, 1, 0])));
  close(before[0], [0.5, 0, 0]);
  close(before.at(-1), [0.5, 1, 0]);
  close(after[0], [2.5, 1, 0]);
  close(after.at(-1), [2.5, 2, 0]);
});

test('obrócona sylwetka obraca strzałkę', () => {
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2);
  close(pointsOf(arrow, baseOf(arrow, frame([0, 0, 0], [0, 0, 0.2], q))).at(-1), [-1, 0, 0.1]);
});

test('strzałka obok ciała stoi w tunelu, a bez modelu nie ma czego rysować', () => {
  close(pointsOf({ ...arrow, part: null }, baseOf({ part: null }, null))[0], [0, 0, 0]);
  assert.equal(baseOf(arrow, null), null);
  assert.equal(baseOf(arrow, frame(null, null)), null);
  assert.equal(baseOf({ part: 'ogon', k: 0 }, frame([0, 0, 0], [1, 0, 0])), null);
});

test('łuk przechodzi przez środkowy uchwyt', () => {
  const bent = { ...arrow, m: [0.3, 0.5, 0] };
  close(pointsOf(bent, baseOf(bent, frame([0, 0, 0], [1, 0, 0])))[14], [0.8, 0.5, 0]);
});

test('obrót biegnie wokół osi części, o zadany kąt, ze znakiem', () => {
  const turn = { type: 'turn', part: 'forearm_right', k: 0, u: [0, 1, 0], deg: 90 };
  const pts = (deg) => pointsOf({ ...turn, deg }, baseOf(turn, frame([0, 0, 0], [1, 0, 0])));
  const r = PARTS.forearm_right.r + 0.05;
  for (const p of pts(90)) assert.ok(Math.abs(p.x) < 1e-9 && Math.abs(Math.hypot(p.y, p.z) - r) < 1e-9);
  assert.ok(Math.abs(pts(90)[0].angleTo(pts(90).at(-1)) - Math.PI / 2) < 1e-6);
  assert.ok(pts(90).at(-1).z > 0 && pts(-90).at(-1).z < 0);
});

test('kierunek wzdłuż osi nie daje NaN', () => {
  const u = across(new THREE.Vector3(1, 0, 0), new THREE.Vector3(1, 0, 0));
  assert.ok(Math.abs(u.length() - 1) < 1e-9 && Math.abs(u.x) < 1e-9);
});

test('tam i z powrotem przez układ ciała', () => {
  const base = baseOf(arrow, frame([1, 2, 3], [2, 2, 3], new THREE.Quaternion(0.5, 0.5, 0.5, 0.5)));
  close(toWorld(base, toLocal(base, new THREE.Vector3(4, 5, 6))), [4, 5, 6]);
});

test('uchwyt końca niesie pół łuku', () => {
  const base = baseOf(arrow, frame([0, 0, 0], [1, 0, 0]));
  const next = moveHandle(arrow, 'b', base, new THREE.Vector3(1.5, 1, 0));
  assert.deepEqual([next.a, next.m, next.b], [[0, 0, 0], [0.5, 0.5, 0], [1, 1, 0]]);
  assert.deepEqual(handlesOf(next, base).map(([key]) => key), ['a', 'm', 'b']);
});

test('kąt co 5°, nigdy zero', () => {
  assert.deepEqual([0, -3, 47, 999, -999].map(snapDeg), [15, -15, 45, 330, -330]);
});

test('kadr z tabletu na telefonie staje dalej, odwrotnie zostaje', () => {
  const shot = { position: [0, 1, 4], target: [0, 1, 0], fov: 50, aspect: 1 };
  assert.deepEqual(shotFor(shot, 0.5).position, [0, 1, 8]);
  assert.deepEqual(shotFor(shot, 2).position, [0, 1, 4]);
  assert.equal(Math.round(turnedAway(shot, new THREE.Vector3(4, 1, 0), new THREE.Vector3(0, 1, 0))), 90);
});

test('rysunek jest na swojej klatce', () => {
  const list = [{ t: 0.5 }, { t: 1 }];
  assert.equal(drawingAt(list, 1.03), list[1]);
  assert.equal(drawingAt(list, 1.05), undefined);
});
