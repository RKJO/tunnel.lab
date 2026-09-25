import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizePanel, tabOf, hotPart, saveTarget } from './usePanelState.js';

test('zapis z v1 wczytuje się bez zmian (J2); brak jawnego collapsed = domyślnie zwinięty (panel v3, uwaga 2)', () => {
  assert.deepEqual(normalizePanel({ tab: 'poses', collapsed: true }), { tab: 'poses', collapsed: true });
  // Zapisany stan użytkownika z jawnym collapsed:false (v1/v2) wczytuje się bez zmian.
  assert.deepEqual(normalizePanel({ tab: 'tracks', collapsed: false }), { tab: 'tracks', collapsed: false });
  // Bez jawnego collapsed (stary zapis sprzed tego pola) — domyślnie zwinięty.
  assert.deepEqual(normalizePanel({ tab: 'figures' }), { tab: 'figures', collapsed: true });
});

test('zapis v2 z `lib` wczytuje się bez błędu, a `lib` odpada — przełącznika biblioteki nie ma (panel v3)', () => {
  assert.deepEqual(normalizePanel({ tab: 'sequences', lib: 'tracks', collapsed: false }), { tab: 'sequences', collapsed: false });
  assert.deepEqual(normalizePanel({ tab: 'tracks', lib: 'poses' }), { tab: 'tracks', collapsed: true });
});

test('pusty, zepsuty albo obcy zapis daje domyślne — panel ZWINIĘTY (panel v3, uwaga 2)', () => {
  for (const saved of [null, undefined, 'x', 7, { tab: 'garbage', lib: 7, collapsed: 'tak' }]) {
    assert.deepEqual(normalizePanel(saved), { tab: 'poses', collapsed: true });
  }
});

test('tabOf: Pozycje i Tory dzielą jedną zakładkę (J1)', () => {
  assert.equal(tabOf('poses'), 'tracks');
  assert.equal(tabOf('tracks'), 'tracks');
  assert.equal(tabOf('figures'), 'figures');
  assert.equal(tabOf('sequences'), 'sequences');
});

test('Ctrl+S: fokus w części karty wygrywa, bez fokusu decyduje dolny pasek (J6)', () => {
  assert.equal(hotPart('cialo', null), 'pose');
  assert.equal(hotPart('waypoint', null), 'track');
  assert.equal(hotPart('cialo', 'track'), 'track');
  assert.equal(saveTarget('poses', 'waypoint'), '#card-track [data-save]');
  assert.equal(saveTarget('tracks', 'cialo'), '#card-pose [data-save]');
  assert.equal(saveTarget('poses', 'szyk', 'pose'), '#card-pose [data-save]');
  // Kontrola negatywna: poza wspólną zakładką pasek i fokus nie mają znaczenia (Z4 v1).
  assert.equal(saveTarget('figures', 'cialo', 'pose'), '#panel-figures [data-save]');
  assert.equal(saveTarget('sequences', 'tor'), '#panel-sequences [data-save]');
});
