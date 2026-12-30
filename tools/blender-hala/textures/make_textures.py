"""Tunnel.Lab scenery textures. Deterministic (SEED). Run: python make_textures.py [name ...]
Everything is built on periodic noise (gaussian_filter mode='wrap'), so tiles are seamless by construction.
Colours are authored and stored in sRGB. oak-rough is linear data."""
import sys, zlib, tempfile, os
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy.ndimage import gaussian_filter, map_coordinates

SEED = 20261230
OUT = Path(__file__).resolve().parent
FONTS = Path(__file__).resolve().parents[3] / 'server/www/static/www/fonts'

def rng(name): return np.random.default_rng([SEED, zlib.crc32(name.encode())])
def hexc(h): return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], float) / 255
def noise(r, n, sy, sx):
    a = gaussian_filter(r.standard_normal((n, n)), (sy, sx), mode='wrap')
    return (a - a.mean()) / a.std()
def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def down(a, k):
    h, w = a.shape[:2]
    return a.reshape(h // k, k, w // k, k, *a.shape[2:]).mean((1, 3))
def ramp(m, stops):
    """m in 0..1 -> colour through (position, hex) stops"""
    p = [s[0] for s in stops]; c = np.stack([hexc(s[1]) for s in stops])
    return np.stack([np.interp(m, p, c[:, i]) for i in range(3)], -1)
def save(a, name, q):
    im = a if isinstance(a, Image.Image) else Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8))
    im.save(OUT / name, 'WEBP', quality=q, method=6)
    print(f'{name:24s} {im.size} {(OUT / name).stat().st_size / 1024:6.1f} KB')

