/*
 * Szkice Snake'ów z filmu → ich wzorcowe linie (`src/anim/reference.js`), po jednym pliku na szkic, tak jak zapisuje je narzędzie
 * do filmów. W studiu to samo robi zakładka „Tor”; ten skrypt jest dla półki szkiców, którą otwiera się też na telefonie.
 *
 *   node scripts/wzorzec.mjs <szkic.clips.json…> --out <katalog> [--width 0.7]
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { parseArgs } from 'node:util';
import { clipToJSON, defineClip } from '../src/anim/clip.js';
import { readSnake, referenceSnake, snakeFlight, tightest } from '../src/anim/reference.js';
import { POSES } from '../src/poses/index.js';
import { applyOverrides } from '../src/poses/tunable.js';

const { values, positionals } = parseArgs({ allowPositionals: true, options: { out: { type: 'string' }, width: { type: 'string', default: '1' } } });
if (!positionals.length || !values.out) {
  console.error('Użycie: node scripts/wzorzec.mjs <szkic.clips.json…> --out <katalog> [--width 0.7]');
  process.exit(1);
}
const width = Number(values.width);
const baseOf = (id) => POSES.find((p) => p.id === id);
const tuned = new WeakMap();
const poseOf = (clip, i) => {
  const { poseId, tune } = clip.waypoints[i];
  if (!tune) return baseOf(poseId);
  if (!tuned.has(tune)) tuned.set(tune, applyOverrides(baseOf(poseId), tune));
  return tuned.get(tune);
};

mkdirSync(values.out, { recursive: true });
for (const file of positionals) {
  const [{ eye: _eye, ...raw }] = JSON.parse(readFileSync(file, 'utf8'));
  const flight = defineClip(raw);
  const snake = readSnake(flight, { poseOf, baseOf });
  if (!snake) {
    console.error(`${basename(file)}: to nie Snake z przepisów, pominięty.`);
    continue;
  }
  const made = referenceSnake(snake, { width });
  const narrow = width < 1 ? ` ${Math.round(width * 100)}%` : '';
  const label = `Wzorzec${narrow} ${raw.label.split(' · ')[0]}`;
  const id = `wspolny-wzorzec${width < 1 ? `-${Math.round(width * 100)}` : ''}-${raw.id}`;
  // Do 30.12.2026 każdy Snake miał własną linię: tamten szkic w bazie dostaje lot po wspólnej (`add_drafts`).
  const replaces = width < 1 ? {} : { replaces: `wzorzec-${raw.id}` };
  writeFileSync(join(values.out, `wzorzec_${basename(file)}`), `${JSON.stringify([{ ...clipToJSON(made.clip), id, label, ...replaces }])}\n`);
  const [was, now] = [snakeFlight(flight), made].map(({ way, seconds }) => `${way.toFixed(1)} m w ${seconds.toFixed(1)} s`);
  const { line, part, room } = tightest(made.clip, poseOf);
  console.log(`${label}: ${now} (lot ${was}), najciaśniej ${Math.round(room * 100)} cm za linią (${line}, ${part})`);
}
