/**
 * The films and the drafts side by side in one mp4, to check drafts by eye or to show them where there is no studio. On the
 * left the main film and the flyer from close by in another one, on the right the draft from the same two places, and the
 * tunnel from above with an arrow where his chest looks: green to the axis (inface), orange to the wall (outface).
 *
 *   npm run wideo:obok -- tools/pose-from-video/work/stala/<film> [--flights 1,3] [--second flyspot-ring] [--speed 0.5] [--out szkice.mp4]
 *
 * Reads what fixed.mjs left in the folder: `films.json`, the drafts and the flyer's points. Needs a Chromium (Playwright's,
 * `npx playwright install chromium`, or CHROME=/path/to/chrome) and ffmpeg. The flyer is in the picture, so the film stays on
 * this computer like everything else in work/.
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import * as THREE from 'three';
import { defineClip } from '../../src/anim/clip.js';
import { CODES } from '../../src/anim/pool.js';
import { definePose } from '../../src/poses/schema.js';
import { facingAlong, facingOfPoints, piecesOf, toldAs } from './facing.mjs';
import { viewOf } from './fixed-camera.mjs';
import { readJson } from './jobs.mjs';
import { PYTHON } from './pipeline.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const HIGH = 360; // pixels: each of the four pictures
const HALF = 1.15; // metres from his middle to the edge of the close-up, up and down
const EVEN = 0.12; // seconds, one sigma: the close-up follows him this evenly

/**
 * The camera at `at` turned to `place`, as the draft is to be drawn (`{ at, turn, fov }`, the picture 2 * HALF metres high
 * there), and `take`, the 2 x 3 matrix that cuts the same picture (width x HIGH) out of its film. Null where it cannot see him.
 */
export function closeUp(view, place, width) {
  const away = place.clone().sub(view.at);
  const far = away.length();
  away.divideScalar(far);
  const up = new THREE.Vector3(0, 1, 0);
  const right = away.clone().cross(up).normalize();
  const down = away.clone().cross(right);
  const [middle, a, b] = [place, place.clone().addScaledVector(right, 0.02), place.clone().addScaledVector(down, 0.02)].map((p) => view.toPicture(p));
  if (!middle || !a || !b) return null;
  // Pixels of the film for a pixel of the cut, both ways, and its inverse.
  const q = (2 * HALF) / HIGH / 0.02;
  const [m, n, o, p] = [(a[0] - middle[0]) * q, (b[0] - middle[0]) * q, (a[1] - middle[1]) * q, (b[1] - middle[1]) * q];
  const det = m * p - n * o;
  const inverse = [[p / det, -n / det], [-o / det, m / det]];
  const take = inverse.map((row, k) => [...row, (k ? HIGH : width) / 2 - row[0] * middle[0] - row[1] * middle[1]]);
  const turn = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, down.negate(), away.clone().negate()));
  return { view: { at: view.at.toArray(), turn: turn.toArray(), fov: THREE.MathUtils.radToDeg(2 * Math.atan(HALF / far)) }, take };
}

/** Whether the film shows him whole there, or nearly: the middle of him and a little under a metre above and below it. */
const whole = (view, { width, height }, place) => [0, 0.7, -0.7].every((up) => {
  const pixel = view.toPicture([place.x, place.y + up, place.z]);
  return pixel && pixel[0] > 0 && pixel[1] > 0 && pixel[0] < width && pixel[1] < height;
});

/** Where his middle is at second `t`, out of rows of facing.mjs: a bell over EVEN seconds. */
export function middleAt(rows, t) {
  const [sum, all] = [new THREE.Vector3(), rows.map((r) => Math.exp(-0.5 * ((r.t - t) / EVEN) ** 2) + 1e-12)];
  rows.forEach((r, k) => sum.addScaledVector(new THREE.Vector3(r.x, r.y, r.z), all[k]));
  return sum.divideScalar(all.reduce((a, b) => a + b, 0));
}

