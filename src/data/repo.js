import { definePose, orientationOf, poseToJSON } from '../poses/schema.js';
import { defineClip, clipToJSON, setWaypointPose } from '../anim/clip.js';
import { defineFormation, formationToJSON } from '../anim/formation.js';
import { defineSequence, sequenceToJSON } from '../anim/sequence.js';
import { read, write } from './store.js';
import { ownHit } from './saveMode.js';

/**
 * Jedyne wejście aplikacji do zapisanych danych — teraz przez API.
 *
 * Sygnatury są te same, co w wersji na localStorage: `App.jsx` nie wie, że pod
 * spodem zmienił się świat. Po to ten plik powstał.
 *
 * Uwierzytelnianie idzie na sesyjnej cookie, bo front i API są same-origin
 * (w devie przez proxy Vite). Żadnego tokenu w localStorage.
 */
const API = '/api';

/*
 * Kopia awaryjna nieudanego zapisu.
 *
 * localStorage jako brudnopis wraca tu w jedynej roli, jaka mu została:
 * gdy serwer nie odpowiada, ułożona pozycja ma przetrwać zamknięcie karty.
 * Reużywamy istniejący store z `store.js` — zero nowego kodu na zapis.
 *
 * Osobny klucz dla toru — to inny zapis, nie ma prawa nadpisać kopii pozycji.
 */
const PENDING = 'tunnel-lab.pending.v1';
const PENDING_CLIP = 'tunnel-lab.pending-clip.v1';
const PENDING_FORMATION = 'tunnel-lab.pending-formation.v1';

/** Błąd z serwera niosący status — 400 to zła poza, 403 brak logowania, 409 zajęta pozycja. */
export class ApiError extends Error {
  constructor(status, body) {
    super(`API ${status}`);
    this.status = status;
    this.body = body;
  }
}

/*
 * 400 to zły zapis — retry wyśle dokładnie te same złe dane i dostanie
 * dokładnie ten sam 400. Kopię awaryjną wart trzymać tylko na błędy, które
 * ponowienie może naprawić: sieć padła, serwer padł (5xx) albo sesja wygasła (403).
 */
const isRetryable = (err) => {
  // Błąd spoza API (TypeError, zepsuty `req`) też trafia do kopii awaryjnej —
  // ale zostawia ślad, żeby usterka kodu nie udawała w nieskończoność „sieci".
  if (!(err instanceof ApiError)) console.error('Zapis nie doszedł do serwera:', err);
  return !(err instanceof ApiError) || err.status >= 500 || err.status === 403;
};

export const csrf = () => document.cookie.match(/(?:^|;\s*)csrftoken=([^;]*)/)?.[1] ?? '';

async function req(path, options = {}) {
  const res = await fetch(`${API}${path}`, {
    credentials: 'same-origin',
    ...options,
    // Musi wejść PO rozwinięciu `options`: inaczej własne `headers` wołającego
    // podmieniają cały obiekt i gubią `X-CSRFToken` — 403 bez wyjaśnienia.
    headers: { 'Content-Type': 'application/json', 'X-CSRFToken': csrf(), ...options.headers },
  });
  if (!res.ok) throw new ApiError(res.status, await res.json().catch(() => ({})));
  return res.status === 204 ? null : res.json();
}

/*
 * Cache listy zostaje z poprzedniej wersji: wołający dostają tablicę i sami
 * jej nie przeładowują. Teraz wypełnia go odpowiedź serwera.
 */
let poses = null;
let clips = null;
let formations = null;
let sequences = null;

/*
 * Pola rekordu obok `data`: `mine` (czy mój — „Kopiuj do siebie" vs ×), dyscypliny i `published`
 * (generator rund bierze cudzą Figurę tylko opublikowaną — etap B, D9; Tory też niosą `published`, bo
 * zapis Figury pyta przed zmianą opublikowanego Toru). Brak `mine` (stary backend
 * w oknie wdrożenia) znaczy „mój", jak dotąd; brak `published` — nieopublikowany.
 */
