# Sceneria: Niebo i hala tunelu — plan wdrożenia

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Przełącznik **Tunel · Niebo** na listwie Kamera: ten sam Tor/Figura/Sekwencja w komorze
otoczonej generyczną halą albo w swobodnym spadaniu (proceduralne niebo, chmury przelatujące
w górę z prędkością zależną od Pozycji, ziemia w mgle), z trzema presetami nieba; eksport wideo
nagrywa wybraną scenerię.

**Architecture:** `Scene.jsx` traci wpisany na stałe świat (tło, światła, `<Chamber>`) na rzecz
`<Scenery>`, które renderuje `TunnelScenery` (komora + później hala) albo leniwie ładowane
`SkyScenery` (drei `<Sky>`, mgła, światło z presetu, `Ground`, `CloudField`). Cała matematyka —
presety, prędkości, droga spadania jako funkcja czasu playera, zawijanie chmur, układ z ziarna,
normalizacja zapisu — siedzi w czystym module `src/scene/sky.js` z testami w Node.

**Tech Stack:** React 18, @react-three/fiber 8.18, @react-three/drei 9.122 (`Sky`), three 0.175,
`node --test`, Playwright 1.63 (Chromium + swiftshader).

**Spec:** `docs/superpowers/specs/2026-10-07-sceneria-niebo-hala-design.md`

## Podział na PR-y (bez stosu!)

- **PR A — Niebo** (Taski 1–5): gałąź `claude/sceneria-niebo` (ma już commit specu). **Start
  dopiero po scaleniu PR #16** (eksport wideo na `main`): `git fetch && git rebase origin/main`.
  PR z base `main`.
- **PR B — Hala** (Task 6): **dopiero po scaleniu PR A**, nowa gałąź `claude/sceneria-hala`
  z `origin/main`. PR z base `main`.

Nigdy nie ustawiać base PR-a na innej gałęzi roboczej — stos #12–#15 utknął przez to poza `main`.

## Global Constraints

- Bez nowych zależności (drei 9.122 ma `Sky`; three 0.175).
- Teksty UI po polsku: „Sceneria”, „Tunel”, „Niebo”, „Ustawienie nieba”, „Tempo”; presety
  „Południe”, „Zachód słońca”, „Pochmurno”.
- Zapis w przeglądarce: klucz `tunnel.scenery`, kształt `{ kind: 'tunnel'|'sky', preset:
  'noon'|'sunset'|'overcast', tempo: number }`, przez `src/data/store.js`.
- Prędkości (km/h): belly 200, back 210, side 240, head-up 250, head-down 280, door 200;
  nieznana orientacja → belly.
- Tempo 2–100%, domyślnie 10%.
- Telefon = `max-width: 720px`; w Niebie chmury ×0,4, `dpr` `[1, 1.5]`.
- W Niebie: bez cieni, bez czerwonego akcentu, Szyba/Linie/ujęcia sędziowskie wyłączone.
- Komentarze w kodzie po polsku, w stylu otaczającego pliku (dlaczego, nie co).
- Sprawdzenia: `npm run test:front`, `npm run lint`, `npm run build`, `npm run verify`,
  `npm run test:e2e`.
- Lokalnie e2e: port 8000 bywa zajęty przez inny projekt — wtedy tymczasowy config z backendem
  na 8001 i `API_URL=http://localhost:8001` dla vite (patrz `docs/handoff.md`), repo bez zmian.

## Review Focus

1. Śmieciowy albo stary zapis `tunnel.scenery` w localStorage (`{kind:'sky', preset:'storm',
   tempo:'x'}`, `null`, liczba) → studio startuje z poprawnymi wartościami domyślnymi, bez
   wyjątku. Test: `normalizeScenery` w Tasku 1.
2. Statyczna Pozycja bez Toru (czas trwania 0) w Niebie → brak wyjątku, chmury płyną z zegara
   ściennego. Testy: `fallTable` dla zerowego zakresu (Task 1) i e2e przełączenia na świeżym
   studiu (Task 2, potem z chmurami — Task 4).
3. Waypoint bez przypisanej Pozycji albo Pozycja bez orientacji (`poseOf` zwraca `null`, stary
   rekord) → prędkość belly, bez wyjątku. Test: `leadSpeed` w Tasku 1.
4. Przewijanie wstecz i pętla: czas playera przed `start` i po końcu → droga przycięta, chmury
   cofają się razem z flyerem. Test: `fallAt` w Tasku 1.
5. Ujęcie sędziowskie aktywne w chwili przełączenia na Niebo oraz skrót `5`/`6` w Niebie →
   kamera Swobodna, skrót ignorowany. Test: e2e w Tasku 2.

---

## Pliki

| Plik | Odpowiedzialność | Task |
| --- | --- | --- |
| `src/anim/clip.js` (zmiana) | `posesAt` — Pozycje końców przęsła i postęp | 1 |
| `src/scene/sky.js` (nowy) | presety, prędkości, droga spadania, chmury, normalizacja zapisu | 1 |
| `src/scene/sky.test.mjs` (nowy) | testy `sky.js` i `posesAt` | 1 |
| `src/scene/Scenery.jsx` (nowy) | wybór scenerii, leniwe Niebo | 2 |
| `src/scene/TunnelScenery.jsx` (nowy) | dzisiejszy świat studia (tło, światła, komora) | 2, 6 |
| `src/scene/SkyScenery.jsx` (nowy) | niebo, mgła, światło, `far` kamery; potem ziemia i chmury | 2–4 |
| `src/scene/Scene.jsx` (zmiana) | `<Scenery>` zamiast stałego świata | 2 |
| `src/App.jsx` (zmiana) | stan `scenery`, zapis, osłona ujęć sędziowskich, `dpr` | 2, 4 |
| `src/ui/CameraStrip.jsx` (zmiana) | przełącznik, preset, Tempo, wyłączone przyciski komory | 2 |
| `src/styles/tokens.css` (zmiana) | style nowych kontrolek | 2 |
| `e2e/scenery.spec.js` (nowy) | scenariusze scenerii | 2, 4, 6 |
| `src/scene/skyTextures.js` (nowy) | tekstury ziemi i chmur z `CanvasTexture` | 3, 4 |
| `src/scene/Ground.jsx` (nowy) | ziemia w dole | 3 |
| `src/scene/CloudField.jsx` (nowy) | chmury przelatujące w górę | 4 |
| `src/scene/dimensions.js` (zmiana) | `HALL` | 6 |
| `src/scene/dimensions.test.mjs` (nowy) | geometria hali względem kamer | 6 |
| `src/scene/Hall.jsx` (nowy) | hala wokół komory | 6 |
| `README.md`, `docs/plan.md`, `docs/handoff.md` | dokumentacja | 5, 6 |

---

## PR A — Niebo

### Task 1: Matematyka nieba (`sky.js`) i `posesAt`

**Files:**
- Modify: `src/anim/clip.js` (nowa funkcja tuż nad `export function sampleClip`)
- Create: `src/scene/sky.js`
- Test: `src/scene/sky.test.mjs`

**Interfaces:**
- Consumes: `locate` (wewnętrzna w `clip.js`), `defineClip` (`src/anim/clip.js`),
  `orientationOf`, `ORIENTATIONS` (`src/poses/schema.js`).
- Produces (używane w Taskach 2–4):
  - `posesAt(clip, t, pose = null, { poseOf = null } = {}) → { a, b, frac }`
  - `SCENERY_KEY = 'tunnel.scenery'`, `DEFAULT_SCENERY = { kind: 'tunnel', preset: 'noon', tempo: 0.1 }`
  - `TEMPO_MIN = 0.02`, `TEMPO_MAX = 1`, `LITE_CLOUDS = 0.4`
  - `SKY_FAR = 1000`, `SKY_DISTANCE = 1000`, `GROUND_Y = -60`, `GROUND_RADIUS = 950`, `GROUND_TILE = 80`
  - `CLOUD_COLUMN = 160`, `CLOUD_CENTER_Y = 2.5`, `CLOUD_R = [4, 60]`, `CLOUD_VARIANTS = 3`
  - `PRESETS: Record<'noon'|'sunset'|'overcast', Preset>`
  - `FALL_KMH: Record<orientation, number>`
  - `normalizeScenery(raw) → { kind, preset, tempo }`
  - `sunDirection({ elevation, azimuth }) → [x, y, z]` (wektor jednostkowy)
  - `fallSpeed(oriA, oriB, frac) → m/s`
  - `leadSpeed(flyer) → (t) => m/s` (`flyer = { clip, dt?, pose, poseOf }`)
  - `fallTable(speedAt, start, end, maxStep = 0.1) → { start, step, d: number[] }`
  - `fallAt(table, t) → metry`
  - `wrapY(y, h) → [−h/2, h/2)`
  - `edgeFade(y, h) → [0, 1]`
  - `rng(seed) → () => [0, 1)`
  - `cloudLayout(count, seed = 7) → Array<{ x, z, y0, size, variant }>`

- [ ] **Step 0: Gałąź na świeżym `main`**

Run:
```bash
gh pr view 16 --json state --jq .state   # musi być MERGED — inaczej STOP i zapytać właściciela
git fetch && git switch claude/sceneria-niebo && git rebase origin/main
test -f src/ui/ExportDialog.jsx && echo "eksport na main — OK"
```
Expected: `MERGED`, rebase bez konfliktów (gałąź ma tylko dokumenty), `eksport na main — OK`.

- [ ] **Step 1: Napisz testy, które padną**

`src/scene/sky.test.mjs`:
```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { defineClip, posesAt } from '../anim/clip.js';
import { ORIENTATIONS } from '../poses/schema.js';
import {
  CLOUD_COLUMN,
  CLOUD_R,
  DEFAULT_SCENERY,
  FALL_KMH,
  PRESETS,
  TEMPO_MAX,
  TEMPO_MIN,
  cloudLayout,
  edgeFade,
  fallAt,
  fallSpeed,
  fallTable,
  leadSpeed,
  normalizeScenery,
  sunDirection,
  wrapY,
} from './sky.js';

const close = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} ≉ ${b}`);
const HEX = /^#[0-9a-f]{6}$/i;
const clip2 = defineClip({ id: 'k', waypoints: [
  { t: 0, at: { x: 0, y: 1, z: 0 } }, { t: 2, at: { x: 1, y: 1, z: 0 } }] });

