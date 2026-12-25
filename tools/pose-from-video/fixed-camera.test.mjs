import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as THREE from 'three';
import { KEYPOINT_JOINTS, fitSequence, median, rigPoints } from './fit.mjs';
import { flightPath } from './path.mjs';
import { CAMERAS, cameraFor, checkCamera, fixedEye, isFixed, loadCamera, onWall, regions, viewOf } from './fixed-camera.mjs';
import { headDownNeutral } from '../../src/poses/head-down/neutral.js';
import { COMPETITION, DOOR } from '../../src/scene/dimensions.js';

const { degToRad: rad, radToDeg: deg } = THREE.MathUtils;
const UP = new THREE.Vector3(0, 1, 0);
const about = (axis, degrees) => new THREE.Quaternion().setFromAxisAngle(axis, rad(degrees));

/** A camera at `at` looking at `target`, through a wide lens that bends the picture's edges inwards. */
const standing = (at, target, over = {}) => ({
  id: 'proba',
  width: 1920,
  height: 1080,
  focal: 1100,
  centre: [975, 530],
  distortion: [-0.14, 0.09],
  at,
  turn: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(new THREE.Vector3(...at), new THREE.Vector3(...target), UP)).toArray(),
  ...over,
});
const SIDE = standing([-5.2, 2.3, 1.4], [0, 1.9, 0]);

test('toPicture: punkt na wprost obiektywu leży w jego środku, za kamerą nie ma go wcale', () => {
  const { toPicture } = viewOf(SIDE);
  const ahead = toPicture([0, 1.9, 0]);
  assert.ok(Math.hypot(ahead[0] - 975, ahead[1] - 530) < 1e-6, `${ahead}`);
  assert.equal(toPicture([-9, 2.3, 2.4]), null);
  // Higher in the tunnel is higher in the picture; the Start Sideline is on the right, as from the audience's side.
  assert.ok(toPicture([0, 3, 0])[1] < 530);
  assert.ok(toPicture(onWall(COMPETITION.startSidelineAngle, 2))[0] > toPicture(onWall(COMPETITION.startSidelineAngle + Math.PI, 2))[0]);
});

test('toPicture: poza zasięgiem obiektywu punkt nie wraca do kadru od drugiej strony', () => {
  // This polynomial stops growing at 1.8 focal lengths from the middle: further out it would come back in.
  const { toPicture } = viewOf(standing([-2.6, 1.5, 0], [0, 1.9, 0], { distortion: [0.05, -0.03] }));
  assert.equal(toPicture([-2.2, 0, 0]), null);
  assert.ok(toPicture([0, 0, 0]));
});

test('towards: kamera obrócona na piksel ma go w środku kadru, a droga powrotna trafia w film co do setnej piksela', () => {
  const view = viewOf(SIDE);
  for (const pixel of [[975, 530], [300, 200], [1700, 900], [960, 40]]) {
    const aim = view.towards(pixel);
    const seen = aim.see(pixel);
    assert.ok(Math.hypot(seen[0] - 960, seen[1] - 540) < 1e-6, `${pixel} -> ${seen}`);
    for (const near of [[pixel[0] + 60, pixel[1] - 45], [pixel[0] - 80, pixel[1] + 20]]) {
      const back = aim.film(aim.see(near));
      assert.ok(Math.hypot(back[0] - near[0], back[1] - near[1]) < 0.01, `${near} -> ${back}`);
    }
  }
});

test('towards: głębia punktów z modelu 3D obraca się razem z kamerą', () => {
  // Head down 3.5 m up by the Start Sideline, well off the picture's middle.
  const place = new THREE.Vector3(...onWall(COMPETITION.startSidelineAngle, 3.5, 1.5));
  const turn = about(UP, 40);
  const local = rigPoints(headDownNeutral);
  const view = viewOf(SIDE);
  const filmAxis = new THREE.Vector3(0, 0, 1).applyQuaternion(new THREE.Quaternion(...SIDE.turn));
  const points = Array.from({ length: 26 }, (_, i) => KEYPOINT_JOINTS[i] && new THREE.Vector3(...local[KEYPOINT_JOINTS[i]]).applyQuaternion(turn).add(place));
  const hips = points[11].clone().add(points[12]).multiplyScalar(0.5);
  const kps = points.map((p) => (p ? [...view.toPicture(p), 0.9] : [0, 0, 0]));
  const along = (axis) => points.map((p) => (p ? p.clone().sub(hips).dot(axis) : null));
  const aim = view.towards(view.toPicture(hips));
  const wanted = along(new THREE.Vector3(0, 0, 1).applyQuaternion(aim.turn));
  const given = along(filmAxis);
  const got = aim.depth(kps, given);
  const off = (list) => Math.max(...wanted.flatMap((d, i) => (d === null ? [] : [Math.abs(list[i] - d)])));
  assert.ok(off(given) > 0.15, `without the turn the depths would be off by ${off(given)}`);
  assert.ok(off(got) < 0.02, `${off(got)}`);
  assert.equal(got[1], null); // an eye has no point on the rig
});

