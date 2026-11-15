import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { saveJob, loadJobs } from './jobs.mjs';

function workDir() {
  return mkdtempSync(join(tmpdir(), 'jobs-'));
}

function makeJob(root, name, extra = {}) {
  const dir = join(root, name);
  mkdirSync(dir, { recursive: true });
  return {
    id: name,
    dir,
    name,
    file: `${name}.mp4`,
    state: 'queued',
    order: 0,
    segments: [{ from: 7, to: 38 }],
    focus: null,
    every: 3,
    upload: { as: 'none', name: '' },
    sent: [],
    draft: null,
    ...extra,
  };
}

test('a saved job loads back unchanged', async () => {
  const root = workDir();
  const job = makeJob(root, 'a', { focus: { t: 12.5, x: 320, y: 180 }, draft: { kind: 'quick', n: 40 } });
  await saveJob(job);
  assert.deepEqual(await loadJobs(root), [job]);
});

test('saving leaves no temporary file behind', async () => {
  const root = workDir();
  const job = makeJob(root, 'a');
  await saveJob(job);
  assert.deepEqual(readdirSync(job.dir).sort(), ['job.json']);
});

test('a job stopped in the middle of work comes back as queued', async () => {
  const root = workDir();
  for (const state of ['detect', 'camera', 'fit', 'body3d', 'uploading']) {
    await saveJob(makeJob(root, state, { state }));
  }
  const states = (await loadJobs(root)).map((j) => j.state);
  assert.deepEqual(states, ['queued', 'queued', 'queued', 'queued', 'queued']);
});

test('a corrupt job.json becomes one error job and does not stop the others', async () => {
  const root = workDir();
  await saveJob(makeJob(root, 'a', { order: 0 }));
  mkdirSync(join(root, 'b'));
  writeFileSync(join(root, 'b', 'job.json'), '{"id": "b", "sta');
  await saveJob(makeJob(root, 'c', { order: 2 }));
  const jobs = await loadJobs(root);
  assert.deepEqual(jobs.map((j) => j.name), ['a', 'c', 'b']);
  assert.equal(jobs[2].state, 'error');
  assert.equal(jobs[2].error, 'Uszkodzony zapis zlecenia.');
  assert.equal(jobs[2].dir, join(root, 'b'));
  assert.equal(jobs[1].state, 'queued');
});

test('a folder without job.json is skipped', async () => {
  const root = workDir();
  mkdirSync(join(root, 'empty'));
  await saveJob(makeJob(root, 'a'));
  assert.deepEqual((await loadJobs(root)).map((j) => j.name), ['a']);
});

test('jobs come back in their order, not in folder order', async () => {
  const root = workDir();
  await saveJob(makeJob(root, 'a', { order: 2 }));
  await saveJob(makeJob(root, 'b', { order: 0 }));
  await saveJob(makeJob(root, 'c', { order: 1 }));
  assert.deepEqual((await loadJobs(root)).map((j) => j.name), ['b', 'c', 'a']);
});

test('a missing work folder means no jobs', async () => {
  assert.deepEqual(await loadJobs(join(workDir(), 'nie-ma')), []);
});