# ---------------------------------------------------------------- oak
def oak():
    r = rng('oak'); N = 2048; MM = 2400 / N; ROWS, PER = 15, 2; W, L = 2400 / ROWS, 2400 / PER
    y, x = np.meshgrid((np.arange(N) + .5) * MM, (np.arange(N) + .5) * MM, indexing='ij')
    row = np.minimum((y / W).astype(int), ROWS - 1)
    # end joints: neighbouring rows differ by at least ~0.25 m
    off = np.zeros(ROWS); off[0] = r.uniform(0, L)
    for i in range(1, ROWS):
        while True:
            off[i] = r.uniform(0, L)
            d = [abs((off[i] - off[j] + L / 2) % L - L / 2) for j in ([i - 1, 0] if i == ROWS - 1 else [i - 1])]
            if min(d) > 230: break
    xs = (x - off[row]) % 2400
    pid = row * PER + np.minimum((xs / L).astype(int), PER - 1)
    px, py = xs % L, y - row * W                     # local plank coordinates, mm
    n = ROWS * PER
    P = lambda a: np.asarray(a)[pid]
    ox, oy = P(r.uniform(0, N, n)), P(r.uniform(0, N, n))
    def samp(a, sx=1.): # noise field looked up with a private offset per plank
        return map_coordinates(a, [(py / MM + oy) % N, (px / MM * sx + ox) % N], order=1, mode='grid-wrap')
    broad  = samp(noise(r, N, 10, 170))              # broad colour streaks
    broad2 = samp(noise(r, N, 28, 260))
    warp   = samp(noise(r, N, 16, 110))
    wob    = samp(noise(r, N, 5, 50))
    fine   = samp(noise(r, N, .8, 34))               # fibre
    fine2  = samp(noise(r, N, 1.6, 60))
    # growth rings: distance to a tilted pith axis. Pith inside the plank = cathedral arches, far away = straight grain
    cath = r.random(n) < .27
    yc = np.where(cath, r.uniform(45, 115, n), 80 + r.choice([-1, 1], n) * r.uniform(150, 420, n))
    z0 = np.where(cath, r.uniform(18, 50, n), r.uniform(20, 120, n))
    kz = np.where(cath, r.uniform(.035, .075, n) , r.uniform(-.03, .03, n)); flip = r.random(n) < .5
    lx = np.where(P(flip), L - px, px)
    dy = py - P(yc) - P(r.uniform(-.02, .02, n)) * (px - L / 2)
    z = P(z0) + P(kz) * lx
    # small tight knots bend the rings around them
    knot = np.zeros((N, N)); push = np.zeros((N, N))
    for k in r.choice(n, 4, replace=False):
        kx, ky, s = r.uniform(200, 1000), r.uniform(45, 115), r.uniform(5, 8)
        d2 = ((px - kx) / 2.1) ** 2 + (py - ky) ** 2
        m = pid == k
        knot += m * np.exp(-d2 / (2 * s * s)); push += m * 16 * np.exp(-(((px - kx) / 3.6) ** 2 + (py - ky) ** 2) / (2 * (2.6 * s) ** 2))
    R = np.sqrt(dy ** 2 + z ** 2) + push + 3.2 * warp + .9 * wob
    ph = R / P(r.uniform(6.5, 10.5, n))
    t = ph - np.floor(ph)
    ring = smooth(0, .62, t) * (1 - smooth(.80, 1, t))            # soft dark late wood line, no hard edge
    ring *= P(np.where(cath, 1.35, .85)) * (.5 + .5 * smooth(-1.2, 1.2, samp(noise(r, N, 14, 90))))  # rings fade in and out
    # open pores: short dark dashes gathered on the ring lines
    smudge = smooth(.7, 2.7, samp(noise(r, N, 5, 60)))            # brown mineral streaks as in the photos
    smudge *= (.45 + .55 * smooth(-1, 1.1, samp(noise(r, N, 1.1, 24))))  # broken up by fibre, never a clean blob
    streak = smooth(.55, 2.4, samp(noise(r, N, 3.2, 150))) * (.55 + .45 * smooth(-1.2, 1, fine))  # long dark heart streaks
    pores = smooth(1.15, 2.5, samp(noise(r, N, .8, 11))) * (.22 + .5 * ring + .6 * smudge)
    tone = P(r.normal(0, 1, n).clip(-1.6, 1.6))
    m = (.40 + .034 * tone + .050 * broad + .036 * broad2 + .150 * (ring - .4) + .048 * fine + .034 * fine2
         + .30 * pores + .22 * smudge + .36 * knot + .20 * streak - .025)
    col = ramp(m.clip(0, 1), [(0, '#cfa77a'), (.25, '#bd9164'), (.45, '#a97c50'), (.7, '#825733'), (1, '#4e301b')])
    hue = P(r.normal(0, .006, n))[..., None] * np.array([1, 0, -1.3])
    col = col * (1 + hue)
    # joints: 1.2 mm V-groove with a soft shoulder, end joints fainter than long ones
    el, ee = np.minimum(py, W - py), np.minimum(px, L - px)
    g = np.maximum(.30 * np.exp(-(el / 1.4) ** 2), .30 * np.exp(-(ee / 1.3) ** 2))
    g = np.maximum(g, .07 * np.exp(-(np.minimum(el, ee) / 5) ** 2))
    col *= (1 - g)[..., None]
    print('plank joint u offsets, m:', (off / 1000).round(3).tolist())
    save(down(col, 2), 'oak.webp', 93)
    rough = .43 + .035 * broad + .05 * ring + .10 * pores + .05 * smudge + .25 * g + .02 * tone
    save(down(rough, 4), 'oak-rough.webp', 85)

