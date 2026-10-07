# Eksport wideo — plan wdrożenia

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Przycisk „Eksport wideo” renderuje to, co gra scena (Tor / Figura / Sekwencja), do pliku
MP4 (H.264, 30 kl./s, 9:16 albo 16:9) — klatka po klatce, równo na każdym sprzęcie, czystym
kadrem, z podglądem kadru przed renderem.

**Architecture:** Na czas renderu `<Canvas frameloop="never">`; `renderVideo` ustawia czas playera
(`seek`) i woła R3F `advance` stałym krokiem 1/30 s, a `CanvasSource` z Mediabunny łapie płótno
zaraz po każdym `advance` i koduje przez WebCodecs do MP4 w pamięci. `ExportFrame` (wewnątrz
`<Canvas>`) trzyma bufor płótna w rozmiarze filmu, dopóki okno eksportu jest otwarte — scena
pokazuje wtedy dokładnie przyszły kadr. Stan eksportu w `App.jsx`, okno w `ExportDialog.jsx`.

**Tech Stack:** React 18, @react-three/fiber 8.18 (`frameloop`, `advance`), three 0.175,
WebCodecs, `mediabunny` 1.61 (nowa zależność, MPL-2.0, ładowana leniwie), `node --test`,
Playwright 1.63.

**Spec:** `docs/superpowers/specs/2026-10-02-eksport-wideo-design.md` (decyzje D1–D14, fakty z
kodu, architektura, testy). Plan cytuje decyzje jako „D<n>”.

**Zalecane wykonanie:** subagent-driven — zadania 3 i 4 dotykają `App.jsx` (1690 linii) i spinają
interfejsy z 1–2 (`exp`, `player.exporting`, `renderVideo`); świeży recenzent na każde zadanie
łapie pomyłki w kolejności commitów Reacta i R3F, których testy jednostkowe nie widzą.

## Global Constraints

- Jedyna nowa zależność: `mediabunny@^1.61.0` w `dependencies`, importowana WYŁĄCZNIE przez
  `import('mediabunny')` w `renderVideo` (osobny chunk, start aplikacji bez zmian).
- Film: MP4, H.264 (`codec: 'avc'`), 30 kl./s (`FPS`), bez dźwięku, `keyFrameInterval: 1`,
  `new Quality('high')`, `Mp4OutputFormat({ fastStart: 'in-memory' })`, `BufferTarget`.
- Formaty: `pion` 1080×1920 „Pion 9:16” (domyślny), `poziom` 1920×1080 „Poziom 16:9”.
- Nazwa pliku: `tunnel-lab-<tor|figura|sekwencja>-<9x16|16x9>-<RRRRMMDD-GGMM>.mp4`.
- Brak H.264 → wyjątek z tekstem „H.264”; okno pokazuje „Eksport nie powiódł się: …”
  w `role="alert"`. Bez zapasowego WebM.
- Czysty kadr (D7): bez Punktów, uchwytów/etykiet waypointów i pierścienia kroku; Szyba i Linie
  jak w scenie; linia toru tylko z przełącznikiem „Linia toru” (domyślnie wyłączony).
- `frameloop` wyłącznie jako prop `<Canvas>` — nigdy imperatywne `setFrameloop` (R3F `configure`
  cofa je przy każdym renderze `Studio`).
- Bez `await` między `advance` a `source.add` (bufor WebGL bez `preserveDrawingBuffer`).
- Telefon (`max-width: 720px`): przycisk eksportu ukryty.
- Teksty UI po polsku; komentarze po polsku, gęstość jak w otoczeniu; odwołania do spec jako „D<n>”.
- Worktree nie ma `node_modules` — najpierw `npm ci`. e2e wymaga backendu i konta (README,
  „Testy E2E”): `npx playwright test e2e/export.spec.js`.
- Bramki przed każdym commitem: `npm run test:front`, `npm run lint`.

## Review Focus

- Zmiana rozmiaru okna przy otwartym oknie eksportu (albo w trakcie renderu) → bufor płótna
  zostaje w rozmiarze filmu (Task 3, e2e „także po zmianie okna”).
- Skróty klawiszowe w trakcie renderu (cyfra zmienia ujęcie, Ctrl+Z) → nic się nie dzieje;
  Esc przerywa render (Task 4, e2e „cyfra w trakcie renderu” i „Esc przerywa”).
- „Renderuj” kliknięte w trakcie odtwarzania → film od początku przebiegu, po eksporcie player
  stoi, a czas wraca tam, gdzie był (Task 2, test „czas playera wraca”; Task 4, e2e „potem pauza”).
- Tempo ≠ 1×, Figura z `dt`, długość spoza siatki 1/30 s → ostatnia klatka to dokładnie koniec,
  bez zdublowanej (Task 1, testy planu klatek).
- Zamknięcie okna po renderze albo po przerwaniu → płótno i proporcja kamery wracają do sceny,
  odtwarzanie znów chodzi (Task 3, e2e „Zamknij przywraca scenę”; Task 4, e2e „Przerwij”).

## Mapa plików

| Plik | Odpowiedzialność | Zadanie |
|---|---|---|
| `src/scene/videoExport.js` (nowy) | `FPS`, `FORMATS`, `frameTimes`, `exportFileName`, `WARMUP_FRAMES`, `KEYFRAME_SECONDS`, `renderVideo` | 1, 2 |
| `src/scene/videoExport.test.mjs` (nowy) | testy planu klatek, nazwy, `renderVideo` na atrapach | 1, 2 |
| `src/scene/ExportFrame.jsx` (nowy) | bufor płótna w rozmiarze filmu + sprzątanie | 3 |
| `src/ui/ExportDialog.jsx` (nowy) | okno: ustawienia (3), render/postęp/wynik (4) | 3, 4 |
| `src/App.jsx` | stan `exp`, `r3f`, propsy `Canvas`/`Scene`, montaż okna | 3 |
| `src/ui/CameraStrip.jsx` | przycisk „Eksport wideo” | 3 |
| `src/ui/useClipPlayer.js`, `src/scene/Scene.jsx`, `src/scene/Flyer.jsx` | ref `exporting`, bezwładność w eksporcie (D10) | 4 |
| `src/styles/tokens.css` | podgląd kadru, okno, osłona | 3, 4 |
| `e2e/export.spec.js` (nowy) | podgląd i telefon (3), render i przerwanie (4) | 3, 4 |
| `package.json`, `package-lock.json` | `mediabunny` | 2 |
| `README.md`, `docs/handoff.md`, `docs/plan.md` | opis, przekazanie, status punktu 4 | 5 |

---

### Task 1 [proste]: Plan klatek, formaty i nazwa pliku

**Files:**
- Create: `src/scene/videoExport.js`, `src/scene/videoExport.test.mjs`

**Interfaces:**
- Produces: `FPS = 30`; `FORMATS: { pion: {label, tag, width, height}, poziom: {…} }`;
  `frameTimes({ start, duration, speed = 1, fps = FPS }) → number[]`;
  `exportFileName(kind: 'tor'|'figura'|'sekwencja', format: 'pion'|'poziom', date = new Date()) → string`.

- [ ] **Step 1: Testy (padną — brak modułu)** — `src/scene/videoExport.test.mjs`:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { FPS, frameTimes, exportFileName } from './videoExport.js';

