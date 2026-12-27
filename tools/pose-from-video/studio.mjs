/**
 * Local helper for the video app (`npm run wideo`, `src/wideo/`): a link or a file -> the film on this machine ->
 * keypoints of the labelled segments -> draft Pose and Track. It is a Vite dev-server plugin of
 * `vite.wideo.config.js` only, so it exists only on the owner's computer. The built studio (made4.pl) has neither
 * these endpoints nor the page that calls them: other people's films never reach the server, and nothing there
 * downloads or runs.
 *
 *   POST /local/video/films              { url, from?, to?, split? } -> { id }   download in the background (a section;
 *                                        split: two camera views side by side become two films)
 *   PUT  /local/video/films?name=a.mp4   the file's bytes     -> { id }
 *   GET  /local/video/health                                  -> { sam, key, api }
 *   GET  /local/video/poses                                   -> the Pose catalog from production (cached)
 *   GET  /local/video/films/<id>          -> { state, progress, eta, name, film, draft, note, error, segments, focus, every }
 *   POST /local/video/films/<id>/draft   { segments, focus?, every?, upload? }  -> 202   queue (pipeline.mjs)
 *   GET  /local/video/films                                   -> [{ id, position, …status }]  queue first
 *   DELETE /local/video/films/<id>                            -> 200       cancel a queued or running draft
 *   POST /local/video/films/<id>/move    { index }            -> 200       reorder among the waiting drafts
 *   POST /local/video/films/<id>/upload  { as, name }         -> 200       the current draft to production now
 *
 * `state`: download -> film (waiting for segments) -> queued -> detect -> camera -> fit -> body3d -> fit ->
 * drafted, or error / cancelled. `draft` is there from the quick draft on (`kind`: quick, then accurate); the
 * list gives `{ kind, n }`, one film also the draft itself (`poses`, `clip`). `progress` (0–1) and `eta`
 * (seconds, or null) are those of the stage. `focus` `{ t, x, y }` is the flyer clicked on the film (seconds,
 * film pixels), `every` SAM's frame step. `upload` `{ as, name, state, error, text }` is how the draft goes to
 * production (upload.mjs; after the last draft by itself unless `as` is none), `sent` the records it made there. The Pose catalog is the helper's own copy of production's.
 *
 * The film itself is a static file under the project root, which Vite serves with byte ranges; the plugin lets
 * only this computer read the work directory (`inWork`). Drafts run one at a time in a queue; a new film stops
 * nothing. Jobs live on disk (jobs.mjs): started again, the helper queues the unfinished ones.
 */
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { createWriteStream, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, join, posix, relative, sep } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import { POSES } from '../../src/poses/index.js';
import { definePose, poseToJSON } from '../../src/poses/schema.js';
import { median } from './fit.mjs';
import { loadJobs, readJson, saveJob, writeJson } from './jobs.mjs';
import { BODY3D, PYTHON, Refused, runPipeline, segmentsArg } from './pipeline.mjs';
import { createQueue } from './queue.mjs';
import { createRemote } from './remote.mjs';
import { uploadDraft, uploadError } from './upload.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..');
const WORK = join(HERE, 'work', 'studio');
const POSES_CACHE = join(WORK, 'poses.json');
const MAX_UPLOAD = 1024 ** 3;

const LOOPBACK = ['127.0.0.1', '::1', '::ffff:127.0.0.1'];

/**
 * Why a request is turned away, or null. The dev server listens on the whole network (phone tests) and these
 * endpoints download files and start processes, so: only from this computer, only under a local name (a page
 * that re-points its own domain here), and anything but reading only from the studio's own page (another site
 * open in the same browser).
 */
export function refusal({ method, remote, host = '', origin }) {
  if (!LOOPBACK.includes(remote)) return 'tylko z tego komputera';
  if (!/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host)) return 'tylko pod adresem localhost';
  if (method !== 'GET' && origin !== `http://${host}`) return 'tylko z tej aplikacji';
  return null;
}

/**
 * Does the address reach into the tool's work directory (films, frames)? Vite serves the whole project root to
 * the network, also as /@fs/<absolute path>, so every spelling counts; an escape that cannot be read counts too.
 */
