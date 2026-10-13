import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { test, expect } from '@playwright/test';
import { openStudio } from '../../e2e/helpers.js';

/*
 * Pomiar ładowania Nieba (plan: docs/niebo-ladowanie.md, krok 0b). Każdy przebieg to ŚWIEŻA przeglądarka
 * i kontekst (zimny cache HTTP i shaderów), wynik scenariusza = mediana z `PERF_RUNS` przebiegów (domyślnie 5).
 *
 *   klik Niebo → sky:frame i sky:ready + 5 s → Chmury (3 s) → Bez hali → Niebo (ponowne wejście)
 *
 * Programowy WebGL (SwiftShader) nie mierzy GPU: `tex_ms`, `link_ms` i `gap1_ms` są WZGLĘDNE — do
 * porównań przed/po zmianie, nie bezwzględne dla telefonu. Bajty, liczba żądań i wodospad są prawdziwe.
 */

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
// Pięć, nie trzy: na komputerze z 8 rdzeniami, na których SwiftShader rozpycha się razem z resztą systemu,
// mediana z 3 przebiegów różniła się między seriami o ok. 20 %, z 5 — o ok. 11 % (docs/niebo-ladowanie.md).
const RUNS = Math.max(1, Number(process.env.PERF_RUNS) || 5);
const LABEL = process.env.PERF_LABEL || 'run';
const AFTER_READY_MS = 5000;
const TOGGLE_MS = 3000;
const STEP_TIMEOUT = 300_000;
// Wgrania mniejsze niż to (10 000 px) pomijamy: Tunel odświeża co klatkę malutkie tekstury (10×10 px,
// ~180 wywołań na przebieg, razem kilka ms) i zasłaniałyby liczbę wgrań obrazów Nieba.
const MIN_UPLOAD_MPX = 0.01;

const COLUMNS = [
  'label', 'scen', 'ready_ms', 'frame_ms', 'gap1_ms', 'med_frame_ms', 'kB', 'req', 'last_start_ms',
  'lt_n', 'lt_sum', 'lt_max', 'tex_n', 'tex_mpx', 'tex_ms', 'link_n', 'link_ms',
  'toggle_tex_n', 'toggle_tex_ms', 'reentry_ms',
];

// Telefon: 9 Mb/s w dół, 94 kB/s w górę, 150 ms RTT i procesor 4× wolniejszy; poziom wymuszony jak w zrzutach.
const SCENARIOS = {
  'desk-full': { viewport: { width: 1440, height: 900 }, level: 'full' },
  'phone-lite': {
    viewport: { width: 390, height: 844 },
    level: 'lite',
    network: { offline: false, latency: 150, downloadThroughput: 1_125_000, uploadThroughput: 94_000 },
    cpu: 4,
  },
};

/**
 * Instrumentacja strony (`addInitScript`): wszystko tylko obserwuje i przekazuje wywołania dalej.
 * Zapisuje do `window.__perf` — czasy w skali `performance.now()`, tej samej co znaczniki `sky:*`.
 */