test('każdy preset ma komplet pól w sensownych zakresach', () => {
  assert.deepEqual(Object.keys(PRESETS), ['noon', 'sunset', 'overcast']);
  for (const [key, p] of Object.entries(PRESETS)) {
    assert.equal(typeof p.label, 'string', key);
    assert.ok(p.sun.elevation > 0 && p.sun.elevation < 90, key);
    for (const k of ['turbidity', 'rayleigh', 'mieCoefficient', 'mieDirectionalG']) {
      assert.ok(Number.isFinite(p.sky[k]) && p.sky[k] >= 0, `${key}.sky.${k}`);
    }
    assert.match(p.light.color, HEX);
    assert.ok(p.light.intensity > 0);
    assert.match(p.hemi.sky, HEX);
    assert.match(p.hemi.ground, HEX);
    assert.match(p.fog.color, HEX);
    assert.ok(p.fog.near > 10 && p.fog.near < p.fog.far, `${key}: flyer (<10 m) bez mgły`);
    assert.ok(Number.isInteger(p.clouds.count) && p.clouds.count > 0);
    assert.match(p.clouds.tint, HEX);
    assert.ok(p.clouds.opacity > 0 && p.clouds.opacity <= 1);
    assert.ok(p.ground.colors.length >= 3 && p.ground.colors.every((c) => HEX.test(c)));
  }
});

test('normalizeScenery: śmieci i stare zapisy → wartości domyślne, tempo przycięte', () => {
  assert.deepEqual(normalizeScenery(null), DEFAULT_SCENERY);
  assert.deepEqual(normalizeScenery(42), DEFAULT_SCENERY);
  assert.deepEqual(normalizeScenery('sky'), DEFAULT_SCENERY);
  assert.deepEqual(normalizeScenery({ kind: 'sky', preset: 'storm', tempo: 'x' }), {
    kind: 'sky', preset: 'noon', tempo: DEFAULT_SCENERY.tempo });
  assert.deepEqual(normalizeScenery({ kind: 'sky', preset: 'sunset', tempo: 0.4 }), {
    kind: 'sky', preset: 'sunset', tempo: 0.4 });
  assert.equal(normalizeScenery({ tempo: 5 }).tempo, TEMPO_MAX);
  assert.equal(normalizeScenery({ tempo: 0 }).tempo, TEMPO_MIN);
  // `toString` z prototypu to nie preset.
  assert.equal(normalizeScenery({ preset: 'toString' }).preset, 'noon');
});

test('sunDirection: wektor jednostkowy, 90° to zenit, 0°/0° to +Z', () => {
  for (const p of Object.values(PRESETS)) close(Math.hypot(...sunDirection(p.sun)), 1);
  close(sunDirection({ elevation: 90, azimuth: 123 })[1], 1);
  const [x, y, z] = sunDirection({ elevation: 0, azimuth: 0 });
  close(x, 0); close(y, 0); close(z, 1);
});

test('FALL_KMH pokrywa każdą orientację; fallSpeed interpoluje i ma belly na nieznane', () => {
  for (const o of ORIENTATIONS) assert.ok(FALL_KMH[o] > 0, o);
  close(fallSpeed('belly', 'head-down', 0), 200 / 3.6);
  close(fallSpeed('belly', 'head-down', 1), 280 / 3.6);
  close(fallSpeed('belly', 'head-down', 0.5), 240 / 3.6);
  close(fallSpeed(undefined, null, 0.3), 200 / 3.6);
  close(fallSpeed('belly', 'back', 7), 210 / 3.6); // frac poza [0, 1] przycięty
});

test('posesAt: Pozycje końców przęsła i postęp, jak sampleClip', () => {
  const poseOf = (c, i) => ({ id: `p${i}` });
  const { a, b, frac } = posesAt(clip2, 0.5, null, { poseOf });
  assert.equal(a.id, 'p0');
  assert.equal(b.id, 'p1');
  close(frac, 0.25);
  const one = defineClip({ id: 'one', waypoints: [{ t: 0, at: { x: 0, y: 1, z: 0 } }] });
  const fixed = { id: 'stała' };
  assert.deepEqual(posesAt(one, 3, fixed), { a: fixed, b: fixed, frac: 0 });
});

test('leadSpeed: orientacja z Pozycji waypointów, dt lidera, brak Pozycji → belly', () => {
  const poses = [{ orientation: 'belly' }, { orientation: 'head-down' }];
  const speed = leadSpeed({ clip: clip2, dt: 0, pose: null, poseOf: (c, i) => poses[i] });
  close(speed(1), 240 / 3.6);
  const late = leadSpeed({ clip: clip2, dt: 1, pose: null, poseOf: (c, i) => poses[i] });
  close(late(1), 200 / 3.6); // w chwili 1 lider z dt=1 jest dopiero na starcie
  const bare = leadSpeed({ clip: clip2, pose: null, poseOf: () => null });
  close(bare(1), 200 / 3.6);
  const legacy = leadSpeed({ clip: clip2, pose: { category: 'sit' }, poseOf: null });
  close(legacy(1), 250 / 3.6); // stara kategoria `sit` = head-up
});

test('fallTable/fallAt: całka prędkości, przycięcie poza zakresem, zerowy zakres', () => {
  const flat = fallTable(() => 10, 1, 3);
  close(fallAt(flat, 1), 0);
  close(fallAt(flat, 2), 10);
  close(fallAt(flat, 3), 20);
  close(fallAt(flat, 0), 0); // przed startem (przewijanie wstecz)
  close(fallAt(flat, 9), 20); // po końcu
  const ramp = fallTable((t) => t, 0, 2);
  close(fallAt(ramp, 1), 0.5, 1e-9); // trapezy dokładne dla liniowej prędkości
  close(fallAt(ramp, 2), 2, 1e-9);
  close(fallAt(ramp, 1.05), 0.55125, 2e-3); // między węzłami — interpolacja liniowa (0,5525)
  const odd = fallTable(() => 1, 0, 0.25); // zakres niepodzielny przez krok
  close(fallAt(odd, 0.25), 0.25);
  const none = fallTable(() => 5, 2, 2);
  close(fallAt(none, 2), 0);
  close(fallAt(none, 10), 0);
});

test('wrapY zawsze w [−h/2, h/2), także dla ujemnych; edgeFade 1 w środku, 0 na krańcu', () => {
  close(wrapY(0, 10), 0);
  close(wrapY(5, 10), -5);
  close(wrapY(-5, 10), -5);
  close(wrapY(-6, 10), 4);
  for (let y = -1000; y < 1000; y += 7.3) {
    const w = wrapY(y, CLOUD_COLUMN);
    assert.ok(w >= -CLOUD_COLUMN / 2 && w < CLOUD_COLUMN / 2, String(y));
  }
  close(edgeFade(0, 160), 1);
  close(edgeFade(50, 160), 1);
  close(edgeFade(80, 160), 0);
  assert.ok(edgeFade(-79, 160) < 0.1);
  assert.ok(edgeFade(70, 160) > edgeFade(75, 160));
});

