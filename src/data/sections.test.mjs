import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sectionIndex } from './sections.js';

const catalogue = JSON.parse(readFileSync(new URL('./catalogue.json', import.meta.url), 'utf8'));
const planned = catalogue.map((r) => ({ ...r, label: r.name, disciplines: r.discipline ? [r.discipline] : [], todo: true }));
const of = sectionIndex({}, catalogue);
const names = (level, slug) => planned.filter((r) => r.level === level && of(level, r) === slug).map((r) => r.name);

test('Podstawy z planu: belly, back, tranzycje i head up, bez head down', () => {
  const tracks = names('tracks', 'basics');
  assert.equal(tracks.length, 16);
  assert.ok(tracks.every((n) => /^(Belly|Back|Head up): /.test(n)));
  assert.ok(tracks.includes('Belly: carving') && !tracks.includes('Head up: carving in-face'));
  const figures = names('figures', 'basics');
  assert.ok(figures.includes('Back → head up') && figures.includes('Barrel roll 360°'));
  assert.ok(!figures.some((n) => /head down|layout/i.test(n)));
});

test('dyscypliny z planu w całości, reszta do nauki', () => {
  for (const [slug, n] of [['dynamic', 98], ['fs', 74], ['vfs', 80]]) assert.equal(names('figures', slug).length, n, slug);
});

test('rekord spoza planu: kod elementu, nazwa, a na końcu to, z czego jest zrobiony', () => {
  const poses = [{ id: 'hd', name: 'Moja', orientation: 'head-down' }, { id: 'b', name: 'Moja 2', orientation: 'belly' }];
  const tracks = [{ id: 't1', label: 'Lot 1', waypoints: [{ poseId: 'b' }, { poseId: 'hd' }] }, { id: 't2', label: 'Lot 2', waypoints: [{ poseId: 'b' }] }];
  const at = sectionIndex({ poses, tracks }, catalogue);
  assert.equal(at('poses', poses[0]), 'freefly');
  assert.equal(at('tracks', tracks[0]), 'freefly');
  assert.equal(at('tracks', tracks[1]), 'basics');
  assert.equal(at('tracks', { id: 't3', label: 'S-2 Head-down Switching Snake · 23.12.2026' }), 'dynamic');
  assert.equal(at('tracks', { id: 't4', label: 'Wejście do head down' }), 'dynamic');
  assert.equal(at('figures', { id: 'f1', label: 'Zabawa', group: 'free', flyers: [{ clipId: 't1' }] }), 'freefly');
  assert.equal(at('figures', { id: 'f2', label: 'Carving we dwoje', group: 'free', disciplines: ['dynamic'] }), 'dynamic');
});

test('zmieniona nazwa nie przenosi rekordu z planu', () => {
  assert.equal(of('tracks', { id: 'x', label: 'Moje przody', meta: { source: { catalogue: 'K26' } } }), 'freefly');
});
