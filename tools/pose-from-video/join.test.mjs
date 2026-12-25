import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { KEYPOINT_JOINTS, fitSequence, median, rigPoints } from './fit.mjs';
import { inSpace } from './draft.mjs';
import { flightPath } from './path.mjs';
import { awayFromDoor, crossing, headAbove, joinFilms, joinKeypoints, reader, settled, sizeOf, syncOf } from './join.mjs';
import { loadCamera, onWall, viewOf } from './fixed-camera.mjs';
import { headDownNeutral } from '../../src/poses/head-down/neutral.js';
import { DOOR, FLYER_HEIGHT } from '../../src/scene/dimensions.js';

const { radToDeg: deg } = THREE.MathUtils;
const CAMERAS = ['flyspot-centreline', 'flyspot-ring', 'flyspot-sideline'].map(loadCamera);
const SIZE = 0.92; // a flyer of 1.66 m
const TWINS = [[1, 2], [3, 4], [5, 6], [7, 8], [9, 10], [11, 12], [13, 14], [15, 16], [20, 21], [22, 23], [24, 25]];

/** The same numbers every run, spread evenly over -1..1. */
function noise(seed) {
  let a = seed;
  return () => {
    a = (a * 1664525 + 1013904223) % 4294967296;
    return (a / 4294967296) * 2 - 1;
  };
}

/** A head-down flyer flying a Snake at second `t`: where his hips are and how he is turned. */
function flown(t) {
  const at = new THREE.Vector3(0.9 * Math.sin(1.7 * t), 1.7 + 0.5 * Math.sin(1.1 * t + 1), 0.8 * Math.cos(1.3 * t));
  const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.8 * t).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.4 * Math.sin(2 * t)));
  return { at, turn };
}
const BODY = rigPoints(headDownNeutral);
const body = (t) => {
  const { at, turn } = flown(t);
  return Array.from({ length: 26 }, (_, i) => KEYPOINT_JOINTS[i] && new THREE.Vector3(...BODY[KEYPOINT_JOINTS[i]]).multiplyScalar(SIZE).applyQuaternion(turn).add(at));
};

/** detect.py's file for this flight from one camera: its seconds run `rate` as fast and start `at` later. */
function film(camera, { at = 0, rate = 1, from = 0, to = 14, fps = 12.5, shake = 0, seed = 1, spoil } = {}) {
  const { toPicture } = viewOf(camera);
  const random = noise(seed);
  const frames = [];
  for (let k = 0; k <= (to - from) * fps; k++) {
    const real = from + k / fps;
    const kps = body(real).map((p) => {
      const q = p && toPicture(p);
      return q ? [q[0] + shake * random(), q[1] + shake * random(), 0.8] : [0, 0, 0];
    });
    const frame = { i: k, t: at + rate * real, score: 0.8, kps };
    frames.push(spoil?.(frame, k) ?? frame);
  }
  return { video: camera.id, width: camera.width, height: camera.height, frames };
}
const turnedRound = (kps) => kps.map((_, i) => kps[TWINS.find((p) => p.includes(i))?.find((j) => j !== i) ?? i]);

test('crossing: linie wzroku trafiają w punkt, a jedną zepsutą z trzech settled odrzuca', () => {
  const point = new THREE.Vector3(0.4, 1.9, -0.6);
  const rays = CAMERAS.map((camera) => {
    const view = viewOf(camera);
    return { from: view.at, way: view.ray(view.toPicture(point)), c: 1 };
  });
  assert.ok(crossing(rays).point.distanceTo(point) < 1e-4);
  const wrong = { ...rays[1], way: rays[1].way.clone().add(new THREE.Vector3(0, 0.3, 0)).normalize() };
  const out = settled([rays[0], wrong, rays[2]]);
  assert.ok(out.point.distanceTo(point) < 1e-3);
  assert.equal(out.rays.length, 2);
});

