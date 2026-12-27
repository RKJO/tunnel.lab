import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadJobs, readJson } from './jobs.mjs';
import { SAM_EVERY, eta, runPipeline } from './pipeline.mjs';
import { createQueue } from './queue.mjs';

const person = (x) => ({ rot: 0, score: 0.9, kps: Array.from({ length: 26 }, () => [x, 100, 0.9]), z: null });

/** A work folder with one job per id, as the helper leaves it once the film is in place. */
function makeJobs(...ids) {
  const root = mkdtempSync(join(tmpdir(), 'pipeline-'));
  return ids.map((id) => {
    const dir = join(root, id);
    mkdirSync(dir);
    return { id, dir, name: 'film', file: 'film.mp4', state: 'queued', order: 0, segments: [{ from: 7, to: 9, label: 'back-neutral' }], focus: null, every: null, draft: null };
  });
}

/**
 * The tools, played: detect.py sees two people in each asked second (it picks the one at x=100, the other
 * stands at x=900), body3d.py measures every frame it is given, draft.mjs leaves its two files. `calls` lists
 * what ran and what lay on disk then; `during[tool]` runs in the middle of a tool and may throw.
 */
function fakeTools(during = {}) {
  const calls = [];
  const run = async (command, args, onProgress) => {
    const [tool, film] = args;
    const arg = (name) => args[args.indexOf(name) + 1];
    const dir = join(film, '..');
    const body3d = readJson(join(dir, 'body3d.json'));
    calls.push({ tool, command, args, measured: body3d?.frames.map((f) => f.i) ?? null, picked: readJson(join(dir, 'keypoints.json'))?.frames.map((f) => f.kps[0][0]) });
    if (tool === 'detect.py') {
      const frames = arg('--ranges').split(',').flatMap((range) => {
        const [from, to] = range.split('-').map(Number);
        return Array.from({ length: to - from }, (_, k) => ({ i: (from + k) * 30, t: from + k, ...person(100), persons: [person(100), person(900)] }));
      });
      writeFileSync(arg('--out'), JSON.stringify({ video: 'film', fps: 30, step: 3, width: 1920, height: 1080, frames }));
    }
    if (tool === 'camera.py') writeFileSync(arg('--out'), JSON.stringify({ focal: 1000, frames: [] }));
    if (tool === 'body3d.py') {
      const todo = readJson(arg('--keypoints')).frames.filter((f) => !body3d?.frames.some((g) => g.i === f.i));
      todo.forEach((f, k) => {
        writeFileSync(arg('--out'), JSON.stringify({ video: 'film', frames: [...(readJson(arg('--out'))?.frames ?? []), { i: f.i, t: f.t }] }));
        onProgress(k + 1, todo.length);
        if (k === 0) during[tool]?.();
      });
    }
    if (tool === 'draft.mjs') {
      during[tool]?.(dir);
      writeFileSync(join(dir, 'film.poses.json'), '[]');
      writeFileSync(join(dir, 'film.clips.json'), '[{"id":"film"}]');
    }
  };
  return { calls, run };
}

const tools = (calls) => calls.map((call) => call.tool);