export function inWork(url) {
  try {
    return posix.normalize(decodeURIComponent(url)).includes('/pose-from-video/work/');
  } catch {
    return true;
  }
}

// Where one film lives on each site; a profile, a channel or a list is not a film.
const FILM_PATHS = {
  'instagram.com': /^\/(?:[\w.]+\/)?(?:p|reel|reels|tv)\/[\w-]+\/?$/,
  'youtube.com': /^\/(?:watch|shorts\/[\w-]+)\/?$/,
  'youtu.be': /^\/[\w-]+\/?$/,
};

/** The address to hand to yt-dlp, or a refusal: only single films on the sites the tool was tried on. */
export function filmAddress(text) {
  let url;
  try {
    url = new URL(String(text).trim());
  } catch {
    throw new Refused('To nie jest adres filmu.');
  }
  const site = url.hostname.replace(/^(www|m)\./, '');
  if (url.protocol !== 'https:' || !Object.hasOwn(FILM_PATHS, site)) {
    throw new Refused('Obsługiwane są linki z Instagrama i YouTube.');
  }
  const single = FILM_PATHS[site].test(url.pathname) && (!url.pathname.startsWith('/watch') || url.searchParams.get('v'));
  if (!single) throw new Refused('Wklej link do jednego filmu (posta, rolki), nie do profilu ani listy.');
  return url.href;
}

/** A time in the film as typed ("3:56:10", "236:10", "14170"), in seconds; empty is null. */
export function clipTime(text) {
  const typed = String(text ?? '').trim();
  if (!typed) return null;
  if (!/^\d+(?::[0-5]?\d){0,2}(?:\.\d+)?$/.test(typed)) throw new Refused(`„${typed}” to nie czas w filmie (np. 3:56:10).`);
  return typed.split(':').reduce((seconds, part) => seconds * 60 + Number(part), 0);
}

// A section of a long film (a competition stream) is what one flight takes, not a second film.
const LONGEST_SECTION = 600;

/** The part of a linked film to download, `{ start, end }` in seconds, or null for the whole film. */
export function filmSection({ from, to } = {}) {
  const start = clipTime(from);
  const end = clipTime(to);
  if (start === null && end === null) return null;
  if (start === null || end === null) throw new Refused('Podaj oba czasy wycinka: od i do.');
  if (end <= start) throw new Refused('Koniec wycinka musi być po jego początku.');
  if (end - start > LONGEST_SECTION) throw new Refused('Wycinek może mieć najwyżej 10 minut.');
  return { start, end };
}

/** What the app page shows at start. The token only decides `key`: its value never leaves this function. */
export function health({ token, api, samReady }) {
  return { sam: Boolean(samReady), key: Boolean(token), api: api || null };
}

/**
 * The Pose catalog: fetched from production and cached on disk; offline (or without an address) the cache is
 * served, flagged stale. Returns [status, body, headers].
 */
export async function posesAnswer(remote, cachePath) {
  const cached = () => (existsSync(cachePath) ? JSON.parse(readFileSync(cachePath, 'utf8')) : null);
  if (!remote.configured) {
    const list = cached();
    return list
      ? [200, list, { 'X-Wideo-Stale': '1' }]
      : [400, { error: 'Brak WIDEO_API_URL: aplikacja nie wie, skąd wziąć Pozycje.' }, {}];
  }
  try {
    const list = await remote.get('/poses/');
    if (!Array.isArray(list)) throw new Error('Produkcja nie oddała listy Pozycji.');
    mkdirSync(dirname(cachePath), { recursive: true });
    writeFileSync(cachePath, JSON.stringify(list));
    return [200, list, {}];
  } catch (err) {
    const list = cached();
    if (list) return [200, list, { 'X-Wideo-Stale': '1' }];
    const why = err.status ? `serwer odpowiedział ${err.status}` : 'brak połączenia';
    return [502, { error: `Nie udało się pobrać Pozycji z produkcji (${why}) i nie ma kopii na dysku.` }, {}];
  }
}

const samReady = () => existsSync(join(BODY3D, 'venv', 'bin', 'python')) && existsSync(join(BODY3D, 'ckpt', 'model.ckpt'));

/**
 * The Poses a draft starts from, as draft.mjs reads them: those of the segments' labels, from production's
 * records (the helper's cached copy) or, with none there, from the built-in catalog, as the page does.
 */