# ---------------------------------------------------------------- loops: carpet and boucle
def loops(r, n, count, rad, aspect):
    """Height map of randomly turned yarn loops (toroidal max-splat)."""
    H = np.zeros((n, n)); ID = np.zeros((n, n)); R = int(rad * aspect * 1.6) + 2
    gy, gx = np.mgrid[-R:R + 1, -R:R + 1].astype(float)
    for _ in range(count):
        cy, cx, a, s, h, i = r.uniform(0, n), r.uniform(0, n), r.uniform(0, np.pi), r.uniform(.75, 1.25), r.uniform(.55, 1), r.random()
        iy, ix = int(cy), int(cx); u, v = gx - (cx - ix), gy - (cy - iy)
        p = (u * np.cos(a) + v * np.sin(a)) / (rad * aspect * s); q = (-u * np.sin(a) + v * np.cos(a)) / (rad * s)
        b = h * np.sqrt(np.clip(1 - p * p - q * q, 0, 1))
        Y, X = np.ix_((np.arange(-R, R + 1) + iy) % n, (np.arange(-R, R + 1) + ix) % n)
        w = b > H[Y, X]; H[Y, X] = np.where(w, b, H[Y, X]); ID[Y, X] = np.where(w, i, ID[Y, X])
    return H, ID

def carpet():
    r = rng('carpet'); n = 1024
    H, ID = loops(r, n, 90000, 3.1, 1.6)
    l = .70 + .55 * (H - H.mean()) + .16 * (ID - .5) + .13 * (ID > .94)
    l = down(l, 2) + 0.008 * noise(r, 512, 26, 26) + .018 * noise(r, 512, 7, 7)
    save(l[..., None] * hexc('#56575a')[None, None], 'carpet.webp', 80)

def fabric():
    r = rng('fabric'); n = 768
    H, ID = loops(r, n, 11000, 6.4, 2.5)
    l = down(H, 3); i = down(ID, 3)
    l = (l - l.mean()) / l.std(); l = np.clip(l, -2.6, 2)
    v = .75 + .078 * l + .11 * (i - i.mean()) + .015 * noise(r, 256, 12, 12)
    save(v + .75 - v.mean(), 'fabric.webp', 88)