test('quick draft first, then SAM, then the accurate draft', async () => {
  const [job] = makeJobs('a');
  const seen = {};
  const { calls, run } = fakeTools({
    'body3d.py': () => Object.assign(seen, { state: job.state, kind: job.draft.kind, progress: job.progress, eta: job.eta }),
  });
  await runPipeline(job, { run, hasSam: true });

  const at = (name) => join(job.dir, name);
  assert.deepEqual(tools(calls), ['detect.py', 'camera.py', 'draft.mjs', 'body3d.py', 'draft.mjs']);
  assert.deepEqual(calls[0].args, ['detect.py', at('film.mp4'), '--rate', '10', '--ranges', '7-9', '--out', at('part.json')]);
  assert.deepEqual(calls[1].args, ['camera.py', at('film.mp4'), '--rate', '10', '--ranges', '7-9', '--out', at('camera.json')]);
  const fit = ['draft.mjs', at('keypoints.json'), '--poses', at('catalog.json'), '--segments', '7-9:back-neutral', '--out-dir', job.dir, '--camera', at('camera.json')];
  assert.deepEqual(calls[2].args, fit);
  assert.match(calls[3].command, /body3d\/venv\/bin\/python$/);
  assert.deepEqual(calls[3].args, ['body3d.py', at('film.mp4'), '--keypoints', at('keypoints.json'), '--camera', at('camera.json'), '--ranges', '7-9', '--every', String(SAM_EVERY), '--out', at('body3d.json')]);
  assert.deepEqual(calls[4].args, fit);
  // The quick draft is out while SAM counts; its progress and time left follow the frames.
  assert.deepEqual({ ...seen, eta: typeof seen.eta }, { state: 'body3d', kind: 'quick', progress: 0.5, eta: 'number' });
  assert.equal(calls[2].measured, null);
  assert.deepEqual(calls[4].measured, [210, 240]);
  assert.deepEqual([job.state, job.draft.kind, job.note, job.error], ['drafted', 'accurate', undefined, undefined]);
  const [saved] = await loadJobs(join(job.dir, '..'));
  assert.deepEqual([saved.state, saved.draft.kind], ['drafted', 'accurate']);
});

test('a restart during SAM continues body3d.py and skips detection', async () => {
  const [job] = makeJobs('a');
  job.every = 3;
  // The folder as it stands at the stop, copied at once: after the throw the pipeline writes `error` into job.json.
  const stopped = mkdtempSync(join(tmpdir(), 'pipeline-'));
  const first = fakeTools({
    'body3d.py': () => {
      cpSync(join(job.dir, '..'), stopped, { recursive: true });
      throw new Error('the helper was stopped');
    },
  });
  await runPipeline(job, { run: first.run, hasSam: true });
  const [again] = await loadJobs(stopped);
  assert.deepEqual([again.state, again.draft.kind], ['queued', 'quick']);

  const { calls, run } = fakeTools();
  await runPipeline(again, { run, hasSam: true });
  assert.deepEqual(tools(calls), ['body3d.py', 'draft.mjs']);
  assert.deepEqual(calls[0].measured, [210]);
  assert.equal(calls[0].args[calls[0].args.indexOf('--every') + 1], '3');
  assert.deepEqual(calls[1].measured, [210, 240]);
  assert.deepEqual([again.state, again.draft.kind], ['drafted', 'accurate']);
});

test('a new focus re-picks without detecting and drops body3d.json', async () => {
  const [job] = makeJobs('a');
  await runPipeline(job, { run: fakeTools().run, hasSam: true });
  assert.ok(existsSync(join(job.dir, 'body3d.json')));

  // The request for a new draft: the click on the other flyer, the old draft gone.
  Object.assign(job, { focus: { t: 7, x: 900, y: 100 }, draft: null });
  const { calls, run } = fakeTools();
  await runPipeline(job, { run, hasSam: true });
  assert.deepEqual(tools(calls), ['draft.mjs', 'body3d.py', 'draft.mjs']);
  assert.deepEqual(calls[0].picked, [900, 900]);
  assert.equal(calls[0].measured, null);
  assert.deepEqual(calls[2].measured, [210, 240]);

  // The same click once more keeps what SAM measured.
  job.draft = null;
  const same = fakeTools();
  await runPipeline(job, { run: same.run, hasSam: true });
  assert.deepEqual(same.calls[0].measured, [210, 240]);
  assert.deepEqual(same.calls[0].picked, [900, 900]);
});