test('pętla zamknięta: flyer w dowolnym miejscu komory wraca z filmu tam, gdzie był', () => {
  const view = viewOf(SIDE);
  const local = rigPoints(headDownNeutral);
  const places = [[75, 1.6, 1.4], [255, 1.6, 1.4], [165, 1.5, 2], [345, 1.6, 1], [0, 0, 4], [75, 1.5, 3.4]];
  const truth = [];
  const frames = places.flatMap(([angle, r, y], n) =>
    [0, 1, 2, 3].map((k) => {
      const at = new THREE.Vector3(...onWall(rad(angle), y, r));
      const turn = about(UP, 25 * k + 60 * n);
      truth.push({ at, turn });
      const film = Array.from({ length: 26 }, (_, i) => {
        const p = KEYPOINT_JOINTS[i] && view.toPicture(new THREE.Vector3(...local[KEYPOINT_JOINTS[i]]).applyQuaternion(turn).add(at));
        return p ? [...p, 0.9] : [0, 0, 0];
      });
      const sure = film.filter((p) => p[2]);
      const aim = view.towards([0, 1].map((c) => sure.reduce((sum, p) => sum + p[c], 0) / sure.length));
      return { t: truth.length * 0.1, look: aim.turn.toArray(), kps: film.map(([x, y2, c]) => [...aim.see([x, y2]), c]) };
    })
  );
  const fits = fitSequence({ base: headDownNeutral, frames, focal: SIDE.focal });
  const placed = flightPath(frames.map((f, k) => ({ ...f, ...fits[k] })), { camera: SIDE });
  const off = placed.map((p, k) => p.at.distanceTo(truth[k].at));
  const turned = placed.map((p, k) => deg(p.turn.angleTo(truth[k].turn)));
  assert.ok(median(off) < 0.03 && Math.max(...off) < 0.12, `metres: median ${median(off).toFixed(3)}, worst ${Math.max(...off).toFixed(3)}`);
  assert.ok(median(turned) < 2 && Math.max(...turned) < 8, `degrees: median ${median(turned).toFixed(1)}, worst ${Math.max(...turned).toFixed(1)}`);
  assert.deepEqual(placed[0].eye.at.toArray(), SIDE.at);

  // A flyer 5 % taller than the rig looks that much nearer, so he stands that much farther along the same line.
  const tall = flightPath(frames.map((f, k) => ({ ...f, ...fits[k] })), { camera: SIDE, size: 1.05 });
  const from = new THREE.Vector3(...SIDE.at);
  assert.ok(Math.abs(tall[0].at.distanceTo(from) / placed[0].at.distanceTo(from) - 1.05) < 1e-9);
});

test('fixedEye: prosty obiektyw to ta sama kamera, jeden klucz z jej kątem widzenia', () => {
  const straight = { ...SIDE, centre: [960, 540], distortion: [0, 0] };
  const eye = fixedEye(straight);
  assert.equal(eye.aspect, 1.778);
  assert.equal(eye.keys.length, 1);
  assert.equal(eye.keys[0].fov, Math.round(deg(2 * Math.atan(540 / 1100)) * 10) / 10);
  assert.deepEqual(eye.keys[0].at, SIDE.at);
  eye.keys[0].turn.forEach((v, k) => assert.ok(Math.abs(v - SIDE.turn[k]) < 1e-5));
});

test('fixedEye: przez obiektyw studia, który nic nie wygina, lot w kamerze FlySpot leży co do ok. 10 px tam, gdzie na filmie', () => {
  const camera = loadCamera('flyspot-centreline');
  const [{ at, turn, fov }] = fixedEye(camera).keys;
  const back = new THREE.Quaternion(...turn).normalize().invert();
  const focal = camera.height / 2 / Math.tan(rad(fov) / 2);
  const off = [0.5, 1.5, 2.5].flatMap((y) => Array.from({ length: 12 }, (_, k) => {
    const point = onWall((k * Math.PI) / 6, y, 1.5);
    const v = new THREE.Vector3(...point).sub(new THREE.Vector3(...at)).applyQuaternion(back);
    const [x, h] = viewOf(camera).toPicture(point);
    return Math.hypot(960 - (focal * v.x) / v.z - x, 540 + (focal * v.y) / v.z - h);
  }));
  assert.ok(median(off) < 8 && Math.max(...off) < 25, `mediana ${median(off).toFixed(1)}, najwięcej ${Math.max(...off).toFixed(1)} px`);
});

