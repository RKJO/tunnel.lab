import { useCallback, useEffect, useState } from 'react';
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

// I2 (final review): v2 pisał `collapsed:false` na KAŻDYM pierwszym montowaniu, więc stary klucz
// niesie wybór, którego nikt nie zrobił — właściciela włącznie. Nowy klucz startuje pusty dla
// wszystkich: stary `tunnel.panel` nie jest już czytany (żadnej migracji), więc panel v3 wystartuje
// zwinięty raz, u każdego, i od tego momentu pamięta prawdziwy wybór.
export const PANEL_KEY = 'tunnel.panel.v3';
const KEY = PANEL_KEY;

const LEVELS = ['poses', 'tracks', 'figures', 'sequences'];

/** Zakładka, na której leży poziom: Pozycje i Tory dzielą jedną (J1). */
export const tabOf = (level) => (level === 'poses' ? 'tracks' : level);

// Panel v3, Task 3: sekcja „Biblioteka" (`lib`) zwijana osobno na KAŻDEJ z trzech zakładek panelu.
// Karty „W edytorze" (dawna druga sekcja) przeszły do kolumny edycji i nie mają własnego zwijania.
const SECTION_TABS = ['tracks', 'figures', 'sequences'];

/**
 * Zwinięcie biblioteki per zakładka → poprawny stan. Biblioteka startuje ZWINIĘTA przy każdym
 * ładowaniu, zapis się nie liczy (właściciel 2026-09-29, „na start zminimalizowana”) — rozwinięcie
 * działa w sesji. Każda przeglądarka ma już zapisane `lib: false` z domyślnego rozwinięcia, więc
 * zmiana samego domyślnego nie zadziałałaby u nikogo. Stary zapis `card` (zwinięta karta) odpada.
 */
function normalizeSections() {
  return Object.fromEntries(SECTION_TABS.map((tab) => [tab, { lib: true }]));
}

/**
 * Stan z `localStorage` → poprawny stan (J2). Kształt `{ tab, collapsed }` (v1) wczytuje się bez
 * zmian; `lib` z v2 (widok przełącznika biblioteki, którego od v3 nie ma) odpada bez błędu. Śmieci
 * dają domyślne: Pozycje, zwinięty panel (panel v3, uwaga 2).
 *
 * Panel domyślnie ZWINIĘTY: brak zapisu pod `PANEL_KEY` albo śmieciowy zapis dają `collapsed: true`.
 * Jawnie zapisane `collapsed: false` (stan użytkownika POD TYM kluczem) wczytuje się bez zmian —
 * jedyna wartość, która NIE staje się zwinięciem, to explicit `false`. Stary klucz `tunnel.panel`
 * (v1/v2) nie jest czytany w ogóle (I2, final review): niósł `collapsed:false` zapisane bez
 * wyboru użytkownika, więc pod nowym kluczem wszyscy startują raz od tych samych domyślnych.
 *
 * Kolumna edycji (układ 2026-10-12) odwrotnie — domyślnie ROZWINIĘTA: zwija ją tylko jawnie
 * zapisane `editorCollapsed: true`, więc zapis sprzed tego pola daje rozwiniętą.
 */
export function normalizePanel(saved) {
  const tab = LEVELS.includes(saved?.tab) ? saved.tab : 'poses';
  return {
    tab,
    collapsed: saved?.collapsed !== false,
    sections: normalizeSections(),
    editorCollapsed: saved?.editorCollapsed === true,
  };
}

/** Pozycja albo Tor — wspólna zakładka biblioteki; Szyk to karta Figury, reszta kroków to karta Toru. */
export const hotPart = (barTab) => (barTab === 'cialo' ? 'pose' : barTab === 'szyk' ? 'figure' : 'track');

// Karty zapisu żyją w kolumnie edycji (`EditColumn`): `#card-pose`, `#card-track`, `#card-figure`, `#card-sequence`.
const CARD = { figures: 'figure', sequences: 'sequence' };

/** Krok kolumny, w którym stoi karta (Sekwencja nie ma kroku — to osobny widok). */
export const STEP_OF = { pose: 'cialo', track: 'tor', figure: 'szyk' };

/** Karta, którą zapisze Ctrl+S (J6): Figura i Sekwencja z zakładki biblioteki, a wspólna zakładka — wg kroku kolumny. */
export function saveCard(level, barTab) {
  const tab = tabOf(level);
  return tab === 'tracks' ? hotPart(barTab) : CARD[tab];
}

/** Selektor przycisku, który klika Ctrl+S (J6; poza wspólną zakładką jak Z4 v1). */
export const saveTarget = (level, barTab) => `#card-${saveCard(level, barTab)} [data-save]`;

/**
 * Otwarta zakładka, zwinięcie panelu i zwinięcie kolumny edycji, pamiętane w przeglądarce (L2).
 * Stan w `App`, nie w panelu: otwarcie Sekwencji czy „+ Dodaj Figurę" przełączają zakładkę (Z5),
 * a „Szyk ›" z karty Figury rozwija kolumnę edycji.
 * `tab` to poziom (cztery wartości); `poses` i `tracks` otwierają tę samą wspólną zakładkę (`tabOf`).
 */
export function usePanelState() {
  const [state, setState] = useState(() => normalizePanel(read(KEY, null)));
  useEffect(() => {
    write(KEY, state);
  }, [state]);
  // Stała tożsamość: scena woła ją po geście edycji z własnego `useCallback` (`App.jsx`),
  // a uchwyty w scenie kończą gest przy każdej zmianie tej funkcji.
  const setCollapsed = useCallback(
    (collapsed) => setState((s) => (s.collapsed === collapsed ? s : { ...s, collapsed })),
    []
  );
  return {
    tab: state.tab,
    collapsed: state.collapsed,
    sections: state.sections,
    editorCollapsed: state.editorCollapsed,
    setTab: (tab) => setState((s) => (s.tab === tab ? s : { ...s, tab })),
    setCollapsed,
    setEditorCollapsed: (editorCollapsed) =>
      setState((s) => (s.editorCollapsed === editorCollapsed ? s : { ...s, editorCollapsed })),
    // Zwinięcie sekcji (`lib`) jednej zakładki (Task 3) — reszta stanu bez zmian.
    setSectionCollapsed: (tab, part, collapsed) =>
      setState((s) =>
        s.sections[tab][part] === collapsed
          ? s
          : { ...s, sections: { ...s.sections, [tab]: { ...s.sections[tab], [part]: collapsed } } }
      ),
  };
}
