import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildGraph } from './relations.js';
import {
  FALLBACK_KINDS,
  OTHER,
  legacyCategory,
  kindOf,
  defaultKind,
  kindLabel,
  groupByKind,
  tracksOfKind,
} from './poseKinds.js';

const EAGLE = { slug: 'eagle', name: 'Eagle', orientation: 'head-up', order: 9 };
const KINDS = [...FALLBACK_KINDS, EAGLE];

test('FALLBACK_KINDS to dokładnie seed migracji 0007 (KT9)', () => {
  const migration = readFileSync(new URL('../../server/library/migrations/0007_posekind.py', import.meta.url), 'utf8');
  for (const k of FALLBACK_KINDS) {
    assert.ok(migration.includes(`("${k.slug}", "${k.name}", "${k.orientation}", ${k.order})`), k.slug);
  }
  assert.equal(FALLBACK_KINDS.length, 5);
});

test('legacyCategory: orientacja na starej liście CATEGORIES (lustro serwera)', () => {
  assert.equal(legacyCategory('head-up'), 'sit');
  for (const o of ['belly', 'back', 'head-down', 'door']) assert.equal(legacyCategory(o), o);
});

test('kindOf: kategoria z bazy, potem orientacja, potem Inne (KT6)', () => {
  assert.equal(kindOf({ kind: 'eagle', category: 'sit' }, KINDS), 'eagle');
  assert.equal(kindOf({ kind: null, category: 'sit' }, KINDS), 'head-up'); // Pozycja sprzed v2
  assert.equal(kindOf({ category: 'dynamic' }, KINDS), 'belly');
  assert.equal(kindOf({ category: 'head-down' }, KINDS), 'head-down'); // szkic z katalogu
  // Lista z API padła: kategoria z admina spada do swojej orientacji, nie do „Inne".
  assert.equal(kindOf({ kind: 'eagle', category: 'sit' }, FALLBACK_KINDS), 'head-up');
  assert.equal(kindOf({ category: 'side' }, KINDS), OTHER);
});

test('defaultKind: znana kategoria, a spoza słownika pierwsza z tą samą orientacją (KT7)', () => {
  assert.equal(defaultKind({ kind: 'eagle', category: 'sit' }, KINDS), EAGLE);
  const renamed = [{ slug: 'hu', name: 'HU', orientation: 'head-up', order: 1 }, ...FALLBACK_KINDS.filter((k) => k.slug !== 'head-up')];
  assert.equal(defaultKind({ category: 'sit' }, renamed).slug, 'hu');
  assert.equal(defaultKind({ category: 'side' }, KINDS), KINDS[0]);
});

test('kindLabel: dopisek orientacji tylko przy innej nazwie', () => {
  assert.equal(kindLabel(FALLBACK_KINDS[2]), 'Head up');
  assert.equal(kindLabel(EAGLE), 'Eagle (head up)');
});

test('groupByKind: kolejność słownika, puste pominięte, Inne na końcu (W9)', () => {
  const poses = [
    { id: 'x', category: 'side' },
    { id: 'b', category: 'back' },
    { id: 'a', category: 'belly' },
    { id: 'e', kind: 'eagle', category: 'sit' },
  ];
  assert.deepEqual(
    groupByKind(poses, KINDS).map((g) => [g.slug, g.name, g.rows.map((p) => p.id)]),
    [['belly', 'Belly', ['a']], ['back', 'Back', ['b']], ['eagle', 'Eagle', ['e']], [OTHER, 'Inne', ['x']]]
  );
});

test('tracksOfKind: Tory z Pozycją tej kategorii na którymś waypoincie (F2)', () => {
  const poses = [
    { id: 'belly-neutral', category: 'belly' },
    { id: 'back-neutral', category: 'back' },
  ];
  const graph = buildGraph({
    tracks: [
      { id: 't1', waypoints: [{ poseId: 'belly-neutral' }] },
      { id: 't2', waypoints: [{ poseId: 'belly-neutral' }, { poseId: 'back-neutral' }] },
      { id: 't3', waypoints: [{}] },
    ],
  });
  assert.deepEqual([...tracksOfKind(graph, poses, KINDS, 'back')], ['t2']);
  assert.deepEqual([...tracksOfKind(graph, poses, KINDS, 'belly')].sort(), ['t1', 't2']);
  // Kontrola negatywna: kategoria bez Pozycji nie łapie żadnego Toru.
  assert.equal(tracksOfKind(graph, poses, KINDS, 'door').size, 0);
});
