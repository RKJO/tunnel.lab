/**
 * One job from its film to its draft: detect the seconds the segments still lack, pick the flyer, read the film's
 * camera, fit the quick draft (the detector's points alone), then SAM 3D Body and the accurate draft. Every stage
 * skips what is already on disk and the job is saved after each, so a helper stopped halfway goes on where it was.
 *
 *   <dir>/detected.json   all detect.py found so far and the whole seconds it covers; a click changes nothing here
 *   <dir>/keypoints.json  the same frames with the flyer picked (`job.focus`): what the fit and SAM read
 *   <dir>/body3d.json     SAM's frames of that flyer, written by body3d.py after each one
 */
import { rmSync } from 'node:fs';
import { dirname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readJson, saveJob, writeJson } from './jobs.mjs';
import { pickFlyer } from './pick.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
export const PYTHON = join(HERE, 'venv', 'bin', 'python');
export const BODY3D = join(HERE, 'body3d');
const RATE = 10; // frames detected per second of film
// Every frame: it takes the fit's flips out of a tumbling film (docs/research-pozycje-z-wideo.md, 3.18), at
// about 3 min of counting per second of film. `job.every` overrides it (3: the faster choice for a calm film).
export const SAM_EVERY = 1;

/** A message meant for the tab, as opposed to a bug: shown as is, not logged. */
export class Refused extends Error {}

const hundredths = (seconds) => Math.round(seconds * 100) / 100;
const span = ({ from, to }) => `${hundredths(from)}-${hundredths(to)}`;

