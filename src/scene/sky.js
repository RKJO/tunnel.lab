import { posesAt } from '../anim/clip.js';
import { orientationOf } from '../poses/schema.js';

/**
 * Sceneria (spec `docs/superpowers/specs/2026-10-07-sceneria-niebo-hala-design.md`): liczby
 * i czysta matematyka Nieba, bez Reacta — testy w Node (`sky.test.mjs`). Wygląd stroimy tu,
 * na zrzutach z właścicielem; komponenty tylko czytają te wartości.
 */

export const SCENERY_KEY = 'tunnel.scenery';
/**
 * Niebo SCHOWANE (właściciel 2026-10-08 wieczorem): w aplikacji jest wciąż proceduralny szkic z 10-07, odrzucony
 * („nawet nie procent”), który trafił na produkcję przez #17. Przełącznik pokazuje tylko zapis
 * `localStorage['tunnel.sky'] = true` — e2e dostają go ze `storageState` (playwright.config.js), prace nad
 * realistyczną wersją włączą go sobie w konsoli. Bez flagi zapisany `kind: 'sky'` wraca do Tunelu, żeby nikt
 * nie został w Niebie bez przycisku powrotu.
 */
export const SKY_KEY = 'tunnel.sky';
export const SCENERY_KINDS = ['tunnel', 'sky'];
/** Hala wokół komory w Tunelu (właściciel 2026-10-08): podłoga z desek, beton albo sama komora. */
export const HALLS = { wood: 'Deski', concrete: 'Beton', none: 'Bez hali' };
export const DEFAULT_SCENERY = { kind: 'tunnel', preset: 'noon', tempo: 0.1, hall: 'wood', light: 1 };
export const TEMPO_MIN = 0.02;
export const TEMPO_MAX = 1;
/** Moc światła w Tunelu — mnożnik świateł `TunnelScenery` (właściciel 2026-10-09: czarny flyer za ciemny). */
export const LIGHT_MIN = 0.5;
export const LIGHT_MAX = 2;
/** Telefon (D11): tyle chmur z presetu — overdraw przezroczystych płaszczyzn to główny koszt. */
export const LITE_CLOUDS = 0.4;

/*
 * Zasięg kamery w Niebie. `<Sky>` z three-stdlib to sześcian o boku `distance` wokół zera:
 * narożnik leży 0,866·distance od środka, a kamera odjeżdża do 20 m (OrbitControls) — przy
 * `far` = `distance` narożniki zostają w kadrze. Studio ma `far` 100; Niebo podnosi je na
 * czas montażu (`SkyScenery.jsx`).
 */
export const SKY_FAR = 1000;
export const SKY_DISTANCE = 1000;

/*
 * Ziemia (D6): płaska, 60 m pod siatką. Pola ~5 m widziane z 60 m mają rozmiar kątowy pól
 * z wysokości skoku. Dysk kończy się przed `far`, a mgła wygasza go dużo wcześniej.
 */
export const GROUND_Y = -60;
export const GROUND_RADIUS = 950;
/** Bok kafla tekstury ziemi w metrach (16×16 pól po ~5 m). */
export const GROUND_TILE = 80;

/** Kolumna chmur wokół osi komory: wysokość, środek (połowa komory), promienie, warianty. */
export const CLOUD_COLUMN = 160;
export const CLOUD_CENTER_Y = 2.5;
export const CLOUD_R = [4, 60];
export const CLOUD_VARIANTS = 3;

/**
 * Presety nieba (D4). `sky` idzie wprost do drei `<Sky>` (model Preethama), `fog.color` to kolor
 * horyzontu — ziemia w mgle ma się zlewać z niebem bez szwu. `fog.near` > 10 m: flyer stoi
 * bliżej kamery i mgły nie łapie.
 */