export function catalogFor(segments, records) {
  const fetched = (records ?? []).flatMap((record) => {
    try {
      return [poseToJSON(definePose(record.data))];
    } catch {
      return [];
    }
  });
  const known = new Map((fetched.length ? fetched : POSES.map(poseToJSON)).map((pose) => [pose.id, pose]));
  return [...new Set(segments.map((s) => s.label))].map((slug) => {
    if (!known.has(slug)) throw new Refused(`Nie ma Pozycji „${slug}” w katalogu: wybierz inną w odcinku.`);
    return known.get(slug);
  });
}

/** What a draft request sets beside its segments, checked: `{ focus, every, upload }`, null where left out. */
export function draftSettings({ focus = null, every = null, upload = null }) {
  if (focus !== null && !['t', 'x', 'y'].every((key) => Number.isFinite(focus?.[key]))) {
    throw new Refused('Nie wiem, którego flyera wskazano: kliknij go na filmie jeszcze raz.');
  }
  if (every !== null && !(Number.isInteger(every) && every >= 1)) throw new Refused('Krok klatek trybu dokładnego to liczba całkowita od 1.');
  if (upload !== null && !(['track', 'figure', 'sequence', 'none'].includes(upload?.as) && typeof upload.name === 'string')) {
    throw new Refused('Nie wiem, jako co wgrać szkic.');
  }
  return { focus: focus && { t: focus.t, x: focus.x, y: focus.y }, every, upload: upload && { as: upload.as, name: upload.name } };
}

const jobs = new Map();
const children = new Set(); // stopped with the dev server
let closing = false; // the dev server is stopping: a tool killed with it must not end its job as failed

/**
 * Runs a tool to the end; `onProgress(done, todo)` follows the `done/todo` lines of its stderr. Rejects with its
 * last line, or as soon as `signal` aborts (the process is killed).
 */
function run(command, args, onProgress, signal) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd: HERE, stdio: ['ignore', 'ignore', 'pipe'], signal });
    children.add(child);
    let tail = '';
    child.stderr.on('data', (chunk) => {
      tail = (tail + chunk).slice(-2000);
      for (const [, done, todo] of String(chunk).matchAll(/^(\d+)\/(\d+)\b/gm)) onProgress?.(Number(done), Number(todo));
    });
    child.on('error', (err) => {
      children.delete(child);
      reject(err);
    });
    child.on('close', (code) => {
      children.delete(child);
      // Stopped with the helper: the job stays as job.json has it and is queued again at the next start.
      if (closing) return;
      if (code === 0) return resolve();
      // The tool's own words: the last "…Error: …" line (Node ends a crash with its version, Python with the
      // exception), else whatever it said last.
      const said = [...tail.matchAll(/^(?:[\w.]*Error|ERROR): (.+)$/gm)].at(-1)?.[1] ?? tail.trim().split('\n').at(-1);
      reject(new Error(said || `${basename(command)} ended with ${code}`));
    });
  });
}

function newJob() {
  const id = randomUUID().slice(0, 8);
  const dir = join(WORK, id);
  mkdirSync(dir, { recursive: true });
  const job = { id, dir, state: 'download', progress: 0 };
  jobs.set(id, job);
  return job;
}

/** The film is in place: its name labels the draft, its path is what the browser plays. From here the job is on disk. */
function filmReady(job, file) {
  saveJob(Object.assign(job, { file: basename(file), name: basename(file, extname(file)), state: 'film', order: Date.now() }));
}

/** A download in the background; whatever goes wrong ends in `state: 'error'` with a message for the tab. */
function work(job, steps) {
  return steps().catch((err) => {
    if (!(err instanceof Refused)) console.error(`[video-studio] ${job.id}:`, err.message);
    Object.assign(job, { state: 'error', error: err.message });
  });
}

// Drafts wait here (a download is light and does not). The upload is network work: it goes on beside the queue.
const queue = createQueue({
  work: async (job, signal) => {
    await runPipeline(job, { run, signal, hasSam: samReady() });
    if (job.state === 'drafted' && job.upload && job.upload.as !== 'none' && key) send(job);
  },
});