const run = (command, args) => new Promise((done, failed) => {
  const child = spawn(command, args, { cwd: HERE, stdio: ['ignore', 'inherit', 'inherit'] });
  child.on('error', failed);
  child.on('close', (code) => (code ? failed(new Error(`${command}: błąd ${code}`)) : done()));
});

/** The scene of page.jsx in a browser, `pages` of it at once: each `({ clip, t, view })` -> JPEG. */
async function scene({ first, width, avatar, pages }) {
  const { createServer } = await import('vite');
  const { default: react } = await import('@vitejs/plugin-react');
  const { chromium } = await import('playwright');
  const draft = {
    name: 'draft',
    configureServer(server) { server.middlewares.use('/first.json', (_, answer) => answer.setHeader('content-type', 'application/json').end(JSON.stringify(first))); },
  };
  const server = await createServer({
    configFile: false, root: join(HERE, 'beside'), publicDir: join(ROOT, 'public'), cacheDir: join(ROOT, 'node_modules', '.vite-obok'), logLevel: 'error', appType: 'spa',
    plugins: [react(), draft], server: { host: '127.0.0.1', port: 5198, strictPort: false, hmr: false, fs: { allow: [ROOT] } },
  });
  await server.listen();
  const browser = await chromium.launch({ ...(process.env.CHROME && { executablePath: process.env.CHROME }), args: ['--disable-background-networking', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...(process.getuid?.() === 0 ? ['--no-sandbox'] : [])] });
  const open = async () => {
    const page = await browser.newPage({ viewport: { width, height: HIGH } });
    page.on('pageerror', (err) => console.error(err.message));
    await page.goto(`${server.resolvedUrls.local[0]}?avatar=${avatar}&w=${width}&h=${HIGH}`);
    await page.waitForFunction(() => window.ready, null, { timeout: 180000 });
    // The avatar is a file of a few megabytes, and its loader wakes up only when a picture is asked for.
    for (let k = 0; !(await page.evaluate(() => window.shot(0, { at: [4, 2, 0], turn: [0, 0.7071, 0, 0.7071], fov: 40 }) && window.body)); k++) {
      if (k > 300) throw new Error('Awatar się nie wczytał.');
      await page.waitForTimeout(300);
    }
    let now = null;
    return async ({ clip, t, view }) => {
      if (clip !== now) await page.evaluate((c) => window.load(c), (now = clip));
      return Buffer.from((await page.evaluate(([x, v]) => window.shot(x, v), [t, view])).split(',')[1], 'base64');
    };
  };
  const open_ = [];
  for (let k = 0; k < pages; k++) open_.push(await open()); // one after another: the first one fills Vite's cache
  return { pages: open_, close: async () => { await browser.close(); await server.close(); } };
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      flights: { type: 'string' }, second: { type: 'string' }, speed: { type: 'string', default: '0.5' }, rate: { type: 'string', default: '25' },
      avatar: { type: 'string', default: 'tunnel-red' }, out: { type: 'string' },
    },
  });
  const folder = resolve(process.env.INIT_CWD ?? '.', positionals[0] ?? '');
  const job = readJson(join(folder, 'films.json'));
  if (!positionals.length || !job) throw new Error('Podaj folder po „npm run wideo:stala”: npm run wideo:obok -- tools/pose-from-video/work/stala/<film>');
  const [rate, speed] = [Number(values.rate), Number(values.speed)];
  const records = new Map(readJson(join(folder, 'catalog.json')).map((p) => [p.id, p]));
  const catalog = new Map([...records].map(([slug, p]) => [slug, definePose(p)]));
  const { frames } = readJson(join(folder, job.points));
  const views = job.films.map((f) => viewOf(f.camera));
  const wide = job.films[0].camera.width / job.films[0].camera.height;
  const width = 2 * Math.round((HIGH * Math.min(16 / 9, Math.max(1, wide))) / 2);
  const wanted = values.flights?.split(',').map(Number);
  const drafts = readdirSync(folder).map((name) => name.match(/-(\d+)\.clips\.json$/)).filter(Boolean).map((m) => ({ n: Number(m[1]), file: join(folder, m.input) }))
    .filter(({ n }) => !wanted || wanted.includes(n)).sort((a, b) => a.n - b.n);
  if (!drafts.length) throw new Error(`W ${folder} nie ma takich szkiców.`);

  const temp = mkdtempSync(join(folder, 'obok-'));
  try {
    const shots = [];
    const parts = drafts.map(({ n, file }) => {
      const [{ eye, ...drawn }] = readJson(file);
      const raw = { ...drawn, poses: [...new Set(drawn.waypoints.map((w) => w.poseId))].map((slug) => records.get(slug)) };
      const clip = defineClip(drawn);
      const [start] = clip.meta.source.t;
      const code = CODES[job.figures[n - 1]] ? job.figures[n - 1] : null;
      const poseOf = (id) => catalog.get(id);
      const pieces = toldAs(piecesOf(facingAlong(clip, poseOf), code), code).map(({ from, to, text }) => ({ from, to, text }));
      const flown = facingOfPoints(frames.filter((f) => f.t > start - 1 && f.t < start + clip.waypoints.at(-1).t + 1));
      const others = views.map((view, k) => ({ view, k })).slice(1).filter(({ k }) => !values.second || job.films[k].camera.id === values.second);
      const pictures = facingAlong(clip, poseOf, 1 / rate).map((row) => ({ row, place: flown.length ? middleAt(flown, start + row.t) : null }));
      // The camera that shows him whole for the most of this flight, unless one was asked for.
      const seen = others.map(({ view, k }) => pictures.filter(({ place }) => place && whole(view, job.films[k].camera, place)).length);
      const second = others[seen.indexOf(Math.max(...seen))] ?? null;
      const { at, turn, fov } = eye.keys[0];
      mkdirSync(join(temp, String(n)));
      const rows = pictures.map(({ row, place }, i) => {
        const close = place && second && closeUp(second.view, place, width);
        shots.push({ clip: raw, t: row.t, view: { at, turn, fov }, file: join(temp, String(n), `${i}-a.jpg`) });
        if (close) shots.push({ clip: raw, t: row.t, view: close.view, file: join(temp, String(n), `${i}-b.jpg`) });
        return { t: start + row.t, x: row.x, z: row.z, way: row.way, inface: row.inface, take: close?.take ?? null };
      });
      return { n, code, name: code ? CODES[code].name : '', start, pieces, second: second?.k, rows };
    });

    const { pages, close } = await scene({ first: shots[0].clip, width, avatar: values.avatar, pages: Math.max(1, Math.min(4, availableParallelism() - 1)) });
    let next = 0;
    await Promise.all(pages.map(async (draw) => {
      while (next < shots.length) {
        const k = next++;
        writeFileSync(shots[k].file, await draw(shots[k]));
        if (process.stderr.isTTY && k % 20 === 0) process.stderr.write(`\rszkice: ${Math.round((100 * k) / shots.length)} %   `);
      }
    }));
    await close();

    const out = resolve(process.env.INIT_CWD ?? '.', values.out ?? join(folder, 'szkice-obok-filmu.mp4'));
    writeFileSync(join(temp, 'plan.json'), JSON.stringify({ films: job.films, folder: temp, width, high: HIGH, rate: rate * speed, parts, out }));
    await run(PYTHON, ['beside.py', join(temp, 'plan.json')]);
    console.log(out);
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (!existsSync(PYTHON)) console.error('Brak środowiska narzędzia: uruchom raz „npm run wideo”, założy je samo.');
  main().catch((err) => {
    console.error(err.message);
    process.exit(1); // the page's server may still be up
  });
}
