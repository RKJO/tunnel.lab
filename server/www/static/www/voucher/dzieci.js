// Imię na kartach dziecka (www/karty.py, KID_CARDS): na pelerynie, na banerze samolotu i z wielkich
// liter, na których siedzą dzieci. Reszta karty to gotowe obrazy z katalogu dzieci/.
import syne from './dzieci/litery-syne.js';

const { sin, cos, PI, min, max } = Math;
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

// Baner za samolotem: wstęga faluje, a litery wyginają się razem z nią.
let count = 0; // na jednym wydruku bywa kilka banerów, każdy z własną maską
function banner(name) {
  const clip = `wstega-${count++}`;
  const INK = '#1b1d45', RED = '#ef3b24', FOLD = '#c4231c', X0 = 46, WIDE = 466, N = 70, o = outline(name);
  const start = 0.065, room = 0.805 * WIDE, ratio = o ? o.w / o.h : 4;
  const H = min(112, room / (0.52 * ratio)); // długie imię: litery węższe najwyżej do 52%, potem niższe
  const w = min(room, 1.12 * H * ratio), pad = (room - w) / 2 / WIDE, h = max(H * 0.5 + 23, 58);
  const at = (u, v) => {
    const wave = 2 * PI * 1.55 * u;
    const y = 353 + 34 * sin(PI * min(u, 1)) - 46 * (max(0, u - 0.82) / 0.18) ** 2.2 * (1.2 - 0.75 * v) + 9 * sin(wave + 0.24 * PI) * (0.55 + 0.8 * v);
    return [X0 + WIDE * (u - 0.035 * sin(2 * PI * u)) + 9 * sin(wave + 0.6 * PI) * (v - 0.5), y + (v - 0.5) * 2 * h * (1 - 0.1 * cos(2 * PI * u))];
  };
  const steps = [...Array(N + 1).keys()].map((i) => i / N), end = 0.985;
  const ribbon = poly([...steps.map((t) => at(end * t, 0)), at(0.925, 0.5), ...steps.map((t) => at(end * (1 - t), 1))]);
  const fold = ([a, b]) => path(poly([...steps.map((t) => at(a + 0.035 * (t - 0.5) + 0.012 * sin(PI * t), t)), ...steps.map((t) => at(b + 0.035 * (0.5 - t) - 0.5 * (b - a) * (1 - t), 1 - t))]), FOLD);
  const hem = (v) => path(poly(steps.map((t) => at(0.03 + 0.87 * t, v)), ''), 'none', '#ff8a6b', 2, 'stroke-dasharray="7 6"');
  const [ax, ay] = at(0, 0), [bx, by] = at(0, 1), ty = ay - 46;
  const text = o?.contours.map((c) => poly(c.map(([u, v]) => at(start + pad + (u * w) / WIDE, 0.5 + ((v - 0.5) * H) / (2 * h))))).join('');
  return path(`M${ax},${ay}C${ax - 14},${ay - 34} 50,${ay - 66} 104,${ay - 74}L112,${ay - 18}C84,${ay - 14} 60,${ay + 22} ${bx},${by - 20}Z`, '#8f1420', INK, 4)
    + path(`M104,${ty - 28}L168,208L111,${ty + 28}`, 'none', INK, 3) + path(`M103,${ty - 32}L112,${ty + 32}`, 'none', INK, 11) + path(`M103,${ty - 32}L112,${ty + 32}`, 'none', '#fff3d8', 5)
    + path(ribbon, INK, INK, 11, 'transform="translate(1,3)"') + `<clipPath id="${clip}"><path d="${ribbon}"/></clipPath>` + path(ribbon, RED)
    + `<g clip-path="url(#${clip})">${[[-0.02, 0.045], [0.27, 0.36], [0.6, 0.67], [0.9, 0.97]].map(fold).join('')}</g>` + path(ribbon, 'none', INK, 3.2) + hem(0.055) + hem(0.945)
    + (o ? path(text, INK, INK, 13, 'transform="translate(2,5)"') + path(text, '#fff3d8', INK, 9) + path(text, '#fff3d8') : written(270, 405, 360, 90, INK));
}

