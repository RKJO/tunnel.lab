import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeTrackTicks, DENSE_THRESHOLD } from './trackTimeline.js';

function keyAt(t, extra = {}) {
  return { t, at: { x: 0, y: 1, z: 0 }, ...extra };
}

test('positions ticks proportionally across the clip duration', () => {
  const clip = { keys: [keyAt(0), keyAt(1), keyAt(4)] };
  const { ticks, dense, duration } = computeTrackTicks(clip);
  assert.equal(duration, 4);
  assert.equal(dense, false);
  assert.deepEqual(ticks.map((t) => t.pct), [0, 25, 100]);
  assert.deepEqual(ticks.map((t) => t.label), ['1', '2', '3']);
});

test('flags dense mode above the threshold', () => {
  const keys = Array.from({ length: DENSE_THRESHOLD + 1 }, (_, i) => keyAt(i));
  const clip = { keys };
  const { dense, ticks } = computeTrackTicks(clip);
  assert.equal(dense, true);
  assert.equal(ticks.length, DENSE_THRESHOLD + 1);
});

test('marks ticks that carry their own tune', () => {
  const clip = { keys: [keyAt(0), keyAt(1, { tune: { body: { pitch: 10 } } })] };
  const { ticks } = computeTrackTicks(clip);
  assert.equal(ticks[0].hasTune, false);
  assert.equal(ticks[1].hasTune, true);
});

test('single keyframe does not divide by zero', () => {
  const clip = { keys: [keyAt(2)] };
  const { ticks, dense } = computeTrackTicks(clip);
  assert.equal(dense, false);
  assert.equal(ticks[0].pct, 0);
});

test('closed clip reserves half the return span on each end', () => {
  const clip = { keys: [keyAt(0), keyAt(1), keyAt(2)], closed: true };
  const { ticks, duration, closeSpan } = computeTrackTicks(clip);
  // otwarty odcinek 0..2, meanSpan (2-0)/2=1, duration=2+1=3, closeSpan=1
  assert.equal(duration, 3);
  assert.equal(closeSpan, 1);
  // pct(t) = (t + 0.5) / 3 * 100
  assert.deepEqual(
    ticks.map((t) => Math.round(t.pct * 100) / 100),
    [16.67, 50, 83.33]
  );
});

test('open clip has no reserved margin', () => {
  const clip = { keys: [keyAt(0), keyAt(1), keyAt(4)], closed: false };
  const { closeSpan } = computeTrackTicks(clip);
  assert.equal(closeSpan, 0);
});
