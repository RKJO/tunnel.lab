import { clipDuration } from '../anim/clip.js';

/**
 * Powyżej tylu klatek pojedyncze numerowane znaczniki na timeline zlewałyby
 * się w nieklikalną kreskę (zmierzone: wzorce w FlightPathSection potrafią
 * wstawić kilkadziesiąt klatek na raz, np. "Krąg"). Powyżej progu TrackTimeline
 * pokazuje tylko pasek gęstości + rozwijaną listę zamiast pojedynczych znaczników.
 */
export const DENSE_THRESHOLD = 20;

/**
 * Pozycje znaczników klatek na timeline, jako procent szerokości toru.
 *
 * Gdy tor jest zamknięty w pętlę (`clip.closed`), `clipDuration` dolicza
 * realne przęsło powrotne z ostatniej klatki na pierwszą (patrz
 * `meanSpan`/`clipDuration` w anim/clip.js) — to nie ozdobnik, tor faktycznie
 * przez ten czas interpoluje z powrotem do klatki 1 przy odtwarzaniu w pętli
 * (Scene.jsx zawija czas dopiero po `clipDuration`, nie po czasie ostatniej
 * klatki). Na timeline pokazujemy je PODZIELONE: pół przęsła przed klatką 1,
 * pół za ostatnią — jak na okręgu przeciętym w miejscu szwu N→1 (właściciel).
 * Bez pętli `closeSpan` wychodzi 0 i znaczniki wracają na same krańce.
 */
export function computeTrackTicks(clip) {
  const keys = clip.keys;
  const start = keys[0].t;
  // `|| 1` chroni przed dzieleniem przez zero przy jednej klatce — TrackBar
  // i tak nie renderuje wtedy timeline'u (patrz `clipDuration(clip) <= 0`),
  // ale funkcja ma zostać bezpieczna sama w sobie.
  const openDuration = keys[keys.length - 1].t - start || 1;
  const duration = clipDuration(clip) || openDuration;
  const closeSpan = duration - openDuration;
  const dense = keys.length > DENSE_THRESHOLD;
  const pct = (t) => ((t + closeSpan / 2) / duration) * 100;
  const ticks = keys.map((k, i) => ({
    index: i,
    pct: pct(k.t - start),
    hasTune: Boolean(k.tune),
    label: String(i + 1),
  }));
  return { ticks, dense, duration, closeSpan, pct };
}