let remote = createRemote(); // set by the plugin from the owner's settings
let key = false;

/**
 * The job's current draft to production as `job.upload.as`. Never throws: the outcome lands in `job.upload`
 * (`uploaded` with the records in `job.sent`, or `unsent` with the reason) and the draft stays as it was.
 */
async function send(job) {
  const draft = draftOf(job);
  // One upload of a job at a time: two at once would pick the same free name, and the second would overwrite.
  if (!draft || job.upload?.state === 'uploading') return;
  const names = new Map((readJson(join(job.dir, 'catalog.json')) ?? []).map((pose) => [pose.id, pose.name]));
  saveJob(Object.assign(job, { upload: { as: job.upload.as, name: job.upload.name, state: 'uploading' } }));
  let saved = [];
  try {
    const done = await uploadDraft({ as: job.upload.as, name: job.upload.name || job.name, film: job.name }, draft.clip, {
      remote,
      poseName: (id) => names.get(id) ?? id,
    });
    saved = done.saved;
    Object.assign(job.upload, { state: 'uploaded', text: done.text });
  } catch (err) {
    saved = err.saved ?? [];
    if (!(err instanceof Refused) && !err.status) console.error(`[video-studio] ${job.id} upload:`, err.message);
    Object.assign(job.upload, { state: 'unsent', error: uploadError(err) });
  }
  saveJob(Object.assign(job, { sent: [...(job.sent ?? []), ...saved] }));
}

/** The queue's order on disk, so the helper started again keeps it. */
function keepOrder() {
  const queued = queue.list();
  const stamps = queued.map((job) => job.order).sort((a, b) => a - b);
  queued.forEach((job, k) => {
    if (job.order !== stamps[k]) saveJob(Object.assign(job, { order: stamps[k] }));
  });
}

function download(url, { section, split } = {}) {
  const job = newJob();
  work(job, async () => {
    // The size limit is the whole film's; a section of a four-hour stream is small, the stream is not.
    const args = ['fetch.py', url, '--out', job.dir, ...(section ? ['--start', section.start, '--end', section.end] : ['--max-mb', 300])];
    try {
      await run(PYTHON, [...args.map(String), ...(split ? ['--split'] : [])]);
    } catch (err) {
      throw new Refused(`Nie udało się pobrać filmu (${err.message}).`);
    }
    // Split, fetch.py leaves "<id>.lewy.mp4" and "<id>.prawy.mp4": the right view becomes a job of its own.
    const [film, right] = readdirSync(job.dir).filter((name) => name.endsWith('.mp4')).sort();
    if (!film) throw new Refused('Nie udało się pobrać filmu: za duży albo niedostępny bez logowania.');
    filmReady(job, join(job.dir, film));
    if (split && right) {
      const other = newJob();
      renameSync(join(job.dir, right), join(other.dir, right));
      filmReady(other, join(other.dir, right));
    }
  });
  return job;
}

async function upload(req, name) {
  if (!(Number(req.headers['content-length']) <= MAX_UPLOAD)) throw new Refused('Film jest za duży (limit 1 GB).');
  const safe = basename(String(name || 'film.mp4')).replace(/[^\w.-]+/g, '_');
  const known = ['.mp4', '.mov', '.m4v', '.webm', '.mkv'].includes(extname(safe).toLowerCase());
  const job = newJob();
  const file = join(job.dir, known ? safe : `${safe}.mp4`);
  try {
    await pipeline(req, createWriteStream(file));
  } catch {
    // The page went away halfway (closed, opened again): half a film is no job, in the list or on disk.
    jobs.delete(job.id);
    rmSync(job.dir, { recursive: true, force: true });
    throw new Refused('Film nie doszedł w całości: wybierz go jeszcze raz.');
  }
  filmReady(job, file);
  return job;
}

/**
 * Queues the film's draft with these settings (pipeline.mjs does the work). Asked again while it counts, the
 * film starts over at the head of the queue and its stages skip what still holds; one that waits keeps its place.
 */
