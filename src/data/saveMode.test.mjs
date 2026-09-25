import test from 'node:test';
import assert from 'node:assert/strict';

import { saveMode, slugKey, slugTaken } from './saveMode.js';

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
