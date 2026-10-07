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
