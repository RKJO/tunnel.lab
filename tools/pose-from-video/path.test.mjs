import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { KEYPOINT_JOINTS, rigPoints, fitSequence, median } from './fit.mjs';
import { eyeTrack, flightPath, waypointAt, withoutStrays } from './path.mjs';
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

// A frame as draft.mjs hands it to flightPath once camera.py has read the film: the flyer `s` px/m big at
// (tx, ty), fitted with the body turned `rz` in the picture, and the tunnel's "up" for a camera looking `pitch`
// degrees up and rolled `roll` (camera.py's axes: y down, z ahead; FILM's lens is as long as it is wide).
const FILM = { width: 1920, height: 1080, focal: 1920 };
const filmed = (k, { pitch = 0, roll = 0, share = 0.6, shot = 0, ...camera } = {}) => ({
  t: k * 0.1,
  shot,
  share,
  up: [Math.sin(rad(roll)) * Math.cos(rad(pitch)), -Math.cos(rad(roll)) * Math.cos(rad(pitch)), Math.sin(rad(pitch))],
  camera: { rx: 0, ry: 0, rz: 0, s: 480, tx: 960, ty: 540, ...camera },
});
const leanOf = (turn) => deg(UP.clone().applyQuaternion(turn).angleTo(UP));

test('flightPath: przy kamerze odczytanej z pionów komory stały skos flyera zostaje, bez niej jest zdejmowany', () => {
  const frames = Array.from({ length: 10 }, (_, k) => filmed(k, { rz: rad(20) }));
  for (const p of flightPath(frames, { film: FILM })) assert.ok(Math.abs(leanOf(p.turn) - 20) < 0.5, `${leanOf(p.turn)}`);
  for (const p of flightPath(frames)) assert.ok(leanOf(p.turn) < 0.5, `${leanOf(p.turn)}`);
});

test('flightPath: kamera, która podnosi się za flyerem, daje mu wysokość i sama patrzy w górę', () => {
  // The flyer stays in the middle of the picture, 4 m away (focal / s); the camera stands level for a moment
  // and then swings up to 60°.
  const pitch = (k) => 6 * Math.max(0, k - 3);
  const frames = Array.from({ length: 14 }, (_, k) => filmed(k, { pitch: pitch(k) }));
  const placed = flightPath(frames, { film: FILM, angle: 0 });
  const heights = placed.map((p) => p.at.y);
  assert.ok(Math.abs(heights[13] - heights[0] - 4 * Math.sin(rad(60))) < 0.1, `${heights}`);
  // The low end of the flight is at flight altitude, and the flight's middle place across is the chamber's axis.
  assert.ok(Math.abs(heights[0] - FLIGHT_ORIGIN.y) < 1e-3, `${heights[0]}`);
  assert.ok(Math.abs(median(placed.map((p) => p.at.x))) < 1e-9);
  placed.forEach((p, k) => {
    const ahead = new THREE.Vector3(0, 0, -1).applyQuaternion(p.eye.turn);
    assert.ok(Math.abs(deg(Math.asin(ahead.y)) - pitch(k)) < 1, `frame ${k}: ${deg(Math.asin(ahead.y))}`);
    // The camera stands in one place and the flyer is where it looks, 4 m off.
    assert.ok(p.eye.at.distanceTo(placed[0].eye.at) < 1e-9);
    assert.ok(Math.abs(p.eye.at.distanceTo(p.at) - 4) < 1e-6);
  });
  assert.ok(Math.abs(placed[0].eye.fov - deg(2 * Math.atan(540 / 1920))) < 1e-9);
});

test('flightPath: odczyt pionów niepewny, na boku albo skaczący nie liczy się i ujęcie idzie po staremu', () => {
  const still = Array.from({ length: 10 }, (_, k) => filmed(k, { rz: rad(20) }));
  const old = flightPath(still);
  const same = (frames, why) =>
    flightPath(frames, { film: FILM }).forEach((p, k) => {
      assert.ok(Math.abs(p.eye.at.y - 1.5) < 1e-9, `${why}: the camera stands level, only a start for camera-fit`);
      assert.ok(p.at.distanceTo(old[k].at) < 1e-9 && p.turn.angleTo(old[k].turn) < 1e-9, why);
    });
  same(still.map((f) => ({ ...f, share: 0.2 })), 'too little of the line length agrees');
  same(still.map((f, k) => filmed(k, { rz: rad(20), roll: 90 })), 'the lines found lie across');
  same(still.map((f, k) => filmed(k, { rz: rad(20), pitch: k % 2 ? 50 : 0 })), 'the reading jumps between frames');
  same(still.map((f, k) => (k < 6 ? { ...f, up: null } : f)), 'fewer than half of the frames have a reading');
});

test('flightPath i eyeTrack: każde ujęcie ma własną kamerę, a Tor niesie ją w czasie Toru', () => {
  const frames = [
    ...Array.from({ length: 5 }, (_, k) => filmed(k, { shot: 0 })),
    ...Array.from({ length: 5 }, (_, k) => filmed(k + 5, { shot: 1, pitch: 30, tx: 1200 })),
  ];
  const placed = flightPath(frames, { film: FILM, angle: 0 });
  // Each shot is centred on the chamber's axis by itself: the second one's flyer is off the picture's middle.
  for (const p of placed) assert.ok(Math.hypot(p.at.x, p.at.z) < 1e-6, `${p.at.toArray()}`);
  const eye = eyeTrack(placed.map((p, k) => ({ ...frames[k], ...p })), FILM, 0.2);
  assert.equal(eye.aspect, 1.778);
  assert.deepEqual(eye.keys.map((k) => k.shot), [0, 0, 0, 0, 0, 1, 1, 1, 1, 1]);
  assert.deepEqual(eye.keys.map((k) => k.t), [-0.2, -0.1, 0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7]);
  assert.equal(eye.keys[0].fov, 31.4);
  assert.equal(eye.keys[0].at.length, 3);
  assert.equal(eye.keys[0].turn.length, 4);
  assert.equal(eyeTrack(flightPath(frames).map((p, k) => ({ ...frames[k], ...p })), FILM), null);
  // A shot whose verticals cannot be read still gets its own camera, not the one of the shot before.
  const mixed = frames.map((f) => (f.shot === 1 ? { ...f, up: null } : f));
  const both = eyeTrack(flightPath(mixed, { film: FILM, angle: 0 }).map((p, k) => ({ ...mixed[k], ...p })), FILM);
  assert.deepEqual(both.keys.map((k) => k.shot), [0, 0, 0, 0, 0, 1, 1, 1, 1, 1]);
});

test('waypointAt: rzadkie waypointy, a żadnej klatki w zasięgu obrotu: obrót z najbliższej', () => {
  const at = new THREE.Vector3(0, 2, 0);
  const far = [0.2, 0.4].map((t, k) => ({ t, at, turn: about(UP, 40 + 10 * k) }));
  assert.ok(apart(waypointAt(far, backNeutral, 0).heading, 40) < 1);
});
