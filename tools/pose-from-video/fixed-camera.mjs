/**
 * A camera that stands still by the chamber, measured once: where it is in the tunnel, which way it looks and what
 * its lens does. One file per camera, `cameras/<id>.json`, written by `calibrate.mjs`:
 *
 *   { id, name,
 *     width, height,              the picture it was measured in, pixels
 *     focal, centre: [x, y],      pixels of that picture
 *     distortion: [k1, k2],       OpenCV's radial model (lengths on the picture in units of the focal length)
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

export const CAMERAS = join(dirname(fileURLToPath(import.meta.url)), 'cameras');
// Nearer than this (metres) in front of the camera a point has no sensible place in the picture.
const NEAREST = 0.2;

const isVector = (v, n) => Array.isArray(v) && v.length === n && v.every(Number.isFinite);

/** Whether a `--camera` file is a measured fixed camera; camera.py's files say how a moving one tilted instead. */
export const isFixed = (file) => isVector(file?.at, 3) && isVector(file?.turn, 4);

/** Throws, in words for the terminal, unless `camera` can be used. Returns it. */
export function checkCamera(camera, from = camera?.id ?? 'kamera') {
  const bad = [
    [isFixed(camera), 'at i turn'],
    [camera?.width > 0 && camera?.height > 0, 'width i height'],
    [camera?.focal > 0, 'focal'],
    [isVector(camera?.centre, 2), 'centre'],
    [isVector(camera?.distortion, 2), 'distortion'],
  ].find(([ok]) => !ok);
  if (bad) throw new Error(`Plik kamery ${from} jest niepełny: brakuje pola ${bad[1]}.`);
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

/**
 * How far from the picture's centre (in focal lengths, before bending) the lens' polynomial `r (1 + k1 r² + k2 r⁴)`
 * keeps growing. Further out it folds back and would draw a point from behind the edge into the picture.
 */
function foldOf([k1, k2]) {
  const [a, b] = [5 * k2, 3 * k1]; // slope: 1 + b r² + a r⁴
  const inside = b * b - 4 * a;
  if (inside < 0) return Infinity;
  const roots = a ? [(-b - Math.sqrt(inside)) / (2 * a), (-b + Math.sqrt(inside)) / (2 * a)] : [-1 / b];
  return Math.sqrt(Math.min(...roots.filter((r2) => r2 > 0), Infinity));
}

/** Distance from the picture's centre, in focal lengths, before the lens bent it. */
function unbent(bent, [k1, k2], fold) {
  let r = Math.min(bent, 0.99 * fold);
  for (let i = 0; i < 30; i++) {
    const r2 = r * r;
    const miss = r * (1 + k1 * r2 + k2 * r2 * r2) - bent;
    if (Math.abs(miss) < 1e-10) break;
    r = Math.min(r - miss / (1 + 3 * k1 * r2 + 5 * k2 * r2 * r2), 0.99 * fold);
  }
  return r;
}

const AHEAD = new THREE.Vector3(0, 0, -1);

/**
 * How `camera` sees the tunnel:
 *  - `toPicture(point)`: the pixel [x, y] of a point of the tunnel; null behind the camera or too far aside for its lens;
 *  - `towards(pixel)`: the same camera turned to look straight at that pixel, through a lens that bends nothing.
 *    `turn` = its quaternion in the tunnel, `see(pixel)` = where it draws what the film shows at `pixel`, `film(pixel)`
 *    = the way back. A wide lens stretches whoever is off the picture's middle, away from the middle: fitted as he
 *    was drawn, a flyer 4 m up came out 37 cm too near and 8° aside, turned towards him 0 cm and 0.2°.
 *    `depth(kps, depth)` turns a 3D model's reading of the film's picture along: metres towards the camera from the
 *    middle of the hips, point by point (body3d.py).
 */
export function viewOf(camera) {
  const { width, height, focal, centre, distortion } = camera;
  const [k1, k2] = distortion;
  const fold = foldOf(distortion);
  const at = new THREE.Vector3(...camera.at);
  const turn = new THREE.Quaternion(...camera.turn).normalize();
  const toCamera = turn.clone().invert();
  const p = new THREE.Vector3();

  /** The pixel of `v`, a direction in the camera's own axes (it looks along -Z, y is up). */
  const draw = (v) => {
    if (v.z >= 0) return null;
    const [x, y] = [v.x / -v.z, v.y / v.z]; // the picture's y grows downwards
    const r2 = x * x + y * y;
    if (r2 >= fold * fold) return null;
    const bend = focal * (1 + k1 * r2 + k2 * r2 * r2);
    return [centre[0] + bend * x, centre[1] + bend * y];
  };
  /** The direction a pixel is seen in, the other way round. */
  const look = ([px, py]) => {
    const [x, y] = [(px - centre[0]) / focal, (py - centre[1]) / focal];
    const bent = Math.hypot(x, y);
    const k = bent > 1e-9 ? unbent(bent, distortion, fold) / bent : 1;
    return new THREE.Vector3(k * x, -k * y, -1).normalize();
  };

  return {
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

/** The camera as the studio looks through it (`src/scene/filmEye.js`): one key, it stands still the whole Track. */
export function fixedEye(camera) {
  const round = (v, digits) => Number(v.toFixed(digits));
  const fov = THREE.MathUtils.radToDeg(2 * Math.atan(camera.height / 2 / camera.focal));
  const key = { t: 0, shot: 0, at: camera.at.map((v) => round(v, 3)), turn: camera.turn.map((v) => round(v, 5)), fov: round(fov, 1) };
  return { aspect: round(camera.width / camera.height, 3), keys: [key] };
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
