import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizePanel, tabOf, hotPart, saveTarget, PANEL_KEY } from './usePanelState.js';

test('I2: klucz zapisu to NOWY `tunnel.panel.v3` — v2 pisał `collapsed:false` bez wyboru użytkownika, więc stary `tunnel.panel` nie jest już czytany', () => {
  assert.equal(PANEL_KEY, 'tunnel.panel.v3');
});

// Sekcje domyślnie rozwinięte — na wszystkich trzech zakładkach, oba pola (`card`, `lib`).
const EXPANDED = { tracks: { card: false, lib: false }, figures: { card: false, lib: false }, sequences: { card: false, lib: false } };

test('zapis z v1 wczytuje się bez zmian (J2); brak jawnego collapsed = domyślnie zwinięty (panel v3, uwaga 2)', () => {
  assert.deepEqual(normalizePanel({ tab: 'poses', collapsed: true }), { tab: 'poses', collapsed: true, sections: EXPANDED });
  // Zapisany stan użytkownika z jawnym collapsed:false (v1/v2) wczytuje się bez zmian.
  assert.deepEqual(normalizePanel({ tab: 'tracks', collapsed: false }), { tab: 'tracks', collapsed: false, sections: EXPANDED });
  // Bez jawnego collapsed (stary zapis sprzed tego pola) — domyślnie zwinięty.
  assert.deepEqual(normalizePanel({ tab: 'figures' }), { tab: 'figures', collapsed: true, sections: EXPANDED });
});

test('zapis v2 z `lib` wczytuje się bez błędu, a `lib` odpada — przełącznika biblioteki nie ma (panel v3)', () => {
  assert.deepEqual(normalizePanel({ tab: 'sequences', lib: 'tracks', collapsed: false }), { tab: 'sequences', collapsed: false, sections: EXPANDED });
  assert.deepEqual(normalizePanel({ tab: 'tracks', lib: 'poses' }), { tab: 'tracks', collapsed: true, sections: EXPANDED });
});

test('pusty, zepsuty albo obcy zapis daje domyślne — panel ZWINIĘTY (panel v3, uwaga 2), sekcje ROZWINIĘTE (Task 3)', () => {
  for (const saved of [null, undefined, 'x', 7, { tab: 'garbage', lib: 7, collapsed: 'tak', sections: 'x' }]) {
    assert.deepEqual(normalizePanel(saved), { tab: 'poses', collapsed: true, sections: EXPANDED });
  }
});

test('Task 3: zapis v3 ze zwiniętymi sekcjami wczytuje się bez zmian; śmieci w jednej zakładce/polu dają rozwinięcie tylko tam', () => {
  const saved = { tab: 'figures', collapsed: false, sections: { tracks: { card: true, lib: false }, figures: { card: false, lib: true } } };
  assert.deepEqual(normalizePanel(saved).sections, {
    tracks: { card: true, lib: false },
    figures: { card: false, lib: true },
    sequences: { card: false, lib: false },
  });
  // Śmieci w polu (nie boolean) → rozwinięte, jak brak.
  const garbage = { sections: { tracks: { card: 'tak', lib: null }, sequences: 7 } };
  assert.deepEqual(normalizePanel(garbage).sections, EXPANDED);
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