function instrument() {
  const P = { clicks: [], frames: [], longtasks: [], loaf: [], tex: [], link: [], lost: 0, observers: [] };
  window.__perf = P;
  performance.setResourceTimingBufferSize(2000);

  for (const [type, into] of [['longtask', P.longtasks], ['long-animation-frame', P.loaf]]) {
    try {
      const o = new PerformanceObserver((list) => {
        for (const e of list.getEntries()) into.push([e.startTime, e.duration]);
      });
      o.observe({ type, buffered: true });
      P.observers.push([o, into]);
    } catch {
      // ten typ wpisu nie jest wspierany przez przeglądarkę
    }
  }
  document.addEventListener('click', (e) => P.clicks.push(e.timeStamp), true);
  document.addEventListener('webglcontextlost', () => { P.lost += 1; }, true);

  // Czasy klatek: znacznik czasu rAF jest wspólny dla wszystkich callbacków jednej klatki (także R3F).
  const loop = (ts) => {
    P.frames.push(ts);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);

  // Piksele źródła (obraz, bitmapa, płótno, wideo), gdy wywołanie nie podaje wymiarów samo.
  const dims = (s) =>
    (s.videoWidth || s.naturalWidth || s.width || 0) * (s.videoHeight || s.naturalHeight || s.height || 0);
  for (const Ctx of [window.WebGL2RenderingContext, window.WebGLRenderingContext]) {
    if (!Ctx) continue;
    const proto = Ctx.prototype;
    const { texImage2D, texSubImage2D, linkProgram, getProgramParameter, getProgramInfoLog } = proto;

    // Tylko poziom 0 z danymi (obraz, bitmapa, bufor): to je dekoduje i wgrywa przeglądarka; alokacja
    // pamięci (null) i mipmapy z `generateMipmap` nie wchodzą. `mpx` = megapiksele wgrywane wywołaniem.
    // Próg rozmiaru nakłada dopiero `analyse`, tu zapisujemy wszystko.
    const wrapTex = (orig, sizeAt) =>
      function (...a) {
        const t0 = performance.now();
        try {
          return orig.apply(this, a);
        } finally {
          const t1 = performance.now();
          const [w, h, data] = sizeAt(a);
          if (a[1] === 0 && data) P.tex.push([t0, t1 - t0, (w && h ? w * h : dims(data)) / 1e6, 0]);
        }
      };
    // texImage2D: (t, l, ifmt, fmt, type, src) | (t, l, ifmt, w, h, border, fmt, type, data)
    proto.texImage2D = wrapTex(texImage2D, (a) => (a.length <= 6 ? [0, 0, a[5]] : [a[3], a[4], a[8]]));
    // texSubImage2D: (t, l, x, y, fmt, type, src) | (t, l, x, y, w, h, fmt, type, data)
    proto.texSubImage2D = wrapTex(texSubImage2D, (a) => (a.length <= 7 ? [0, 0, a[6]] : [a[4], a[5], a[8]]));

    // Kompilacja: `linkProgram` jest asynchroniczny, blokuje dopiero pierwsze zapytanie (status, log).
    // Liczymy je razem; `kind` 0 = linkProgram (liczba programów), 1 = zapytanie.
    const timed = (orig, kind, only) =>
      function (...a) {
        if (only && !only.call(this, a)) return orig.apply(this, a);
        const t0 = performance.now();
        try {
          return orig.apply(this, a);
        } finally {
          P.link.push([t0, performance.now() - t0, kind]);
        }
      };
    proto.linkProgram = timed(linkProgram, 0);
    proto.getProgramParameter = timed(getProgramParameter, 1, function (a) { return a[1] === this.LINK_STATUS; });
    proto.getProgramInfoLog = timed(getProgramInfoLog, 1);
  }
}

/** Odczyt z strony po przebiegu: tylko dane do serializacji. */
function collect() {
  const P = window.__perf;
  for (const [o, into] of P.observers) for (const e of o.takeRecords()) into.push([e.startTime, e.duration]);
  return {
    frames: P.frames,
    longtasks: P.longtasks,
    loaf: P.loaf,
    tex: P.tex,
    link: P.link,
    lost: P.lost,
    marks: performance
      .getEntriesByType('mark')
      .filter((m) => m.name.startsWith('sky:'))
      .map((m) => ({ name: m.name, t: m.startTime, detail: m.detail })),
    res: performance.getEntriesByType('resource').map((r) => ({
      name: r.name,
      start: r.startTime,
      end: r.responseEnd,
      bytes: r.encodedBodySize,
      // Bajty z sieci (nagłówki + treść); 0 = z cache HTTP bez zapytania, kilkaset = walidacja 304.
      transfer: r.transferSize,
    })),
  };
}

const sum = (a, f = (x) => x) => a.reduce((s, x) => s + f(x), 0);
const round = (x, digits = 0) => Math.round(x * 10 ** digits) / 10 ** digits;
function median(values) {
  const v = values.filter((x) => x != null).sort((a, b) => a - b);
  if (!v.length) return null;
  const m = v.length >> 1;
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
}

/**
 * Kolumny jednego przebiegu z surowych danych strony. `stamps` = [klik Niebo, klik Chmury, drugi klik Niebo]
 * w skali `performance.now()`. Okno wejścia: od kliknięcia do końca 5 s po późniejszym z `sky:ready`
 * i `sky:frame`.
 */
