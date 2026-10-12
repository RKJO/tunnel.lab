import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizePanel, tabOf, hotPart, saveTarget, PANEL_KEY } from './usePanelState.js';

test('I2: klucz zapisu to NOWY `tunnel.panel.v3` — v2 pisał `collapsed:false` bez wyboru użytkownika, więc stary `tunnel.panel` nie jest już czytany', () => {
  assert.equal(PANEL_KEY, 'tunnel.panel.v3');
});

// Domyślnie karta „W edytorze” rozwinięta, biblioteka ZWINIĘTA — na wszystkich trzech zakładkach
// (biblioteka: uwaga właściciela 2026-09-29, „na start zminimalizowana”).
const EXPANDED = { tracks: { card: false, lib: true }, figures: { card: false, lib: true }, sequences: { card: false, lib: true } };

test('zapis z v1 wczytuje się bez zmian (J2); brak jawnego collapsed = domyślnie zwinięty (panel v3, uwaga 2)', () => {
  assert.deepEqual(normalizePanel({ tab: 'poses', collapsed: true }), { tab: 'poses', collapsed: true, sections: EXPANDED, editorCollapsed: false });
  // Zapisany stan użytkownika z jawnym collapsed:false (v1/v2) wczytuje się bez zmian.
  assert.deepEqual(normalizePanel({ tab: 'tracks', collapsed: false }), { tab: 'tracks', collapsed: false, sections: EXPANDED, editorCollapsed: false });
  // Bez jawnego collapsed (stary zapis sprzed tego pola) — domyślnie zwinięty.
  assert.deepEqual(normalizePanel({ tab: 'figures' }), { tab: 'figures', collapsed: true, sections: EXPANDED, editorCollapsed: false });
});

test('zapis v2 z `lib` wczytuje się bez błędu, a `lib` odpada — przełącznika biblioteki nie ma (panel v3)', () => {
  assert.deepEqual(normalizePanel({ tab: 'sequences', lib: 'tracks', collapsed: false }), { tab: 'sequences', collapsed: false, sections: EXPANDED, editorCollapsed: false });
  assert.deepEqual(normalizePanel({ tab: 'tracks', lib: 'poses' }), { tab: 'tracks', collapsed: true, sections: EXPANDED, editorCollapsed: false });
});

test('pusty, zepsuty albo obcy zapis daje domyślne — panel ZWINIĘTY (panel v3, uwaga 2), karty ROZWINIĘTE (Task 3), biblioteki zwinięte', () => {
  for (const saved of [null, undefined, 'x', 7, { tab: 'garbage', lib: 7, collapsed: 'tak', sections: 'x' }]) {
    assert.deepEqual(normalizePanel(saved), { tab: 'poses', collapsed: true, sections: EXPANDED, editorCollapsed: false });
  }
});

test('Task 3: zwinięte karty wczytują się bez zmian; biblioteka startuje zwinięta zawsze, także po zapisanym rozwinięciu', () => {
  const saved = { tab: 'figures', collapsed: false, sections: { tracks: { card: true, lib: false }, figures: { card: false, lib: true } } };
  assert.deepEqual(normalizePanel(saved).sections, {
    tracks: { card: true, lib: true },
    figures: { card: false, lib: true },
    sequences: { card: false, lib: true },
  });
  // Śmieci w polu (nie boolean) → rozwinięte, jak brak.
  const garbage = { sections: { tracks: { card: 'tak', lib: null }, sequences: 7 } };
  assert.deepEqual(normalizePanel(garbage).sections, EXPANDED);
});

test('kolumna edycji startuje ROZWINIĘTA: zwija ją tylko jawnie zapisane `editorCollapsed: true` (układ 2026-10-12)', () => {
  assert.equal(normalizePanel({ editorCollapsed: true }).editorCollapsed, true);
  // Kontrola negatywna: zapis sprzed tego pola i śmieci nie zwijają kolumny.
  for (const saved of [null, { tab: 'tracks', collapsed: false }, { editorCollapsed: 'tak' }, { editorCollapsed: 1 }]) {
    assert.equal(normalizePanel(saved).editorCollapsed, false);
  }
});

test('tabOf: Pozycje i Tory dzielą jedną zakładkę (J1)', () => {
  assert.equal(tabOf('poses'), 'tracks');
  assert.equal(tabOf('tracks'), 'tracks');
  assert.equal(tabOf('figures'), 'figures');
  assert.equal(tabOf('sequences'), 'sequences');
});

test('Ctrl+S: fokus w części karty wygrywa, bez fokusu decyduje zakładka kolumny edycji (J6)', () => {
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
