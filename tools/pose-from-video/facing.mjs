/**
 * What a drafted Track flies, in the words the rules use: carve by carve whether the flyer is head down or head up and
 * looks at the tunnel's axis (inface) or at its wall (outface), and for a Vertical how he goes over and under the Ring.
 * The first thing to check in a draft: a body read back to front lies on the film almost as well as the right one, and
 * flies another figure.
 *
 *   node facing.mjs work/stala/<film>/<film>-4.clips.json --figure S-4
 *
 * A flight is cut into carves where it crosses the middle of the tunnel, goes round the other way or goes on the other
 * way up. With the figure's code (`CODES` of src/anim/pool.js) the draft is compared with the rules. The figure is
 * looked for inside the flight: what he flies between the door and the figure is not its fault.
 *
 * The figures are the FAI's Solo Speed ones (Annex A, 2025), read from the rules. Snakes were checked on real films, Verticals
 * and Mixers so far only on flights drawn by the tests.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import * as THREE from 'three';
import { defineClip, sampleClip } from '../../src/anim/clip.js';
import { CODES } from '../../src/anim/pool.js';
import { POSES } from '../../src/poses/index.js';
import { applyOverrides } from '../../src/poses/tunable.js';
import { COMPETITION } from '../../src/scene/dimensions.js';
import { makeRigBuffer, poseRig } from '../../src/scene/rig.js';
import { median } from './fit.mjs';

const WIDE = 0.7; // metres from the axis: a carve is judged only where it is flown this wide, by the middle he turns round
const THROUGH = 0.33; // metres from the axis: this near it he flew through the middle; in a tight carve he passes farther off
const PAST = 0.5; // metres from the axis: or this near it, when he then goes round the other way
const TURNED = THREE.MathUtils.degToRad(60); // back round the axis: from here on it is another carve, less is a wobble
const CLEAR = 0.4; // of 1: a median closer to 0 than this is a carve flown sideways
const STANDS = 0.5; // of 1, how much of his length is upright: less is belly or back, neither head up nor head down
const FLOWN = 1.7; // metres, a quarter of the way round: less, and he only came by a carve on his way to it
const BESIDE = 0.2; // metres above or below the Ring: nearer to its height he is still where he was
const SHORT = 0.25; // seconds: a shorter look over or under the Ring is a wobble
const ACROSS_BY = 0.3; // metres on both sides of the Centreline's plane: less, and he only leaned over it
const HOLDS = 0.4; // seconds: flown this long another way, it is another carve; shorter, he was on his way over
const STOPS = 0.3; // seconds: the figure's last piece ends where this long something else is flown, and was flown at least as long
const RISEN = 2.4; // metres: a Snake is flown below, and after it he climbs before he goes down to the door
// Seconds kept before and after a figure cut out of its flight. A Mixer is come into and left by half a loop.
const ROOM = { snake: [0.3, 0.4], vertical: [0.5, 0.4], mixer: [1.5, 1.2] };

const _q = new THREE.Quaternion();

/** One row of a flight: the middle of the trunk, his length (hips to neck) and the way of his chest, unit vectors of the tunnel. */
export function rowOf(t, middle, length, chest) {
  const radius = Math.hypot(middle.x, middle.z);
  const level = Math.hypot(chest.x, chest.z);
  return {
    t, x: middle.x, y: middle.y, z: middle.z, radius,
    inface: radius * level > 1e-6 ? -(middle.x * chest.x + middle.z * chest.z) / (radius * level) : 0,
    up: length.y, belly: -chest.y, way: Math.atan2(chest.x, chest.z),
  };
}

/**
 * Every `step` seconds of a clip a row `{ t, x, y, z, radius, inface, up, belly, way }`: where the middle of the torso is,
 * how far from the axis (a flyer leans into a carve, his head flies nearer than his hips), where the chest looks (1 =
 * straight at the axis, -1 = at the wall), how much he is head up (1) or head down (-1), how much his chest looks at the
 * net, and the way it looks round the tunnel's axis (radians).
 */
