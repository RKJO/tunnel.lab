import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { carvesOf, describe, facesOf, facingAlong, readFacing } from './facing.mjs';
import { defineClip } from '../../src/anim/clip.js';
import { headingTo } from '../../src/anim/facing.js';
import { applyOverrides } from '../../src/poses/tunable.js';
import { headDownNeutral } from '../../src/poses/head-down/neutral.js';
import { sitNeutral } from '../../src/poses/sit/neutral.js';

const AXIS = { x: 0, z: 0 };
const by = new Map([headDownNeutral, sitNeutral].map((p) => [p.id, p]));
const poseOf = (id) => by.get(id);

/** A Track through these places `[x, z]`, a second apart, the chest at the axis (`in`), at the wall (`out`) or along. */
function track(pose, places) {
  const waypoints = places.map(([x, z, way = 'in'], t) => {
    const at = { x, y: 1.8, z };
    return { t, at, poseId: pose.id, heading: headingTo(pose, at, AXIS, { away: way === 'out' }) + (way === 'side' ? 90 : 0) };
  });
  return defineClip({ id: 'tor', label: 'Tor', waypoints, meta: { source: { video: 'film' } } });
}

test('facingAlong: twarzą do osi 1, do szyby -1, bokiem 0, głową w dół i w górę tak samo', () => {
  for (const pose of [headDownNeutral, sitNeutral]) {
    for (const [way, wanted] of [['in', 1], ['out', -1], ['side', 0]]) {
      const rows = facingAlong(track(pose, [[1.4, 0.2, way], [1.2, 0.7, way]]), poseOf, 1);
      assert.deepEqual(rows.map((r) => r.t), [0, 1]);
      for (const { inface } of rows) assert.ok(Math.abs(inface - wanted) < 0.06, `${pose.id} ${way}: ${inface}`);
    }
  }
});

test('facingAlong: liczy się klatka piersiowa po poprawkach waypointu, a nie sam kurs', () => {
  const clip = track(sitNeutral, [[1.4, 0], [1.4, 0.1]]);
  const twisted = { ...clip, waypoints: clip.waypoints.map((w) => ({ ...w, tune: { joints: { spineUpper: { twist: 45 }, spineMid: { twist: 45 } } } })) };
  assert.ok(Math.abs(facingAlong(twisted, poseOf, 1)[0].inface) < 0.1);
});

test('facingAlong: odległość od osi liczy się od środka tułowia, bo flyer pochyla się w carving', () => {
  const [{ radius }] = facingAlong(track(headDownNeutral, [[1.4, 0], [1.4, 0.1]]), poseOf, 1);
  assert.ok(Math.abs(radius - 1.4) < 0.1);
  // Lying with the head towards the axis, he is nearer it than his hips are.
  const lying = track(applyOverrides(sitNeutral, {}), [[1.4, 0], [1.4, 0.1]]);
  const lean = { ...lying, waypoints: lying.waypoints.map((w) => ({ ...w, tune: { body: { pitch: 80 } } })) };
  const leaning = facingAlong(lean, poseOf, 1)[0].radius;
  assert.ok(leaning < 1.2 && leaning > 1.05, `${leaning} m`);
});

/** Rows of a flight out of stretches `[from, to, radius, degrees round the axis a second, inface]`, ten a second. */
function flight(...stretches) {
  let way = 0;
  return stretches.flatMap(([from, to, radius, pace, inface]) => Array.from({ length: Math.round(10 * (to - from)) }, (_, k) => {
    way += (pace * Math.PI) / 1800;
    return { t: from + k / 10, x: radius * Math.cos(way), z: radius * Math.sin(way), radius, inface };
  }));
}
/** The same with the times rounded, for comparing. */
const carves = (...stretches) => carvesOf(flight(...stretches)).map(({ from, to, face }) => [Number(from.toFixed(1)), Number(to.toFixed(1)), face]);

test('carvesOf: przez środek zaczyna się następny carve, także gdy flyer ledwo zdążył skręcić', () => {
  assert.deepEqual(carves([0, 1, 1.4, 90, 1], [1, 1.2, 0.5, 90, -1], [1.2, 1.4, 0.2, 90, -1], [1.4, 1.6, 0.5, 90, -1], [1.6, 2.4, 1.2, -30, -1]), [
    [0, 1.2, 'inface'],
    [1.2, 2.3, 'outface'],
  ]);
});

