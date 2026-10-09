/**
 * Modele flyerów: pliki z tools/avatars/mock.py (ciało MPFB2 + rig Mixamo +
 * kombinezon, kask, buty; skydiver z kontenerem i uprzężą). Wybór per flyer
 * na razie bez UI: tablica kluczy w localStorage `tunnel.avatars` (indeks =
 * numer flyera w formacji), domyślnie tunelowy mężczyzna. Selektor w edytorze
 * Toru dojdzie po wyborze wyglądów przez właściciela.
 */
export const AVATARS = {
  'tunnel-m': 'flyer-tunnel-m.glb',
  'tunnel-f': 'flyer-tunnel-f.glb',
  'skydiver-m': 'flyer-skydiver-m.glb',
  'skydiver-f': 'flyer-skydiver-f.glb',
};
export const DEFAULT_AVATAR = 'tunnel-m';
export const AVATARS_KEY = 'tunnel.avatars';

// `public/` ląduje w korzeniu builda, a ten na produkcji stoi pod `/lab/`, więc
// ścieżka idzie przez BASE_URL (`/` w devie, `/lab/` po `APP_BASE=/lab/ npm run build`).
export const avatarUrl = (key) => `${import.meta.env.BASE_URL}models/${AVATARS[key] ?? AVATARS[DEFAULT_AVATAR]}`;

export function avatarOf(index) {
  try {
    const list = JSON.parse(localStorage.getItem(AVATARS_KEY));
    if (Array.isArray(list) && AVATARS[list[index]]) return list[index];
  } catch {
    // brak / zablokowany localStorage albo nie-JSON: domyślny model
  }
  return DEFAULT_AVATAR;
}
