/**
 * Which way the flyer looks along a drafted Track, carve by carve: at the tunnel's axis (inface) or at its wall
 * (outface). The first thing to check in a drafted Snake: a body read back to front lies on the film almost as well as
 * the right one, and flies another figure.
 *
 *   node facing.mjs work/stala/<film>/<film>-4.clips.json --figure S-4
 *
 * A flight is cut into carves where it crosses the middle of the tunnel to go round the other way, which a Snake does
 * twice. With the figure's code (`CODES` of src/anim/pool.js) the draft is compared with the rules.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import * as THREE from 'three';
import { defineClip, sampleClip } from '../../src/anim/clip.js';
import { CODES } from '../../src/anim/pool.js';
import { POSES } from '../../src/poses/index.js';
import { applyOverrides } from '../../src/poses/tunable.js';
import { makeRigBuffer, poseRig } from '../../src/scene/rig.js';
import { median } from './fit.mjs';

const WIDE = 0.7; // metres from the axis: a carve is judged only where it is flown this wide, by the middle he turns round
const THROUGH = 0.33; // metres from the axis: this near it he flew through the middle; in a tight carve he passes farther off
const PAST = 0.5; // metres from the axis: or this near it, when he then goes round the other way
const TURNED = THREE.MathUtils.degToRad(60); // back round the axis: from here on it is another carve, less is a wobble
const CLEAR = 0.4; // of 1: a median closer to 0 than this is a carve flown sideways

/**
 * Every `step` seconds of a clip `{ t, x, z, radius, inface }`: where the middle of the torso is, how far from the axis (a
 * flyer leans into a carve, his head flies nearer than his hips), and where the chest looks, 1 = straight at the axis,
 * -1 = at the wall.
 */
export function facingAlong(clip, poseOf, step = 0.05) {
  const tuned = clip.waypoints.map((w) => applyOverrides(poseOf(w.poseId), w.tune ?? {}));
  const rig = makeRigBuffer();
  const [torso, front] = [new THREE.Vector3(), new THREE.Vector3()];
  const rows = [];
  for (let t = clip.waypoints[0].t; t <= clip.waypoints.at(-1).t + 1e-9; t += step) {
    const { pose, orientation, at } = sampleClip(clip, t, null, { poseOf: (_, i) => tuned[i] });
    poseRig(pose, rig, { applyBodyOrientation: false });
    torso.copy(rig.position.neck).multiplyScalar(0.5).applyQuaternion(orientation).add(at);
    front.set(0, 0, 1).applyQuaternion(rig.quaternion.spineC).applyQuaternion(orientation);
    const radius = Math.hypot(torso.x, torso.z);
    const level = Math.hypot(front.x, front.z);
    rows.push({ t, x: torso.x, z: torso.z, radius, inface: radius * level > 1e-6 ? -(torso.x * front.x + torso.z * front.z) / (radius * level) : 0 });
  }
  return rows;
}

/** Where the flight goes from one carve to the next: indices of `rows`. */
function crossings(rows) {
  const nearest = (from, to) => {
    let least = from;
    for (let k = from; k <= to; k++) if (rows[k].radius < rows[least].radius) least = k;
    return least;
  };
  const cuts = [];
  let wide = null; // the last wide moment
  rows.forEach((r, k) => {
    if (r.radius < WIDE) return;
    const least = wide === null ? k : nearest(wide, k);
    if (rows[least].radius < THROUGH) cuts.push(least);
    wide = k;
  });
  // He may also pass the middle by and go round the other way. Turning is counted where he flies wide: near the axis a
  // step to the side is half a turn.
  let gone = 0;
  const round = rows.map((r, k) => {
    const p = rows[k - 1];
    if (p && Math.min(p.radius, r.radius) >= WIDE) gone += Math.atan2(p.x * r.z - p.z * r.x, p.x * r.x + p.z * r.z);
    return gone;
  });
  return [0, ...cuts].flatMap((from, part) => {
    const to = cuts[part] ?? rows.length - 1;
    const found = part ? [from] : [];
    let way = 0; // 1 or -1 once he has gone round far enough to tell
    let [most, least] = [from, from]; // where he had gone the farthest either way
    for (let k = from + 1; k <= to; k++) {
      if (round[k] >= round[most]) most = k;
      if (round[k] <= round[least]) least = k;
      if (round[most] - round[least] < TURNED) continue;
      const now = most > least ? 1 : -1;
      // Out of the middle he often goes on the old way for a moment, so the look for it starts a little before.
      let back = way > 0 ? most : least;
      while (back > from && Math.abs(round[back - 1] - round[way > 0 ? most : least]) < TURNED / 2) back--;
      const middle = nearest(back, k);
      if (way && now !== way && rows[middle].radius < PAST) found.push(middle);
      way = now;
      if (way > 0) least = most; else most = least;
    }
    return found;
  });
}

/** The carves of a flight `{ from, to, face }`, `face` = „inface”, „outface” or „bokiem”; none for one flown by the axis. */
export function carvesOf(rows) {
  const cuts = [0, ...crossings(rows), rows.length - 1];
  return cuts.slice(1).flatMap((to, k) => {
    const own = rows.slice(cuts[k], to + 1).filter((r) => r.radius >= WIDE);
    if (!own.length) return [];
    // The way he flew most of it: after the last one he turns to the door, still wide, and a mean would take that for the carve's.
    const most = median(own.map((r) => r.inface));
    return [{ from: rows[cuts[k]].t, to: rows[to].t, face: most >= CLEAR ? 'inface' : most <= -CLEAR ? 'outface' : 'bokiem' }];
  });
}

/** What the rules ask of a figure's carves; null for a figure that is not a Snake. */
export function facesOf(code) {
  const { group, name } = CODES[code] ?? {};
  // FAI Annex A: a Snake is three carves, all inface but for the middle one of the two Switching Snakes.
  return group === 'snake' ? ['inface', name.includes('Switching') ? 'outface' : 'inface', 'inface'] : null;
}

/** The carves in words, and against the figure when its code is given. */
export function describe(carves, code) {
  const found = carves.map((c) => c.face);
  const text = found.join(' | ') || 'bez carvów';
  const asked = facesOf(code);
  if (!asked) return text;
  if (found.length !== asked.length) return `${text}; uwaga, ${code} ma ${asked.length} carvy, a szkic ${found.length}`;
  const wrong = asked.flatMap((face, k) => (found[k] === face ? [] : [`w ${k + 1}. carvie (${carves[k].from.toFixed(1).replace('.', ',')}–${carves[k].to.toFixed(1).replace('.', ',')} s) ma być ${face}`]));
  return wrong.length ? `${text}; uwaga, ${code}: ${wrong.join(', ')}` : `${text}, jak w ${code}`;
}

/** `describe` for a draft's file (its first clip), flown in these Poses. */
export function readFacing(file, code, poses = POSES) {
  const [{ eye: _, ...clip }] = JSON.parse(readFileSync(file, 'utf8'));
  const by = new Map(poses.map((p) => [p.id, p]));
  return describe(carvesOf(facingAlong(defineClip(clip), (id) => by.get(id))), code);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { figure: { type: 'string' } } });
  if (!positionals.length || (values.figure && !CODES[values.figure])) {
    console.error(`Podaj szkic: node facing.mjs szkic.clips.json [--figure S-4]${values.figure ? `; nie ma figury ${values.figure}` : ''}`);
    process.exitCode = 1;
  } else for (const file of positionals) console.log(`${file}: ${readFacing(file, values.figure)}`);
}
