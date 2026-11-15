import test from 'node:test';
import assert from 'node:assert/strict';

import { saveMode, slugKey, slugTaken, planTrackSaves, foreignDraft } from './saveMode.js';

const tracks = [
  { id: 'carving', label: 'Carving' },
  { id: 'sit-drill', label: 'Sit drill' },
];
const poses = [{ id: 'back-fly', name: 'Back fly' }];

test('ta sama nazwa co wczytany rekord to aktualizacja', () => {
  assert.equal(saveMode('Carving', tracks, 'carving'), 'update');
});

test('nazwa niezajęta to nowy rekord', () => {
  assert.equal(saveMode('Nowy tor', tracks, 'carving'), 'new');
});

// To jest przypadek, który dziś cicho kasuje wcześniejszą pracę.
test('nazwa innego własnego rekordu to nadpisanie', () => {
  assert.equal(saveMode('Sit drill', tracks, 'carving'), 'overwrite');
});

test('bez wczytanego rekordu zajęta nazwa to nadal nadpisanie', () => {
  assert.equal(saveMode('Carving', tracks, null), 'overwrite');
});

test('otaczające spacje nie robią z aktualizacji nowego rekordu', () => {
  assert.equal(saveMode('  Carving  ', tracks, 'carving'), 'update');
});

test('pozycje rozpoznaje po polu name, nie label', () => {
  assert.equal(saveMode('Back fly', poses, 'back-fly'), 'update');
  assert.equal(saveMode('Back fly', poses, null), 'overwrite');
});

// Kontrola negatywna: porównanie ma być dokładne, nie „zawiera".
test('podobna nazwa nie liczy się jako trafienie', () => {
  assert.equal(saveMode('Carv', tracks, null), 'new');
});

// I1: serwer upsertuje po slugu, nie po dosłownej nazwie — literalne porównanie
// przepuszczało „snake 2 way" jako nowy rekord, choć trafia w slug „Snake 2-way".
test('nazwa różniąca się tylko wielkością/interpunkcją trafia w slug — to nadpisanie', () => {
  assert.equal(saveMode('snake 2 way', [{ id: 'snake-2-way', label: 'Snake 2-way' }], null), 'overwrite');
});

test('cudzy rekord o tej samej nazwie nie jest „Nadpisz" — liczą się tylko moje', () => {
  const list = [{ id: 'duo', label: 'Duo', mine: false }, { id: 'duo-2', label: 'Duo' }];
  assert.equal(saveMode('Duo', list, 'duo-2'), 'update');
  assert.equal(saveMode('Duo', [{ id: 'duo', label: 'Duo', mine: false }], null), 'new');
});

test('klucz nazwy jak slug serwera: wielkość liter, polskie znaki, interpunkcja, 110 znaków', () => {
  assert.equal(slugKey('Tor A'), slugKey('tor a'));
  assert.equal(slugKey('  Tor   A '), 'tor-a');
  assert.equal(slugKey('Łódź'), 'lodz');
  assert.equal(slugKey('Głowa w dół'), 'glowa-w-dol');
  // Serwer (Django slugify) interpunkcję USUWA, nie zamienia na „-".
  assert.equal(slugKey('Tor.A'), 'tora');
  assert.equal(slugKey('S-1 P#1 krok 2 z „Runda” (2)'), 's-1-p1-krok-2-z-runda-2');
  assert.equal(slugKey('„…”'), 'unnamed');
  const long = 'x'.repeat(110);
  assert.equal(slugKey(`${long}A`), slugKey(`${long}B`));
  assert.equal(slugKey(`${long}A`).length, 110);
});

test('zajęta nazwa = mój rekord o tym samym kluczu (etykieta albo slug); cudzy się nie liczy', () => {
  const list = [{ id: 'tor-a', label: 'Tor A' }, { id: 'duo', label: 'Duo', mine: false }, { id: 'x-2', label: 'X' }];
  assert.equal(slugTaken('tor  a', list), true);
  assert.equal(slugTaken('Duo', list), false);
  assert.equal(slugTaken('X 2', list), true);
  assert.equal(slugTaken('Tor B', list), false);
});

