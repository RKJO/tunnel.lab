import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { POSES } from '../poses/index.js';
import { applyOverrides } from '../poses/tunable.js';
import { CHAMBER } from '../scene/dimensions.js';
import { makeRigBuffer, poseRig } from '../scene/rig.js';
import { clipDuration, defineClip, frontDeg, sampleClip } from './clip.js';
import { mirrorClip } from './sequence.js';
import { CLEAR, PATTERN, narrowest, patternLine, readSnake, referenceSnake, snakeFlight, snakeLine, snakeRoom, tightest, toPlan } from './reference.js';

const baseOf = (id) => POSES.find((p) => p.id === id);
const poseOf = (clip, i) => {
  const w = clip.waypoints[i];
  return w.tune ? applyOverrides(baseOf(w.poseId), w.tune) : baseOf(w.poseId);
};
const read = (clip) => readSnake(clip, { poseOf, baseOf });

/** Lot Snake'a po linii o promieniu `radius`, klatką do osi (`off` = 0) albo do szyby (180), `speed` m/s; `until` = część drogi. */
function flown({ id = 'head-down-neutral', radius = 1, off = 0, speed = 2.5, until = 1 } = {}) {
  const line = snakeLine(radius);
  const n = 60;
  const waypoints = Array.from({ length: n + 1 }, (_, k) => {
    const s = (k / n) * line.length * until;
    const { x, z } = line.at(s);
    const toAxis = (Math.atan2(-x, -z) * 180) / Math.PI;
    return { t: s / speed, at: { x, y: 1.6, z }, poseId: id, heading: toAxis - frontDeg(baseOf(id)) + off };
  });
  return defineClip({ id: 'lot', waypoints, meta: { source: { video: 'film', code: 'S-1', labels: [id], t: [3, 9] } } });
}

/** Najdalszy staw od osi tunelu w całym Torze. */
function reach(clip) {
  const rig = makeRigBuffer();
  const p = new THREE.Vector3();
  let far = 0;
  for (let t = 0; t <= clipDuration(clip); t += 0.02) {
    const { pose, orientation, at } = sampleClip(clip, t, null, { poseOf });
    poseRig(pose, rig, { applyBodyOrientation: false });
    for (const [name, v] of Object.entries(rig.position)) {
      if (name === 'gaze' || name === 'root') continue;
      p.copy(v).applyQuaternion(orientation);
      far = Math.max(far, Math.hypot(p.x + at.x, p.z + at.z));
    }
  }
  return far;
}

test('linia: sześć przecięć Sideline i trzy Centreline, równa długość, bez skoku i nigdy szerzej niż promień', () => {
  for (const radius of [1.35, 1, 0.6]) {
    const line = snakeLine(radius);
    const step = line.length / 4000;
    const points = Array.from({ length: 4001 }, (_, k) => line.at(k * step));
    const crossed = (axis) => points.map((p) => Math.sign(Math.round(toPlan(p)[axis] * 1e6))).filter(Boolean).filter((side, k, all) => k && side !== all[k - 1]).length;
    assert.deepEqual([crossed(1), crossed(0)], [6, 3]);
    const steps = points.slice(1).map((p, k) => Math.hypot(p.x - points[k].x, p.z - points[k].z));
    assert.ok(Math.max(...steps) < step * 1.001 && Math.min(...steps) > step * 0.98, `${radius}: krok ${Math.min(...steps) / step}–${Math.max(...steps) / step}`);
    assert.ok(Math.max(...points.map((p) => Math.hypot(p.x, p.z))) < radius + 1e-9);
    // Start Sideline na stronę drzwi, środek, druga Sideline, Centreline po stronie drzwi, Start Sideline, środek, druga Sideline.
    const places = line.marks.map((s) => toPlan(line.at(s)).map((v) => Math.round((v / radius) * 100) / 100 + 0));
    assert.deepEqual(places, [[1, 0], [0, 0], [-1, 0], [0, 1], [1, 0], [0, 0], [-1, 0]]);
    assert.ok(toPlan(line.at(line.marks[0] + 0.1))[1] > 0);
  }
});

test('Snake w Torze: metry i sekundy od pierwszej do ostatniej linii; lustro, krąg i kawałek Snake\'a to nie Snake', () => {
  const clip = flown({ radius: 1, speed: 2.5 });
  const { marks } = snakeLine(1);
  const { way, seconds } = snakeFlight(clip);
  assert.ok(Math.abs(way - (marks[6] - marks[0])) < 0.1);
  assert.ok(Math.abs(seconds - way / 2.5) < 0.05);

  assert.equal(snakeFlight(mirrorClip(clip)), null);
  assert.equal(snakeFlight(flown({ until: 0.5 })), null);
  const circle = Array.from({ length: 24 }, (_, k) => ({ t: k * 0.3, at: { x: Math.cos(k / 3), y: 1.5, z: Math.sin(k / 3) }, poseId: 'sit-neutral' }));
  assert.equal(snakeFlight(defineClip({ id: 'krag', waypoints: circle })), null);
  assert.equal(read(defineClip({ id: 'krag', waypoints: circle })), null);
});

