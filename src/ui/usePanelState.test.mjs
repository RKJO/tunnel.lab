import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizePanel, tabOf, hotPart, saveCard, saveTarget, PANEL_KEY } from './usePanelState.js';

test('I2: klucz zapisu to NOWY `tunnel.panel.v3` — v2 pisał `collapsed:false` bez wyboru użytkownika, więc stary `tunnel.panel` nie jest już czytany', () => {
  assert.equal(PANEL_KEY, 'tunnel.panel.v3');
});

// Biblioteka startuje ZWINIĘTA — na wszystkich trzech zakładkach (uwaga właściciela 2026-09-29, „na start
// zminimalizowana”). Kart „W edytorze” nie ma w panelu, więc nie ma też ich zwijania.
const EXPANDED = { tracks: { lib: true }, figures: { lib: true }, sequences: { lib: true } };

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

test('pusty, zepsuty albo obcy zapis daje domyślne — panel ZWINIĘTY (panel v3, uwaga 2), biblioteki zwinięte', () => {
  for (const saved of [null, undefined, 'x', 7, { tab: 'garbage', lib: 7, collapsed: 'tak', sections: 'x' }]) {
    assert.deepEqual(normalizePanel(saved), { tab: 'poses', collapsed: true, sections: EXPANDED, editorCollapsed: false });
  }
});

test('Task 3: biblioteka startuje zwinięta zawsze, także po zapisanym rozwinięciu; zapisana zwinięta karta „W edytorze” odpada', () => {
  const saved = { tab: 'figures', collapsed: false, sections: { tracks: { card: true, lib: false }, figures: { card: false, lib: true } } };
  assert.deepEqual(normalizePanel(saved).sections, EXPANDED);
  // Śmieci w polu (nie boolean) → jak brak.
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

test('Ctrl+S: we wspólnej zakładce decyduje krok kolumny edycji — Pozycja, Figura albo Tor (J6)', () => {
  assert.equal(hotPart('cialo'), 'pose');
  assert.equal(hotPart('szyk'), 'figure');
  assert.equal(hotPart('tor'), 'track');
  assert.equal(hotPart('waypoint'), 'track');
  assert.equal(saveTarget('poses', 'waypoint'), '#card-track [data-save]');
  assert.equal(saveTarget('tracks', 'cialo'), '#card-pose [data-save]');
  assert.equal(saveTarget('tracks', 'szyk'), '#card-figure [data-save]');
  // Kontrola negatywna: poza wspólną zakładką krok nie ma znaczenia (Z4 v1) — karty Figury
  // i Sekwencji żyją w kolumnie edycji jak pozostałe.
  assert.equal(saveTarget('figures', 'cialo'), '#card-figure [data-save]');
  assert.equal(saveTarget('sequences', 'tor'), '#card-sequence [data-save]');
});

test('saveCard: nazwa karty, którą zapisze przycisk w nagłówku kolumny, zgadza się z celem Ctrl+S', () => {
  assert.equal(saveCard('poses', 'cialo'), 'pose');
  assert.equal(saveCard('figures', 'szyk'), 'figure');
  assert.equal(saveCard('sequences', 'waypoint'), 'sequence');
  assert.equal(saveTarget('tracks', 'tor'), `#card-${saveCard('tracks', 'tor')} [data-save]`);
});