export function facingAlong(clip, poseOf, step = 0.05) {
  const tuned = clip.waypoints.map((w) => applyOverrides(poseOf(w.poseId), w.tune ?? {}));
  const rig = makeRigBuffer();
  const [middle, length, chest] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const rows = [];
  for (let t = clip.waypoints[0].t; t <= clip.waypoints.at(-1).t + 1e-9; t += step) {
    const { pose, orientation, at } = sampleClip(clip, t, null, { poseOf: (_, i) => tuned[i] });
    poseRig(pose, rig, { applyBodyOrientation: false });
    length.copy(rig.position.neck).applyQuaternion(orientation);
    middle.copy(length).multiplyScalar(0.5).add(at);
    chest.set(0, 0, 1).applyQuaternion(_q.copy(orientation).multiply(rig.quaternion.spineC));
    rows.push(rowOf(t, middle, length.normalize(), chest));
  }
  return rows;
}

/** The same rows straight from frames whose points are known in the tunnel (join.mjs, manikin), a row for every frame with a whole torso. */
export function facingOfPoints(frames) {
  return frames.flatMap(({ t, points }) => {
    if ([5, 6, 11, 12].some((i) => !points?.[i])) return [];
    const at = (i) => new THREE.Vector3(...points[i]);
    const [left, right, hips] = [at(5), at(6), at(11).add(at(12)).multiplyScalar(0.5)];
    const neck = left.clone().add(right).multiplyScalar(0.5);
    const length = neck.clone().sub(hips).normalize();
    const chest = left.sub(right).cross(length);
    if (chest.lengthSq() < 1e-6) return [];
    return [rowOf(t, neck.add(hips).multiplyScalar(0.5), length, chest.normalize())];
  });
}