function analyse(d, [c1, toggle, c2]) {
  const marks = (name) => d.marks.filter((m) => m.name === name);
  const ready = marks('sky:ready').find((m) => m.t >= c1);
  const f1 = marks('sky:frame').find((m) => m.t >= c1);
  const f2 = marks('sky:frame').find((m) => m.t > c2);
  const end = Math.max(ready?.t ?? 0, f1.t) + AFTER_READY_MS;
  const inWin = (t, a = c1, b = end) => t >= a && t <= b;
  // Klatka zawierająca moment `t` i następna: [początek, początek następnej].
  const span = (t) => {
    const f = d.frames;
    let i = -1;
    while (i + 1 < f.length && f[i + 1] <= t) i += 1;
    return i >= 0 && i + 1 < f.length ? [f[i], f[i + 1]] : null;
  };
  const s1 = span(f1.t);
  const s2 = span(f2.t);

  const steady = d.frames.filter((t) => s1 && t >= s1[1] && t <= end);
  const gaps = steady.slice(1).map((t, i) => t - steady[i]);

  const requests = d.res.map((r) => {
    const p = new URL(r.name).pathname;
    return {
      name: p,
      start: round(r.start - c1, 1),
      end: round(r.end - c1, 1),
      bytes: r.bytes,
      transfer: r.transfer,
      sky: r.start >= c1 && r.start <= end && /\/lab\/(sky|assets)\//.test(p),
    };
  });
  const sky = requests.filter((r) => r.sky);
  // Ponowne wejście: żądania Nieba rozpoczęte po drugim kliknięciu. `bytes` to rozmiar treści (także z cache),
  // `transfer` to bajty z sieci: zwolnione bitmapy (krok 5b) każą pobrać atlasy i teksturę terenu od nowa.
  const again = d.res.filter((r) => r.start >= c2 && /\/lab\/(sky|assets)\//.test(new URL(r.name).pathname));

  const images = d.tex.filter((e) => e[2] >= MIN_UPLOAD_MPX);
  const lt = d.longtasks.filter(([t]) => inWin(t));
  const tex = images.filter(([t]) => inWin(t));
  const link = d.link.filter(([t]) => inWin(t));
  const tog = images.filter(([t]) => inWin(t, toggle, toggle + TOGGLE_MS));
  const fr1 = (list) => (s1 ? list.filter(([t]) => inWin(t, f1.t, s1[1])) : []);
  const loaf = d.loaf.filter(([t]) => inWin(t));

  return {
    metrics: {
      ready_ms: ready ? round(ready.t - c1) : null,
      frame_ms: round(f1.t - c1),
      gap1_ms: s1 ? round(s1[1] - s1[0]) : null,
      med_frame_ms: gaps.length ? round(median(gaps), 1) : null,
      kB: round(sum(sky, (r) => r.bytes) / 1000),
      req: sky.length,
      last_start_ms: sky.length ? round(Math.max(...sky.map((r) => r.start))) : null,
      lt_n: lt.length,
      lt_sum: round(sum(lt, (e) => e[1])),
      lt_max: lt.length ? round(Math.max(...lt.map((e) => e[1]))) : 0,
      tex_n: tex.length,
      tex_mpx: round(sum(tex, (e) => e[2]), 1),
      tex_ms: round(sum(tex, (e) => e[1])),
      link_n: link.filter((e) => e[2] === 0).length,
      link_ms: round(sum(link, (e) => e[1])),
      toggle_tex_n: tog.length,
      toggle_tex_ms: round(sum(tog, (e) => e[1])),
      reentry_ms: s2 ? round(s2[1] - c2) : null,
    },
    // Poza kolumnami: to, co kroki 4–5 planu sprawdzają w „klatce sky:frame” oraz kontekst przebiegu.
    extra: {
      frame1_tex_n: fr1(images).length,
      frame1_tex_ms: round(sum(fr1(images), (e) => e[1])),
      tex_small_n: d.tex.filter((e) => e[2] < MIN_UPLOAD_MPX && inWin(e[0])).length,
      frame1_link_n: fr1(d.link).filter((e) => e[2] === 0).length,
      frame1_link_ms: round(sum(fr1(d.link), (e) => e[1])),
      // Wgrania tekstur w oknie wejścia: [start względem kliknięcia ms, czas w wywołaniu ms, Mpx].
      uploads: tex.map(([t, ms, mpx]) => [round(t - c1), round(ms, 1), round(mpx, 2)]),
      loaf_n: loaf.length,
      loaf_sum: round(sum(loaf, (e) => e[1])),
      loaf_max: loaf.length ? round(Math.max(...loaf.map((e) => e[1]))) : 0,
      reentry_req: again.length,
      reentry_kB: round(sum(again, (r) => r.bytes) / 1000),
      reentry_net_req: again.filter((r) => r.transfer > 0).length,
      reentry_net_kB: round(sum(again, (r) => r.transfer) / 1000, 1),
      context_lost: d.lost,
      sky_frame: f1.detail ?? null,
      stamps: { click: c1, toggle, reentry: c2 },
    },
    requests,
  };
}

const sceneryButton = (page) => page.getByRole('button', { name: /^Sceneria/ });
const sceneryGroup = (page) => page.getByRole('group', { name: 'Sceneria' });
const entry = (page, name) => sceneryGroup(page).getByRole('button', { name, exact: true });
// Klik i czas zdarzenia w skali strony (`e.timeStamp` = chwila wejścia sygnału, nie obsługi).
async function stamped(page, locator) {
  await locator.click();
  return page.evaluate(() => window.__perf.clicks.at(-1));
}
const waitIn = (page, fn, arg) => page.waitForFunction(fn, arg, { polling: 100, timeout: STEP_TIMEOUT });

// Świeża PRZEGLĄDARKA na przebieg, nie tylko kontekst: proces GPU trzyma pamięciowy cache programów
// shaderów, więc kolejne przebiegi w jednym procesie kompilowałyby je taniej niż pierwsze wejście widza.
async function oneRun(browserType, launchOptions, baseURL, cfg) {
  const browser = await browserType.launch(launchOptions);
  const ctx = await browser.newContext({
    baseURL,
    viewport: cfg.viewport,
    // Start od Tunelu bez hali (jak e2e: hala kosztuje programowy WebGL 3×) i z wymuszonym poziomem Nieba.
    storageState: {
      cookies: [],
      origins: [
        {
          origin: new URL(baseURL).origin,
          localStorage: [
            { name: 'tunnel.scenery', value: '{"hall":"none"}' },
            { name: 'tunnel.sky.level', value: cfg.level },
          ],
        },
      ],
    },
  });
  try {
    await ctx.addInitScript(instrument);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));

    await openStudio(page);
    await expect(page.locator('.scene-wrap')).toHaveAttribute('data-scenery', 'tunnel');
    // Studio ma być wczytane i spokojne, zanim zacznie się pomiar (modele, katalog).
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(1500);

    // Dławienie dopiero teraz: mierzymy Niebo, a nie wczytanie studia.
    if (cfg.network || cfg.cpu) {
      const cdp = await ctx.newCDPSession(page);
      await cdp.send('Network.enable');
      if (cfg.network) await cdp.send('Network.emulateNetworkConditions', cfg.network);
      if (cfg.cpu) await cdp.send('Emulation.setCPUThrottlingRate', { rate: cfg.cpu });
    }

    await sceneryButton(page).click();
    const c1 = await stamped(page, entry(page, 'Niebo'));
    // Pierwsza klatka Nieba i po niej pełne 5 s (od późniejszego z `sky:ready` / `sky:frame`).
    await waitIn(
      page,
      (after) => {
        const at = (n) => performance.getEntriesByName(n).map((e) => e.startTime);
        const f = at('sky:frame');
        // Klatka po `sky:frame` musi już być zapisana (długa pierwsza klatka kończy się po znaczniku).
        return f.length > 0 && window.__perf.frames.at(-1) > Math.max(...f)
          && performance.now() > Math.max(...f, ...at('sky:ready')) + after;
      },
      AFTER_READY_MS
    );

    await sceneryButton(page).click();
    const toggle = await stamped(page, entry(page, 'Chmury'));
    await page.waitForTimeout(TOGGLE_MS + 200);

    await entry(page, 'Bez hali').click();
    await expect(page.locator('.scene-wrap')).toHaveAttribute('data-scenery', 'tunnel');
    await page.waitForTimeout(1500);

    await sceneryButton(page).click();
    const c2 = await stamped(page, entry(page, 'Niebo'));
    // Pierwsza klatka Nieba po powrocie kończy się dopiero po jej rysowaniu: czekamy na klatkę po znaczniku.
    await waitIn(
      page,
      (t) => {
        const m = performance.getEntriesByName('sky:frame').find((e) => e.startTime > t);
        return !!m && window.__perf.frames.at(-1) > m.startTime;
      },
      c2
    );
    await page.waitForTimeout(1000);

    const run = analyse(await page.evaluate(collect), [c1, toggle, c2]);
    expect(errors).toEqual([]);
    return run;
  } finally {
    await browser.close();
  }
}