test('a moved segment detects only its new seconds', async () => {
  const [job] = makeJobs('a');
  await runPipeline(job, { run: fakeTools().run, hasSam: false });

  Object.assign(job, { segments: [{ from: 7.5, to: 10.2, label: 'back-neutral' }], draft: null });
  const { calls, run } = fakeTools();
  await runPipeline(job, { run, hasSam: false });
  assert.deepEqual(tools(calls), ['detect.py', 'camera.py', 'draft.mjs']);
  assert.equal(calls[0].args[calls[0].args.indexOf('--ranges') + 1], '9-11');
  assert.equal(calls[1].args[calls[1].args.indexOf('--ranges') + 1], '7-11');
  assert.deepEqual(readJson(join(job.dir, 'keypoints.json')).frames.map((f) => f.t), [7, 8, 9, 10]);
  assert.equal(job.state, 'drafted');
});

test('no person in a segment ends the job with the message; the queue goes on', async () => {
  const [a, b] = makeJobs('a', 'b');
  const { run } = fakeTools({
    'draft.mjs': (dir) => {
      if (dir === a.dir) throw new Error('no fitted frames in 7-9 s (back-neutral)');
    },
  });
  const queue = createQueue({ work: (job, signal) => runPipeline(job, { run, signal, hasSam: false }) });
  queue.add(a);
  queue.add(b);
  while (queue.list().length) await new Promise((resolve) => setImmediate(resolve));

  assert.deepEqual([a.state, a.error], ['error', 'W odcinku 7–9 s nie widać sylwetki.']);
  assert.equal(b.state, 'drafted');
  assert.deepEqual((await loadJobs(join(a.dir, '..'))).map((job) => job.state), ['error', 'drafted']);
});

test('a film that cannot be read ends the job with the message; a tool\'s words reach the tab without the folder', async () => {
  const [a, b] = makeJobs('a', 'b');
  const fails = (message) => async (command, args, onProgress) => {
    if (args[0] === 'detect.py') throw new Error(message(args[1]));
    return fakeTools().run(command, args, onProgress);
  };
  await runPipeline(a, { run: fails((film) => `${film}: no frames read (wrong path, unreadable file, or --step longer than the clip)`), hasSam: false });
  assert.deepEqual([a.state, a.error], ['error', 'Nie udało się odczytać klatek filmu: plik jest uszkodzony, ma format, którego narzędzie nie czyta, albo odcinek leży poza filmem.']);

  await runPipeline(b, { run: fails((film) => `cannot open ${film}`), hasSam: false });
  assert.deepEqual([b.state, b.error], ['error', 'Wykrywanie sylwetki się nie udało (cannot open film.mp4).']);
});

test('without SAM the job ends on the quick draft with a note', async () => {
  const [job] = makeJobs('a');
  const { calls, run } = fakeTools();
  await runPipeline(job, { run, hasSam: false });
  assert.deepEqual(tools(calls), ['detect.py', 'camera.py', 'draft.mjs']);
  assert.deepEqual([job.state, job.draft.kind, job.note], ['drafted', 'quick', 'Tryb dokładny niezainstalowany.']);
});

test('a cancelled job is left as the one who cancelled it set it', async () => {
  const [job] = makeJobs('a');
  const controller = new AbortController();
  const { calls, run } = fakeTools({
    'draft.mjs': () => {
      controller.abort();
      job.state = 'cancelled';
    },
  });
  await runPipeline(job, { run, signal: controller.signal, hasSam: true });
  assert.deepEqual(tools(calls), ['detect.py', 'camera.py', 'draft.mjs']);
  assert.deepEqual([job.state, job.draft, job.error], ['cancelled', null, undefined]);
});

test('eta: median of the last ten frames times frames left', () => {
  assert.equal(eta([], 40), null);
  assert.equal(eta([20], 40), 800);
  assert.equal(eta([18, 22], 10), 200);
  // The first frame carries the model's start and falls out of the last ten.
  assert.equal(eta([95, 20, 21, 19, 20, 22, 20, 18, 20, 21, 20], 3), 60);
  assert.equal(eta([60, 20, 20], 0), 0);
});
