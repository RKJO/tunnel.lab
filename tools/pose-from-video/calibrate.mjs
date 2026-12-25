/**
 * Measures a fixed camera from marks: places of the chamber found by eye in one picture of it, the empty chamber
 * `fixed.mjs --background-only` takes out of a film. Once per camera; one that was moved, turned or zoomed needs it again.
 *
 *   node calibrate.mjs cameras/flyspot-centreline.marks.json --picture work/<film>/background.png
 *
 * writes `cameras/flyspot-centreline.json` (see fixed-camera.mjs) and, with `--picture`, the picture with the chamber
 * drawn over it as this camera sees it (`<picture>.svg`): lines that miss the real ones show a wrong mark or a camera
 * that has moved since. The marks file holds pixels only, no picture, so it can live in the repo:
 *
 *   { "name": "FlySpot Warszawa · Centreline", "film": "…", "width": 1920, "height": 1080,
 *     "marks": [{ "px": [962, 793], "on": "net" },
 *               { "px": [1427, 530], "on": "start-ring" },
 *               { "px": [700, 300], "on": "seam", "seam": "a" }, …] }
 *
 * `on` is one of PLACES. What a place leaves open is solved for, one unknown per mark: a mark on the net's edge
 * does not say where round it, one on a Sideline does not say how high. Marks of one `seam` stand on the same
 * vertical, wherever round the chamber it is. `angle` (degrees, as in dimensions.js), `y` and `radius` (metres) on a mark
 * go before its place's own, for anything measured in the real tunnel. `"lens": "fisheye"` beside `width` says what lens it
 * is (LENSES in fixed-camera.mjs): when straight posts stay bent in the check picture, it is the other one.
 *
 * Marks alone tell a near camera with a wide lens badly from a far one with a long lens. A tape measure settles that:
 * `"measured": { "distance": 2.62, "y": 1.45 }`, the lens' distance from the chamber's axis and its height above the
 * net in metres, either or both. A camera looking straight down or up needs it.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { basename, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import * as THREE from 'three';
import { CHAMBER, COMPETITION, DOOR } from '../../src/scene/dimensions.js';
import { levenbergMarquardt, solve } from './fit.mjs';
import { onWall, viewOf } from './fixed-camera.mjs';

const { degToRad: rad, radToDeg: deg } = THREE.MathUtils;
const [START, FINISH] = COMPETITION.sidelines.map((line) => line.angle);
const [CENTRE, CENTRE_FAR] = COMPETITION.centrelines;
const DOOR_HALF = Math.asin(DOOR.width / 2 / CHAMBER.radius);
const RING = COMPETITION.ring.height;

/** Places a mark can stand on: the `angle` round the chamber and the height `y`, where the place fixes them. */
export const PLACES = {
  net: { y: 0 }, // the net's edge
  'ring-plane': { y: RING }, // the strips on the glass at the Rings' height
  'start-line': { angle: START },
  'finish-line': { angle: FINISH },
  'centre-line': { angle: CENTRE },
  'centre-line-far': { angle: CENTRE_FAR },
  'start-ring': { angle: START, y: RING }, // the Ring's middle
  'finish-ring': { angle: FINISH, y: RING },
  'door-edge-start': { angle: DOOR.angle + DOOR_HALF }, // the doorway's edge on the Start Sideline's side
  'door-edge-centre': { angle: DOOR.angle - DOOR_HALF },
  seam: {}, // a glass seam or a post, anywhere round: at least two marks with the same `seam`
};

// How well a place is found by eye, in pixels of a 1920-wide picture; a miss of BAD such sigmas starts to lose its say.
// From a guessed camera every mark misses by hundreds, so the search starts with a far more patient ROUGH.
const NOISE = 1.5;
const BAD = 4;
const ROUGH = 100;
const TAPE = 0.03; // metres: how well a lens' place is measured by hand
// What a lens is likely to be, as sigmas: its centre in parts of the picture's width, k1 and k2. Marks seldom reach
// the corners, and without this the solver bends the lens to swallow a few pixels of clicking.
const LENS = { centre: 0.02, k1: 0.3, k2: 0.3 };
const CAMERA_UNKNOWNS = 11; // place 3, turn 3, focal, centre 2, k1, k2
const HEIGHTS = Array.from({ length: 22 }, (_, k) => -0.4 + 0.4 * k); // metres and radians tried for what a mark leaves open
const ROUND = Array.from({ length: 36 }, (_, k) => (k * Math.PI) / 18);