// `number` — krótki numer rekordu, z literą poziomu ID w aplikacji (`recordId`).
const own = (record) => ({ mine: record.mine ?? true, number: record.number ?? null });
// `approved` i `needsFix` — przegląd właściciela (`review.js`); to nie publikacja. `draft` — nieopublikowany rekord
// konta szkiców (brak pola = stary backend = zwykły rekord).
const withPublished = (record) => ({
  ...own(record),
  published: record.published === true,
  approved: Boolean(record.approved),
  needsFix: record.needs_fix === true,
  draft: record.draft === true,
});
const withDisciplines = (record) => ({ ...withPublished(record), disciplines: record.disciplines ?? [] });
// `locked` — blokada z admina: kłódka zamiast × (brak pola = stary backend = bez blokady).
// `order` — ręczna kolejność w kategorii (0 = nieustawiona; brak pola = stary backend).
const poseMeta = (record) => ({
  ...withPublished(record),
  kind: record.kind ?? null,
  locked: record.locked ?? false,
  order: record.order ?? 0,
  cover: record.cover ?? null,
});

/** Ustawienia publicznego playera z admina (`PlayerSettings`): `{ wind }` w procentach. */
export function playerSettings() {
  return req('/player-settings/');
}

export async function whoAmI() {
  return req('/me/');
}

export function pendingPose() {
  return read(PENDING, null);
}

export function pendingClip() {
  return read(PENDING_CLIP, null);
}

export function pendingFormation() {
  return read(PENDING_FORMATION, null);
}

/*
 * Wspólna logika dla savePose i retryPendingPose: POST powiedział „ok",
 * teraz trzeba zaktualizować cache i zwrócić wynik.
 */
async function updatePosesAfterSave(record) {
  const saved = { ...definePose({ ...record.data, custom: true }), ...poseMeta(record) };
  poses = [...(await listPoses()).filter((p) => p.id !== saved.id), saved];
  return { poses, id: saved.id };
}

/** One API record -> Pose, or null (logged) when the record is broken. */
export function poseFromRecord(record) {
  try {
    return { ...definePose({ ...record.data, custom: true }), ...poseMeta(record) };
  } catch (err) {
    // Not silent: a track pointing at it loses its silhouette.
    console.error(`Pozycja ${record.slug ?? record.data?.id} odrzucona przy wczytaniu:`, err);
    return null;
  }
}

export async function listPoses() {
  if (!poses) {
    const records = await req('/poses/');
    // definePose waliduje: uszkodzony rekord wypada, reszta zostaje —
    // tak samo, jak robił to store na localStorage.
    poses = records.flatMap((r) => poseFromRecord(r) ?? []);
  }
  return poses;
}

export async function savePose({ name, kind = null, pose, orientation = orientationOf(pose) }) {
  const data = poseToJSON({ ...pose, id: 'nowa', name, orientation });
  // `category` z lustra: serwer sprzed Taska 12 (rollback, okno wdrożenia) jej wymaga.
  const base = { name, category: data.category, data };
  // `kind` tylko, gdy jest: jawne `null` wyczyściłoby kategorię rekordu (KT4, KT8).
  const payload = kind ? { ...base, kind } : base;
  let record;
  try {
    record = await req('/poses/', { method: 'POST', body: JSON.stringify(payload) });
  } catch (err) {
    if (isRetryable(err)) write(PENDING, payload);
    throw err;
  }
  write(PENDING, null);
  return updatePosesAfterSave(record);
}

/**
 * Ponawia zapis odłożony po nieudanej próbie.
 *
 * Kopia trzyma dokładnie ten payload, który miał iść na serwer, więc nie ma
 * potrzeby odtwarzać stanu edytora — wystarczy wysłać go jeszcze raz.
 */
export async function retryPendingPose() {
  const pending = pendingPose();
  if (!pending) return null;

  const record = await req('/poses/', {
    method: 'POST',
    body: JSON.stringify(pending),
  });
  write(PENDING, null);
  return updatePosesAfterSave(record);
}