export const PRESETS = {
  noon: {
    label: 'Południe',
    sun: { elevation: 55, azimuth: 30 },
    sky: { turbidity: 2, rayleigh: 1.8, mieCoefficient: 0.003, mieDirectionalG: 0.8 },
    light: { color: '#fff4e0', intensity: 2.6 },
    hemi: { sky: '#cfe3f7', ground: '#6b7a52', intensity: 0.9 },
    fog: { color: '#eef2f3', near: 30, far: 900 },
    clouds: { count: 96, tint: '#ffffff', opacity: 0.92 },
    ground: { colors: ['#6f8a4a', '#8c9c58', '#a89c64', '#55703f', '#7d8f4e'] },
  },
  sunset: {
    label: 'Zachód słońca',
    sun: { elevation: 4, azimuth: 250 },
    sky: { turbidity: 8, rayleigh: 2.6, mieCoefficient: 0.008, mieDirectionalG: 0.92 },
    light: { color: '#ffb27a', intensity: 1.6 },
    hemi: { sky: '#f2c2a0', ground: '#4a4038', intensity: 0.9 },
    fog: { color: '#b8b6ba', near: 30, far: 700 },
    clouds: { count: 72, tint: '#ffd6c2', opacity: 0.85 },
    ground: { colors: ['#5b6a3e', '#6f7442', '#86774a', '#465a34'] },
  },
  overcast: {
    label: 'Pochmurno',
    sun: { elevation: 35, azimuth: 60 },
    sky: { turbidity: 18, rayleigh: 0.25, mieCoefficient: 0.02, mieDirectionalG: 0.6 },
    light: { color: '#e6e8ea', intensity: 0.9 },
    hemi: { sky: '#d5d9dd', ground: '#5a5f55', intensity: 1.4 },
    fog: { color: '#dfe0e1', near: 20, far: 500 },
    clouds: { count: 120, tint: '#f2f3f4', opacity: 0.95 },
    ground: { colors: ['#5d6b4c', '#6e7556', '#7f7a62', '#4e5c42'] },
  },
};

/**
 * Prędkość swobodnego spadania wg orientacji ciała (D7), km/h. back i side to założenia —
 * do potwierdzenia przez instruktora; zmiana to jedna liczba.
 */
export const FALL_KMH = { belly: 200, back: 210, side: 240, 'head-up': 250, 'head-down': 280, door: 200 };
const KMH = 1 / 3.6;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/**
 * Zapis z przeglądarki → poprawny stan. Nieznane wartości wracają do domyślnych (Review Focus 1).
 * `sky` = czy Niebo jest włączone (`SKY_KEY`); bez niego `kind` to zawsze Tunel.
 */
export function normalizeScenery(raw, { sky = false } = {}) {
  const s = raw && typeof raw === 'object' ? raw : {};
  return {
    kind: sky && SCENERY_KINDS.includes(s.kind) ? s.kind : DEFAULT_SCENERY.kind,
    preset: Object.hasOwn(PRESETS, s.preset) ? s.preset : DEFAULT_SCENERY.preset,
    tempo: Number.isFinite(s.tempo) ? clamp(s.tempo, TEMPO_MIN, TEMPO_MAX) : DEFAULT_SCENERY.tempo,
    hall: Object.hasOwn(HALLS, s.hall) ? s.hall : DEFAULT_SCENERY.hall,
    light: Number.isFinite(s.light) ? clamp(s.light, LIGHT_MIN, LIGHT_MAX) : DEFAULT_SCENERY.light,
  };
}

/** Kierunek słońca: wysokość nad horyzontem i azymut od +Z w stronę +X, w stopniach. */
export function sunDirection({ elevation, azimuth }) {
  const el = (elevation * Math.PI) / 180;
  const az = (azimuth * Math.PI) / 180;
  return [Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)];
}

/** m/s w przęśle między Pozycjami o orientacjach `oriA` → `oriB`; płynnie, bez osobnego wygładzania. */
export function fallSpeed(oriA, oriB, frac) {
  const a = FALL_KMH[oriA] ?? FALL_KMH.belly;
  const b = FALL_KMH[oriB] ?? FALL_KMH.belly;
  return (a + (b - a) * clamp(frac, 0, 1)) * KMH;
}

