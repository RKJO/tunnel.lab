import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FPS,
  FORMATS,
  WARMUP_FRAMES,
  frameTimes,
  exportFileName,
  renderVideo,
  timeLeft,
  coverCrop,
} from './videoExport.js';
import { filmSamples } from './filmStack.js';
import { wrapText } from './skyCredit.js';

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

/**
 * Atrapy R3F, playera i Mediabunny. `log` zapisuje kolejność: seek → advance → add, a `add`
 * zapamiętuje znacznik ostatniego `advance` — klatka musi być złapana zaraz po swoim rysowaniu.
 */
function rig({ encodable = true, failAt = -1, abortAt = -1 } = {}) {
  const log = [];
  const out = { cancelled: false, finalized: false };
  let lastAdvance = null;
  const canvas = { width: 1920, height: 1080 };
  const camera = {
    setViewOffset: () => (camera.shifted = true),
    clearViewOffset: () => (camera.shifted = false),
  };
  const three = () => ({
    camera,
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
  const run = (times, more) =>
    renderVideo({ three, player, times, format: FORMATS.poziom, signal: ctrl.signal, media, ...more });
  return { log, out, player, canvas, camera, ctrl, run };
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

/** Film „jak z kamery” z dwiema próbkami na klatkę; `stopAt` przerywa po tylu próbkach. */
const film = (r, stopAt = Infinity) => ({
  samples: [{ dt: -0.25, x: 0.1, y: 0 }, { dt: 0.25, x: -0.1, y: 0 }],
  createStack: () => ({
    add: (i, n) => {
      r.log.push(['próbka', i, n]);
      if (r.log.filter((e) => e[0] === 'próbka').length === stopAt) r.ctrl.abort();
    },
    show: () => r.log.push(['show']),
    dispose: () => r.log.push(['dispose']),
  }),
});

test('film: klatka to próbki z czasu migawki, potem średnia, podpis i koder', async () => {
  const r = rig();
  await r.run([0, 0.5, 1], { film: film(r), compose: () => r.log.push(['compose']) });
  const frames = r.log.slice(WARMUP_FRAMES * 2);
  assert.deepEqual(
    frames.slice(0, 7).map((e) => e[0]),
    ['seek', 'advance', 'próbka', 'seek', 'advance', 'próbka', 'show']
  );
  assert.deepEqual(frames.slice(7, 9).map((e) => e[0]), ['compose', 'add']);
  // Ćwierć klatki przed i po, przycięte do początku i końca przebiegu.
  const seeks = frames.filter((e) => e[0] === 'seek').map((e) => e[1]);
  assert.deepEqual(seeks, [0, 0.125, 0.375, 0.625, 0.875, 1, 7]);
  const clock = r.log.filter((e) => e[0] === 'advance').map((e) => e[1]);
  assert.ok(clock.every((t, i) => !i || t > clock[i - 1]), 'zegar sceny nigdy się nie cofa');
  assert.equal(r.camera.shifted, false);
});

test('film: przerwanie w środku klatki → cancel, kamera i czas wracają', async () => {
  const r = rig();
  assert.equal(await r.run([0, 0.5, 1], { film: film(r, 3) }), null);
  assert.equal(r.log.filter((e) => e[0] === 'próbka').length, 3);
  assert.equal(r.log.filter((e) => e[0] === 'add').length, 1);
  assert.equal(r.log.filter((e) => e[0] === 'dispose').length, 1);
  assert.equal(r.out.cancelled, true);
  assert.equal(r.camera.shifted, false);
  assert.equal(r.player.time.current, 7);
});

test('próbki filmu: połowa klatki, symetrycznie, kadr przesunięty najwyżej o pół piksela', () => {
  const s = filmSamples(32);
  assert.equal(s.length, 32);
  assert.ok(Math.abs(s.reduce((a, e) => a + e.dt, 0)) < 1e-9);
  assert.ok(s.every((e) => Math.abs(e.dt) < 0.25 && Math.abs(e.x) <= 0.5 && Math.abs(e.y) <= 0.5));
});

test('czas do końca: z tempa gotowych klatek', () => {
  assert.equal(timeLeft(0, 0, 100), null);
  assert.equal(timeLeft(1000, 10, 100), '9 s');
  assert.equal(timeLeft(10_000, 10, 110), '1 min 40 s');
});

test('podpis w filmie: łamanie na słowach, bez gubienia tekstu', () => {
  const lines = wrapText('aa bb cc dddddddd e', 5, (s) => s.length);
  assert.deepEqual(lines, ['aa bb', 'cc', 'dddddddd', 'e']);
});

test('render: przeglądarka bez H.264 → komunikat, scena nietknięta', async () => {
  const r = rig({ encodable: false });
  await assert.rejects(r.run([0, 1]), /H\.264/);
  assert.equal(r.log.length, 0);
  assert.equal(r.player.exporting.current, false);
});

test('coverCrop: środek kadru w proporcji 4:5 (okładka rekordu, plan strony Task 12)', () => {
  assert.deepEqual(coverCrop(1600, 900), { sx: 440, sy: 0, sw: 720, sh: 900 });
  assert.deepEqual(coverCrop(400, 900), { sx: 0, sy: 200, sw: 400, sh: 500 });
  assert.deepEqual(coverCrop(800, 1000), { sx: 0, sy: 0, sw: 800, sh: 1000 });
});
