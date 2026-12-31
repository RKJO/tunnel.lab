import { posesAt } from '../anim/clip.js';
import { orientationOf } from '../poses/schema.js';
import { t } from '../i18n.js';

/**
 * Sceneria (specy `docs/superpowers/specs/2026-10-07-sceneria-niebo-hala-design.md` i `2026-10-10-niebo-realistyczne-design.md`): liczby
 * i czysta matematyka Nieba, bez Reacta — testy w Node (`sky.test.mjs`). Wygląd stroimy tu,
 * na zrzutach z właścicielem; komponenty tylko czytają te wartości.
 */

export const SCENERY_KEY = 'tunnel.scenery';
export const SCENERY_KINDS = ['tunnel', 'sky'];
/**
 * Scenerie z komorą na liście (właściciel 2026-12-31: ciemna hala z desek precz, „Strefa” to teraz „Tunel”): sala z dnia
 * (`lobby`), komora na postumencie w pustce (`studio`), ta sama sala z publicznością (`event`), spec
 * `2026-12-30-scenerie-tunelu-design.md`; na końcu przekrój całego tunelu z Blendera. `none` (sama komora) zostaje poza
 * listą, tylko dla e2e (`playwright.config.js`: hala kosztuje programowy WebGL 3,3× czasu klatki).
 */
export const HALLS = { lobby: t('Tunel'), studio: t('Studio'), event: t('Zawody'), section: 'Przekrój' };
const HALL_KEYS = [...Object.keys(HALLS), 'none'];
/** Kierunki światła w Studiu (układ sceny: +Z to kamera Przód, +X kamera Bok) i ich wartości na start, 0–2. */
export const LIGHT_SIDES = { front: t('Przód'), right: t('Prawo'), back: t('Tył'), left: t('Lewo'), top: t('Góra'), bottom: t('Dół') };
export const SIDE_MAX = 2;
export const DEFAULT_SIDES = { front: 0.7, right: 1.1, back: 1.3, left: 0.7, top: 0.7, bottom: 0.8 };
/**
 * `clouds` = zachmurzenie Nieba (właściciel 2026-10-11): włączone to pełne pole cumulusów, wyłączone — słoneczny
 * dzień z pojedynczymi chmurami, rzadszą mgłą i żywszym terenem (`SKY_FAIR`). Domyślnie włączone.
 * `plane` = wejście w Niebo z samolotu (właściciel 2026-12-30, `skok.js`): Skydiver wychodzi ze Skyvana. Domyślnie wyłączone
 * (2026-12-31): kto ogląda lot, nie ma czekać na samolot.
 */
export const DEFAULT_SCENERY = { kind: 'tunnel', hall: 'lobby', light: 1, clouds: true, plane: false, sides: DEFAULT_SIDES };
/**
 * Moc światła w Tunelu — mnożnik świateł `TunnelScenery` (właściciel 2026-10-09: czarny flyer za ciemny;
 * 2026-10-27: zakres 25–250 %, było 50–200 %).
 */
export const LIGHT_MIN = 0.25;
export const LIGHT_MAX = 2.5;

/*
 * Realistyczne Niebo (spec `2026-10-10-niebo-realistyczne-design.md`): prawdziwy teren Podhala, wypalone
 * niebo i światło. Świat ma układ ze specu (sekcja 3): X = wschód, Y = góra (0 = poziom morza), Z = południe,
 * początek na osi zrzutu. Flyerzy i kamera zostają przy zerze studia — przesuwa się kamera tła.
 */
/** Start skoku i wysokość zawinięcia pętli, m n.p.m. (teren pod osią ~770 m). */
export const SKY_TOP = 4000;
export const SKY_BOTTOM = 1000;
/** Tyle metrów przed zawinięciem i po nim tło przygasa do koloru mgły (~2 s przy 55 m/s). */
export const WRAP_FADE_M = 110;
/** Narzędzia (zrzuty, strojenie): `localStorage['tunnel.sky.alt']` = wysokość startu w m n.p.m. zamiast `SKY_TOP`. */
export const SKY_ALT_KEY = 'tunnel.sky.alt';
/** Narzędzia: `localStorage['tunnel.sky.level']` = full | lite | soft wymusza poziom jakości — zrzuty powstają na
 * programowym WebGL (`soft`), a właściciel ogląda `full`. */
export const SKY_LEVEL_KEY = 'tunnel.sky.level';
/**
 * Obrót świata względem studia wokół pionu, w stopniach: 0 = +Z studia (tam stoi kamera „Przód”) to południe,
 * ku Tatrom — tak samo jak w filmach (`tools/blender-scenery/flyer.py`, macierz `C`). 90 = +Z studia na wschód.
 * Jedna liczba: obraca teren, niebo, słońce i odbicia razem.
 */