test('reader: między klatkami czyta po prostej, także gdy detektor zamienił strony, a przez dziurę nie czyta', () => {
  const frames = film(CAMERAS[0], { to: 2 }).frames;
  const turned = frames.map((f, k) => (k === 7 ? { ...f, kps: turnedRound(f.kps) } : f));
  const t = (frames[6].t + frames[7].t) / 2;
  const [plain, mended] = [reader(frames).at(t), reader(turned).at(t)];
  plain.forEach((p, i) => assert.ok(Math.hypot(p[0] - mended[i][0], p[1] - mended[i][1]) < 1e-6));
  assert.equal(reader(frames.filter((_, k) => k < 5 || k > 9)).at(t), null);
  assert.equal(reader(frames).at(5), null);
});

test('syncOf: znajduje przesunięcie i tempo filmu, którego sekundy liczą się inaczej', () => {
  const main = { view: viewOf(CAMERAS[0]), frames: film(CAMERAS[0], { to: 40, shake: 4 }).frames };
  const other = { view: viewOf(CAMERAS[2]), frames: film(CAMERAS[2], { to: 40, at: -0.36, rate: 1.0082, fps: 11.3, shake: 6, seed: 5 }).frames };
  const { at, rate, off } = syncOf(main, other);
  for (const t of [2, 20, 38]) assert.ok(Math.abs(at + rate * t - (-0.36 + 1.0082 * t)) < 0.01, `${t} s: ${at + rate * t}`);
  assert.ok(off < 0.03, `${off}`);
});

test('syncOf: dwa różne loty nie dają się zgrać', () => {
  const main = { view: viewOf(CAMERAS[0]), frames: film(CAMERAS[0]).frames };
  const still = film(CAMERAS[1]).frames.map((f) => ({ ...f, kps: f.kps.map(([x, y, c]) => [x + 500, y / 3, c]) }));
  assert.throws(() => syncOf(main, { view: viewOf(CAMERAS[1]), frames: still }), /nie pokazują tego samego lotu|Za mało/);
});

test('joinKeypoints: trzy kamery oddają ciało co do kilku centymetrów i jego wzrost, mimo zamienionych stron i zepsutych punktów', () => {
  const files = [
    film(CAMERAS[0], { shake: 5, seed: 2, spoil: (f, k) => (k > 60 && k < 90 ? { ...f, kps: turnedRound(f.kps) } : k === 30 ? { ...f, kps: null, score: 0 } : null) }),
    film(CAMERAS[1], { shake: 8, seed: 3, at: 0.11, rate: 1.0017, spoil: (f) => ({ ...f, kps: turnedRound(f.kps) }) }),
    film(CAMERAS[2], { shake: 8, seed: 4, at: -0.36, rate: 1.0082, spoil: (f, k) => (k % 9 === 0 ? { ...f, kps: f.kps.map((p, i) => (i === 15 ? [p[0] + 300, p[1], 0.8] : p)) } : null) }),
  ];
  const joined = joinKeypoints(files, CAMERAS);
  assert.ok(Math.abs(joined.stature - SIZE * FLYER_HEIGHT) < 0.03, `wzrost ${joined.stature}`);
  assert.equal(joined.height, CAMERAS[0].height); // the picture's own, as in every keypoints file
  const known = joined.frames.filter((f) => f.points);
  assert.ok(known.length > 0.95 * files[0].frames.length, `${known.length}`);
  const off = known.flatMap((f) => [5, 6, 9, 10, 11, 12, 15, 16].map((i) => (f.points[i] ? new THREE.Vector3(...f.points[i]).distanceTo(body(f.t)[i]) : null))).filter((v) => v !== null);
  assert.ok(median(off) < 0.025, `mediana ${median(off)}`);
  // Two of three films call the sides rightly for most of the flight, so the whole flight has them right.
  assert.ok(off.filter((v) => v > 0.15).length < 0.02 * off.length, `${off.filter((v) => v > 0.15).length} z ${off.length}`);
  // A moment the main film lost is known from the other two.
  assert.ok(joined.frames[30].points[11]);
  assert.equal(headAbove(joined.frames), false);
  assert.equal(headAbove([{ points: Array(26).fill(null) }, {}]), null);
});

