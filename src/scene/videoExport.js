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
 * Rolka z aplikacji Wideo koduje własne płótno (`canvas`): `prepare` czeka na klatkę filmu przed narysowaniem sceny,
 * `compose` składa obie zaraz po nim.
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
  canvas = three().gl.domElement,
  prepare,
  compose = () => {},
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
  const source = new CanvasSource(canvas, {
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
      if (prepare) await prepare();
      step(times[k]);
      compose();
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

/** Środkowe cięcie płótna `w`×`h` do proporcji okładki (4:5, kadr plakatu „Zobacz w 3D” na made4.pl). */
export function coverCrop(w, h, aspect = 4 / 5) {
  if (w / h > aspect) {
    const sw = Math.round(h * aspect);
    return { sx: Math.round((w - sw) / 2), sy: 0, sw, sh: h };
  }
  const sh = Math.round(w / aspect);
  return { sx: 0, sy: Math.round((h - sh) / 2), sw: w, sh };
}

// Okładka ma zawsze ten sam rozmiar, niezależnie od okna i DPR: ostra na karcie 280 px przy DPR 2,
// a WebP waży ok. 30 KB (karty i biblioteka na made4.pl ładują ich naraz kilkanaście).
const COVER_W = 600;
const COVER_H = 750;

/**
 * Okładka rekordu (tryb „Okładka” w studiu): jedna klatka tego, co widać — kamera i waypoint
 * ustawione ręcznie — wycięta do 4:5 i przeskalowana do 600×750. `advance` i `drawImage` w jednym
 * zadaniu, z tego samego powodu co w `renderVideo`: bez `preserveDrawingBuffer` bufor WebGL żyje
 * do końca zadania.
 */
export function captureStill(three) {
  const { gl, advance } = three();
  advance(performance.now() / 1000);
  const src = gl.domElement;
  const { sx, sy, sw, sh } = coverCrop(src.width, src.height);
  const out = document.createElement('canvas');
  out.width = COVER_W;
  out.height = COVER_H;
  const ctx = out.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, sx, sy, sw, sh, 0, 0, COVER_W, COVER_H);
  const encode = (type) => new Promise((resolve) => out.toBlob(resolve, type, 0.8));
  // Safari nie koduje WebP i oddaje PNG — za duże na limit 2 MB; wtedy JPEG.
  return encode('image/webp')
    .then((blob) => (blob?.type === 'image/webp' ? blob : encode('image/jpeg')))
    .then((blob) => blob ?? Promise.reject(new Error('Pusty kadr.')));
}

/**
 * Kadry „Zdjęcia na voucher”: 300 dpi na karcie 193×139 mm. Pion to układ „Zdjęcie z boku”,
 * poziom „Szerokie zdjęcie”, kwadrat łata patchworku.
 */
export const PHOTO_FORMATS = {
  pion: { label: 'Pionowe 4:5', width: 1360, height: 1700 },
  poziom: { label: 'Szerokie', width: 2280, height: 1040 },
  kwadrat: { label: 'Kwadratowe', width: 1600, height: 1600 },
};

/** Tyle przyjmuje serwer (`COVER_MAX_BYTES` w library/views.py). */
const PHOTO_MAX_BYTES = 2 * 1024 * 1024;

/**
 * Zdjęcie na voucher: płótno ma już rozmiar i proporcję zdjęcia (`ExportFrame`), więc zapisuje się
 * dokładnie to, co widać. `drawImage` w tym samym zadaniu co `advance`, jak w `captureStill`; kopia
 * jest po to, żeby przy zbyt dużym pliku kodować drugi raz tę samą klatkę.
 */
export async function capturePhoto(three) {
  const { gl, advance } = three();
  advance(performance.now() / 1000);
  const out = document.createElement('canvas');
  out.width = gl.domElement.width;
  out.height = gl.domElement.height;
  out.getContext('2d').drawImage(gl.domElement, 0, 0);
  for (const quality of [0.92, 0.8, 0.6]) {
    const blob = await new Promise((resolve) => out.toBlob(resolve, 'image/jpeg', quality));
    if (blob?.size <= PHOTO_MAX_BYTES) return blob;
  }
  throw new Error('Nie udało się zakodować zdjęcia.');
}
