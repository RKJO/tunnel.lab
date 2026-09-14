/**
 * Powyżej tylu klatek pojedyncze numerowane znaczniki na timeline zlewałyby
 * się w nieklikalną kreskę (zmierzone: wzorce w FlightPathSection potrafią
 * wstawić kilkadziesiąt klatek na raz, np. "Krąg"). Powyżej progu TrackTimeline
 * pokazuje tylko pasek gęstości + rozwijaną listę zamiast pojedynczych znaczników.
 */
export const DENSE_THRESHOLD = 20;

/** Pozycje znaczników klatek na timeline, jako procent szerokości toru. */
export function computeTrackTicks(clip) {
  const keys = clip.keys;
  const start = keys[0].t;
  // `|| 1` chroni przed dzieleniem przez zero przy jednej klatce — TrackBar
  // i tak nie renderuje wtedy timeline'u (patrz `clipDuration(clip) <= 0`),
  // ale funkcja ma zostać bezpieczna sama w sobie.
  const duration = keys[keys.length - 1].t - start || 1;
  const dense = keys.length > DENSE_THRESHOLD;
  const ticks = keys.map((k, i) => ({
    index: i,
    pct: ((k.t - start) / duration) * 100,
    hasTune: Boolean(k.tune),
    label: String(i + 1),
  }));
  return { ticks, dense, duration };
}
