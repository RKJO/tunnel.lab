import { useEffect, useState } from 'react';
import { read, write } from '../data/store.js';

/**
 * Zakładki panelu (pasek v2, J1): trzy. Poziomów danych dalej jest cztery (`relations.js`
 * LEVELS) — Pozycje i Tory dzielą zakładkę `tracks` z przełącznikiem biblioteki (J4).
 */
export const PANEL_TABS = [
  ['tracks', 'Pozycje i Tory'],
  ['figures', 'Figury'],
  ['sequences', 'Sekwencje'],
];

const KEY = 'tunnel.panel';

const LEVELS = ['poses', 'tracks', 'figures', 'sequences'];
const INSIDE = ['poses', 'tracks'];

/** Widoki biblioteki we wspólnej zakładce „Pozycje i Tory" (pasek v2, J4). */
export const LIBRARY_VIEWS = [
  ['poses', 'Pozycje'],
  ['tracks', 'Tory'],
];

/** Zakładka, na której leży poziom: Pozycje i Tory dzielą jedną (J1). */
export const tabOf = (level) => (level === 'poses' ? 'tracks' : level);

/**
 * Stan z `localStorage` → poprawny stan v2 (J2). Zapis z v1 (`{ tab, collapsed }`) ma ten sam
 * kształt, więc wczytuje się bez zmian; `lib` pamięta widok biblioteki, gdy otwarta jest inna
 * zakładka. Śmieci dają domyślne: Pozycje, zwinięty panel (panel v3, uwaga 2).
 *
 * Panel domyślnie ZWINIĘTY: brak `tunnel.panel` albo śmieciowy zapis dają `collapsed: true`.
 * Jawnie zapisane `collapsed: false` (stan użytkownika, także z v1/v2) wczytuje się bez zmian —
 * jedyna wartość, która NIE staje się zwinięciem, to explicit `false`.
 */
export function normalizePanel(saved) {
  const tab = LEVELS.includes(saved?.tab) ? saved.tab : 'poses';
  const lib = INSIDE.includes(tab) ? tab : INSIDE.includes(saved?.lib) ? saved.lib : 'poses';
  return { tab, lib, collapsed: saved?.collapsed !== false };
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
 * `tab` to poziom (cztery wartości), `lib` to widok biblioteki wspólnej zakładki.
 */
export function usePanelState() {
  const [state, setState] = useState(() => normalizePanel(read(KEY, null)));
  useEffect(() => {
    write(KEY, state);
  }, [state]);
  return {
    tab: state.tab,
    lib: state.lib,
    collapsed: state.collapsed,
    setTab: (tab) => setState((s) => (s.tab === tab ? s : { ...s, tab, lib: INSIDE.includes(tab) ? tab : s.lib })),
    setCollapsed: (collapsed) => setState((s) => (s.collapsed === collapsed ? s : { ...s, collapsed })),
  };
}
