import test from 'node:test';
import assert from 'node:assert/strict';
import { POSES } from '../poses/index.js';
import { defineClip, frontDeg } from './clip.js';
import { arrowsOf, faceText, rowsOf } from './direction.js';

const pose = (id) => POSES.find((p) => p.id === id);
const poseOf = (clip, i) => pose(clip.waypoints[i].poseId);

/** Tor po okręgu o promieniu `r`, z przodem Pozycji odchylonym o `off` stopni od kierunku na oś. */
function circle(id, { r = 1.3, off = 0, seconds = 2, n = 9 } = {}) {
  const waypoints = Array.from({ length: n }, (_, k) => {
    const a = (k / (n - 1)) * Math.PI;
    const at = { x: r * Math.cos(a), y: 1.6, z: r * Math.sin(a) };
    const toAxis = (Math.atan2(-at.x, -at.z) * 180) / Math.PI;
    return { t: (k / (n - 1)) * seconds, at, poseId: id, heading: toAxis - frontDeg(pose(id)) + off };
  });
  return defineClip({ id: 'okrag', waypoints });
}
const flown = (clip) => arrowsOf(rowsOf(clip, poseOf));
const texts = (rows) => [...new Set(rows.map(faceText))];

test('strzałka: stojący pokazuje klatką, do środka i do szyby, head up i head down', () => {
  assert.deepEqual(texts(flown(circle('head-down-neutral'))), ['HD inface']);
  assert.deepEqual(texts(flown(circle('head-down-neutral', { off: 180 }))), ['HD outface']);
  assert.deepEqual(texts(flown(circle('sit-neutral'))), ['HU inface']);
  assert.deepEqual(texts(flown(circle('sit-neutral', { off: 90 }))), ['HU bokiem']);
});

test('strzałka: leżącego pokazuje głowa, bo klatka patrzy w siatkę', () => {
  const rows = flown(circle('belly-neutral'));
  assert.ok(rows.every((r) => r.lying && r.reach > 0.9));
  assert.deepEqual(texts(rows), ['belly, do środka']);
  // Kontrola negatywna: klatka leżącego prawie nie ma kierunku na planie, więc sama by go nie pokazała.
  assert.ok(rows.every((r) => Math.sqrt(1 - r.belly ** 2) < 0.5));
  assert.deepEqual(texts(flown(circle('belly-neutral', { off: 180 }))), ['belly, do szyby']);
});

test('strzałka: obrót z head down do head up przez plecy zostaje przy klatce, dłuższe leżenie nie', () => {
  const at = { x: 1.3, y: 1.6, z: 0 };
  const turn = (lies) => {
    const rows = [];
    // 1 s head down, `lies` s na plecach, 1 s head up.
    for (let t = 0; t < 2 + lies; t += 0.05) {
      const up = t < 1 ? -1 : t < 1 + lies ? 0 : 1;
      rows.push({ t, ...at, radius: 1.3, up, belly: up ? 0 : -1, way: -Math.PI / 2, axis: Math.PI / 2 });
    }
    return arrowsOf(rows);
  };
  assert.ok(turn(0.4).every((r) => !r.lying));
  assert.ok(turn(2).some((r) => r.lying));
});

test('strzałka: tuż przy osi nie ma „do środka” ani „do szyby”', () => {
  assert.deepEqual(texts(flown(circle('head-down-neutral', { r: 0.02 }))), ['HD']);
  assert.deepEqual(texts(flown(circle('back-neutral', { r: 0.02 }))), ['back']);
});

test('wiersze: idą od pierwszego waypointu do ostatniego, a Tor bez Pozycji nie daje żadnego', () => {
  const clip = circle('sit-neutral', { seconds: 1 });
  const late = defineClip({ ...clip, waypoints: clip.waypoints.map((w) => ({ ...w, t: w.t + 3 })) });
  const rows = rowsOf(late, poseOf);
  assert.equal(rows.length, 21);
  assert.ok(Math.abs(rows[0].t - 3) < 1e-9 && Math.abs(rows.at(-1).t - 4) < 1e-6);
  assert.deepEqual(rowsOf(late, () => null), []);
});
