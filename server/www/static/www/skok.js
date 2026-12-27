// Podstrona /skok/: trzy sceny sterowane przewijaniem (skok, pozycje, tunel).
const $ = id => document.getElementById(id), C = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), S = (p, a, b) => C((p - a) / (b - a)), E = t => t * t * (3 - 2 * t), L = (a, b, t) => a + (b - a) * t;
const show = (el, o) => { el.style.opacity = o; el.style.visibility = o > .002 ? 'visible' : 'hidden'; };
const move = (el, x, y, s = 1, r = 0) => { el.style.transform = `translate3d(${x}px,${y}px,0) rotate(${r}deg) scale(${s})`; };
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

// Ruch w wietrze jak w studiu (`src/scene/windIdle.js`): te same częstotliwości, ale na gotowej klatce. Całe ciało buja się
// i przechyla, a im dalej od tułowia, tym mocniej pracują ręce i nogi; każda strona ciała ma inną fazę.
const VERT = 'attribute vec2 p; varying vec2 v; void main() { v = p * vec2(.5, -.5) + .5; gl_Position = vec4(p, 0., 1.); }';
const FRAG = `precision highp float; varying vec2 v; uniform sampler2D a, b; uniform float t, asp, wipe, size, k; uniform vec2 mid;
float w(float f, float ph) { return sin((t * f + ph) * 6.2832); }
vec2 rot(vec2 q, float g) { return vec2(q.x * cos(g) - q.y * sin(g), q.x * sin(g) + q.y * cos(g)); }
void main() {
  vec2 q = (v - mid) * vec2(asp, 1.) / size;
  q -= k * vec2(w(.53, .29) * .016 + w(.23, .1) * .01, w(.37, 0.) * .02);
  q = rot(q, k * (w(.71, .37) * .03 + w(.29, .6) * .02));
  float far = smoothstep(.05, .42, length(q));
  float g = far * k * (w(.71, q.x * .9 + q.y * .5) * .05 + w(1.17, q.y * 1.1 - q.x * .6 + .17) * .035 + w(1.43, q.x * 1.3 + .23) * .02);
  q = rot(q, g); q *= 1. + far * k * w(.89, q.x + q.y + .31) * .018;
  vec2 u = q * size / vec2(asp, 1.) + mid;
  vec4 c = mix(texture2D(a, u), texture2D(b, u), 1. - smoothstep(wipe, wipe + .05, u.x));
  gl_FragColor = u.x < 0. || u.y < 0. || u.x > 1. || u.y > 1. ? vec4(0.) : c;
}`;
function body(cv, { mid = [.5, .5], size = 1 } = {}) {
  const gl = cv.getContext('webgl'); let U, on = [];
  const init = () => {
    const pr = gl.createProgram();
    for (const [type, code] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) { const s = gl.createShader(type); gl.shaderSource(s, code); gl.compileShader(s); gl.attachShader(pr, s); }
    gl.linkProgram(pr); gl.useProgram(pr); U = n => gl.getUniformLocation(pr, n);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const at = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    ['a', 'b'].forEach((n, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v); gl.uniform1i(U(n), i); });
    gl.uniform2f(U('mid'), ...mid); gl.uniform1f(U('size'), size); gl.uniform1f(U('asp'), cv.width / cv.height); gl.uniform1f(U('k'), still ? 0 : 1); on = [];
    const [T, X] = [U('t'), U('wipe')]; U = { T, X };
  };
  // telefon potrafi zabrać kontekst uśpionej karcie
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); U = null; }); cv.addEventListener('webglcontextrestored', init);
  if (gl) init();
  return (a, b = null, wipe = -1) => {
    if (!a) return;
    if (!gl) { const x = cv.getContext('2d'); x.clearRect(0, 0, cv.width, cv.height); x.drawImage(wipe > .4 ? b : a, 0, 0, cv.width, cv.height); return; }
    if (!U) return;
    [a, b].forEach((im, i) => { if (im && on[i] !== im) { gl.activeTexture(gl.TEXTURE0 + i); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im); on[i] = im; } });
    gl.uniform1f(U.T, performance.now() / 1000); gl.uniform1f(U.X, wipe); gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}