# ---------------------------------------------------------------- mosaic: 8 x 8 tiles, 64 px each, 0.8 m
def tiles():
    r = rng('tiles'); K, S, T = 4, 512, 8; n = S * K; c = n // T
    y, x = np.mgrid[0:n, 0:n] + .5
    d = np.minimum(np.minimum(x % c, c - x % c), np.minimum(y % c, c - y % c)) / K   # px to tile edge
    rx, ry = np.maximum(abs(x % c - c / 2) / K - 28.6, 0), np.maximum(abs(y % c - c / 2) / K - 28.6, 0)
    q = np.hypot(rx, ry)                                                          # rounded corner distance
    face = 1 - smooth(1.5, 2.1, q)
    tid = (y // c).astype(int) * T + (x // c).astype(int)
    tone = r.normal(0, 1, T * T).clip(-1.8, 1.8)[tid]
    base = hexc('#1b1c20') * (1 + .09 * tone + .05 * noise(r, n, 60, 60))[..., None]
    base = base + (.035 * np.exp(-((q - .8) / .7) ** 2) * (d < 8))[..., None]       # pillowed edge catches light
    gr = hexc('#aeaba4') * (1 + .035 * noise(r, n, 5, 5) + .04 * noise(r, n, 70, 70))[..., None]
    save(down(base * face[..., None] + gr * (1 - face[..., None]), K), 'tiles.webp', 90)

# ---------------------------------------------------------------- wood-wool board, two staggered 1.2 x 0.6 m panels
def heraklith():
    r = rng('hera'); K, S = 3, 512; n = S * K; pad = 120
    im = Image.new('L', (n + 2 * pad,) * 2, 92); dr = ImageDraw.Draw(im)
    for i in range(26000):
        lvl = 70 + 130 * (i / 26000) + r.normal(0, 26)
        cx, cy, a, k, ln = r.uniform(0, n), r.uniform(0, n), r.uniform(0, np.pi), r.normal(0, .010), r.uniform(14, 40)
        s = np.linspace(-ln / 2, ln / 2, 7); th = a + k * s
        p = np.stack([np.cumsum(np.cos(th)), np.cumsum(np.sin(th))], 1) * ln / 6; p -= p.mean(0)
        w = int(r.choice([3, 4, 4, 5]))
        for sx in (-n, 0, n):
            for sy in (-n, 0, n):
                q = p + [cx + pad + sx, cy + pad + sy]
                if q.min() > 2 and q.max() < n + 2 * pad - 2: dr.line([tuple(v) for v in q], fill=int(np.clip(lvl, 20, 235)), width=w)
    f = down(np.asarray(im, float)[pad:pad + n, pad:pad + n] / 255, K)
    f = (f - f.mean()) / f.std()
    y, x = np.mgrid[0:S, 0:S] + .5
    top = y < S / 2
    ey = np.minimum(y % (S / 2), S / 2 - y % (S / 2)); xx = np.where(top, x, (x + S / 2) % S); ex = np.minimum(xx, S - xx)
    e = np.minimum(ex, ey)
    f = np.where(f < -.6, f * 1.35, f * .85)                       # open pores read darker than strands read bright
    l = 1 + .062 * f + .02 * noise(r, S, 22, 22) + .014 * np.where(top, 1, -1)
    l *= 1 - .52 * np.exp(-(e / 1.0) ** 2) - .06 * np.exp(-(e / 4) ** 2)
    save(l[..., None] * hexc('#8b8d9a'), 'heraklith.webp', 82)

# ---------------------------------------------------------------- screens
def font(fam, size, wght):
    from fontTools.ttLib import TTFont
    p = Path(tempfile.gettempdir()) / f'tl-{fam}.ttf'
    if not p.exists():
        f = TTFont(FONTS / f'{fam}-latin.woff2'); f.flavor = None; f.save(p)
    ft = ImageFont.truetype(str(p), size)
    ax = ft.get_variation_axes()
    ft.set_variation_by_axes([wght if a['maximum'] >= 400 and a['maximum'] > 100 else min(max(size / 2, a['minimum']), a['maximum']) for a in ax])
    return ft

def schedule():
    K = 2; im = Image.new('RGB', (512 * K, 256 * K), '#071a33'); d = ImageDraw.Draw(im)
    T = lambda x, y, s, sz, c, w=500, fam='dm-sans', an='lm': d.text((x * K, y * K), s, font=font(fam, int(sz * K), w), fill=c, anchor=an)
    B = lambda x0, y0, x1, y1, c: d.rectangle([x0 * K, y0 * K, x1 * K - 1, y1 * K - 1], fill=c)
    B(0, 0, 512, 34, '#0b2a50'); T(14, 17, 'THE TUNNEL LAB', 17, '#ffffff', 700, 'syne'); T(498, 17, '16:42', 17, '#ffffff', 700, an='rm')
    for x, s in ((38, 'godzina'), (140, 'lot'), (404, 'czas')): T(x, 45, s, 11, '#8fb4d8', 500)
    G, R, A = '#22c55e', '#e5263a', '#2f6fae'
    rows = [('16:30', 'Grupa 1', '10 min', G), ('16:40', 'Pro 2-way', '15 min', G), ('16:55', 'Grupa 2', '10 min', G), ('17:05', 'Trening FS 4-way', '20 min', G),
            ('17:25', 'Pierwszy lot', '4 min', R), ('17:30', 'Grupa 3', '10 min', R), ('17:40', 'Freefly solo', '10 min', G), ('17:50', 'Grupa 4', '15 min', R)]
    h = 25
    for i, (t, n, c, s) in enumerate(rows):
        y = 55 + i * h; B(0, y, 512, y + h, '#0c3460' if i % 2 else '#0a2748'); 
        if i == 1: B(0, y, 512, y + h, '#1a6aa5')
        B(6, y + 2, 28, y + h - 2, s)
        T(38, y + h / 2, t, 15, '#ffffff', 700); T(140, y + h / 2, n, 15, '#eaf3fb', 600); T(404, y + h / 2, c, 15, '#cfe2f3', 500)
    save(im.resize((512, 256), Image.LANCZOS), 'screen-schedule.webp', 80)

def promo():
    r = rng('promo'); w, h = 512, 288
    y, x = np.mgrid[0:h, 0:w] / np.array([h, w]).reshape(2, 1, 1)
    c = ramp(y, [(0, '#0b4f9c'), (.55, '#3b9be0'), (1, '#bfe4f8')])
    f = sum(gaussian_filter(r.standard_normal((512, 512)), (s * .55, s), mode='wrap') * s * a for s, a in ((60, 1), (26, .8), (11, .55), (5, .35), (2.2, .2)))[:h]
    f = (f - f.mean()) / f.std(); cl = smooth(.2, 2.0, f + 3.4 * (y - .66))
    shade = smooth(-1.5, 1.5, f - np.roll(f, 9, 0) * .8)[..., None]
    c = c * (1 - cl[..., None]) + (hexc('#c9dcea') * (1 - shade) + hexc('#ffffff') * shade) * cl[..., None]
    K = 3; ov = Image.new('RGBA', (w * K, h * K), (0, 0, 0, 0)); d = ImageDraw.Draw(ov)
    for i, (rad, a, wd) in enumerate([(250, 95, 5), (214, 60, 3), (180, 40, 2)]):  # air stream arcs
        d.arc([(400 - rad) * K, (330 - rad) * K, (400 + rad) * K, (330 + rad) * K], 188, 292, fill=(255, 255, 255, a), width=wd * K)
    d.polygon([(0, 288 * K), (0, 196 * K), (430 * K, 288 * K)], fill=(206, 24, 46, 255))
    d.text((24 * K, 84 * K), 'made4.pl', font=font('syne', 58 * K, 800), fill='white', anchor='lm')
    d.text((24 * K, 258 * K), 'THE TUNNEL LAB', font=font('dm-sans', 19 * K, 600), fill='white', anchor='lm')
    im = Image.fromarray((c.clip(0, 1) * 255).astype(np.uint8)).convert('RGBA'); im.alpha_composite(ov.resize((w, h), Image.LANCZOS))
    save(im.convert('RGB'), 'screen-promo.webp', 78)

def led():
    r = rng('led'); w, h = 1024, 512; y, x = np.mgrid[0:h, 0:w].astype(float)
    s = x + .62 * y                                   # diagonal coordinate
    f = sum(gaussian_filter(r.standard_normal((w, w)), (q, q * 1.6), mode='wrap') * q for q in (150, 90))[:h]; f = (f - f.mean()) / f.std()
    m = .50 + .07 * f - .22 * (y / h - .4) + .10 * (x / w - .5)
    for a, b, v in ((-60, 170, .16), (250, 268, .24), (620, 900, -.14), (900, 1120, .13), (1150, 1178, .34), (1178, 1400, -.20)):
        m += v * smooth(a, a + 2, s) * (1 - smooth(b, b + 2, s))
    c = ramp(m.clip(0, 1), [(0, '#3d0218'), (.3, '#a80a38'), (.55, '#ea1d58'), (.8, '#ff5b94'), (1, '#ffc4d8')])
    K = 2; ov = Image.new('RGBA', (w * K, h * K), (0, 0, 0, 0)); d = ImageDraw.Draw(ov)
    d.text((60 * K, 176 * K), 'DYNAMIC', font=font('syne', 112 * K, 800), fill='white', anchor='lm')
    d.text((60 * K, 296 * K), '2-WAY', font=font('syne', 112 * K, 800), fill='white', anchor='lm')
    d.rectangle([64 * K, 396 * K, 124 * K, 402 * K], fill='white')
    d.text((144 * K, 399 * K), 'The Tunnel Lab', font=font('dm-sans', 38 * K, 600), fill='white', anchor='lm')
    im = Image.fromarray((c * 255).astype(np.uint8)).convert('RGBA'); im.alpha_composite(ov.resize((w, h), Image.LANCZOS))
    save(im.convert('RGB'), 'led-event.webp', 78)

ALL = dict(oak=oak, carpet=carpet, tiles=tiles, heraklith=heraklith, fabric=fabric, schedule=schedule, promo=promo, led=led)
if __name__ == '__main__':
    for k in (sys.argv[1:] or ALL): ALL[k]()