function draft(job, body) {
  if (!job.file) throw new Refused('Film jeszcze się przetwarza.');
  segmentsArg(body.segments);
  const segments = body.segments.map(({ from, to, label }) => ({ from, to, label }));
  const settings = draftSettings(body);
  writeJson(join(job.dir, 'catalog.json'), catalogFor(segments, readJson(POSES_CACHE)));

  const running = queue.current() === job;
  if (running) queue.cancel(job.id);
  if (!queue.list().includes(job)) job.order = Date.now();
  Object.assign(job, { ...settings, segments, state: 'queued', progress: 0, eta: null, error: undefined, note: undefined, draft: null });
  queue.add(job);
  if (running) queue.move(job.id, 0);
  keepOrder();
  saveJob(job);
}

/** The jobs as the tab lists them: the queue first (`position` 0 = running, -1 = not queued), then the rest, newest first. */
function filmList() {
  const queued = queue.list();
  const rest = [...jobs.values()].filter((job) => !queued.includes(job)).sort((a, b) => (b.order ?? 0) - (a.order ?? 0)); // newest first
  return [...queued, ...rest].map((job) => ({ id: job.id, position: queued.indexOf(job), ...status(job) }));
}

/**
 * How sure the draft is over the film: for each frame its least sure arm or leg joint, `{ t, joint, sure }`.
 * Each joint is the median of the frames `REACH` seconds around, as single frames flicker.
 */
export function surety(frames, REACH = 0.25) {
  // Every joint of the film, not of one frame: a limb out of sight has no key there, which is as unsure as it gets.
  const joints = [...new Set(frames.flatMap((f) => Object.keys(f.confidence)))].filter((key) => /^(shoulder|elbow|hip|knee)_/.test(key));
  // Overlapping segments fit their shared frames once each; the film has each instant once.
  const times = [...new Set(frames.map((f) => f.t))].sort((a, b) => a - b);
  return times.map((t) => {
    const near = frames.filter((f) => Math.abs(f.t - t) <= REACH);
    const [joint, sure] = joints
      .map((key) => [key, median(near.map((f) => f.confidence[key] ?? 0))])
      .reduce((a, b) => (b[1] < a[1] ? b : a), [null, 1]);
    return { t, joint, sure };
  });
}

const drafts = new Map(); // id -> the draft as last read from its files: { kind, n, poses, clip, sure }

/** The draft itself, from the files draft.mjs left; null while they are being rewritten. */
function draftOf(job) {
  if (drafts.get(job.id)?.n !== job.draft.n) {
    try {
      const read = (kind) => readJson(join(job.dir, `${job.name}.${kind}.json`));
      drafts.set(job.id, { ...job.draft, poses: read('poses'), clip: read('clips')[0], sure: surety(read('fits')) });
    } catch {
      return null;
    }
  }
  return drafts.get(job.id);
}

/**
 * What the page gets of a job; `full` (one film asked for, not the list) adds the draft itself. The settings of
 * its last draft request come along, so a page opened again shows them.
 */
export const status = (job, full) => ({
  state: job.state,
  progress: job.progress ?? 0,
  eta: job.eta ?? null,
  name: job.name,
  film: job.file && `/${relative(ROOT, join(job.dir, job.file)).split(sep).join('/')}`,
  draft: (job.draft && (full ? draftOf(job) : job.draft)) ?? undefined,
  note: job.note,
  error: job.error,
  upload: job.upload ?? undefined,
  sent: job.sent,
  segments: job.segments,
  focus: job.focus,
  every: job.every,
});

async function json(req) {
  if (!/^application\/json\b/.test(req.headers['content-type'] ?? '')) throw new Refused('Oczekiwano JSON.');
  let text = '';
  for await (const chunk of req) {
    text += chunk;
    if (text.length > 5e6) throw new Refused('Za duże zapytanie.');
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new Refused('Oczekiwano JSON.');
  }
}

