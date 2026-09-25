import { clipDuration } from '../anim/clip.js';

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
