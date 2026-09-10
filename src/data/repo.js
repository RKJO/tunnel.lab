import { loadCustomPoses, saveCustomPose, deleteCustomPose } from '../poses/store.js';
import { loadClips, saveClip, deleteClip } from '../anim/clipStore.js';

/**
 * Jedyne wejście aplikacji do zapisanych danych.
 *
 * Funkcje są `async`, chociaż pod spodem siedzi dziś localStorage i wszystko
 * dzieje się natychmiast. To celowe: gdy pod spodem stanie backend, zmienia się
 * WYŁĄCZNIE ten plik, a nie każde miejsce wołające, które nagle musiałoby
 * nauczyć się czekać.
 *
 * Lista jest tu cache'owana, bo localStorage trzyma całą tablicę naraz i zapis
 * potrzebuje poprzedniego stanu. Backend dostanie w tym miejscu odpowiedź
 * serwera — kształt wołania zostaje ten sam.
 */
let poses = null;
let clips = null;

export async function listPoses() {
  if (!poses) poses = loadCustomPoses();
  return poses;
}

export async function savePose({ name, category, pose }) {
  const result = saveCustomPose(await listPoses(), { name, category, pose });
  poses = result.poses;
  return result;
}

export async function removePose(id) {
  poses = deleteCustomPose(await listPoses(), id);
  return poses;
}

export async function listClips() {
  if (!clips) clips = loadClips();
  return clips;
}

export async function saveTrack({ name, clip }) {
  const result = saveClip(await listClips(), { name, clip });
  clips = result.clips;
  return result;
}

export async function removeTrack(id) {
  clips = deleteClip(await listClips(), id);
  return clips;
}
