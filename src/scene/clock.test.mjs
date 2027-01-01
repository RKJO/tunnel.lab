import test from 'node:test';
import assert from 'node:assert/strict';
import { defineClip } from '../anim/clip.js';
import { clockBounds, stepClock } from './clock.js';

const clip = (t0, t1) => defineClip({ id: 'k', waypoints: [
  { t: t0, at: { x: 0, y: 1, z: 0 } }, { t: t1, at: { x: 1, y: 1, z: 0 } }] });

test('zegar formacji liczy dt: P#2 startuje później i kończy później', () => {
  assert.deepEqual(clockBounds([{ clip: clip(0, 4), dt: 0 }, { clip: clip(0, 4), dt: 0.8 }]), { start: 0, duration: 4.8 });
  // Bez dt — jak dotąd.
  assert.deepEqual(clockBounds([{ clip: clip(1, 3) }]), { start: 1, duration: 2 });
  assert.deepEqual(clockBounds([]), { start: 0, duration: 0 });
});

test('lot staje na klatce z rysunkiem, także po przejściu pętli, i rusza z niej dalej', () => {
  const at = { start: 0, duration: 4, loop: true, stops: [0, 1, 2], step: 0.3 };
  assert.deepEqual(stepClock({ ...at, time: 0.8 }), { time: 1, hold: true });
  assert.deepEqual(stepClock({ ...at, time: 1 }), { time: 1.3 });
  assert.deepEqual(stepClock({ ...at, time: 3.9 }), { time: 0, hold: true });
  assert.deepEqual(stepClock({ ...at, time: 3.9, loop: false }), { time: 4, end: true });
  assert.deepEqual(stepClock({ ...at, time: 3.5, stops: [] }), { time: 3.8 });
  assert.ok(Math.abs(stepClock({ ...at, time: 3.9, stops: [] }).time - 0.2) < 1e-9);
});
