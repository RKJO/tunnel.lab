import test from 'node:test';
import assert from 'node:assert/strict';
import { defineClip } from '../anim/clip.js';
import { clockBounds } from './clock.js';

const clip = (t0, t1) => defineClip({ id: 'k', waypoints: [
  { t: t0, at: { x: 0, y: 1, z: 0 } }, { t: t1, at: { x: 1, y: 1, z: 0 } }] });

test('zegar formacji liczy dt: P#2 startuje później i kończy później', () => {
  assert.deepEqual(clockBounds([{ clip: clip(0, 4), dt: 0 }, { clip: clip(0, 4), dt: 0.8 }]), { start: 0, duration: 4.8 });
  // Bez dt — jak dotąd.
  assert.deepEqual(clockBounds([{ clip: clip(1, 3) }]), { start: 1, duration: 2 });
  assert.deepEqual(clockBounds([]), { start: 0, duration: 0 });
});