const lookingAt = (at, target, up) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(new THREE.Vector3(...at), new THREE.Vector3(...target), up));

/** Cameras to try first: round the hall from the glass outwards, and above or below the net, each through three lenses. */
function* startingCameras(width) {
  const Y = new THREE.Vector3(0, 1, 0);
  for (const across of [40, 60, 85]) {
    const focal = width / 2 / Math.tan(rad(across) / 2);
    for (let k = 0; k < 24; k++) {
      const a = (k * Math.PI) / 12;
      const out = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
      for (const r of [2.4, 3.2, 4.5, 6.5]) for (const y of [0.4, 1.5, 2.5, 4]) {
        const at = [r * out.x, y, r * out.z];
        yield { focal, at, turn: lookingAt(at, [0, 1.7, 0], Y) };
      }
      for (const y of [-2, 6, 9]) yield { focal, at: [0, y, 0], turn: lookingAt([0, y, 0], [0, y < 0 ? 9 : 0, 0], out) };
    }
  }
}

/** The marks with their places filled in: `{ px, name, angle, y, radius, seam }`, angles in radians, unknown ones undefined. */
function readMarks(marks) {
  const read = marks.map(({ px, on, seam, ...own }, k) => {
    const name = `${k + 1}. ${on ?? 'bez nazwy'}${seam ? ` ${seam}` : ''}`;
    if (on !== undefined && !PLACES[on]) throw new Error(`Znacznik ${name}: nie ma takiego miejsca. Znane: ${Object.keys(PLACES).join(', ')}.`);
    if (!Array.isArray(px) || px.length !== 2 || !px.every(Number.isFinite)) throw new Error(`Znacznik ${name}: px to dwie liczby, piksele x i y.`);
    const place = { ...PLACES[on] };
    if (own.angle !== undefined) place.angle = rad(own.angle);
    if (own.y !== undefined) place.y = own.y;
    if (place.angle === undefined && place.y === undefined && !seam) throw new Error(`Znacznik ${name}: podaj angle, y albo seam, inaczej nic nie mówi.`);
    return { px, name, radius: own.radius ?? CHAMBER.radius, seam: place.angle === undefined ? seam : undefined, ...place };
  });
  return read;
}

/** Where each open coordinate starts under a guessed camera: the value that draws its marks nearest to their pixels. */
function openCoordinates(marks, slots, view) {
  const off = (mark, angle, y) => {
    const p = view.toPicture(onWall(angle, y, mark.radius));
    return p ? Math.hypot(p[0] - mark.px[0], p[1] - mark.px[1]) : 1e4;
  };
  const best = (values, cost) => values.reduce((a, v) => { const c = cost(v); return c < a[1] ? [v, c] : a; }, [values[0], Infinity]);
  const low = (mark, angle) => (mark.y !== undefined ? off(mark, angle, mark.y) : best(HEIGHTS, (y) => off(mark, angle, y))[1]);
  const x = new Array(slots.count).fill(0);
  slots.angles.forEach((slot) => (x[slot.at] = best(ROUND, (a) => slot.marks.reduce((sum, m) => sum + low(m, a), 0))[0]));
  slots.heights.forEach((slot) => {
    const angle = slot.mark.angle ?? x[slot.mark.angleAt];
    x[slot.at] = best(HEIGHTS, (y) => off(slot.mark, angle, y))[0];
  });
  return x;
}