// DELETE-y z `keepalive`: „Cofnij” (useUndoDelete) wysyła je też przy zamknięciu karty.
/**
 * Kolejność Pozycji w kategorii (właściciel 2026-10-13): serwer nadaje `order` 1, 2, 3… w podanej
 * kolejności, wszystko albo nic (cudza Pozycja = 403). Zwraca świeżą listę.
 */
export async function reorderPoses(slugs) {
  const done = await req('/poses/reorder/', { method: 'POST', body: JSON.stringify({ slugs }) });
  const order = new Map(done.map((d) => [d.slug, d.order]));
  poses = (await listPoses()).map((p) => (order.has(p.id) ? { ...p, order: order.get(p.id) } : p));
  return poses;
}

export async function removePose(id) {
  await req(`/poses/${id}/`, { method: 'DELETE', keepalive: true });
  poses = (await listPoses()).filter((p) => p.id !== id);
  return poses;
}

const trackOf = (record) => ({
  ...defineClip(record.data),
  ...withPublished(record),
});

export async function listClips() {
  if (!clips) {
    const records = await req('/clips/');
    clips = records.flatMap((r) => {
      try {
        return [trackOf(r)];
      } catch (err) {
        console.error(`Tor ${r.slug ?? r.data?.id} odrzucony przy wczytaniu:`, err);
        return [];
      }
    });
  }
  return clips;
}

/*
 * Wspólna logika dla saveTrack i retryPendingClip — ten sam kształt co
 * `updatePosesAfterSave`, osobna funkcja bo cache i typ rekordu są inne.
 */
async function updateClipsAfterSave(record) {
  const saved = trackOf(record);
  clips = [...(await listClips()).filter((c) => c.id !== saved.id), saved];
  return { clips, id: saved.id };
}

/*
 * Ten sam kształt co `savePose`: kopia awaryjna na nieudany zapis, ale pod
 * osobnym kluczem — tor jest droższym artefaktem niż pozycja i nie ma prawa
 * nadpisać jej kopii ani zostać bez własnej.
 */
export async function saveTrack({ name, clip, poseId = null }) {
  /*
   * Stempel pozycji na pierwszym waypoincie.
   *
   * Żywy edytor pozwala zostawić ją gołą — sylwetkę bierze wtedy z panelu i tak
   * jest wygodnie przy układaniu. Ale zapisany tor ogląda ktoś inny, u kogo
   * w panelu stoi co innego, więc pozycja musi w danych SIEDZIEĆ. To jedyne
   * miejsce, gdzie stan panelu wchodzi do zapisu — reszta waypointów dziedziczy.
   * Waypoint z własną pozycją zostaje nietknięta.
   */
  const stamped = !poseId || clip.waypoints[0]?.poseId ? clip : setWaypointPose(clip, 0, poseId);
  const data = clipToJSON({ ...stamped, id: 'nowy' });
  let record;
  try {
    record = await req('/clips/', {
      method: 'POST',
      body: JSON.stringify({ label: name, data }),
    });
  } catch (err) {
    if (isRetryable(err)) write(PENDING_CLIP, { label: name, data });
    throw err;
  }
  write(PENDING_CLIP, null);
  return updateClipsAfterSave(record);
}

/** Ponawia zapis toru odłożony po nieudanej próbie — patrz `retryPendingPose`. */
export async function retryPendingClip() {
  const pending = pendingClip();
  if (!pending) return null;

  const record = await req('/clips/', {
    method: 'POST',
    body: JSON.stringify(pending),
  });
  write(PENDING_CLIP, null);
  return updateClipsAfterSave(record);
}

/** Szkic z filmu od razu do bazy, na konto szkiców: serwer niczego nim nie nadpisuje ani nie dubluje. */
export async function saveDraft(clip) {
  const record = await req('/clips/drafts/', {
    method: 'POST',
    body: JSON.stringify({ label: clip.label, data: clipToJSON({ ...clip, id: 'nowy' }) }),
  });
  return updateClipsAfterSave(record);
}

/**
 * Przegląd: `state` to `approved`, `fix` albo `todo`. Zwraca slug rekordu, na którym się dalej pracuje: zatwierdzony
 * szkic staje się własnym rekordem. Listy wczytają się od nowa.
 */