test('joinFilms: ciało odczytane do góry nogami przez chwilę znika, a prawdziwy obrót przez głowę zostaje', () => {
  const views = CAMERAS.map(viewOf);
  const upright = (t) => (t > 4 && t < 4.4) || t > 8; // a misreading at 4 s, a real turn from 8 s on
  const read = (view) => Array.from({ length: 150 }, (_, k) => k * 0.08).map((t, i) => {
    const { at } = flown(t);
    const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), upright(t) ? Math.PI : 0);
    return { i, t, kps: Array.from({ length: 26 }, (_, j) => {
      const p = KEYPOINT_JOINTS[j] && view.toPicture(new THREE.Vector3(...BODY[KEYPOINT_JOINTS[j]]).applyQuaternion(turn).add(at));
      return p ? [...p, 0.8] : [0, 0, 0];
    }) };
  });
  const { frames } = joinFilms(views.map((view) => ({ view, frames: read(view) })));
  assert.ok(frames.filter((f) => f.t > 4 && f.t < 4.4).every((f) => f.points.every((p) => p === null)));
  assert.ok(frames.filter((f) => f.t < 3.9 || f.t > 4.5).every((f) => f.points[11]));
  assert.equal(headAbove(frames.filter((f) => f.t > 8.1)), true);
  assert.equal(headAbove(frames.filter((f) => f.t < 7.9)), false);
});

test('awayFromDoor: lot zaczyna się, gdy flyer odszedł od drzwi, a nie gdy jeszcze w nich stoi', () => {
  const door = onWall(DOOR.angle, 1, 1.9);
  const stands = ([x, y, z]) => Array.from({ length: 26 }, (_, i) => ([5, 6, 11, 12].includes(i) ? [x, y, z, 0.8] : null));
  const frames = Array.from({ length: 200 }, (_, k) => k * 0.08).map((t) => ({ t, points: t < 2 || t > 13 ? stands(door) : t > 6 && t < 6.5 ? undefined : stands([-0.4, 1.6, 0.2]) }));
  const { from, to } = awayFromDoor(frames, { from: 0.5, to: 15 });
  assert.ok(Math.abs(from - 1.75) < 0.1 && Math.abs(to - 13.2) < 0.15, `${from}–${to}`);
  assert.deepEqual(awayFromDoor(frames, { from: 0, to: 1.5 }), { from: 0, to: 1.5 });
});

test('sizeOf: bez widocznych kończyn nie zgaduje wzrostu', () => {
  assert.equal(sizeOf([{ points: Array(26).fill(null) }]), null);
});

test('inSpace: szkic z ciała w przestrzeni stoi tam, gdzie flyer, bez zgadywania odległości ze wzrostu', () => {
  const view = viewOf(CAMERAS[0]);
  const frames = Array.from({ length: 8 }, (_, k) => 3 + k * 0.08).map((t, i) => ({ i, t, score: 0.8, points: body(t).map((p) => p && [...p.toArray(), 0.8]) }));
  const seen = frames.map((f) => inSpace(f, view, SIZE));
  const fits = fitSequence({ base: headDownNeutral, frames: seen, focal: CAMERAS[0].focal });
  const placed = flightPath(fits.map((fit, k) => ({ ...fit, t: seen[k].t, look: seen[k].aim.turn.toArray(), away: seen[k].away })), { camera: CAMERAS[0] });
  placed.forEach((p, k) => {
    const { at, turn } = flown(frames[k].t);
    assert.ok(p.at.distanceTo(at) < 0.03, `${p.at.distanceTo(at)} m`);
    // The pelvis is told by two points 22 cm apart, so the fit gives some of its turn to the thighs (research 3.8: 4-8°).
    assert.ok(deg(p.turn.angleTo(turn)) < 8, `${deg(p.turn.angleTo(turn))}°`);
  });
  assert.equal(inSpace({ points: Array(26).fill(null) }, view, 1), null);
});
