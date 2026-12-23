// Imię na kartach dziecka (www/karty.py, KID_CARDS): na pelerynie superbohatera. Reszta karty to gotowe obrazy z katalogu dzieci/.
import syne from './dzieci/litery-syne.js';

const { sin, min, max } = Math;
const path = (d, fill, stroke = 'none', w = 0, more = '') =>
  `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round" ${more}/>`;
const poly = (points, end = 'Z') => `M${points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join('L')}${end}`;

// Kontury napisu jako gęste łamane w ramce 0–1 (v w dół), żeby dało się je wyginać. Brak litery = null.
function outline(text) {
  const contours = [];
  let x = 0;
  for (const ch of text.replace(/\s/g, ' ')) {
    const [width, d] = syne[ch] ?? [];
    if (d === undefined) return null;
    let points, from;
    const curve = (n, at) => { for (let i = 1; i <= n; i++) points.push(at(i / n)); };
    const line = ([ax, ay], [bx, by]) => curve(12, (t) => [ax + (bx - ax) * t, ay + (by - ay) * t]);
    const close = () => points && line(from, points[0]);
    for (const [, op, list] of d.matchAll(/([MLQ])([^MLQ]+)/g)) {
      const [a, b, c, e] = list.split(',').map(Number);
      const start = from, to = op === 'Q' ? [x + c, e] : [x + a, b];
      if (op === 'M') { close(); contours.push((points = [to])); }
      if (op === 'L') line(start, to);
      if (op === 'Q') curve(8, (t) => [(1 - t) ** 2 * start[0] + 2 * (1 - t) * t * (x + a) + t * t * to[0], (1 - t) ** 2 * start[1] + 2 * (1 - t) * t * b + t * t * e]);
      from = to;
    }
    close();
    x += width;
  }
  const all = contours.flat(), xs = all.map((p) => p[0]), ys = all.map((p) => p[1]);
  const [x0, x1, y0, y1] = [xs, ys].flatMap((v) => [v.reduce((a, b) => min(a, b), Infinity), v.reduce((a, b) => max(a, b), -Infinity)]);
  if (!all.length) return null;
  return { w: x1 - x0, h: y1 - y0, contours: contours.map((c) => c.map(([px, py]) => [(px - x0) / (x1 - x0), (y1 - py) / (y1 - y0)])) };
}
// Imię z literami spoza zestawu (np. „Šárka”, cyrylica): zwykły tekst w polu; `draw` wstawia go przez textContent.
const written = (x, y, width, size, ink) => `<text x="${x}" y="${y}" data-width="${width}" text-anchor="middle" fill="#fff6e6" stroke="${ink}" stroke-width="9" paint-order="stroke" stroke-linejoin="round" style="font:800 ${size}px Syne,'DM Sans',sans-serif"/>`;

// Peleryna: górny brzeg (x, y) i proste boki. Napis maleje, aż każdy punkt liter leży na materiale.
const HEM = [[82, 54], [99, 46], [130, 35], [210, 41], [250, 38], [290, 16], [330, 10], [370, 23], [410, 35], [450, 31], [490, 20], [530, 20], [570, 52], [647, 58]];
function onCape([x, y], edge, deep) {
  const i = HEM.findIndex(([hx]) => hx > x);
  if (i < 1) return false;
  const [[ax, ay], [bx, by]] = [HEM[i - 1], HEM[i]], low = y + deep;
  return y - edge > ay + ((by - ay) * (x - ax)) / (bx - ax) && x - edge > 90 + (low - 66) * 1.01 && x + edge < 647 - (low - 66) * 0.615;
}
function hero(name) {
  const INK = '#1d1238', o = outline(name);
  if (!o) return written(376, 135, 350, 90, INK);
  for (let w = 470; w > 40; w -= 6) {
    // Długie imię: litery wyciągnięte w pionie najwyżej o połowę.
    const flat = (w * o.h) / o.w, h = min(126, flat * min(1.5, max(1, 100 / flat))), edge = h * 0.05 + 4, bend = 26 * min(1, w / 400);
    for (let top = 40; top < 110; top += 4) {
      const at = ([u, v]) => {
        const k = 2 * u - 1, a = (k * 4 * bend) / w; // litery stoją prostopadle do łuku
        return [377 + (k * w) / 2 + sin(a) * h * (0.5 - v), top + bend * k * k + h * v];
      };
      if (!o.contours.every((c) => c.every((p) => onCape(at(p), edge, h * 0.06)))) continue;
      const d = o.contours.map((c) => poly(c.map(at))).join('');
      return path(d, INK, INK, h * 0.1, `transform="translate(0,${h * 0.055})"`) + path(d, INK, INK, h * 0.1) + path(d, '#fff6e6');
    }
  }
  return '';
}

export const DRAW = { bohater: hero, warkocze: hero };
export const draw = (root) => root.querySelectorAll('[data-rysuj]').forEach((svg) => {
  const box = svg.parentElement.querySelector('.k-imie');
  const name = box.matches('.k-imie--brak') ? 'Lecimy!' : box.textContent.trim();
  if (svg.dataset.name === name && !svg.querySelector('text')) return; // zmieniły się tylko życzenia
  svg.dataset.name = name;
  svg.innerHTML = DRAW[svg.dataset.rysuj](name);
  const text = svg.querySelector('text');
  if (!text) return;
  text.textContent = name;
  const size = parseFloat(text.style.fontSize);
  text.style.fontSize = `${size * min(1, text.dataset.width / text.getComputedTextLength())}px`;
});
