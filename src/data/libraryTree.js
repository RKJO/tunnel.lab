/**
 * Drzewo Figur i Sekwencji w bibliotece (docs/biblioteka/README.md): działy (`sections.js`), w dyscyplinach dalej liczba osób od
 * najmniejszej. Liczone z tego, co rekord już ma — bez osobnego pola w bazie.
 * Wiersze planu bez rekordu (`todo`, `catalogue.js`) stoją za rekordami grupy; liczba mówi wtedy „zrobione / wszystkie”.
 * Węzeł: `{ name, size, kids }` albo `{ name, size, rows }`.
 */
import { FIGURE_GROUP_LABELS } from '../anim/formation.js';
import { SECTIONS } from './sections.js';

const ORDER = ['entry', 'exit', 'transition', 'snake', 'vertical', 'mixer', 'random', 'block', 'skill', 'free'];
const LEARNING = ['basics', 'freefly'];

const groupOf = (f) => (ORDER.includes(f.group) ? f.group : 'free');

function groupName(section, group) {
  if (LEARNING.includes(section)) {
    if (group === 'entry' || group === 'exit') return 'Wejścia i wyjścia';
    if (group === 'transition') return 'Tranzycje';
    if (group === 'skill') return section === 'basics' ? 'Salta i obroty' : 'Layouty, orbity i inne';
  }
  if (section === 'dynamic' && ['entry', 'exit', 'transition'].includes(group)) return 'Wejście, przejścia, wyjście';
  if (group === 'random') return 'Randomy';
  if (group === 'block') return 'Bloki';
  return FIGURE_GROUP_LABELS[group];
}

const node = (name, list, rest) => {
  const done = list.filter((r) => !r.todo).length;
  return { name, size: done === list.length ? done : `${done} / ${list.length}`, ...rest };
};
/** Rekordy przed planem, reszta w swojej kolejności. */
const doneFirst = (rows) => [...rows.filter((r) => !r.todo), ...rows.filter((r) => r.todo)];
const ways = (rows) => [...new Set(rows.map((r) => r.count))].sort((a, b) => a - b);
const wayName = (n) => (n === 1 ? 'Solo' : `${n}-way`);

/** `section`: `(poziom, rekord) => dział` z `sectionIndex`. */
export function figureTree(figures, section) {
  const groups = (slug, rows) => {
    const sorted = [...rows].sort((a, b) => ORDER.indexOf(groupOf(a)) - ORDER.indexOf(groupOf(b)));
    const names = [...new Set(sorted.map((f) => groupName(slug, groupOf(f))))];
    return names.map((name) => {
      const own = sorted.filter((f) => groupName(slug, groupOf(f)) === name);
      return node(name, own, { rows: doneFirst(own) });
    });
  };
  return SECTIONS.flatMap(([slug, name]) => {
    const rows = figures.filter((f) => section('figures', f) === slug);
    if (!rows.length) return [];
    if (LEARNING.includes(slug)) return [node(name, rows, { kids: groups(slug, rows) })];
    const kids = ways(rows).map((n) => {
      const own = rows.filter((f) => f.count === n);
      return node(wayName(n), own, { kids: groups(slug, own) });
    });
    return [node(name, rows, { kids })];
  });
}

export function sequenceTree(sequences, section) {
  return SECTIONS.flatMap(([slug, name]) => {
    const rows = sequences.filter((s) => section('sequences', s) === slug);
    if (!rows.length) return [];
    if (LEARNING.includes(slug)) return [node(name, rows, { rows: doneFirst(rows) })];
    const kids = ways(rows).map((n) => {
      const own = rows.filter((s) => s.count === n);
      return node(wayName(n), own, { rows: doneFirst(own) });
    });
    return [node(name, rows, { kids })];
  });
}
