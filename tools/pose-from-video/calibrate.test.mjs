import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as THREE from 'three';
import { PLACES, chamberLines, checkPicture, doubts, solveCamera } from './calibrate.mjs';
import { onWall, viewOf } from './fixed-camera.mjs';

const { degToRad: rad, radToDeg: deg } = THREE.MathUtils;
const TRUE = { id: 'proba', width: 1920, height: 1080, focal: 1139, centre: [968, 533], distortion: [-0.139, 0.091], at: [-5.215, 2.268, 1.369], turn: [-0.0419, -0.6047, -0.0066, 0.7953] };

/** Marks found on the picture of `camera` by a hand that shakes by `noise` pixels. */
function marksOf(camera, { noise = 1, seed = 7 } = {}) {
  let s = seed;
  const random = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
  const shake = () => noise * Math.sqrt(-2 * Math.log(random() + 1e-12)) * Math.cos(2 * Math.PI * random());
  const { toPicture } = viewOf(camera);
  const marks = [];
  const mark = (on, angle, y, more = {}) => {
    const p = toPicture(onWall(angle, y));
    if (p && p[0] > 0 && p[0] < 1920 && p[1] > 0 && p[1] < 1080) marks.push({ px: p.map((v) => v + shake()), on, ...more });
  };
  for (let k = 0; k < 14; k++) mark('net', (k * Math.PI) / 7, 0);
  for (const on of ['start-line', 'finish-line', 'centre-line-far']) for (const y of [0.4, 1.2, 3, 4.2]) mark(on, PLACES[on].angle, y);
  for (const on of ['start-ring', 'finish-ring']) mark(on, PLACES[on].angle, PLACES[on].y);
  for (const [seam, angle] of [['a', 300], ['b', 20]]) for (const y of [0.3, 1.5, 3.5]) mark('seam', rad(angle), y, { seam });
  return marks;
}
const placeOff = (camera) => new THREE.Vector3(...camera.at).distanceTo(new THREE.Vector3(...TRUE.at));
const DISTANCE = Math.hypot(TRUE.at[0], TRUE.at[2]);

test('solveCamera: ze znaczników i taśmy mierniczej wraca położenie, kierunek i obiektyw', () => {
  const { camera, misses, spread } = solveCamera({ width: 1920, height: 1080, marks: marksOf(TRUE), measured: { distance: DISTANCE, y: TRUE.at[1] } });
  assert.ok(placeOff(camera) < 0.08, `${placeOff(camera)} m`);
  assert.ok(deg(new THREE.Quaternion(...camera.turn).normalize().angleTo(new THREE.Quaternion(...TRUE.turn).normalize())) < 1);
  assert.ok(Math.abs(camera.focal / 1139 - 1) < 0.025, `${camera.focal}`);
  assert.ok(Math.max(...misses.map((m) => m.miss)) < 5);
  assert.ok(spread.at < 0.08 && spread.focal < 0.02, JSON.stringify(spread));
});

test('solveCamera: bez taśmy sam mówi, że odległość jest niepewna', () => {
  const { camera, spread } = solveCamera({ width: 1920, height: 1080, marks: marksOf(TRUE) });
  assert.ok(placeOff(camera) < 3 * spread.at, `${placeOff(camera)} m, said ${spread.at}`);
  assert.ok(spread.at > 0.1);
  assert.match(doubts({ rms: 1, spread, width: 1920 }).join(), /zmierz taśmą odległość obiektywu od osi/);
});

test('solveCamera: jeden źle nazwany znacznik wychodzi na jaw, a kamery nie psuje', () => {
  const marks = marksOf(TRUE);
  const wrong = marks.findIndex((m) => m.on === 'finish-ring');
  marks[wrong] = { ...marks[wrong], px: [marks[wrong].px[0] + 90, marks[wrong].px[1] - 40] };
  const { camera, misses } = solveCamera({ width: 1920, height: 1080, marks, measured: { distance: DISTANCE, y: TRUE.at[1] } });
  const worst = misses.reduce((a, b) => (b.miss > a.miss ? b : a));
  assert.match(worst.name, /finish-ring/);
  assert.ok(worst.miss > 60, `${worst.miss}`);
  assert.ok(placeOff(camera) < 0.12, `${placeOff(camera)} m`);
});

test('solveCamera: za mało znaczników, nieznane miejsce i znacznik bez treści mówią, co poprawić', () => {
  const solve = (marks) => () => solveCamera({ width: 1920, height: 1080, marks });
  assert.throws(solve(marksOf(TRUE).slice(0, 5)), /Za mało znaczników/);
  assert.throws(solve([{ px: [1, 2], on: 'siatka' }]), /1\. siatka: nie ma takiego miejsca\. Znane: net/);
  assert.throws(solve([{ px: [1, 2], on: 'seam' }]), /podaj angle, y albo seam/);
  assert.throws(solve([{ px: [1], on: 'net' }]), /px to dwie liczby/);
});

test('doubts: dobrze zmierzona kamera nie budzi wątpliwości, przepisana mówi o tym za każdym razem', () => {
  assert.deepEqual(doubts({ rms: 1.2, spread: { at: 0.03, focal: 0.01 }, width: 1920 }), []);
  assert.deepEqual(doubts({ rms: 1.2, note: 'z prototypu', width: 1920 }), ['z prototypu']);
  assert.match(doubts({ rms: 9, width: 1920 })[0], /znaczniki nie zgadzają się ze sobą/);
});

test('checkPicture: komora na zdjęciu, linie tam, gdzie widzi je kamera', () => {
  const lines = chamberLines(TRUE);
  const net = viewOf(TRUE).toPicture(onWall(0, 0));
  assert.ok(lines[0].points.some((p) => Math.hypot(p[0] - net[0], p[1] - net[1]) < 1e-9));
  const picture = join(mkdtempSync(join(tmpdir(), 'tlo-')), 'tlo.png');
  writeFileSync(picture, 'png');
  const svg = checkPicture(TRUE, picture, [{ px: [10, 20], miss: 1 }, { px: [30, 40], miss: 9 }]);
  assert.match(svg, /^<svg [^>]*viewBox="0 0 1920 1080">/);
  assert.match(svg, /href="data:image\/png;base64,cG5n"/);
  assert.equal(svg.match(/<polyline /g).length, lines.length);
  assert.match(svg, /cx="30" cy="40"[^>]*#ff2d55/); // the mark that misses stands out
  assert.throws(() => checkPicture(TRUE, 'film.mp4'), /potrzebny PNG albo JPEG/);
});
