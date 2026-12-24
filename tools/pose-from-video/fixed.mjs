/**
 * A whole training filmed by a fixed camera, from the film to one drafted Track per flight, with nothing to mark by
 * hand: the film is cut where the flyer went back to the door (flights.py), RTMPose reads him in his silhouette
 * (detect.py), and the measured camera (`cameras/<id>.json`, calibrate.mjs) puts the flight in the tunnel (draft.mjs).
 * Apart from `npm run wideo`, where segments and Poses are marked on any film.
 *
 *   npm run wideo:stala -- film.mp4 --camera flyspot-centreline
 *   npm run wideo:stala -- film.mp4 --background-only          # the empty chamber, to measure a new camera on
 *
 * Everything stays on this computer, in `work/stala/<film>/`; the drafts are files for the studio's
 * „Wczytaj analizę (JSON)” and nothing is uploaded or published. Each step skips what is already there, so a film cut
 * in the wrong place is mended by hand: correct `flights` in `flights.json` and run it again (`--again` starts over).
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { basename, dirname, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import * as THREE from 'three';
import { FLYER_HEIGHT } from '../../src/scene/dimensions.js';
import { checkPicture, doubts } from './calibrate.mjs';
import { cameraFor, loadCamera, regions, viewOf } from './fixed-camera.mjs';
import { readJson, writeJson } from './jobs.mjs';
import { BODY3D, PYTHON, missingSeconds, segmentsArg } from './pipeline.mjs';
import { catalogFor } from './studio.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const WORK = join(HERE, 'work');
const UP = new THREE.Vector3(0, 1, 0);
const { radToDeg: deg } = THREE.MathUtils;

// The Pose a flight is fitted from, by which way up the flyer is for most of it. One Pose for the whole Track: the
// player then turns the body the short way, also in a figure that changes between head down and head up.
const POSE = { up: 'sit-neutral', down: 'head-down-neutral' };
// How far (degrees) the verticals of the film's background may lie from the measured camera's: more, and it was moved.
const MOVED = 1.5;
// The share of the background's line length that must agree before its verticals say anything (camera.py).
const SURE = 0.4;

/** The film's name as a folder's and a record's: no spaces, no signs a shell or a slug would mind. */
export const filmId = (file) =>
  basename(file, extname(file)).normalize('NFKD').replace(/\p{M}/gu, '').replace(/ł/g, 'l').replace(/Ł/g, 'L').replace(/\W+/g, '-').replace(/^-|-$/g, '') || 'film';

/**
 * Degrees between the tunnel's vertical as the film's background shows it (`up` of flights.py, for a lens as long as
 * the picture is wide) and as the measured camera has it; null when the background has too few verticals to tell.
 */
export function tiltOff({ up, share }, camera) {
  if (!up || !(share >= SURE)) return null;
  const k = camera.width / camera.focal;
  const seen = new THREE.Vector3(up[0] * k, -up[1] * k, -up[2]).normalize();
  const measured = UP.clone().applyQuaternion(new THREE.Quaternion(...camera.turn).normalize().invert());
  return deg(Math.min(seen.angleTo(measured), seen.negate().angleTo(measured)));
}

/**
 * Whether the flyer is head up for most of these frames (detect.py's): his hips-to-shoulders against the tunnel's
 * vertical as the camera draws it where he is, long and surely seen torsos counting for more. Null when the camera
 * cannot tell: from above or below both ways up look alike.
 */
export function headUp(frames, camera) {
  const view = viewOf(camera);
  let sum = 0;
  let clear = 0;
  for (const { kps } of frames) {
    if (!kps || [5, 6, 11, 12].some((i) => !(kps[i]?.[2] >= 0.3))) continue;
    const middle = (a, b) => [0, 1].map((k) => (kps[a][k] + kps[b][k]) / 2);
    const [shoulders, hips] = [middle(5, 6), middle(11, 12)];
    const aim = view.towards(hips);
    const [s, h] = [aim.see(shoulders), aim.see(hips)];
    const up = UP.clone().applyQuaternion(aim.turn.clone().invert());
    clear = Math.max(clear, Math.hypot(up.x, up.y));
    sum += ((s[0] - h[0]) * up.x + (h[1] - s[1]) * up.y) * Math.min(kps[5][2], kps[6][2], kps[11][2], kps[12][2]);
  }
  return clear < 0.5 || !sum ? null : sum > 0;
}

