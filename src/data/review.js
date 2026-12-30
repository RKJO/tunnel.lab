/**
 * Przegląd biblioteki (właściciel 30.12.2026): zatwierdzony ma zostać taki, jaki jest, „do poprawy” czeka na zmianę,
 * a reszta jest do przejrzenia. Publikacja to osobna rzecz: „Na stronie” widzi każdy.
 */
import { LEVELS } from './relations.js';

export const REVIEW = [
  ['todo', 'Do przejrzenia'],
  ['fix', 'Do poprawy'],
  ['approved', 'Zatwierdzone'],
  ['public', 'Na stronie'],
];

/** Rodzaj rekordu w API dla poziomu biblioteki. */
export const KIND = { poses: 'poses', tracks: 'clips', figures: 'formations', sequences: 'sequences' };

export const LEVEL_WORD = { poses: 'Pozycja', tracks: 'Tor', figures: 'Figura', sequences: 'Sekwencja' };

/** Stan do pokazania na przycisku; „do poprawy” wygrywa, bo na to się czeka. */
export const reviewState = (r) => (r.needsFix ? 'fix' : r.published ? 'public' : r.approved ? 'approved' : 'todo');

/**
 * Id rekordów pod filtrem przeglądu. Opublikowany rekord z uwagą „do poprawy” stoi w obu grupach. Szkic, z którego
 * jest już własny Tor o tej nazwie, nie dubluje go w „Zatwierdzonych”.
 */
export function reviewed(list, state) {
  const own = new Set(list.filter((r) => !r.draft).map((r) => r.label));
  return list.filter((r) => (state === 'public' ? r.published : reviewState(r) === state && !(state === 'approved' && r.draft && own.has(r.label))));
}

const find = (lists, level, id) => lists[level].find((r) => r.id === id);

/**
 * Ukryte rekordy, które muszą stać się widoczne razem z tym: Pozycje przed Torami, Tory przed Figurami, bo w tej
 * kolejności przyjmuje je serwer. Pozycje z lokalnych wersji kroków Sekwencji też.
 */
export function hiddenParts(graph, lists, level, id) {
  const ids = { [level]: new Set([id]) };
  for (let i = LEVELS.indexOf(level); i > 0; i--) {
    ids[LEVELS[i - 1]] = new Set([...ids[LEVELS[i]]].flatMap((x) => [...(graph.down[LEVELS[i]].get(x) ?? [])]));
  }
  if (level === 'sequences') {
    for (const step of find(lists, level, id)?.steps ?? []) {
      for (const local of Object.values(step.local ?? {})) for (const w of local.waypoints ?? []) if (w.poseId) ids.poses.add(w.poseId);
    }
  }
  return LEVELS.slice(0, LEVELS.indexOf(level)).flatMap((l) =>
    [...ids[l]].flatMap((x) => {
      const record = find(lists, l, x);
      return record && !record.published ? [{ level: l, record }] : [];
    })
  );
}

/** Opublikowane rekordy, które serwer schowa razem z tym, bo bez niego się nie odtworzą. */
export function shownUsers(graph, lists, level, id) {
  let ids = new Set([id]);
  return LEVELS.slice(LEVELS.indexOf(level), -1).flatMap((l, i) => {
    const up = LEVELS[LEVELS.indexOf(level) + i + 1];
    const records = [...new Set([...ids].flatMap((x) => [...(graph.up[l].get(x) ?? [])]))]
      .map((x) => find(lists, up, x))
      .filter((r) => r?.published);
    ids = new Set(records.map((r) => r.id));
    return records.map((record) => ({ level: up, record }));
  });
}