// Własne litery z grubych kresek na siatce wysokiej na 100: [szerokość, ścieżka].
const O = 'M30,0C12,0 0,16 0,50C0,84 12,100 30,100C48,100 60,84 60,50C60,16 48,0 30,0Z', C = 'M56,16C50,5 41,0 31,0C12,0 0,18 0,50C0,82 12,100 31,100';
const LETTERS = {
  A: [64, 'M0,100L32,0L64,100M14,66L50,66'], B: [52, 'M0,0L0,100L28,100C60,100 60,49 28,49L0,49M28,49C54,49 54,0 26,0L0,0'],
  C: [56, `${C}C42,100 51,94 56,84`], D: [58, 'M0,0L0,100L20,100C70,100 70,0 20,0Z'], E: [46, 'M46,0L0,0L0,100L46,100M0,50L36,50'],
  F: [46, 'M46,0L0,0L0,100M0,50L36,50'], G: [60, `${C}C48,100 60,88 58,56L36,56`], H: [52, 'M0,0L0,100M52,0L52,100M0,50L52,50'],
  I: [0, 'M0,0L0,100'], J: [40, 'M40,0L40,72C40,108 0,108 0,76'], K: [52, 'M0,0L0,100M50,0L2,58M18,42L52,100'], L: [44, 'M0,0L0,100L44,100'],
  M: [70, 'M0,100L4,0L35,60L66,0L70,100'], N: [56, 'M0,100L0,0L56,100L56,0'], O: [60, O], P: [52, 'M0,100L0,0L26,0C60,0 60,56 26,56L0,56'],
  Q: [60, `${O}M36,72L62,102`], R: [54, 'M0,100L0,0L26,0C58,0 58,52 26,52L0,52M28,52L54,100'],
  S: [55, 'M50,14C44,4 34,0 26,0C10,0 2,10 2,24C2,40 14,45 28,50C44,55 54,62 54,77C54,92 42,100 27,100C15,100 6,95 1,86'],
  T: [56, 'M0,0L56,0M28,0L28,100'], U: [54, 'M0,0L0,68C0,111 54,111 54,68L54,0'], V: [60, 'M0,0L30,100L60,0'], W: [84, 'M0,0L20,100L42,30L64,100L84,0'],
  X: [54, 'M0,0L54,100M54,0L0,100'], Y: [58, 'M0,0L29,50L58,0M29,50L29,100'], Z: [52, 'M2,0L52,0L0,100L52,100'], '-': [26, 'M0,56L26,56'], '!': [0, 'M0,0L0,62M0,100L0.1,100'], '.': [0, 'M0,100L0.1,100'], ',': [6, 'M6,98L0,114'],
  "'": [0, 'M0,0L0,16'], '’': [0, 'M0,0L0,16'], '+': [34, 'M0,56L34,56M17,39L17,73'], ' ': [20, ''],
};
const ACUTE = 'ĆŃÓŚŹ', HIGH = `${ACUTE}Ż`;
function letter(ch) {
  const [w, d] = LETTERS[ch === 'Ł' ? 'L' : /[ĄĘĆŃÓŚŹŻ]/.test(ch) ? ch.normalize('NFD')[0] : ch] ?? [];
  if (d === undefined) return null;
  if (ACUTE.includes(ch)) return [w, `${d}M${w / 2},-25L${w / 2 + 13},-36`];
  if (ch === 'Ż') return [w, `${d}M${w / 2},-31L${w / 2 + 0.1},-31`];
  if (ch === 'Ą' || ch === 'Ę') return [w, `${d}M${w},100C${w - 14},108 ${w - 12},126 ${w + 4},120`];
  return [w, ch === 'Ł' ? `${d}M-8,60L22,40` : d];
}
function giant(name) {
  const INK = '#1a1640', T = 27, chars = [...name.toUpperCase().replace(/\s/g, ' ')], glyphs = chars.map(letter);
  const known = glyphs.every(Boolean), boxes = [], layers = ['', '', '', ''], long = chars.length > 6;
  if (known) {
    const sum = glyphs.reduce((n, [w]) => n + w, 0), gaps = chars.length - 1;
    const gap = max(T + 8, min(105, (340 - sum) / max(1, gaps))), total = sum + gap * gaps, base = (long ? 322 : 346) - (/[ĄĘ]/.test(name.toUpperCase()) ? 22 : 0);
    // Nad literami (i znakami nad nimi) zostaje 188 px na dzieci. Długie imię: litery węższe, za to wyciągnięte w pionie.
    const high = 100 + (chars.some((ch) => HIGH.includes(ch)) ? 36 : 0), room = base - 188;
    const s = min(room / (high + T / 2 + 4), (long ? 700 : 650) / (total + T + 16)), tall = min(1.45, (room / s - T / 2 - 4) / high);
    let x = 0;
    glyphs.forEach(([w, d], i) => {
      const u = long ? (2 * (x + w / 2)) / total - 1 : 0, left = 365 - (total * s) / 2 + x * s;
      const top = base - 100 * tall * s + [0, -4, 2, -3, 2][i % 5] + 22 * u * u, turn = [-4, 3, -2, 4, -3, 3][i % 6] * (long ? 0.5 : 1) + u * 7;
      const shape = d.replace(/(-?[\d.]+),(-?[\d.]+)/g, (_, px, py) => `${px},${(py * tall).toFixed(1)}`);
      const stroke = (color, width, dx = 0, dy = 0, more = '') => `<g transform="translate(${left},${top}) scale(${s}) rotate(${turn},${w / 2},${50 * tall}) translate(${dx},${dy})">${path(shape, 'none', color, width, more)}</g>`;
      layers[0] += stroke(INK, T + 15, 4, 13) + stroke(INK, T + 15) + stroke(INK, T + 15, 2, 7);
      layers[1] += stroke('#ef4a32', T, 4, 13) + stroke('#ef4a32', T, 2, 7);
      layers[2] += stroke(INK, T + 6) + stroke('#ffc933', T);
      layers[3] += stroke('#fff', 5, -6, -6, 'stroke-dasharray="26 200" opacity=".85"');
      const flat = top - (T / 2 + 4) * s;
      if (d) boxes.push({ left, right: left + w * s, top: flat - (HIGH.includes(chars[i]) ? 36 * tall * s : 0), high: HIGH.includes(chars[i]) });
      x += w + gap;
    });
  }
  if (!boxes.length) boxes.push({ left: 95, right: 235, top: 225 }, { left: 495, right: 635, top: 225 });
  // Dzieci stoją na literach: głową w dół na pierwszej, siedzące na ostatniej, leżące nad środkiem.
  const k = 0.86, first = boxes[0], last = boxes.at(-1);
  const under = (x, half) => {
    const near = boxes.filter((b) => b.right > x - half && b.left < x + half);
    return min(...(near.length ? near : boxes).map((b) => b.top));
  };
  const kid = (file, x, y, turn, size) => `<image href="${new URL(`./dzieci/litery-${file}.svg`, import.meta.url)}" x="-180" y="-280" width="360" height="400" transform="translate(${x},${y}) rotate(${turn}) scale(${size})"/>`;
  const down = max(84 * k, (first.left + first.right) / 2), sit = min(730 - 107 * k, (last.left + last.right) / 2 + (last.high ? 10 : 0)), mid = (down + sit) / 2 - 6;
  // Dwie litery: na trójkę dzieci nie ma miejsca.
  return (sit - down < 300 ? '' : kid('lezy', mid, max(122 * k + 4, under(mid, 90 * k) - 66 * k), -4, 0.9 * k))
    + (known ? layers.join('') : written(365, 345, 560, 150, INK))
    + kid('glowa', down, max(214 * k + 3, under(down, 62 * k) + 4), -3, 0.75 * k)
    + kid('siedzi', sit, under(sit, 62 * k) - 7, 3, 0.86 * k);
}

export const DRAW = { bohater: hero, warkocze: hero, lotnicy: banner, litery: giant };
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