/** Runs one tool to its end, its `done/todo` lines shown as `name … 40 %`. Resolves with its last line of output. */
function tool(name, command, args) {
  return new Promise((done, failed) => {
    const child = spawn(command, args, { cwd: HERE, stdio: ['ignore', 'pipe', 'pipe'] });
    const live = process.stderr.isTTY && name;
    let [out, err] = ['', ''];
    child.stdout.on('data', (chunk) => (out += chunk));
    child.stderr.on('data', (chunk) => {
      err = (err + chunk).slice(-2000);
      const [, a, b] = [...String(chunk).matchAll(/^(\d+)\/(\d+)\b/gm)].at(-1) ?? [];
      if (live && b) process.stderr.write(`\r${name}: ${Math.round((100 * a) / b)} %   `);
    });
    child.on('error', failed);
    child.on('close', (code) => {
      if (live) process.stderr.write('\r');
      if (code === 0) return done(out.trim().split('\n').at(-1));
      const said = [...err.matchAll(/^(?:[\w.]*Error|ERROR): (.+)$/gm)].at(-1)?.[1] ?? err.trim().split('\n').at(-1);
      failed(new Error(`${name || basename(command)}: ${said || `błąd ${code}`}`));
    });
  });
}

/** `work(item)` for every item, `at` once; the results in order. */
async function each(items, at, work) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(at, items.length) }, async () => {
    while (next < items.length) {
      const k = next++;
      out[k] = await work(items[k], k);
    }
  }));
  return out;
}