test('plan klatek: od startu do końca, stały krok 1/30 s', () => {
  const t = frameTimes({ start: 0, duration: 1 });
  assert.equal(t.length, 31);
  assert.equal(t[0], 0);
  assert.equal(t[30], 1);
  for (let k = 1; k < t.length; k++) assert.ok(Math.abs(t[k] - t[k - 1] - 1 / FPS) < 1e-12);
});

test('plan klatek: Figura z dt startuje później — pierwsza = start, ostatnia = koniec', () => {
  const t = frameTimes({ start: 0.5, duration: 4.8 });
  assert.equal(t.length, 145);
  assert.equal(t[0], 0.5);
  assert.equal(t.at(-1), 5.3);
});

test('plan klatek: tempo 0,5× podwaja liczbę klatek (film dwa razy dłuższy)', () => {
  const t = frameTimes({ start: 0, duration: 1, speed: 0.5 });
  assert.equal(t.length, 61);
  assert.equal(t[1], 1 / 60);
  assert.equal(t.at(-1), 1);
});

test('plan klatek: długość spoza siatki domyka się klatką końcową, bez dubla', () => {
  const t = frameTimes({ start: 0, duration: 1.01 });
  assert.equal(t.length, 32);
  assert.equal(t.at(-2), 1);
  assert.equal(t.at(-1), 1.01);
  // 8,3 s / (1/30) = 249,00000000000003 — bez epsilonu byłoby 251 klatek z dwiema na końcu.
  const u = frameTimes({ start: 0, duration: 8.3 });
  assert.equal(u.length, 250);
  assert.notEqual(u.at(-1), u.at(-2));
});

test('plan klatek: nic się nie rusza albo tempo 0 → pusty plan', () => {
  assert.deepEqual(frameTimes({ start: 0, duration: 0 }), []);
  assert.deepEqual(frameTimes({ start: 0, duration: 2, speed: 0 }), []);
});

test('nazwa pliku: rodzaj, format, data z zerami wiodącymi', () => {
  const at = new Date(2026, 9, 2, 14, 5);
  assert.equal(exportFileName('sekwencja', 'pion', at), 'tunnel-lab-sekwencja-9x16-20261002-1405.mp4');
  assert.equal(exportFileName('tor', 'poziom', new Date(2026, 0, 9, 7, 3)), 'tunnel-lab-tor-16x9-20260109-0703.mp4');
});
```

- [ ] **Step 2: Uruchom — ma paść**

Run: `node --test src/scene/videoExport.test.mjs`
Expected: FAIL — `Cannot find module '…/videoExport.js'`.

- [ ] **Step 3: Implementacja** — `src/scene/videoExport.js`:

```js
/**
 * Eksport wideo — formaty, plan klatek, nazwa pliku i render (spec
 * `docs/superpowers/specs/2026-10-02-eksport-wideo-design.md`). Bez importów przeglądarkowych
 * na górze pliku: `node --test` ładuje ten moduł bez DOM, a Mediabunny przychodzi dopiero
 * przez `import()` w `renderVideo`.
 */

/** Klatki na sekundę filmu (D3). Stała, nie wybór — 60 kl./s to zmiana tutaj. */
export const FPS = 30;

/** Formaty filmu (D4). `tag` idzie do nazwy pliku; 4:5 albo 1:1 to kolejny wiersz. */
export const FORMATS = {
  pion: { label: 'Pion 9:16', tag: '9x16', width: 1080, height: 1920 },
  poziom: { label: 'Poziom 16:9', tag: '16x9', width: 1920, height: 1080 },
};

/**
 * Czas sceny dla każdej klatki filmu (D5): od `start` do `start + duration`, krok `speed / fps`,
 * ostatnia klatka dokładnie na końcu. Epsilon zjada błąd zmiennoprzecinkowy — 8,3 s / (1/30) to
 * 249,00000000000003 i bez niego koniec dostawałby zdublowaną klatkę.
 */
export function frameTimes({ start, duration, speed = 1, fps = FPS }) {
  if (!(duration > 0) || !(speed > 0)) return [];
  const step = speed / fps;
  const count = Math.ceil(duration / step - 1e-9) + 1;
  return Array.from({ length: count }, (_, k) => start + Math.min(k * step, duration));
}

/** `tunnel-lab-<rodzaj>-<format>-<RRRRMMDD-GGMM>.mp4` (D11); czas lokalny, bo czyta go człowiek. */
export function exportFileName(kind, format, date = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  const day = `${date.getFullYear()}${p(date.getMonth() + 1)}${p(date.getDate())}`;
  return `tunnel-lab-${kind}-${FORMATS[format].tag}-${day}-${p(date.getHours())}${p(date.getMinutes())}.mp4`;
}
```

- [ ] **Step 4: Uruchom — ma przejść**

Run: `node --test src/scene/videoExport.test.mjs && npm run lint`
Expected: 6 testów PASS, lint bez błędów.

- [ ] **Step 5: Commit**

```bash
git add src/scene/videoExport.js src/scene/videoExport.test.mjs
git commit -m "Eksport wideo: plan klatek, formaty i nazwa pliku"
```

---

### Task 2 [złożone]: Mediabunny i `renderVideo` — krokowanie sceny, kodowanie, sprzątanie

**Files:**
- Modify: `package.json`, `package-lock.json` (`mediabunny`)
- Modify: `src/scene/videoExport.js` (dopisać na końcu), `src/scene/videoExport.test.mjs`

**Interfaces:**
- Consumes: `FPS`, `FORMATS` (Task 1).
- Produces: `WARMUP_FRAMES = 30`, `KEYFRAME_SECONDS = 1`,
  `renderVideo({ three, player, times, format, signal, onProgress?, media? }) → Promise<Blob|null>`:
  - `three: () => R3FState` (wystarczy `{ gl: { domElement }, advance(ts) }`),
  - `player: { time: {current:number}, exporting: {current:boolean}, seek(t) }`,
  - `times: number[]` z `frameTimes`, `format: FORMATS[key]`, `signal: AbortSignal`,
  - `onProgress(k, n)` po każdej zakodowanej klatce, `media` = `() => import('mediabunny')`
    (podmieniane w testach),
  - zwraca Blob `video/mp4`, `null` po przerwaniu; brak H.264 → `Error` z „H.264”.
  - Task 4 dokłada `player.exporting` do `useClipPlayer` — tu tylko się go ustawia.

- [ ] **Step 1: Zależność**

Run: `npm install mediabunny@^1.61.0`
Potem: `node -p "require('./node_modules/mediabunny/package.json').license"` → `MPL-2.0`, oraz

```bash
node -e "import('mediabunny').then((m) => console.log(['Output','Mp4OutputFormat','BufferTarget','CanvasSource','Quality','canEncodeVideo'].map((k) => k + ':' + typeof m[k]).join(' ')))"
```

Expected: wszystkie sześć `function`. (API sprawdzone na 1.61.0 przy pisaniu spec; jeśli npm
dał nowszą wersję i któryś eksport zniknął — zatrzymaj się i zapisz to w handoffie, nie zgaduj.)

- [ ] **Step 2: Testy na atrapach (padną — brak `renderVideo`)** — w
  `src/scene/videoExport.test.mjs` zamień import na:

```js
import {
  FPS,
  FORMATS,
  WARMUP_FRAMES,
  frameTimes,
  exportFileName,
  renderVideo,
} from './videoExport.js';
```

i dopisz na końcu pliku:

```js
/**
 * Atrapy R3F, playera i Mediabunny. `log` zapisuje kolejność: seek → advance → add, a `add`
 * zapamiętuje znacznik ostatniego `advance` — klatka musi być złapana zaraz po swoim rysowaniu.
 */