/** Prędkość lidera w chwili `t` playera — lider gra swój Tor przesunięty o `dt`, jak w `Scene.jsx`. */
export function leadSpeed(flyer) {
  return (t) => {
    const { a, b, frac } = posesAt(flyer.clip, t - (flyer.dt ?? 0), flyer.pose, { poseOf: flyer.poseOf });
    return fallSpeed(a && orientationOf(a), b && orientationOf(b), frac);
  };
}

/**
 * Droga spadania od `start` do `end` (D8): całka prędkości metodą trapezów, liczona raz, gdy
 * zmienia się scena. Krok równy, nie dłuższy niż `maxStep`, żeby ostatni węzeł wypadał dokładnie
 * na `end`. `d[k]` = metry przebyte do chwili `start + k·step`.
 */
export function fallTable(speedAt, start, end, maxStep = 0.1) {
  const span = end - start;
  if (!(span > 0)) return { start, step: 0, d: [0] };
  const n = Math.ceil(span / maxStep);
  const step = span / n;
  const d = [0];
  let prev = speedAt(start);
  for (let k = 1; k <= n; k++) {
    const v = speedAt(start + k * step);
    d.push(d[k - 1] + ((prev + v) / 2) * step);
    prev = v;
  }
  return { start, step, d };
}

/** Metry w chwili `t`; poza zakresem przycięte — przewijanie wstecz cofa chmury razem z flyerem. */
export function fallAt({ start, step, d }, t) {
  if (d.length < 2) return 0;
  const x = clamp((t - start) / step, 0, d.length - 1);
  const k = Math.min(Math.floor(x), d.length - 2);
  return d[k] + (d[k + 1] - d[k]) * (x - k);
}

/**
 * Baza drogi przy pętli: zawinięcie czasu w trakcie odtwarzania dokłada drogę całego okrążenia,
 * więc chmury płyną dalej zamiast cofać się co okrążenie (zamknięte Tory wbudowane to pętle
 * 4 s — przy Tempie 10% skok o 22 m). Krótkie przewinięcie wstecz niczego nie dokłada, a eksport
 * liczy od zera — film jest powtarzalny (D8).
 */
export function carryLoops(base, prevT, t, { duration, total, looping, exporting }) {
  if (exporting) return 0;
  if (looping && duration > 0 && t < prevT - duration / 2) return base + total;
  return base;
}

/** Pozycja w kolumnie wysokości `h`, zawsze w [−h/2, h/2) — także dla ujemnych. */
export const wrapY = (y, h) => ((((y + h / 2) % h) + h) % h) - h / 2;

/** Skala chmury przy krańcach kolumny: 1 w środkowych 70%, potem liniowo do 0 — zawinięcie bez „wyskoku”. */
export function edgeFade(y, h) {
  const u = Math.abs(y) / (h / 2);
  return u < 0.7 ? 1 : Math.max(0, (1 - u) / 0.3);
}

/** Generator z ziarnem (mulberry32) — ten sam układ chmur i pól przy każdym ładowaniu i w filmie. */
export function rng(seed) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Układ chmur w kolumnie: promień z rozkładu równomiernego po polu pierścienia (bez tłoku przy
 * osi), rozmiar przycięty tak, żeby żadna nie zachodziła na strefę flyera.
 */
export function cloudLayout(count, seed = 7) {
  const rnd = rng(seed);
  const [r0, r1] = CLOUD_R;
  return Array.from({ length: count }, () => {
    const r = Math.sqrt(r0 * r0 + rnd() * (r1 * r1 - r0 * r0));
    const a = rnd() * Math.PI * 2;
    return {
      x: Math.cos(a) * r,
      z: Math.sin(a) * r,
      y0: (rnd() - 0.5) * CLOUD_COLUMN,
      size: Math.min(6 + rnd() * 12, 2 * (r - 2)),
      variant: Math.floor(rnd() * CLOUD_VARIANTS),
    };
  });
}
