/**
 * A whole training filmed by a fixed camera, from the film to one drafted Track per flight, with nothing to mark by
 * hand: the film is cut where the flyer went back to the door (flights.py), RTMPose reads him in his silhouette
 * (detect.py), and the measured camera (`cameras/<id>.json`, calibrate.mjs) puts the flight in the tunnel (draft.mjs).
 * Apart from `npm run wideo`, where segments and Poses are marked on any film.
 *
 *   npm run wideo:stala -- film.mp4 --camera flyspot-centreline
 *   npm run wideo:stala -- centreline.mp4 ring.mp4 sideline.mp4 --camera flyspot-centreline,flyspot-ring,flyspot-sideline
 *   npm run wideo:stala -- film.mp4 --camera flyspot-centreline --figures S-1,V-3   # what was flown, in that order
 *   npm run wideo:stala -- film.mp4 --background-only          # the empty chamber, to measure a new camera on
 *
 * Several films of one flight, a camera for each in the same order, are read one by one and then joined (join.mjs): where
 * the lines of sight cross the flyer is, so how far he is and how tall need not be guessed. Around those points a whole
 * manikin is then laid on all the films at once (`manikin/`), which knows front from back and finds the arms; `--points`
 * leaves it out. The first film is the main one: it is cut into flights and the Tracks are seen through its camera; the
 * others lie in `kamery/<camera>/`.
 *
 * With `--figures` each draft holds its figure alone, cut out of the flight where the rules say it begins and ends
 * (facing.mjs); `--whole` keeps the way from the door and back. `--detector blaze` reads the body with BlazePose (blaze.py),
 * where RTMPose's weights cannot be fetched. beside.mjs then puts the films and the drafts side by side.
 *
 * Everything stays on this computer, in `work/stala/<film>/`; the drafts are files for the studio's
 * „Wczytaj analizę (JSON)” and nothing is uploaded or published. Each step skips what is already there, so a film cut
 * in the wrong place is mended by hand: correct `flights` in `flights.json` and run it again (`--again` starts over).
 */
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, existsSync, mkdirSync, openSync, readSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { basename, dirname, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import * as THREE from 'three';
import { CODES } from '../../src/anim/pool.js';
import { definePose } from '../../src/poses/schema.js';
import { CHAMBER } from '../../src/scene/dimensions.js';
import { checkPicture, doubts } from './calibrate.mjs';
import { facingOfPoints, figureSpan, readFacing } from './facing.mjs';
import { cameraFor, loadCamera, regions, viewOf } from './fixed-camera.mjs';
import { awayFromDoor, headAbove, joinKeypoints } from './join.mjs';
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
// Seconds of another camera's film read before and after each flight of the main one. Its own cut would lose the ends:
// from the side the flyer leaves the picture long before he is at the door. The films start within a second of each other.
const AROUND = 2;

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

/** A few letters that tell one film from another of the same name (the cameras' exports are often called alike): its size and first megabyte. */
export function printOf(file) {
  const [start, handle] = [Buffer.alloc(1 << 20), openSync(file, 'r')];
  const read = readSync(handle, start);
  closeSync(handle);
  return createHash('sha256').update(`${statSync(file).size}:`).update(start.subarray(0, read)).digest('hex').slice(0, 6);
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

/**
 * One film read whole into `dir`: cut into flights (`flights.json`), its camera at the film's size (`camera.json`, and
 * `kamera.svg` to see whether it still stands as measured) and the body in the flights (`keypoints.json`). What is
 * already there is not done again. `also` = flights of the main film to read here too, besides this film's own.
 * Returns `{ camera, flights, keypoints }`.
 */
async function readFilm(film, measured, dir, { rate, name, detector, also = [] }) {
  const at = (file) => join(dir, file);
  mkdirSync(dir, { recursive: true });
  for (const doubt of doubts(measured)) console.log(`Uwaga, kamera „${measured.id}”: ${doubt}.`);
  if (!existsSync(at('flights.json'))) {
    writeFileSync(at('regions.json'), JSON.stringify(regions(measured)));
    await tool(`${name}cięcie na loty`, PYTHON, ['flights.py', film, '--regions', at('regions.json'), '--rate', rate, '--out', at('flights.json')]);
  }
  const cut = readJson(at('flights.json'));
  const camera = cameraFor(measured, cut);
  writeJson(at('camera.json'), camera, 1);
  writeFileSync(at('kamera.svg'), checkPicture(camera, at('background.png')));
  const off = tiltOff(cut, camera);
  if (off > MOVED) console.log(`Uwaga, kamera „${measured.id}”: piony komory na filmie leżą o ${off.toFixed(1)}° inaczej niż w kalibracji. Kamera stoi inaczej niż wtedy, zmierz ją jeszcze raz.`);

  // Whole seconds are detected once: a flight mended by hand costs only the seconds it did not have.
  const had = readJson(at('keypoints.json')) ?? { seconds: [], frames: [] };
  const spans = [...cut.flights, ...also.map(({ from, to }) => ({ from: Math.max(0, from - AROUND), to: Math.min(cut.seconds, to + AROUND) }))];
  const missing = missingSeconds(spans, new Set(had.seconds));
  if (missing.ranges) {
    await tool(`${name}punkty ciała`, PYTHON, ['detect.py', film, '--rate', rate, '--ranges', missing.ranges, '--flyer', at('flights.json'), '--model', detector, '--out', at('part.json')]);
    const { frames, ...rest } = readJson(at('part.json'));
    const all = new Map([...had.frames, ...frames].map((f) => [f.i, f]));
    writeJson(at('keypoints.json'), { ...rest, seconds: [...had.seconds, ...missing.seconds], frames: [...all.values()].sort((a, b) => a.i - b.i) });
  }
  return { camera, flights: cut.flights, keypoints: readJson(at('keypoints.json')) ?? had };
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      camera: { type: 'string' }, // one for every film, in the films' order
      'background-only': { type: 'boolean', default: false },
      height: { type: 'string' }, // the flyer's, metres; left out: the rig's, or what several cameras measured
      rate: { type: 'string', default: '12.5' }, // frames read per second of film
      detector: { type: 'string', default: 'rtmpose' }, // or blaze (blaze.py), where RTMPose's weights cannot be fetched
      pose: { type: 'string' }, // one Pose for every flight instead of POSE
      figures: { type: 'string' }, // the flights' codes in order (S-1,S-4,…): each draft is cut to its own and checked against it
      whole: { type: 'boolean', default: false }, // from door to door even when the figure is known
      full: { type: 'boolean', default: false }, // a waypoint every 0.1 s, not simplified
      sam: { type: 'boolean', default: false }, // SAM 3D Body before the fit (body3d.py): hours
      points: { type: 'boolean', default: false }, // several films: the joined points alone, no manikin. Minutes sooner, and worse
      again: { type: 'boolean', default: false },
    },
  });
  // npm runs scripts from the repo's root; the films' paths are meant from where the command was typed.
  const films = positionals.map((file) => resolve(process.env.INIT_CWD ?? '.', file));
  if (!films.length) throw new Error('Podaj film: npm run wideo:stala -- film.mp4 --camera <kamera>');
  for (const film of films) if (!existsSync(film)) throw new Error(`Nie ma pliku ${film}.`);
  if (!existsSync(PYTHON)) throw new Error('Brak środowiska narzędzia: uruchom raz „npm run wideo”, założy je samo.');
  if (!values.camera && !values['background-only']) throw new Error('Podaj kamerę (--camera) albo samo tło do jej zmierzenia (--background-only).');
  const figures = values.figures?.split(',').map((code) => code.trim().toUpperCase()) ?? [];
  const unknown = figures.filter((code) => !CODES[code]);
  if (unknown.length) throw new Error(`Nie ma figury ${unknown.join(', ')}. Kody są jak w FAI, np. --figures S-1,S-2,S-5.`);
  if (!['rtmpose', 'blaze'].includes(values.detector)) throw new Error('--detector to rtmpose albo blaze.');
  const sam = join(BODY3D, 'venv', 'bin', 'python');
  if (values.sam && !existsSync(sam)) throw new Error('SAM 3D Body nie jest zainstalowany: tools/pose-from-video/body3d-setup.sh.');
  if (values.sam && films.length > 1) throw new Error('--sam jest dla jednego filmu: przy kilku kamerach głębię dają same kamery.');

  const id = filmId(films[0]);
  const dir = join(WORK, 'stala', id);
  const at = (name) => join(dir, name);
  const folder = relative(process.env.INIT_CWD ?? '.', dir) || '.';
  if (values.again) rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });

  if (values['background-only']) {
    if (films.length > 1) throw new Error('--background-only robi tło jednego filmu naraz.');
    await tool('Tło', PYTHON, ['flights.py', films[0], '--out', at('film.json')]);
    console.log(`Pusta komora: ${join(folder, 'background.png')}. Zaznacz na niej miejsca komory w cameras/<kamera>.marks.json (opis w calibrate.mjs).`);
    return;
  }

  const cameras = values.camera.split(',').map((name) => loadCamera(name.trim()));
  if (cameras.length !== films.length) throw new Error(`Filmów jest ${films.length}, a kamer ${cameras.length}: podaj je w tej samej kolejności, --camera a,b,c.`);
  if (new Set(cameras.map((c) => c.id)).size < cameras.length) throw new Error('Każdy film musi być z innej kamery.');
  const read = [];
  for (const [k, film] of films.entries()) {
    read.push(await readFilm(film, cameras[k], k ? at(join('kamery', cameras[k].id)) : dir, {
      rate: values.rate, name: films.length > 1 ? `${cameras[k].id}, ` : '', detector: values.detector, also: read[0]?.flights,
    }));
  }
  const [{ camera, flights: spans, keypoints }] = read;
  console.log(`Loty: ${spans.length}. Pliki: ${folder} (flights.jpg pokazuje cięcie, kamera.svg komorę na tle filmu).`);
  if (!spans.length) return;
  if (figures.length && figures.length !== spans.length) console.log(`Uwaga: lotów jest ${spans.length}, a figur w --figures ${figures.length}. Sprawdź cięcie w flights.jpg.`);

  let points = at('keypoints.json');
  let joined = null;
  if (films.length > 1) {
    joined = joinKeypoints(read.map((r) => r.keypoints), read.map((r) => r.camera));
    points = at('joined.keypoints.json');
    writeJson(points, joined);
    for (const { camera: other, off } of joined.sync) console.log(`Zgrane z „${other}”: linie wzroku mijają się o ${(100 * off).toFixed(0)} cm.`);
    if (joined.stature) console.log(`Wzrost flyera z kamer: ${joined.stature.toFixed(2).replace('.', ',')} m.`);
  }

  const flown = spans.map((span) => (joined ? awayFromDoor(joined.frames, span) : span));
  if (joined && !values.points) {
    const job = {
      films: films.map((video, k) => {
        const own = (file) => at(k ? join('kamery', cameras[k].id, file) : file);
        return { video, camera: read[k].camera, keypoints: own('keypoints.json'), silhouettes: own('flights.json'), sync: joined.sync[k - 1] };
      }),
      detector: values.detector, joined: points, flights: flown.map(({ from, to }) => ({ from, to })), radius: CHAMBER.radius, out: at('manikin.keypoints.json'),
    };
    const file = at('manikin.json');
    try {
      if (!existsSync(job.out) || JSON.stringify(readJson(file)) !== JSON.stringify(JSON.parse(JSON.stringify(job)))) {
        rmSync(job.out, { force: true });
        writeJson(file, job);
        await tool('manekin', PYTHON, ['-m', 'manikin', file]);
      }
      points = job.out;
      joined = readJson(points);
    } catch (err) {
      console.log(`Uwaga, bez manekina: ${err.message} Szkice powstają z samych punktów ciała, zwrot i ręce trzeba sprawdzić dokładniej.`);
    }
  }

  const flights = flown.map((whole, k) => {
    const within = ({ from, to }) => (joined ?? keypoints).frames.filter((f) => f.t >= from && f.t <= to);
    const figure = joined && figures[k] && !values.whole ? figureSpan(facingOfPoints(within(whole)), figures[k]) : null;
    const flight = { ...whole, ...figure };
    const own = within(flight);
    const up = (joined && headAbove(own)) ?? headUp(own, camera);
    if (up === null && !values.pose) throw new Error(`Lot ${k + 1}: z tej kamery nie widać, czy flyer jest głową w górę, czy w dół. Podaj Pozycję: --pose <slug>.`);
    return { ...flight, up, whole, figure, label: values.pose ?? POSE[up ? 'up' : 'down'] };
  });
  const catalog = catalogFor(flights, readJson(join(WORK, 'studio', 'poses.json')));
  writeJson(at('catalog.json'), catalog);

  if (values.sam) {
    // Frames already in body3d.json are left as they are, so a run that was stopped goes on where it was.
    await tool('SAM 3D Body', sam, ['body3d.py', films[0], '--keypoints', points, '--camera', at('camera.json'), '--ranges', flights.map(({ from, to }) => `${from}-${to}`).join(','), '--out', at('body3d.json')]);
  }

  // For beside.mjs: which films, through which cameras, and what was flown.
  writeJson(at('films.json'), { films: films.map((video, k) => ({ video, camera: read[k].camera, sync: joined?.sync[k - 1] })), points: basename(points), figures });
  // Drafts of an earlier cut would lie among the new ones, some for flights that are gone.
  for (const name of readdirSync(dir)) if (/-\d+\.(clips|fits)\.json$/.test(name)) rmSync(at(name));
  const print = printOf(films[0]);
  await each(flights, Math.max(1, Math.min(4, availableParallelism() - 1)), async (flight, k) => {
    const name = `${id}-${k + 1}`;
    try {
      await tool('', process.execPath, [
        'draft.mjs', points, '--poses', at('catalog.json'), '--segments', segmentsArg([flight]), '--camera', at('camera.json'),
        ...(values.height ? ['--height', values.height] : []), '--track-only', ...(values.full ? [] : ['--simple']), '--id', name, '--out-dir', dir,
      ]);
      const clips = readJson(at(`${name}.clips.json`));
      const [clip] = clips;
      clip.id = `${clip.id}-${print}`; // the library knows a draft's next version by its id (server/library/packs.py)
      if (figures[k]) { // the studio then lists it by its figure
        clip.label = `${figures[k]} ${CODES[figures[k]].name} (z filmu ${name})`;
        clip.meta.source.code = figures[k];
      }
      writeJson(at(`${name}.clips.json`), clips);
      const part = flight.figure ? `, ${figures[k]} w ${seconds(flight.figure)}` : '';
      console.log(`Lot ${k + 1}: ${seconds(flight.whole)}${part}, ${flight.up === null ? flight.label : flight.up ? 'głową w górę' : 'głową w dół'}, punkty Toru: ${clip.waypoints.length} → ${name}.clips.json`);
      console.log(`  ${readFacing(at(`${name}.clips.json`), figures[k], catalog.map(definePose))}`);
    } catch (err) {
      console.log(`Lot ${k + 1}: ${seconds(flight.whole)}, bez szkicu (${err.message})`);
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
