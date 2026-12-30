import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FIGURE_GROUPS } from '../anim/formation.js';
import { CODES } from '../anim/pool.js';
import { missingRows, todoHit } from './catalogue.js';
import { FALLBACK_KINDS } from './poseKinds.js';

const catalogue = JSON.parse(readFileSync(new URL('./catalogue.json', import.meta.url), 'utf8'));
const none = { poses: [], tracks: [], figures: [], sequences: [] };

test('plan: numery bez powtórzeń, grupy i kategorie z Laba, wszystkie kody generatora rund', () => {
  assert.equal(new Set(catalogue.map((r) => r.id)).size, catalogue.length);
  assert.ok(catalogue.every((r) => /^K\d+$/.test(r.id) && r.name));
  assert.ok(catalogue.filter((r) => r.level === 'figures').every((r) => FIGURE_GROUPS.includes(r.group) && [1, 2, 4].includes(r.count)));
  assert.ok(catalogue.filter((r) => ['poses', 'tracks'].includes(r.level)).every((r) => FALLBACK_KINDS.some((k) => k.slug === r.kind)));
  const solo = new Set(['S-7', 'S-8']);
  for (const count of [2, 4]) {
    const codes = new Set(catalogue.filter((r) => r.discipline === 'dynamic' && r.count === count).map((r) => r.code));
    assert.deepEqual(Object.keys(CODES).filter((c) => !codes.has(c) && !solo.has(c)), []);
  }
});

test('brakuje tego, czego nie ma: rekord poznaje się po numerze, kodzie z liczbą osób albo nazwie', () => {
  const all = missingRows(catalogue, none);
  assert.equal(Object.values(all).flat().length, catalogue.length);
  const belly = catalogue.find((r) => r.key === 'T:Belly carving');
  const layout = catalogue.find((r) => r.name === 'Front layout' && r.level === 'figures');
  const left = missingRows(catalogue, {
    ...none,
    tracks: [{ label: 'Nazwany inaczej', meta: { source: { catalogue: belly.id } } }],
    figures: [{ label: 'Mój Snake', code: 's1', count: 2 }, { label: 'FRONT LAYOUT', code: '', count: 1 }],
  });
  assert.ok(!left.tracks.some((r) => r.id === belly.id));
  assert.ok(!left.figures.some((r) => r.id === layout.id));
  assert.deepEqual(left.figures.filter((r) => r.code === 'S-1').map((r) => r.count), [1, 4]);
});

test('szukajka: numer w całości, kod i nazwa po kawałku', () => {
  const row = { id: 'K12', code: 'V-3', name: 'Classic' };
  assert.deepEqual(['k12', 'k1', 'v-3', 'class', ''].map((q) => todoHit(row, q)), [true, false, true, true, true]);
});
