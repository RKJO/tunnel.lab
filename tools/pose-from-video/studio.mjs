/**
 * Local helper for the video app (`npm run wideo`, `src/wideo/`): a link or a file -> the film on this machine ->
 * keypoints of the labelled segments -> draft Pose and Track. It is a Vite dev-server plugin of
 * `vite.wideo.config.js` only, so it exists only on the owner's computer. The built studio (made4.pl) has neither
 * these endpoints nor the page that calls them: other people's films never reach the server, and nothing there
 * downloads or runs.
 *
 *   POST /local/video/films              { url }              -> { id }   download in the background
 *   PUT  /local/video/films?name=a.mp4   the file's bytes     -> { id }
 *   GET  /local/video/health                                  -> { sam, key, api }
 *   GET  /local/video/poses                                   -> the Pose catalog from production (cached)
 *   GET  /local/video/films/<id>                             -> { state, progress, film, name, draft, error }
 *   POST /local/video/films/<id>/draft   { segments, poses }  -> 202       queue: detect what is missing, then fit
 *   GET  /local/video/films                                   -> [{ id, position, …status }]  queue first
 *   DELETE /local/video/films/<id>                            -> 200       cancel a queued or running draft
 *   POST /local/video/films/<id>/move    { index }            -> 200       reorder among the waiting drafts
 *
 * `state`: download -> film (waiting for segments) -> queued -> detect -> fit -> drafted, or error / cancelled. The film itself is a
 * static file under the project root, which Vite serves with byte ranges; the plugin lets only this computer
 * read the work directory (`inWork`). Drafts run one at a time in a queue; a new film stops nothing.
 */
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { createWriteStream, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, join, posix, relative, sep } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import { createQueue } from './queue.mjs';
import { createRemote } from './remote.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..');
const WORK = join(HERE, 'work', 'studio');
const PYTHON = join(HERE, 'venv', 'bin', 'python');
const MAX_UPLOAD = 1024 ** 3;
const RATE = 10; // frames detected per second of film

/** A message meant for the tab, as opposed to a bug: answered with 400 and shown as is. */
class Refused extends Error {}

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

const hundredths = (seconds) => Math.round(seconds * 100) / 100;

/** The studio's segments as draft.mjs takes them (`0.5-9:belly-neutral,…`); anything else is refused. */
export function segmentsArg(segments) {
  if (!Array.isArray(segments) || !segments.length) throw new Refused('Zaznacz co najmniej jeden odcinek.');
  return segments
    .map(({ from, to, label }) => {
      if (!(Number.isFinite(from) && Number.isFinite(to) && from >= 0 && to - from >= 0.1)) {
        throw new Refused('Odcinek musi mieć koniec po początku.');
      }
      if (!/^[\w-]+$/.test(label ?? '')) throw new Refused('Odcinek nie ma Pozycji.');
      return `${hundredths(from)}-${hundredths(to)}:${label}`;
    })
    .join(',');
}

/**
 * Whole seconds of film the segments touch and `have` lacks, as `from-to` runs for `detect.py --ranges`
 * (null: nothing to detect). Detection is cached by the second: moving a segment's edge costs a second of
 * film, not the whole segment again.
 */
export function missingSeconds(segments, have) {
  const need = new Set();
  for (const { from, to } of segments) for (let s = Math.floor(from); s < to; s++) if (!have.has(s)) need.add(s);
  const seconds = [...need].sort((a, b) => a - b);
  const runs = [];
  for (const s of seconds) {
    if (runs.length && runs.at(-1)[1] === s) runs.at(-1)[1] = s + 1;
    else runs.push([s, s + 1]);
  }
  return { seconds, ranges: runs.length ? runs.map(([a, b]) => `${a}-${b}`).join(',') : null };
}

/**
 * The whole seconds `camera.py` has to read for these segments, as [from, to], or null when the span already read
 * (`filmed`) holds them all. One run covers everything from the first segment to the last, the film between
 * them too: the cuts are counted along the way, and the camera costs a tenth of a second per frame, not two.
 */
export function cameraSpan(segments, filmed) {
  const span = [Math.floor(Math.min(...segments.map((s) => s.from))), Math.ceil(Math.max(...segments.map((s) => s.to)))];
  return filmed && filmed[0] <= span[0] && filmed[1] >= span[1] ? null : span;
}

const BODY3D = join(HERE, 'body3d');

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

