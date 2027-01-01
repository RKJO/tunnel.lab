// Podstrona /skok/: film (43 s, co trzecia klatka) sterowany przewijaniem.
// Paczka h0..h7 / v0..v7 to co ósma klatka WebP: uint32 LE z liczbą klatek, ich długości, potem same obrazy.
const N = 346, PACKS = 8, SECONDS = 1036 / 24, STILL = 240;  // STILL: lot w tunelu, leży w pierwszej paczce
const $ = id => document.getElementById(id), C = v => Math.max(0, Math.min(1, v));
const scene = $('skScene'), cv = $('skFilm'), ctx = cv.getContext('2d'), info = $('skLoad');
const texts = [...document.querySelectorAll('.sk-t')].map(el => [el, el.dataset.t.split(' ').map(Number)]);
const tall = matchMedia('(max-aspect-ratio: 3/4)'), cut = () => (tall.matches ? 'v' : 'h'), side = cut();
// po obrocie potrzebny jest drugi kadr filmu (przewinięcie zostaje); chwilowa zmiana okna nie przeładowuje
tall.addEventListener('change', () => setTimeout(() => cut() !== side && location.reload(), 400));
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const url = new URL(import.meta.url), frames = [];
let count = 0, cur = 0, last = '';

async function load(k) {
  let buf, sizes;
  while (!sizes) {
    try {
      const r = await fetch(new URL(`skok/${side}${k}.bin${url.search}`, url));
      if (!r.ok) throw new Error(r.status);
      buf = await r.arrayBuffer();
      sizes = new Uint32Array(buf, 4, new DataView(buf).getUint32(0, true));
    } catch { info.textContent = 'Czekam na połączenie…'; await new Promise(r => setTimeout(r, 5000)); }
  }
  let at = 4 + 4 * sizes.length;
  await Promise.all([...sizes].map(async (size, j) => {
    const im = new Image();
    im.src = URL.createObjectURL(new Blob([buf.slice(at, at += size)], { type: 'image/webp' }));
    await im.decode().catch(() => {});
    if (im.naturalWidth) frames[k + j * PACKS] = im;
    count++; last = '';
    info.textContent = count < N ? `Wczytuję obrazy: ${Math.round(count / N * 100)}%` : 'Przewiń, żeby skoczyć';
  }));
}

function draw(i) {
  while (i > 0 && !frames[i]) i--;
  const im = frames[i], d = Math.min(2, devicePixelRatio), W = Math.round(cv.clientWidth * d), H = Math.round(cv.clientHeight * d), key = [i, W, H].join();
  if (!im || key === last) return;
  last = key;
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  const z = Math.max(W / im.naturalWidth, H / im.naturalHeight), w = im.naturalWidth * z, h = im.naturalHeight * z;
  ctx.drawImage(im, (W - w) / 2, (H - h) / 2, w, h);
}

let before = 0;
function tick(now) {
  const dt = Math.min(.1, (now - before) / 1000), to = C(-scene.getBoundingClientRect().top / (scene.offsetHeight - cv.clientHeight));
  before = now;
  cur = Math.abs(to - cur) < 1e-4 ? to : cur + (to - cur) * (1 - Math.exp(-dt * 9));
  draw(Math.round(cur * (N - 1)));
  const t = cur * SECONDS;
  for (const [el, [a, b, c, d]] of texts) {
    const v = Math.min(C((t - a) / (b - a)), C((d - t) / (d - c)));
    el.style.opacity = v; el.style.visibility = v ? 'visible' : 'hidden';
  }
  info.hidden = count === N && cur > .02;
  requestAnimationFrame(tick);
}

if (still) {
  const show = () => draw(STILL);
  load(0).then(show); addEventListener('resize', show);
} else {
  requestAnimationFrame(tick);
  await load(0); await Promise.all([4, 2, 6].map(load)); await Promise.all([1, 3, 5, 7].map(load));
}
