import { definePose, poseToJSON } from '../poses/schema.js';
import { defineClip, clipToJSON } from '../anim/clip.js';
import { read, write } from './store.js';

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
 */
const PENDING = 'tunnel-lab.pending.v1';

/** Błąd z serwera niosący status — 400 to zła poza, 403 brak logowania, 409 zajęta pozycja. */
export class ApiError extends Error {
  constructor(status, body) {
    super(`API ${status}`);
    this.status = status;
    this.body = body;
  }
}

const csrf = () => document.cookie.match(/(?:^|;\s*)csrftoken=([^;]*)/)?.[1] ?? '';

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

export async function whoAmI() {
  return req('/me/');
}

export function pendingPose() {
  return read(PENDING, null);
}

/*
 * Wspólna logika dla savePose i retryPendingPose: POST powiedział „ok",
 * teraz trzeba zaktualizować cache i zwrócić wynik.
 */
async function updatePosesAfterSave(record) {
  const saved = definePose({ ...record.data, custom: true });
  poses = [...(await listPoses()).filter((p) => p.id !== saved.id), saved];
  return { poses, id: saved.id };
}

export async function listPoses() {
  if (!poses) {
    const records = await req('/poses/');
    // definePose waliduje: uszkodzony rekord wypada, reszta zostaje —
    // tak samo, jak robił to store na localStorage.
    poses = records.flatMap((r) => {
      try {
        return [definePose({ ...r.data, custom: true })];
      } catch {
        return [];
      }
    });
  }
  return poses;
}

export async function savePose({ name, category, pose }) {
  const data = poseToJSON({ ...pose, id: 'nowa', name, category });
  let record;
  try {
    record = await req('/poses/', {
      method: 'POST',
      body: JSON.stringify({ name, category, data }),
    });
  } catch (err) {
    write(PENDING, { name, category, data });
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

  let record;
  try {
    record = await req('/poses/', {
      method: 'POST',
      body: JSON.stringify(pending),
    });
  } catch (err) {
    throw err;
  }
  write(PENDING, null);
  return updatePosesAfterSave(record);
}

export async function removePose(id) {
  await req(`/poses/${id}/`, { method: 'DELETE' });
  poses = (await listPoses()).filter((p) => p.id !== id);
  return poses;
}

export async function listClips() {
  if (!clips) {
    const records = await req('/clips/');
    clips = records.flatMap((r) => {
      try {
        return [defineClip(r.data)];
      } catch {
        return [];
      }
    });
  }
  return clips;
}

export async function saveTrack({ name, clip }) {
  const record = await req('/clips/', {
    method: 'POST',
    body: JSON.stringify({ label: name, data: clipToJSON({ ...clip, id: 'nowy' }) }),
  });
  const saved = defineClip(record.data);
  clips = [...(await listClips()).filter((c) => c.id !== saved.id), saved];
  return { clips, id: saved.id };
}

export async function removeTrack(id) {
  await req(`/clips/${id}/`, { method: 'DELETE' });
  clips = (await listClips()).filter((c) => c.id !== id);
  return clips;
}