function rig({ encodable = true, failAt = -1, abortAt = -1 } = {}) {
  const log = [];
  const out = { cancelled: false, finalized: false };
  let lastAdvance = null;
  const canvas = { width: 1920, height: 1080 };
  const three = () => ({
    gl: { domElement: canvas },
    advance: (ts) => {
      lastAdvance = ts;
      log.push(['advance', ts]);
    },
  });
  const player = {
    time: { current: 7 },
    exporting: { current: false },
    seek(t) {
      this.time.current = t;
      log.push(['seek', t, this.exporting.current]);
    },
  };
  const ctrl = new AbortController();
  let adds = 0;
  class Output {
    constructor({ target }) {
      this.target = target;
    }
    addVideoTrack(_source, meta) {
      out.meta = meta;
    }
    async start() {}
    async finalize() {
      out.finalized = true;
      this.target.buffer = new Uint8Array([0, 0, 0, 8, 0x66, 0x74, 0x79, 0x70]).buffer;
    }
    async cancel() {
      out.cancelled = true;
    }
  }
  class CanvasSource {
    constructor(c, config) {
      out.canvas = c;
      out.config = config;
    }
    async add(ts, duration) {
      log.push(['add', ts, duration, lastAdvance]);
      const k = adds++;
      if (k === failAt) throw new Error('koder padł');
      if (k === abortAt) ctrl.abort();
    }
  }
  const media = async () => ({
    Output,
    Mp4OutputFormat: class {},
    BufferTarget: class {},
    CanvasSource,
    Quality: class {
      constructor(level) {
        this.level = level;
      }
    },
    canEncodeVideo: async () => encodable,
  });
  const run = (times) =>
    renderVideo({ three, player, times, format: FORMATS.poziom, signal: ctrl.signal, media });
  return { log, out, player, canvas, run };
}

test('render: rozgrzewka na starcie, potem seek → advance → add w każdej klatce', async () => {
  const r = rig();
  const blob = await r.run([0, 0.5, 1]);
  assert.equal(blob.type, 'video/mp4');
  assert.equal(blob.size, 8);

  const seeks = r.log.filter((e) => e[0] === 'seek');
  assert.deepEqual(
    seeks.slice(0, -1).map((e) => e[1]),
    [...Array(WARMUP_FRAMES).fill(0), 0, 0.5, 1]
  );
  assert.ok(seeks.slice(0, -1).every((e) => e[2] === true), 'w trakcie renderu exporting = true');

  const advances = r.log.filter((e) => e[0] === 'advance').map((e) => e[1]);
  assert.equal(advances.length, WARMUP_FRAMES + 3);
  advances.forEach((ts, i) => assert.ok(Math.abs(ts - (i + 1) / FPS) < 1e-12, 'stały krok zegara R3F'));

  const adds = r.log.filter((e) => e[0] === 'add');
  assert.deepEqual(adds.map((e) => e[1]), [0, 1 / FPS, 2 / FPS]);
  assert.ok(adds.every((e) => e[2] === 1 / FPS));
  // `add` widzi `advance` tej samej klatki — nic nie wcisnęło się między rysowanie a chwyt.
  adds.forEach((e, k) => assert.equal(e[3], advances[WARMUP_FRAMES + k]));

  assert.equal(r.out.canvas, r.canvas);
  assert.equal(r.out.config.codec, 'avc');
  assert.equal(r.out.config.keyFrameInterval, 1);
  assert.equal(r.out.meta.frameRate, FPS);
  assert.equal(r.player.exporting.current, false);
  assert.equal(r.player.time.current, 7, 'czas playera wraca tam, gdzie był');
});

test('render: przerwanie → cancel, null, czas wraca', async () => {
  const r = rig({ abortAt: 1 });
  assert.equal(await r.run([0, 0.5, 1, 1.5]), null);
  assert.equal(r.out.cancelled, true);
  assert.equal(r.out.finalized, false);
  assert.equal(r.log.filter((e) => e[0] === 'add').length, 2);
  assert.equal(r.player.time.current, 7);
  assert.equal(r.player.exporting.current, false);
});

test('render: błąd kodera → cancel, wyjątek dalej, czas wraca', async () => {
  const r = rig({ failAt: 1 });
  await assert.rejects(r.run([0, 0.5, 1]), /koder padł/);
  assert.equal(r.out.cancelled, true);
  assert.equal(r.player.time.current, 7);
  assert.equal(r.player.exporting.current, false);
});

test('render: przeglądarka bez H.264 → komunikat, scena nietknięta', async () => {
  const r = rig({ encodable: false });
  await assert.rejects(r.run([0, 1]), /H\.264/);
  assert.equal(r.log.length, 0);
  assert.equal(r.player.exporting.current, false);
});
```

- [ ] **Step 3: Uruchom — ma paść**

Run: `node --test src/scene/videoExport.test.mjs`
Expected: FAIL — `does not provide an export named 'WARMUP_FRAMES'` (albo `renderVideo`).

- [ ] **Step 4: Implementacja** — dopisz na końcu `src/scene/videoExport.js`:

```js
/** Rozgrzewka przed pierwszą klatką (D9): 1 s — kamera dojeżdża do ujęcia, bezwładność siada. */
export const WARMUP_FRAMES = FPS;

/** Klatka kluczowa co sekundę (D3) — przewijanie w programie do montażu. */
export const KEYFRAME_SECONDS = 1;

/**
 * Render przebiegu do MP4 (D1–D3). `three` to `state.get` z R3F (`Canvas onCreated`), `player`
 * to stabilne kawałki `useClipPlayer` ({ time, exporting, seek }), `times` z `frameTimes`.
 * Płótno ma już rozmiar filmu (`ExportFrame`), a `<Canvas>` stoi na `frameloop="never"` —
 * tu tylko krokujemy scenę i kodujemy. Zwraca Blob MP4 albo `null` po przerwaniu.
 *
 * Bez `await` między `advance` a `source.add`: `add` robi `VideoFrame` z płótna synchronicznie,
 * a bufor WebGL (bez `preserveDrawingBuffer`) jest ważny tylko do końca bieżącego zadania.
 */