const jobs = new Map();
const children = new Set(); // stopped with the dev server

/**
 * Runs a tool to the end; `onProgress(done, todo)` follows detect.py's stderr. Rejects with its last line, or
 * as soon as `signal` aborts (the process is killed).
 */
function run(command, args, onProgress, signal) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd: HERE, stdio: ['ignore', 'ignore', 'pipe'], signal });
    children.add(child);
    let tail = '';
    child.stderr.on('data', (chunk) => {
      tail = (tail + chunk).slice(-2000);
      for (const [, done, todo] of String(chunk).matchAll(/^(\d+)\/(\d+)$/gm)) onProgress?.(Number(done), Number(todo));
    });
    child.on('error', (err) => {
      children.delete(child);
      reject(err);
    });
    child.on('close', (code) => {
      children.delete(child);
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
  const job = { id, dir, state: 'download', progress: 0, have: new Set(), frames: new Map(), meta: null, filmed: null };
  jobs.set(id, job);
  return job;
}

/** The film is in place: its name labels the draft, its path is what the browser plays. */
function filmReady(job, file) {
  Object.assign(job, { file, name: basename(file, extname(file)), state: 'film' });
}

/** Background work of a job; whatever goes wrong ends in `state: 'error'` with a message for the tab. */
function work(job, steps, signal) {
  return steps(signal).catch((err) => {
    if (signal?.aborted) return Object.assign(job, { state: 'cancelled', progress: 0, error: undefined });
    if (!(err instanceof Refused)) console.error(`[video-studio] ${job.id}:`, err.message);
    Object.assign(job, { state: 'error', error: err.message });
  });
}

// Drafts wait here (a download is light and does not): a queued item is { id, job, steps }.
const queue = createQueue({ work: ({ job, steps }, signal) => work(job, steps, signal) });

function download(url) {
  const job = newJob();
  work(job, async () => {
    try {
      await run(PYTHON, ['fetch.py', url, '--out', job.dir, '--max-mb', '300']);
    } catch (err) {
      throw new Refused(`Nie udało się pobrać filmu (${err.message}).`);
    }
    const film = readdirSync(job.dir).find((name) => name.endsWith('.mp4'));
    if (!film) throw new Refused('Nie udało się pobrać filmu: za duży albo niedostępny bez logowania.');
    filmReady(job, join(job.dir, film));
  });
  return job;
}

async function upload(req, name) {
  if (!(Number(req.headers['content-length']) <= MAX_UPLOAD)) throw new Refused('Film jest za duży (limit 1 GB).');
  const safe = basename(String(name || 'film.mp4')).replace(/[^\w.-]+/g, '_');
  const known = ['.mp4', '.mov', '.m4v', '.webm', '.mkv'].includes(extname(safe).toLowerCase());
  const job = newJob();
  const file = join(job.dir, known ? safe : `${safe}.mp4`);
  await pipeline(req, createWriteStream(file));
  filmReady(job, file);
  return job;
}

/** Detects the seconds the segments need and the job lacks, then fits: the result lands in `job.draft`. */
function draft(job, { segments, poses }) {
  if (!['film', 'drafted', 'error', 'cancelled'].includes(job.state) || !job.file) throw new Refused('Film jeszcze się przetwarza.');
  const arg = segmentsArg(segments);
  if (!Array.isArray(poses) || !poses.length) throw new Refused('Brakuje Pozycji, od których liczyć szkic.');
  Object.assign(job, { state: 'queued', progress: 0, error: undefined });

  const steps = async (signal) => {
    job.state = 'detect';
    const { seconds, ranges } = missingSeconds(segments, job.have);
    if (ranges) {
      const part = join(job.dir, 'part.json');
      await run(PYTHON, ['detect.py', job.file, '--rate', String(RATE), '--ranges', ranges, '--out', part], (done, todo) => {
        job.progress = done / todo;
      }, signal);
      const { frames, ...meta } = JSON.parse(readFileSync(part, 'utf8'));
      job.meta = meta;
      for (const frame of frames) job.frames.set(frame.i, frame);
      seconds.forEach((s) => job.have.add(s));
    }
    const keypoints = join(job.dir, 'keypoints.json');
    const frames = [...job.frames.values()].sort((a, b) => a.i - b.i);
    writeFileSync(keypoints, JSON.stringify({ ...job.meta, video: job.name, frames }));
    const catalog = join(job.dir, 'catalog.json');
    writeFileSync(catalog, JSON.stringify(poses));

    // The film's camera (tilt, cuts, lens) for the Track. Without it the draft still comes out, read the old way.
    const camera = join(job.dir, 'camera.json');
    const span = cameraSpan(segments, job.filmed);
    if (span) {
      Object.assign(job, { state: 'camera', progress: 0 });
      try {
        await run(PYTHON, ['camera.py', job.file, '--rate', String(RATE), '--ranges', span.join('-'), '--out', camera], (done, todo) => {
          job.progress = done / todo;
        }, signal);
        job.filmed = span;
      } catch (err) {
        if (signal.aborted) throw err;
        console.warn(`camera.py: ${err.message}`);
        job.filmed = null;
      }
    }

    job.state = 'fit';
    try {
      await run(process.execPath, ['draft.mjs', keypoints, '--poses', catalog, '--segments', arg, '--out-dir', job.dir, ...(job.filmed ? ['--camera', camera] : [])], undefined, signal);
    } catch (err) {
      if (signal.aborted) throw err;
      const empty = err.message.match(/no fitted frames in ([\d.]+)-([\d.]+) s/);
      throw new Refused(empty ? `W odcinku ${empty[1]}–${empty[2]} s nie widać sylwetki.` : `Szkic się nie udał (${err.message}).`);
    }
    const read = (kind) => JSON.parse(readFileSync(join(job.dir, `${job.name}.${kind}.json`), 'utf8'));
    Object.assign(job, { state: 'drafted', draft: { n: Date.now(), poses: read('poses'), clip: read('clips')[0] } });
  };
  queue.add({ id: job.id, job, steps });
}

/** The jobs as the tab lists them: the queue first (`position` 0 = running, -1 = not queued), then the rest. */
function filmList() {
  const queued = queue.list().map(({ job }) => job);
  const rest = [...jobs.values()].filter((job) => !queued.includes(job));
  return [...queued, ...rest].map((job) => ({ id: job.id, position: queued.indexOf(job), ...status(job) }));
}

const status = ({ state, progress, file, name, draft: drafted, error }) => ({
  state,
  progress,
  name,
  film: file && `/${relative(ROOT, file).split(sep).join('/')}`,
  draft: state === 'drafted' ? drafted : undefined,
  error,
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
    return posesAnswer(options.remote, join(WORK, 'poses.json'));
  }
  if (films !== 'films') return [404, { error: 'Nie ma takiego adresu.' }];
  if (!existsSync(PYTHON)) throw new Refused('Brakuje środowiska narzędzia: tools/pose-from-video/README.md, „Instalacja”.');
  if (!id) {
    if (req.method === 'POST') return [201, { id: download(filmAddress((await json(req)).url)).id }];
    if (req.method === 'PUT') return [201, { id: (await upload(req, url.searchParams.get('name'))).id }];
    if (req.method === 'GET') return [200, filmList()];
    return [405, { error: 'Nie ta metoda.' }];
  }
  const job = jobs.get(id);
  if (!job) return [404, { error: 'Nie ma takiego filmu: serwer deweloperski ruszył od nowa. Wczytaj film jeszcze raz.' }];
  if (!action && req.method === 'GET') return [200, status(job)];
  if (action === 'draft' && req.method === 'POST') {
    draft(job, await json(req));
    return [202, status(job)];
  }
  if (!action && req.method === 'DELETE') {
    if (!queue.cancel(id)) throw new Refused('Tego filmu nie ma w kolejce.');
    Object.assign(job, { state: 'cancelled', progress: 0, error: undefined });
    return [200, status(job)];
  }
  if (action === 'move' && req.method === 'POST') {
    const { index } = await json(req);
    if (!Number.isInteger(index)) throw new Refused('Brakuje miejsca w kolejce.');
    if (!queue.move(id, index)) throw new Refused('Tego filmu nie ma w kolejce albo już się liczy.');
    return [200, status(job)];
  }
  return [405, { error: 'Nie ta metoda.' }];
}

export default function videoStudio({ api, token } = {}) {
  const remote = createRemote({ api, token });
  return {
    name: 'video-studio',
    apply: 'serve',
    configureServer(server) {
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
      server.httpServer?.on('close', () => children.forEach((child) => child.kill()));
    },
  };
}