test('carvesOf: minął środek i zawrócił w drugą stronę, więc to następny carve; minął i leci dalej, więc ten sam', () => {
  const before = [[0, 1.5, 1.2, 100, 1], [1.5, 1.8, 0.6, 100, 0], [1.8, 2, 0.42, 100, 0], [2, 2.3, 0.6, 100, 0]];
  assert.deepEqual(carves(...before, [2.3, 3.5, 1.2, -100, 1]), [[0, 1.8, 'inface'], [1.8, 3.4, 'inface']]);
  for (let from = 1; from < 2; from += 0.1) {
    const past = [[0, from, 1.2, 100, 1], [from, from + 0.3, 0.42, 100, 0], [from + 0.3, from + 1.5, 1.2, 100, 1]];
    assert.equal(carves(...past).length, 1, `minął środek po ${from} s`);
  }
  // Out of the middle he goes on the old way for a moment, and only then back.
  assert.deepEqual(carves(...before, [2.3, 2.5, 1, 60, 1], [2.5, 3.6, 1.2, -100, -1]).map((c) => c.slice(0, 2)), [[0, 1.8], [1.8, 3.5]]);
});

test('carvesOf: cofnięcie z dala od środka albo o mniej niż 60° to zachwianie, nie carve', () => {
  assert.equal(carves([0, 1.5, 1.2, 100, 1], [1.5, 1.8, 0.6, 0, 0], [1.8, 3, 1.2, -100, 1]).length, 1);
  assert.equal(carves([0, 1.5, 1.2, 100, 1], [1.5, 1.8, 0.42, 0, 0], [1.8, 2.4, 1.2, -100, 1]).length, 1);
  assert.equal(carves([0, 1.5, 1.2, 100, 1], [1.5, 1.8, 0.42, 0, 0], [1.8, 2.7, 1.2, -100, 1]).length, 2);
  // He passes the middle before he has gone any way round: there is nothing to turn back from.
  assert.equal(carves([0, 0.3, 1.2, 60, 1], [0.3, 0.6, 0.42, 0, 0], [0.6, 2, 1.2, 100, 1]).length, 1);
});

test('carvesOf: przy środku flyer się obraca, więc liczą się tylko szerokie miejsca; bokiem to ani in, ani out', () => {
  assert.deepEqual(carves([0, 0.5, 1, 60, 1], [0.5, 2.5, 0.6, 60, -1], [2.5, 3, 1, 60, 1]), [[0, 2.9, 'inface']]);
  assert.deepEqual(carves([0, 1, 1, 60, 0.3]), [[0, 0.9, 'bokiem']]);
  assert.deepEqual(carves([0, 1, 1, 60, -0.3]), [[0, 0.9, 'bokiem']]);
  assert.deepEqual(carves([0, 1, 0.5, 60, 1]), []);
});

test('carvesOf: po ostatnim carvie flyer odwraca się do drzwi, a carve zostaje taki, jak był lecony', () => {
  assert.deepEqual(carves([0, 1.5, 1.2, 100, 1], [1.5, 2.5, 1.4, 20, -1]), [[0, 2.4, 'inface']]);
});

test('facesOf: każdy Snake jest inface, tylko w Switching środkowy carve leci się outface', () => {
  assert.deepEqual(facesOf('S-4'), ['inface', 'outface', 'inface']);
  assert.deepEqual(facesOf('S-2'), ['inface', 'outface', 'inface']);
  for (const code of ['S-1', 'S-3', 'S-5', 'S-6', 'S-7', 'S-8']) assert.deepEqual(facesOf(code), ['inface', 'inface', 'inface']);
  assert.equal(facesOf('V-1'), null);
  assert.equal(facesOf(undefined), null);
});

test('describe: mówi, który carve leci inaczej niż figura', () => {
  const flown = (...faces) => faces.map((face, k) => ({ from: k, to: k + 1.25, face }));
  assert.equal(describe(flown('inface', 'outface', 'inface')), 'inface | outface | inface');
  assert.equal(describe(flown('inface', 'outface', 'inface'), 'S-4'), 'inface | outface | inface, jak w S-4');
  assert.equal(describe(flown('inface', 'inface', 'bokiem'), 'S-4'), 'inface | inface | bokiem; uwaga, S-4: w 2. carvie (1,0–2,3 s) ma być outface, w 3. carvie (2,0–3,3 s) ma być inface');
  assert.equal(describe(flown('inface', 'inface'), 'S-1'), 'inface | inface; uwaga, S-1 ma 3 carvy, a szkic 2');
  assert.equal(describe(flown('inface'), 'V-1'), 'inface');
  assert.equal(describe([], 'S-1'), 'bez carvów; uwaga, S-1 ma 3 carvy, a szkic 0');
});

test('readFacing: szkic z pliku, z kamerą filmu i w podanych Pozycjach', () => {
  const dir = mkdtempSync(join(tmpdir(), 'zwrot-'));
  try {
    const own = { ...sitNeutral, id: 'moja-pozycja' };
    const { waypoints, ...clip } = track(sitNeutral, [[1.4, 0], [0.7, 0.05], [-0.1, 0.05], [-0.9, 0.1, 'out'], [-1.3, 0.1, 'out']]);
    const file = join(dir, 'szkic.clips.json');
    writeFileSync(file, JSON.stringify([{ ...clip, waypoints: waypoints.map((w) => ({ ...w, poseId: own.id })), eye: [{ t: 0 }] }]));
    assert.equal(readFacing(file, undefined, [own]), 'inface | outface');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
