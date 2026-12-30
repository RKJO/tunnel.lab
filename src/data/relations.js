/**
 * Powiązania biblioteki (spec 2026-09-24-pasek-boczny, R1): Pozycja ← Tor ← Figura ← Sekwencja.
 *
 * Wszystko wiele-do-wielu (Tor używa kilku Pozycji, Pozycja jest w wielu Torach), więc
 * graf, nie drzewo. Liczony z danych, które front i tak ma — listy z API niosą pełne
 * `data`. Poziomy nazywają się jak zakładki panelu bocznego.
 *
 * ponytail: lokalne wersje kroków (`steps[].local`) nie tworzą powiązań — to warianty
 * kroku, nie rekordy biblioteki. Dołożyć, gdy zabraknie.
 */
const LETTERS = { poses: 'P', tracks: 'T', figures: 'F', sequences: 'SQ' };
/** ID rekordu do rozmowy: „T12”. „S-1” i „V-3” to kody figur z przepisów, stąd Sekwencja ma dwie litery. */
export const recordId = (level, record) => (record?.number ? `${LETTERS[level]}${record.number}` : null);

export const LEVELS = ['poses', 'tracks', 'figures', 'sequences'];

const EMPTY = new Set();

function invert(down) {
  const up = new Map();
  for (const [parent, kids] of down) {
    for (const kid of kids) {
      if (!up.has(kid)) up.set(kid, new Set());
      up.get(kid).add(parent);
    }
  }
  return up;
}

/**
 * `down[poziom]`: id → Set id poziomu niżej („z czego jest").
 * `up[poziom]`: id → Set id poziomu wyżej („kto tego używa").
 * Tor → Pozycje tylko przez JAWNE `poseId` — waypoint bez niego dziedziczy, a zapis
 * toru i tak stempluje pozycję na pierwszym (`repo.saveTrack`).
 */
export function buildGraph({ tracks = [], formations = [], sequences = [] }) {
  const down = {
    tracks: new Map(tracks.map((t) => [t.id, new Set(t.waypoints.map((w) => w.poseId).filter(Boolean))])),
    figures: new Map(formations.map((f) => [f.id, new Set(f.flyers.map((s) => s.clipId))])),
    sequences: new Map(sequences.map((s) => [s.id, new Set(s.steps.map((st) => st.figure))])),
  };
  return { down, up: { poses: invert(down.tracks), tracks: invert(down.figures), figures: invert(down.sequences) } };
}

function step(map, ids) {
  const out = new Set();
  for (const id of ids) for (const k of map.get(id) ?? EMPTY) out.add(k);
  return out;
}

/** Id poziomu `to` powiązane z rekordem `from = { level, id }`, przechodnio w górę albo w dół. */
export function related(graph, from, to) {
  const a = LEVELS.indexOf(from.level);
  const b = LEVELS.indexOf(to);
  if (a === b) return null;
  let ids = new Set([from.id]);
  if (b > a) for (let i = a; i < b; i++) ids = step(graph.up[LEVELS[i]], ids);
  else for (let i = a; i > b; i--) ids = step(graph.down[LEVELS[i]], ids);
  return ids;
}

/** Ilu rekordów poziomu wyżej używa tego rekordu (0 → „nieużyty"). */
export const usedBy = (graph, level, id) => graph.up[level]?.get(id)?.size ?? 0;

/** Z ilu rekordów poziomu niżej ten rekord się składa. */
export const madeOf = (graph, level, id) => graph.down[level]?.get(id)?.size ?? 0;

/** Filtr powiązań `{ level, id }` na rekord, którego już nie ma w bibliotece, znika (R5). */
export const aliveFilter = (filter, lists) =>
  filter && lists[filter.level]?.some((r) => r.id === filter.id) ? filter : null;

/**
 * Rekordy listy widoczne pod filtrem (`visible` = Set id albo `null` — bez filtra).
 * Liczby na zakładkach liczą TE wiersze, nie rozmiar zbioru: Figura wskazująca usunięty
 * Tor daje id, którego na liście nie ma.
 */
export const visibleRows = (list, visible) => (visible ? list.filter((r) => visible.has(r.id)) : list);

/**
 * Pozycja, od której Tor się zaczyna: pierwsze jawne `poseId` (zapis toru stempluje je na pierwszym
 * waypoincie). Pod nią Tor stoi w bibliotece na made4.pl i w temacie publicznego playera.
 */
export const startPose = (track) => track?.waypoints.find((w) => w.poseId)?.poseId ?? null;
