import { runsOf } from '../anim/section.js';

/** Zaznaczanie kilku waypointów naraz: wspólne dla osi czasu, sceny i zakładki „Waypoint". */

/** Numery od `a` do `b` włącznie, rosnąco, w którąkolwiek stronę. */
export const span = (a, b) => Array.from({ length: Math.abs(b - a) + 1 }, (_, k) => Math.min(a, b) + k);

/** Co znaczy klik z klawiszem: Shift = odcinek od wybranego, Ctrl (⌘) = dołóż albo zdejmij jeden, bez = tylko ten. */
export const howOf = (e) => (e.shiftKey ? 'range' : e.ctrlKey || e.metaKey ? 'toggle' : null);

/**
 * Zaznaczenie po kliknięciu waypointu `i`: `{ list, at }` — zaznaczone rosnąco i wybrany, czyli ten, którego wartości
 * pokazują suwaki i na którym stoi zegar. Przy odcinku wybrany zostaje, więc kolejny Shift+klik liczy się od niego.
 */
export function pickWith(list, at, i, how) {
  if (how === 'range') return { list: span(at, i), at };
  if (how !== 'toggle') return { list: [i], at: i };
  if (!list.includes(i)) return { list: [...list, i].sort((a, b) => a - b), at: i };
  const left = list.filter((k) => k !== i);
  if (left.length === 0) return { list, at };
  const nearest = left.reduce((a, b) => (Math.abs(b - i) < Math.abs(a - i) ? b : a));
  return { list: left, at: at === i ? nearest : at };
}

/** Zaznaczenie do przeczytania, z numerami od 1: „5–9, 12". */
export const rangesLabel = (list) =>
  runsOf(list)
    .map(([a, b]) => (a === b ? `${a + 1}` : `${a + 1}–${b + 1}`))
    .join(', ');
