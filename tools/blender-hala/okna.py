"""Atlas ekranów i widok za oknami (dzień, noc), malowane w kodzie. okna.py <katalog>"""

import os
import sys

import numpy as np
from PIL import Image, ImageFilter
from scipy.ndimage import gaussian_filter, gaussian_filter1d

OUT = sys.argv[1]
os.makedirs(OUT, exist_ok=True)
T = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'textures')
a = Image.new('RGB', (1024, 768))
load = lambda n, s: Image.open(os.path.join(T, n)).convert('RGB').resize(s, Image.LANCZOS)  # noqa: E731
a.paste(load('led-event.webp', (1024, 512)), (0, 0))
a.paste(load('screen-promo.webp', (512, 256)), (0, 512))
a.paste(load('screen-schedule.webp', (512, 256)), (512, 512))


W, H = 3072, 512  # 175° łuku na wysokość 33 m (y od −9 do 24), horyzont y = 2
rng = np.random.default_rng(3)
Y = 24 - 33 * (np.arange(H) + .5) / H  # metry
noise = lambda s: gaussian_filter(rng.standard_normal((H, W)), s, mode=('nearest', 'wrap'))  # noqa: E731
line = lambda s, k: (lambda n: n / n.std() * k)(gaussian_filter1d(rng.standard_normal(W), s))  # noqa: E731
hexc = lambda h: np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], float)  # noqa: E731


def paint(night):
    t = np.clip((Y - 2) / 22, 0, 1)[:, None, None]
    top, low = (('#16253c', '#4f6785') if night else ('#d3e0ee', '#f1f1ec'))
    img = np.ones((H, W, 1)) * (hexc(low) * (1 - t) + hexc(top) * t)
    c = noise((14, 60))
    img += (c / c.std())[..., None] * (2 if night else 3)
    # ziemia, dalekie budynki, drzewa, krzewy, samochody
    ground = Y[:, None] < 2
    img = np.where(ground[..., None], hexc('#141a20') if night else hexc('#a3a197'), img)
    for _ in range(10):  # niska zabudowa
        x, w, h = rng.integers(240, W - 480), rng.integers(80, 230), rng.uniform(1.8, 3.4)
        m = (Y > 1.2) & (Y < 1.2 + h)
        img[np.ix_(m, range(x, x + w))] = hexc('#1c2733' if night else '#bdbfbe')
        if not night:  # pasy okien i ciemniejszy dach
            for y0 in np.arange(1.9, h + .4, 1.25):
                r = np.where((Y > y0) & (Y < y0 + .55))[0]
                for k in range(x + 8, x + w - 28, 34):
                    img[np.ix_(r, range(k, k + 24))] = hexc('#7d8a94')
            r = np.where((Y > 1.0 + h) & (Y < 1.2 + h))[0]
            img[np.ix_(r, range(x, x + w))] = hexc('#8b8e8f')
        if night:
            for k in range(x + 6, x + w - 8, 13):
                if rng.random() < .4:
                    r = np.where((Y > 1.9) & (Y < 2.5))[0]
                    img[np.ix_(r, range(k, k + 6))] = hexc('#ffcf8a')
    for y0, amp, s, col, tex in ((2.7, .4, 18, '#2b394a' if night else '#a9b59f', 8), (2.0, .5, 9, '#212d3a' if night else '#87966f', 12),
                                 (-.3, .3, 7, '#18222c' if night else '#6f7f57', 14)):
        top_l = y0 + line(s, amp) + line(4, amp * .14)
        m = (Y[:, None] < top_l) & (Y[:, None] > y0 - 4.5)
        n = noise((2.2, 2.2))
        shade = (hexc(col) + (n / n.std())[..., None] * (tex if not night else 3)) * (1 - .16 * np.clip((top_l - Y[:, None]) / 4, 0, 1))[..., None]
        img = np.where(m[..., None], shade, img)
    x = 0
    while x < W - 110:  # rząd aut
        w = int(rng.integers(88, 108))
        c = hexc(rng.choice(['#dcdcd9', '#8f9296', '#a9adb0', '#a39a96', '#8d949c'])) * (.12 if night else 1)
        r = np.where((Y > -3.4) & (Y < -2.2))[0]
        img[np.ix_(r, range(x, x + w))] = c
        r = np.where((Y >= -2.2) & (Y < -1.6))[0]
        img[np.ix_(r, range(x + 16, x + w - 20))] = c * .55
        x += w + int(rng.integers(8, 30))
    if night:
        for _ in range(26):
            cx, cy = rng.integers(8, W - 8), rng.uniform(0, 5)
            j = int(np.argmin(abs(Y - cy)))
            img[j - 1:j + 2, cx - 1:cx + 2] = hexc(rng.choice(['#ffd9a0', '#ffb070', '#e8f0ff']))
    im = Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.3 if night else 1.5))
    if not night:  # prześwietlenie jak na zdjęciach z wnętrza
        v = np.asarray(im, float) / 255
        v = 1 - (1 - v) ** 1.8
        im = Image.fromarray((v * 255).astype(np.uint8))
    return im