const pic = async src => { const i = new Image(); i.src = src; await i.decode(); return i; };
const BASE = new URL('skok/', import.meta.url);
// klatki sylwetki: najpierw co ósma, potem reszta; rysujemy najbliższą wczytaną
function film(cv, file, n) {
  const im = [], draw = body(cv); let on = false;
  const show = f => { f = Math.round(C(f, 0, n - 1)); for (let d = 0; d < n; d++) for (const k of [f - d, f + d]) if (im[k]) return draw(im[k]); };
  show.load = async () => { if (on) return; on = true;
    let src; try { src = await (await fetch(new URL(file, BASE))).json(); } catch { setTimeout(() => { on = false; }, 5000); return; }
    const q = [...Array(n).keys()].sort((a, b) => (a % 8 ? a % 2 ? 2 : 1 : 0) - (b % 8 ? b % 2 ? 2 : 1 : 0));
    await Promise.all([...Array(6)].map(async () => { while (q.length) { const k = q.shift(); im[k] = await pic('data:image/webp;base64,' + src[k]).catch(() => null); } })); };
  return show;
}
const duo = body($('bFly'), { mid: [.375, .5], size: .85 }), suits = []; let suitsOn = false;
const loadSuits = () => { if (suitsOn) return; suitsOn = true; Promise.all(['lotnik', 'niebo'].map(async (n, i) => { suits[i] ??= await pic(new URL(n + '.webp', BASE)); })).catch(() => setTimeout(() => { suitsOn = false; }, 5000)); };
const fa = film($('aFilm'), 'gora.json', 48), fc = film($('cFilm'), 'poz.json', 96);
// chmura mijana w pionie (B, C): y od dołu do góry ekranu, szybkość z długości odcinka
const rise = (el, p, a, b, xv, wv, W, H, o = 1) => { const t = (p - a) / (b - a), w = wv * Math.max(W, H * .9); el.style.width = w + 'px'; show(el, t > -.05 && t < 1.05 ? o : 0); move(el, xv * W - w / 2, L(.5 * H + 20, -.5 * H - w * .7, t)); };
// chmura mijana przy patrzeniu w dół (A): rośnie i ucieka od środka
const pass = (el, p, a, b, dx, dy, W, H) => { const t = S(p, a, b), z = 1 / (1.06 - t), M = Math.max(W, H), w = .16 * M; el.style.width = w + 'px'; show(el, Math.min(S(t, 0, .12), 1 - S(t, .86, 1))); move(el, dx * M * z - w / 2, dy * M * z - w / 3, z); };

const G = [4000, 2400, 1450], alt = h => $('altNum').textContent = Math.round(h / 10) * 10 + ' m';
const pol = (a, r) => [100 + r * Math.sin(a * Math.PI / 180), 100 - r * Math.cos(a * Math.PI / 180)], arc = (a, b) => `M${pol(a, 81)}A81 81 0 0 1 ${pol(b, 81)}`;
$('zoneR').setAttribute('d', arc(0, 72)); $('zoneY').setAttribute('d', arc(72, 108));
$('ticks').innerHTML = [...Array(25).keys()].map(i => { const a = i * 14.4, [x, y] = pol(a, 74), [u, v] = pol(a, i % 5 ? 69 : 64); return `<path d="M${x} ${y}L${u} ${v}" stroke="#14110f" stroke-width="${i % 5 ? 1.5 : 3}"/>` + (i % 5 ? '' : `<text x="${pol(a, 51)[0]}" y="${pol(a, 51)[1] + 6}">${i / 5}</text>`); }).join('');