/** The page's segments as draft.mjs takes them (`0.5-9:belly-neutral,…`); anything else is refused. */
export function segmentsArg(segments) {
  if (!Array.isArray(segments) || !segments.length) throw new Refused('Zaznacz co najmniej jeden odcinek.');
  return segments
    .map(({ from, to, label }) => {
      if (!(Number.isFinite(from) && Number.isFinite(to) && from >= 0 && to - from >= 0.1)) {
        throw new Refused('Odcinek musi mieć koniec po początku.');
      }
      if (!/^[\w-]+$/.test(label ?? '')) throw new Refused('Odcinek nie ma Pozycji.');
      return `${span({ from, to })}:${label}`;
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
  const all = [Math.floor(Math.min(...segments.map((s) => s.from))), Math.ceil(Math.max(...segments.map((s) => s.to)))];
  return filmed && filmed[0] <= all[0] && filmed[1] >= all[1] ? null : all;
}

/** Seconds left: the median time of the last ten frames, times the frames left. Null before the first frame. */
export function eta(secondsPerFrame, left) {
  const last = secondsPerFrame.slice(-10).sort((a, b) => a - b);
  if (!last.length) return null;
  const mid = last.length >> 1;
  return (last.length % 2 ? last[mid] : (last[mid - 1] + last[mid]) / 2) * left;
}

/**
 * Runs the job to its draft. `run(command, args, onProgress, signal)` runs one tool to its end. The job ends
 * `drafted` (`job.draft.kind`: `accurate`, or `quick` with a note when SAM is not installed) or `error` with a
 * message for the tab; it never throws. An aborted job is left untouched: whoever aborted it sets its state.
 */
export async function runPipeline(job, { run, signal, hasSam }) {
  const at = (name) => join(job.dir, name);
  const [film, keypoints, camera, body3d] = [job.file, 'keypoints.json', 'camera.json', 'body3d.json'].map(at);

  /** One tool to its end; its `done/todo` lines move `job.progress` and `job.eta`. */
  const tool = async (state, command, args) => {
    signal?.throwIfAborted();
    Object.assign(job, { state, progress: 0, eta: null });
    const times = [];
    let last = { at: Date.now(), done: 0 };
    try {
      await run(command, args, (done, todo) => {
        const now = Date.now();
        if (done > last.done) times.push((now - last.at) / 1000 / (done - last.done));
        last = { at: now, done };
        Object.assign(job, { progress: done / todo, eta: eta(times, todo - done) });
      }, signal);
    } catch (err) {
      if (signal?.aborted) throw err;
      // The tools name files by their full path; the tab is told them without this computer's folders.
      throw new Error(err.message.replaceAll(`${job.dir}${sep}`, '').replaceAll(`${HERE}${sep}`, ''));
    }
    signal?.throwIfAborted();
  };
  const fit = async (kind) => {
    try {
      await tool('fit', process.execPath, ['draft.mjs', keypoints, '--poses', at('catalog.json'), '--segments', segmentsArg(job.segments), '--out-dir', job.dir, ...(job.filmed ? ['--camera', camera] : [])]);
    } catch (err) {
      if (signal?.aborted) throw err;
      const empty = err.message.match(/no fitted frames in ([\d.]+)-([\d.]+) s/);
      throw new Refused(empty ? `W odcinku ${empty[1]}–${empty[2]} s nie widać sylwetki.` : `Szkic się nie udał (${err.message}).`);
    }
    job.draft = { kind, n: Date.now() };
    saveJob(job);
  };

  try {
    Object.assign(job, { error: undefined, note: undefined });
    const detected = readJson(at('detected.json')) ?? { seconds: [], frames: [] };
    const { seconds, ranges } = missingSeconds(job.segments, new Set(detected.seconds));
    if (ranges) {
      try {
        await tool('detect', PYTHON, ['detect.py', film, '--rate', String(RATE), '--ranges', ranges, '--out', at('part.json')]);
      } catch (err) {
        if (signal?.aborted) throw err;
        if (/no frames read/.test(err.message)) {
          throw new Refused('Nie udało się odczytać klatek filmu: plik jest uszkodzony, ma format, którego narzędzie nie czyta, albo odcinek leży poza filmem.');
        }
        throw new Error(`Wykrywanie sylwetki się nie udało (${err.message}).`);
      }
      const { frames, ...meta } = readJson(at('part.json'));
      const all = new Map([...detected.frames, ...frames].map((f) => [f.i, f]));
      Object.assign(detected, meta, { seconds: [...detected.seconds, ...seconds], frames: [...all.values()].sort((a, b) => a.i - b.i) });
      writeJson(at('detected.json'), detected);
    }
    // SAM measured the flyer picked then: another click starts it over, detection stays.
    // ponytail: only the click is compared. With a click set, seconds detected later between two older runs can
    // re-pick frames SAM already has; compare the picked points frame by frame if films with a coach show it.
    const focus = job.focus ?? null;
    if (JSON.stringify(readJson(keypoints)?.focus ?? null) !== JSON.stringify(focus)) rmSync(body3d, { force: true });
    writeJson(keypoints, { ...detected, video: job.name, focus, frames: pickFlyer(detected.frames, focus) });
    saveJob(job);

    // The film's camera (tilt, cuts, lens) for the Track. Without it the draft still comes out, read the old way.
    const toFilm = cameraSpan(job.segments, job.filmed);
    if (toFilm) {
      try {
        await tool('camera', PYTHON, ['camera.py', film, '--rate', String(RATE), '--ranges', toFilm.join('-'), '--out', camera]);
        job.filmed = toFilm;
      } catch (err) {
        if (signal?.aborted) throw err;
        console.warn(`camera.py: ${err.message}`);
        job.filmed = null;
      }
      saveJob(job);
    }

    // A job that already has its quick draft was stopped during SAM: it goes straight on.
    if (!job.draft) await fit('quick');
    if (hasSam) {
      try {
        await tool('body3d', join(BODY3D, 'venv', 'bin', 'python'), ['body3d.py', film, '--keypoints', keypoints, '--camera', camera, '--ranges', job.segments.map(span).join(','), '--every', String(job.every ?? SAM_EVERY), '--out', body3d]);
      } catch (err) {
        if (signal?.aborted) throw err;
        throw new Error(`Tryb dokładny się nie udał (${err.message}).`);
      }
      await fit('accurate');
    }
    Object.assign(job, { state: 'drafted', progress: 0, eta: null, note: hasSam ? undefined : 'Tryb dokładny niezainstalowany.' });
  } catch (err) {
    if (signal?.aborted) return;
    if (!(err instanceof Refused)) console.error(`[video-studio] ${job.id}:`, err.message);
    Object.assign(job, { state: 'error', progress: 0, eta: null, error: err.message });
  }
  saveJob(job);
}