const seconds = ({ from, to }) => `${from.toFixed(1)}–${to.toFixed(1)} s`.replaceAll('.', ',');

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      camera: { type: 'string' },
      'background-only': { type: 'boolean', default: false },
      height: { type: 'string', default: String(FLYER_HEIGHT) }, // the flyer's, metres
      rate: { type: 'string', default: '12.5' }, // frames read per second of film
      pose: { type: 'string' }, // one Pose for every flight instead of POSE
      full: { type: 'boolean', default: false }, // a waypoint every 0.1 s, not simplified
      sam: { type: 'boolean', default: false }, // SAM 3D Body before the fit (body3d.py): hours
      again: { type: 'boolean', default: false },
    },
  });
  // npm runs scripts from the repo's root; the film's path is meant from where the command was typed.
  const film = positionals[0] && resolve(process.env.INIT_CWD ?? '.', positionals[0]);
  if (!film || positionals.length > 1) throw new Error('Podaj jeden film: npm run wideo:stala -- film.mp4 --camera <kamera>');
  if (!existsSync(film)) throw new Error(`Nie ma pliku ${film}.`);
  if (!existsSync(PYTHON)) throw new Error('Brak środowiska narzędzia: uruchom raz „npm run wideo”, założy je samo.');
  if (!values.camera && !values['background-only']) throw new Error('Podaj kamerę (--camera) albo samo tło do jej zmierzenia (--background-only).');
  const sam = join(BODY3D, 'venv', 'bin', 'python');
  if (values.sam && !existsSync(sam)) throw new Error('SAM 3D Body nie jest zainstalowany: tools/pose-from-video/body3d-setup.sh.');

  const id = filmId(film);
  const dir = join(WORK, 'stala', id);
  const at = (name) => join(dir, name);
  const folder = relative(process.env.INIT_CWD ?? '.', dir) || '.';
  if (values.again) rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });

  if (values['background-only']) {
    await tool('Tło', PYTHON, ['flights.py', film, '--out', at('film.json')]);
    console.log(`Pusta komora: ${join(folder, 'background.png')}. Zaznacz na niej miejsca komory w cameras/<kamera>.marks.json (opis w calibrate.mjs).`);
    return;
  }

  const measured = loadCamera(values.camera);
  for (const doubt of doubts(measured)) console.log(`Uwaga, kamera „${measured.id}”: ${doubt}.`);
  if (!existsSync(at('flights.json'))) {
    writeFileSync(at('regions.json'), JSON.stringify(regions(measured)));
    await tool('Cięcie na loty', PYTHON, ['flights.py', film, '--regions', at('regions.json'), '--rate', values.rate, '--out', at('flights.json')]);
  }
  const cut = readJson(at('flights.json'));
  const camera = cameraFor(measured, cut);
  writeJson(at('camera.json'), camera, 1);
  writeFileSync(at('kamera.svg'), checkPicture(camera, at('background.png')));
  const off = tiltOff(cut, camera);
  if (off > MOVED) console.log(`Uwaga: piony komory na filmie leżą o ${off.toFixed(1)}° inaczej niż w kalibracji. Kamera stoi inaczej niż wtedy, zmierz ją jeszcze raz.`);
  console.log(`Loty: ${cut.flights.length}. Pliki: ${folder} (flights.jpg pokazuje cięcie, kamera.svg komorę na tle filmu).`);
  if (!cut.flights.length) return;

  // Whole seconds are detected once: a flight mended by hand costs only the seconds it did not have.
  const had = readJson(at('keypoints.json')) ?? { seconds: [], frames: [] };
  const missing = missingSeconds(cut.flights, new Set(had.seconds));
  if (missing.ranges) {
    await tool('Punkty ciała', PYTHON, ['detect.py', film, '--rate', values.rate, '--ranges', missing.ranges, '--flyer', at('flights.json'), '--out', at('part.json')]);
    const { frames, ...rest } = readJson(at('part.json'));
    const all = new Map([...had.frames, ...frames].map((f) => [f.i, f]));
    writeJson(at('keypoints.json'), { ...rest, seconds: [...had.seconds, ...missing.seconds], frames: [...all.values()].sort((a, b) => a.i - b.i) });
  }
  const { frames } = readJson(at('keypoints.json'));

  const flights = cut.flights.map((flight, k) => {
    const up = headUp(frames.filter((f) => f.t >= flight.from && f.t <= flight.to), camera);
    if (up === null && !values.pose) throw new Error(`Lot ${k + 1}: z tej kamery nie widać, czy flyer jest głową w górę, czy w dół. Podaj Pozycję: --pose <slug>.`);
    return { ...flight, up, label: values.pose ?? POSE[up ? 'up' : 'down'] };
  });
  writeJson(at('catalog.json'), catalogFor(flights, readJson(join(WORK, 'studio', 'poses.json'))));

  if (values.sam) {
    // Frames already in body3d.json are left as they are, so a run that was stopped goes on where it was.
    await tool('SAM 3D Body', sam, ['body3d.py', film, '--keypoints', at('keypoints.json'), '--camera', at('camera.json'), '--ranges', flights.map(({ from, to }) => `${from}-${to}`).join(','), '--out', at('body3d.json')]);
  }

  // Drafts of an earlier cut would lie among the new ones, some for flights that are gone.
  for (const name of readdirSync(dir)) if (/-\d+\.(clips|fits)\.json$/.test(name)) rmSync(at(name));
  await each(flights, Math.max(1, Math.min(4, availableParallelism() - 1)), async (flight, k) => {
    const name = `${id}-${k + 1}`;
    try {
      await tool('', process.execPath, [
        'draft.mjs', at('keypoints.json'), '--poses', at('catalog.json'), '--segments', segmentsArg([flight]), '--camera', at('camera.json'),
        '--height', values.height, '--track-only', ...(values.full ? [] : ['--simple']), '--id', name, '--out-dir', dir,
      ]);
      const [clip] = readJson(at(`${name}.clips.json`));
      console.log(`Lot ${k + 1}: ${seconds(flight)}, ${flight.up === null ? flight.label : flight.up ? 'głową w górę' : 'głową w dół'}, punkty Toru: ${clip.waypoints.length} → ${name}.clips.json`);
    } catch (err) {
      console.log(`Lot ${k + 1}: ${seconds(flight)}, bez szkicu (${err.message})`);
      process.exitCode = 1;
    }
  });
  console.log('Szkice wczytasz w studiu, w zakładce „Wideo”: „Wczytaj analizę (JSON)”. Nic nie zostało wysłane.');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
  });
}