test('viewOf: obiektyw rybie oko oddaje punkt i linię wzroku w obie strony, także z czterema liczbami dystorsji', () => {
  for (const camera of [{ ...SIDE, lens: 'fisheye', distortion: [-0.11, 0.007] }, { ...SIDE, lens: 'fisheye', distortion: [-0.19, 0.28, -0.24, 0.06] }]) {
    const view = viewOf(checkCamera(camera));
    for (const point of [[0.5, 1, 0.5], [-1.5, 3.4, -1.2], [1.8, 0.2, 0.9]]) {
      const pixel = view.toPicture(point);
      const way = new THREE.Vector3(...point).sub(view.at).normalize();
      assert.ok(view.ray(pixel).angleTo(way) < 1e-6, `${point}`);
      const [x, y, away] = view.towards(pixel).place(new THREE.Vector3(...point));
      assert.ok(Math.hypot(x - 960, y - 540) < 1e-6 && Math.abs(away - new THREE.Vector3(...point).distanceTo(view.at)) < 1e-9);
    }
  }
  // The same numbers read as an ordinary lens draw the chamber's edge tens of pixels elsewhere.
  const far = [-1.5, 3.4, -1.2];
  const [fish, plain] = ['fisheye', 'radial'].map((lens) => viewOf({ ...SIDE, lens }).toPicture(far));
  assert.ok(Math.hypot(fish[0] - plain[0], fish[1] - plain[1]) > 20);
  assert.throws(() => checkCamera({ ...SIDE, lens: 'lupa' }), /nieznany obiektyw/);
  assert.throws(() => checkCamera({ ...SIDE, distortion: [0.1, 0.1, 0.1] }), /najwyżej 2/);
});

test('kamery FlySpot z repo: ich znaczniki leżą w kadrze co do 3 px, a Ring wypada 2 m nad siatką', () => {
  for (const id of ['flyspot-centreline', 'flyspot-ring', 'flyspot-sideline']) {
    const camera = loadCamera(id);
    assert.equal(camera.lens, 'fisheye');
    assert.ok(camera.rms < 3, `${id}: ${camera.rms}`);
    const { marks } = JSON.parse(readFileSync(join(CAMERAS, `${id}.marks.json`), 'utf8'));
    const ring = marks.find((m) => m.on === 'start-ring');
    const p = viewOf(camera).toPicture(onWall(COMPETITION.startSidelineAngle, COMPETITION.ring.height, ring.radius));
    assert.ok(Math.hypot(p[0] - ring.px[0], p[1] - ring.px[1]) < 12, `${id}: Ring ${p}`);
  }
});

test('cameraFor: ta sama kamera w 4K widzi dwa razy większy obraz, film o innym kształcie odpada', () => {
  const uhd = cameraFor(SIDE, { width: 3840, height: 2160 });
  const [a, b] = [SIDE, uhd].map((camera) => viewOf(camera).toPicture([0.5, 1, 0.5]));
  assert.ok(Math.hypot(b[0] - 2 * a[0], b[1] - 2 * a[1]) < 1e-6);
  assert.throws(() => cameraFor(SIDE, { width: 1440, height: 1080 }), /inny kształt kadru wymaga osobnej kalibracji/);
});

test('regions: drzwi leżą w komorze, a metr przy osi ma tyle pikseli, ile widzi kamera', () => {
  const { chamber, door, metre, width } = regions(SIDE);
  const across = (points) => [Math.min(...points.map((p) => p[0])), Math.max(...points.map((p) => p[0]))];
  const [left, right] = across(chamber);
  const [a, b] = across(door);
  const middle = viewOf(SIDE).toPicture(onWall(DOOR.angle, 1));
  assert.equal(width, 1920);
  assert.ok(left < a && b < right && a < middle[0] && middle[0] < b, `${[left, a, middle[0], b, right]}`);
  const { toPicture } = viewOf(SIDE);
  assert.ok(Math.abs(toPicture([0, 2.4, 0])[1] - toPicture([0, 1.4, 0])[1] + metre) < 0.05 * metre);
});

test('loadCamera: kamera z repo jest kompletna, nieznana i niepełna mówią, czego brakuje', () => {
  assert.equal(loadCamera('flyspot-centreline').id, 'flyspot-centreline');
  assert.throws(() => loadCamera('nie-ma'), /Zmierzone kamery: .*flyspot-centreline/);
  const file = join(mkdtempSync(join(tmpdir(), 'kamera-')), 'pol.json');
  writeFileSync(file, JSON.stringify({ ...SIDE, focal: undefined }));
  assert.throws(() => loadCamera(file), /pol\.json jest niepełny: brakuje pola focal/);
  assert.throws(() => checkCamera({ focal: 900, frames: [] }), /at i turn/);
  // camera.py's file of a moving camera is not a measured one.
  assert.equal(isFixed({ focal: 900, frames: [] }), false);
});
