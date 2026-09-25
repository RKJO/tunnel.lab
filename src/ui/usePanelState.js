import { useEffect, useState } from 'react';
import { read, write } from '../data/store.js';

/**
 * Zakładki panelu (pasek v2, J1): trzy. Poziomów danych dalej jest cztery (`relations.js`
 * LEVELS) — Pozycje i Tory dzielą zakładkę `tracks`, od v3 jedną listą Pozycji z Torami pod nimi.
 */
export const PANEL_TABS = [
  ['tracks', 'Pozycje i Tory'],
  ['figures', 'Figury'],
  ['sequences', 'Sekwencje'],
];

const KEY = 'tunnel.panel';

const LEVELS = ['poses', 'tracks', 'figures', 'sequences'];

/** Zakładka, na której leży poziom: Pozycje i Tory dzielą jedną (J1). */
export const tabOf = (level) => (level === 'poses' ? 'tracks' : level);

/**
 * Stan z `localStorage` → poprawny stan (J2). Zapis z v1 (`{ tab, collapsed }`) ma ten sam
 * kształt, więc wczytuje się bez zmian; `lib` z v2 (widok przełącznika biblioteki, którego od v3
 * nie ma) odpada bez błędu. Śmieci dają domyślne: Pozycje, zwinięty panel (panel v3, uwaga 2).
 *
 * Panel domyślnie ZWINIĘTY: brak `tunnel.panel` albo śmieciowy zapis dają `collapsed: true`.
 * Jawnie zapisane `collapsed: false` (stan użytkownika, także z v1/v2) wczytuje się bez zmian —
 * jedyna wartość, która NIE staje się zwinięciem, to explicit `false`.
 */
export function normalizePanel(saved) {
  const tab = LEVELS.includes(saved?.tab) ? saved.tab : 'poses';
  return { tab, collapsed: saved?.collapsed !== false };
}

/** Część karty, którą zapisze Ctrl+S (J6): fokus wygrywa, bez niego decyduje dolny pasek. */
export const hotPart = (barTab, focused = null) => focused ?? (barTab === 'cialo' ? 'pose' : 'track');

/** Selektor przycisku, który klika Ctrl+S (J6; poza wspólną zakładką jak Z4 v1). */
export function saveTarget(level, barTab, focused = null) {
  const tab = tabOf(level);
  return tab === 'tracks' ? `#card-${hotPart(barTab, focused)} [data-save]` : `#panel-${tab} [data-save]`;
}

/**
 * Otwarta zakładka i zwinięcie panelu, pamiętane w przeglądarce (L2). Stan w `App`,
 * nie w panelu: otwarcie Sekwencji czy „+ Dodaj Figurę" przełączają zakładkę (Z5).
 * `tab` to poziom (cztery wartości); `poses` i `tracks` otwierają tę samą wspólną zakładkę (`tabOf`).
 */
export function usePanelState() {
  const [state, setState] = useState(() => normalizePanel(read(KEY, null)));
  useEffect(() => {
    write(KEY, state);
  }, [state]);
  return {
    tab: state.tab,
    collapsed: state.collapsed,
    setTab: (tab) => setState((s) => (s.tab === tab ? s : { ...s, tab })),
    setCollapsed: (collapsed) => setState((s) => (s.collapsed === collapsed ? s : { ...s, collapsed })),
  };
}
