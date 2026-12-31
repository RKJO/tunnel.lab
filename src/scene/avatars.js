import { t } from '../i18n.js';

/**
 * Modele flyerów: postacie z Tripo ze zdjęć z zawodów (Flyspot XI Polish Open),
 * przerobione na rig Mixamo przez tools/avatars/tripo_to_app.py. Wszyscy poza
 * manekinem mają ten sam kask — Cookie G35 (matowy czarny, lustrzana szybka, bez
 * napisów; skydiverzy z kamerą na szczycie), model z Tripo ze zdjęcia produktu,
 * przypięty tools/avatars/helmet_swap.py już we właściwym rozmiarze (właściciel
 * 2026-10-09: „wszędzie taki sam”). `headScale` (skala kości `Head`) zostaje jako
 * pokrętło, gdyby jakiś model przyszedł z własnym, za dużym kaskiem. Szyje Czarnego, Czerwonej
 * i Tunelowej pogrubione, a kask Czarnego osadzony niżej jak u Skydivera (właściciel 2026-10-27)
 * — tools/avatars/neck.mjs.
 * Czarny i Czerwony od 2026-11-10 to remaster z surowych modeli Tripo (wypalony detal, kask z osobną
 * gładką szybką, nowa szyja, białe sneakersy, poprawiona sylwetka) — docs/awatary.md, sekcja 2. Te dwa
 * pliki nie przechodzą już przez helmet_swap.py ani neck.mjs; zdania wyżej dotyczą Tunelowej i Skydivera.
 * Od 2026-12-30 po nich idzie jeszcze tools/avatars/retouch.py: kask 8° do przodu, kości rąk na środku rękawa, materiały.
 * Skydiver od 2026-11-13 ma ten sam kask co oni (tools/avatars/helmet_refit.py), ciało bez zmian.
 *
 * Wybór per flyer w zakładce Szyk (App: `avatars`), zapamiętany w localStorage
 * `tunnel.avatars` (indeks = numer flyera w formacji). Bez zapisu flyerzy dostają
 * po kolei DEFAULT_LINEUP — sami tunelowi, na zmianę, żeby formacja nie była
 * czterema klonami; skydiver i manekin są do wybrania.
 */
export const AVATARS = {
  'tunnel-black': { file: 'flyer-tunnel-black.glb', headScale: 1, helmets: true, label: t('Czarny') },
  'tunnel-red': { file: 'flyer-tunnel-red.glb', headScale: 1, helmets: true, label: t('Czerwony') },
  'tunnel-f': { file: 'flyer-tunnel-f.glb', headScale: 1, label: 'Tunelowa' },
  skydiver: { file: 'flyer-skydiver.glb', headScale: 1, label: 'Skydiver' },
  // Biały manekin bez kasku (barwy: tools/avatars/mannequin.py): znów X Bot z Mixamo, od którego zaczynała aplikacja (właściciel 2026-10-27:
  // bryła z Tripo nieatrakcyjna). Mixamo: darmowo w produktach, bez rozdawania surowych plików — plik, który
  // przeglądarka musi pobrać, to szara strefa (README, „Licencja”). Skydiverka usunięta tego dnia.
  mannequin: { file: 'xbot.glb', headScale: 1, label: t('Manekin') },
};
/**
 * Kaski Czarnego i Czerwonego (`helmets: true`), jeden wybór dla wszystkich flyerów, w localStorage `tunnel.helmet`.
 * Cookie G35 siedzi w pliku awatara. Drugi, w typie Sky Helmets Fujin, to osobny plik z tools/avatars/helmet_sky.py:
 * Flyer.jsx zakłada go na kość głowy i chowa Cookie. Skydiver zostaje przy Cookie, bo ma na nim kamerę.
 */
export const HELMETS = { sky: 'Sky', cookie: 'Cookie' };
export const DEFAULT_HELMET = 'cookie';
export const HELMET_KEY = 'tunnel.helmet';
export const SKY_HELMET_URL = `${import.meta.env?.BASE_URL}models/helmet-sky.glb`;
export const DEFAULT_AVATAR = 'tunnel-black';
export const DEFAULT_LINEUP = ['tunnel-black', 'tunnel-red', 'tunnel-black', 'tunnel-red'];
export const AVATARS_KEY = 'tunnel.avatars';

// Publiczny player (właściciel 25.10): w tunelu do wyboru tylko Czarny, Czerwony i Manekin,
// na niebie zawsze Skydiver.
export const VIEWER_TUNNEL_AVATARS = ['tunnel-black', 'tunnel-red', 'mannequin'];
export const viewerAvatar = (key, scenery) =>
  scenery.kind === 'sky' ? 'skydiver' : VIEWER_TUNNEL_AVATARS.includes(key) ? key : DEFAULT_AVATAR;

export const avatarSpec = (key) => AVATARS[key] ?? AVATARS[DEFAULT_AVATAR];

// `public/` ląduje w korzeniu builda, a ten może stać pod przedrostkiem, więc
// ścieżka idzie przez BASE_URL (`/` w devie i na `app.made4.pl`, inaczej `APP_BASE`).
export const avatarUrl = (key) => `${import.meta.env.BASE_URL}models/${avatarSpec(key).file}`;

export function avatarOf(index) {
  try {
    const list = JSON.parse(localStorage.getItem(AVATARS_KEY));
    if (Array.isArray(list) && AVATARS[list[index]]) return list[index];
  } catch {
    // brak / zablokowany localStorage albo nie-JSON: domyślny skład
  }
  return DEFAULT_LINEUP[index % DEFAULT_LINEUP.length];
}

/** Awatary wszystkich czterech miejsc w szyku — stan startowy przełącznika w zakładce Szyk. */
export const loadAvatars = () => DEFAULT_LINEUP.map((_, i) => avatarOf(i));

export function saveAvatars(list) {
  try {
    localStorage.setItem(AVATARS_KEY, JSON.stringify(list));
  } catch {
    // zablokowany localStorage: wybór działa do odświeżenia strony
  }
}
