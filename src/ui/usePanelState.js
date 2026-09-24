import { useEffect, useState } from 'react';
import { read, write } from '../data/store.js';

/** Zakładki panelu bocznego w kolejności budowania (pasek-boczny, Z1). Id = poziom w `relations.js`. */
export const PANEL_TABS = [
  ['poses', 'Pozycje'],
  ['tracks', 'Tory'],
  ['figures', 'Figury'],
  ['sequences', 'Sekwencje'],
];

const KEY = 'tunnel.panel';

/**
 * Otwarta zakładka i zwinięcie panelu, pamiętane w przeglądarce (L2). Stan w `App`,
 * nie w panelu: otwarcie Sekwencji czy „+ Dodaj Figurę" przełączają zakładkę (Z5).
 * Pusty albo zepsuty zapis daje domyślne: rozwinięty panel na Pozycjach.
 */
export function usePanelState() {
  const [state, setState] = useState(() => {
    const saved = read(KEY, null);
    return {
      tab: PANEL_TABS.some(([id]) => id === saved?.tab) ? saved.tab : 'poses',
      collapsed: saved?.collapsed === true,
    };
  });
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