/** Gives every open coordinate its place among the unknowns and writes that place on the marks (`angleAt`, `heightAt`). */
function openSlots(marks) {
  const [angles, heights, seams] = [[], [], new Map()];
  let at = CAMERA_UNKNOWNS;
  for (const mark of marks) {
    if (mark.angle !== undefined) continue;
    const shared = mark.seam && seams.get(mark.seam);
    const slot = shared || { at: at++, marks: [] };
    if (!shared) angles.push(slot);
    if (mark.seam) seams.set(mark.seam, slot);
    slot.marks.push(mark);
    mark.angleAt = slot.at;
  }
  for (const mark of marks) if (mark.y === undefined) heights.push({ at: (mark.heightAt = at++), mark });
  return { angles, heights, count: at };
}

/**
 * The camera that draws the marks where they were found: `{ camera, misses, spread }`, the camera without its id and
 * name, each mark's miss in pixels, and how far the camera could be off with marks as good as these (`at` metres,
 * `focal` as a part of it, one sigma). Throws when the marks are fewer than the unknowns.
 */
export function solveCamera({ width, height, lens, marks: given, measured = {} }) {
  const marks = readMarks(given);
  const slots = openSlots(marks);
  // The lens' own four numbers have their likely values to hold to; the place, the turn and the focal length do not.
  const unknown = 7 + slots.count - CAMERA_UNKNOWNS;
  const known = 2 * marks.length + Object.keys(measured).length;
  if (known < unknown) throw new Error(`Za mało znaczników: dają ${known} liczb, a niewiadomych jest ${unknown}.`);
  const noise = (NOISE * width) / 1920;

  const cameraAt = (start, x) => ({
    width,
    height,
    ...(lens && { lens }),
    at: start.at.map((v, k) => v + x[k]),
    turn: start.turn.clone().multiply(new THREE.Quaternion().setFromAxisAngle(_axis.set(x[3], x[4], x[5]).normalize(), Math.hypot(x[3], x[4], x[5]))).toArray(),
    focal: start.focal * Math.exp(x[6]),
    centre: [width / 2 + x[7] * LENS.centre * width, height / 2 + x[8] * LENS.centre * width],
    distortion: [x[9] * LENS.k1, x[10] * LENS.k2],
  });
  const missesOf = (camera, x) => {
    const view = viewOf(camera);
    return marks.map((m) => {
      const p = view.toPicture(onWall(m.angle ?? x[m.angleAt], m.y ?? x[m.heightAt], m.radius));
      return p ? [p[0] - m.px[0], p[1] - m.px[1]] : [1e4, 1e4];
    });
  };
  const residuals = (start, patience = BAD) => (x) => {
    const camera = cameraAt(start, x);
    const out = [x[7], x[8], x[9], x[10]];
    if (measured.distance !== undefined) out.push((Math.hypot(camera.at[0], camera.at[2]) - measured.distance) / TAPE);
    if (measured.y !== undefined) out.push((camera.at[1] - measured.y) / TAPE);
    for (const [dx, dy] of missesOf(camera, x)) {
      const [a, b] = [dx / noise, dy / noise];
      const say = (1 + (a * a + b * b) / patience ** 2) ** -0.25;
      out.push(say * a, say * b);
    }
    return out;
  };
  const better = (a, b) => a.fx - b.fx;
  const improve = (patience, iterations) => ({ start, x }) => ({ start, ...levenbergMarquardt(residuals(start, patience), x, { iterations, h: 1e-5, tol: 1e-8 }) });

  const [solved] = [...startingCameras(width)]
    .map((start) => {
      const x = openCoordinates(marks, slots, viewOf(cameraAt(start, new Array(slots.count).fill(0))));
      return { start, x, fx: residuals(start, ROUGH)(x).reduce((sum, r) => sum + r * r, 0) };
    })
    .sort(better)
    .slice(0, 16)
    .map(improve(ROUGH, 40))
    .sort(better)
    .slice(0, 4)
    .map(improve(BAD, 80))
    .sort(better);

  const camera = cameraAt(solved.start, solved.x);
  const misses = missesOf(camera, solved.x).map(([dx, dy], k) => ({ name: marks[k].name, px: marks[k].px, miss: Math.hypot(dx, dy) }));
  return { camera, misses, spread: spreadOf(residuals(solved.start), solved.x) };
}
const _axis = new THREE.Vector3();

