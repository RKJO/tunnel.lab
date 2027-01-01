import { clipDuration } from '../anim/clip.js';

/** Tyle sekund lot stoi na klatce z rysunkiem (właściciel 1.01.2027), zanim poleci dalej. */
export const HOLD = 3;

/** Krok zegara lotu: `{ time, hold, end }`. `stops` = chwile z rysunkiem; z tej, na której stoi, rusza od razu. */
export function stepClock({ time, step, start, duration, loop, stops = [] }) {
  const end = start + duration;
  const first = (from, to) => Math.min(...stops.filter((s) => s > from && s <= to));
  const next = time + step;
  const stop = first(time, Math.min(next, end));
  if (stop < Infinity) return { time: stop, hold: true };
  if (next < end) return { time: next };
  if (!loop) return { time: end, end: true };
  const again = start + ((next - start) % duration);
  const early = first(start - 1e-6, again);
  return early < Infinity ? { time: early, hold: true } : { time: again };
}

/**
 * Granice wspólnego zegara formacji (Scene.jsx). Flyer z `dt` startuje o `dt`
 * później względem startu Figury (lot za liderem, spec ustalenie 12) — więc
 * i zegar musi grać dłużej, inaczej P#2 byłby ucięty przed końcem swojego Toru.
 */
export function clockBounds(flyers) {
  if (!flyers.length) return { start: 0, duration: 0 };
  const starts = flyers.map((f) => f.clip.waypoints[0].t + (f.dt ?? 0));
  const start = Math.min(...starts);
  const end = Math.max(...flyers.map((f, i) => starts[i] + clipDuration(f.clip)));
  return { start, duration: end - start };
}
