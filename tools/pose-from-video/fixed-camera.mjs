/**
 * A camera that stands still by the chamber, measured once: where it is in the tunnel, which way it looks and what
 * its lens does. One file per camera, `cameras/<id>.json`, written by `calibrate.mjs`:
 *
 *   { id, name,
 *     width, height,              the picture it was measured in, pixels
 *     focal, centre: [x, y],      pixels of that picture
 *     lens,                       'radial' (left out: this one) or 'fisheye', which of OpenCV's two models bends the picture
 *     distortion: [k1, k2],       its numbers; a fisheye may have up to four
 *     at: [x, y, z],              metres in the tunnel's frame of `src/scene/dimensions.js`
 *     turn: [x, y, z, w],         a three.js camera's quaternion: it looks along its own -Z, y is up
 *     rms, marks, film }          how well the marks fit (pixels), how many there were, the film they come from
 *
 * With such a camera nothing about the film has to be assumed: a pixel is a line through the chamber, so a flight
 * lies in the tunnel's own axes, and the doorway is a place in the picture (`regions`, where flights.py cuts).
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { CHAMBER, DOOR, FLIGHT_ORIGIN } from '../../src/scene/dimensions.js';
import { levenbergMarquardt } from './fit.mjs';

export const CAMERAS = join(dirname(fileURLToPath(import.meta.url)), 'cameras');
// Nearer than this (metres) in front of the camera a point has no sensible place in the picture.
const NEAREST = 0.2;

const isVector = (v, n) => Array.isArray(v) && v.length === n && v.every(Number.isFinite);

/**
 * What a lens does to a ray `off` radians aside: it is drawn `u (1 + k1 u² + k2 u⁴ + …)` focal lengths from the
 * picture's centre. An ordinary lens takes `u` = tan(off), so nothing 90° aside is ever drawn; a fisheye takes the
 * angle itself. The FlySpot cameras are fisheyes: read as ordinary ones their straight posts stay bent by tens of pixels.
 */
const LENSES = {
  radial: { most: 2, of: Math.tan, back: Math.atan, end: Infinity },
  fisheye: { most: 4, of: (off) => off, back: (u) => u, end: Math.PI / 2 },
};
const lensOf = (camera) => LENSES[camera.lens ?? 'radial'];

/** Whether a `--camera` file is a measured fixed camera; camera.py's files say how a moving one tilted instead. */
export const isFixed = (file) => isVector(file?.at, 3) && isVector(file?.turn, 4);

/** Throws, in words for the terminal, unless `camera` can be used. Returns it. */
export function checkCamera(camera, from = camera?.id ?? 'kamera') {
  const bad = [
    [isFixed(camera), 'at i turn'],
    [camera?.width > 0 && camera?.height > 0, 'width i height'],
    [camera?.focal > 0, 'focal'],
    [isVector(camera?.centre, 2), 'centre'],
    [camera?.distortion?.length >= 1 && isVector(camera.distortion, camera.distortion.length), 'distortion'],
  ].find(([ok]) => !ok);
  if (bad) throw new Error(`Plik kamery ${from} jest niepełny: brakuje pola ${bad[1]}.`);
  if (!lensOf(camera)) throw new Error(`Plik kamery ${from}: nieznany obiektyw „${camera.lens}”. Znane: ${Object.keys(LENSES).join(', ')}.`);
  if (camera.distortion.length > lensOf(camera).most) throw new Error(`Plik kamery ${from}: distortion ma ${camera.distortion.length} liczb, ten obiektyw przyjmuje najwyżej ${lensOf(camera).most}.`);
  return camera;
}

/** The camera under this id in `cameras/`, or from the given JSON file. */
export function loadCamera(name) {
  const file = name.endsWith('.json') ? name : join(CAMERAS, `${name}.json`);
  if (!existsSync(file)) {
    const known = existsSync(CAMERAS) ? readdirSync(CAMERAS).filter((f) => f.endsWith('.json') && !f.endsWith('.marks.json')).map((f) => basename(f, '.json')) : [];
    throw new Error(`Nie ma kamery „${name}”. Zmierzone kamery: ${known.join(', ') || 'żadna'}.`);
  }
  return checkCamera(JSON.parse(readFileSync(file, 'utf8')), basename(file));
}

/**
 * The same camera as it draws in a film of another size (a 4K phone measured in 1080p). A film of another shape was
 * cropped somewhere, and where the camera does not say, so it is refused.
 */
export function cameraFor(camera, { width, height }) {
  const k = width / camera.width;
  if (Math.abs(height / camera.height - k) > 0.01 * k) {
    throw new Error(`Film ma ${width}×${height}, a kamera „${camera.id}” była mierzona w ${camera.width}×${camera.height}: inny kształt kadru wymaga osobnej kalibracji.`);
  }
  return { ...camera, width, height, focal: camera.focal * k, centre: camera.centre.map((v) => v * k) };
}