test('jeden wzorzec: ta sama droga, wysokość i czas, jakkolwiek i jakkolwiek szybko flyer leciał', () => {
  const flights = [['head-down-neutral', 0, 0.9, 2.5], ['head-down-neutral', 180, 1.1, 1.8], ['sit-neutral', 0, 1, 3]];
  const made = flights.map(([id, off, radius, speed]) => referenceSnake(read(flown({ id, off, radius, speed }))));
  const way = ({ waypoints }) => waypoints.map(({ t, at }) => ({ t, at }));
  for (const { clip, way: metres, seconds } of made) {
    assert.deepEqual(way(clip), way(patternLine()));
    assert.ok(Math.abs(seconds - PATTERN.seconds) < 1e-9);
    const measured = snakeFlight(clip);
    assert.ok(Math.abs(measured.way / metres - 1) < 0.02 && Math.abs(measured.seconds / seconds - 1) < 0.02, JSON.stringify(measured));
    assert.ok(reach(clip) < CHAMBER.radius);
    assert.ok(snakeRoom(clip, poseOf).every((p) => p.room > 0));
  }
});

test('wzorzec: ułożenie ciała i zwrot do osi zostają', () => {
  for (const off of [0, 180]) {
    const made = referenceSnake(read(flown({ off, radius: 0.9 })));
    const chest = new THREE.Vector3();
    for (let t = 0; t <= clipDuration(made.clip); t += 0.05) {
      const { orientation, at, pose } = sampleClip(made.clip, t, null, { poseOf });
      const r = Math.hypot(at.x, at.z);
      if (r < 0.9) continue; // przy środku flyer właśnie się obraca
      const rig = poseRig(pose, makeRigBuffer(), { applyBodyOrientation: false });
      chest.set(0, 0, 1).applyQuaternion(orientation.clone().multiply(rig.quaternion.spineC)).setY(0).normalize();
      const inface = -(at.x * chest.x + at.z * chest.z) / r;
      assert.ok(off ? inface < -0.8 : inface > 0.8, `${off}: ${t.toFixed(2)} s, ${inface.toFixed(2)}`);
    }
    assert.ok(made.clip.waypoints.every((w) => w.poseId === 'head-down-neutral' && !w.tune?.joints));
  }
});

test('wzorzec: węziej to krótsza droga i krótszy czas przy tej samej prędkości, a za wąsko to bust', () => {
  const snake = read(flown({ radius: 0.9 }));
  const [wide, less] = [1, 0.7].map((width) => referenceSnake(snake, { width }));
  assert.ok(Math.abs(less.radius / wide.radius - 0.7) < 1e-9);
  assert.ok(less.way < wide.way * 0.75 && less.seconds < wide.seconds * 0.75);
  assert.ok(tightest(wide.clip, poseOf).room > tightest(less.clip, poseOf).room + 0.15);
  const bust = tightest(referenceSnake(snake, { width: 0.35 }).clip, poseOf);
  assert.ok(bust.room < 0 && bust.line === 'Sideline' && /^róg/.test(bust.part), JSON.stringify(bust));
});

test('wzorzec: brak filmu w pochodzeniu, a figura zostaje', () => {
  const { clip } = referenceSnake(read(flown()));
  assert.deepEqual(clip.meta, { source: { code: 'S-1', labels: ['head-down-neutral'], pattern: 1 } });
});

test('wzorzec: film ucięty przed ostatnią linią dostaje koniec z pierwszego carvingu', () => {
  const { length, marks } = snakeLine(1);
  // Koniec w ostatnim rogu, 0,4 m przed linią.
  const clip = flown({ until: (marks[6] - 0.4) / length });
  const made = referenceSnake(read(clip));
  assert.ok(snakeFlight(made.clip));
  assert.ok(snakeRoom(made.clip, poseOf).every((p) => p.room > 0));
});

test('przecięcia: każda część figury ma swoją nazwę, po kolei', () => {
  const parts = snakeRoom(referenceSnake(read(flown())).clip, poseOf);
  assert.deepEqual(parts.map((p) => `${p.line}: ${p.part}`), [
    'Sideline: przed startem', 'Sideline: róg 1', 'Sideline: róg 2', 'Sideline: łuk przy drzwiach', 'Sideline: róg 3', 'Sideline: róg 4', 'Sideline: za ostatnią linią',
    'Centreline: przed środkiem', 'Centreline: po pierwszym przejściu', 'Centreline: łuk przy drzwiach', 'Centreline: po drugim przejściu',
  ]);
});

test('najwęższa linia bez busta: ma zapas, a o włos węższa już nie; rogi leżą między przecięciami linii', () => {
  const snake = read(flown({ off: 180 }));
  const width = narrowest(snake, poseOf);
  assert.ok(width < 1);
  const room = (w) => tightest(referenceSnake(snake, { width: w }).clip, poseOf).room;
  assert.ok(room(width) >= CLEAR && room(width - 0.01) < CLEAR);
  const { marks, turns } = referenceSnake(snake, { width });
  const between = [[0, 1], [1, 2], [4, 5], [5, 6]];
  turns.forEach(([from, to], i) => assert.ok(marks[between[i][0]] <= from && from < to && to <= marks[between[i][1]]));
});
