/**
 * Jobs on disk: one folder per film under the work dir, each with a job.json. A job stopped mid-work is queued
 * again on load; the stages skip what is already on disk.
 */
import { existsSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

const WORKING = new Set(['detect', 'camera', 'fit', 'body3d', 'uploading']);

/** The file's JSON, or null when there is no such file. */
export const readJson = (file) => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null);

/**
 * Writes JSON through a temp file and a rename, so a crash never leaves half a file. In one go on purpose: the
 * queue and a request may save the same job one right after the other, and two writes must not interleave.
 */
export function writeJson(file, data, indent) {
  writeFileSync(`${file}.tmp`, JSON.stringify(data, null, indent));
  renameSync(`${file}.tmp`, file);
}

/** Writes job.json in the job's folder. */
export const saveJob = (job) => writeJson(join(job.dir, 'job.json'), job, 2);

/**
 * Reads every job folder under workDir, sorted by `order`. A broken job.json becomes one job in state `error`.
 * @param {string} workDir
 * @returns {Promise<object[]>}
 */
export async function loadJobs(workDir) {
  if (!existsSync(workDir)) return [];
  const jobs = [];
  for (const entry of readdirSync(workDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const dir = join(workDir, entry.name);
    const file = join(dir, 'job.json');
    if (!existsSync(file)) continue;
    try {
      const job = JSON.parse(await readFile(file, 'utf8'));
      job.dir = dir;
      if (WORKING.has(job.state)) job.state = 'queued';
      jobs.push(job);
    } catch {
      jobs.push({ id: entry.name, dir, name: entry.name, state: 'error', error: 'Uszkodzony zapis zlecenia.', order: Number.MAX_SAFE_INTEGER });
    }
  }
  return jobs.sort((a, b) => a.order - b.order);
}
