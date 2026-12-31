/**
 * The way into the tunnel, from the doorway to the first carve, out of a training fixed.mjs has read. One draft for the
 * entrances into head down and one for those into head up, as a Track of their own: in the figures' drafts they are cut off.
 *
 *   npm run wideo:wejscia -- tools/pose-from-video/work/stala/<film> [--out server/library/film-drafts/<date>-wejscia]
 *
 * 1. `steps`: when he left the doorway for good, flight by flight (he also waits in it, and leans out).
 * 2. The manikin once more, this time from the doorway on: `awayFromDoor` left out what is asked for here. The gap in the glass
 *    is told to it (`door`), or it would push him into the chamber.
 * 3. The entrances of one kind are laid over one another and their middle is taken (entrance.py).
 * 4. draft.mjs makes of it a Track; how he stands at its start becomes a Pose of the door, so the library files both under it.
 *
 * It ends where the first Snake pattern starts (src/anim/reference.js), so the two join. Like everything here: files on this
 * computer, nothing uploaded, nothing published.
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { CHAMBER, DOOR } from '../../src/scene/dimensions.js';
import { definePose, poseToJSON } from '../../src/poses/schema.js';
import { applyOverrides } from '../../src/poses/tunable.js';
import { printOf } from './fixed.mjs';
import { headAbove } from './join.mjs';
import { readJson, writeJson } from './jobs.mjs';
import { PYTHON } from './pipeline.mjs';
import { catalogFor } from './studio.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const IN = 0.5; // metres inside the glass: his trunk has left the doorway
const STAYS = 0.8; // seconds: and does not come back
const NEAR = 0.35; // metres inside the glass, at most: before that he stood in the doorway
const BEFORE = 0.85; // seconds kept before he has left it: he stands, leans back and goes
const AFTER = 1.8; // and after: he is settled in by then, and the runs have something to be laid over by
const FINE = 0.4; // of simplify.mjs's allowance: a second of flight with half a somersault in it needs its waypoints
const STANDS = 0.05; // seconds: the first waypoint alone is a Pose of the door
const OUTSIDE = -0.3; // metres inside the glass: farther out the door's frame hides him from the cameras, and the body there is a guess
// Degrees round the axis from the door to where the Snake patterns begin (src/anim/reference.js), in the first corner: he flies past it,
// turns, and the entrance ends when he comes back over it.
const CORNER = 68;
const POSES = { up: 'sit-neutral', down: 'head-down-neutral', door: 'door-neutral' };
export const WAYS = {
  down: { id: 'wejscie-hd', label: 'Wejście do head down', pose: 'W drzwiach, wejście do head down' },
  up: { id: 'wejscie-hu', label: 'Wejście do head up', pose: 'W drzwiach, wejście do head up' },
};

/** How far inside the glass the middle of his trunk is, straight in from the door (metres; negative: still outside). Null when it is not known. */
export function inside(points) {
  const own = [5, 6, 11, 12].map((i) => points?.[i]).filter((p) => p);
  if (own.length < 2) return null;
  const [x, z] = [0, 2].map((k) => own.reduce((sum, p) => sum + p[k], 0) / own.length);
  return CHAMBER.radius - (x * Math.cos(DOOR.angle) + z * Math.sin(DOOR.angle));
}

/** The second at which he leaves the doorway for good in each of `flights`; null where that was not seen. */
export function steps(frames, flights) {
  const rows = frames.map(({ t, points }) => ({ t, deep: inside(points) })).filter(({ deep }) => deep !== null);
  return flights.map(({ from, to }) => {
    const own = rows.filter(({ t }) => t >= from - 2 && t <= Math.min(to, from + 6));
    const k = own.findIndex(({ t, deep }, i) => {
      const [next, last] = [own.filter((r) => r.t > t && r.t <= t + STAYS), own.slice(Math.max(0, i - 6), i)];
      return deep >= IN && next.length >= 4 && next.every((r) => r.deep >= IN) && last.some((r) => t - r.t < 0.6 && r.deep <= NEAR);
    });
    return k < 0 ? null : own[k].t;
  });
}

/** Second in `frames` (entrance.py's) at which he has turned in the first corner and the Snake begins; the last one when he does not turn. */
export function ends(frames) {
  const round = frames.flatMap(({ t, points }) => {
    const own = [5, 6, 11, 12].map((i) => points?.[i]).filter((p) => p);
    const [x, z] = [0, 2].map((k) => own.reduce((sum, p) => sum + p[k], 0));
    return own.length < 2 ? [] : [{ t, past: ((((Math.atan2(z, x) - DOOR.angle) * 180) / Math.PI + 540) % 360) - 180 }];
  });
  const far = round.reduce((a, b) => (b.past > a.past ? b : a));
  return (round.find((r) => r.t > far.t && r.past <= Math.min(CORNER, far.past - 1)) ?? round.at(-1)).t;
}