export async function renderVideo({
  three,
  player,
  times,
  format,
  signal,
  onProgress = () => {},
  media = () => import('mediabunny'),
}) {
  const { Output, Mp4OutputFormat, BufferTarget, CanvasSource, Quality, canEncodeVideo } = await media();
  const quality = new Quality('high');
  const { width, height } = format;
  if (!(await canEncodeVideo('avc', { width, height, quality, frameRate: FPS }))) {
    throw new Error('ta przeglądarka nie koduje H.264 — eksport działa w Chrome i Edge na desktopie.');
  }

  const output = new Output({
    format: new Mp4OutputFormat({ fastStart: 'in-memory' }),
    target: new BufferTarget(),
  });
  const source = new CanvasSource(three().gl.domElement, {
    codec: 'avc',
    quality,
    keyFrameInterval: KEYFRAME_SECONDS,
  });
  output.addVideoTrack(source, { frameRate: FPS });
  await output.start();

  const before = player.time.current;
  let tick = 0;
  const step = (t) => {
    player.seek(t);
    three().advance(++tick / FPS);
  };
  player.exporting.current = true;
  try {
    for (let i = 0; i < WARMUP_FRAMES; i++) step(times[0]);
    for (let k = 0; k < times.length; k++) {
      if (signal.aborted) {
        await output.cancel();
        return null;
      }
      step(times[k]);
      await source.add(k / FPS, 1 / FPS);
      onProgress(k + 1, times.length);
    }
    await output.finalize();
    return new Blob([output.target.buffer], { type: 'video/mp4' });
  } catch (e) {
    await output.cancel().catch(() => {});
    throw e;
  } finally {
    player.exporting.current = false;
    player.seek(before);
  }
}
```

- [ ] **Step 5: Uruchom — ma przejść**

Run: `npm run test:front && npm run lint`
Expected: 10 testów w `videoExport.test.mjs` PASS (6 z Task 1 + 4 nowe), reszta frontu bez zmian,
lint czysty.

- [ ] **Step 6: Commit**

```bash
git add package.json package-lock.json src/scene/videoExport.js src/scene/videoExport.test.mjs
git commit -m "Eksport wideo: renderVideo krokuje scenę i koduje MP4 (Mediabunny, leniwie)"
```

---

### Task 3 [złożone]: Podgląd kadru — przycisk, okno (ustawienia), płótno w rozmiarze filmu, czysty kadr

**Files:**
- Create: `src/scene/ExportFrame.jsx`, `src/ui/ExportDialog.jsx` (wersja „ustawienia”),
  `e2e/export.spec.js`
- Modify: `src/App.jsx` (import ~l. 1–70, stan po `useClipPlayer` ~l. 269, po `sceneActive`
  ~l. 892, `cameraProps` ~l. 1371, `.scene-wrap`/`<Canvas>`/`<Scene>` ~l. 1519–1552, po
  `<TrackBar …/>` ~l. 1675), `src/ui/CameraStrip.jsx`, `src/styles/tokens.css` (na końcu)

**Interfaces:**
- Consumes: `FORMATS`, `FPS`, `frameTimes` (Task 1).
- Produces:
  - stan w `Studio`: `exp: null | { format: 'pion'|'poziom', path: boolean, job: null | { times: number[] } }`,
    `setExp`; `r3f: { current: () => R3FState }`; `sceneBounds = clockBounds(sceneFlyers)`;
    `exportKind: 'tor'|'figura'|'sekwencja'`;
  - `<ExportFrame width height />` (wewnątrz `<Canvas>`);
  - `<ExportDialog value={exp} onChange={setExp} three={r3f} player={player} bounds={sceneBounds} kind={exportKind} />`
    — Task 4 rozszerza je o render, nie zmienia propsów;
  - `cameraProps.onExport()`, `cameraProps.canExport: boolean`.

- [ ] **Step 1: e2e (padnie — brak przycisku)** — `e2e/export.spec.js`:

```js
/*
 * Eksport wideo (spec 2026-10-02-eksport-wideo-design.md): podgląd kadru, powrót sceny po
 * zamknięciu, telefon bez eksportu. Render i plik — `eksport wideo — render` niżej (Task 4).
 */
import { test, expect } from '@playwright/test';
import { openStudio } from './helpers.js';

/** Bufor płótna sceny i jego rozmiar w CSS — podgląd kadru zmienia pierwsze, nigdy drugie. */
const canvasOf = (page) =>
  page
    .locator('.scene-wrap canvas')
    .evaluate((c) => ({ w: c.width, h: c.height, cw: c.clientWidth, ch: c.clientHeight }));
const bufferSize = async (page) => {
  const c = await canvasOf(page);
  return `${c.w}x${c.h}`;
};
/** Po zamknięciu bufor znów odpowiada elementowi (Playwright: DPR 1; ±1 px na zaokrąglenie R3F). */
const restored = async (page) => {
  const c = await canvasOf(page);
  return Math.abs(c.w - c.cw) <= 1 && Math.abs(c.h - c.ch) <= 1;
};

test.describe('eksport wideo — podgląd kadru', () => {
  test.beforeEach(async ({ page }) => {
    await openStudio(page);
  });

  test('jeden waypoint: przycisk nieaktywny; drugi waypoint go włącza', async ({ page }) => {
    const button = page.getByRole('button', { name: 'Eksport wideo' });
    await expect(button).toBeDisabled();
    await page.getByRole('button', { name: 'Dodaj waypoint' }).click();
    await expect(button).toBeEnabled();
  });

  test('otwarte okno: bufor płótna w rozmiarze filmu, także po zmianie okna; Zamknij przywraca scenę', async ({ page }) => {
    await page.getByRole('button', { name: 'Dodaj waypoint' }).click();
    await page.getByRole('button', { name: 'Eksport wideo' }).click();
    const dialog = page.getByRole('dialog', { name: 'Eksport wideo' });
    await expect(dialog.getByRole('radio', { name: /Pion/ })).toBeChecked();
    await expect.poll(() => bufferSize(page)).toBe('1080x1920');

    await dialog.getByRole('radio', { name: /Poziom/ }).click();
    await expect.poll(() => bufferSize(page)).toBe('1920x1080');

    // Review Focus: R3F przy zmianie okna ustawia płótno po swojemu — kadr filmu ma wrócić.
    await page.setViewportSize({ width: 1100, height: 700 });
    await expect.poll(() => bufferSize(page)).toBe('1920x1080');

    await dialog.getByRole('button', { name: 'Zamknij' }).click();
    await expect(dialog).toHaveCount(0);
    await expect.poll(() => restored(page)).toBe(true);
  });
});

