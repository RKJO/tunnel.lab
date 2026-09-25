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
  posesWithTracks,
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

test('posesWithTracks: Tory pod każdą Pozycją swoich waypointów, filtry przez AND (panel v3)', () => {
  const poses = [
    { id: 'a', name: 'Neutral Belly', category: 'belly' },
    { id: 'b', name: 'Neutral Back', category: 'back' },
  ];
  const tracks = [
    { id: 't1', label: 'Carve', waypoints: [{ poseId: 'a' }] },
    { id: 't2', label: 'Spin', waypoints: [{ poseId: 'a' }, { poseId: 'b' }] },
    { id: 't3', label: 'Carve back', waypoints: [{ poseId: 'b' }] },
    { id: 't4', label: 'Goły', waypoints: [{}] },
  ];
  const graph = buildGraph({ tracks });
  const rows = (opts = {}) =>
    posesWithTracks({ poses, tracks, graph, kinds: KINDS, ...opts }).map((r) => [r.pose.id, r.tracks.map((t) => t.id), r.hit]);

  // Tor w dwóch Pozycjach stoi pod każdą; Tor bez jawnego `poseId` nie stoi nigdzie.
  assert.deepEqual(rows(), [['a', ['t1', 't2'], false], ['b', ['t2', 't3'], false]]);
  // Chip: Pozycje tej kategorii, Tory idą za nimi.
  assert.deepEqual(rows({ kind: 'back' }), [['b', ['t2', 't3'], false]]);
  // Szukajka po nazwie Toru: Pozycja zostaje z samymi pasującymi Torami, rozwiniętymi.
  assert.deepEqual(rows({ q: 'carve' }), [['a', ['t1'], true], ['b', ['t3'], true]]);
  // Po nazwie Pozycji: jej Tory bez rozwijania; Pozycja bez trafienia znika.
  assert.deepEqual(rows({ q: 'belly' }), [['a', ['t1', 't2'], false]]);
  // Filtr powiązań zawęża i Pozycje, i Tory pod nimi; AND z chipem.
  assert.deepEqual(rows({ visible: { poses: new Set(['b']), tracks: new Set(['t2']) } }), [['b', ['t2'], false]]);
  // Kontrola negatywna: chip spoza filtra powiązań nie zostawia nic.
  assert.deepEqual(rows({ kind: 'belly', visible: { poses: new Set(['b']), tracks: null } }), []);
});