export async function reviewRecord(kind, id, state) {
  const record = await req(`/${kind}/${encodeURIComponent(id)}/review/`, { method: 'POST', body: JSON.stringify({ state }) });
  // Zatwierdzona Figura albo Sekwencja przynosi też własne Tory i Pozycje.
  Object.values(CACHES).forEach((drop) => drop());
  return record.slug;
}

/** Uwagi (`server/library/notes.py`); dopisanie i załatwienie zmienia też „do poprawy” rekordu, więc listy idą od nowa. */
export const listNotes = () => req('/notes/');
export async function changeNote(path, options) {
  await req(`/notes/${path}`, options);
  Object.values(CACHES).forEach((drop) => drop());
}

/** Moje rysunki na klatkach lotu (`server/library/drawings.py`); `key` = `clips/slug`. */
export const listDrawings = (key) => req(`/drawings/${key}/`);
export function putDrawing(key, drawing) {
  const body = JSON.stringify(drawing);
  // Zapis ma dojść też przy zamykaniu karty; przeglądarka bierze tak najwyżej 64 KB.
  return req(`/drawings/${key}/`, { method: 'PUT', body, keepalive: body.length < 60_000 });
}

/** Rolki z rozpiski i przypięte do nich loty (`server/www/reels.py`). */
export const listReels = () => req('/reels/');
export const pinFlight = (reelId, kind, slug, on) => req(`/reels/${reelId}/flight/`, { method: 'POST', body: JSON.stringify({ kind, slug, on }) });

export async function removeTrack(id) {
  await req(`/clips/${id}/`, { method: 'DELETE', keepalive: true });
  clips = (await listClips()).filter((c) => c.id !== id);
  return clips;
}

export async function listFormations() {
  if (!formations) {
    const records = await req('/formations/');
    formations = records.flatMap((r) => {
      try {
        return [{ ...defineFormation(r.data), ...withDisciplines(r) }];
      } catch (err) {
        console.error(`Formacja ${r.slug ?? r.data?.id} odrzucona przy wczytaniu:`, err);
        return [];
      }
    });
  }
  return formations;
}

/*
 * Wspólna logika dla saveFormation i retryPendingFormation — ten sam kształt
 * co `updateClipsAfterSave`.
 */
async function updateFormationsAfterSave(record) {
  const saved = { ...defineFormation(record.data), ...withDisciplines(record) };
  formations = [...(await listFormations()).filter((f) => f.id !== saved.id), saved];
  return { formations, id: saved.id };
}

/*
 * Ten sam kształt co `saveTrack`: kopia awaryjna pod WŁASNYM kluczem — nieudany zapis formacji
 * nie ma prawa nadpisać kopii toru ani zostać bez własnej. Działy idą jak przy Sekwencji:
 * pusta lista czyści działy Figury (karta startuje od działów wczytanej, więc nic nie ginie po cichu).
 */
export async function saveFormation({ name, count, flyers, group = 'free', code = '', disciplines = [] }) {
  // `meta` (pochodzenie z filmu) nie ma pola w edytorze: zapis tej samej Figury je przenosi z listy w pamięci.
  const { meta } = ownHit(name, formations ?? []) ?? {};
  const data = formationToJSON({ id: 'nowa', count, flyers, group, code, meta });
  let record;
  try {
    record = await req('/formations/', {
      method: 'POST',
      body: JSON.stringify({ label: name, data, disciplines }),
    });
  } catch (err) {
    if (isRetryable(err)) write(PENDING_FORMATION, { label: name, data, disciplines });
    throw err;
  }
  write(PENDING_FORMATION, null);
  return updateFormationsAfterSave(record);
}

/** Ponawia zapis formacji odłożony po nieudanej próbie — patrz `retryPendingPose`. */
export async function retryPendingFormation() {
  const pending = pendingFormation();
  if (!pending) return null;

  const record = await req('/formations/', {
    method: 'POST',
    body: JSON.stringify(pending),
  });
  write(PENDING_FORMATION, null);
  return updateFormationsAfterSave(record);
}

