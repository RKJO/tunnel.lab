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