test('cloudLayout: deterministyczny, poza strefą flyera, w kolumnie', () => {
  const a = cloudLayout(96, 7);
  assert.equal(a.length, 96);
  assert.deepEqual(cloudLayout(96, 7), a);
  assert.notDeepEqual(cloudLayout(96, 8), a);
  for (const c of a) {
    const r = Math.hypot(c.x, c.z);
    assert.ok(r >= CLOUD_R[0] - 1e-9 && r <= CLOUD_R[1] + 1e-9, `r=${r}`);
    assert.ok(c.size / 2 <= r - 2 + 1e-9, `chmura zachodzi na flyera: r=${r}, size=${c.size}`);
    assert.ok(c.y0 >= -CLOUD_COLUMN / 2 && c.y0 < CLOUD_COLUMN / 2);
    assert.ok([0, 1, 2].includes(c.variant));
  }
});
```

- [ ] **Step 2: Uruchom — ma paść**

Run: `node --test src/scene/sky.test.mjs`
Expected: FAIL — `posesAt` nie jest eksportowane z `clip.js`, `./sky.js` nie istnieje.

- [ ] **Step 3: `posesAt` w `src/anim/clip.js`**

Wstaw bezpośrednio nad `export function sampleClip(`:
```js
/**
 * Pozycje na końcach przęsła, w którym leży chwila `t`, i postęp w nim — sceneria Niebo liczy
 * z nich prędkość spadania (spec 2026-10-07, D7). Te same reguły co w `sampleClip`: ostatni
 * waypoint toru otwartego nie ma następnika, pętla wraca na pierwszy.
 */
export function posesAt(clip, t, pose = null, { poseOf = null } = {}) {
  const { waypoints } = clip;
  const { i, frac } = locate(clip, t);
  const lastOpen = !clip.closed && i >= waypoints.length - 1;
  const iNext = lastOpen || waypoints.length < 2 ? i : (i + 1) % waypoints.length;
  return { a: poseOf ? poseOf(clip, i) : pose, b: poseOf ? poseOf(clip, iNext) : pose, frac };
}
```

- [ ] **Step 4: `src/scene/sky.js`**

```js
import { posesAt } from '../anim/clip.js';
import { orientationOf } from '../poses/schema.js';

/**
 * Sceneria (spec `docs/superpowers/specs/2026-10-07-sceneria-niebo-hala-design.md`): liczby
 * i czysta matematyka Nieba, bez Reacta — testy w Node (`sky.test.mjs`). Wygląd stroimy tu,
 * na zrzutach z właścicielem; komponenty tylko czytają te wartości.
 */

export const SCENERY_KEY = 'tunnel.scenery';
export const SCENERY_KINDS = ['tunnel', 'sky'];
export const DEFAULT_SCENERY = { kind: 'tunnel', preset: 'noon', tempo: 0.1 };
export const TEMPO_MIN = 0.02;
export const TEMPO_MAX = 1;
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
    sky: { turbidity: 2.5, rayleigh: 0.7, mieCoefficient: 0.004, mieDirectionalG: 0.8 },
    light: { color: '#fff4e0', intensity: 2.6 },
    hemi: { sky: '#cfe3f7', ground: '#6b7a52', intensity: 0.9 },
    fog: { color: '#bcd4ea', near: 20, far: 220 },
    clouds: { count: 96, tint: '#ffffff', opacity: 0.92 },
    ground: { colors: ['#6f8a4a', '#8c9c58', '#a89c64', '#55703f', '#7d8f4e'] },
  },
  sunset: {
    label: 'Zachód słońca',
    sun: { elevation: 4, azimuth: 250 },
    sky: { turbidity: 8, rayleigh: 2.6, mieCoefficient: 0.008, mieDirectionalG: 0.92 },
    light: { color: '#ffb27a', intensity: 1.6 },
    hemi: { sky: '#f2c2a0', ground: '#4a4038', intensity: 0.6 },
    fog: { color: '#e7b69a', near: 20, far: 200 },
    clouds: { count: 72, tint: '#ffd6c2', opacity: 0.85 },
    ground: { colors: ['#5b6a3e', '#6f7442', '#86774a', '#465a34'] },
  },
  overcast: {
    label: 'Pochmurno',
    sun: { elevation: 35, azimuth: 60 },
    sky: { turbidity: 18, rayleigh: 0.25, mieCoefficient: 0.02, mieDirectionalG: 0.6 },
    light: { color: '#e6e8ea', intensity: 0.9 },
    hemi: { sky: '#d5d9dd', ground: '#5a5f55', intensity: 1.4 },
    fog: { color: '#c4c8cc', near: 15, far: 160 },
    clouds: { count: 120, tint: '#d8dbde', opacity: 0.95 },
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

/** Zapis z przeglądarki → poprawny stan. Nieznane wartości wracają do domyślnych (Review Focus 1). */
export function normalizeScenery(raw) {
  const s = raw && typeof raw === 'object' ? raw : {};
  return {
    kind: SCENERY_KINDS.includes(s.kind) ? s.kind : DEFAULT_SCENERY.kind,
    preset: Object.hasOwn(PRESETS, s.preset) ? s.preset : DEFAULT_SCENERY.preset,
    tempo: Number.isFinite(s.tempo) ? clamp(s.tempo, TEMPO_MIN, TEMPO_MAX) : DEFAULT_SCENERY.tempo,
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
```

- [ ] **Step 5: Uruchom — ma przejść**

Run: `node --test src/scene/sky.test.mjs && npm run test:front && npm run lint`
Expected: wszystkie testy PASS (w tym dotychczasowe), eslint bez błędów.

- [ ] **Step 6: Commit**

```bash
git add src/anim/clip.js src/scene/sky.js src/scene/sky.test.mjs
git commit -m "Sceneria: sky.js — presety, prędkości wg orientacji, droga spadania z czasu, chmury z ziarna

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: Przełącznik Tunel · Niebo i samo niebo

**Files:**
- Create: `src/scene/TunnelScenery.jsx`, `src/scene/Scenery.jsx`, `src/scene/SkyScenery.jsx`
- Modify: `src/scene/Scene.jsx` (importy; props; blok od `<color attach="background"` do `<Chamber … />`)
- Modify: `src/App.jsx` (importy; stan obok `follow`; `changeView`; nowe `changeScenery`;
  `cameraProps`; `.scene-wrap`; `<Scene>`)
- Modify: `src/ui/CameraStrip.jsx`, `src/styles/tokens.css`
- Test: `e2e/scenery.spec.js`

**Interfaces:**
- Consumes: z Taska 1 `DEFAULT_SCENERY`, `SCENERY_KEY`, `normalizeScenery`, `PRESETS`,
  `TEMPO_MIN`, `TEMPO_MAX`, `SKY_FAR`, `SKY_DISTANCE`, `sunDirection`; `read`/`write`
  (`src/data/store.js`).
- Produces:
  - `<Scenery scenery showShell showCompetition flyers player lite />` (`Scenery.jsx`)
  - `<TunnelScenery showShell showCompetition />` (`TunnelScenery.jsx`; Task 6 dokłada `<Hall />`)
  - `export default function SkyScenery({ preset, tempo, flyers, player, lite })` — Taski 3–4
    dokładają do niej `<Ground>` i `<CloudField>`
  - `Scene` przyjmuje `scenery` i `lite`; `CameraStrip` przyjmuje `scenery` i `onSceneryChange(patch)`
  - DOM: `.scene-wrap[data-scenery="tunnel"|"sky"]`, `radiogroup "Sceneria"` z radiami „Tunel”,
    „Niebo”, `combobox "Ustawienie nieba"`, `slider /Tempo/`

- [ ] **Step 1: Napisz e2e, które padną**

`e2e/scenery.spec.js`:
```js
import { test, expect } from '@playwright/test';
import { openStudio } from './helpers.js';

/*
 * Kolor pasa w prawym górnym rogu płótna: tło nad komorą, poza nią, okruszkami (lewa góra)
 * i paskiem (dół). Zrzut elementu dekodujemy w przeglądarce — bez zależności od dekodera PNG,
 * a zrzut łapie to, co widać na ekranie, niezależnie od `preserveDrawingBuffer`.
 */
async function cornerBand(page, yFrac = 0.1) {
  const png = await page.locator('.scene-wrap canvas').screenshot();
  return page.evaluate(async ({ b64, yFrac }) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const x0 = Math.floor(img.width * 0.75);
    const w = Math.floor(img.width * 0.23);
    const px = ctx.getImageData(x0, Math.floor(img.height * yFrac), w, 1).data;
    let r = 0;
    let g = 0;
    let b = 0;
    for (let i = 0; i < px.length; i += 4) {
      r += px[i];
      g += px[i + 1];
      b += px[i + 2];
    }
    const n = px.length / 4;
    return { r: r / n, g: g / n, b: b / n, lum: (r + g + b) / (3 * n) };
  }, { b64: png.toString('base64'), yFrac });
}

const sceneryOf = (page) => page.locator('.scene-wrap').getAttribute('data-scenery');
const lum = async (page) => (await cornerBand(page)).lum;

test.describe('sceneria', () => {
  test.beforeEach(async ({ page }) => {
    await openStudio(page);
  });

  test('Niebo zamiast komory, przyciski komory wyłączone; Tunel wraca (statyczna Pozycja)', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    expect(await sceneryOf(page)).toBe('tunnel');
    expect(await lum(page)).toBeLessThan(40);

    await page.getByRole('radio', { name: 'Niebo' }).click();
    await expect.poll(() => sceneryOf(page)).toBe('sky');
    await expect.poll(() => lum(page)).toBeGreaterThan(80);
    await expect(page.getByRole('radio', { name: 'Sideline' })).toBeDisabled();
    await expect(page.getByRole('radio', { name: 'Centreline' })).toBeDisabled();
    await expect(page.locator('.trackbar__camera-status')).toContainText('nie ma komory');
    await page.getByRole('button', { name: /Warstwy/ }).click();
    await expect(page.getByRole('button', { name: 'Szyba' })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Linie' })).toBeDisabled();

    await page.getByRole('radio', { name: 'Tunel' }).click();
    await expect.poll(() => sceneryOf(page)).toBe('tunnel');
    await expect.poll(() => lum(page)).toBeLessThan(40);
    await expect(page.getByRole('button', { name: 'Szyba' })).toBeEnabled();
    expect(errors).toEqual([]);
  });

  test('preset zmienia niebo; preset i Tempo przetrwają przeładowanie', async ({ page }) => {
    await page.getByRole('radio', { name: 'Niebo' }).click();
    await expect.poll(() => lum(page)).toBeGreaterThan(80);
    const noon = await cornerBand(page);

    await page.getByRole('combobox', { name: 'Ustawienie nieba' }).selectOption('sunset');
    await expect
      .poll(async () => {
        const s = await cornerBand(page);
        return Math.abs(s.r - noon.r) + Math.abs(s.g - noon.g) + Math.abs(s.b - noon.b);
      })
      .toBeGreaterThan(30);
    await page.getByRole('slider', { name: /Tempo/ }).fill('40');
    await expect(page.locator('.camsky__tempo output')).toHaveText('40%');

    await page.reload();
    await page.locator('.panel__title').waitFor({ state: 'attached' });
    await expect(page.getByRole('radio', { name: 'Niebo' })).toBeChecked();
    await expect(page.getByRole('combobox', { name: 'Ustawienie nieba' })).toHaveValue('sunset');
    await expect(page.getByRole('slider', { name: /Tempo/ })).toHaveValue('40');
  });

  test('ujęcie sędziowskie → Niebo: kamera wraca na Swobodną, skrót 5 nic nie robi', async ({ page }) => {
    await page.getByRole('radio', { name: 'Sideline' }).click();
    await expect(page.getByRole('radio', { name: 'Sideline' })).toBeChecked();
    await page.getByRole('radio', { name: 'Niebo' }).click();
    await expect(page.getByRole('radio', { name: 'Swobodna' })).toBeChecked();
    await page.keyboard.press('5');
    await expect(page.getByRole('radio', { name: 'Swobodna' })).toBeChecked();
    // Ujęcia zwykłe działają dalej — Góra to ziemia pod flyerem (D5).
    await page.keyboard.press('4');
    await expect(page.getByRole('radio', { name: 'Góra' })).toBeChecked();
  });
});

test.describe('sceneria — telefon', () => {
  test.use({ viewport: { width: 400, height: 850 } });

  test('Niebo działa na telefonie (D11)', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await openStudio(page);
    await page.getByRole('radio', { name: 'Niebo' }).click();
    await expect.poll(() => sceneryOf(page)).toBe('sky');
    await expect.poll(() => lum(page)).toBeGreaterThan(80);
    expect(errors).toEqual([]);
  });
});
```

- [ ] **Step 2: Uruchom — ma paść**

Run: `npx playwright test e2e/scenery.spec.js`
Expected: FAIL — brak `data-scenery` (`null` ≠ `'tunnel'`), brak radia „Niebo”.

- [ ] **Step 3: `src/scene/TunnelScenery.jsx` — świat studia przeniesiony bez zmian**

```jsx
import { Chamber } from './Chamber.jsx';
import { CHAMBER } from './dimensions.js';

/**
 * Sceneria „Tunel” — świat studia sprzed scenerii (spec 2026-10-07), przeniesiony z `Scene.jsx`
 * bez zmian. Światło jest celowo proste: jeden kierunkowy z cieniem plus wypełnienie.
 */
export function TunnelScenery({ showShell, showCompetition }) {
  return (
    <>
      <color attach="background" args={['#0A0908']} />

      <hemisphereLight args={['#cfd6da', '#1a1512', 0.55]} />
      <directionalLight
        position={[3.5, 8, 4]}
        intensity={2.1}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-near={1}
        shadow-camera-far={20}
        shadow-camera-left={-4}
        shadow-camera-right={4}
        shadow-camera-top={4}
        shadow-camera-bottom={-4}
      />
      {/* Wypełnienie od dołu — inaczej brzuch flyera jest czarną plamą */}
      <directionalLight position={[-3, -2, -3]} intensity={0.45} />
      {/* Akcent w barwie marki, żeby metal nie był martwo szary */}
      <pointLight position={[0, 3, -CHAMBER.radius]} intensity={6} color="#EF3B24" distance={9} />

      <Chamber showShell={showShell} showCompetition={showCompetition} />
    </>
  );
}
```

Przed zapisem porównaj z `Scene.jsx` (linie ~150–170): wartości świateł mają być identyczne.

- [ ] **Step 4: `src/scene/SkyScenery.jsx` — niebo, mgła, światło**

```jsx
import { useEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import { Sky } from '@react-three/drei';
import { SKY_DISTANCE, SKY_FAR, sunDirection } from './sky.js';

/**
 * Sceneria „Niebo” (spec 2026-10-07): proceduralne niebo, mgła i światło z presetu. Ładowana
 * leniwie przez `Scenery.jsx` — widz tunelu tego kodu nie pobiera (D13). Bez cieni i bez
 * czerwonego akcentu (D14): w powietrzu nie ma na co ich rzucać.
 */
export default function SkyScenery({ preset }) {
  const camera = useThree((s) => s.camera);

  // `far` 100 studia nie sięga ani narożników pudła nieba, ani ziemi w mgle — patrz `SKY_FAR`.
  useEffect(() => {
    const prev = camera.far;
    camera.far = SKY_FAR;
    camera.updateProjectionMatrix();
    return () => {
      camera.far = prev;
      camera.updateProjectionMatrix();
    };
  }, [camera]);

  const sun = useMemo(() => sunDirection(preset.sun), [preset]);
  const { sky, light, hemi, fog } = preset;

  return (
    <>
      <color attach="background" args={[fog.color]} />
      <fog attach="fog" args={[fog.color, fog.near, fog.far]} />
      <Sky distance={SKY_DISTANCE} sunPosition={sun} {...sky} />
      <hemisphereLight args={[hemi.sky, hemi.ground, hemi.intensity]} />
      {/* Kierunek = słońce z <Sky>, więc światło na flyerze zgadza się z niebem. */}
      <directionalLight position={sun.map((v) => v * 10)} color={light.color} intensity={light.intensity} />
    </>
  );
}
```

- [ ] **Step 5: `src/scene/Scenery.jsx`**

```jsx
import { lazy, Suspense } from 'react';
import { TunnelScenery } from './TunnelScenery.jsx';
import { PRESETS } from './sky.js';

// Leniwie (D13): widz tunelu nie pobiera kodu nieba.
const SkyScenery = lazy(() => import('./SkyScenery.jsx'));

/**
 * Świat wokół flyerów (spec 2026-10-07). Flyerzy, Tory, uchwyty i kamera nie wiedzą nic
 * o otoczeniu — zmienia się tylko to, co tu.
 */
export function Scenery({ scenery, showShell, showCompetition, flyers, player, lite }) {
  if (scenery.kind !== 'sky') return <TunnelScenery showShell={showShell} showCompetition={showCompetition} />;
  const preset = PRESETS[scenery.preset];
  return (
    // Fallback w kolorze horyzontu presetu — bez czarnego mignięcia przy pierwszym wczytaniu.
    <Suspense fallback={<color attach="background" args={[preset.fog.color]} />}>
      <SkyScenery preset={preset} tempo={scenery.tempo} flyers={flyers} player={player} lite={lite} />
    </Suspense>
  );
}
```

- [ ] **Step 6: `src/scene/Scene.jsx`**

Importy — zamień:
```js
import { Chamber } from './Chamber.jsx';
```
na:
```js
import { Scenery } from './Scenery.jsx';
import { DEFAULT_SCENERY } from './sky.js';
```
i usuń `import { CHAMBER } from './dimensions.js';` (był używany tylko przez akcent światła — sprawdź
`grep -n CHAMBER src/scene/Scene.jsx`; jeśli są inne użycia, zostaw import).

Props — po `ring = null,` dopisz:
```js
  // Sceneria (spec 2026-10-07): Tunel albo Niebo; `lite` = telefon (mniej chmur).
  scenery = DEFAULT_SCENERY,
  lite = false,
```

JSX — cały blok od `<color attach="background" args={['#0A0908']} />` do
`<Chamber showShell={showShell} showCompetition={showCompetition} />` włącznie zamień na:
```jsx
      <Scenery
        scenery={scenery}
        showShell={showShell}
        showCompetition={showCompetition}
        flyers={flyers}
        player={player}
        lite={lite}
      />
```
W komentarzu nad `export function Scene` usuń zdanie o świetle („Światło jest celowo proste…
poprawne proporcje.”) — przeniosło się do `TunnelScenery.jsx`.

- [ ] **Step 7: `src/App.jsx`**

Importy — po `import { usePanelState } from './ui/usePanelState.js';` dopisz:
```js
import { read, write } from './data/store.js';
import { SCENERY_KEY, normalizeScenery } from './scene/sky.js';
```

Stan — po `const [follow, setFollow] = useState(false);` dopisz:
```js
  // Sceneria (spec 2026-10-07): Tunel albo Niebo, pamiętana w przeglądarce (D12).
  const [scenery, setScenery] = useState(() => normalizeScenery(read(SCENERY_KEY)));
```

`changeView` — pierwsza linia ciała funkcji:
```js
    // Niebo nie ma komory, więc nie ma linii ani ujęć sędziowskich (D14) — także ze skrótu 5/6.
    if (JUDGE_VIEWS[next] && scenery.kind === 'sky') return;
```

Po `toggleCompetition` dopisz:
```js
  /*
   * Zmiana scenerii (D12). Wejście w Niebo z ujęcia sędziowskiego wraca na Swobodną — inaczej
   * listwa pokazywałaby wybrane ujęcie nad komorą, której nie ma (ta sama zasada co przy
   * gaszeniu linii w `toggleCompetition`).
   */
  const changeScenery = (patch) => {
    const next = normalizeScenery({ ...scenery, ...patch });
    if (next.kind === 'sky' && JUDGE_VIEWS[view]) setView('free');
    setScenery(next);
    write(SCENERY_KEY, next);
  };
```

`cameraProps` — po `onPathToggle: () => setShowPath((v) => !v),` dopisz:
```js
    scenery,
    onSceneryChange: changeScenery,
```

`.scene-wrap` — zamień
```jsx
        <div className={exp ? 'scene-wrap scene-wrap--export' : 'scene-wrap'}>
```
na
```jsx
        <div className={exp ? 'scene-wrap scene-wrap--export' : 'scene-wrap'} data-scenery={scenery.kind}>
```

`<Scene … />` — po `onGrab={grab}` dopisz:
```jsx
              scenery={scenery}
              lite={isPhone()}
```

- [ ] **Step 8: `src/ui/CameraStrip.jsx`**

Import — po `import { COMPETITION } from '../scene/dimensions.js';`:
```js
import { PRESETS, TEMPO_MAX, TEMPO_MIN } from '../scene/sky.js';
```

Po stałej `LAYERS` dopisz:
```js
/** Sceneria (spec 2026-10-07): radio jak ujęcia — wybór jeden-z-dwóch widać z kształtu. */
const SCENERIES = [
  { key: 'tunnel', label: 'Tunel' },
  { key: 'sky', label: 'Niebo' },
];

/** Warstwy, które istnieją tylko z komorą — w Niebie wyłączone (D14). */
const CHAMBER_LAYERS = new Set(['shell', 'lines']);
```

Props `CameraStrip` — po `canExport,` dopisz `scenery, onSceneryChange,`.

Po `const activeCount = …` dopisz:
```js
  const noChamber = scenery.kind === 'sky';
```

W obsłudze klawiszy: warunek tagów zamień na
```js
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable) return;
```
(cyfra w liście presetów ma wybierać preset, nie ujęcie), a blok `if (e.shiftKey) { … }` na:
```js
      if (e.shiftKey) {
        const layer = LAYERS[n - 1]?.key;
        if (layer && !(noChamber && CHAMBER_LAYERS.has(layer))) toggle[layer]();
        return;
      }
```

`status` — zamień na:
```js
  const status = judge
    ? 'kamera sędziego, wysokość Ringu. Musi stać, więc śledzenie wyłączone.'
    : follow
      ? 'kamera jedzie za flyerem.'
      : noChamber
        ? 'w scenerii Niebo nie ma komory, więc Szyba, Linie i ujęcia sędziowskie są wyłączone.'
        : '';
```

`viewButton` — dodaj parametr i atrybut:
```jsx
  const viewButton = (key, cfg, shortcut, disabled = false) => (
    <button
      key={key}
      type="button"
      role="radio"
      aria-checked={key === view}
      aria-keyshortcuts={String(shortcut)}
      title={`Skrót: ${shortcut}`}
      className="camrail__key"
      disabled={disabled}
      onClick={() => onViewChange(key)}
    >
      {cfg.label}
    </button>
  );
```
i w szynie sędziowskiej przekaż `noChamber`:
```jsx
        {JUDGE_KEYS.map((key, i) => viewButton(key, JUDGE_VIEWS[key], VIEW_KEYS.length + i + 1, noChamber))}
```

Po zamknięciu `<div className="camrail camrail--judge" …>…</div>` dopisz:
```jsx
      {/* Sceneria (spec 2026-10-07, D12): przy Niebie dochodzi wybór nieba i tempo chmur. */}
      <div className="camrail camrail--scenery" role="radiogroup" aria-label="Sceneria">
        {SCENERIES.map((s) => (
          <button
            key={s.key}
            type="button"
            role="radio"
            aria-checked={scenery.kind === s.key}
            className="camrail__key"
            onClick={() => onSceneryChange({ kind: s.key })}
          >
            {s.label}
          </button>
        ))}
      </div>
      {noChamber && (
        <div className="camsky">
          <select
            className="camsky__preset"
            aria-label="Ustawienie nieba"
            value={scenery.preset}
            onChange={(e) => onSceneryChange({ preset: e.target.value })}
          >
            {Object.entries(PRESETS).map(([key, p]) => (
              <option key={key} value={key}>
                {p.label}
              </option>
            ))}
          </select>
          <label className="camsky__tempo">
            Tempo
            <input
              type="range"
              min={Math.round(TEMPO_MIN * 100)}
              max={Math.round(TEMPO_MAX * 100)}
              step={1}
              value={Math.round(scenery.tempo * 100)}
              onChange={(e) => onSceneryChange({ tempo: Number(e.target.value) / 100 })}
            />
            <output>{Math.round(scenery.tempo * 100)}%</output>
          </label>
        </div>
      )}
```

W liście warstw (`LAYERS.map`) przycisk chipa dostaje `disabled` i podpowiedź:
```jsx
              <button
                key={l.key}
                type="button"
                className="camlayers__chip"
                aria-pressed={state[l.key]}
                aria-keyshortcuts={`Shift+${i + 1}`}
                disabled={noChamber && CHAMBER_LAYERS.has(l.key)}
                title={
                  noChamber && CHAMBER_LAYERS.has(l.key)
                    ? 'W scenerii Niebo nie ma komory'
                    : `${l.hint} · skrót: Shift+${i + 1}`
                }
                onClick={toggle[l.key]}
              >
```

- [ ] **Step 9: `src/styles/tokens.css`**

Po regule `.camexport:disabled { … }` dopisz:
```css
/* Sceneria (spec 2026-10-07): wybór nieba i tempo chmur — tylko przy Niebie. */
.camsky {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.camsky__tempo {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.camsky__tempo input {
  width: 96px;
}

/* Przyciski komory w Niebie (D14) — powód mówi linia statusu listwy. */
.camrail__key:disabled,
.camlayers__chip:disabled {
  opacity: 0.45;
  cursor: default;
}
```
i w bloku `@media (max-width: 720px)`, w którym stoi `.trackbar__camera .camrail__key` (cele 44 px),
dopisz obok:
```css
  .trackbar__camera .camsky__preset {
    min-height: 44px;
  }
```

- [ ] **Step 10: Uruchom — ma przejść**

Run: `npx playwright test e2e/scenery.spec.js && npm run test:front && npm run lint && npm run build`
Expected: 4 scenariusze PASS; testy front, eslint, build bez błędów. Jeśli „preset zmienia niebo”
pada na progu 30 — zrób zrzut (`page.screenshot`) i dostrój `PRESETS.sunset` (np. niższe
`elevation`, wyższe `rayleigh`), nie obniżaj progu poniżej 20.

- [ ] **Step 11: Pełne e2e — nic się nie zepsuło w Tunelu**

Run: `npm run test:e2e`
Expected: wszystkie dotychczasowe scenariusze PASS (Tunel wygląda jak przed zmianą — światła
i komora przeniesione bez zmian), plus 4 nowe.

- [ ] **Step 12: Commit**

```bash
git add src/scene/TunnelScenery.jsx src/scene/SkyScenery.jsx src/scene/Scenery.jsx src/scene/Scene.jsx \
  src/App.jsx src/ui/CameraStrip.jsx src/styles/tokens.css e2e/scenery.spec.js
git commit -m "Sceneria: przełącznik Tunel · Niebo na listwie Kamera, niebo z presetu, zapis wyboru

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: Ziemia w dole

**Files:**
- Create: `src/scene/skyTextures.js`, `src/scene/Ground.jsx`
- Modify: `src/scene/SkyScenery.jsx`
- Test: `e2e/scenery.spec.js` (nowy scenariusz)

**Interfaces:**
- Consumes: `rng`, `GROUND_Y`, `GROUND_RADIUS`, `GROUND_TILE`, `PRESETS[*].ground.colors` (Task 1).
- Produces: `useGroundTexture(colors, repeat) → THREE.CanvasTexture`;
  `canvasTexture(size, draw) → THREE.CanvasTexture` (używane przez Task 4);
  `<Ground colors />`.

- [ ] **Step 1: e2e, który padnie**

Dopisz w `e2e/scenery.spec.js`, wewnątrz `test.describe('sceneria', …)`:
```js
  test('Góra w Niebie patrzy na ziemię: z boku niebieskie niebo, z góry zielone pola', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.getByRole('radio', { name: 'Niebo' }).click();
    await page.getByRole('radio', { name: 'Bok' }).click();
    await expect.poll(async () => { const s = await cornerBand(page); return s.b - s.g; }).toBeGreaterThan(5);
    await page.getByRole('radio', { name: 'Góra' }).click();
    // Z góry pas w rogu leży na ziemi (pola ~60 m w dole): zieleń przeważa nad błękitem mgły.
    await expect.poll(async () => { const s = await cornerBand(page); return s.g - s.b; }).toBeGreaterThan(5);
    expect(errors).toEqual([]);
  });
```

Run: `npx playwright test e2e/scenery.spec.js -g "Góra w Niebie"`
Expected: FAIL — bez ziemi z góry widać dół pudła nieba i tło w kolorze mgły, czyli błękit.
Kolor zamiast jasności, bo oświetlone pola potrafią być równie jasne jak niebo. Układ chmur
jest deterministyczny — jeśli po Tasku 4 ten test padnie, bo chmura wpadła w pas pomiaru,
zmierz w tym teście pas na 90% wysokości: `cornerBand(page, 0.9)`.

- [ ] **Step 2: `src/scene/skyTextures.js`**

```js
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { rng } from './sky.js';

/**
 * Tekstury Nieba rysowane w kodzie (D3) — zero plików do pobrania, jak siatka komory
 * w `netTexture.js`. Ziarno stałe: ten sam wygląd przy każdym ładowaniu i w filmie.
 */
export function canvasTexture(size, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  draw(canvas.getContext('2d'), size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Ziemia z wysokości skoku (D6): 16×16 działek, każda podzielona na 1–3 pola w paskach, kępy
 * lasu i dwie drogi przez cały kafel. Drogi i siatka działek dochodzą do krawędzi, a lasy stoją
 * z dala od niej — kafel łączy się bez szwu.
 */
export function useGroundTexture(colors, repeat) {
  const texture = useMemo(() => {
    const tex = canvasTexture(1024, (ctx, size) => {
      const rnd = rng(11);
      const cells = 16;
      const cell = size / cells;
      for (let cy = 0; cy < cells; cy++) {
        for (let cx = 0; cx < cells; cx++) {
          const strips = 1 + Math.floor(rnd() * 3);
          const vertical = rnd() < 0.5;
          const w = cell / strips;
          for (let s = 0; s < strips; s++) {
            ctx.fillStyle = colors[Math.floor(rnd() * colors.length)];
            if (vertical) ctx.fillRect(cx * cell + s * w, cy * cell, w, cell);
            else ctx.fillRect(cx * cell, cy * cell + s * w, cell, w);
          }
        }
      }
      ctx.fillStyle = 'rgba(28, 46, 24, 0.6)';
      for (let f = 0; f < 10; f++) {
        const fx = 80 + rnd() * (size - 160);
        const fy = 80 + rnd() * (size - 160);
        for (let k = 0; k < 60; k++) {
          ctx.beginPath();
          ctx.arc(fx + (rnd() - 0.5) * 110, fy + (rnd() - 0.5) * 110, 5 + rnd() * 9, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.strokeStyle = '#b8b2a2';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, size * 0.37);
      ctx.lineTo(size, size * 0.37);
      ctx.moveTo(size * 0.62, 0);
      ctx.lineTo(size * 0.62, size);
      ctx.stroke();
    });
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat, repeat);
    tex.anisotropy = 8;
    return tex;
  }, [colors, repeat]);

  useEffect(() => () => texture.dispose(), [texture]);

  return texture;
}
```

- [ ] **Step 3: `src/scene/Ground.jsx`**

```jsx
import { GROUND_RADIUS, GROUND_TILE, GROUND_Y } from './sky.js';
import { useGroundTexture } from './skyTextures.js';

/**
 * Ziemia daleko w dole (D6): płaska i nieruchoma — w minutę freefallu prawie się nie zbliża,
 * ruch dają chmury. Lambert, bo światło słońca i mgła presetu działają na nim same.
 */
export function Ground({ colors }) {
  const map = useGroundTexture(colors, (2 * GROUND_RADIUS) / GROUND_TILE);
  return (
    <mesh rotation-x={-Math.PI / 2} position-y={GROUND_Y}>
      <circleGeometry args={[GROUND_RADIUS, 8]} />
      <meshLambertMaterial map={map} />
    </mesh>
  );
}
```

`circleGeometry` mapuje UV na kwadrat opisany na dysku — `repeat` = średnica / kafel daje kafel 80 m.

- [ ] **Step 4: `SkyScenery.jsx` — dołóż ziemię**

Import: `import { Ground } from './Ground.jsx';`, a w JSX po `<directionalLight … />`:
```jsx
      <Ground colors={preset.ground.colors} />
```

- [ ] **Step 5: Uruchom — ma przejść**

Run: `npx playwright test e2e/scenery.spec.js && npm run lint`
Expected: 5 scenariuszy PASS.

- [ ] **Step 6: Commit**

```bash
git add src/scene/skyTextures.js src/scene/Ground.jsx src/scene/SkyScenery.jsx e2e/scenery.spec.js
git commit -m "Sceneria: ziemia w dole — pola, lasy i drogi z tekstury rysowanej w kodzie

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: Chmury przelatujące w górę, telefon, eksport w Niebie

**Files:**
- Create: `src/scene/CloudField.jsx`
- Modify: `src/scene/skyTextures.js` (chmury), `src/scene/SkyScenery.jsx`, `src/App.jsx` (`dpr`)
- Test: `e2e/scenery.spec.js` (dwa scenariusze)

**Interfaces:**
- Consumes: `cloudLayout`, `wrapY`, `edgeFade`, `fallTable`, `fallAt`, `leadSpeed`,
  `CLOUD_COLUMN`, `CLOUD_CENTER_Y`, `CLOUD_VARIANTS`, `LITE_CLOUDS` (Task 1); `canvasTexture`
  (Task 3); `clockBounds(flyers) → { start, duration }` (`src/scene/clock.js`); `player.time`
  (ref), `flyers[i] = { clip, dt, pose, poseOf, offset }` (props `Scene`).
- Produces: `useCloudTextures(variants) → THREE.CanvasTexture[]`;
  `<CloudField preset tempo flyers player lite />`.

- [ ] **Step 1: e2e, które padną**

Dopisz w `e2e/scenery.spec.js` na górze `import { readFile } from 'node:fs/promises';`, a w
`test.describe('sceneria', …)`:
```js
  test('chmury płyną przy odtwarzaniu, a pauza je zatrzymuje (D8)', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.getByRole('radio', { name: 'Niebo' }).click();
    await page.getByRole('slider', { name: /Tempo/ }).fill('100');
    await page.getByRole('tab', { name: 'Tor', exact: true }).click();
    await page.getByRole('button', { name: 'Carving', exact: true }).click();
    const shot = () => page.locator('.scene-wrap canvas').screenshot();
    // Pauza: dwa zrzuty w odstępie są identyczne — nic nie płynie z zegara ściennego.
    const a = await shot();
    await page.waitForTimeout(400);
    expect((await shot()).equals(a)).toBe(true);
    await page.getByRole('button', { name: 'Odtwórz' }).click();
    await page.waitForTimeout(600);
    expect((await shot()).equals(a)).toBe(false);
    expect(errors).toEqual([]);
  });

  test('eksport w Niebie daje MP4', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.getByRole('radio', { name: 'Niebo' }).click();
    await page.getByRole('button', { name: 'Dodaj waypoint' }).click();
    await page.getByRole('button', { name: 'Eksport wideo' }).click();
    const dialog = page.getByRole('dialog', { name: 'Eksport wideo' });
    await dialog.getByRole('radio', { name: /Poziom/ }).click();
    await dialog.getByRole('button', { name: 'Renderuj' }).click();
    const link = dialog.getByRole('link', { name: 'Pobierz MP4' });
    const alert = dialog.getByRole('alert');
    await expect(link.or(alert)).toBeVisible({ timeout: 90_000 });
    if (await alert.isVisible()) {
      test.skip(true, 'przeglądarka testów nie koduje H.264 — całość: CHROMIUM_PATH=/usr/bin/google-chrome');
    }
    const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
    const bytes = await readFile(await download.path());
    expect(bytes.subarray(4, 8).toString('latin1')).toBe('ftyp');
    expect(errors).toEqual([]);
  });
```

Run: `npx playwright test e2e/scenery.spec.js`
Expected: „eksport w Niebie” PASS już teraz (niebo i ziemia są) albo pominięty bez H.264;
„chmury płyną” też PASS już teraz — flyer i tak rusza się przy odtwarzaniu. Oba to strażnicy:
po Stepie 4 mają DALEJ przechodzić, a „chmury płyną” złapie błąd, którego unit testy nie widzą —
chmury napędzane zegarem ściennym mimo Toru (pauza przestałaby dawać identyczne zrzuty). RED
dla logiki chmur dały testy `fallTable`/`fallAt`/`cloudLayout` w Tasku 1.

- [ ] **Step 2: `useCloudTextures` w `src/scene/skyTextures.js`**

Dopisz na końcu pliku:
```js
/**
 * Kłęby chmur: kilkanaście miękkich, nakładających się kół na przezroczystym tle, po jednym kaflu
 * na wariant. Koła trzymają się z dala od krawędzi — płaszczyzna nie ma widocznych brzegów.
 */
export function useCloudTextures(variants) {
  const textures = useMemo(
    () =>
      Array.from({ length: variants }, (_, v) =>
        canvasTexture(256, (ctx, size) => {
          const rnd = rng(100 + v);
          for (let k = 0; k < 14; k++) {
            const x = size * (0.3 + rnd() * 0.4);
            const y = size * (0.35 + rnd() * 0.3);
            const r = size * (0.1 + rnd() * 0.1);
            const g = ctx.createRadialGradient(x, y, 0, x, y, r);
            g.addColorStop(0, 'rgba(255, 255, 255, 0.55)');
            g.addColorStop(1, 'rgba(255, 255, 255, 0)');
            ctx.fillStyle = g;
            ctx.fillRect(0, 0, size, size);
          }
        })
      ),
    [variants]
  );

  useEffect(() => () => textures.forEach((t) => t.dispose()), [textures]);

  return textures;
}
```

- [ ] **Step 3: `src/scene/CloudField.jsx`**

```jsx
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { clockBounds } from './clock.js';
import {
  CLOUD_CENTER_Y,
  CLOUD_COLUMN,
  CLOUD_VARIANTS,
  LITE_CLOUDS,
  cloudLayout,
  edgeFade,
  fallAt,
  fallTable,
  leadSpeed,
  wrapY,
} from './sky.js';
import { useCloudTextures } from './skyTextures.js';

const _m = new THREE.Matrix4();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

/**
 * Chmury przelatujące w górę obok flyera (spec 2026-10-07). Flyer zostaje w układzie komory,
 * a świat jedzie w górę z prędkością spadania lidera × Tempo.
 *
 * Przesunięcie to FUNKCJA CZASU PLAYERA (D8), nie suma delt klatek: pauza stoi, przewijanie
 * wstecz cofa, pętla wraca, a eksport (stały krok `advance`) daje ten sam film za każdym razem.
 * Bez Toru (czas trwania 0) — zegar ścienny, ta sama konwencja co drgania wiatru w `Scene.jsx`:
 * statyczna Pozycja w Niebie też ma lecieć.
 */
export function CloudField({ preset, tempo, flyers, player, lite }) {
  const count = Math.round(preset.clouds.count * (lite ? LITE_CLOUDS : 1));
  const layout = useMemo(() => cloudLayout(count), [count]);
  const byVariant = useMemo(
    () => Array.from({ length: CLOUD_VARIANTS }, (_, v) => layout.filter((c) => c.variant === v)),
    [layout]
  );
  const textures = useCloudTextures(CLOUD_VARIANTS);
  const meshes = useRef([]);

  const { start, duration } = clockBounds(flyers);
  const lead = flyers[0];
  // ponytail: tablica liczy się przy każdej zmianie `flyers` (App nie memoizuje `sceneFlyers`) —
  // ~600 próbek na minutę Toru, poniżej milisekundy; klucz po clip/pose/dt, gdyby zaczęło ważyć.
  const table = useMemo(
    () => (lead && duration > 0 ? fallTable(leadSpeed(lead), start, start + duration) : null),
    [lead, start, duration]
  );
  const idle = useMemo(() => (lead ? leadSpeed(lead)(start) : 0), [lead, start]);

  useFrame((state) => {
    const metres = table ? fallAt(table, player.time.current) : state.clock.elapsedTime * idle;
    const offset = metres * tempo;
    byVariant.forEach((list, v) => {
      const mesh = meshes.current[v];
      if (!mesh) return;
      list.forEach((c, k) => {
        const y = wrapY(c.y0 + offset, CLOUD_COLUMN);
        const s = c.size * edgeFade(y, CLOUD_COLUMN);
        _m.compose(_p.set(c.x, CLOUD_CENTER_Y + y, c.z), state.camera.quaternion, _s.set(s, s, s));
        mesh.setMatrixAt(k, _m);
      });
      mesh.instanceMatrix.needsUpdate = true;
    });
  });

  return byVariant.map((list, v) => (
    <instancedMesh
      key={`${v}-${list.length}`}
      ref={(m) => {
        meshes.current[v] = m;
      }}
      args={[undefined, undefined, list.length]}
      // Instancje rozsiane na 120 m — domyślna sfera ograniczająca z geometrii 1×1 by je ucinała.
      frustumCulled={false}
    >
      <planeGeometry args={[1, 1]} />
      <meshBasicMaterial
        map={textures[v]}
        color={preset.clouds.tint}
        opacity={preset.clouds.opacity}
        transparent
        depthWrite={false}
      />
    </instancedMesh>
  ));
}
```

- [ ] **Step 4: `SkyScenery.jsx` — dołóż chmury**

Sygnatura: `export default function SkyScenery({ preset, tempo, flyers, player, lite })`.
Import: `import { CloudField } from './CloudField.jsx';`, a w JSX po `<Ground … />`:
```jsx
      <CloudField preset={preset} tempo={tempo} flyers={flyers} player={player} lite={lite} />
```

- [ ] **Step 5: `src/App.jsx` — lżejszy render Nieba na telefonie (D11)**

W `<Canvas>` zamień `dpr={[1, 2]}` na:
```jsx
            dpr={scenery.kind === 'sky' && isPhone() ? [1, 1.5] : [1, 2]}
```
i dopisz zdanie do komentarza nad nim: `// W Niebie na telefonie 1,5 — overdraw chmur (D11).`

- [ ] **Step 6: Uruchom — ma przejść**

Run: `npx playwright test e2e/scenery.spec.js && npm run test:front && npm run lint && npm run build`
Expected: 7 scenariuszy PASS (eksport może się pominąć z komunikatem H.264 jak w
`export.spec.js`); build bez błędów. Sprawdź w wyjściu builda, że `SkyScenery` jest osobnym
chunkiem (`dist/assets/SkyScenery-*.js`) — leniwe ładowanie działa (D13).

- [ ] **Step 7: Commit**

```bash
git add src/scene/CloudField.jsx src/scene/skyTextures.js src/scene/SkyScenery.jsx src/App.jsx e2e/scenery.spec.js
git commit -m "Sceneria: chmury lecą w górę z prędkością Pozycji lidera, z czasu playera; lżej na telefonie

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: Zrzuty dla właściciela, dokumentacja, PR A

**Files:**
- Modify: `README.md`, `docs/plan.md`, `docs/handoff.md`
- Tymczasowo (NIE commitować): `e2e/zz-shots.spec.js`

- [ ] **Step 1: Zrzuty presetów**

Utwórz tymczasowy `e2e/zz-shots.spec.js`:
```js
import { test } from '@playwright/test';
import { openStudio } from './helpers.js';

const OUT = process.env.SHOTS_DIR;

test('zrzuty scenerii', async ({ page }) => {
  test.setTimeout(300_000);
  await page.setViewportSize({ width: 1400, height: 900 });
  await openStudio(page);
  await page.getByRole('tab', { name: 'Tor', exact: true }).click();
  await page.getByRole('button', { name: 'Carving', exact: true }).click();
  await page.getByRole('radio', { name: 'Swobodna' }).click();
  await page.waitForTimeout(800);
  await page.locator('.scene-wrap').screenshot({ path: `${OUT}/tunel-swobodna.png` });
  await page.getByRole('radio', { name: 'Niebo' }).click();
  for (const preset of ['noon', 'sunset', 'overcast']) {
    await page.getByRole('combobox', { name: 'Ustawienie nieba' }).selectOption(preset);
    for (const view of ['Bok', 'Góra', 'Swobodna']) {
      await page.getByRole('radio', { name: view }).click();
      await page.waitForTimeout(800);
      await page.locator('.scene-wrap').screenshot({ path: `${OUT}/niebo-${preset}-${view}.png` });
    }
  }
});
```
Run:
```bash
mkdir -p "$SCRATCH/shots" && SHOTS_DIR="$SCRATCH/shots" npx playwright test e2e/zz-shots.spec.js
rm e2e/zz-shots.spec.js && git status --short   # zrzutowy spec nie może zostać w repo
```
(`$SCRATCH` = katalog scratchpad sesji.) Expected: 10 plików PNG. Obejrzyj każdy (Read na PNG):
niebo bez czarnych narożników, ziemia zlewa się z horyzontem, chmury nie zasłaniają flyera,
Zachód ciepły, Pochmurno szare. Jeśli coś odstaje — popraw liczby w `PRESETS` (tylko `sky.js`),
powtórz zrzuty, uruchom `node --test src/scene/sky.test.mjs`, commit „Sceneria: strojenie
presetów na zrzutach”.

- [ ] **Step 2: README**

W `README.md`, po sekcji o eksporcie wideo, dopisz:
```markdown
### Sceneria: Tunel · Niebo

Na listwie Kamera przełącznik **Tunel · Niebo**. Niebo pokazuje ten sam Tor, Figurę albo
Sekwencję w swobodnym spadaniu: proceduralne niebo (drei `<Sky>`), chmury przelatujące w górę
i ziemię w mgle — wszystko rysowane w kodzie, bez plików do pobrania, ładowane dopiero przy
pierwszym przełączeniu. Trzy ustawienia nieba (Południe, Zachód słońca, Pochmurno) i suwak
**Tempo** (2–100%, domyślnie 10%): chmury płyną z prędkością spadania Pozycji lidera
(`FALL_KMH` w `src/scene/sky.js`), spowolnioną dla czytelności. Przesunięcie chmur liczy się
z czasu playera — pauza stoi, przewijanie cofa, eksport wideo nagrywa Niebo tak samo jak Tunel.
W Niebie nie ma komory: Szyba, Linie i ujęcia sędziowskie są wyłączone. Wybór pamięta
przeglądarka (`tunnel.scenery`). Spec: `docs/superpowers/specs/2026-10-07-sceneria-niebo-hala-design.md`.
```

- [ ] **Step 3: `docs/plan.md`, punkt 3**

Po zdaniu kończącym się „…(gałąź `claude/research-sceneria-awatary`, 2026-10-02).” dopisz:
```markdown
   **Niebo (freefall) zrobione** 2026-10-07 na gałęzi `claude/sceneria-niebo` — spec
   `docs/superpowers/specs/2026-10-07-sceneria-niebo-hala-design.md`; hala tunelu w drugim PR,
   samolot i spadochron w następnym etapie.
```

- [ ] **Step 4: `docs/handoff.md` — nowa sekcja na górze (pod nagłówkiem pliku)**

```markdown
## Sesja 2026-10-07: Sceneria Niebo — gałąź `claude/sceneria-niebo` (PR A z dwóch)

**Stan:** zrobione na gałęzi, NIE scalone. PR z base `main` (bez stosu). Lokalnie zielone:
front <N> testów, eslint, build, e2e <N>/<N> (wpisz liczby z ostatnich uruchomień).
Spec: `docs/superpowers/specs/2026-10-07-sceneria-niebo-hala-design.md` · plan:
`docs/superpowers/plans/2026-10-07-sceneria-niebo-hala.md`.

**Zrobione:** `src/scene/sky.js` (presety, `FALL_KMH`, droga spadania z czasu playera, chmury
z ziarna); `Scenery` → `TunnelScenery` / leniwe `SkyScenery` (niebo, mgła, `far` 1000 na czas
Nieba, ziemia, chmury); przełącznik, preset i Tempo na listwie Kamera; telefon lżej (chmury
×0,4, `dpr` 1,5).

**Do sprawdzenia przez właściciela:** zrzuty presetów (scratchpad sesji; wnioski wpisz tutaj);
prędkości back 210 i side 240 km/h (założenia); domyślne Tempo 10%; film z Nieba na prawdziwym
GPU; Niebo na prawdziwym telefonie (płynność).

**Następnie:** po scaleniu PR A — PR B „Hala” (Task 6 planu), nowa gałąź z `main`. Potem
samolot i spadochron (osobny spec), postać — osobna rozmowa (notatki w specu, „Poza zakresem”).
```

- [ ] **Step 5: Pełna weryfikacja**

Run: `npm run test:front && npm run lint && npm run build && npm run verify && npm run test:e2e`
Expected: wszystko zielone. Wpisz liczby testów do handoffu (Step 4).

- [ ] **Step 6: Commit, push, PR A**

```bash
git add README.md docs/plan.md docs/handoff.md
git commit -m "Sceneria Niebo: README, plan i handoff

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
git push -u origin claude/sceneria-niebo
gh pr create --base main --head claude/sceneria-niebo \
  --title "Sceneria: Niebo (freefall) — przełącznik Tunel · Niebo, 3 presety, chmury z czasu playera" \
  --body "$(cat <<'EOF'
Spec: docs/superpowers/specs/2026-10-07-sceneria-niebo-hala-design.md · plan: docs/superpowers/plans/2026-10-07-sceneria-niebo-hala.md (Taski 1–5).

- Przełącznik Tunel · Niebo, wybór nieba (Południe / Zachód słońca / Pochmurno) i Tempo na listwie Kamera; wybór pamiętany w przeglądarce.
- Niebo: drei <Sky>, mgła, ziemia i chmury z tekstur rysowanych w kodzie (0 plików), ładowane leniwie.
- Chmury płyną z prędkością spadania Pozycji lidera × Tempo, liczoną z czasu playera — pauza stoi, przewijanie cofa, eksport nagrywa Niebo.
- Telefon: chmury ×0,4, dpr 1,5. Bez nowych zależności, bez migracji.

Do sprawdzenia: zrzuty presetów, prędkości back/side (założenia), film na prawdziwym GPU, telefon.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
EOF
)"
gh pr checks --watch
```
Expected: PR z base `main`, CI zielone.

---

## PR B — Hala

### Task 6: Hala wokół komory

**Files:**
- Modify: `src/scene/dimensions.js` (nowa stała `HALL` na końcu pliku)
- Create: `src/scene/dimensions.test.mjs`, `src/scene/Hall.jsx`
- Modify: `src/scene/TunnelScenery.jsx`, `e2e/scenery.spec.js`, `docs/plan.md`, `docs/handoff.md`

**Interfaces:**
- Consumes: `CHAMBER`, `DOOR` (`dimensions.js`); `TunnelScenery` (Task 2).
- Produces: `HALL` (`dimensions.js`), `<Hall />`.

- [ ] **Step 0: Gałąź z `main` po scaleniu PR A**

```bash
gh pr list --state merged --head claude/sceneria-niebo --json number --jq length   # musi być 1
git fetch && git switch -c claude/sceneria-hala origin/main
```

- [ ] **Step 1: Test geometrii, który padnie**

`src/scene/dimensions.test.mjs`:
```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { CHAMBER, HALL } from './dimensions.js';

// Kamera Swobodna stoi 10 m od osi (`VIEWS.free` w CameraRig.jsx), Przód/Bok 6 m.
const FREE_CAMERA = 10;
const FRONT_CAMERA = 6;

test('hala: ściany za kamerą Swobodną, balustrada za ujęciami Przód/Bok i przed Swobodną', () => {
  const apothem = HALL.radius * Math.cos(Math.PI / HALL.sides);
  assert.ok(apothem > FREE_CAMERA + 2, `apotema ${apothem.toFixed(2)} m`);
  assert.ok(HALL.rail.radius > FRONT_CAMERA + 1 && HALL.rail.radius < FREE_CAMERA - 1);
  assert.ok(HALL.rail.radius > CHAMBER.radius + 3);
  assert.ok(HALL.panelY + HALL.panelH / 2 < HALL.height);
  assert.ok(HALL.rail.gap > 0 && HALL.rail.gap < Math.PI / 2);
});
```
Run: `node --test src/scene/dimensions.test.mjs`
Expected: FAIL — `HALL` nie istnieje.

- [ ] **Step 2: `HALL` w `src/scene/dimensions.js`**

Na końcu pliku:
```js
/**
 * Hala wokół komory (sceneria „Tunel”, spec 2026-10-07, D9) — generyczna, bez odwzorowania
 * konkretnego tunelu. Ośmiokąt: apotema 12,9 m stoi za kamerą Swobodną (10 m), balustrada
 * strefy widzów między ujęciami Przód/Bok (6 m) a Swobodną. Kąty w radianach.
 */
export const HALL = {
  sides: 8,
  radius: 14,
  height: 9,
  panelY: 6,
  panelW: 2.4,
  panelH: 0.5,
  entry: { depth: 2.2, width: 2.4 },
  rail: { radius: 7.5, height: 0.95, gap: 0.5, posts: 24 },
  colors: { floor: '#1d1a18', wall: '#141210', panel: '#f2efe8', rail: '#6b6f73', entry: '#2a2522' },
};
```

Run: `node --test src/scene/dimensions.test.mjs` → PASS.

- [ ] **Step 3: e2e, który padnie**

W `e2e/scenery.spec.js`, w `test.describe('sceneria', …)`:
```js
  test('hala: wszystkie ujęcia Tunelu bez błędów, tło nad halą zostaje ciemne', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    for (const view of ['Swobodna', 'Przód', 'Bok', 'Góra']) {
      await page.getByRole('radio', { name: view }).click();
      await expect(page.getByRole('radio', { name: view })).toBeChecked();
    }
    await page.getByRole('radio', { name: 'Swobodna' }).click();
    await expect.poll(() => lum(page)).toBeLessThan(50);
    expect(errors).toEqual([]);
  });
```
Ten scenariusz to strażnik, nie RED: przechodzi przed halą i ma przechodzić po niej (żadnych
błędów w ujęciach, tło nad halą ciemne — panele świetlne nie mogą wejść w pas pomiaru). RED dla
tego taska daje test geometrii ze Stepu 1; wygląd hali sprawdzają zrzuty w Stepie 6.

- [ ] **Step 4: `src/scene/Hall.jsx`**

```jsx
import { useMemo } from 'react';
import * as THREE from 'three';
import { CHAMBER, DOOR, HALL } from './dimensions.js';

/** Kąt biegunowy (x = cos, z = sin) → obrót płaszczyzny, której przód (+Z) patrzy na oś komory. */
const facingCentre = (a) => Math.atan2(-Math.cos(a), -Math.sin(a));

/**
 * Hala wokół komory (D9): podłoga, ośmiokątne ściany z panelami świetlnymi, strefa wejścia
 * przy drzwiach i balustrada widzów. Same prymitywy, kilkanaście meshy — telefon bez zmian.
 */
export function Hall() {
  const apothem = HALL.radius * Math.cos(Math.PI / HALL.sides);
  // Środki ścian: `cylinderGeometry` stawia narożniki co 45° od +Z, `circleGeometry` od +X —
  // dla ośmiokąta to te same kąty, środki ścian wypadają pomiędzy.
  const panels = useMemo(
    () => Array.from({ length: HALL.sides }, (_, k) => ((k + 0.5) / HALL.sides) * Math.PI * 2),
    []
  );
  const { radius: railR, height: railH, gap, posts } = HALL.rail;
  const postAngles = useMemo(() => {
    const step = (Math.PI * 2 - 2 * gap) / (posts - 1);
    return Array.from({ length: posts }, (_, k) => DOOR.angle + gap + k * step);
  }, [gap, posts]);

  return (
    <group>
      {/* Podłoga 1 cm pod siatką — bez walki o ten sam poziom (z-fighting) z siatką komory. */}
      <mesh rotation-x={-Math.PI / 2} position-y={-0.01} receiveShadow>
        <circleGeometry args={[HALL.radius, HALL.sides]} />
        <meshStandardMaterial color={HALL.colors.floor} roughness={0.85} />
      </mesh>

      {/* Ściany widać tylko od środka (BackSide): kamera odjechana za ścianę (do 20 m) widzi
          wnętrze hali, a nie mur. */}
      <mesh position-y={HALL.height / 2}>
        <cylinderGeometry args={[HALL.radius, HALL.radius, HALL.height, HALL.sides, 1, true]} />
        <meshStandardMaterial color={HALL.colors.wall} roughness={0.9} side={THREE.BackSide} />
      </mesh>

      {panels.map((a) => (
        <mesh
          key={a}
          position={[Math.cos(a) * (apothem - 0.05), HALL.panelY, Math.sin(a) * (apothem - 0.05)]}
          rotation-y={facingCentre(a)}
        >
          <planeGeometry args={[HALL.panelW, HALL.panelH]} />
          <meshBasicMaterial color={HALL.colors.panel} />
        </mesh>
      ))}

      {/* Strefa wejścia przy drzwiach — ten sam obrót co `Door` w Chamber.jsx. */}
      <group rotation-y={-DOOR.angle}>
        <mesh
          rotation-x={-Math.PI / 2}
          position={[CHAMBER.radius + HALL.entry.depth / 2 + 0.05, 0.002, 0]}
          receiveShadow
        >
          <planeGeometry args={[HALL.entry.depth, HALL.entry.width]} />
          <meshStandardMaterial color={HALL.colors.entry} roughness={0.8} />
        </mesh>
      </group>

      {/* Balustrada widzów: słupki i poręcz po łuku, z przerwą `gap` po obu stronach drzwi. */}
      {postAngles.map((a) => (
        <mesh key={a} position={[Math.cos(a) * railR, railH / 2, Math.sin(a) * railR]}>
          <cylinderGeometry args={[0.025, 0.025, railH, 6]} />
          <meshStandardMaterial color={HALL.colors.rail} metalness={0.6} roughness={0.4} />
        </mesh>
      ))}
      {/*
        Łuk torusa leży w XY od +X; obrót X −90° kładzie go w XZ z kątem biegunowym −t, a obrót
        grupy o (gap − DOOR.angle) zaczyna go przy pierwszym słupku za drzwiami.
      */}
      <group rotation-y={gap - DOOR.angle}>
        <mesh rotation-x={-Math.PI / 2} position-y={railH}>
          <torusGeometry args={[railR, 0.03, 6, 96, Math.PI * 2 - 2 * gap]} />
          <meshStandardMaterial color={HALL.colors.rail} metalness={0.6} roughness={0.4} />
        </mesh>
      </group>
    </group>
  );
}
```

Uwaga do sprawdzenia na zrzucie (Step 6): łuk poręczy biegnie od kąta `DOOR.angle + gap`
w stronę MALEJĄCYCH kątów biegunowych, a słupki — rosnących. Jeśli poręcz i słupki się
rozjeżdżają, zamień generację słupków na `DOOR.angle - gap - k * step` (ta sama długość łuku,
przeciwny kierunek) — oba warianty zostawiają przerwę przy drzwiach.

- [ ] **Step 5: `TunnelScenery.jsx` — dołóż halę**

Import `import { Hall } from './Hall.jsx';`, a w JSX po `<Chamber … />`:
```jsx
      <Hall />
```

- [ ] **Step 6: Uruchom, obejrzyj, popraw**

Run: `npx playwright test e2e/scenery.spec.js && npm run test:front && npm run lint`
Expected: wszystkie scenariusze PASS. Zrzuty Tunelu w Swobodnej, Przód, Bok, Góra przy
1280×720 i 1400×900 (tymczasowy `e2e/zz-shots.spec.js` jak w Tasku 5, po wszystkim
`rm` i `git status --short` czysty): nic nie zasłania komory, balustrada w przedzie kadru
Swobodnej nie zasłania flyera, poręcz zgadza się ze słupkami (uwaga w Stepie 4).

- [ ] **Step 7: Dokumentacja**

`docs/plan.md`, punkt 3 — dopisz do zdania z Taska 5: „Hala tunelu zrobiona 2026-10-<dzień>
(PR B).” (wpisz datę). `docs/handoff.md` — sekcja „Sesja <data>: Sceneria — hala (PR B)” w tym
samym układzie co sekcja z Taska 5 (stan, zrobione, do sprawdzenia: zrzuty hali; następnie:
samolot i spadochron — nowy spec).

- [ ] **Step 8: Pełna weryfikacja, commit, PR B**

```bash
npm run test:front && npm run lint && npm run build && npm run verify && npm run test:e2e
git add src/scene/dimensions.js src/scene/dimensions.test.mjs src/scene/Hall.jsx src/scene/TunnelScenery.jsx \
  e2e/scenery.spec.js docs/plan.md docs/handoff.md
git commit -m "Sceneria: generyczna hala wokół komory — ściany z panelami, strefa wejścia, balustrada

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
git push -u origin claude/sceneria-hala
gh pr create --base main --head claude/sceneria-hala \
  --title "Sceneria: hala wokół komory" \
  --body "$(cat <<'EOF'
Spec: docs/superpowers/specs/2026-10-07-sceneria-niebo-hala-design.md (sekcja 3) · plan: Task 6.

Generyczna hala z prymitywów: podłoga, ośmiokątne ściany (BackSide — za ścianą widać wnętrze), panele świetlne, strefa wejścia przy drzwiach, balustrada widzów z przerwą przy drzwiach. Bez nowych zależności, bez migracji.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
EOF
)"
gh pr checks --watch
```
Expected: PR z base `main`, CI zielone.