paint(False).save(os.path.join(OUT, 'okna-dzien.png'))
paint(True).save(os.path.join(OUT, 'okna-noc.png'))

LOGO = None
# Znak Made4 na białej tubie nad szybą (Syne, jak w nagłówku strony).
from io import BytesIO  # noqa: E402

from fontTools.ttLib import TTFont  # noqa: E402
from PIL import ImageDraw, ImageFont  # noqa: E402

font = TTFont(os.path.join(T, '..', '..', '..', 'server/www/static/www/fonts/syne-latin.woff2'))
font.flavor = None
buf = BytesIO()
font.save(buf)
buf.seek(0)
f = ImageFont.truetype(buf, 78)
try:
    f.set_variation_by_axes([800])
except OSError:
    pass
z = Image.new('RGBA', (512, 160), (20, 17, 15, 0))
d = ImageDraw.Draw(z)
w1, w2 = d.textlength('Made', f), d.textlength('4', f)
x = (512 - w1 - w2) / 2
assert x > 24
d.text((x, 32), 'Made', '#14110f', f)
d.text((x + w1, 32), '4', '#ef3b24', f)
z.save(os.path.join(OUT, 'znak.png'))


def syne(px):
    buf.seek(0)
    g = ImageFont.truetype(BytesIO(buf.getvalue()), px)
    try:
        g.set_variation_by_axes([800])
    except OSError:
        pass
    return g


led = Image.new('RGB', (1024, 512))
yy, xx = np.mgrid[0:512, 0:1024]
t = (xx + yy * .7) / 1380
base = hexc('#ff6f9c') * (1 - t[..., None]) + hexc('#d81a4e') * t[..., None]
for x0, w, k in ((120, 90, 1.12), (470, 200, .8), (760, 46, 1.2), (850, 150, .72)):
    m = abs((xx + yy * .62) - x0 - 180) < w / 2
    base[m] *= k
led = Image.fromarray(np.clip(base, 0, 255).astype(np.uint8))
dl = ImageDraw.Draw(led)
g = syne(84)
for i, row in enumerate(('THE', 'TUNNEL LAB')):
    dl.text((84, 44 + i * 104), row, '#fff6f8', g)
    assert dl.textlength(row, g) < 900
dl.text((88, 252), 'made4.pl', '#fff6f8', syne(40))
a.paste(led, (0, 0))
sky = load('screen-promo.webp', (512, 288)).crop((0, 100, 512, 288)).resize((512, 256), Image.LANCZOS)
blue = np.asarray(sky, float)
k = np.linspace(1, 0, 256)[:, None, None]
grad = hexc('#1b5fae') * k + hexc('#7db4e6') * (1 - k)
rows = np.clip((np.arange(256) - 20) / 60, 0, 1)[:, None, None]
sky = Image.fromarray(np.clip(grad * (1 - rows) + blue * rows, 0, 255).astype(np.uint8))
ds = ImageDraw.Draw(sky)
g = syne(46)
w = ds.textlength('made4.pl', g)
assert w < 420
ds.text(((512 - w) / 2, 6), 'made4.pl', '#ffffff', g)
a.paste(sky, (0, 512))
a.save(os.path.join(OUT, 'ekrany.png'))

# --- drugi atlas, ten sam układ: ekrany w czasie zawodów. Drużyny i czasy są wymyślone. --------------------------------
FONTS = os.path.join(T, '..', '..', '..', 'server/www/static/www/fonts')
faces = {}


def face(fam, part, px, wght):
    """Krój z plików strony; polskie znaki są w osobnym pliku (`latin-ext`)."""
    if (fam, part) not in faces:
        t = TTFont(os.path.join(FONTS, f'{fam}-{part}.woff2'))
        t.flavor = None
        o = BytesIO()
        t.save(o)
        faces[fam, part] = o.getvalue(), set(t.getBestCmap())
    g = ImageFont.truetype(BytesIO(faces[fam, part][0]), px)
    axes = g.get_variation_axes()
    g.set_variation_by_axes([wght if 'eight' in str(ax['name']) else ax['default'] for ax in axes])
    return g


