import test from 'node:test';
import assert from 'node:assert/strict';
import { pickFlyer } from './pick.mjs';

/** 26 Halpe points on a square around (cx, cy), hips (11, 12) at the centre, as detect.py writes them. */
function person(cx, cy, size = 100, score = 0.8) {
  const kps = Array.from({ length: 26 }, (_, k) => [cx - size / 2 + (size * k) / 25, cy - size / 2 + (size * k) / 25, score]);
  kps[11] = [cx, cy, score];
  kps[12] = [cx, cy, score];
  return { rot: 0, score, kps, z: Array(17).fill(0) };
}

/** Frames at 10 per second; each gets the persons from `at(n)`, the first one as today's chosen flyer. */
function film(n, at) {
  return Array.from({ length: n }, (_, k) => {
    const persons = at(k);
    const chosen = persons[0] ?? { rot: null, score: 0, kps: null };
    return { i: k * 3, t: k / 10, ...chosen, persons };
  });
}
const hipX = (f) => f.kps && f.kps[11][0];

test('no focus or one person: frames as they are', () => {
  const frames = film(10, (k) => [person(100 + 10 * k, 200)]);
  assert.equal(pickFlyer(frames, null), frames);
  assert.deepEqual(pickFlyer(frames, { t: 0.5, x: 150, y: 200 }), frames);
});

// A goes right along y=200, B goes left along y=500: their x cross at frame 10, 300 px apart.
const crossing = film(21, (k) => [person(100 + 40 * k, 200), person(900 - 40 * k, 500)]);

test('two people crossing at a distance: the clicked one is kept throughout', () => {
  const a = pickFlyer(crossing, { t: 0, x: 100, y: 200 });
  assert.deepEqual(a.map(hipX), crossing.map((_, k) => 100 + 40 * k));
  assert.deepEqual(a.map((f) => f.persons), crossing.map((f) => f.persons));
});

test('a click on the second person gives his track, forwards and backwards', () => {
  const b = pickFlyer(crossing, { t: 1.5, x: 300, y: 480 });
  assert.deepEqual(b.map(hipX), crossing.map((_, k) => 900 - 40 * k));
  assert.equal(b[0].kps, crossing[0].persons[1].kps);
});

test('hidden for a while, then found again near where he went out of sight', () => {
  // The flyer drifts right and is hidden (nobody, or only a coach far away) in frames 5-12; the coach stays at 900.
  const frames = film(20, (k) => [
    ...(k >= 5 && k <= 12 ? [] : [person(100 + 30 * k, 300)]),
    person(900, 700),
  ]);
  const out = pickFlyer(frames, { t: 0, x: 100, y: 300 });
  for (const k of [5, 8, 12]) {
    assert.deepEqual([out[k].kps, out[k].score, out[k].rot, 'z' in out[k]], [null, 0, null, false]);
  }
  assert.deepEqual(out.slice(13).map(hipX), out.slice(13).map((_, k) => 100 + 30 * (k + 13)));
  assert.equal(hipX(out[4]), 220);
});

test('a jump to someone far away in the next frame is refused', () => {
  const frames = film(3, (k) => (k === 1 ? [person(900, 700)] : [person(100, 100)]));
  const out = pickFlyer(frames, { t: 0, x: 100, y: 100 });
  assert.deepEqual(out.map(hipX), [100, null, 100]);
});

test('a click with nobody detected anywhere changes nothing', () => {
  const frames = film(5, () => []);
  assert.equal(pickFlyer(frames, { t: 0.2, x: 10, y: 10 }), frames);
});

test('old frames without persons are left untouched', () => {
  const old = [
    { i: 0, t: 0, rot: 0, score: 0.8, kps: person(100, 100).kps },
    { i: 3, t: 0.1, rot: null, score: 0, kps: null },
  ];
  assert.equal(pickFlyer(old, { t: 0, x: 100, y: 100 }), old);
  const mixed = [...old, ...film(2, () => [person(500, 500)]).map((f) => ({ ...f, i: f.i + 6, t: f.t + 0.2 }))];
  const out = pickFlyer(mixed, { t: 0.3, x: 500, y: 500 });
  assert.equal(out[0], old[0]);
  assert.equal(out[1], old[1]);
});
