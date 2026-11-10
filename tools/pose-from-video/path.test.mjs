import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { KEYPOINT_JOINTS, rigPoints, fitSequence, median } from './fit.mjs';
import { flightPath, waypointAt } from './path.mjs';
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

test('waypointAt: kurs ze środkowej klatki, pochylenie dopiero powyżej szumu dopasowania', () => {
  const at = new THREE.Vector3(0.3, 2, -0.2);
  const steady = [40, 42, 38, 160, 40].map((h) => ({ at, turn: about(UP, h) }));
  const flat = waypointAt(steady, backNeutral);
  assert.ok(apart(flat.heading, 40) < 1, `${flat.heading}`);
  assert.equal(flat.body, undefined);
  assert.deepEqual(flat.at, { x: 0.3, y: 2, z: -0.2 });

  const lean = (degrees) => waypointAt([{ at, turn: about(UP, 40).multiply(about(new THREE.Vector3(1, 0, 0), degrees)) }], backNeutral);
  const tilted = lean(40);
  assert.ok(apart(tilted.heading, 40) < 1, `${tilted.heading}`);
  assert.ok(Math.abs(tilted.body.pitch - (backNeutral.body.pitch + 40)) < 1 && Math.abs(tilted.body.roll) < 1, JSON.stringify(tilted.body));
  // Between wobble and a sure tilt the lean fades in: 20° of it reads as about half.
  assert.equal(lean(8).body, undefined);
  assert.ok(Math.abs(lean(20).body.pitch - (backNeutral.body.pitch + 10)) < 1, JSON.stringify(lean(20).body));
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
