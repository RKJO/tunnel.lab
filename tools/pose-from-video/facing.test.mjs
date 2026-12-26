import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as THREE from 'three';
import { askedOf, carvesOf, describe, facingAlong, facingOfPoints, figureIn, figureSpan, passesOf, piecesOf, readFacing } from './facing.mjs';
import { rowOf } from '../../src/anim/direction.js';
import { defineClip } from '../../src/anim/clip.js';
import { headingTo } from '../../src/anim/facing.js';
import { CODES } from '../../src/anim/pool.js';
import { applyOverrides } from '../../src/poses/tunable.js';
import { headDownNeutral } from '../../src/poses/head-down/neutral.js';
import { sitNeutral } from '../../src/poses/sit/neutral.js';
import { COMPETITION } from '../../src/scene/dimensions.js';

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
      for (const { up, y } of rows) assert.ok(Math.abs(up - (pose === sitNeutral ? 1 : -1)) < 0.1 && Math.abs(y - 1.8) < 0.4, `${pose.id}: ${up}, ${y} m`);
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

/** Rows of a flight out of stretches `[from, to, radius, degrees round the axis a second, inface, up, height]`, ten a second. */
function flight(...stretches) {
  let way = 0;
  return stretches.flatMap(([from, to, radius, pace, inface, up = -1, y = 1.5]) => Array.from({ length: Math.round(10 * (to - from)) }, (_, k) => {
    way += (pace * Math.PI) / 1800;
    return { t: from + k / 10, x: radius * Math.cos(way), y, z: radius * Math.sin(way), radius, inface, up };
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

test('carvesOf: głową w dół, w górę albo ani tak, ani tak, liczone z większości carve’u', () => {
  assert.deepEqual(carvesOf(flight([0, 1, 1, 60, 1, -1], [1, 1.3, 1, 60, 1, 0.9])).map((c) => c.head), ['HD']);
  assert.deepEqual(carvesOf(flight([0, 1, 1, 60, 1, 0.7])).map((c) => c.head), ['HU']);
  assert.deepEqual(carvesOf(flight([0, 1, 1, 60, 1, 0.2])).map((c) => c.head), [null]);
  assert.deepEqual(piecesOf(flight([0, 1, 1, 60, -1, 0.7])).map((p) => p.text), ['HU outface']);
});

test('carvesOf: dalej w tę samą stronę, ale drugą stroną do góry, to następny carve, a przelotne przechylenie nie', () => {
  const texts = (...flown) => carvesOf(flight(...flown)).map((c) => c.text);
  assert.deepEqual(texts([0, 1.5, 1.2, 120, 1, -0.9], [1.5, 1.8, 1, 120, 0, 0], [1.8, 3.3, 1.2, 120, -1, 0.9]), ['HD inface', 'HU outface']); // Mixed Circles
  assert.deepEqual(texts([0, 1.5, 1.2, 120, 1, -0.9], [1.5, 1.8, 1.2, 120, 1, 0.9], [1.8, 3.3, 1.2, 120, 1, -0.9]), ['HD inface']);
  assert.deepEqual(texts([0, 1.5, 1.2, 120, 1, -0.9], [1.5, 3, 1.2, 120, -1, -0.9]).length, 1); // turned round in one carve he was misread, not flying another
});

test('facingOfPoints: z barków i bioder w przestrzeni to samo, co ze szkicu', () => {
  const shoulders = [[1.2, 2.2, 0.2, 0.9], [1.2, 2.2, -0.2, 0.9]]; // head up, his left towards +z, so he looks at the axis
  const points = Array(26).fill(null);
  [points[5], points[6], points[11], points[12]] = [...shoulders, [1.2, 1.7, 0.1, 0.9], [1.2, 1.7, -0.1, 0.9]];
  const back = [...points];
  [back[5], back[6]] = [points[6], points[5]];
  const [front, away] = facingOfPoints([{ t: 1, points }, { t: 2 }, { t: 3, points: points.with(11, null) }, { t: 4, points: back }]);
  assert.deepEqual([front.t, front.inface, front.up, front.radius, away.t, away.inface].map((v) => Number(v.toFixed(6))), [1, 1, 1, 1.2, 4, -1]);
  assert.ok(Math.abs(front.y - 1.95) < 1e-9);
});

/**
 * Rows of a flight round the Ring, twenty a second: every pass takes a second. Over it `[head, pirouette]`, under it `[head he
 * comes out with, 'belly' or 'back']` or 'loop'; `across` = he flies over it to the other side of the Centreline's plane.
 */
function orbits(passes, { across = false } = {}) {
  const at = COMPETITION.startSidelineAngle;
  const [side, along] = [new THREE.Vector3(Math.cos(at), 0, Math.sin(at)), new THREE.Vector3(-Math.sin(at), 0, Math.cos(at))];
  const body = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.atan2(along.x, along.z), 0)); // head up, flying along
  const turn = (axis, degrees) => body.premultiply(new THREE.Quaternion().setFromAxisAngle(axis, THREE.MathUtils.degToRad(degrees)));
  const vector = (x, y, z) => new THREE.Vector3(x, y, z).applyQuaternion(body);
  turn(side, 180); // he comes head down
  let half = 1;
  return passes.flatMap((pass, n) => {
    const over = n % 2 === 0;
    const head = vector(0, 1, 0).y > 0 ? 'HU' : 'HD';
    const chest = vector(0, 0, 1);
    // About this line he falls on his chest, the other way on his back, whichever way up he is.
    const axis = new THREE.Vector3(0, 1, 0).cross(chest).normalize();
    const [total, about] = over
      ? [pass[1] ?? 0, new THREE.Vector3(0, 1, 0)]
      : [pass === 'loop' ? 360 : pass[0] === head ? 0 : pass[1] === 'belly' ? 180 : -180, axis];
    const start = half;
    if (over && across) half = -half;
    return Array.from({ length: 20 }, (_, k) => {
      turn(about, total / 20);
      const way = Math.PI * (k + 1) / 21;
      const middle = side.clone().multiplyScalar(1.1 * (over && across ? start * Math.cos(way) : half)).addScaledVector(along, (over ? -1 : 1) * 0.8 * Math.cos(way));
      middle.y = COMPETITION.ring.height + (over ? 1 : -1) * 0.9 * Math.sin(way);
      return rowOf(n + k / 20, middle, vector(0, 1, 0), vector(0, 0, 1));
    });
  });
}
const FLOWN = {
  'V-1': [[['HD'], ['HU', 'belly'], ['HU'], ['HD', 'back']]], 'V-2': [[['HD'], 'loop', ['HD'], 'loop'], { across: true }],
  'V-3': [[['HD', 180], ['HU', 'back'], ['HU', 180], ['HD', 'back']]], 'V-4': [[['HD'], 'loop', ['HD', 360], 'loop']],
  'V-5': [[['HD'], ['HU', 'belly'], ['HU', 360], ['HD', 'back']]], 'V-6': [[['HD', 180], ['HU', 'back'], ['HU', -180], ['HD', 'back']], { across: true }],
  'V-7': [[['HD'], 'loop', ['HD'], 'loop']], 'V-8': [[['HD'], ['HU', 'belly'], ['HU'], ['HD', 'back']], { across: true }],
};

test('passesOf: nad Ringiem piruet, pod nim obrót przez brzuch, plecy albo pętla', () => {
  assert.deepEqual(passesOf(orbits(...FLOWN['V-1'])).map((p) => p.text), ['nad HD', 'pod brzuchem do HU', 'nad HU', 'pod plecami do HD']);
  assert.deepEqual(passesOf(orbits([['HD', 180], ['HU', 'back'], ['HU', -360], 'loop'])).map((p) => p.text), ['nad HD 180', 'pod plecami do HU', 'nad HU 360', 'pod pętlą']);
  assert.deepEqual(passesOf(orbits([['HD'], ['HD', 'back']])).map((p) => p.text), ['nad HD', 'pod HD']);
  assert.deepEqual(passesOf(orbits(...FLOWN['V-2'])).map((p) => p.through), [true, false, true, false]);
  assert.deepEqual(passesOf(orbits(...FLOWN['V-7'])).map((p) => p.through), [false, false, false, false]);
  // Leaning a hand's breadth over the Centreline is not crossing it.
  const at = COMPETITION.startSidelineAngle;
  const nearer = orbits(...FLOWN['V-7']).map((r) => ({ ...r, x: r.x - 1.0 * Math.cos(at) - 0.25 * Math.cos(at) * (r.y > 2 ? 1 : 0), z: r.z - 1.0 * Math.sin(at) - 0.25 * Math.sin(at) * (r.y > 2 ? 1 : 0) }));
  assert.deepEqual(passesOf(nearer).map((p) => p.through), [false, false, false, false]);
});

test('passesOf: krótkie wychylenie ponad wysokość Ringu to nie przelot', () => {
  const rows = orbits([['HD'], ['HU', 'belly']]);
  const wobble = rows.map((r, k) => (k >= 28 && k < 32 ? { ...r, y: COMPETITION.ring.height + 0.3 } : r));
  assert.deepEqual(passesOf(wobble).map((p) => p.text), ['nad HD', 'pod brzuchem do HU']);
});

test('każdy Vertical pasuje do siebie, a do innego tylko ten, który leci się tak samo', () => {
  for (const [code, flown] of Object.entries(FLOWN)) {
    const pieces = piecesOf(orbits(...flown), code);
    for (const other of Object.keys(FLOWN)) {
      const { wrong } = figureIn(pieces, other);
      assert.equal(wrong.length === 0, other === code, `${code} jako ${other}: ${pieces.map((p) => p.text)}, źle ${wrong}`);
    }
  }
});

test('askedOf: każda figura Solo Speed ma swój wzór, przejścia nie', () => {
  for (const [code, { group }] of Object.entries(CODES)) assert.equal(Boolean(askedOf(code)), ['snake', 'vertical', 'mixer'].includes(group), code);
  assert.deepEqual(askedOf('S-4'), ['HU inface', 'HU outface', 'HU inface']);
  assert.deepEqual(askedOf('S-5'), ['HD inface', 'HU inface', 'HD inface']);
  assert.deepEqual(askedOf('M-7'), ['HD inface', 'HU inface', 'HU outface']);
  for (const [code, { head, name }] of Object.entries(CODES)) {
    if (!head) continue;
    assert.ok(askedOf(code)[0].startsWith(head) && askedOf(code)[2] === askedOf(code)[0], code);
    assert.equal(askedOf(code)[1].endsWith('outface'), name.includes('Switching'), code);
    assert.equal(askedOf(code)[1].startsWith(head), !name.includes('Mixed'), code);
  }
});

const said = (...texts) => texts.map((text, k) => ({ from: k, to: k + 1.25, text }));

test('figureIn: figura może leżeć w środku lotu, a lot krótszy od niej jej nie ma', () => {
  const flown = said('HU inface', 'HD inface', 'HD outface', 'HD inface', 'HD outface');
  assert.deepEqual(figureIn(flown, 'S-2'), { first: 1, wrong: [], from: 1, to: 4.25 });
  assert.deepEqual(figureIn(said('HD inface', 'HD inface', 'HD inface'), 'S-2').wrong, [1]);
  assert.equal(figureIn(said('HD inface', 'HD inface'), 'S-1'), null);
  assert.equal(figureIn(flown, 'ENT'), null);
});

// From the door (54° round the axis) the other way than the carve goes, three carves, up to the ceiling and down to the door on his feet.
const snakeFromDoor = flight(
  [0, 0.5, 1.6, 100, 0.5, 0.9], [0.5, 2, 1.1, -140, 1], [2, 2.2, 0.1, 0, 0], [2.2, 4, 1.1, 140, 1], [4, 4.2, 0.1, 0, 0],
  [4.2, 5.8, 1.1, -140, 1], [5.8, 6.6, 1.1, -100, 1, -1, 2.9], [6.6, 9, 1.3, -60, -0.9, 0.95],
);

test('figureSpan: sama figura, bez drogi od drzwi i do drzwi', () => {
  const { from, to } = figureSpan(snakeFromDoor, 'S-1');
  assert.ok(Math.abs(from - 0.2) < 0.11 && Math.abs(to - 6.2) < 0.11, `${from}–${to} s`);
  assert.equal(figureSpan(snakeFromDoor, 'S-2'), null); // not flown as the rules ask: the whole flight is left
  assert.match(describe(piecesOf(snakeFromDoor, 'S-1'), 'S-1'), /jak w S-1 \(0,4–5,8 s\)$/);
  // Long at the door and turned to it, he makes the whole first carve look sideways; it is judged from where he begins it.
  const late = flight([0, 2.4, 1.6, 40, -0.6, 0.9], [2.4, 4, 1.1, -140, 1, 0.9], [4, 4.2, 0.1, 0, 0, 0.9], [4.2, 6, 1.1, 140, 1, 0.9], [6, 6.2, 0.1, 0, 0, 0.9], [6.2, 7.8, 1.1, -140, 1, 0.9]);
  assert.notEqual(piecesOf(late, 'S-3')[0].text, 'HU inface');
  assert.ok(Math.abs(figureSpan(late, 'S-3').from - 2.1) < 0.11);
  assert.match(describe(piecesOf(late, 'S-3'), 'S-3'), /^HU inface \| HU inface \| HU inface, jak w S-3/); // and is called so
});

test('figureSpan: carve Snake’a, który mija środek i leci dalej w tę samą stronę, to nadal jeden carve', () => {
  const rows = flight([0, 1.5, 1.1, 140, 1], [1.5, 1.7, 0.1, 0, 0], [1.7, 3.2, 1.1, -140, 1], [3.2, 3.4, 0.1, 0, 0], [3.4, 4.2, 1.1, 140, 1], [4.2, 4.4, 0.2, 0, 0], [4.4, 5.4, 1.1, 140, 1]);
  assert.deepEqual([carvesOf(rows).length, piecesOf(rows, 'S-1').length], [4, 3]);
  assert.ok(figureSpan(rows, 'S-1').to > 5.2);
});

test('figureSpan: ostatni carve, zaczęty blisko osi, kończy się tam, gdzie flyer się odwraca', () => {
  const rows = flight(
    [0, 1.5, 1.1, 140, 1], [1.5, 1.7, 0.1, 0, 0], [1.7, 3.2, 1.1, -140, 1], [3.2, 3.4, 0.1, 0, 0],
    [3.4, 4.4, 0.6, 140, 0.2], [4.4, 4.8, 1.1, 140, 1], [4.8, 5.4, 1.1, 60, -1], [5.4, 7, 1.2, 100, 1], // and round once more
  );
  const { to } = figureSpan(rows, 'S-1');
  assert.ok(Math.abs(to - 5.2) < 0.11, `${to} s`);
  // Flown the right way for no more than a moment, it is another carve, however far he came by the axis.
  const turned = rows.filter((r) => r.t < 5.35).map((r) => (r.t > 4.55 ? { ...r, inface: -1 } : r));
  assert.deepEqual(figureIn(piecesOf(turned, 'S-1'), 'S-1').wrong, [2]);
});

test('figureSpan: Vertical kończy się głową w dół pod Ringiem, a nie przy drzwiach', () => {
  const rows = orbits(...FLOWN['V-1']);
  const last = rows.at(-1);
  const stands = Array.from({ length: 30 }, (_, k) => ({ ...last, t: last.t + (k + 1) / 20, y: 1.2, up: k < 10 ? last.up : 1 }));
  const { from, to } = figureSpan([...rows, ...stands], 'V-1');
  assert.ok(from === 0 && to > 4 && to < 5, `${from}–${to} s`);
  assert.match(describe(piecesOf([...rows, ...stands], 'V-1'), 'V-1'), /jak w V-1$/);
});

test('describe: mówi, który kawałek leci inaczej niż figura i gdzie ona jest w locie', () => {
  const snake = said('HU inface', 'HU outface', 'HU inface');
  assert.equal(describe(snake), 'HU inface | HU outface | HU inface');
  assert.equal(describe(snake, 'S-4'), 'HU inface | HU outface | HU inface, jak w S-4');
  assert.equal(describe([...snake, ...said('HD outface').map((p) => ({ ...p, from: 4, to: 5 }))], 'S-4'), 'HU inface | HU outface | HU inface | HD outface, jak w S-4 (0,0–3,3 s)');
  assert.equal(describe(said('HU inface', 'HU inface', 'HU bokiem'), 'S-4'), 'HU inface | HU inface | HU bokiem; uwaga, S-4: 1,0–2,3 s ma być HU outface, 2,0–3,3 s ma być HU inface');
  assert.equal(describe(said('HD inface'), 'S-1'), 'HD inface; uwaga, S-1 to HD inface | HD inface | HD inface, a szkic ma mniej');
  assert.equal(describe([], 'S-3'), 'bez carvów; uwaga, S-3 to HU inface | HU inface | HU inface, a szkic ma mniej');
  assert.equal(describe([], 'V-1').split(';')[0], 'bez przelotów nad Ringiem i pod nim');
  assert.equal(describe(said('HD inface'), 'ENT'), 'HD inface');
  assert.match(describe(piecesOf(orbits(...FLOWN['V-7']), 'V-2'), 'V-2'), /uwaga, V-2: 0,0–1,0 s ma być nad HD przez Centreline/);
  assert.match(describe(piecesOf(orbits(...FLOWN['V-8']), 'V-1'), 'V-1'), /ma być nad HD bez przejścia przez Centreline/);
});

test('readFacing: szkic z pliku, z kamerą filmu i w podanych Pozycjach', () => {
  const dir = mkdtempSync(join(tmpdir(), 'zwrot-'));
  try {
    const own = { ...sitNeutral, id: 'moja-pozycja' };
    const { waypoints, ...clip } = track(sitNeutral, [[1.4, 0], [0.7, 0.05], [-0.1, 0.05], [-0.9, 0.1, 'out'], [-1.3, 0.1, 'out']]);
    const file = join(dir, 'szkic.clips.json');
    writeFileSync(file, JSON.stringify([{ ...clip, waypoints: waypoints.map((w) => ({ ...w, poseId: own.id })), eye: [{ t: 0 }] }]));
    assert.equal(readFacing(file, undefined, [own]), 'HU inface | HU outface');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