def text(d, x, y, s, fam, px, wght, fill, align='l'):
    """Napis znak po znaku z dwóch plików kroju; `y` = linia pisma. Zwraca szerokość."""
    latin, ext = (face(fam, p, px, wght) for p in ('latin', 'latin-ext'))
    num = face('dm-sans', 'latin', px, 800)  # Syne ma cyfry nautyczne, w wynikach skaczą; zostają tylko w nazwie strony
    run = [(c, num if fam == 'syne' and c.isdigit() and s != 'made4.pl' else latin if ord(c) in faces[fam, 'latin'][1] else ext) for c in s]
    w = sum(g.getlength(c) for c, g in run)
    x -= {'l': 0, 'c': w / 2, 'r': w}[align]
    for c, g in run:
        d.text((x, y), c, fill, g, anchor='ls')
        x += g.getlength(c)
    return w


TEAMS = [('Nocna Zmiana', 1291, 1267, 1248), ('Szósty Bieg', 1305, 1272, 1280), ('Cztery Chmury', 1288, 1310, 1295), ('Lewy Prosty', 1342, 1307, 1311),
         ('Luźny Suwak', 1360, 1395, 1324), ('Kwaśne Jabłka', 1402, 1371, 1366)]  # setne sekundy; wygrywa najkrótszy łączny czas
assert [sum(t[1:]) for t in TEAMS] == sorted(sum(t[1:]) for t in TEAMS)
sec = lambda v: f'{v / 100:.2f}'  # noqa: E731
K = 3  # rysowane trzy razy większe

led = Image.fromarray(np.clip(base, 0, 255).astype(np.uint8)).resize((1024 * K, 512 * K), Image.LANCZOS)
d = ImageDraw.Draw(led)
text(d, 60 * K, 72 * K, 'FINAŁ · RUNDA 3', 'syne', 44 * K, 800, '#fff6f8')
text(d, 964 * K, 70 * K, 'made4.pl', 'syne', 26 * K, 800, '#fff6f8', 'r')
assert text(d, 50 * K, 276 * K, sec(TEAMS[0][3]), 'dm-sans', 250 * K, 800, '#ffffff') < 920 * K
for i, t in enumerate(TEAMS[:3]):
    y = (352 + 56 * i) * K
    text(d, 60 * K, y, f'{i + 1}.', 'dm-sans', 46 * K, 700, '#fff6f8')
    text(d, 124 * K, y, t[0], 'dm-sans', 46 * K, 700, '#fff6f8')
    text(d, 700 * K, y, sec(sum(t[1:])), 'dm-sans', 46 * K, 700, '#fff6f8', 'r')

sky2 = sky.resize((512 * K, 256 * K), Image.LANCZOS)
d = ImageDraw.Draw(sky2)
d.polygon([(0, 131 * K), (430 * K, 256 * K), (0, 256 * K)], '#d0182c')
assert text(d, 22 * K, 236 * K, 'ZAWODY', 'syne', 30 * K, 800, '#ffffff') < 270 * K

tab = Image.new('RGB', (512 * K, 256 * K), '#0b2747')
d = ImageDraw.Draw(tab)
d.rectangle((0, 0, 512 * K, 34 * K), '#c4162c')
text(d, 12 * K, 25 * K, 'FINAŁ · RUNDA 3', 'syne', 20 * K, 800, '#ffffff')
COLS = ((22, 'msc', 'c'), (46, 'drużyna', 'l'), (304, 'R1', 'r'), (366, 'R2', 'r'), (428, 'R3', 'r'), (502, 'suma', 'r'))
for x, s, al in COLS:
    text(d, x * K, 51 * K, s, 'dm-sans', 14 * K, 600, '#a9c4e0', al)
for i, t in enumerate(TEAMS):
    y0 = 58 + 33 * i
    d.rectangle((0, y0 * K, 512 * K, (y0 + 33) * K - 1), '#1a5f9c' if i == 0 else ('#0f335b', '#0b2747')[i % 2])
    for (x, _, al), s in zip(COLS, (str(i + 1), t[0], *(sec(v) for v in t[1:]), sec(sum(t[1:])))):
        text(d, x * K, (y0 + 24) * K, s, 'dm-sans', (22 if al != 'r' or x == 502 else 20) * K, 700 if x in (22, 46, 502) else 500, '#ffffff', al)

z = Image.new('RGB', (1024, 768))
for im, size, at in ((led, (1024, 512), (0, 0)), (sky2, (512, 256), (0, 512)), (tab, (512, 256), (512, 512))):
    z.paste(im.resize(size, Image.LANCZOS), at)
z.save(os.path.join(OUT, 'ekrany-zawody.png'))