export const WORLD_YAW_DEG = 90; // kamera „Bok” patrzy na Tatry jak w filmie wzorcowym (kadr B właściciela)
/** Kamera tła (spec 7): near 50 m daje głębi rozdzielczość, przy której granie Tatr nie migoczą. */
export const BG_NEAR = 50;
export const BG_FAR = 300_000;
/** Kąt nad horyzontem (rad), z którego panorama daje kolor mgły — jak w filmach (`scene.py`, wektor z = 0,03). */
export const HORIZON_ELEV = 0.03;
/**
 * Korekta barwy terenu, liniowo: `saturation` miesza kolor z jego jasnością, `gain` (na kanał) mnoży wynik
 * razem z `terrainGain` z terrain.json (0,65 jak w filmach). Tekstury z `prep_terrain.py` mają ortofoto
 * dopasowane do mozaiki Sentinel-2 2017, która jest ~3× ciemniejsza i dużo bardziej nasycona niż ortofoto
 * GUGiK z filmów — korekta przywraca jasne, oliwkowe pola wzorca (średni stosunek ortofoto filmu / mid.webp),
 * a lekko ciepły `gain` to barwa słońca, którym Blender oświetlał teren. Docelowo do naprawy w danych;
 * wtedy { gain: [1, 1, 1], saturation: 1 }.
 */
export const TERRAIN_GRADE = { gain: [3.6, 3.0, 2.7], saturation: 0.55 };
/**
 * Słoneczny dzień (chmury wyłączone): teren żywszy i trochę jaśniejszy, przesunięty ku barwie słońca
 * z `sky.json` (ciepłe), a mgła sięga `haze` razy dalej.
 */
export const SKY_FAIR = { gain: [4.0, 3.2, 2.7], saturation: 0.72, haze: 1.7 };
/** Kolor horyzontu wypalonej panoramy: tło, zanim Niebo się wczyta, i gdy nie wczyta się wcale. */
/** Teren w cieniu chmury: zostaje światło nieba (ok. 40 % jasności, chłodniejsze). */
export const CLOUD_SHADE = [0.4, 0.44, 0.52];

/**
 * Podpis źródeł danych Nieba (spec 2026-10-10, sekcja 8): [co, brzmienie wymagane przez dostawcę, adres].
 * Licencje (CC BY 4.0 dla satelity, licencja Copernicus DEM, dane PZGiK) wymagają wskazania źródła przy obrazie.
 */
export const SKY_CREDITS = [
  [
    t('Zdjęcia satelitarne'),
    'EOxCloudless by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2017), CC BY 4.0',
    'https://cloudless.eox.at',
  ],
  [t('Ortofotomapa'), 'Główny Urząd Geodezji i Kartografii, Geoportal.gov.pl', 'https://www.geoportal.gov.pl'],
  [
    t('Model terenu'),
    'Copernicus DEM GLO-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved',
    'https://doi.org/10.5270/ESA-c5d3d65',
  ],
];

/**
 * Ten sam podpis jednym tekstem, do obrazu, który wychodzi z aplikacji (film). Słowo w słowo `SKY_CREDIT`
 * z `server/www/models.py` (tam uzasadnienie z licencji); zgodności pilnuje `sky.test.mjs`.
 */
export const SKY_CREDIT =
  'Zdjęcia satelitarne: EOxCloudless https://cloudless.eox.at by EOX IT Services GmbH (Contains ' +
  'modified Copernicus Sentinel data 2017), CC BY 4.0 ' +
  'https://creativecommons.org/licenses/by/4.0/, obraz zmieniony. ' +
  'Ortofotomapa: Główny Urząd Geodezji i Kartografii, Geoportal.gov.pl. ' +
  'Teren: produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and ' +
  'Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights ' +
  'reserved. Organizacje odpowiedzialne za program Copernicus nie ponoszą odpowiedzialności za ' +
  'wykorzystanie danych Copernicus WorldDEM-30.';

export const SKY_FALLBACK = '#aab8bd';
/** Sufit dpr w Niebie (spec 7): tło to pełnoekranowe tekstury, 5 Mpx na laptopie 2880×1800 to za dużo. */
export const SKY_DPR_MAX = 1.5;
/**
 * Światło awatara: mnożniki fizycznych wartości z wypału (`sky.json`: irradiancja słońca i mapa nieba
 * × 2^ekspozycja). Strojone do klatki filmu — tło jest po AgX Blendera, awatar idzie przez ACES three.js.
 */
export const SKY_LIGHT = { sun: 1, env: 1 };

/**
 * Prędkość swobodnego spadania wg orientacji ciała (D7), km/h. back i side to założenia —
 * do potwierdzenia przez instruktora; zmiana to jedna liczba.
 */