const results = {};

for (const [scen, cfg] of Object.entries(SCENARIOS)) {
  test(scen, async ({ playwright, browserName, launchOptions, baseURL }) => {
    const runs = [];
    for (let i = 0; i < RUNS; i++) runs.push(await oneRun(playwright[browserName], launchOptions, baseURL, cfg));
    const row = {};
    for (const k of COLUMNS.slice(2)) row[k] = median(runs.map((r) => r.metrics[k]));
    results[scen] = { row, runs };
  });
}

const cell = (v) => (v == null ? '' : Number.isInteger(v) ? String(v) : v.toFixed(1));

test.afterAll(() => {
  if (!Object.keys(results).length) return;
  const lines = [COLUMNS.join('|')];
  for (const [scen, { row }] of Object.entries(results)) {
    lines.push([LABEL, scen, ...COLUMNS.slice(2).map((k) => cell(row[k]))].join('|'));
  }
  console.log(`\n${lines.join('\n')}\n`);

  const dir = path.join(root, 'test-results', 'perf-sky');
  mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${LABEL}.json`);
  writeFileSync(
    file,
    JSON.stringify({ label: LABEL, runs: RUNS, date: new Date().toISOString(), columns: COLUMNS, scenarios: results }, null, 1)
  );
  console.log(`perf:sky → ${path.relative(root, file)}`);
});