/** One request to `/local/video` (the mount point is already cut off `req.url`): [status, body]. */
async function answer(req, options) {
  const url = new URL(req.url, 'http://local');
  const [, films, id, action] = url.pathname.split('/');
  if (films === 'health' && !id) {
    if (req.method !== 'GET') return [405, { error: 'Nie ta metoda.' }];
    return [200, health({ ...options, samReady: samReady() })];
  }
  if (films === 'poses' && !id) {
    if (req.method !== 'GET') return [405, { error: 'Nie ta metoda.' }];
    return posesAnswer(options.remote, POSES_CACHE);
  }
  if (films !== 'films') return [404, { error: 'Nie ma takiego adresu.' }];
  if (!existsSync(PYTHON)) throw new Refused('Brakuje środowiska narzędzia: tools/pose-from-video/README.md, „Instalacja”.');
  if (!id) {
    if (req.method === 'POST') {
      const asked = Object(await json(req));
      return [201, { id: download(filmAddress(asked.url), { section: filmSection(asked), split: asked.split === true }).id }];
    }
    if (req.method === 'PUT') return [201, { id: (await upload(req, url.searchParams.get('name'))).id }];
    if (req.method === 'GET') return [200, filmList()];
    return [405, { error: 'Nie ta metoda.' }];
  }
  const job = jobs.get(id);
  if (!job) return [404, { error: 'Nie ma takiego filmu. Dodaj go jeszcze raz.' }];
  if (!action && req.method === 'GET') return [200, status(job, true)];
  if (action === 'draft' && req.method === 'POST') {
    draft(job, Object(await json(req)));
    return [202, status(job)];
  }
  if (!action && req.method === 'DELETE') {
    if (!queue.cancel(id)) throw new Refused('Tego filmu nie ma w kolejce.');
    saveJob(Object.assign(job, { state: 'cancelled', progress: 0, eta: null, error: undefined }));
    return [200, status(job)];
  }
  if (action === 'move' && req.method === 'POST') {
    const { index } = Object(await json(req));
    if (!Number.isInteger(index)) throw new Refused('Nie podano miejsca w kolejce.');
    if (!queue.move(id, index)) throw new Refused('Tego filmu nie ma w kolejce albo już się liczy.');
    keepOrder();
    return [200, status(job)];
  }
  if (action === 'upload' && req.method === 'POST') {
    const { upload } = draftSettings({ upload: Object(await json(req)) });
    if (upload.as === 'none') throw new Refused('Wybierz, jako co wgrać szkic.');
    if (!key) throw new Refused('Brak klucza produkcji (WIDEO_API_TOKEN): szkicu nie ma czym wgrać.');
    if (!job.draft) throw new Refused('Szkicu jeszcze nie ma.');
    if (job.upload?.state === 'uploading') throw new Refused('Ten szkic właśnie się wgrywa.');
    job.upload = upload;
    await send(job);
    return [200, status(job, true)];
  }
  return [405, { error: 'Nie ta metoda.' }];
}

export default function videoStudio({ api, token } = {}) {
  remote = createRemote({ api, token });
  key = Boolean(token);
  return {
    name: 'video-studio',
    apply: 'serve',
    async configureServer(server) {
      // The jobs of the last run: the unfinished ones go back to the queue, in their order.
      for (const job of await loadJobs(WORK)) {
        jobs.set(job.id, Object.assign(job, { progress: 0, eta: null }));
        if (job.upload?.state === 'uploading') Object.assign(job.upload, { state: 'unsent', error: 'Wgrywanie przerwało zatrzymanie pomocnika. Sprawdź bibliotekę i ponów.' });
        if (job.state === 'queued') queue.add(job);
      }
      // Before Vite's own file serving: films in the work directory are for this computer only.
      server.middlewares.use((req, res, next) => {
        const local = { method: 'GET', remote: req.socket.remoteAddress, host: req.headers.host };
        if (!inWork(req.url) || !refusal(local)) return next();
        res.writeHead(403).end();
      });
      server.middlewares.use('/local/video', (req, res) => {
        const send = (code, body, headers = {}) => {
          res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers });
          res.end(JSON.stringify(body));
        };
        const why = refusal({
          method: req.method,
          remote: req.socket.remoteAddress,
          host: req.headers.host,
          origin: req.headers.origin,
        });
        if (why) return send(403, { error: `Pomocnik wideo działa ${why}.` });
        answer(req, { api, token, remote }).then(
          ([code, body, headers]) => send(code, body, headers),
          (err) => {
            if (!(err instanceof Refused)) console.error('[video-studio]', err);
            send(err instanceof Refused ? 400 : 500, { error: err.message });
          }
        );
      });
      server.httpServer?.on('close', () => {
        closing = true;
        children.forEach((child) => child.kill());
      });
    },
  };
}
