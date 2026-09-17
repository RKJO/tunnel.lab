import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeTrackTicks, VISIBLE_WAYPOINTS } from './trackTimeline.js';

function waypointAt(t, extra = {}) {
  return { t, at: { x: 0, y: 1, z: 0 }, ...extra };
}

test('positions ticks proportionally across the clip duration', () => {
  const clip = { waypoints: [waypointAt(0), waypointAt(1), waypointAt(4)] };
  const { ticks, widthPct, duration } = computeTrackTicks(clip);
  assert.equal(duration, 4);
  // Trzy waypointy mieszczą się w oknie, więc pasek nie rośnie.
  assert.equal(widthPct, 100);
  assert.deepEqual(ticks.map((t) => t.pct), [0, 25, 100]);
  assert.deepEqual(ticks.map((t) => t.label), ['1', '2', '3']);
});

test('strip grows past the window instead of dropping ticks', () => {
  const waypoints = Array.from({ length: VISIBLE_WAYPOINTS * 2 }, (_, i) => waypointAt(i));
  const { widthPct, ticks } = computeTrackTicks({ waypoints });
  // Dwa razy więcej waypointów niż mieści okno -> dwa razy szerszy pasek,
  // a KAŻDY zostaje znacznikiem: nic się nie chowa za trybem gęstym.
  assert.equal(widthPct, 200);
  assert.equal(ticks.length, VISIBLE_WAYPOINTS * 2);
});

test('exactly a full window still fits without scrolling', () => {
  const waypoints = Array.from({ length: VISIBLE_WAYPOINTS }, (_, i) => waypointAt(i));
  assert.equal(computeTrackTicks({ waypoints }).widthPct, 100);
});

test('marks ticks that carry their own tune', () => {
  const clip = { waypoints: [waypointAt(0), waypointAt(1, { tune: { body: { pitch: 10 } } })] };
  const { ticks } = computeTrackTicks(clip);
  assert.equal(ticks[0].hasTune, false);
  assert.equal(ticks[1].hasTune, true);
});

test('single waypoint does not divide by zero', () => {
  const clip = { waypoints: [waypointAt(2)] };
  const { ticks, widthPct } = computeTrackTicks(clip);
  assert.equal(widthPct, 100);
  assert.equal(ticks[0].pct, 0);
});

test('closed clip reserves half the return span on each end', () => {
  const clip = { waypoints: [waypointAt(0), waypointAt(1), waypointAt(2)], closed: true };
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
  const clip = { waypoints: [waypointAt(0), waypointAt(1), waypointAt(4)], closed: false };
  const { closeSpan } = computeTrackTicks(clip);
  assert.equal(closeSpan, 0);
});
