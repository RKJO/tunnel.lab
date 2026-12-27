import { EN } from './i18n/en.js';

/**
 * Język publicznego playera: angielski tylko z adresem `lang=en` (linki z made4.pl/en), inaczej polski.
 * Kluczem słownika jest polski tekst, więc brak wpisu zostawia go po polsku zamiast pustego miejsca.
 * Studio nie jest tłumaczone. Spec: docs/superpowers/specs/2026-10-04-wersja-en-design.md.
 */
export const langOf = (search) => (new URLSearchParams(search).get('lang') === 'en' ? 'en' : 'pl');

export const lang = typeof window === 'undefined' ? 'pl' : langOf(window.location.search);
if (lang === 'en' && typeof document !== 'undefined') document.documentElement.lang = 'en';

export const translate = (pl, to = lang) => (to === 'en' ? (EN[pl] ?? pl) : pl);
export const t = (pl) => translate(pl);