/** How far he has gone round the axis by every row, radians. Counted where he flies wide: near the axis a step aside is half a turn. */
function roundAxis(rows) {
  let gone = 0;
  return rows.map((r, k) => {
    const p = rows[k - 1];
    if (p && Math.min(p.radius, r.radius) >= WIDE) gone += Math.atan2(p.x * r.z - p.z * r.x, p.x * r.x + p.z * r.z);
    return gone;
  });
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
  // He may also pass the middle by and go round the other way.
  const round = roundAxis(rows);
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

const headOf = (up) => (up >= STANDS ? 'HU' : up <= -STANDS ? 'HD' : null);
const faceOf = (inface) => (inface >= CLEAR ? 'inface' : inface <= -CLEAR ? 'outface' : 'bokiem');
const flownAs = (up, inface) => [headOf(up), faceOf(inface)].filter(Boolean).join(' ');

/**
 * Where a carve goes on the other way up without crossing the middle, as the Mixed Circles do: rows at which he begins to
 * fly the other way up for HOLDS seconds and TURNED round the axis, having flown as long before it.
 */
function changes(rows, from, to) {
  const round = roundAxis(rows);
  const held = [];
  for (let k = from; k <= to; k++) {
    const head = rows[k].radius >= WIDE && headOf(rows[k].up);
    if (!head) continue;
    if (held.at(-1)?.head === head) held.at(-1).to = k; else held.push({ head, from: k, to: k });
  }
  const long = held.filter((h) => rows[h.to].t - rows[h.from].t >= HOLDS && Math.abs(round[h.to] - round[h.from]) >= TURNED);
  return long.slice(1).flatMap((h, k) => (h.head === long[k].head ? [] : [Math.round((long[k].to + h.from) / 2)]));
}

/** One carve out of its rows, null when it was flown by the axis all along. */
function carveOf(rows) {
  const own = rows.filter((r) => r.radius >= WIDE);
  if (!own.length) return null;
  // The way he flew most of it: after the last one he turns to the door, still wide, and a mean would take that for the carve's.
  const [up, inface] = [median(own.map((r) => r.up)), median(own.map((r) => r.inface))];
  return { from: rows[0].t, to: rows.at(-1).t, face: faceOf(inface), head: headOf(up), text: flownAs(up, inface), rows };
}

/**
 * The carves of a flight `{ from, to, face, head, text, rows }`: `face` = „inface”, „outface” or „bokiem”, `head` = „HD”, „HU” or
 * null for one flown neither way up. None for a flight by the axis.
 */
export function carvesOf(rows) {
  const crossed = [0, ...crossings(rows), rows.length - 1];
  const cuts = crossed.flatMap((from, k) => (k + 1 < crossed.length ? [from, ...changes(rows, from, crossed[k + 1])] : [from]));
  return cuts.slice(1).map((to, k) => carveOf(rows.slice(cuts[k], to + 1))).filter(Boolean);
}

/** Carves joined where he goes on round the axis the same way: he flew by the middle, not through it into another one. */
function sameWay(carves) {
  const way = ({ rows }) => Math.sign(roundAxis(rows).at(-1));
  return carves.reduce((out, carve) => {
    const before = out.at(-1);
    if (before && before.text === carve.text && way(before) === way(carve)) out[out.length - 1] = carveOf([...before.rows, ...carve.rows.slice(1)]);
    else out.push(carve);
    return out;
  }, []);
}

/** What he turns through under the Ring, in words, out of the rows flown there. */
function passUnder(rows) {
  const heads = rows.map((r) => headOf(r.up)).filter(Boolean).filter((h, k, all) => h !== all[k - 1]);
  if (heads.length > 2) return 'pod pętlą';
  if (heads.length < 2) return `pod ${heads[0] ?? 'leżąc'}`;
  const lying = rows.filter((r) => Math.abs(r.up) < STANDS);
  return `pod ${median((lying.length ? lying : rows).map((r) => r.belly)) > 0 ? 'brzuchem' : 'plecami'} do ${heads[1]}`;
}

/** How he flies over the Ring, in words. A pirouette is told only while he stands on his head or his feet: lying down, the chest's way round the axis means nothing. */
function passOver(rows) {
  let [spun, before] = [0, null];
  for (const r of rows) {
    const now = headOf(r.up) ? r.way : null;
    if (now !== null && before !== null) spun += Math.atan2(Math.sin(now - before), Math.cos(now - before));
    before = now;
  }
  const turns = Math.round(Math.abs(spun) / Math.PI) * 180;
  return `nad ${headOf(median(rows.map((r) => r.up))) ?? 'leżąc'}${turns ? ` ${turns}` : ''}`;
}

/**
 * How a flight goes over and under the Ring: `{ from, to, over, text, through, rows }`, `text` = the pass in words: over it the
 * way up and the pirouette („nad HD”, „nad HU 180”), under it what he turns through („pod brzuchem do HU”, „pod plecami
 * do HD”, „pod pętlą” for a loop, „pod HD” when he only flies). `through`: he crossed the Centreline's plane on the way.
 */
export function passesOf(rows) {
  const ring = COMPETITION.ring.height;
  const parts = [];
  for (const [k, { y }] of rows.entries()) {
    const over = y > ring + BESIDE ? true : y < ring - BESIDE ? false : (parts.at(-1)?.over ?? y > ring);
    if (parts.at(-1)?.over === over) parts.at(-1).to = k;
    else parts.push({ over, from: k, to: k });
  }
  const long = parts.filter((p) => rows[p.to].t - rows[p.from].t >= SHORT);
  const passes = long.reduce((out, p) => {
    if (out.at(-1)?.over === p.over) out.at(-1).to = p.to; else out.push({ ...p });
    return out;
  }, []);
  const [cx, cz] = [Math.cos(COMPETITION.centrelineAngle), Math.sin(COMPETITION.centrelineAngle)];
  return passes.map(({ over, from, to }) => {
    const own = rows.slice(from, to + 1);
    const aside = own.map((r) => cx * r.z - cz * r.x);
    return { from: own[0].t, to: own.at(-1).t, over, text: over ? passOver(own) : passUnder(own), through: Math.min(...aside) < -ACROSS_BY && Math.max(...aside) > ACROSS_BY, rows: own };
  });
}

const [HD_IN, HD_OUT, HU_IN, HU_OUT] = ['HD inface', 'HD outface', 'HU inface', 'HU outface'];
const [LAYOUT, CLASSIC, LOOPS] = [
  ['nad HD', 'pod brzuchem do HU', 'nad HU', 'pod plecami do HD'],
  ['nad HD 180', 'pod plecami do HU', 'nad HU 180', 'pod plecami do HD'],
  ['nad HD', 'pod pętlą', 'nad HD', 'pod pętlą'],
];
/**
 * What the rules ask of each figure (FAI Solo Speed 2025, Annex A), as `carvesOf` or `passesOf` would tell it. A Mixer's
 * own part only: how it is flown into and out of depends on what stands beside it in the round.
 */
const ASKED = {
  'S-1': [HD_IN, HD_IN, HD_IN], 'S-2': [HD_IN, HD_OUT, HD_IN], 'S-3': [HU_IN, HU_IN, HU_IN], 'S-4': [HU_IN, HU_OUT, HU_IN],
  'S-5': [HD_IN, HU_IN, HD_IN], 'S-6': [HU_IN, HD_IN, HU_IN], 'S-7': [HD_IN, HD_IN, HD_IN], 'S-8': [HU_IN, HU_IN, HU_IN],
  'V-1': LAYOUT, 'V-2': LOOPS, 'V-3': CLASSIC, 'V-4': ['nad HD', 'pod pętlą', 'nad HD 360', 'pod pętlą'],
  'V-5': ['nad HD', 'pod brzuchem do HU', 'nad HU 360', 'pod plecami do HD'], 'V-6': CLASSIC, 'V-7': LOOPS, 'V-8': LAYOUT,
  'M-1': [HD_IN], 'M-2': [HU_IN], 'M-3': [HD_IN, HU_OUT], 'M-4': [HU_OUT, HD_IN], 'M-5': [HD_IN, HD_OUT, HD_IN], 'M-6': [HU_IN, HU_OUT, HU_IN],
  'M-7': [HD_IN, HU_IN, HU_OUT], 'M-8': [HD_IN, HD_IN, HD_IN], 'M-9': [HU_IN, HU_IN, HU_IN],
};
// Verticals flown across the Centreline over the Ring, and the others, which stay on one side of it.
const ACROSS = { 'V-2': true, 'V-6': true, 'V-8': true, 'V-1': false, 'V-3': false, 'V-4': false, 'V-5': false, 'V-7': false };

/** What the rules ask of a figure, piece by piece; null for a code they do not describe. */
export const askedOf = (code) => ASKED[code] ?? null;

const isVertical = (code) => CODES[code]?.group === 'vertical';

/**
 * The flight in the pieces its figure is told in: `{ from, to, text, rows }`. A Vertical is told by the Ring, everything else by
 * carves. In a Snake every carve goes round the other way than the one before it, unless he flew it otherwise.
 */
export function piecesOf(rows, code) {
  if (isVertical(code)) return passesOf(rows);
  const carves = carvesOf(rows);
  if (CODES[code]?.group !== 'snake') return carves;
  const joined = sameWay(carves);
  const wrong = (pieces) => figureIn(pieces, code)?.wrong.length ?? Infinity;
  return wrong(joined) <= wrong(carves) ? joined : carves;
}

const seconds = (t) => t.toFixed(1).replace('.', ',');

/**
 * Until when a figure's last piece is flown as the rules ask (seconds), null when it is not. After it he climbs, turns to
 * the door or stands up for it, and none of that is the figure's.
 */
function flownUntil({ rows, to, text, over }, asked, code) {
  if (!rows) return text === asked ? to : null;
  if (isVertical(code)) {
    if (over) return text === asked ? to : null;
    for (let k = rows.length; k > 1; k--) if ((k === rows.length || headOf(rows[k].up) !== headOf(rows[k - 1].up)) && passUnder(rows.slice(0, k)) === asked) return rows[k - 1].t;
    return null;
  }
  // `since`: from where on he flew nothing else; `right`: seconds of it flown wide as asked. By the axis, where a carve
  // begins, it cannot be told yet.
  let [since, right, stopped, flown] = [0, 0, null, 0];
  for (const [k, r] of rows.entries()) {
    if (k > since && stopped === null) flown += Math.hypot(r.x - rows[k - 1].x, r.y - rows[k - 1].y, r.z - rows[k - 1].z);
    const other = r.radius >= WIDE ? flownAs(r.up, r.inface) !== asked : null;
    if (other || (CODES[code].group === 'snake' && r.y > RISEN)) {
      stopped ??= k;
      if (right >= STOPS && r.t - rows[stopped].t < STOPS) continue;
      if (right >= STOPS && flown >= FLOWN) return rows[stopped].t;
      [since, right, stopped, flown] = [k + 1, 0, null, 0]; // he only came by on his way to it
    } else {
      if (other === false && k) right += r.t - rows[k - 1].t;
      stopped = null;
    }
  }
  return right >= STOPS && flown >= FLOWN ? to : null;
}

/** When the figure's first piece begins (seconds): a carve where he starts to go round its way, not where he comes from the door. */
function flownFrom({ rows, from }, code, until) {
  if (!rows || isVertical(code)) return from;
  const own = rows.filter((r) => r.t <= until);
  const round = roundAxis(own);
  const middle = own.findIndex((r) => r.t >= (own[0].t + until) / 2);
  const way = Math.sign(round.at(-1) - round[middle]) || 1;
  let least = 0;
  round.forEach((v, k) => { if (own[k].radius >= WIDE && v * way <= round[least] * way + 1e-9) least = k; });
  return own[least].t;
}

/**
 * Where in the flight its figure is: `{ first, wrong, from, to }`, the piece it begins with, the pieces (numbers in the figure)
 * flown otherwise than the rules ask, and its seconds. The place where the fewest are wrong, the earliest of those; null when
 * the flight has fewer pieces than the figure. Its first piece is judged from where it begins and its last until it ends.
 */
export function figureIn(pieces, code) {
  const asked = askedOf(code);
  if (!asked || pieces.length < asked.length) return null;
  const places = Array.from({ length: pieces.length - asked.length + 1 }, (_, first) => {
    const own = pieces.slice(first, first + asked.length);
    const until = flownUntil(own.at(-1), asked.at(-1), code);
    const from = flownFrom(own[0], code, own.length > 1 ? own[0].to : until ?? own[0].to);
    const begun = from > own[0].from && carveOf(own[0].rows.filter((r) => r.t >= from))?.text === asked[0];
    const wrong = own.flatMap((piece, k) => {
      const across = ACROSS[code] !== undefined && piece.over && piece.through !== ACROSS[code];
      const right = piece.text === asked[k] || (k === 0 && begun) || (k === own.length - 1 && until !== null);
      return right && !across ? [] : [k];
    });
    return { first, wrong, from, to: until ?? own.at(-1).to };
  });
  return places.reduce((best, p) => (p.wrong.length < best.wrong.length ? p : best));
}

/** The seconds of the flight that hold its figure, with a little room around it; null when it was not flown as the rules ask. */
export function figureSpan(rows, code) {
  const pieces = piecesOf(rows, code);
  const found = figureIn(pieces, code);
  if (!found || found.wrong.length) return null;
  const [before, after] = ROOM[CODES[code].group];
  return { from: Math.max(rows[0].t, found.from - before), to: Math.min(rows.at(-1).t, found.to + after) };
}

/**
 * The pieces, those of the figure that were flown as asked told in the rules' words: the way from the door or back to it may
 * have made the whole of one look otherwise.
 */
export function toldAs(pieces, code) {
  const asked = askedOf(code);
  const found = asked && figureIn(pieces, code);
  if (!found) return pieces;
  return pieces.map((piece, k) => {
    const n = k - found.first;
    return asked[n] && !found.wrong.includes(n) ? { ...piece, text: asked[n] } : piece;
  });
}

/** The pieces in words, and against the figure when its code is given. */
export function describe(pieces, code) {
  const text = toldAs(pieces, code).map((p) => p.text).join(' | ') || (isVertical(code) ? 'bez przelotów nad Ringiem i pod nim' : 'bez carvów');
  const asked = askedOf(code);
  if (!asked) return text;
  const found = figureIn(pieces, code);
  if (!found) return `${text}; uwaga, ${code} to ${asked.join(' | ')}, a szkic ma mniej`;
  const own = pieces.slice(found.first, found.first + asked.length);
  const wrong = found.wrong.map((k) => {
    const piece = own[k];
    const what = piece.text === asked[k] ? `${piece.text} ${ACROSS[code] ? 'przez' : 'bez przejścia przez'} Centreline` : asked[k];
    return `${seconds(piece.from)}–${seconds(piece.to)} s ma być ${what}`;
  });
  if (wrong.length) return `${text}; uwaga, ${code}: ${wrong.join(', ')}`;
  return `${text}, jak w ${code}${own.length < pieces.length ? ` (${seconds(found.from)}–${seconds(found.to)} s)` : ''}`;
}

/** `describe` for a draft's file (its first clip), flown in these Poses. */
export function readFacing(file, code, poses = POSES) {
  const [{ eye: _, ...clip }] = JSON.parse(readFileSync(file, 'utf8'));
  const by = new Map(poses.map((p) => [p.id, p]));
  return describe(piecesOf(facingAlong(defineClip(clip), (id) => by.get(id)), code), code);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { figure: { type: 'string' } } });
  if (!positionals.length || (values.figure && !CODES[values.figure])) {
    console.error(`Podaj szkic: node facing.mjs szkic.clips.json [--figure S-4]${values.figure ? `; nie ma figury ${values.figure}` : ''}`);
    process.exitCode = 1;
  } else for (const file of positionals) console.log(`${file}: ${readFacing(file, values.figure)}`);
}