const scenes = {
  a(p, W, H) {
    const tall = W / H < .75, go = S(p, .205, .3), z = 1 + 5 * go * go * go + .06 * S(p, 0, .2);
    move($('aSky'), 0, 0, 1.02 + .3 * go * go);
    move($('wall'), 0, 0, z); move($('shut'), 0, -E(S(p, .05, .15)) * H * (tall ? .42 : .95) * z, z); show($('shut'), p < .2 ? 1 : 0);
    show($('red'), 1 - S(p, .125, .135)); show($('aDoor'), 1 - S(p, .285, .3)); show($('aScrim'), 1 - S(p, .2, .23));
    show($('aWhite'), Math.min(S(p, .255, .3), 1 - S(p, .315, .375)));
    show($('aDown'), p > .3 ? 1 : 0);
    const t = S(p, .3, .9), h = L(4000, 1500, t), tw = L(-6, 8, t);
    G.forEach((g, i) => { const el = $('g' + i); show(el, i ? S(h, G[i] * 1.16, G[i] * 1.02) : 1); move(el, 0, 0, g / h, tw); });
    pass($('ac0'), p, .36, .62, -.2, .13, W, H); pass($('ac1'), p, .46, .72, .17, -.13, W, H); pass($('ac2'), p, .55, .8, .22, .1, W, H); pass($('ac3'), p, .62, .8, -.09, -.12, W, H);
    fa(t * 47); const near = 1 - E(S(p, .3, .44));
    move($('aFilm'), W * (W < H ? 0 : .13 * S(p, .34, .42)) + Math.sin(t * 7) * W * .012, H * (tall ? L(-.12, -.2, S(p, .82, .9)) : -.06) - near * H * .06, 1 + near * .9 - .12 * t);
    show($('alti'), S(p, .34, .38)); $('needle').setAttribute('transform', `rotate(${h * .072} 100 100)`); alt(h);
  },
  b(p, W, H) {
    const tall = W / H < .75, k = tall ? .5 : 1, out = S(p, .42, .8);
    show($('sala'), 1 - E(S(p, .16, .42))); const z = 1.02 + .1 * S(p, 0, .42) + 4 * out * out * out;
    move($('sala'), 0, 0, z); move($('rama'), 0, 0, z); show($('rama'), 1 - S(p, .62, .78));
    move($('bSky'), 0, H * L(.05, -.05, p), 1.12);
    // zamiana kombinezonu idzie po ciele od głowy do stóp (sylwetka zajmuje 14–61% szerokości warstwy)
    if (suits[1]) duo(suits[0], suits[1], L(.04, .66, S(p, .32, .5)));
    move($('bFly'), (tall ? .222 * H * k : .15 * W * E(S(p, .5, .85))), H * (Math.sin(p * 16) * .008 - (tall ? .06 : .09 * E(S(p, .5, .85)))), k * L(1, 1.28, E(S(p, .4, .9))));
    rise($('bc0'), p, .25, 1.35, -.28, .42, W, H, S(p, .2, .3)); rise($('bc1'), p, .35, 1.2, .33, .5, W, H); rise($('bc2'), p, .55, .95, -.42, .95, W, H);
  },
  c(p, W, H) {
    move($('cSky0'), 0, H * L(.05, 0, S(p, 0, .56)), 1.12); move($('cSky1'), 0, H * L(.05, -.03, S(p, .5, 1)), 1.12); show($('cSky1'), p > .52 ? 1 : 0);
    show($('cWhite'), .96 * Math.min(S(p, .455, .515), 1 - S(p, .525, .6)));
    const t = S(p, 0, .9), h = L(4000, 1500, t); $('cAlt').textContent = Math.round(h / 10) * 10 + ' m';
    fc(t * 95);
    const end = E(S(p, .84, .95)), tall = W / H < .75;
    move($('cFilm'), Math.sin(t * 9) * W * .03 * (1 - end) + end * W * (tall ? 0 : .2), H * (-.03 + Math.sin(t * 13) * .012 - (tall ? .14 * end : 0)), 1 - (tall ? .15 * end : 0));
    document.querySelectorAll('.sk-word').forEach((el, i) => { const u = (t - (i + .42) / 4) * 4; move(el, 0, -u * H * .95 - el.offsetHeight / 2); show(el, Math.min(S(u, -.5, -.32), 1 - S(u, .5, .62))); });
    document.querySelectorAll('.sk-pos span').forEach((el, i) => show(el, C(3 - Math.abs(t * 4 - i - .45) * 6)));
    show($('cMeta'), 1 - S(p, .88, .92));
    rise($('cc0'), p, -.2, .6, -.3, .3, W, H); rise($('cc1'), p, .05, .75, .32, .4, W, H); rise($('cc2'), p, .4, 1.1, -.3, .42, W, H);
    rise($('cc3'), p, .1, .27, .62, 1.0, W, H); rise($('cc4'), p, .62, .84, -.44, 1.2, W, H);
  },
};
// ograniczony ruch: scena to jeden obraz, a wszystkie teksty stoją pod nim
if (still) document.querySelectorAll('.sk-t').forEach(t => t.closest('.sk-scene').append(t));
const list = [...document.querySelectorAll('.sk-scene')].map(el => ({ el, fn: scenes[el.dataset.scene], cur: null, texts: still ? [] : [...el.querySelectorAll('[data-t]')].map(t => [t, t.dataset.t.split(' ').map(Number)]) }));
let before = 0;
function tick(now) {
  const dt = Math.min(.1, (now - before) / 1000), W = innerWidth, H = innerHeight; before = now;
  for (const s of list) {
    const r = s.el.getBoundingClientRect();
    if (r.top < 3 * H && r.bottom > -H) ({ a: fa.load, b: loadSuits, c: fc.load })[s.el.dataset.scene]();
    if (r.top > H || r.bottom < 0) { s.cur = null; continue; }
    const to = still ? +s.el.dataset.still : C(-r.top / (r.height - H));
    s.cur = s.cur === null || Math.abs(to - s.cur) < 2e-5 ? to : s.cur + (to - s.cur) * (1 - Math.exp(-dt * 9));
    s.fn(s.cur, W, H);
    for (const [el, [a, b, c, d]] of s.texts) { const i = S(s.cur, a, b), o = S(s.cur, c, d); show(el, Math.min(i, 1 - o)); move(el, 0, ((1 - E(i)) - E(o)) * 60); }
  }
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
