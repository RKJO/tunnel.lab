import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { POSES } from '../poses/index.js';
import { bodyOf, createSmoke } from './airflow.js';

const LOOK = { speed: 4, trail: 34, period: 30, spacing: 0.15 };
const body = (id, tilt = 0) => {
  const pose = POSES.find((p) => p.id === id);
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...['pitch', 'yaw', 'roll'].map((k) => THREE.MathUtils.degToRad(pose.body[k]))));
  return bodyOf(pose, q.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), THREE.MathUtils.degToRad(tilt))));
};
const points = (smoke, t) => {
  const all = [];
  smoke.smoke(t, (pts, from, to) => all.push(...pts.slice(from, to + 1)));
  return all;
};
const inside = ({ c }, [x, y, z]) => {
  const p = new THREE.Vector3(x, y, z);
  for (let i = 0; i < c.length; i += 8) {
    const a = new THREE.Vector3(c[i], c[i + 1], c[i + 2]);
    const line = new THREE.Line3(a, a.clone().add(new THREE.Vector3(c[i + 3], c[i + 4], c[i + 5])));
    if (line.closestPointToPoint(p, true, new THREE.Vector3()).distanceTo(p) < c[i + 7]) return true;
  }
  return false;
};

test('strugi opływają ciało, zamiast przez nie przechodzić', () => {
  for (const id of ['belly-neutral', 'back-neutral', 'sit-neutral', 'head-down-neutral']) {
    const b = body(id);
    const all = points(createSmoke(() => b, LOOK), 2);
    assert.ok(all.length > 1000, id);
    assert.ok(all.every((p) => p.every(Number.isFinite)), id);
    assert.equal(all.filter((p) => inside(b, p)).length, 0, id);
    assert.ok(all.some((p) => p[3] > 0.5), `${id}: ciało odgina powietrze`);
  }
});

test('przewijanie daje ten sam dym co odtwarzanie od zera', () => {
  // Ciało się rusza, więc pomylona chwila od razu zmienia wynik.
  const moving = () => createSmoke((t) => body('belly-neutral', 20 * Math.sin(t * 3)), LOOK);
  const used = moving();
  for (const t of [1.2, 0.2, 2, 0.9]) points(used, t);
  assert.deepEqual(points(used, 1.1), points(moving(), 1.1));
});

test('ciało przechylone na bok odrzuca powietrze w stronę uniesionego boku', () => {
  const side = (tilt) => {
    const b = body('belly-neutral', tilt);
    return points(createSmoke(() => b, { ...LOOK, spacing: 0.08 }), 2).filter((p) => p[1] > b.lo && p[1] < b.hi).reduce((sum, p) => sum + p[5], 0);
  };
  assert.ok(side(20) > 0);
  assert.ok(side(-20) < 0);
});

test('z budżetem czasu dym dochodzi do pełnego w kolejnych klatkach', () => {
  const b = body('sit-neutral');
  const smoke = createSmoke(() => b, LOOK);
  const full = points(createSmoke(() => b, LOOK), 2);
  let count = 0;
  smoke.smoke(2, () => count++, 0);
  const first = count;
  for (let i = 0; i < 200; i++) { count = 0; smoke.smoke(2, () => count++, 5); }
  assert.ok(first < count);
  assert.deepEqual(points(smoke, 2), full);
});

test('powrót na początek pętli nie liczy dymu od nowa', () => {
  let calls = 0;
  const b = body('belly-neutral');
  const smoke = createSmoke(() => { calls++; return b; }, LOOK);
  for (let t = 0; t < 3; t += 1 / 30) points(smoke, t);
  const before = calls;
  const again = points(smoke, 0.02);
  assert.ok(calls - before < 10);
  assert.deepEqual(again, points(createSmoke(() => b, LOOK), 0.02));
});