/** Second in `frames` (entrance.py's) at which he stands in the doorway, where the cameras see him whole. */
export const begins = (frames) => (frames.find(({ points }) => (inside(points) ?? -Infinity) >= OUTSIDE) ?? frames[0]).t;

const run = (command, args) => new Promise((done, failed) => {
  const child = spawn(command, args, { cwd: HERE, stdio: ['ignore', 'inherit', 'inherit'] });
  child.on('error', failed);
  child.on('close', (code) => (code ? failed(new Error(`${args[0]}: błąd ${code}`)) : done()));
});

async function main() {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { out: { type: 'string' } } });
  const from = (path) => resolve(process.env.INIT_CWD ?? '.', path);
  const folder = from(positionals[0] ?? '');
  const at = (name) => join(folder, name);
  const before = readJson(at('manikin.json'));
  if (!positionals.length || !before) throw new Error('Podaj folder po „npm run wideo:stala” z co najmniej dwoma filmami: npm run wideo:wejscia -- tools/pose-from-video/work/stala/<film>');
  const { flights } = readJson(at('flights.json'));
  const joined = readJson(at('joined.keypoints.json'));

  const left = steps(joined.frames, flights);
  left.forEach((t, k) => { if (t === null) console.log(`Lot ${k + 1}: nie widać, kiedy flyer wychodzi z drzwi, pominięty.`); });
  const runs = left.flatMap((t0, k) => (t0 === null ? [] : [{ flight: k + 1, t0, from: t0 - BEFORE, to: t0 + AFTER }]));
  if (!runs.length) throw new Error('W żadnym locie nie widać wejścia.');
  const job = { ...before, flights: runs.map(({ from: a, to: b }) => ({ from: a, to: b })), door: { angle: DOOR.angle, width: DOOR.width }, out: at('entrance.keypoints.json') };
  if (!existsSync(job.out) || JSON.stringify(readJson(at('entrance.json'))) !== JSON.stringify(job)) {
    writeJson(at('entrance.json'), job);
    await run(PYTHON, ['-m', 'manikin', at('entrance.json')]);
  }

  const { frames } = readJson(job.out);
  for (const r of runs) r.way = headAbove(frames.filter(({ t }) => t > r.t0 + 0.8 && t < r.to)) ? 'up' : 'down';
  const ways = Object.keys(WAYS).map((way) => ({ way, name: WAYS[way].label, runs: runs.filter((r) => r.way === way), out: at(`${WAYS[way].id}.keypoints.json`) })).filter((w) => w.runs.length);
  writeJson(at('ways.json'), { points: job.out, ways });
  await run(PYTHON, ['entrance.py', at('ways.json')]);

  const out = values.out ? from(values.out) : folder;
  mkdirSync(out, { recursive: true });
  const date = values.out?.match(/\d{4}-\d{2}-\d{2}/)?.[0] ?? '';
  for (const { way, runs: own } of ways) {
    const { id, label, pose: poseName } = WAYS[way];
    const seen = readJson(at(`${id}.keypoints.json`)).frames;
    const start = begins(seen);
    const segments = [{ from: start, to: start + STANDS, label: POSES.door }, { from: start + STANDS, to: ends(seen), label: POSES[way] }];
    writeJson(at('catalog-wejscia.json'), catalogFor(segments, readJson(join(HERE, 'work', 'studio', 'poses.json'))));
    await run(process.execPath, ['draft.mjs', at(`${id}.keypoints.json`), '--poses', at('catalog-wejscia.json'), '--segments', segments.map((s) => `${s.from.toFixed(2)}-${s.to.toFixed(2)}:${s.label}`).join(','),
      '--camera', at('camera.json'), '--track-only', '--simple', '--within', String(FINE), '--door', '--id', id, '--out-dir', folder]);
    const [clip] = readJson(at(`${id}.clips.json`));
    const key = `${id}-wideo-${date ? date.replaceAll('-', '') : printOf(before.films[0].video)}`;
    const source = { ...clip.meta.source, code: 'ENT', flights: own.map(({ flight }) => flight) };
    const [first] = clip.waypoints;
    const door = {
      ...poseToJSON(definePose({ ...applyOverrides(definePose(readJson(at('catalog-wejscia.json')).find((p) => p.id === POSES.door)), first.tune ?? {}), id: `drzwi-${key}`, name: poseName })),
      meta: { source },
    };
    first.poseId = door.id;
    delete first.tune;
    Object.assign(clip, { id: key, label, meta: { ...clip.meta, source } });
    writeFileSync(join(out, `${id}.poses.json`), `${JSON.stringify([door])}\n`);
    writeFileSync(join(out, `${id}.clips.json`), `${JSON.stringify([clip])}\n`);
    console.log(`${label}: z lotów ${own.map((r) => r.flight).join(', ')}, punkty Toru: ${clip.waypoints.length} → ${relative(process.env.INIT_CWD ?? '.', join(out, `${id}.clips.json`))}`);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
  });
}
