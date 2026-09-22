import { test } from 'node:test';
import assert from 'node:assert/strict';
import { springParams, snapInertia, inertiaStep, SNAP_DISTANCE } from './inertia.js';

const at = (x, y, z) => ({ x, y, z });

function primed(target) {
  return snapInertia({}, target);
}

test('springParams(0) to bajpas — null, bez liczenia', () => {
  assert.equal(springParams(0), null);
  assert.equal(springParams(-1), null);
  const p = springParams(1);
  assert.ok(p.omega > 0 && p.zeta > 0 && p.zeta < 1);
});

test('stały cel: podążacz zbiega do celu z dokładnością 1 mm w 3 s', () => {
  const state = primed(at(0, 1.5, 0));
  const target = at(0.5, 1.5, 0.3);
  for (let i = 0; i < 180; i++) inertiaStep(state, target, 1 / 60, 1);
  assert.ok(Math.abs(state.x - target.x) < 0.001);
  assert.ok(Math.abs(state.z - target.z) < 0.001);
});

test('skok celu: przestrzelenie ISTNIEJE (pęd) i nie przekracza 15% skoku', () => {
  const state = primed(at(0, 1.5, 0));
  const target = at(0.5, 1.5, 0);
  let maxX = 0;
  for (let i = 0; i < 240; i++) {
    inertiaStep(state, target, 1 / 60, 1);
    maxX = Math.max(maxX, state.x);
  }
  assert.ok(maxX > target.x, `bez przestrzelenia (max ${maxX}) — to filtr 1. rzędu, nie pęd`);
  assert.ok(maxX < target.x + 0.15 * 0.5, `przestrzelenie ${maxX - target.x} > 15% skoku`);
});

test('zakręt: podążacz jedzie SZEROKO — średni promień większy niż promień celu', () => {
  // Sedno wymagania właściciela: bezwładność ma WYNOSIĆ na zewnątrz łuku.
  // Filtr 1. rzędu (low-pass) ścina zakręty do środka (promień < R) — pęd
  // układu 2. rzędu wynosi na zewnątrz (promień > R).
  const R = 1;
  const omega = 1.5;
  const state = primed(at(R, 1.5, 0));
  let sum = 0;
  let n = 0;
  for (let i = 0; i < 1200; i++) {
    const t = i / 60;
    inertiaStep(state, at(R * Math.cos(omega * t), 1.5, R * Math.sin(omega * t)), 1 / 60, 1);
    if (t > 10) {
      sum += Math.hypot(state.x, state.z);
      n++;
    }
  }
  const avg = sum / n;
  assert.ok(avg > R, `średni promień ${avg} <= ${R} — ścina do środka zamiast wynosić`);
  assert.ok(avg < R * 1.5, `średni promień ${avg} — wynosi za mocno`);
});

test('duży krok czasu nie eksploduje (substepping)', () => {
  const state = primed(at(0, 1.5, 0));
  const target = at(1, 1.5, 1);
  for (let i = 0; i < 40; i++) inertiaStep(state, target, 0.25, 1);
  assert.ok(Number.isFinite(state.x) && Number.isFinite(state.vx));
  assert.ok(Math.abs(state.x - target.x) < 0.01);
});

test('skok celu ponad SNAP_DISTANCE to teleport z wyzerowaną prędkością', () => {
  const state = primed(at(0, 1.5, 0));
  inertiaStep(state, at(0.4, 1.5, 0), 1 / 60, 1);
  assert.ok(state.vx !== 0);
  const far = at(0.4 + SNAP_DISTANCE + 0.1, 1.5, 0);
  inertiaStep(state, far, 1 / 60, 1);
  assert.equal(state.x, far.x);
  assert.equal(state.vx, 0);
});

test('snapInertia primuje stan na celu z zerową prędkością', () => {
  const state = snapInertia({}, at(2, 3, 4));
  assert.deepEqual(
    { x: state.x, y: state.y, z: state.z, vx: state.vx, vy: state.vy, vz: state.vz },
    { x: 2, y: 3, z: 4, vx: 0, vy: 0, vz: 0 },
  );
  assert.equal(state.primed, true);
});

test('siła 0 w inertiaStep = przepisanie celu (bajpas w ruchu)', () => {
  const state = primed(at(0, 1.5, 0));
  inertiaStep(state, at(0.3, 1.6, -0.2), 1 / 60, 0);
  assert.deepEqual([state.x, state.y, state.z], [0.3, 1.6, -0.2]);
  assert.deepEqual([state.vx, state.vy, state.vz], [0, 0, 0]);
});