const bent = (u, ks) => u * ks.reduceRight((sum, k) => (sum + k) * u * u, 0) + u;
const slope = (u, ks) => 1 + ks.reduceRight((sum, k, i) => sum * u * u + (2 * i + 3) * k, 0) * u * u;

/** The `u` up to which the lens' curve keeps growing. Further out it folds back and would draw a point from behind the edge into the picture. */
function foldOf(ks, end) {
  if (ks.length <= 2) {
    const [a, b] = [5 * (ks[1] ?? 0), 3 * ks[0]]; // slope: 1 + b u² + a u⁴
    const inside = b * b - 4 * a;
    if (inside < 0) return end;
    const roots = a ? [(-b - Math.sqrt(inside)) / (2 * a), (-b + Math.sqrt(inside)) / (2 * a)] : [-1 / b];
    return Math.sqrt(Math.min(...roots.filter((u2) => u2 > 0), end * end));
  }
  for (let u = 0.01; u < end; u += 0.01) if (slope(u, ks) <= 0) return u - 0.01;
  return end;
}

/** The `u` that the lens draws `drawn` focal lengths from the picture's centre: the way back. */
function unbent(drawn, ks, fold) {
  let u = Math.min(drawn, 0.99 * fold);
  for (let i = 0; i < 30; i++) {
    const miss = bent(u, ks) - drawn;
    if (Math.abs(miss) < 1e-10) break;
    u = Math.min(u - miss / slope(u, ks), 0.99 * fold);
  }
  return u;
}

const AHEAD = new THREE.Vector3(0, 0, -1);

/**
 * How `camera` sees the tunnel:
 *  - `toPicture(point)`: the pixel [x, y] of a point of the tunnel; null behind the camera or too far aside for its lens;
 *  - `ray(pixel)`: the way back, the direction (a unit Vector3 in the tunnel) a pixel is seen in from `at`;
 *  - `towards(pixel)`: the same camera turned to look straight at that pixel, through a lens that bends nothing.
 *    `turn` = its quaternion in the tunnel, `see(pixel)` = where it draws what the film shows at `pixel`, `film(pixel)`
 *    = the way back. A wide lens stretches whoever is off the picture's middle, away from the middle: fitted as he
 *    was drawn, a flyer 4 m up came out 37 cm too near and 8° aside, turned towards him 0 cm and 0.2°.
 *    `depth(kps, depth)` turns a 3D model's reading of the film's picture along: metres towards the camera from the
 *    middle of the hips, point by point (body3d.py). `place(point)` = where it draws a point of the tunnel and how far
 *    ahead that is: [x, y, metres] (join.mjs knows the body's points in space).
 */
export function viewOf(camera) {
  const { width, height, focal, centre, distortion } = camera;
  const lens = lensOf(camera);
  const fold = foldOf(distortion, lens.end);
  const at = new THREE.Vector3(...camera.at);
  const turn = new THREE.Quaternion(...camera.turn).normalize();
  const toCamera = turn.clone().invert();
  const p = new THREE.Vector3();

  /** The pixel of `v`, a direction in the camera's own axes (it looks along -Z, y is up). */
  const draw = (v) => {
    if (v.z >= 0) return null;
    const aside = Math.hypot(v.x, v.y);
    const u = lens.of(Math.atan2(aside, -v.z));
    if (u >= fold) return null;
    const k = aside > 1e-12 ? (focal * bent(u, distortion)) / aside : 0;
    return [centre[0] + k * v.x, centre[1] - k * v.y]; // the picture's y grows downwards
  };
  /** The direction a pixel is seen in, the other way round. */
  const look = ([px, py]) => {
    const [x, y] = [px - centre[0], py - centre[1]];
    const drawn = Math.hypot(x, y);
    if (drawn < 1e-9) return AHEAD.clone();
    const off = lens.back(unbent(drawn / focal, distortion, fold));
    const k = Math.sin(off) / drawn;
    return new THREE.Vector3(k * x, -k * y, -Math.cos(off));
  };

  return {
    at: at.clone(),
    ray: (pixel) => look(pixel).applyQuaternion(turn),
    toPicture(point) {
      p.set(...(Array.isArray(point) ? point : [point.x, point.y, point.z])).sub(at).applyQuaternion(toCamera);
      return p.z > -NEAREST ? null : draw(p);
    },
    towards(pixel) {
      const aside = new THREE.Quaternion().setFromUnitVectors(AHEAD, look(pixel));
      const back = aside.clone().invert();
      return {
        turn: turn.clone().multiply(aside),
        see(q) {
          const v = look(q).applyQuaternion(back);
          return [width / 2 - (focal * v.x) / v.z, height / 2 + (focal * v.y) / v.z];
        },
        film: ([x, y]) => draw(p.set((x - width / 2) / focal, (height / 2 - y) / focal, -1).applyQuaternion(aside)),
        place(point) {
          p.copy(point).sub(at).applyQuaternion(toCamera).applyQuaternion(back);
          return [width / 2 - (focal * p.x) / p.z, height / 2 + (focal * p.y) / p.z, -p.z];
        },
        depth(kps, depth) {
          // Every point back in space, on its own line of sight, with the hips about as far as the chamber's axis: the
          // depths are differences, so half a metre either way moves them by a centimetre or two.
          const away = Math.hypot(camera.at[0], camera.at[1] - FLIGHT_ORIGIN.y, camera.at[2]);
          const place = (q, d) => { const v = look(q); return v.multiplyScalar((away - d) / -v.z).applyQuaternion(back); };
          const hips = place([0, 1].map((k) => (kps[11][k] + kps[12][k]) / 2), 0);
          return depth.map((d, i) => (typeof d === 'number' && kps[i] ? place(kps[i], d).z - hips.z : null));
        },
      };
    },
  };
}