/** One sigma of the camera's place (metres) and focal length (part of it), from how firmly the residuals hold them at `x`. */
function spreadOf(residuals, x) {
  const h = 1e-5;
  const r = residuals(x);
  const J = x.map((_, j) => residuals(x.map((v, k) => (k === j ? v + h : v))).map((v, i) => (v - r[i]) / h));
  const A = J.map((a, i) => J.map((b, j) => a.reduce((sum, v, k) => sum + v * b[k], 0) + (i === j ? 1e-9 : 0)));
  // Marks worse than NOISE say so themselves; better ones are not taken at their word.
  const worse = Math.max(1, r.reduce((sum, v) => sum + v * v, 0) / Math.max(1, r.length - x.length));
  const sigma = (i) => Math.sqrt(worse * Math.max(0, solve(A.map((row) => [...row]), x.map((_, k) => (k === i ? 1 : 0)))[i]));
  return { at: Math.hypot(sigma(0), sigma(1), sigma(2)), focal: sigma(6) };
}

/** What to be careful about with this camera, in words for the terminal; an empty list for a well measured one. */
export function doubts({ rms, spread, note, width }) {
  const out = [];
  if (note) out.push(note);
  if (rms > (4 * width) / 1920) out.push(`znaczniki nie zgadzają się ze sobą (średnio ${rms.toFixed(1)} px): sprawdź te o największym błędzie`);
  if (spread?.at > 0.1) out.push(`położenie kamery jest niepewne (±${Math.round(spread.at * 100)} cm): zmierz taśmą odległość obiektywu od osi i wysokość nad siatką i wpisz je w „measured”`);
  return out;
}

/** The chamber as the camera sees it: `{ points: [[x, y], …], colour, width }` lines in pixels, broken where it cannot see. */
export function chamberLines(camera) {
  const { toPicture } = viewOf(camera);
  const run = (from, to, n, place) => Array.from({ length: n + 1 }, (_, k) => toPicture(place(from + ((to - from) * k) / n)));
  const circle = (y, radius) => run(0, 2 * Math.PI, 96, (a) => onWall(a, y, radius));
  const upright = (angle, from, to) => run(from, to, 24, (y) => onWall(angle, y));
  const ring = (angle) =>
    run(0, 2 * Math.PI, 24, (a) => {
      const [x, y, z] = onWall(angle, RING);
      const r = COMPETITION.ring.outerDiameter / 2;
      return [x - r * Math.cos(a) * Math.sin(angle), y + r * Math.sin(a), z + r * Math.cos(a) * Math.cos(angle)];
    });
  const door = [DOOR.angle - DOOR_HALF, DOOR.angle + DOOR_HALF];
  const lines = [
    [circle(0), '#ff6a3d', 3],
    [circle(RING), '#ff6a3d', 1],
    [circle(CHAMBER.height), '#ff6a3d', 1],
    ...COMPETITION.sidelines.flatMap(({ angle, color }) => [[upright(angle, 0, COMPETITION.lineTop), color, 3], [ring(angle), color, 3]]),
    ...COMPETITION.centrelines.map((angle) => [upright(angle, 0, COMPETITION.lineTop), COMPETITION.centrelineColor, 3]),
    ...door.map((angle) => [upright(angle, 0, DOOR.height), '#ffffff', 3]),
    [run(...door, 8, (a) => onWall(a, DOOR.height)), '#ffffff', 3],
  ];
  return lines.flatMap(([points, colour, width]) => {
    const pieces = [[]];
    for (const p of points) if (p) pieces.at(-1).push(p); else pieces.push([]);
    return pieces.filter((piece) => piece.length > 1).map((piece) => ({ points: piece, colour, width }));
  });
}

const TYPES = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg' };