export const FALL_KMH = { belly: 200, back: 210, side: 240, 'head-up': 250, 'head-down': 280, door: 200 };
const KMH = 1 / 3.6;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/**
 * Zapis z przeglądarki → poprawny stan. Nieznane wartości wracają do domyślnych (Review Focus 1).
 * Stare zapisy niosą jeszcze `preset` i `tempo` proceduralnego Nieba — są pomijane.
 * Niebo jest na liście dla każdego: blokadę `tunnel.sky` (odrzucony szkic proceduralny, 2026-10-08) właściciel
 * cofnął 2026-10-11 po przyjęciu realistycznej wersji.
 */
export function normalizeScenery(raw) {
  const s = raw && typeof raw === 'object' ? raw : {};
  // Moc światła ustawiona pod dawną ciemną halę prześwietliłaby jasną salę.
  const known = s.hall === undefined || HALL_KEYS.includes(s.hall);
  return {
    kind: SCENERY_KINDS.includes(s.kind) ? s.kind : DEFAULT_SCENERY.kind,
    hall: HALL_KEYS.includes(s.hall) ? s.hall : DEFAULT_SCENERY.hall,
    light: known && Number.isFinite(s.light) ? clamp(s.light, LIGHT_MIN, LIGHT_MAX) : DEFAULT_SCENERY.light,
    clouds: typeof s.clouds === 'boolean' ? s.clouds : DEFAULT_SCENERY.clouds,
    plane: typeof s.plane === 'boolean' ? s.plane : DEFAULT_SCENERY.plane,
    sides: Object.fromEntries(
      Object.entries(DEFAULT_SIDES).map(([key, v]) => [key, Number.isFinite(s.sides?.[key]) ? clamp(s.sides[key], 0, SIDE_MAX) : v])
    ),
  };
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

/** Metry w chwili `t`; poza zakresem przycięte — przewijanie wstecz cofa świat razem z flyerem. */
export function fallAt({ start, step, d }, t) {
  if (d.length < 2) return 0;
  const x = clamp((t - start) / step, 0, d.length - 1);
  const k = Math.min(Math.floor(x), d.length - 2);
  return d[k] + (d[k + 1] - d[k]) * (x - k);
}

/**
 * Baza drogi przy pętli: zawinięcie czasu w trakcie odtwarzania dokłada drogę całego okrążenia,
 * więc flyer spada dalej zamiast wracać na górę co okrążenie (zamknięte Tory wbudowane to pętle
 * 4 s, czyli ~220 m). Krótkie przewinięcie wstecz niczego nie dokłada, a eksport liczy od zera —
 * film jest powtarzalny (D8).
 */
export function carryLoops(base, prevT, t, { duration, total, looping, exporting }) {
  if (exporting) return 0;
  if (looping && duration > 0 && t < prevT - duration / 2) return base + total;
  return base;
}

/**
 * Co wczytuje ekran wczytywania: Niebo i sale z plikami (`studio`, `lobby`, `event`) doczytują się po wyborze,
 * reszta Tunelu (`tunnel`) stoi od razu.
 */
export const ROOM_HALLS = ['studio', 'lobby', 'event'];
export const loadKey = ({ kind, hall }) => (kind === 'sky' ? 'sky' : ROOM_HALLS.includes(hall) ? hall : 'tunnel');

/** Generator z ziarnem (mulberry32) — ten sam układ przy każdym ładowaniu i w filmie (`Hall.jsx`). */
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
 * Wysokość flyera po `metres` spadania i przygaszenie tła. Pętla 4000 → 1000 m: tuż przed zawinięciem
 * tło gaśnie do koloru mgły (`fade` 1), po nim wraca — skok o 3 km chowa się w bieli. Pierwsze
 * okrążenie zaczyna czysto (film startuje na 4000 m bez mgły).
 */
export function altitudeAt(metres) {
  const span = SKY_TOP - SKY_BOTTOM;
  const m = ((metres % span) + span) % span;
  const edge = Math.min(span - m, metres >= span ? m : Infinity);
  const u = clamp(edge / WRAP_FADE_M, 0, 1);
  return { alt: SKY_TOP - m, fade: 1 - u * u * (3 - 2 * u) };
}

/** Wektor świata → układ studia (i odwrotnie z `-WORLD_YAW_DEG`): obrót wokół pionu, konwencja three.js. */
export function yawed([x, y, z], deg) {
  const a = (deg * Math.PI) / 180;
  return [x * Math.cos(a) + z * Math.sin(a), y, -x * Math.sin(a) + z * Math.cos(a)];
}

/**
 * Poziom jakości Nieba (spec 7): `soft` = programowy WebGL (e2e, maszyny bez GPU) po nazwie renderera
 * z `WEBGL_debug_renderer_info`, `lite` = telefon, `full` = reszta.
 */
export function skyLevel(renderer, lite, forced) {
  if (['full', 'lite', 'soft'].includes(forced)) return forced;
  if (/swiftshader|llvmpipe|softpipe|software/i.test(renderer ?? '')) return 'soft';
  return lite ? 'lite' : 'full';
}