/**
 * The camera as the studio looks through it (`src/scene/filmEye.js`): one key, it stands still the whole Track. The
 * studio's lens bends nothing and looks through the picture's middle, so of all such cameras standing there this is the
 * one that draws the flight's part of the chamber nearest to where the film shows it.
 */
export function fixedEye(camera) {
  const { width, height } = camera;
  const { toPicture } = viewOf(camera);
  const inside = ([x, y]) => x >= 0 && x <= width && y >= 0 && y <= height;
  const seen = [0.3, 0.8].flatMap((r) => [0.5, 1.5, 2.5, 3.5].flatMap((y) => Array.from({ length: 12 }, (_, k) => onWall((k * Math.PI) / 6, y, r * CHAMBER.radius))))
    .map((point) => ({ point: new THREE.Vector3(...point), pixel: toPicture(point) }))
    .filter(({ pixel }) => pixel && inside(pixel));
  const at = new THREE.Vector3(...camera.at);
  const turnedBy = ([x, y, z]) => new THREE.Quaternion(...camera.turn).normalize().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z)));
  const misses = (x) => {
    const back = turnedBy(x).invert();
    const focal = camera.focal * Math.exp(x[3]);
    return seen.flatMap(({ point, pixel }) => {
      const v = point.clone().sub(at).applyQuaternion(back);
      return [width / 2 - (focal * v.x) / v.z - pixel[0], height / 2 + (focal * v.y) / v.z - pixel[1]];
    });
  };
  const { x } = seen.length < 4 ? { x: [0, 0, 0, 0] } : levenbergMarquardt(misses, [0, 0, 0, 0], { iterations: 20, h: 1e-5 });
  const round = (v, digits) => Number(v.toFixed(digits));
  const fov = THREE.MathUtils.radToDeg(2 * Math.atan(height / 2 / (camera.focal * Math.exp(x[3]))));
  const key = { t: 0, shot: 0, at: camera.at.map((v) => round(v, 3)), turn: turnedBy(x).toArray().map((v) => round(v, 5)), fov: round(fov, 1) };
  return { aspect: round(width / height, 3), keys: [key] };
}

/** A place on the chamber's wall: `angle` in radians as in dimensions.js, `y` metres above the net. */
export const onWall = (angle, y, radius = CHAMBER.radius) => [radius * Math.cos(angle), y, radius * Math.sin(angle)];

// The doorway as the picture's place where a flight starts and ends: the opening itself, and room for somebody who
// stands in it, a little inside the chamber or behind it in the antechamber.
const DOORWAY = { beside: 0.25, above: 0.15, inside: 0.45, behind: 1.2 };
// Up to where the film may show the flyer (metres). Real chambers are taller than the drawn one (dimensions.js).
const SEEN_UP_TO = 8;

/**
 * Where the film shows the chamber and its doorway, for flights.py: points (pixels) whose convex hulls are those two
 * places, and `metre`, a metre's length in pixels at the chamber's axis.
 */
export function regions(camera) {
  const { toPicture } = viewOf(camera);
  const seen = (points) => points.map(toPicture).filter(Boolean).map((p) => p.map((v) => Math.round(v * 10) / 10));
  const steps = (from, to, n) => Array.from({ length: n + 1 }, (_, k) => from + ((to - from) * k) / n);
  const chamber = steps(0, SEEN_UP_TO, 16).flatMap((y) => steps(0, 2 * Math.PI, 48).map((a) => onWall(a, y)));
  const half = Math.asin((DOOR.width / 2 + DOORWAY.beside) / CHAMBER.radius);
  const door = steps(DOOR.angle - half, DOOR.angle + half, 4).flatMap((a) =>
    [-DOORWAY.inside, DOORWAY.behind].flatMap((off) => [0, DOOR.height + DOORWAY.above].map((y) => onWall(a, y, CHAMBER.radius + off)))
  );
  const away = new THREE.Vector3(...camera.at).distanceTo(new THREE.Vector3(0, Math.min(2, camera.at[1]), 0));
  return { width: camera.width, height: camera.height, chamber: seen(chamber), door: seen(door), metre: camera.focal / away };
}