test.describe('eksport wideo — telefon', () => {
  test.use({ viewport: { width: 400, height: 850 } });

  test('listwa Kamera bez przycisku eksportu (D12)', async ({ page }) => {
    await openStudio(page);
    await expect(page.getByRole('radiogroup', { name: 'Ujęcia kamery' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Eksport wideo' })).toBeHidden();
  });
});
```

- [ ] **Step 2: Uruchom — ma paść**

Run: `npx playwright test e2e/export.spec.js`
Expected: FAIL — nie ma przycisku „Eksport wideo” (test telefonu przechodzi już teraz — to jego
kontrola negatywna; po zmianie ma dalej przechodzić).

- [ ] **Step 3: `src/scene/ExportFrame.jsx`**

```jsx
import { useEffect } from 'react';
import { useFrame, useThree } from '@react-three/fiber';

/**
 * Płótno w rozmiarze filmu, dopóki okno eksportu jest otwarte (spec eksport-wideo, D8).
 *
 * Bufor rysowania dostaje wymiar filmu, CSS zostaje — `object-fit: contain` na
 * `.scene-wrap--export canvas` pokazuje kadr z pasami, czyli dokładnie przyszły film.
 * Sprawdzane CO KLATKĘ, bo R3F przy zmianie okna sam ustawia płótno z powrotem; priorytet −3,
 * żeby zdążyć przed `CameraRig` (−2) i `OrbitControls` (−1). Ujemny, bo dodatni odebrałby R3F
 * automatyczne rysowanie. Odmontowanie oddaje rozmiar i proporcję z BIEŻĄCEGO stanu R3F.
 */
export function ExportFrame({ width, height }) {
  const get = useThree((s) => s.get);

  useFrame(({ gl, camera }) => {
    if (gl.domElement.width === width && gl.domElement.height === height) return;
    gl.setPixelRatio(1);
    gl.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }, -3);

  useEffect(
    () => () => {
      const { gl, camera, size, viewport } = get();
      gl.setPixelRatio(viewport.dpr);
      gl.setSize(size.width, size.height, false);
      camera.aspect = size.width / size.height;
      camera.updateProjectionMatrix();
    },
    [get]
  );

  return null;
}
```

- [ ] **Step 4: `src/ui/ExportDialog.jsx` — wersja „ustawienia”** (Task 4 zastąpi plik pełną wersją):

```jsx
import { useMemo } from 'react';
import { FORMATS, FPS, frameTimes } from '../scene/videoExport.js';

const KIND_LABEL = { tor: 'Tor', figura: 'Figura', sekwencja: 'Sekwencja' };
const seconds = (x) => x.toFixed(1).replace('.', ',');

/**
 * Okno „Eksport wideo” (spec `2026-10-02-eksport-wideo-design.md`, D7, D8, D11) — ustawienia.
 * Nie-modalne: przy otwartym oknie można dalej kręcić kamerą, zmieniać ujęcie i Warstwy, a scena
 * pokazuje kadr filmu (`ExportFrame`). Stan (`value`) mieszka w `App`, bo czyta go też `<Canvas>`.
 */
export function ExportDialog({ value, onChange, player, bounds, kind }) {
  const { speed } = player;
  const times = useMemo(
    () => frameTimes({ start: bounds.start, duration: bounds.duration, speed }),
    [bounds.start, bounds.duration, speed]
  );
  const format = FORMATS[value.format];
  const patch = (p) => onChange((v) => ({ ...v, ...p }));
  const close = () => onChange(null);

  return (
    <dialog
      open
      className="export"
      aria-labelledby="export-title"
      onKeyDown={(e) => {
        if (e.key === 'Escape') close();
      }}
    >
      <p className="export__title" id="export-title">
        Eksport wideo
      </p>

      <div className="camrail export__formats" role="radiogroup" aria-label="Format filmu">
        {Object.entries(FORMATS).map(([key, f]) => (
          <button
            key={key}
            type="button"
            role="radio"
            aria-checked={key === value.format}
            className="camrail__key"
            onClick={() => patch({ format: key })}
          >
            {f.label}
          </button>
        ))}
      </div>

      <label className="export__check">
        <input type="checkbox" checked={value.path} onChange={(e) => patch({ path: e.target.checked })} />
        Linia toru
      </label>

      <p className="export__info">
        {KIND_LABEL[kind]} · {seconds(times.length / FPS)} s{speed !== 1 && ` (tempo ${speed.toFixed(2)}×)`} ·{' '}
        {format.width}×{format.height} · {FPS} kl./s · MP4 (H.264), bez dźwięku. Kadr jak w scenie teraz —
        kamerę i warstwy możesz jeszcze zmienić.
      </p>

      <div className="export__actions">
        <button type="button" className="btn" onClick={close}>
          Zamknij
        </button>
      </div>
    </dialog>
  );
}
```

- [ ] **Step 5: `src/ui/CameraStrip.jsx`** — w sygnaturze dopisz `onExport` i `canExport` (po
  `onPathToggle`), a za zamknięciem `<div className="camlayers" …>…</div>` (przed `{judge &&
  rulesOpen && …}`) wstaw:

```jsx
      {/* Eksport wideo (spec 2026-10-02, D11): na listwie Kamera, bo film to kadr tej kamery —
          a listwa jest widoczna zawsze, także przy zwiniętym pasku. Telefon: ukryty w CSS (D12). */}
      <button
        type="button"
        className="camlayers__btn camexport"
        onClick={onExport}
        disabled={!canExport}
        title={canExport ? 'Render przebiegu do pliku MP4' : 'Potrzebny ruch: drugi waypoint albo krok Sekwencji'}
      >
        Eksport wideo
      </button>
```

- [ ] **Step 6: `src/App.jsx`**

Importy (obok istniejących):

```js
import { ExportFrame } from './scene/ExportFrame.jsx';
import { ExportDialog } from './ui/ExportDialog.jsx';
import { FORMATS } from './scene/videoExport.js';
```

Zaraz po `const player = useClipPlayer();`:

```js
  // Eksport wideo (spec 2026-10-02): null = okno zamknięte; `job` ≠ null = trwa render (D1).
  const [exp, setExp] = useState(null);
  // `state.get` z R3F — eksport krokuje scenę i czyta płótno spoza <Canvas>.
  const r3f = useRef(null);
```

Zaraz po `const sceneActive = …;`:

```js
  // Granice tego, co scena GRA (Tor, Figura z dt, Sekwencja) — to samo nagrywa eksport (D5).
  const sceneBounds = clockBounds(sceneFlyers);
  const exportKind = inSequence ? 'sekwencja' : sceneFlyers.length > 1 ? 'figura' : 'tor';
```

W `cameraProps` dopisz:

```js
    onExport: () => setExp({ format: 'pion', path: false, job: null }),
    canExport: sceneBounds.duration > 0 && !exp,
```

`.scene-wrap` i `<Canvas>` — zamień otwarcie diva i dopisz propsy/dziecko:

```jsx
        <div className={exp ? 'scene-wrap scene-wrap--export' : 'scene-wrap'}>
          <Breadcrumbs items={crumbs} flyers={crumbFlyers} />
          <Canvas
            shadows
            // Sufit na 2 — na telefonach z DPR 3 render byłby 2,25x droższy bez
            // widocznego zysku.
            dpr={[1, 2]}
            // Eksport wideo (D1): w trakcie renderu klatki krokuje `renderVideo` przez `advance`.
            // Prop, nie `setFrameloop` — `Canvas` przy każdym renderze ustawia `frameloop` z propsów.
            frameloop={exp?.job ? 'never' : 'always'}
            onCreated={(state) => {
              r3f.current = state.get;
            }}
            camera={{ position: VIEWS.free.position, fov: DEFAULT_FOV, near: 0.1, far: 100 }}
            gl={{ antialias: true, powerPreference: 'high-performance' }}
          >
```

W `<Scene …>` zmień pięć propsów (czysty kadr, D7 — także w podglądzie, żeby podgląd = film):

```jsx
              pathEditable={!inSequence && !exp}
              onPathPick={inSequence && !exp ? pickSequenceTime : null}
              ring={exp ? null : ring}
              handles={handles && !inSequence && !exp}
              showPath={exp ? exp.path : showPath || inSequence}
```

Pod `<Scene …/>`, przed `</Canvas>`:

```jsx
            {exp && <ExportFrame width={FORMATS[exp.format].width} height={FORMATS[exp.format].height} />}
```

Za `<TrackBar … />`:

```jsx
      {exp && (
        <ExportDialog
          value={exp}
          onChange={setExp}
          three={r3f}
          player={player}
          bounds={sceneBounds}
          kind={exportKind}
        />
      )}
```

- [ ] **Step 7: `src/styles/tokens.css`** — dopisz na końcu:

```css
/* ── Eksport wideo (`ExportDialog.jsx`, spec 2026-10-02) ──────────────── */

/* Podgląd kadru (D8): bufor płótna ma rozmiar filmu, CSS zostaje — `contain` pokazuje kadr
   z pasami w barwie panelu, więc widać, gdzie kończy się film. */
.scene-wrap--export canvas {
  object-fit: contain;
  background: var(--bg-mid);
}

.camexport:disabled {
  opacity: 0.45;
  cursor: default;
}

/* Okno nie-modalne w prawym górnym rogu sceny — nie zasłania środka kadru. */
.export {
  position: fixed;
  inset: 16px 16px auto auto;
  z-index: 51;
  margin: 0;
  width: min(340px, calc(100vw - 32px));
  padding: 16px;
  border: 1px solid color-mix(in srgb, var(--suit) 14%, transparent);
  border-radius: 12px;
  background: var(--bg-mid);
  color: var(--suit);
  box-shadow: 0 24px 64px rgb(0 0 0 / 0.55);
}

.export__title {
  font-family: var(--font-display);
  font-weight: 600;
  font-size: 16px;
}

.export__formats {
  margin-top: 12px;
}

.export__check {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 10px;
  font-size: 13px;
}

.export__info,
.export__status {
  margin-top: 10px;
  font-size: 12px;
  line-height: 1.45;
  color: var(--muted);
}

.export__actions {
  display: flex;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 14px;
}

/* Desktop do pracy, telefon do pokazu (PRODUCT.md, D12). */
@media (max-width: 720px) {
  .camexport {
    display: none;
  }
}
```

- [ ] **Step 8: Uruchom — ma przejść**

Run: `npm run lint && npm run test:front && npx playwright test e2e/export.spec.js`
Expected: lint czysty; front bez zmian; e2e 3/3 PASS.
Potem pełne e2e (zmiany w `App.jsx` dotykają sceny): `npm run test:e2e` → wszystkie jak przed
zmianą (stan z handoffu: 42 + 1 pominięty) plus 3 nowe.

- [ ] **Step 9: Sprawdzenie oczami** — `npm run dev`, Tor z Carvingiem, „Eksport wideo”: w scenie
  wąski kadr 9:16 z pasami, bez punktów i kropek waypointów; obrót myszą i ujęcia z listwy
  działają przy otwartym oknie; „Linia toru” zapala samą linię; „Zamknij” → scena na całą
  szerokość, nierozciągnięta. Zrzut ekranu do scratchpada, zdanie w handoffie.

- [ ] **Step 10: Commit**

```bash
git add src/scene/ExportFrame.jsx src/ui/ExportDialog.jsx src/ui/CameraStrip.jsx src/App.jsx src/styles/tokens.css e2e/export.spec.js
git commit -m "Eksport wideo: przycisk, okno ustawień i podgląd kadru filmu w scenie"
```

---

### Task 4 [złożone]: Render z okna — postęp, przerwanie, pobranie, bezwładność w filmie

**Files:**
- Modify: `src/ui/ExportDialog.jsx` (pełna wersja), `src/ui/useClipPlayer.js`,
  `src/scene/Scene.jsx` (prop `exporting` dla `Flyer`), `src/scene/Flyer.jsx` (warunek
  bezwładności), `src/styles/tokens.css` (na końcu), `e2e/export.spec.js` (dopisać)

**Interfaces:**
- Consumes: `renderVideo`, `exportFileName`, `FORMATS`, `FPS`, `frameTimes` (Task 1–2); stan
  `exp`/`setExp`, `r3f`, propsy `ExportDialog` (Task 3).
- Produces: `useClipPlayer().exporting: { current: boolean }`; `Flyer` prop
  `exporting` (ref); okno ze stanami `setup | rendering | done | error`.

- [ ] **Step 1: e2e renderu (padnie — brak „Renderuj”)** — dopisz w `e2e/export.spec.js`
  import na górze:

```js
import { readFile } from 'node:fs/promises';
```

i na końcu pliku:

```js
test.describe('eksport wideo — render', () => {
  test.beforeEach(async ({ page }) => {
    await openStudio(page);
  });

  test('render 16:9 w trakcie odtwarzania daje MP4 z H.264; skróty zablokowane; potem pauza', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.getByRole('button', { name: 'Dodaj waypoint' }).click();
    // Review Focus: render startuje też z odtwarzania — film od początku, player po nim stoi.
    await page.getByRole('button', { name: 'Odtwórz' }).click();
    await page.getByRole('button', { name: 'Eksport wideo' }).click();
    const dialog = page.getByRole('dialog', { name: 'Eksport wideo' });
    await dialog.getByRole('radio', { name: /Poziom/ }).click();
    await dialog.getByRole('button', { name: 'Renderuj' }).click();
    // Review Focus: cyfra w trakcie renderu nie przełącza ujęcia (słuchacz w fazie przechwytywania).
    await page.keyboard.press('2');

    const link = dialog.getByRole('link', { name: 'Pobierz MP4' });
    const alert = dialog.getByRole('alert');
    await expect(link.or(alert)).toBeVisible({ timeout: 90_000 });
    if (await alert.isVisible()) {
      // Chromium Playwrighta bywa bez H.264 — wtedy sprawdzamy komunikat (D3) i kończymy.
      await expect(alert).toContainText('H.264');
      test.skip(true, 'przeglądarka testów nie koduje H.264 — całość: CHROMIUM_PATH=/usr/bin/google-chrome');
    }
    await expect(page.getByRole('radio', { name: /Swobodna/ })).toBeChecked();

    const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
    expect(download.suggestedFilename()).toMatch(/^tunnel-lab-tor-16x9-\d{8}-\d{4}\.mp4$/);
    const bytes = await readFile(await download.path());
    expect(bytes.length).toBeGreaterThan(1000);
    expect(bytes.subarray(4, 8).toString('latin1')).toBe('ftyp');
    expect(bytes.includes('moov')).toBe(true);
    expect(bytes.includes('avc1')).toBe(true);

    await dialog.getByRole('button', { name: 'Zamknij' }).click();
    await expect(page.getByRole('button', { name: 'Odtwórz' })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('Przerwij i Esc: z powrotem ustawienia bez pliku, scena wraca, odtwarzanie żyje', async ({ page }) => {
    // Carving (4 s, 121 klatek + rozgrzewka) — render trwa dość długo, żeby zdążyć go przerwać.
    await page.getByRole('tab', { name: 'Tor', exact: true }).click();
    await page.getByRole('button', { name: 'Carving', exact: true }).click();
    await page.getByRole('button', { name: 'Eksport wideo' }).click();
    const dialog = page.getByRole('dialog', { name: 'Eksport wideo' });
    const renderButton = dialog.getByRole('button', { name: 'Renderuj' });
    const stopButton = dialog.getByRole('button', { name: 'Przerwij' });

    await renderButton.click();
    // Bez H.264 render kończy się komunikatem, zanim da się go przerwać — reszta testu i tak obowiązuje.
    if (await stopButton.isVisible()) await stopButton.click();
    await expect(renderButton).toBeEnabled();
    await expect(dialog.getByRole('link', { name: 'Pobierz MP4' })).toHaveCount(0);

    // Review Focus: Esc w trakcie renderu przerywa (słuchacz w fazie przechwytywania), okno zostaje.
    await renderButton.click();
    await page.keyboard.press('Escape');
    await expect(renderButton).toBeEnabled();
    await expect(dialog).toBeVisible();

    await dialog.getByRole('button', { name: 'Zamknij' }).click();
    await expect.poll(() => restored(page)).toBe(true);
    // `frameloop` wrócił na 'always': odtwarzanie przesuwa czas w nagłówku paska.
    const summary = page.locator('.trackbar__summary');
    const before = await summary.textContent();
    await page.getByRole('button', { name: 'Odtwórz' }).click();
    await expect(summary).not.toHaveText(before ?? '');
  });
});
```

- [ ] **Step 2: Uruchom — ma paść**

Run: `npx playwright test e2e/export.spec.js -g "render"`
Expected: FAIL — brak przycisku „Renderuj”.

- [ ] **Step 3: `src/ui/useClipPlayer.js`** — pod `const flags = …` (po przypisaniu
  `flags.current`):

```js
  // Eksport wideo (spec 2026-10-02, D10): na czas renderu player stoi, a czas ustawia eksport
  // klatka po klatce — ta flaga mówi scenie „to jednak odtwarzanie” (bezwładność w `Flyer`).
  const exporting = useRef(false);
```

i w zwracanym obiekcie dopisz `exporting,` (obok `flags,`).

- [ ] **Step 4: `src/scene/Scene.jsx` i `src/scene/Flyer.jsx`**

`Scene.jsx`, w `<Flyer …>` obok `playFlags={player.flags}`:

```jsx
                exporting={player.exporting}
```

`Flyer.jsx`: w sygnaturze po `playFlags = null,` dopisz `exporting = null,`, a warunek
bezwładności zmień na:

```js
    // Eksport wideo krokuje czas przy pauzie (D10) — bezwładność ma wtedy działać jak w odtwarzaniu.
    if (wind.bezwladnosc > 0 && (playFlags?.current.playing || exporting?.current)) {
```

- [ ] **Step 5: `src/ui/ExportDialog.jsx` — pełna wersja** (zastępuje plik z Task 3):

```jsx
import { useEffect, useMemo, useState } from 'react';
import { FORMATS, FPS, frameTimes, exportFileName, renderVideo } from '../scene/videoExport.js';

const KIND_LABEL = { tor: 'Tor', figura: 'Figura', sekwencja: 'Sekwencja' };
const seconds = (x) => x.toFixed(1).replace('.', ',');
const megabytes = (bytes) => (bytes / 1e6).toFixed(1).replace('.', ',');

/**
 * Okno „Eksport wideo” (spec `2026-10-02-eksport-wideo-design.md`, D7–D11).
 *
 * `value` to stan eksportu z `App` ({ format, path, job }); `job` ≠ null = trwa render i `<Canvas>`
 * stoi na `frameloop="never"`. Render startuje w efekcie na zmianę `job` — czyli PO commicie,
 * w którym płótno przeszło na ręczne krokowanie. „Przerwij” i Esc zerują `job`, a sprzątanie
 * efektu przerywa render. Z playera bierzemy tylko stabilne refy i `useCallback` — sam obiekt
 * `player` jest nowy przy każdym renderze `Studio` i w zależnościach restartowałby render.
 *
 * Okno jest nie-modalne: w ustawieniach można dalej kręcić kamerą, zmieniać ujęcie i Warstwy
 * (podgląd kadru, D8). W trakcie renderu osłona łapie mysz, a słuchacz w fazie przechwytywania
 * klawisze — skróty kamery i Ctrl+Z nie mogą zmienić kadru w połowie filmu.
 */
export function ExportDialog({ value, onChange, three, player, bounds, kind }) {
  const [phase, setPhase] = useState({ name: 'setup' });
  const { time, exporting, seek, stop, speed } = player;
  const times = useMemo(
    () => frameTimes({ start: bounds.start, duration: bounds.duration, speed }),
    [bounds.start, bounds.duration, speed]
  );
  const rendering = Boolean(value.job);
  const format = FORMATS[value.format];

  const patch = (p) => onChange((v) => ({ ...v, ...p }));
  const close = () => onChange(null);
  const start = () => {
    // Pauza w tym samym commicie co zadanie: zegar sceny nie może dokładać własnej delty.
    stop();
    setPhase({ name: 'rendering', k: 0, n: times.length });
    patch({ job: { times } });
  };

  useEffect(() => {
    if (!value.job) return undefined;
    const ctrl = new AbortController();
    const block = (e) => {
      e.stopPropagation();
      if (e.key === 'Escape') onChange((v) => v && { ...v, job: null });
    };
    window.addEventListener('keydown', block, true);
    renderVideo({
      three: three.current,
      player: { time, exporting, seek },
      times: value.job.times,
      format: FORMATS[value.format],
      signal: ctrl.signal,
      onProgress: (k, n) => setPhase({ name: 'rendering', k, n }),
    })
      .then((blob) =>
        setPhase(
          blob
            ? { name: 'done', url: URL.createObjectURL(blob), size: blob.size, file: exportFileName(kind, value.format) }
            : { name: 'setup' }
        )
      )
      .catch((e) => setPhase({ name: 'error', message: e.message }))
      .finally(() => onChange((v) => v && { ...v, job: null }));
    return () => {
      window.removeEventListener('keydown', block, true);
      ctrl.abort();
    };
  }, [value.job, value.format, kind, three, time, exporting, seek, onChange]);

  // Adres `blob:` trzyma plik w pamięci — zwalniany, gdy wynik znika (nowy render, zmiana formatu, zamknięcie).
  useEffect(() => (phase.url ? () => URL.revokeObjectURL(phase.url) : undefined), [phase.url]);

  const chooseFormat = (key) => {
    setPhase({ name: 'setup' });
    patch({ format: key });
  };

  return (
    <>
      {rendering && <div className="export-shield" aria-hidden="true" />}
      <dialog
        open
        className="export"
        aria-labelledby="export-title"
        onKeyDown={(e) => {
          if (e.key === 'Escape' && !rendering) close();
        }}
      >
        <p className="export__title" id="export-title">
          Eksport wideo
        </p>

        <div className="camrail export__formats" role="radiogroup" aria-label="Format filmu">
          {Object.entries(FORMATS).map(([key, f]) => (
            <button
              key={key}
              type="button"
              role="radio"
              aria-checked={key === value.format}
              className="camrail__key"
              disabled={rendering}
              onClick={() => chooseFormat(key)}
            >
              {f.label}
            </button>
          ))}
        </div>

        <label className="export__check">
          <input
            type="checkbox"
            checked={value.path}
            disabled={rendering}
            onChange={(e) => patch({ path: e.target.checked })}
          />
          Linia toru
        </label>

        <p className="export__info">
          {KIND_LABEL[kind]} · {seconds(times.length / FPS)} s{speed !== 1 && ` (tempo ${speed.toFixed(2)}×)`} ·{' '}
          {format.width}×{format.height} · {FPS} kl./s · MP4 (H.264), bez dźwięku. Kadr jak w scenie teraz —
          kamerę i warstwy możesz jeszcze zmienić.
        </p>

        {phase.name === 'rendering' && (
          <>
            <progress max={phase.n} value={phase.k} />
            <p className="export__status" aria-live="polite">
              Klatka {phase.k} z {phase.n}
            </p>
          </>
        )}
        {phase.name === 'done' && (
          <p className="export__status" aria-live="polite">
            Gotowe — {megabytes(phase.size)} MB.
          </p>
        )}
        {phase.name === 'error' && (
          <p className="export__status export__status--error" role="alert">
            Eksport nie powiódł się: {phase.message}
          </p>
        )}

        <div className="export__actions">
          {rendering ? (
            <button type="button" className="btn" onClick={() => patch({ job: null })}>
              Przerwij
            </button>
          ) : (
            <>
              <button type="button" className="btn" onClick={close}>
                Zamknij
              </button>
              <button
                type="button"
                className={phase.name === 'done' ? 'btn' : 'btn btn--primary'}
                // Po „Przerwij” poprzedni render jeszcze chwilę się zwija (cancel, powrót czasu) —
                // drugi wystartowany w tym czasie dostałby od niego `exporting = false` w połowie.
                disabled={!times.length || phase.name === 'rendering'}
                onClick={start}
                autoFocus
              >
                {phase.name === 'done' ? 'Renderuj ponownie' : 'Renderuj'}
              </button>
              {phase.name === 'done' && (
                <a className="btn btn--primary" href={phase.url} download={phase.file}>
                  Pobierz MP4
                </a>
              )}
            </>
          )}
        </div>
      </dialog>
    </>
  );
}
```

- [ ] **Step 6: `src/styles/tokens.css`** — dopisz na końcu:

```css
.export progress {
  width: 100%;
  margin-top: 12px;
  accent-color: var(--air);
}

.export__status--error {
  color: var(--warn);
}

.export__actions a.btn {
  text-decoration: none;
}

/* W trakcie renderu mysz nie dosięga sceny ani pasków — `OrbitControls` ruszyłby kamerę
   między klatkami filmu. Pod oknem (`z-index` 51), nad resztą studia. */
.export-shield {
  position: fixed;
  inset: 0;
  z-index: 50;
  cursor: progress;
}
```

- [ ] **Step 7: Uruchom — ma przejść**

Run: `npm run lint && npm run test:front && npx playwright test e2e/export.spec.js`
Expected: lint czysty, front PASS, e2e 5/5 PASS albo test „render 16:9” SKIPPED z powodem
„nie koduje H.264” (wtedy powtórz z `CHROMIUM_PATH=/usr/bin/google-chrome` i zapisz wynik
w handoffie). Potem `npm run test:e2e` — wszystkie poprzednie bez zmian.

- [ ] **Step 8: Chunk Mediabunny osobno**

Run: `npm run build && grep -l ftyp dist/assets/*.js && grep -o 'assets/[^"]*\.js' dist/index.html`
Expected: plik z `ftyp` (muxer MP4) to INNY plik niż skrypt wejściowy z `index.html`.
Zanotuj rozmiary obu (`ls -l dist/assets/*.js`) do handoffu.

- [ ] **Step 9: Sprawdzenie oczami (Chrome, prawdziwy GPU)** — Carving 4 s, pion: „Renderuj”,
  postęp rośnie, „Pobierz MP4”, plik odtwarza się w przeglądarce/VLC, ruch równy, kadr = podgląd,
  bez punktów. Zanotuj czas renderu i rozmiar pliku w handoffie.

- [ ] **Step 10: Commit**

```bash
git add src/ui/ExportDialog.jsx src/ui/useClipPlayer.js src/scene/Scene.jsx src/scene/Flyer.jsx src/styles/tokens.css e2e/export.spec.js
git commit -m "Eksport wideo: render z okna — postęp, przerwanie, pobranie MP4, bezwładność w filmie"
```

---

### Task 5 [proste]: Dokumentacja i lista sprawdzeń dla właściciela

**Files:**
- Modify: `README.md` (sekcja „Stan i co dalej” + nowa krótka sekcja przed nią),
  `docs/handoff.md` (nowa sekcja na górze), `docs/plan.md` (punkt 4)

**Interfaces:**
- Consumes: wyniki z Task 3 i 4 (czas renderu, rozmiar pliku, rozmiar chunka, wynik e2e).

- [ ] **Step 1: `README.md`** — przed „## Stan i co dalej” nowa sekcja:

```markdown
## Eksport wideo

„Eksport wideo” na listwie Kamera (desktop) renderuje to, co gra scena — Tor, Figurę albo
Sekwencję, od początku do końca, z bieżącym tempem i kamerą — do pliku MP4 (H.264, 30 kl./s,
bez dźwięku): pion 1080×1920 albo poziom 1920×1080. Render jest deterministyczny: scena jest
krokowana co 1/30 s (`frameloop="never"` + `advance`), więc film jest równy na każdym sprzęcie.
Przy otwartym oknie scena pokazuje kadr filmu; w kadrze nie ma uchwytów edytora. Wymaga
przeglądarki z kodowaniem H.264 przez WebCodecs (Chrome, Edge). Montaż, dźwięk i napisy — poza
aplikacją. Spec: `docs/superpowers/specs/2026-10-02-eksport-wideo-design.md`.
```

i w „Stan i co dalej” w zdaniu o roadmapie usuń „eksport wideo,” z listy rzeczy „Dalej”.

- [ ] **Step 2: `docs/plan.md`** — w punkcie 4 dopisz po kropce „**Zrobione**” z dzisiejszą datą
  i odnośnikiem do `docs/superpowers/specs/2026-10-02-eksport-wideo-design.md` (decyzje czekają na
  potwierdzenie właściciela — patrz handoff).

- [ ] **Step 3: `docs/handoff.md`** — sekcja na górze w stylu poprzednich: stan (gałąź, CI),
  zrobione (5 zadań), wyniki pomiarów (czas renderu 4 s i 30 s pion na prawdziwym GPU, rozmiar
  pliku, rozmiar chunka Mediabunny, czy e2e renderu przeszło czy było pominięte bez H.264),
  **decyzje D1–D14 do potwierdzenia przez właściciela** (lista jednolinijkowa z spec) i lista
  sprawdzeń ręcznych:
  - film w VLC / QuickTime / odtwarzaczu Windows; import do programu do montażu, przewijanie;
  - szkic posta Instagram (Reels) i TikTok przyjmuje plik bez kadrowania;
  - Figura 2-way z `dt`, Sekwencja kilku kroków, „Śledź”, ujęcie sędziowskie, bezwładność > 0;
  - pion przy ujęciach Przód/Bok — czy flyer nie wychodzi z kadru (ryzyko z spec);
  - render z kartą w tle; Safari i Firefox (plik albo komunikat).

- [ ] **Step 4: Commit**

```bash
git add README.md docs/plan.md docs/handoff.md
git commit -m "Eksport wideo: README, plan i handoff z listą sprawdzeń dla właściciela"
```
