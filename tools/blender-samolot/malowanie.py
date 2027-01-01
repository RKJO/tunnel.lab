"""Malowanie Skyvana: czarny z czerwonym ogonem i strugami powietrza, nity, linie blach, zużycie, kabina. Bez cudzych barw i rejestracji.

Każdy arkusz to dwa obrazy: kolor (sRGB) i `-nr`: R, G = pochylenie normalnej, B = szorstkość.
    python malowanie.py KATALOG
"""
import math
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy.ndimage import gaussian_filter

import skyvan as S

OUT = sys.argv[1] if len(sys.argv) > 1 else '.'
RNG = np.random.default_rng(4)
FONT = '/usr/share/fonts/truetype/google-fonts/ofl/archivoblack/ArchivoBlack-Regular.ttf'
WHITE, RED, INK, GREY, NAVY = (np.array(c, float) for c in ((228, 227, 221), (214, 47, 26), (26, 28, 32), (150, 153, 156), (70, 78, 104)))
BODY = np.array([33, 34, 38.])   # czerń z połyskiem; czystsza wychodzi w słońcu jak dziura


def noise(h, w, *octaves):
    """Suma szumów o zadanych skalach w pikselach (sy, sx, siła)."""
    out = np.zeros((h, w), np.float32)
    for sy, sx, a in octaves:
        ky, kx = max(1, int(sy / 3)), max(1, int(sx / 3))
        n = RNG.standard_normal((h // ky + 3, w // kx + 3)).astype(np.float32)
        n = gaussian_filter(n, 1.5)
        n = np.asarray(Image.fromarray(n / n.std()).resize((w, h), Image.BICUBIC))
        out += a * n
    return out


class Sheet:
    """Kawałek poszycia: a w prawo i b w dół w metrach, k px/m."""

    def __init__(self, w, h, k, rough=.24, base=BODY, ky=None):
        self.ky = ky or k   # kabina ma arkusz ściśnięty w pionie
        self.k, self.w, self.h = k, w, h
        self.a, self.b = np.meshgrid((np.arange(w) - 4) / k, (np.arange(h) - 4) / self.ky)
        self.c = np.ones((h, w, 3), np.float32) * base
        self.z = np.zeros((h, w), np.float32)      # wysokość w mm
        self.r = np.full((h, w), rough, np.float32)
        self.dirt = np.zeros((h, w), np.float32)
        self.soot = np.zeros((h, w), np.float32)

    def mask(self, d, soft=1.0):
        """Odległość ze znakiem w metrach (ujemna = w środku) → krycie z wygładzoną krawędzią."""
        return np.clip(.5 - d * self.k / soft, 0, 1)

    def paint(self, m, color):
        self.c += (np.asarray(color, float) - self.c) * m[..., None]

    def line(self, d, width=.003, dark=.16, deep=.25):
        """Styk blach; `d` = odległość od linii w metrach. Mocne (`dark` > 0,5) są tylko prawdziwe szczeliny."""
        if dark < .5:
            dark *= RNG.uniform(1.3, 2.6)
        m = self.mask(np.abs(d) - width / 2, 1.4)
        self.c *= 1 - dark * m[..., None]
        if dark < .5:   # na czerni styk łapie kurz, więc jest jaśniejszy
            self.paint(m * .30 * (self.c.mean(-1) < 60), (92, 90, 88))
        if dark >= .5:   # szczelina jest matowa i płytka w normalnej, inaczej odbija niebo i miga z daleka
            self.r += (.95 - self.r) * np.clip(1.4 * m, 0, 1)
            deep = min(deep, .25)
        self.z -= deep * m
        self.dirt += .08 * np.exp(-(d / .012) ** 2)

    def rivets(self, axis, pos, lo, hi, step=.06, off=.022):
        """Nity po obu stronach styku: w kolorze lakieru, widać je po błysku."""
        p, q = (self.a, self.b) if axis == 'a' else (self.b, self.a)
        for o in (-off, off):
            near = np.abs(p - pos - o) < .016
            t = (q[near] / step + .5) % 1 - .5
            m = np.exp(-((p[near] - pos - o) ** 2 + (t * step) ** 2) / .0062 ** 2) * ((q[near] > lo) & (q[near] < hi))
            near_c = self.c[near]   # na czerni łeb nitu jest jaśniejszy od lakieru, na czerwieni ciemniejszy
            tone = np.where(near_c.mean(-1, keepdims=True) < 70, 86, near_c * .45)
            self.c[near] = near_c + (tone - near_c) * (.5 * m)[:, None]
            if self.k > 250:  # na rzadszym arkuszu nit jest mniejszy niż piksel i migocze
                self.z[near] += .4 * m

    def fields(self, d, cuts):
        """Każda blacha ma trochę inny odcień, połysk i lekko wybrzuszony środek."""
        i = np.searchsorted(np.asarray(cuts), d)
        e = np.concatenate([[cuts[0] - .5], cuts, [cuts[-1] + .5]])
        t = np.clip((d - e[i]) / (e[i + 1] - e[i]), 0, 1)
        tone = RNG.uniform(-.045, .035, len(e))[i][..., None]
        self.c += tone * np.maximum(self.c, 70)
        self.r += RNG.uniform(-.03, .03, len(e))[i]
        self.z += .35 * np.sin(math.pi * t) ** 2

    def edge(self, x, amount=.45):
        """Krawędź natarcia: lakier starty deszczem i ślady owadów."""
        n = noise(self.h, self.w, (.05 * self.k, .15 * self.k, 1))
        self.paint(np.clip((.004 + .006 * n - x) * self.k / 3 + .5, 0, 1) * amount, (128, 129, 130))
        for _ in range(int(self.w / self.k * .12 * 40)):
            a, b, r = RNG.uniform(0, self.w / self.k), RNG.uniform(0, .12), RNG.uniform(.002, .004)
            if x is self.b:
                ix, iy = int(a * self.k), int(b * self.ky)
                self.c[iy:iy + 2, ix:ix + 2] += (np.array([70, 64, 54.]) - self.c[iy:iy + 2, ix:ix + 2]) * .5

    def rect(self, a0, b0, a1, b1, r=.03, width=.006, dark=.55):
        x, y = np.abs(self.a - (a0 + a1) / 2) - (a1 - a0) / 2 + r, np.abs(self.b - (b0 + b1) / 2) - (b1 - b0) / 2 + r
        d = np.hypot(np.maximum(x, 0), np.maximum(y, 0)) + np.minimum(np.maximum(x, y), 0) - r
        self.line(d, width, dark)
        return d

    def text(self, s, a, b, height, color, rot=0, mirror=False, slant=0.0, anchor='lm'):
        px = int(height * self.k / .72 * 2)
        f = ImageFont.truetype(FONT, px)
        x0, y0, x1, y1 = f.getbbox(s)
        im = Image.new('L', (x1 - x0 + px, y1 - y0 + 8), 0)
        ImageDraw.Draw(im).text((4 - x0 + (px // 2 if slant else 0), 4 - y0), s, 255, f)
        if slant:
            im = im.transform(im.size, Image.AFFINE, (1, slant, -slant * im.size[1] / 2, 0, 1, 0), Image.BICUBIC)
        im = im.crop(im.getbbox())
        im = im.resize((im.size[0] // 2, im.size[1] // 2), Image.LANCZOS)
        if mirror:
            im = im.transpose(Image.FLIP_LEFT_RIGHT)
        if rot:
            im = im.rotate(rot, expand=True)
        if self.ky != self.k:
            im = im.resize((im.size[0], int(im.size[1] * self.ky / self.k)), Image.LANCZOS)
        w, h = im.size
        x, y = int(a * self.k + 4 - (0 if anchor[0] == 'l' else w / 2)), int(b * self.ky + 4 - h / 2)
        m = np.zeros((self.h, self.w), np.float32)
        xs, ys = max(x, 0), max(y, 0)
        cut = np.asarray(im, np.float32)[ys - y:, xs - x:][:self.h - ys, :self.w - xs] / 255
        m[ys:ys + cut.shape[0], xs:xs + cut.shape[1]] = cut
        self.paint(m, color)

    def finish(self, grime=1.0, flow='b', swell=.2):
        """Zużycie i falowanie blachy między wręgami: bez niego odbicie nieba jest jak z plastiku."""
        k = self.k
        self.z += swell * .5 * noise(self.h, self.w, (.45 * k, .30 * k, 1.0), (.16 * k, .14 * k, .22))
        n1 = noise(self.h, self.w, (.8 * k, .5 * k, 1), (.1 * k, .08 * k, .5))
        streak = 0 * n1  # zacieki ciągną się z wiatrem i w dół
        if flow == 'b':
            streak = noise(self.h, self.w, (.55 * k, .012 * k, 1), (.2 * k, .006 * k, .6))
        elif flow == 'a':
            streak = noise(self.h, self.w, (.012 * k, .55 * k, 1), (.006 * k, .2 * k, .6))
        self.c *= (1 + .018 * n1)[..., None]
        d = np.clip(self.dirt * (.55 + .45 * np.clip(streak, -1, 2)) + .10 * np.clip(streak - .8, 0, 2), 0, 1) * grime
        self.c += (np.array([112, 104, 92.]) - self.c) * (.30 * d)[..., None]
        so = np.clip(self.soot * (1 + .3 * np.clip(streak + .5 * n1, -1.5, 1.5)), 0, .7)
        self.c += (np.where(self.c.mean(-1, keepdims=True) < 60, [78, 71, 64.], [38, 36, 35.]) - self.c) * so[..., None]
        self.r = np.clip(self.r + .14 * d + .025 * n1 + .30 * so, .08, 1)

    def images(self):
        gy, gx = np.gradient(gaussian_filter(self.z, .7) / 1000 * self.k)
        g = 6.0  # rowki są płytkie; tyle wzmocnienia trzeba, żeby żyły z kilku metrów
        nr = np.stack([.5 - gx * g, .5 + gy * g, self.r], -1)
        return np.clip(self.c, 0, 255).astype(np.uint8), (np.clip(nr, 0, 1) * 255).astype(np.uint8)


def swoosh(s, z):
    """Czerwień wznosi się od spodu dziobu i zajmuje cały ogon. Zwraca (czerwony, ciemny pasek) jako odległości."""
    top = .10 + .34 * np.clip((s - .6) / 5, 0, 1) + 1.95 * np.clip((s - 5.2) / 4.2, 0, 1) ** 1.7
    slope = np.sqrt(1 + (1.95 * 1.7 / 4.2 * np.clip((s - 5.2) / 4.2, 0, 1) ** .7) ** 2)
    return (z - top) / slope, np.abs(z - top - .10) / slope - .035


ORANGE, CREAM, DEEP = np.array([242, 112, 38.]), np.array([236, 226, 206.]), RED * .62
# (odstęp od czerwieni przy dziobie, odstęp na ogonie, szerokość, początek, kolor)
STRUGI = [(.07, .09, .07, 1.0, CREAM), (.20, .24, .05, 1.9, ORANGE), (.31, .42, .11, .5, RED), (.49, .66, .035, 2.8, CREAM),
          (.60, .86, .07, 1.3, GREY * .62), (.76, 1.10, .03, 3.3, RED)]


def strugi(p, s, z):
    """Wiązka linii prądu: razem przy dziobie, rozchodzi się na ogonie. Każda zaczyna się ostrzem i grubieje z wiatrem."""
    top = .10 + .34 * np.clip((s - .6) / 5, 0, 1) + 1.95 * np.clip((s - 5.2) / 4.2, 0, 1) ** 1.7
    slope = np.sqrt(1 + (1.95 * 1.7 / 4.2 * np.clip((s - 5.2) / 4.2, 0, 1) ** .7) ** 2)
    t = np.clip((s - 4.6) / 4, 0, 1)
    t = t * t * (3 - 2 * t)
    wave = .035 * np.sin(s * 1.15 + .6)
    for i, (o0, o1, w, start, col) in enumerate(STRUGI):
        g = np.clip((s - start) / 3.2, 0, 1) ** .6 * (.6 + .9 * t)
        mid = top + o0 + (o1 - o0) * t + wave * (1 + .25 * i) * (1 - t)
        p.paint(p.mask(np.abs(z - mid) / slope - w * g / 2, 1.3) * (s > start), col)
    p.paint(p.mask((z - top) / slope, 1.3), RED)
    for i, (q, w) in enumerate(((.16, .030), (.34, .018), (.58, .040), (.80, .016))):   # ton w ton w czerwieni
        d = np.abs(z - top + q * (.5 + 1.1 * t) + .02 * np.sin(s * 1.6 + i)) / slope - w / 2 * np.clip((s - 2 - i * .5) / 3, 0, 1)
        p.paint(p.mask(d) * (s > 2 + i * .5) * .8, DEEP)


def ukosy(p, d, start=0.0):
    """Te same strugi na końcach płatów: d = odległość w głąb pola koloru."""
    for o, w, col in ((.12, .10, CREAM), (.27, .05, ORANGE), (.37, .035, RED)):
        p.paint(p.mask(np.abs(d - start - o) - w / 2), col)


def side(mirror):
    w, h = 4096, 1024
    k = w / S.SIDE['w']
    p = Sheet(w, h, k)
    p.a = (np.arange(w)[None, :].repeat(h, 0) + .5) / k
    if mirror:
        p.a = S.SIDE['w'] - p.a
    p.b = (np.arange(h)[:, None].repeat(w, 1) + .5) / (h / S.SIDE['h'])
    s, z = p.a, S.SIDE['z0'] + S.SIDE['h'] - p.b
    strugi(p, s, z)
    # antyodblaskowy nos i radom
    p.paint(p.mask(s - .42 - .05 * (z - .5)), INK)
    p.r[s < .44] = .5
    # wręgi co ~0,5 m, podłużnice, nity
    cuts = [.44, .84, 2.02, 2.60, 3.38, 4.25, 5.35, 6.50, 7.55, 8.2, 8.9, 9.6, 10.3, 10.9]
    p.fields(s, cuts)
    rib = (z > .15) & (z < 1.9) & (s > 2.7)
    p.z += .016 * np.sin(z / .11 * 2 * math.pi) * rib * RNG.uniform(.3, 1.3, len(cuts) + 1)[np.searchsorted(cuts, s)]  # podłużnice pod blachą
    for x in cuts:
        p.line(s - x)
        p.rivets('a', x, 0, 9)
    B = lambda zz: S.SIDE['z0'] + S.SIDE['h'] - zz  # noqa: E731
    for zz in (.12, .62, 1.38, 1.86):
        p.line(p.b - B(zz))
        p.rivets('b', B(zz), .9, 11.3)
    # drzwi załogi z klamką, okna, klapki, napisy eksploatacyjne
    p.rect(2.03, B(1.98), 2.57, B(.44), .07, .008, .6)
    d = p.rect(2.10, B(.98), 2.26, B(.88), .02, .004, .3)
    p.paint(p.mask(d), (222, 176, 26))
    # uszczelki szyb kokpitu
    for a0, a1, z0, z1 in ((1.755, 1.995, 1.335, 1.95), (2.13, 2.47, 1.41, 1.88)):
        d = p.rect(a0, B(z1), a1, B(z0), .03, .01, .0)
        p.paint(p.mask(np.abs(d) - .008), INK)
    for x, zz in S.WINDOWS:
        d = p.rect(x - .195, B(zz + .21), x + .195, B(zz - .21), .09, .004, .25)
        p.paint(p.mask(np.maximum(d, -(d + .020))) * .6, (178, 180, 180))
        p.paint(p.mask(np.maximum(d + .018, -(d + .028))), (30, 31, 33))
        p.z += .2 * p.mask(d, 4)
        p.dirt += .15 * np.exp(-((s - x) / .16) ** 2) * ((z < zz - .21) & (z > zz - .7)) * (1 - (zz - .21 - z) / .5)
    for a0, z0, a1, z1 in ((.62, .42, .82, .60), (4.0, .22, 4.35, .42), (7.65, .75, 7.95, 1.0), (6.5, 1.55, 6.9, 1.78)):
        p.rect(a0, B(z1), a1, B(z0), .02, .004, .3)
    x = lambda v: S.SIDE['w'] - v if mirror else v  # noqa: E731
    a = p.a
    p.a = np.arange(w)[None, :].repeat(h, 0) / k
    p.text('MADE4', x(9.12), B(1.27), .43, WHITE, slant=.18, anchor='mm')
    p.text('EMERGENCY EXIT', x(2.30), B(1.20), .03, CREAM, anchor='mm')
    p.a = a
    # sadza z wydechu ciągnie się po burcie za skrzydłem
    p.dirt += .12 * np.exp(-((z - 1.75 + .05 * (s - 6)) / .16) ** 2) * np.clip((s - 5.6) / .6, 0, 1) * np.clip((11 - s) / 5, 0, 1)
    p.dirt += .35 * np.clip((.05 - z) / .3, 0, 1)
    bare = noise(h, w, (4, 60, 1), (2, 22, .6)) + 1.7 * np.exp(-((s - 7.55) / .35) ** 2 - ((z + .05) / .22) ** 2) * 1.2
    p.paint(np.clip((bare - 2.75) * 2, 0, .6) * (s > 6.4) * (z < .5), (168, 170, 170))
    p.soot += .28 * np.exp(-((z - 1.72 + .05 * (s - 6)) / .15) ** 2) * np.clip((s - 5.6) / .6, 0, 1) * np.clip((10 - s) / 4, 0, 1)
    p.finish()
    return p.images()


def flats():
    c, nr = np.zeros((S.H, S.W, 3), np.uint8) + 200, np.zeros((S.H, S.W, 3), np.uint8) + np.array([128, 128, 90], np.uint8)

    def put(name, p):
        x, y, _ = S.CELL[name]
        a, b = p.images()
        c[y:y + p.h, x:x + p.w], nr[y:y + p.h, x:x + p.w] = a, b

    for name in ('top', 'belly'):
        p = Sheet(2048, 416, 165)
        s, y = p.a, p.b - 1.2
        if name == 'top':
            strugi(p, s, np.interp(s, S.ST[:, 0], S.ST[:, 3]) + .10 * (1 - np.abs(y)))
            p.paint(p.mask(np.maximum(np.abs(y) - .62, np.maximum(s - .93, .40 - s))), (44, 46, 50))  # mata przed szybą
            p.r[(np.abs(y) < .62) & (s < .93)] = .8
        else:
            red, _ = swoosh(s, np.interp(s, S.ST[:, 0], S.ST[:, 2]))
            p.paint(p.mask(red), RED)
            for i, (q, w, col) in enumerate(((.0, .09, CREAM), (.16, .035, ORANGE), (.34, .05, DEEP), (.52, .03, CREAM), (.72, .06, DEEP))):
                spread = .35 + .9 * np.clip((s - 1) / 7, 0, 1)
                p.paint(p.mask(np.abs(np.abs(y) - q * spread) - w / 2 * np.clip((s - .9 - i * .5) / 2.5, 0, 1)) * (s > .9 + i * .5) * (s < 7.7), col)
            p.dirt += .15 + .35 * np.exp(-(y / .35) ** 2)
        p.paint(p.mask(s - .42), INK)
        cuts = [.44, .84, 2.02, 2.60, 3.38, 4.25, 5.35, 6.50, 7.55, 8.2, 8.9, 9.6, 10.3, 10.9]
        p.fields(s, cuts)
        for x in cuts:
            p.line(s - x)
            p.rivets('a', x, 0, 3)
        for yy in (-.62, 0, .62):
            p.line(y - yy)
            p.rivets('b', yy + 1.2, 1.5, 11.3)
        p.finish(flow='a')
        put(name, p)

    for name in ('wing_tl', 'wing_tr', 'wing_bl', 'wing_br'):
        p = Sheet(2048, 406, 200)
        y, x = p.a, p.b
        under = name[5] == 'b'
        p.paint(p.mask(8.55 + .35 * x - y), RED)
        ukosy(p, 8.55 + .35 * x - y)
        p.fields(y, [1.15, 2.4, 4.0, 5.6, 7.2, 8.8])
        for q in (1.15, 1.9, 2.4, 3.2, 4.0, 4.8, 5.6, 6.4, 7.2, 8.0, 8.8, 9.45):
            p.line(p.a - q)
            p.rivets('a', q, .06, 1.18)
        for q in (.10, .52, 1.10):
            p.line(p.b - q)
            p.rivets('b', q, 0, 9.7)
        p.line(np.where(y < 9.5, x - 1.24, 9), .012, .75, 1.5)   # klapy i lotki
        for q in (1.2, 4.0, 6.66, 9.5):
            p.line(np.where(x > 1.24, y - q, 9), .012, .75, 1.5)
        p.edge(p.b)
        if under:
            left = name == 'wing_bl'
            p.text('MADE4', 6.5, .66, .62, CREAM, rot=180, mirror=not left, anchor='mm')
            p.dirt += .15
            p.soot += .50 * np.exp(-((y - S.ENG_Y - .04) / .24) ** 2) * np.clip((x - .85) / .3, 0, 1)
        else:  # chodnik przy kadłubie i sadza za silnikiem
            p.paint(p.mask(np.maximum(np.abs(y - 1.55) - .28, np.abs(x - .7) - .45)) * .55, GREY * .45)
        p.dirt += .12 * np.exp(-((y - S.ENG_Y - .15) / .30) ** 2) * np.clip((x - .5) / .8, 0, 1)
        p.finish()
        put(name, p)

    for name in ('tail_t', 'tail_b'):
        p = Sheet(1140, 296, 200, base=RED)
        for q in (.5, 1.2, 1.9, 2.62, 3.3, 4.0, 4.7):
            p.line(p.a - q)
            p.rivets('a', q, .05, .82)
        p.line(p.b - .84, .012, .75, 1.5)
        p.edge(p.b, .25)
        e = np.minimum(p.a, 2 * S.TAIL_HALF - p.a)
        for o, w, col in ((.55, .10, CREAM), (.72, .05, ORANGE), (.86, .16, DEEP), (1.06, .03, CREAM)):
            p.paint(p.mask(np.abs(e - o - .30 * p.b) - w / 2), col)
        p.soot += .35 * np.clip((.9 - e) / .5, 0, 1)
        p.finish()
        put(name, p)
    for name in ('fin_a', 'fin_b'):
        p = Sheet(390, 560, 200, base=RED)
        for q in (.45, .95, 1.45, 1.95, 2.45):
            p.line(p.b - q)
            p.rivets('b', q, .05, .80)
        p.line(p.a - .86, .012, .75, 1.5)
        for o, w, col in ((1.62, .10, CREAM), (1.78, .05, ORANGE), (1.93, .15, DEEP), (2.11, .03, CREAM)):
            p.paint(p.mask(np.abs(p.b - o + .45 * (p.a - .6)) - w / 2), col)
        # „4” czytelna z zewnętrznej strony; po drugiej stronie pióra lustro cofa odwrócenie arkusza
        p.text('4', .46, .88, .72, WHITE, mirror=name == 'fin_b', slant=.12, anchor='mm')
        rib = np.clip((p.a - .90) / .02, 0, 1)  # przetłoczenia steru
        w = np.exp(-(((p.b / .10 + .5) % 1 - .5) * .10 / .012) ** 2) * rib
        p.z += .12 * w
        p.c *= (1 - .07 * w)[..., None]
        p.rect(1.08, 1.7, 1.40, 2.35, .01, .005, .5)
        p.edge(p.a, .25)
        p.soot += .60 * np.clip((p.b - 1.35) / 1.1, 0, 1) ** 1.5
        p.finish(.7, flow='a')
        put(name, p)
    p = Sheet(590, 356, 180)
    for q in (.10, .80, 1.50, 1.95):
        p.line(p.a - q, dark=.3)
        p.rivets('a', q, 0, 2)
    for q in (.24, 1.19):
        p.line(p.b - q, dark=.3)
    p.paint(p.mask(np.abs(p.a - .38) - .06), RED)
    p.r[:, :16] = .2
    for q in (.30, .62, 1.05, 1.55):   # otwory chłodzenia
        p.paint(p.mask(np.hypot(p.a - 1.12, p.b - q) - .022), (20, 20, 21))
    p.soot += .5 * np.exp(-((p.b - 1.42) / .25) ** 2) * np.clip((p.a - 1.5) / .4, 0, 1)
    p.finish(1.0, flow='a')
    put('nac', p)
    p = Sheet(1100, 160, 200)
    p.paint(p.mask(np.abs(p.a - 2.0) - .12), RED)
    p.finish(.6, flow='a')
    put('strut', p)
    p = Sheet(700, 300, 200)
    p.dirt += .15
    p.finish(.8, flow='a')
    put('gear', p)
    for name, i in S.SWATCH.items():
        x = 3700 + 40 * i
        col = dict(white=(232, 231, 226), body=BODY, dark=(24, 25, 28), rubber=(30, 30, 31), metal=(170, 172, 174),
                   red=RED, green=(20, 150, 80), soot=(16, 15, 14), navy=NAVY, cabin=(56, 58, 63))[name]
        c[1860:1940, x:x + 40] = col
        nr[1860:1940, x:x + 40] = (128, 128, dict(rubber=215, dark=130, metal=70, soot=235, cabin=150).get(name, 95))
    return c, nr


def cabin():
    c, nr = np.zeros((2048, 2048, 3), np.uint8) + 120, np.zeros((2048, 2048, 3), np.uint8) + np.array([128, 128, 150], np.uint8)

    def put(name, p, sy=.85):
        x, y = S.CAB[name]
        a, b = p.images()
        c[y:y + p.h, x:x + p.w], nr[y:y + p.h, x:x + p.w] = a, b

    sheet = lambda w, h, **kw: Sheet(w, h, 225, ky=225 * .85, **kw)  # noqa: E731
    white, cream = np.array([214, 213, 206.]), np.array([205, 203, 192.])
    for name in ('left', 'right'):
        p = sheet(1920, 398, rough=.40, base=white)
        s, z = p.a + S.CAB_S0, 2.02 - p.b
        back = p.mask(S.EDGE - s)
        p.paint(back, cream)
        p.r -= .05 * back
        low = p.mask(np.maximum(z - .72, s - S.EDGE))
        p.paint(low, NAVY)
        p.r += .52 * low
        p.paint(p.mask(np.maximum(np.abs(z - 1.515) - .035, s - S.EDGE)), NAVY)
        for q in np.arange(3.4, 7.5, .92):
            p.line(s - q, .004, .2)
        for q in np.arange(7.95, 10.9, .40):   # płyty w bramie: listwa i wkręty
            p.paint(p.mask(np.abs(s - q) - .006), (165, 167, 166))
            p.z += .3 * p.mask(np.abs(s - q) - .006)
            t = ((z / .12 + .5) % 1 - .5) * .12
            p.paint(p.mask(np.hypot(s - q, t) - .004), (95, 93, 88))
        low_edge = np.interp(s, S.ST[:, 0], S.ST[:, 2])   # otwory tylko przy skośnej dolnej krawędzi
        t = ((s / .16 + .5) % 1 - .5) * .16
        p.paint(p.mask(np.maximum(np.hypot(t, z - low_edge - .12) - .035, 8.0 - s)), (40, 42, 45))
        p.dirt += .12 * np.exp(-((z - 1.0) / .3) ** 2) + .35 * np.exp(-((z - np.maximum(low_edge, 0)) / .15) ** 2) * (s > 6.8)
        p.text('MADE4', 5.90, .47, .115, RED, mirror=name == 'left', anchor='mm')
        p.finish(1.0, flow=None)
        put(name, p)
    p = sheet(1920, 412, rough=.30, base=white)
    for y in (-.33, .33):
        p.paint(p.mask(np.abs(p.b - 1.02 - y) - .0075), (170, 172, 170))
        p.z += .3 * p.mask(np.abs(p.b - 1.02 - y) - .0075)
    for q in (1.84, 3.68, 5.05, 6.6):
        p.line(p.a - q, .004, .12)
    # za progiem to podniesiona brama: błyszcząca blacha z rzędami nitów i zawiasami
    door = p.a > S.EDGE - S.CAB_S0
    p.r[door] = .16
    for q in np.arange(S.EDGE - S.CAB_S0 + .25, 8.6, .5):
        p.line(p.a - q, .003, .18)
        p.rivets('a', q, 0, 2.1)
        t = ((p.b / .045 + .5) % 1 - .5) * .045
        p.paint(p.mask(np.maximum(np.hypot(np.abs(p.a - q) - .016, t) - .003, 0 * t)) * .45, (120, 121, 118))
    for q in (.5, 1.02, 1.54):
        t = ((p.a / .045 + .5) % 1 - .5) * .045
        p.paint(p.mask(np.hypot(p.b - q - .02, t) - .003) * door * .45, (120, 121, 118))
    p.paint(p.mask(np.abs(p.a - (S.EDGE - S.CAB_S0) - .12) - .012), (40, 41, 43))
    p.finish(.3, flow=None)
    put('roof', p)
    p = sheet(1146, 412, rough=.95, base=np.array([84, 89, 102.]))
    y, edge = p.b - 1.02, S.EDGE - S.CAB_S0
    p.c *= (1 + .08 * noise(p.h, p.w, (2, 2, 1), (1.2, 1.2, .6)) + .10 * np.exp(-(y / .35) ** 2))[..., None]
    p.dirt += .25 * np.clip((p.a - edge + .5) / .4, 0, 1) + .15 * np.clip(noise(p.h, p.w, (60, 60, 1)), 0, 2)
    wear = noise(p.h, p.w, (6, 6, 1))
    p.paint(p.mask(np.abs(p.a - edge + .11) - .025) * (wear < .9), (222, 176, 26))   # starty żółty pas przed progiem
    rim = p.mask(edge - .045 - p.a)
    p.paint(rim, (168, 170, 170))
    p.r += (.28 - p.r) * rim
    p.text('MADE4', edge - .62, 1.02, .24, (150, 153, 160), rot=90, anchor='mm')
    p.finish(1.2, flow=None)
    put('floor', p)
    p = sheet(888, 300, rough=.4, base=np.array([210, 209, 202.]))
    p.finish(.6, flow=None)
    put('misc', p)
    return c, nr


def propeller():
    """Smuga trzech łopat: rozmyte sektory, żółte końcówki jako pierścień, prawie nic przy krawędzi."""
    n = 512
    y, x = np.mgrid[:n, :n]
    x, y = (x - n / 2 + .5) / (n / 2 / 1.02), (y - n / 2 + .5) / (n / 2 / 1.02)
    r, t = np.hypot(x, y), np.arctan2(y, x)
    ph = (t / (2 * math.pi) * 3) % 1
    blade = np.exp(-(np.minimum(ph, 1 - ph) / .13) ** 2)
    a = (.08 + .30 * blade) * np.clip((1 - r) * 60, 0, 1) * np.clip((r - .15) * 20, 0, 1) * (1.15 - .55 * r)
    tip = np.clip(1 - np.abs(r - .955) / .04, 0, 1) ** .5
    tip = tip * blade
    col = np.stack([28 + 122 * tip, 29 + 96 * tip, 32 + 18 * tip], -1)
    return np.dstack([col, 255 * np.clip(a + .05 * tip * (r < 1), 0, 1)]).astype(np.uint8)


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    top, bot = side(False), side(True)
    for i, suf in enumerate(('', '-nr')):
        Image.fromarray(np.vstack([top[i], bot[i]])).save(os.path.join(OUT, f'burty{suf}.png'))
    for name, fn in (('platy', flats), ('kabina', cabin)):
        for im, suf in zip(fn(), ('', '-nr')):
            Image.fromarray(im).save(os.path.join(OUT, f'{name}{suf}.png'))
    Image.fromarray(propeller(), 'RGBA').save(os.path.join(OUT, 'smiglo.png'))
    print('pomalowane')
