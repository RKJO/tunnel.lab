/**
 * Działy biblioteki (docs/biblioteka/README.md, „Działy”): gdzie rekord leży, bez względu na to, czy to Pozycja, Tor, Figura
 * czy Sekwencja. Każdy rekord ma dokładnie jeden. Liczone z tego, co już jest (plan biblioteki, dyscyplina, grupa, Tory i Figury
 * w środku), bez pola w bazie. Podstawy to droga początkującego: belly, back, tranzycje i head up. Head down i to, co po nim, to kierunki: Freefly, Dynamic, FS, VFS.
 */
import { planRow } from './catalogue.js';
import { orientationOf } from '../poses/schema.js';

export const SECTIONS = [
  ['basics', 'Podstawy'],
  ['freefly', 'Freefly'],
  ['dynamic', 'Dynamic'],
  ['fs', 'FS'],
  ['vfs', 'VFS'],
];
export const sectionName = (slug) => SECTIONS.find(([s]) => s === slug)?.[1];
const RANK = Object.fromEntries(SECTIONS.map(([slug], i) => [slug, i]));
const COMPETITION = ['vfs', 'fs', 'dynamic'];

// Figury z zawodów: kod elementu w nazwie („S-2 Head-down…”) albo wejście wprost do head up i head down.
const DYNAMIC = /(^|[^\p{L}\p{N}])[SVM]-\d|snake|(wejści|wyjści|exit)\p{L}*[ ,].*head[ -]?(up|down)/iu;
const FREEFLY = /head[ -]?down|carv|flare|stall|walker|breaker|layout|eagle|bottom loop|switch/iu;
// Carving na brzuchu i na plecach to dodatkowy Tor podstawowej Pozycji.
const BASIC_CARVING = /^(belly|back): carving$/iu;

function byName(text) {
  if (BASIC_CARVING.test(text)) return 'basics';
  if (DYNAMIC.test(text)) return 'dynamic';
  return FREEFLY.test(text) ? 'freefly' : null;
}

/** Dyscyplina zawodów z działów rekordu albo z grupy Figury; null, gdy rekord jest do nauki. */
function competitionOf({ disciplines = [], group }) {
  const own = COMPETITION.find((d) => disciplines.includes(d));
  if (own) return own;
  if (group === 'random' || group === 'block') return 'fs';
  return ['snake', 'vertical', 'mixer'].includes(group) ? 'dynamic' : null;
}

const furthest = (list) => list.reduce((best, s) => (RANK[s] > RANK[best] ? s : best), 'basics');

/** `(poziom, rekord) => dział`. Wiersz planu (`todo`) liczy się tak samo jak rekord. */
export function sectionIndex({ poses = [], tracks = [], figures = [] }, catalogue = []) {
  const at = {
    poses: new Map(poses.map((r) => [r.id, r])),
    tracks: new Map(tracks.map((r) => [r.id, r])),
    figures: new Map(figures.map((r) => [r.id, r])),
  };
  const known = new Map();
  const inner = (level, ids) => furthest([...new Set(ids)].flatMap((id) => (at[level].has(id) ? [of(level, at[level].get(id))] : [])));

  function compute(level, record) {
    if (level === 'figures' || level === 'sequences') {
      const own = competitionOf(record);
      if (own) return own;
    }
    // Nazwa z planu, gdy rekord jest z planu: własną nazwę można zmienić, a miejsce w bibliotece zostaje.
    const row = record.todo ? record : planRow(catalogue, level, record);
    const named = byName(row?.name ?? record.name ?? record.label ?? '');
    if (named) return named;
    if (row && level !== 'sequences') return 'basics';
    if (level === 'poses') return orientationOf(record) === 'head-down' ? 'freefly' : 'basics';
    if (level === 'tracks') return inner('poses', (record.waypoints ?? []).flatMap((w) => w.poseId ?? []));
    if (level === 'figures') return inner('tracks', (record.flyers ?? []).map((f) => f.clipId));
    return inner('figures', (record.steps ?? []).map((s) => s.figure));
  }
  function of(level, record) {
    const key = `${level} ${record.id}`;
    if (!known.has(key)) known.set(key, compute(level, record));
    return known.get(key);
  }
  return of;
}
