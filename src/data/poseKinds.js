import { orientationOf } from '../poses/schema.js';

/**
 * Kategorie Pozycji (pasek v2, KT6–KT9): słownik z panelu admina (`/api/pose-kinds/`).
 * Każda kategoria ma orientację ciała do strugi i tę czyta fizyka — przez starą `category`,
 * którą serwer ustawia z kategorii (lustro na starej liście, KT5). Front nie rusza więc
 * `orientationOf`, JSON Schema ani walidatora `definePose`.
 */

/** To samo co seed migracji 0007 — gdy lista z API się nie wczyta (KT9). */
export const FALLBACK_KINDS = [
  { slug: 'belly', name: 'Belly', orientation: 'belly', order: 1 },
  { slug: 'back', name: 'Back', orientation: 'back', order: 2 },
  { slug: 'head-up', name: 'Head up', orientation: 'head-up', order: 3 },
  { slug: 'head-down', name: 'Head down', orientation: 'head-down', order: 4 },
  { slug: 'door', name: 'Door', orientation: 'door', order: 5 },
];

/** Grupa na Pozycje, których kategorii nie ma w słowniku. `~` spoza SlugField ([-a-zA-Z0-9_]) —
 * admin nie może nazwać kategorii „Inne" i dostać ten sam slug (duplikat grup/wierszy/chipów). */
export const OTHER = '~inne';

// Orientacja → wartość ze starej listy CATEGORIES; front sprzed A1 czyta tylko ją.
// Lustro `LEGACY_CATEGORY` w server/library/models.py.
const LEGACY = { 'head-up': 'sit' };
export const legacyCategory = (orientation) => LEGACY[orientation] ?? orientation;

/** Slug kategorii, pod którą Pozycja stoi w bibliotece (KT6). */
export function kindOf(pose, kinds) {
  const known = (slug) => kinds.some((k) => k.slug === slug);
  if (pose.kind && known(pose.kind)) return pose.kind;
  const orientation = orientationOf(pose);
  return known(orientation) ? orientation : OTHER;
}

/** Kategoria wybrana w karcie (KT7): znana, a inaczej pierwsza z tą samą orientacją. */
export function defaultKind(pose, kinds) {
  const slug = kindOf(pose, kinds);
  return (
    kinds.find((k) => k.slug === slug) ??
    kinds.find((k) => k.orientation === orientationOf(pose)) ??
    kinds[0]
  );
}

/** „Eagle (head up)" — gdy nazwa nie mówi, jak kategoria leci. */
export const kindLabel = (kind) =>
  kind.slug === kind.orientation ? kind.name : `${kind.name} (${kind.orientation.replace('-', ' ')})`;

/** Grupy biblioteki w kolejności słownika, puste pominięte, „Inne" na końcu (W9). */
export function groupByKind(poses, kinds) {
  return [...kinds.map((k) => ({ slug: k.slug, name: k.name })), { slug: OTHER, name: 'Inne' }]
    .map((g) => ({ ...g, rows: poses.filter((p) => kindOf(p, kinds) === g.slug) }))
    .filter((g) => g.rows.length > 0);
}

/**
 * Wiersze wspólnej biblioteki (panel v3, uwagi 3–4): Pozycje z Torami pod sobą. Tor stoi pod każdą
 * Pozycją swoich waypointów — jawne `poseId`, jak R1. Filtry łączą się przez AND (F4): powiązań
 * (`visible.poses`/`visible.tracks` — Set id albo `null`), chip kategorii (`kind`; Tory idą za
 * swoją Pozycją) i szukajka (`q`, małymi literami). Przy szukajce Pozycja zostaje, gdy pasuje jej
 * nazwa albo nazwa któregoś jej Toru; wtedy pod nią stoją tylko pasujące Tory, a `hit` każe je
 * pokazać rozwinięte.
 */
// ponytail: Pozycje × Tory na każdy render — przy setkach Torów nic; przy tysiącach brać Tory
// Pozycji z `graph.up.poses` zamiast filtra po całej liście.
export function posesWithTracks({ poses, tracks, graph, kinds, kind = null, q = '', visible = {} }) {
  const kept = (set, id) => !set || set.has(id);
  const inFilter = tracks.filter((t) => kept(visible.tracks, t.id));
  const match = (name) => (name ?? '').toLowerCase().includes(q);
  return poses
    .filter((p) => kept(visible.poses, p.id) && (!kind || kindOf(p, kinds) === kind))
    .flatMap((pose) => {
      const own = inFilter.filter((t) => graph.down.tracks.get(t.id)?.has(pose.id));
      const hits = q ? own.filter((t) => match(t.label)) : [];
      if (q && !hits.length && !match(pose.name ?? pose.id)) return [];
      return [{ pose, tracks: hits.length ? hits : own, hit: hits.length > 0 }];
    });
}
