/**
 * Drzewo Figur i Sekwencji w bibliotece (docs/biblioteka/README.md): pule od najmniejszej liczby
 * osób. Liczone z tego, co rekord już ma (dział, grupa, liczba flyerów) — bez osobnego pola w bazie.
 * Wiersze planu bez rekordu (`todo`, `catalogue.js`) stoją za rekordami grupy; liczba mówi wtedy „zrobione / wszystkie”.
 * Węzeł: `{ name, size, kids }` albo `{ name, size, rows }`.
 */
import { FIGURE_GROUP_LABELS } from '../anim/formation.js';

const POOLS = ['Nauka', 'Dynamic Speed', 'Formation Skydiving', 'Vertical Formation Skydiving'];
const ORDER = ['entry', 'exit', 'transition', 'snake', 'vertical', 'mixer', 'random', 'block', 'skill', 'free'];
const ROUNDS = ['dynamic', 'fs', 'vfs'];

const groupOf = (f) => (ORDER.includes(f.group) ? f.group : 'free');

function poolOf(f) {
  const d = f.disciplines ?? [];
  if (d.includes('vfs')) return 'Vertical Formation Skydiving';
  if (d.includes('fs') || f.group === 'random' || f.group === 'block') return 'Formation Skydiving';
  if (d.includes('dynamic') || ['snake', 'vertical', 'mixer'].includes(f.group)) return 'Dynamic Speed';
  return 'Nauka';
}

function groupName(pool, group) {
  if (pool === 'Nauka') {
    if (group === 'entry' || group === 'exit') return 'Wejścia i wyjścia';
    if (group === 'transition') return 'Tranzycje';
    if (group === 'skill') return 'Salta, layouty i orbity';
  }
  if (pool === 'Dynamic Speed' && ['entry', 'exit', 'transition'].includes(group)) return 'Wejście, przejścia, wyjście';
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

export function figureTree(figures) {
  const groups = (pool, rows) => {
    const sorted = [...rows].sort((a, b) => ORDER.indexOf(groupOf(a)) - ORDER.indexOf(groupOf(b)));
    const names = [...new Set(sorted.map((f) => groupName(pool, groupOf(f))))];
    return names.map((name) => {
      const own = sorted.filter((f) => groupName(pool, groupOf(f)) === name);
      return node(name, own, { rows: doneFirst(own) });
    });
  };
  return POOLS.flatMap((pool) => {
    const rows = figures.filter((f) => poolOf(f) === pool);
    if (!rows.length) return [];
    if (pool === 'Nauka') return [node(pool, rows, { kids: groups(pool, rows) })];
    const kids = ways(rows).map((n) => {
      const own = rows.filter((f) => f.count === n);
      return node(n === 1 ? 'Solo' : `${n}-way`, own, { kids: groups(pool, own) });
    });
    return [node(pool, rows, { kids })];
  });
}

export function sequenceTree(sequences, figures = []) {
  // Runda z generatora bywa zapisana bez działu — wtedy mówią o niej jej Figury.
  const competitive = new Set(figures.filter((f) => poolOf(f) !== 'Nauka').map((f) => f.id));
  const round = (s) =>
    (s.disciplines ?? []).some((d) => ROUNDS.includes(d)) || (s.steps ?? []).some((step) => competitive.has(step.figure));
  return [['Nauka', (s) => !round(s)], ['Rundy', round]].flatMap(([name, is]) => {
    const rows = sequences.filter(is);
    if (!rows.length) return [];
    const kids = ways(rows).map((n) => {
      const own = rows.filter((s) => s.count === n);
      return node(`${n}-way`, own, { rows: doneFirst(own) });
    });
    return [node(name, rows, { kids })];
  });
}
