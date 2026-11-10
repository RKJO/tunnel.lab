import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { KEYPOINT_JOINTS, rigPoints, fitSequence, median } from './fit.mjs';
import { flightPath, waypointAt, withoutStrays } from './path.mjs';
import { backNeutral } from '../../src/poses/back/neutral.js';
import { FILM_CAMERA, FLIGHT_ORIGIN } from '../../src/scene/dimensions.js';

const UP = new THREE.Vector3(0, 1, 0);
const { degToRad: rad, radToDeg: deg } = THREE.MathUtils;
const about = (axis, degrees) => new THREE.Quaternion().setFromAxisAngle(axis, rad(degrees));
const headingOf = (turn) => deg(2 * Math.atan2(turn.y, turn.w));
const apart = (a, b) => Math.abs(((((a - b) % 360) + 540) % 360) - 180);

test('flightPath: przesunięcie w kadrze i rozmiar sylwetki dają metry w komorze, obrót kamery daje kurs', () => {
  const camera = (over) => ({ camera: { rx: 0, ry: 0, rz: 0, s: 200, tx: 500, ty: 400, ...over } });
  // The camera stands on +X: its right is -Z. Most frames sit in the middle, so the medians are theirs.
  const frames = [camera(), camera({ tx: 600 }), camera({ ty: 300 }), camera({ s: 250 }), camera({ ry: 0.5 }), camera(), camera(), camera(), camera()];
  const [middle, right, up, near, turned] = flightPath(frames, { angle: 0, distance: 4 });
  const close = (v, want) => assert.ok(v.distanceTo(new THREE.Vector3(...want)) < 0.02, `${v.toArray()} != ${want}`);
  close(middle.at, [0, FLIGHT_ORIGIN.y, 0]);
  close(right.at, [0, FLIGHT_ORIGIN.y, -0.5]);
  close(up.at, [0, FLIGHT_ORIGIN.y + 0.5, 0]);
  close(near.at, [0.8, FLIGHT_ORIGIN.y, 0]);
  // A fit with no rotation has the pose's +Z pointing at the camera; on +X that is a quarter turn about the vertical.
  assert.ok(apart(headingOf(middle.turn), 90) < 2, `${headingOf(middle.turn)}`);
  assert.ok(apart(headingOf(turned.turn) - headingOf(middle.turn), deg(0.5)) < 1);
});

test('flightPath: lot przez całą wysokość komory idzie w górę, zamiast schodzić pod siatkę', () => {
  const frames = Array.from({ length: 21 }, (_, k) => ({ camera: { rx: 0, ry: 0, rz: 0, s: 100, tx: 0, ty: 20 * k } }));
  const heights = flightPath(frames).map((p) => p.at.y);
  // 4 m of flight around its middle would reach 0.5 m below the net.
  assert.ok(Math.min(...heights) > 0.7 && Math.max(...heights) - Math.min(...heights) > 3.9, `${Math.min(...heights)}`);
});

test('waypointAt: kurs ze środkowej klatki, pochylenie w całości w kątach ciała', () => {
  const at = new THREE.Vector3(0.3, 2, -0.2);
  const steady = [40, 42, 38, 160, 40].map((h) => ({ at, turn: about(UP, h) }));
  const flat = waypointAt(steady, backNeutral);
  assert.ok(apart(flat.heading, 40) < 1, `${flat.heading}`);
  assert.ok(Math.abs(flat.body.pitch - backNeutral.body.pitch) < 1 && Math.abs(flat.body.roll) < 1, JSON.stringify(flat.body));
  assert.ok(at.distanceTo(new THREE.Vector3(flat.at.x, flat.at.y, flat.at.z)) < 1e-9);

  const lean = (degrees) => waypointAt([{ at, turn: about(UP, 40).multiply(about(new THREE.Vector3(1, 0, 0), degrees)) }], backNeutral);
  const tilted = lean(40);
  assert.ok(apart(tilted.heading, 40) < 1, `${tilted.heading}`);
  assert.ok(Math.abs(tilted.body.pitch - (backNeutral.body.pitch + 40)) < 1 && Math.abs(tilted.body.roll) < 1, JSON.stringify(tilted.body));
  assert.ok(Math.abs(lean(8).body.pitch - (backNeutral.body.pitch + 8)) < 1, JSON.stringify(lean(8).body));
});

test('pętla zamknięta: rig leci po okręgu z pełnym obrotem przed kamerą z perspektywą, Tor wraca z dopasowania', () => {
  const { angle, distance } = FILM_CAMERA;
  const toCamera = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle));
  const right = new THREE.Vector3(Math.sin(angle), 0, -Math.cos(angle));
  const eye = toCamera.clone().multiplyScalar(distance).setY(FLIGHT_ORIGIN.y);
  const local = rigPoints(backNeutral);
  const truth = [];
  const frames = [];
  for (let i = 0; i <= 20; i++) {
    const turn = (2 * Math.PI * i) / 20;
    const at = new THREE.Vector3(0.6 * Math.cos(turn), FLIGHT_ORIGIN.y + 0.3 * Math.sin(2 * turn), 0.6 * Math.sin(turn));
    truth.push({ at, heading: deg(turn) });
    const kps = Array.from({ length: 26 }, () => [0, 0, 0]);
    for (const [k, name] of Object.entries(KEYPOINT_JOINTS)) {
      const p = new THREE.Vector3(...local[name]).applyQuaternion(about(UP, deg(turn))).add(at).sub(eye);
      const depth = -p.dot(toCamera);
      kps[k] = [540 + (800 * p.dot(right)) / depth, 960 - (800 * p.y) / depth, 0.9];
    }
    frames.push({ t: i * 0.2, kps });
  }
  const placed = flightPath(fitSequence({ base: backNeutral, frames, distance }), { distance });
  const off = placed.map((p, i) => p.at.distanceTo(truth[i].at));
  const turned = placed.map((p, i) => apart(headingOf(p.turn), truth[i].heading));
  assert.ok(median(off) < 0.12 && Math.max(...off) < 0.3, `położenie: mediana ${median(off).toFixed(2)} m, maks ${Math.max(...off).toFixed(2)} m`);
  assert.ok(median(turned) < 5 && Math.max(...turned) < 15, `kurs: mediana ${median(turned).toFixed(1)}°, maks ${Math.max(...turned).toFixed(1)}°`);
});

test('withoutStrays: klatka daleko od sąsiednich odpada, lot w ruchu zostaje cały', () => {
  // The flyer crosses the chamber at 5 m/s; one frame was fitted to a wrong skeleton and landed 2 m nearer.
  const flight = Array.from({ length: 9 }, (_, k) => ({ t: k / 10, at: new THREE.Vector3(0.5 * k - 2, 1.5, 0) }));
  assert.equal(withoutStrays(flight).length, 9);
  flight[4].at.z = 2;
  assert.deepEqual(withoutStrays(flight).map((p) => p.t), [0, 0.1, 0.2, 0.3, 0.5, 0.6, 0.7, 0.8]);
  // Two frames alone have nobody to be compared with: both stay.
  const alone = [{ t: 0, at: new THREE.Vector3(0, 1.5, 0) }, { t: 0.1, at: new THREE.Vector3(3, 1.5, 0) }];
  assert.equal(withoutStrays(alone).length, 2);
});