// Plan zapisu Torów przy zapisie Figury: czysty podział „co i pod jaką nazwą", bez serwera.
const A = { waypoints: 'a' };
const B = { waypoints: 'b' };
const saved = [
  { id: 'tor-a', label: 'Tor A' },
  { id: 'cudzy', label: 'Cudzy', mine: false, published: true },
  { id: 'szkic', label: 'Szkic z filmu', mine: false, published: false },
];
const summary = (plan) => plan.map((p) => [p.flyers, p.name, p.update?.id ?? null]);

test('plan Figury: wszystkie Tory czyste — nic do zapisania', () => {
  const slots = [{ id: 'tor-a', dirty: false, clip: A }, { id: 'cudzy', dirty: false, clip: B }];
  assert.deepEqual(planTrackSaves('Duo', slots, saved), []);
});

test('plan Figury: ruszony własny Tor to aktualizacja pod jego nazwą, czysty sąsiad zostaje', () => {
  const slots = [{ id: 'tor-a', dirty: true, clip: A }, { id: 'cudzy', dirty: false, clip: B }];
  assert.deepEqual(summary(planTrackSaves('Duo', slots, saved)), [[[0], 'Tor A', 'tor-a']]);
});

test('plan Figury: dwa nowe różne Tory dostają „<Figura> · P#n", każdy swój rekord', () => {
  const slots = [{ id: null, dirty: false, clip: A }, { id: null, dirty: true, clip: B }];
  assert.deepEqual(summary(planTrackSaves('Duo', slots, saved)), [[[0], 'Duo · P#1', null], [[1], 'Duo · P#2', null]]);
});

test('plan Figury: dwa nowe flyery na tym samym klipie dzielą jeden rekord', () => {
  const slots = [{ id: null, dirty: false, clip: A }, { id: null, dirty: false, clip: A }];
  assert.deepEqual(summary(planTrackSaves('Duo', slots, saved)), [[[0, 1], 'Duo · P#1', null]]);
});

test('plan Figury: zajęta własna nazwa dostaje „ (2)”, cudza nie liczy się jako zajęta', () => {
  const list = [...saved, { id: 'duo-p1', label: 'Duo · P#1' }, { id: 'duo-p1-2', label: 'Duo · P#1 (2)' }, { id: 'x', label: 'Duo · P#2', mine: false }];
  const slots = [{ id: null, dirty: false, clip: A }, { id: null, dirty: false, clip: B }];
  assert.deepEqual(summary(planTrackSaves('Duo', slots, list)).map((r) => r[1]), ['Duo · P#1 (3)', 'Duo · P#2']);
});

test('plan Figury: cudzy ruszony Tor idzie do nowego rekordu, nie do cudzego', () => {
  const slots = [{ id: 'cudzy', dirty: true, clip: B }];
  assert.deepEqual(summary(planTrackSaves('Duo', slots, saved)), [[[0], 'Duo · P#1', null]]);
});

// Kontrola negatywna: dwóch ruszonych na tym samym rekordzie nie nadpisuje się nawzajem.
test('plan Figury: drugi flyer na tym samym rekordzie z innym klipem dostaje własny nowy Tor', () => {
  const slots = [{ id: 'tor-a', dirty: true, clip: A }, { id: 'tor-a', dirty: true, clip: B }];
  assert.deepEqual(summary(planTrackSaves('Duo', slots, saved)), [[[0], 'Tor A', 'tor-a'], [[1], 'Duo · P#2', null]]);
  // Ten sam klip na tym samym rekordzie to jeden zapis.
  assert.deepEqual(summary(planTrackSaves('Duo', [slots[0], { ...slots[1], clip: A }], saved)), [[[0, 1], 'Tor A', 'tor-a']]);
});

test('plan Figury: czysty cudzy szkic staje się moim Torem, opublikowany cudzy zostaje', () => {
  const slots = [{ id: 'szkic', dirty: false, clip: A }, { id: 'cudzy', dirty: false, clip: B }];
  assert.deepEqual(summary(planTrackSaves('Duo', slots, saved)), [[[0], 'Duo · P#1', null]]);
});

test('cudzy szkic: tylko cudzy i nieopublikowany', () => {
  assert.deepEqual(saved.map(foreignDraft), [false, false, true]);
  assert.equal(foreignDraft(undefined), false);
});
