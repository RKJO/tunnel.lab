import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizePanel, tabOf, hotPart, saveCard, saveTarget, PANEL_KEY } from './usePanelState.js';

test('I2: klucz zapisu to NOWY `tunnel.panel.v3` — v2 pisał `collapsed:false` bez wyboru użytkownika, więc stary `tunnel.panel` nie jest już czytany', () => {
  assert.equal(PANEL_KEY, 'tunnel.panel.v3');
});

test('zapis z v1 wczytuje się bez zmian (J2); brak jawnego collapsed = domyślnie zwinięty (panel v3, uwaga 2)', () => {
  assert.deepEqual(normalizePanel({ tab: 'poses', collapsed: true }), { tab: 'poses', collapsed: true, editorCollapsed: false, editorHeight: null, cardsCollapsed: false });
  // Zapisany stan użytkownika z jawnym collapsed:false (v1/v2) wczytuje się bez zmian.
  assert.deepEqual(normalizePanel({ tab: 'tracks', collapsed: false }), { tab: 'tracks', collapsed: false, editorCollapsed: false, editorHeight: null, cardsCollapsed: false });
  // Bez jawnego collapsed (stary zapis sprzed tego pola) — domyślnie zwinięty.
  assert.deepEqual(normalizePanel({ tab: 'figures' }), { tab: 'figures', collapsed: true, editorCollapsed: false, editorHeight: null, cardsCollapsed: false });
});

test('zapis v2 z `lib` i v3 z `sections` wczytuje się bez błędu, a oba pola odpadają — lista biblioteki jest zawsze rozwinięta (2026-10-26)', () => {
  assert.deepEqual(normalizePanel({ tab: 'sequences', lib: 'tracks', collapsed: false }), { tab: 'sequences', collapsed: false, editorCollapsed: false, editorHeight: null, cardsCollapsed: false });
  assert.deepEqual(normalizePanel({ tab: 'tracks', lib: 'poses' }), { tab: 'tracks', collapsed: true, editorCollapsed: false, editorHeight: null, cardsCollapsed: false });
  const v3 = { tab: 'figures', collapsed: false, sections: { tracks: { card: true, lib: false }, figures: { lib: true } } };
  assert.deepEqual(normalizePanel(v3), { tab: 'figures', collapsed: false, editorCollapsed: false, editorHeight: null, cardsCollapsed: false });
});

test('pusty, zepsuty albo obcy zapis daje domyślne — panel ZWINIĘTY (panel v3, uwaga 2)', () => {
  for (const saved of [null, undefined, 'x', 7, { tab: 'garbage', lib: 7, collapsed: 'tak', sections: 'x' }]) {
    assert.deepEqual(normalizePanel(saved), { tab: 'poses', collapsed: true, editorCollapsed: false, editorHeight: null, cardsCollapsed: false });
  }
});

test('kolumna edycji startuje ROZWINIĘTA: zwija ją tylko jawnie zapisane `editorCollapsed: true` (układ 2026-10-12)', () => {
  assert.equal(normalizePanel({ editorCollapsed: true }).editorCollapsed, true);
  // Kontrola negatywna: zapis sprzed tego pola i śmieci nie zwijają kolumny.
  for (const saved of [null, { tab: 'tracks', collapsed: false }, { editorCollapsed: 'tak' }, { editorCollapsed: 1 }]) {
    assert.equal(normalizePanel(saved).editorCollapsed, false);
  }
});

test('kolumna kart zapisu startuje ROZWINIĘTA: zwija ją tylko jawnie zapisane `cardsCollapsed: true` (2026-10-27)', () => {
  assert.equal(normalizePanel({ cardsCollapsed: true }).cardsCollapsed, true);
  for (const saved of [null, { editorCollapsed: true }, { cardsCollapsed: 'tak' }]) {
    assert.equal(normalizePanel(saved).cardsCollapsed, false);
  }
});

test('wysokość paska edycji: liczba od 120 px wczytuje się zaokrąglona, reszta (brak, śmieci, za mało) = z treści', () => {
  assert.equal(normalizePanel({ editorHeight: 333.4 }).editorHeight, 333);
  for (const saved of [null, { editorHeight: 'tak' }, { editorHeight: 80 }, { editorHeight: NaN }]) {
    assert.equal(normalizePanel(saved).editorHeight, null);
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
  assert.equal(hotPart('wideo'), 'pose');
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