export async function removeFormation(id) {
  await req(`/formations/${id}/`, { method: 'DELETE', keepalive: true });
  formations = (await listFormations()).filter((f) => f.id !== id);
  return formations;
}

export async function listDisciplines() {
  return req('/disciplines/');
}

export async function listPoseKinds() {
  return req('/pose-kinds/');
}

/** Pule do generatora rund (etap B) — słownik jak dyscypliny, bez cache. */
export async function listPools() {
  return req('/pools/');
}

export async function listSequences() {
  if (!sequences) {
    const records = await req('/sequences/');
    sequences = records.flatMap((r) => {
      try {
        return [{ ...defineSequence(r.data), ...withDisciplines(r) }];
      } catch (err) {
        console.error(`Sekwencja ${r.slug ?? r.data?.id} odrzucona przy wczytaniu:`, err);
        return [];
      }
    });
  }
  return sequences;
}

// ponytail: bez kopii awaryjnej — Sekwencja to lista slugów, łatwa do odtworzenia.
// Dołożyć PENDING jak przy Figurze, gdy zapis zacznie ginąć w praktyce.
export async function saveSequence({ name, count, steps, disciplines = [] }) {
  const { meta } = ownHit(name, sequences ?? []) ?? {}; // jak przy Figurze: zapis tej samej Sekwencji niesie `meta`
  const record = await req('/sequences/', {
    method: 'POST',
    body: JSON.stringify({ label: name, data: sequenceToJSON({ id: 'nowa', count, steps, meta }), disciplines }),
  });
  const saved = { ...defineSequence(record.data), ...withDisciplines(record) };
  sequences = [...(await listSequences()).filter((q) => q.id !== saved.id), saved];
  return { sequences, id: saved.id };
}

export async function removeSequence(id) {
  await req(`/sequences/${id}/`, { method: 'DELETE', keepalive: true });
  sequences = (await listSequences()).filter((q) => q.id !== id);
  return sequences;
}

const CACHES = {
  poses: () => {
    poses = null;
  },
  clips: () => {
    clips = null;
  },
  formations: () => {
    formations = null;
  },
  sequences: () => {
    sequences = null;
  },
};

/** „Kopiuj do siebie" — zwraca slug kopii; lista tego typu przeładuje się przy następnym list*(). */
export async function copyRecord(kind, id) {
  const record = await req(`/${kind}/${id}/copy/`, { method: 'POST' });
  CACHES[kind]();
  return record.slug;
}

/**
 * „Pokaż na stronie”: `items` to `[rodzaj, slug, published]`, po kolei (Pozycje przed Torem — serwer odmawia
 * Toru z ukrytą Pozycją). Cofnięcie chowa na serwerze też to, co z rekordu korzysta, więc wszystkie listy
 * tracą ważność, także po błędzie w połowie.
 */
export async function setPublished(items) {
  try {
    for (const [kind, slug, published] of items) {
      await req(`/${kind}/${encodeURIComponent(slug)}/`, { method: 'PATCH', body: JSON.stringify({ published }) });
    }
  } finally {
    Object.values(CACHES).forEach((drop) => drop());
  }
}

/**
 * Okładka rekordu (tryb „Okładka” w studiu, plan strony Task 12). Multipart, więc bez `req`:
 * `Content-Type` z granicą części ustawia przeglądarka sama, a `req` wpisuje JSON.
 */
export function uploadCover(kind, slug, blob) {
  return upload(`/${kind}/${encodeURIComponent(slug)}/cover/`, { image: blob });
}

/** „Zdjęcie na voucher”: do galerii w panelu; `scenery` to `scenery.kind`, serwer dodaje przy Niebie źródła. */
export function uploadVoucherPhoto(file, name, scenery) {
  return upload('/voucher-photos/', { file, name, scenery });
}

async function upload(path, fields) {
  const body = new FormData();
  for (const [key, value] of Object.entries(fields)) body.append(key, value);
  const res = await fetch(`${API}${path}`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'X-CSRFToken': csrf() },
    body,
  });
  if (!res.ok) throw new ApiError(res.status, await res.json().catch(() => ({})));
  return res.json();
}