/** The picture (a PNG or JPEG file) with the chamber and the marks drawn over it, as an SVG a browser opens by itself. */
export function checkPicture(camera, picture, misses = []) {
  const type = TYPES[extname(picture).toLowerCase()];
  if (!type) throw new Error(`--picture: potrzebny PNG albo JPEG, nie ${basename(picture)}.`);
  const { width, height } = camera;
  const unit = width / 1920;
  const at = (p) => p.map((v) => v.toFixed(1)).join(',');
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}">`,
    `<image href="data:${type};base64,${readFileSync(picture).toString('base64')}" width="${width}" height="${height}"/>`,
    ...chamberLines(camera).map(({ points, colour, width: w }) => `<polyline points="${points.map(at).join(' ')}" fill="none" stroke="${colour}" stroke-width="${w * unit}" stroke-opacity="0.85"/>`),
    ...misses.map(({ px, miss }) => `<circle cx="${px[0]}" cy="${px[1]}" r="${8 * unit}" fill="none" stroke="${miss > 4 * unit ? '#ff2d55' : '#00e5ff'}" stroke-width="${2 * unit}"/>`),
    '</svg>',
    '',
  ].join('\n');
}

function main() {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { picture: { type: 'string' }, out: { type: 'string' } } });
  const file = positionals[0];
  if (!file?.endsWith('.marks.json')) throw new Error('Podaj plik znaczników: node calibrate.mjs cameras/<kamera>.marks.json');
  const marks = JSON.parse(readFileSync(file, 'utf8'));
  const { camera, misses, spread } = solveCamera(marks);
  const round = (v, digits) => Number(v.toFixed(digits));
  const rms = Math.sqrt(misses.reduce((sum, { miss }) => sum + miss * miss, 0) / misses.length);
  const measured = {
    id: basename(file, '.marks.json'),
    name: marks.name,
    film: marks.film,
    width: camera.width,
    height: camera.height,
    lens: camera.lens,
    focal: round(camera.focal, 1),
    centre: camera.centre.map((v) => round(v, 1)),
    distortion: camera.distortion.map((v) => round(v, 4)),
    at: camera.at.map((v) => round(v, 3)),
    turn: camera.turn.map((v) => round(v, 5)),
    rms: round(rms, 2),
    marks: misses.length,
    spread: { at: round(spread.at, 3), focal: round(spread.focal, 4) },
  };
  const out = values.out ?? file.replace(/\.marks\.json$/, '.json');
  writeFileSync(out, `${JSON.stringify(measured, null, 2)}\n`);

  const [x, y, z] = measured.at;
  const ahead = new THREE.Vector3(0, 0, -1).applyQuaternion(new THREE.Quaternion(...measured.turn));
  console.log(`${out}`);
  console.log(`  ${misses.length} znaczników, błąd ${measured.rms} px (średnia kwadratowa)`);
  console.log(`  ${Math.hypot(x, z).toFixed(2)} m od osi pod kątem ${((deg(Math.atan2(z, x)) + 360) % 360).toFixed(1)}°, ${y.toFixed(2)} m nad siatką (±${Math.round(spread.at * 100)} cm)`);
  console.log(`  patrzy ${Math.abs(deg(Math.asin(ahead.y))).toFixed(1)}° ${ahead.y < 0 ? 'w dół' : 'w górę'}, ogniskowa ${measured.focal} px (±${(spread.focal * 100).toFixed(1)} %), dystorsja ${measured.distortion.join(', ')}`);
  for (const { name, miss } of [...misses].sort((a, b) => b.miss - a.miss).slice(0, 5)) console.log(`  ${miss.toFixed(1).padStart(6)} px  ${name}`);
  for (const doubt of doubts(measured)) console.log(`  Uwaga: ${doubt}.`);
  if (values.picture) {
    const check = values.picture.replace(/\.\w+$/, '.svg');
    writeFileSync(check, checkPicture(measured, values.picture, misses));
    console.log(`${check}: komora narysowana na zdjęciu, sprawdź, czy linie trafiają w prawdziwe`);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch (err) {
    console.error(err.message);
    process.exitCode = 1;
  }
}
