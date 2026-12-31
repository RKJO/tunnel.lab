"""Meble i przedmioty sali: pufy, stoliki, rośliny, bar, sprzęt lotniczy i wyposażenie zawodów. Układ i miejsca są w `uklad.py`.

Każda funkcja sama oznacza swój przedmiot przez `b.thing(...)`: gdy stanie między kamerą a tunelem, znika w całości.
"""

import math

import numpy as np
from shapely.geometry import Polygon

FLOOR = -0.01
BLACK, DARK, STEEL, WHITE, RED = '#2a2b2f', '#1a1b1f', '#b9bcc0', '#e4e2dc', '#b01e24'
FABRIC = {'navy': '#3c5675', 'red': '#d42f34', 'grey': '#7b8ea6', 'sand': '#b9a88c'}
OAK = ('#a87f55', '#b08a60', '#9c744b', '#b69168', '#a3794f')


def shade(h, k):
    return '#' + ''.join(f'{min(255, round(int(h[i:i + 2], 16) * k)):02x}' for i in (1, 3, 5))


def ngon(n, r, round_, turn=0.0, seg=3):
    """Wielokąt foremny z zaokrąglonymi narożami, `r` = do wierzchołka; punkty w kierunku rosnącego kąta."""
    a = [turn + 2 * math.pi * i / n for i in range(n)]
    k = r - round_ / math.cos(math.pi / n)
    p = np.array(Polygon([(k * math.cos(t), k * math.sin(t)) for t in a]).buffer(round_, quad_segs=seg).exterior.coords)[:-1]
    return p if np.cross(np.append(p[0], 0), np.append(p[1], 0))[2] > 0 else p[::-1]


def circle(r, n):
    a = np.linspace(0, 2 * math.pi, n, endpoint=False)
    return np.stack([r * np.cos(a), r * np.sin(a)], -1)


def lift(p, k, y):
    return [(x * k, y, z * k) for x, z in p]


# --- siedziska ------------------------------------------------------------------------------------

def tufted(b, outline, h, color, seam=.7, plinth=.86):
    """Tapicerowana bryła: cofnięty ciemny cokół, lekko wypukły bok, lamówka na szwie i miękka górna krawędź."""
    R = float(np.linalg.norm(outline, axis=1).min())
    o = lambda d: 1 + d / R  # noqa: E731  odsunięcie obrysu w metrach
    b.loft('plain', [lift(outline, plinth, FLOOR), lift(outline, plinth, .075)], '#17171a', caps='', density=.5)
    y = .06 + (h - .06) * seam
    e = .045
    rings = [(-.05, .062), (-.012, .066), (0, .09), (.012, (.06 + y) / 2), (.004, y - .012), (-.008, y), (.004, y + .012)]
    rings += [(-e + e * math.cos(t) + .002, h - e + e * math.sin(t)) for t in np.linspace(.25, math.pi / 2, 4)]
    rings += [(-e - .05, h + .006)]
    b.loft('fabric', [lift(outline, o(d), yy) for d, yy in rings], FABRIC[color], density=.9)
    b.loft('plain', [lift(outline, o(d), yy) for d, yy in ((.001, y - .007), (.0115, y), (.001, y + .007))], shade(FABRIC[color], .55), caps='', density=.3)


def sofa(b, seat, bolster):
    """Duża okrągła pufa z wałkiem, jak w sali."""
    b.lathe('plain', [(.80, FLOOR), (.82, .02), (.82, .21)], '#2b2724', n=48, density=.7)
    c = FABRIC[seat]
    prof = [(.80, .20), (.88, .215), (.90, .25), (.905, .32), (.90, .39)] + [
        (.85 + .05 * math.cos(a), .40 + .05 * math.sin(a)) for a in np.linspace(.2, math.pi / 2, 5)]
    b.lathe('fabric', prof, c, n=56, density=1.0)
    ring = [(.85 * math.cos(a), .45, .85 * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 56, endpoint=False)]
    b.add('fabric', ring, [(p[0], p[2]) for p in ring], [tuple(range(56))[::-1]], c, density=1.0)
    b.lathe('plain', [(.899, .392), (.909, .4), (.893, .409)], shade(c, .55), n=56, density=.3)
    # wałek: bryła obrotowa wokół osi X
    r, h = .26, .83
    prof = [(.001, -h), (r - .06, -h)] + [(r - .06 + .06 * math.sin(a), -h + .06 - .06 * math.cos(a)) for a in np.linspace(.3, math.pi / 2, 4)]
    prof += [(p[0], -p[1]) for p in prof[::-1]]
    pr, n = np.array(prof), 28
    ln = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(pr, axis=0), axis=1))])
    pos, uv, faces = [], [], []
    for j, (rr, s) in enumerate(prof):
        for i in range(n + 1):
            a = 2 * math.pi * i / n
            pos.append((s, .68 + rr * math.cos(a), -.47 + rr * math.sin(a)))
            uv.append((ln[j], r * a))
    for j in range(len(prof) - 1):
        for i in range(n):
            k = j * (n + 1) + i
            faces.append((k, k + 1, k + n + 2, k + n + 1))
    b.add('fabric', pos, uv, faces, FABRIC[bolster], smooth=True, density=1.0)


def beanbag(b, color, rnd):
    """Worek: niski przód, oparcie z tyłu, pomarszczony czubek."""
    n, rings = 26, []
    ph = [rnd.uniform(0, 6.28) for _ in range(3)]
    for y, r, back, tilt in ((FLOOR, .38, 0, 0), (.04, .47, 0, 0), (.13, .52, 0, 0), (.23, .525, 0, .03), (.32, .49, -.02, .16), (.40, .42, -.07, .38), (.47, .345, -.13, .55),
                             (.55, .27, -.19, .60), (.63, .20, -.24, .5), (.71, .13, -.28, .3), (.76, .055, -.30, .1), (.79, .045, -.30, 0), (.80, .02, -.30, 0)):
        ring = []
        for i in range(n):
            a = 2 * math.pi * i / n
            w = 1 + .035 * math.sin(3 * a + ph[0]) + .02 * math.sin(5 * a + ph[1] + y * 6) + (.05 * math.sin(9 * a + ph[2]) if y > .5 else 0)
            z = r * w * math.sin(a)
            ring.append((r * w * math.cos(a), max(y - tilt * z, FLOOR), z + back))
        rings.append(ring)
    b.loft('fabric', rings, FABRIC[color], density=.9)


def bench(b, r, a0, a1, color, parts=4):
    """Długa ławka po łuku o środku w osi komory: poduchy na ciemnym cokole, w szczelinach ciemne wkładki, końce zaokrąglone."""
    w, h, gap = .28, .44, math.degrees(.0015 / r)
    step, dark = (a1 - a0) / parts, '#17171a'
    side = [(-.04, .085), (0, .10), (.008, .24), (0, .37), (-.015, .415), (-.05, h)]  # (odsunięcie od brzegu, y), od dołu do góry
    prof = [(r + w + d, y) for d, y in side] + [(r - w - d, y) for d, y in side[::-1]]
    piping = [(.001, .363), (.011, .37), (.001, .377)]
    b.lathe('plain', [(r + w - .07, FLOOR), (r + w - .07, .10), (r - w + .07, .10), (r - w + .07, FLOOR)], dark, n=24, a0=a0, a1=a1, smooth=False, density=.5)
    for k in range(parts):
        s0, s1 = a0 + k * step + gap, a0 + (k + 1) * step - gap
        b.lathe('fabric', prof, FABRIC[color], n=9, a0=s0, a1=s1, density=.9)
        b.lathe('plain', [(r + w + d, y) for d, y in piping], shade(FABRIC[color], .55), n=9, a0=s0, a1=s1, density=.3)
        b.lathe('plain', [(r - w - d, y) for d, y in piping[::-1]], shade(FABRIC[color], .55), n=9, a0=s0, a1=s1, density=.3)
        if k:
            b.lathe('plain', [(x + (.004 if x < r else -.004), y - .004) for x, y in prof], dark, n=1, a0=s0 - 3 * gap, a1=s0 + gap, density=.3)
    for ang, turn in ((a0, 180), (a1, 0)):  # półkole na każdym końcu
        t = math.radians(ang)
        kw = dict(cx=r * math.cos(t), cz=r * math.sin(t), a0=ang + turn, a1=ang + turn + 180)
        b.lathe('plain', [(w - .07, FLOOR), (w - .07, .10)], dark, n=14, density=.4, **kw)
        b.lathe('fabric', [(w + d, y) for d, y in side] + [(.001, h)], FABRIC[color], n=18, density=.9, **kw)
        b.lathe('plain', [(w + d, y) for d, y in piping], shade(FABRIC[color], .55), n=18, density=.3, **kw)


SEAT_KINDS = {  # rodzaj: (wysokość siedziska, promień zajętego miejsca, górna krawędź)
    'sofa': (.45, .90, .95), 'round': (.42, .62, .43), 'hex': (.43, .52, .44), 'drum': (.46, .34, .47), 'cube': (.45, .32, .46), 'bean': (.32, .50, .86),
    'bench': (.44, .30, .45)}


def seat_occ(x, z, kind):
    """Oznaczenie siedziska; to samo dostaje, co przy nim stoi. Wałek sofy wystaje poza koło."""
    _, r, top = SEAT_KINDS[kind]
    return x, z, 1.12 if kind == 'sofa' else r, top


def table_occ(x, z, r, h):
    return x, z, r + .02, h + .25


def seat(b, x, z, rot, kind, color, color2, rnd):
    b.thing(*seat_occ(x, z, kind)).at(x, 0, z, rot)
    if kind == 'sofa':
        sofa(b, color, color2)
    elif kind == 'round':
        tufted(b, circle(.60, 38), .42, color)
    elif kind == 'hex':
        tufted(b, ngon(6, .51, .05), .43, color, seam=.55)
    elif kind == 'drum':
        tufted(b, circle(.32, 28), .46, color, seam=.82, plinth=.9)
    elif kind == 'cube':
        tufted(b, ngon(4, .45 / math.sqrt(2) + .012, .035, math.pi / 4), .45, color, seam=.86, plinth=.9)
    elif kind == 'bean':
        beanbag(b, color, rnd)
    b.at().thing()


# --- stoliki, rośliny, lampy ----------------------------------------------------------------------

def cup(b, g, x, y, z, color=WHITE):
    b.lathe(g, [(.026, y), (.038, y + .09)], color, n=12, cx=x, cz=z, density=.3)
    b.disc(g, .034, y + .078, '#3a2418', n=12, cx=x, cz=z, density=.3)


def table(b, x, z, r, h, color, rnd, items=True):
    b.thing(*table_occ(x, z, r, h)).at(x, 0, z, rnd.uniform(0, 360))
    b.lathe('plain', [(r * .62, FLOOR), (r * .62, .012), (r * .6, .018), (.03, .024), (.024, .05), (.024, h - .03)], '#33343a', n=28, density=.4)
    b.lathe('plain', [(r - .03, h - .028), (r, h - .02), (r, h - .006), (r - .006, h)], shade(color, .8), n=36, density=.5)
    b.disc('plain', r - .006, h, color, n=36, density=.9)
    b.disc('plain', r - .03, h - .028, '#33343a', n=20, down=True, density=.3)
    if items:  # pisma i kubek
        for k, (c, e) in enumerate((('#d9d5cd', '#c8202a'), ('#7f9bb0', '#2b3a52'), ('#c8202a', '#e9e7e1'))[:rnd.choice((2, 3))]):
            t = rnd.uniform(-.5, .5)
            m = np.array([(-.1, -.14), (.1, -.14), (.1, .14), (-.1, .14)])
            rot = np.array([[math.cos(t), -math.sin(t)], [math.sin(t), math.cos(t)]])
            p = m @ rot.T + (-.08 + .03 * k, .02 * k)
            b.slab('plain', p, h + .0045 * k + .001, h + .0045 * (k + 1), c, density=.6)
            s = np.array([(-.085, -.12), (.085, -.12), (.085, -.02), (-.085, -.02)]) @ rot.T + (-.08 + .03 * k, .02 * k)
            b.add('plain', [(q[0], h + .0045 * (k + 1) + .0008, q[1]) for q in s], s, [(3, 2, 1, 0)], e, density=.6)
        cup(b, 'plain', r * .55, h, r * .3)
    b.at().thing()


def planter(b, x, z, r, h, color):
    b.lathe('plain', [(r * .78, FLOOR), (r * .8, 0), (r, h - .02), (r, h), (r - .02, h), (r - .025, h - .05)], color, n=28, cx=x, cz=z, density=.5)
    b.disc('plain', r - .02, h - .05, '#2a211a', cx=x, cz=z, n=20, density=.5)


def leaf(b, pts, width, color):
    """Liść z łamanej: zwęża się ku końcowi, widać go z obu stron."""
    p = np.asarray(pts, float)
    m = len(p)
    d = p[-1] - p[0]
    s = np.cross(d, (0, 1, 0))
    s = s / np.linalg.norm(s) if np.linalg.norm(s) > 1e-3 else np.array([1., 0, 0])
    t = np.linspace(0, 1, m)
    w = width * np.sin(np.pi * np.clip(t * .82 + .16, 0, 1)) ** .8
    w[-1] = .001
    pos = np.vstack([p - s * w[:, None], p + s * w[:, None]])
    ln = np.linspace(0, np.linalg.norm(d), m)
    uv = [(a, 0) for a in ln] + [(a, 2 * width) for a in ln]
    f = [(i, i + 1, m + i + 1, m + i) for i in range(m - 1)]
    for g in (f, [q[::-1] for q in f]):
        b.add('plain', pos, uv, g, color, density=.35, smooth=True)


GREENS = ('#3f5a34', '#4d6b3c', '#34492c', '#5a7842')


def plant(b, x, z, kind, rnd, pot='#d8d5ce'):
    if kind == 'fikus':
        b.thing(x, z, .62, 2.0)
        planter(b, x, z, .23, .42, pot)
        b.tube('plain', (x, .34, z), (x + .04, 1.25, z - .02), .018, '#5a4632', n=6, density=.4)
        for _ in range(130):
            a, e, r = rnd.uniform(0, 6.283), rnd.uniform(-.5, 1.3), rnd.uniform(.12, .48)
            c = np.array([x + .02 + r * math.cos(a) * math.cos(e), 1.35 + .62 * math.sin(e), z + r * math.sin(a) * math.cos(e)])
            d = np.array([math.cos(a), rnd.uniform(-.7, .4), math.sin(a)]) * rnd.uniform(.10, .16)
            leaf(b, [c, c + d * .55, c + d], rnd.uniform(.028, .042), rnd.choice(GREENS))
    elif kind == 'sansewieria':
        b.thing(x, z, .3, 1.25)
        planter(b, x, z, .2, .40, pot)
        for _ in range(17):
            a, r = rnd.uniform(0, 6.283), rnd.uniform(.01, .11)
            h, lean = rnd.uniform(.45, .85), rnd.uniform(.03, .2)
            p0 = np.array([x + r * math.cos(a), .34, z + r * math.sin(a)])
            out = np.array([math.cos(a), 0, math.sin(a)])
            tw = rnd.uniform(0, 3.14)
            side = np.array([math.cos(tw), 0, math.sin(tw)])
            t = np.linspace(0, 1, 5)
            mid = [p0 + out * lean * u * u + (0, h * u, 0) for u in t]
            w = .032 * np.array([.8, 1, 1, .75, .03])
            pos = np.vstack([np.array(mid) - side * w[:, None], np.array(mid) + side * w[:, None]])
            uv = [(u * h, 0) for u in t] + [(u * h, .06) for u in t]
            f = [(i, i + 1, 6 + i, 5 + i) for i in range(4)]
            for g in (f, [q[::-1] for q in f]):
                b.add('plain', pos, uv, g, rnd.choice(('#4a6340', '#3b5236', '#6a7f4e')), density=.4, smooth=True)
    else:  # palma: łukowate pędy z parami listków
        b.thing(x, z, .8, 2.0)
        planter(b, x, z, .25, .46, pot)
        for k in range(9):
            a, L, up = 2 * math.pi * k / 9 + rnd.uniform(-.25, .25), rnd.uniform(.55, .8), rnd.uniform(.9, 1.45)
            out = np.array([math.cos(a), 0, math.sin(a)])
            side = np.array([-math.sin(a), 0, math.cos(a)])
            stem = lambda u: np.array([x, .4, z]) + out * L * u ** 1.5 + np.array([0, up * (u - .38 * u ** 3), 0])  # noqa: E731,B023
            for i in range(4):
                b.tube('plain', stem(i / 4), stem((i + 1) / 4), .007, '#55713c', n=4, density=.3)
            for i in range(3, 12):
                u = i / 11
                c = stem(u)
                ll = .30 * math.sin(math.pi * min(.95, .25 + .7 * u))
                for s in (-1, 1):
                    d = side * s * ll + out * ll * .55 + np.array([0, -.10 * ll / .3, 0])
                    leaf(b, [c, c + d * .5 + (0, .02, 0), c + d], .016, GREENS[(i + k) % 4])
    b.thing()


def pendant(b, x, z, ceiling, bottom, r, color):
    """Lampa na przewodzie: metalowy klosz i świecąca kula w środku."""
    b.thing(x, z, r, bottom, hangs=True)
    top = bottom + r * .95
    b.tube('plain', (x, ceiling, z), (x, top, z), .005, DARK, n=5, density=.3)
    b.lathe('plain', [(.045, ceiling - .035), (.045, ceiling)], DARK, n=14, cx=x, cz=z, density=.3)
    prof = [(r, bottom), (r * .98, bottom + r * .2), (r * .8, bottom + r * .55), (r * .42, bottom + r * .82), (.03, top), (.012, top + .06)]
    b.lathe('plain', prof, color, n=26, cx=x, cz=z, density=.5)
    b.lathe('plain', [(p[0] - .006, p[1]) for p in prof[:5]], '#d8d2c6', n=26, cx=x, cz=z, inside=True, density=.5)
    b.ball('globe', (x, bottom + r * .42, z), r * .42, (1, 1, 1), n=14, m=8)
    b.thing()


# --- bar i recepcja -------------------------------------------------------------------------------

def stool(b, x, z, rot, color):
    b.thing(x, z, .22, .95).at(x, 0, z, rot)
    b.lathe('plain', [(.20, FLOOR), (.20, .008), (.19, .016), (.03, .03), (.022, .05), (.022, .68)], '#33343a', n=22, density=.4)
    b.lathe('plain', [(.13, .285), (.142, .295), (.13, .305), (.118, .295), (.13, .285)], STEEL, n=20, density=.3)
    b.tube('plain', (-.12, .295, 0), (.12, .295, 0), .008, STEEL, n=5, density=.3)
    b.lathe('fabric', [(.15, .675), (.172, .685), (.178, .71), (.172, .737), (.15, .75), (.001, .755)], FABRIC[color], n=24, density=.6)
    b.lathe('plain', [(.155, .665), (.155, .69)], DARK, n=20, density=.3)
    # niskie oparcie z giętej blachy, od strony −z
    b.lathe('plain', [(.185, .77), (.19, .93)], '#33343a', n=10, a0=215, a1=325, density=.4)
    b.lathe('plain', [(.18, .77), (.185, .93)], '#4a4b53', n=10, a0=215, a1=325, inside=True, density=.4)
    for a in (235, 305):
        t = math.radians(a)
        b.tube('plain', (.14 * math.cos(t), .69, .14 * math.sin(t)), (.187 * math.cos(t), .80, .187 * math.sin(t)), .007, '#33343a', n=5, density=.3)
    b.at().thing()


def coffee_machine(b, x, y, z, rot):
    """Ekspres kolbowy: korpus, dwie grupy, tacka, filiżanki na górze."""
    b.at(x, y, z, rot)
    b.box('plain', 0, .05, -.06, .62, .36, .34, '#b3b6ba', bevel=.018, density=.6)
    b.box('plain', 0, .13, -.234, .50, .20, .012, '#33363c', bevel=.004, density=.4)  # tył, od strony gości
    b.box('plain', 0, .355, -.235, .62, .03, .014, '#c8202a', density=.4)
    b.box('plain', 0, .05, .18, .60, .055, .2, '#33363c', bevel=.006, density=.4)
    b.box('plain', 0, .30, .16, .62, .12, .16, '#c8202a', bevel=.02, density=.6)
    for s in (-.16, .16):
        b.lathe('plain', [(.032, .235), (.036, .30)], STEEL, n=14, cx=s, cz=.17, density=.4)
        b.tube('plain', (s, .25, .19), (s, .235, .33), .011, DARK, n=6, caps=True, density=.3)
        cup(b, 'plain', s, .106, .18)
    for s in (-.285, .285):
        b.tube('plain', (s, .32, .24), (s * 1.04, .14, .27), .006, STEEL, n=5, density=.3)
    for i in range(5):
        for j in range(2):
            b.lathe('plain', [(.025, .412), (.036, .462), (.032, .46), (.022, .42)], WHITE, n=10, cx=-.22 + i * .11, cz=-.13 + j * .1, density=.3)
    for sx in (-.26, .26):
        for sz in (-.18, .2):
            b.lathe('plain', [(.018, 0), (.018, .055)], DARK, n=8, cx=sx, cz=sz, density=.3)
    b.at()


def bottle(b, g, x, y, z, color, h=.28, cap=DARK, **kw):
    b.lathe(g, [(.034, y), (.034, y + h * .58), (.013, y + h * .78), (.013, y + h * .94)], color, n=10, cx=x, cz=z, **kw)
    b.lathe(g, [(.016, y + h * .92), (.016, y + h), (.001, y + h + .001)], cap, n=8, cx=x, cz=z, **kw)


def counter(b, x, z, L, depth=.68, h=1.08):
    """Lada z ryflowanym frontem ku −X, z dwóch przedmiotów, żeby nie znikała cała naraz. Zwraca ich oznaczenia:
    to, co stoi na blacie, musi zniknąć razem ze swoją połową."""
    occ = []
    for part, s in ((0, -1), (1, 1)):
        zc = z + s * L / 4
        occ.append((x, zc, 1.12, 1.55))
        b.thing(*occ[-1]).at(x, 0, zc, -90)
        w = L / 2
        end = 'l' if part else 'r'  # styk połówek (lokalne x rośnie ku +z świata)
        b.box('plain', 0, FLOOR, -.02, w, .11, depth - .1, '#101114', skip='tk' + end, density=.4)
        b.box('plain', 0, .1, -.03, w, h - .14, depth - .06, '#7d828a', skip='ftb' + end, density=.6)
        n = round(w / .085)
        f0, f1 = depth / 2 - .06, depth / 2 - .034
        for i in range(n):  # ryfle: trapez
            xx, hw = -w / 2 + w * (i + .5) / n, w / n / 2
            pts = [(xx - hw, f0), (xx - hw * .35, f1), (xx + hw * .35, f1), (xx + hw, f0)]
            for (xa, za), (xb, zb) in zip(pts[:-1], pts[1:]):
                b.quad('plain', (xa, .1, za), (xb, .1, zb), (xb, h - .04, zb), (xa, h - .04, za), '#9a9fa6' if i % 2 else '#7d828a', density=.5)
        b.box('plain', 0, h - .04, 0, w, .04, depth, '#d8d5ce', skip='bk' + end, density=.8)
        b.box('plain', 0, h - .04, -.001, w, .04, depth, '#d8d5ce', skip='flrtb', density=.4)
        b.box('plain', 0, h - .19, depth / 2, w, .075, .075, RED, bevel=.012, skip='k' + end, density=.5)
    b.at().thing()
    return occ


# --- sprzęt lotniczy ------------------------------------------------------------------------------

def helmet(b, x, y, z, color, visor, yaw=0.0):
    """Kask: skorupa, gumowy rant, szybka od przodu (+z)."""
    r = .135
    prof = [(r * .80, y), (r * .95, y + .05), (r, y + .11), (r * .93, y + .17), (r * .72, y + .22), (r * .4, y + .25), (.001, y + .258)]
    b.lathe('plain', prof, color, n=20, cx=x, cz=z, density=.6)
    b.lathe('plain', [(r * .72, y + .001), (r * .84, y), (r * .85, y + .014)], DARK, n=20, cx=x, cz=z, density=.3)
    vis = [(r * .975, y + .065), (r * 1.035, y + .10), (r * 1.02, y + .14), (r * .955, y + .172)]
    b.lathe('plain', vis, visor, n=10, cx=x, cz=z, a0=28 + yaw, a1=152 + yaw, density=.6)


SUITS = (('#c8202a', '#2a2b2f'), ('#2f4a6e', '#c9c5bb'), ('#33353b', '#c8202a'), ('#c9c5bb', '#2f4a6e'), ('#2f4a6e', '#2f4a6e'), ('#33353b', '#7b8ea6'),
         ('#7b8ea6', '#2a2b2f'), ('#c8202a', '#c9c5bb'), ('#33353b', '#33353b'))


def suit(b, x, y, z, yaw, colors, rnd):
    """Kombinezon na wieszaku, `y` = wysokość drążka. Tułów, nogawki, rękawy z kontrastowym pasem."""
    main, trim = colors
    b.at(x, y - 1.62, z, yaw)
    el = lambda cx, w, d, yy, cz=0.0, n=12: [(cx + w * math.cos(t), yy, cz + d * math.sin(t)) for t in np.linspace(0, 2 * math.pi, n, endpoint=False)]  # noqa: E731
    b.loft('plain', [el(0, .175, .085, .80), el(0, .165, .08, .92), el(0, .18, .09, 1.12), el(0, .205, .09, 1.34), el(0, .19, .07, 1.44), el(0, .07, .05, 1.50),
                     el(0, .06, .05, 1.54)], main, density=.55)
    for s in (-1, 1):
        j = rnd.uniform(-.015, .015)
        b.loft('plain', [el(s * .10 + j, .06, .055, .10), el(s * .10 + j, .07, .062, .30), el(s * .09, .082, .07, .60), el(s * .085, .092, .083, .84)], main, caps='', density=.5)
        b.loft('plain', [el(s * .10 + j, .062, .057, .06), el(s * .10 + j, .062, .057, .12)], trim, caps='', density=.3)
        b.loft('plain', [el(s * .275, .045, .048, .82, .02), el(s * .262, .056, .056, 1.08, .01), el(s * .235, .066, .066, 1.30), el(s * .165, .06, .06, 1.44)], trim, density=.5)
    b.quad('plain', (-.008, .86, .096), (.008, .86, .096), (.008, 1.42, .088), (-.008, 1.42, .088), shade(trim, .8), density=.3)
    b.tube('plain', (-.17, 1.455, 0), (0, 1.535, 0), .007, STEEL, n=5, density=.3)
    b.tube('plain', (.17, 1.455, 0), (0, 1.535, 0), .007, STEEL, n=5, density=.3)
    b.tube('plain', (0, 1.535, 0), (0, 1.62, 0), .004, STEEL, n=5, density=.3)
    b.at()


def suit_rail(b, x, z, L, rnd):
    """Wieszak z kombinezonami pod ścianą +Z."""
    y = 1.78
    for s in (-1, 1):
        b.tube('plain', (x + s * L / 2, .02, z), (x + s * L / 2, y, z), .018, '#33343a', n=8, density=.4)
        b.tube('plain', (x + s * L / 2, .03, z - .24), (x + s * L / 2, .03, z + .24), .018, '#33343a', n=8, caps=True, density=.4)
    b.tube('plain', (x - L / 2, y, z), (x + L / 2, y, z), .016, STEEL, n=8, caps=True, density=.4)
    b.tube('plain', (x - L / 2, .22, z), (x + L / 2, .22, z), .012, '#33343a', n=6, density=.4)
    n = int(L / .27)
    for i in range(n):
        yaw = 180 if i in (0, n - 1) else 90 + rnd.uniform(18, 40)
        suit(b, x - L / 2 + L * (i + .5) / n + (.06 if i == 0 else -.06 if i == n - 1 else 0), y, z, yaw, SUITS[i % len(SUITS)], rnd)


def helmet_wall(b, x, z, w, rnd):
    """Trzy dębowe półki z kaskami na ciemnej płycie, przodem ku −Z."""
    b.at(x, 0, z, 180)
    b.box('plain', 0, .62, .012, w, 1.5, .024, '#22344c', skip='kb', density=.6)
    cols = ('#c8202a', '#e4e2dc', '#2f4a6e', '#2a2b2f', '#e0a326', '#7f9bb0', '#e4e2dc', '#c8202a', '#3d6b57')
    n = int(w / .36)
    for k in range(3):
        y = .70 + k * .46
        b.box('plain', 0, y, .16, w - .06, .03, .28, OAK[k], bevel=.004, density=.6)
        for s in (-1, 1):
            b.box('plain', s * (w / 2 - .12), y - .1, .1, .02, .1, .15, DARK, density=.3)
        for i in range(n):
            if (i * 3 + k * 5) % 11 == 7:  # wolne miejsce po wypożyczonym
                continue
            xx = -w / 2 + .03 + (w - .06) * (i + .5) / n
            helmet(b, xx, y + .031, .165, cols[(i * 4 + k * 3) % len(cols)], '#23262c' if (i + k) % 3 else '#5b7486', rnd.uniform(-14, 14))
    b.at()


def lockers(b, x, z, n, rnd):
    """Szafki dwudrzwiowe pod ścianą +Z: n kolumn po 40 cm."""
    w, d, h = .40, .45, 1.92
    b.at(x, 0, z, 180)
    b.box('plain', 0, FLOOR, 0, n * w, .09, d - .06, '#101114', skip='tkb', density=.3)
    b.box('plain', 0, .08, 0, n * w, h - .08, d, '#1f2024', skip='kb', density=.6)
    for i in range(n):
        for k in range(2):
            c = '#c8202a' if (i, k) in ((2, 1), (5, 0)) else '#3f5a74' if (i + k) % 3 == 0 else '#4a4d55'
            cx, y = -n * w / 2 + (i + .5) * w, .10 + k * .905
            b.box('plain', cx, y, d / 2 + .006, w - .014, .892, .016, c, bevel=.004, skip='kb', density=.45)
            b.box('plain', cx + .14, y + .42, d / 2 + .02, .018, .09, .014, STEEL, skip='kb', density=.3)
            for j in range(3):
                b.quad('plain', (cx - .07, y + .74 + j * .03, d / 2 + .0145), (cx + .07, y + .74 + j * .03, d / 2 + .0145),
                       (cx + .07, y + .748 + j * .03, d / 2 + .0145), (cx - .07, y + .748 + j * .03, d / 2 + .0145), '#17181b', density=.3)
    b.at()


def monitor(b, g, x, y, z, w, tilt=0.0, **kw):
    """Obudowa monitora na nóżce; ekran (świecący) dokłada `hala.py` z listy `MONITORS`."""
    h = w * .57
    b.lathe(g, [(.09, y), (.09, y + .008), (.02, y + .014)], DARK, n=14, cx=x, cz=z - .04, **kw)
    b.box(g, x, y, z - .04, .035, .14, .03, DARK, **kw)
    b.box(g, x, y + .10, z, w, h, .035, DARK, bevel=.004, **kw)
    return y + .10 + h / 2


def chair(b, g, x, z, rot, color=BLACK, **kw):
    """Krzesło obrotowe: pięć ramion, siedzisko, oparcie; przód ku +z."""
    b.at(x, 0, z, rot)
    for k in range(5):
        a = 2 * math.pi * k / 5 + .3
        b.tube(g, (0, .09, 0), (.26 * math.cos(a), .055, .26 * math.sin(a)), .016, '#33343a', n=5, **kw)
        b.lathe(g, [(.02, FLOOR), (.026, .02), (.02, .05)], DARK, n=8, cx=.27 * math.cos(a), cz=.27 * math.sin(a), **kw)
    b.tube(g, (0, .08, 0), (0, .43, 0), .025, STEEL, n=8, **kw)
    sq = lambda w, d, k, y, cz=0: [(px * k * w, y, cz + pz * k * d) for px, pz in ngon(4, 1, .2, math.pi / 4)]  # noqa: E731
    b.loft(g, [sq(.30, .30, .9, .425), sq(.31, .31, 1, .45), sq(.31, .31, 1, .48), sq(.31, .31, .9, .50)], color, caps='tb', **kw)
    b.box(g, 0, .46, -.225, .06, .2, .02, DARK, **kw)
    b.box(g, 0, .60, -.215, .42, .40, .05, color, bevel=.018, **kw)
    b.at()


def console(b, x, z, rot):
    """Stanowisko operatora tunelu: pulpit z trzema monitorami, klawiatura, przyciski, lampka. Operator patrzy na komorę.
    Zwraca opisy ekranów do `MONITORS`."""
    occ = (x, z, 1.0, 1.32)
    b.thing(*occ).at(x, 0, z, rot)
    b.box('plain', 0, .74, 0, 1.7, .035, .72, '#c9c5bb', bevel=.006, density=.7)
    for s in (-1, 1):
        b.box('plain', s * .80, FLOOR, 0, .035, .75, .62, '#c9c5bb', bevel=.004, skip='tb', density=.5)
    b.box('plain', 0, .12, .30, 1.56, .62, .02, '#3f5a78', density=.5)  # osłona nóg od strony tunelu
    b.box('plain', .55, .26, -.05, .4, .48, .46, '#8b8e92', bevel=.006, density=.4)
    scr = []
    a = math.radians(rot)
    for dx, dz, yaw in ((-.50, .13, 192), (.02, .19, 180), (.54, .13, 168)):
        wx, wz = x + dx * math.cos(a) + dz * math.sin(a), z - dx * math.sin(a) + dz * math.cos(a)
        b.at(wx, 0, wz, rot + yaw)
        cy = monitor(b, 'plain', 0, .775, 0, .50, density=.45)
        t = math.radians(rot + yaw)
        scr.append(dict(c=(wx - .008 * math.sin(t), cy, wz - .008 * math.cos(t)), rot=rot + yaw, w=.475, h=.262, occ=occ))
    b.at(x, 0, z, rot)
    b.box('plain', -.05, .775, -.18, .42, .018, .14, DARK, bevel=.004, density=.4)
    b.box('plain', .42, .775, -.17, .30, .05, .2, '#4a4b53', bevel=.008, density=.5)
    b.lathe('plain', [(.022, .825), (.03, .84), (.028, .85), (.001, .855)], '#d42f34', n=14, cx=.34, cz=-.17, density=.4)
    for k in range(3):
        b.lathe('plain', [(.012, .825), (.012, .836), (.001, .837)], ('#3d8b57', '#e0a326', '#e4e2dc')[k], n=10, cx=.43 + .05 * k, cz=-.14, density=.3)
    b.tube('plain', (.47, .825, -.21), (.47, .88, -.22), .007, STEEL, n=6, caps=True, density=.3)
    cup(b, 'plain', -.62, .775, -.2, '#c8202a')
    chair(b, 'plain', x - .68 * math.sin(a) + .08 * math.cos(a), z - .68 * math.cos(a) - .08 * math.sin(a), rot + 12, '#6b7078', density=.4)
    b.at().thing()
    return scr


def totem(b, x, z, rot):
    """Stojąca tablica z czasami lotów."""
    occ = (x, z, .42, 1.95)
    b.thing(*occ).at(x, 0, z, rot)
    b.box('plain', 0, FLOOR, 0, .78, .035, .42, '#33343a', bevel=.008, density=.4)
    b.box('plain', 0, .02, 0, .74, 1.9, .07, '#17181b', bevel=.012, skip='b', density=.6)
    b.box('plain', 0, .30, .037, .60, .62, .006, '#22344c', skip='kb', density=.5)
    b.quad('plain', (.30, .30, -.0355), (-.30, .30, -.0355), (-.30, 1.80, -.0355), (.30, 1.80, -.0355), '#22344c', density=.4)
    for k, (w, c) in enumerate(((.34, '#c8202a'), (.46, '#7f9bb0'), (.26, '#e4e2dc'))):  # łuki toru lotu
        p = [(-.27 + .54 * t, .44 + k * .11 + w * .5 * math.sin(math.pi * t) * .6, .042) for t in np.linspace(0, 1, 12)]
        b.ribbon('plain', p, .022, (0, 0, 1), c, density=.4)
        b.ribbon('plain', [(-px, py + .55, -.038) for px, py, _ in p], .03, (0, 0, -1), c, density=.4)
    b.at().thing()
    t = math.radians(rot)
    return [dict(c=(x + .012 * math.sin(t), 1.42, z + .012 * math.cos(t)), rot=rot, w=.66, h=.76, occ=occ)]


def rack(b, x, z, rot):
    """Stojak z ulotkami."""
    b.thing(x, z, .26, 1.65).at(x, 0, z, rot)
    b.box('plain', 0, FLOOR, 0, .36, .04, .36, STEEL, bevel=.006, density=.4)
    b.box('plain', 0, .03, -.1, .3, 1.6, .02, '#2b2c30', bevel=.004, density=.5)
    for k in range(4):
        b.box('plain', 0, .335 + k * .33, -.06, .28, .06, .07, '#2b2c30', skip='k', density=.3)
        b.box('plain', -.07, .35 + k * .33, -.06, .11, .21, .02, ('#c8202a', '#e9e7e1', '#3f5a74', '#e9e7e1')[k], density=.5)
        b.box('plain', .07, .35 + k * .33, -.06, .11, .21, .02, ('#e9e7e1', '#33363c', '#c8202a', '#7f9bb0')[k], density=.5)
    b.at().thing()


# --- zawody (grupa `ev`: kolor i światło w wierzchołkach, `evglow`: świeci samo) --------------------

def tripod_legs(b, h, spread, r=.014, turn=.4, foot=.012):
    for k in range(3):
        a = 2 * math.pi * k / 3 + turn
        b.tube('ev', (0, h, 0), (spread * math.cos(a), foot, spread * math.sin(a)), r, '#33363c', n=5, caps=True)
        b.tube('ev', (0, h * .45, 0), (spread * .56 * math.cos(a), h * .45, spread * .56 * math.sin(a)), r * .5, '#33363c', n=4)


def camera_body(b):
    """Kamera: korpus, obiektyw z osłoną, wizjer; przód ku +z, spód w (0, 0)."""
    b.box('ev', 0, 0, -.02, .14, .17, .30, '#1a1b1f', bevel=.012)
    b.tube('ev', (0, .085, .13), (0, .085, .25), .046, '#101114', n=14)
    b.tube('ev', (0, .085, .25), (0, .085, .31), .058, '#17181b', n=14, caps=True)
    b.box('ev', 0, .19, .0, .035, .035, .2, '#26272b', bevel=.006)
    for s in (-.07, .07):
        b.box('ev', 0, .165, s, .025, .03, .02, '#26272b')
    b.box('ev', -.11, .10, -.10, .09, .055, .02, '#1a1b1f', bevel=.004)


def tripod_camera(b, x, z, rot, occ):
    """`occ`: wspólny obrys kamery i operatora (ten sam w `widownia.json`), żeby znikali razem."""
    b.thing(*occ).at(x, 0, z, rot)
    tripod_legs(b, 1.05, .46, turn=.5)
    b.tube('ev', (0, .9, 0), (0, 1.38, 0), .022, '#33363c', n=7)
    b.lathe('ev', [(.05, 1.36), (.055, 1.40), (.05, 1.44)], '#33363c', n=12)
    b.tube('ev', (.08, 1.42, -.05), (.24, 1.24, -.42), .011, '#33363c', n=6, caps=True)
    b.at(x, 1.44, z, rot)
    camera_body(b)
    b.at().thing()


def jib(b, x, z, rot, reach=1.9, y0=1.35, y1=2.45):
    """Żuraw kamerowy: statyw, wysięgnik z cięgnem, przeciwwaga, kamera na końcu; rot = kierunek wysięgnika."""
    a = math.radians(rot)
    b.thing(x + .55 * math.sin(a), z + .55 * math.cos(a), 1.7, y1 + .15).at(x, 0, z, rot)
    tripod_legs(b, 1.15, .62, r=.02, turn=math.pi / 6)
    b.tube('ev', (0, 1.0, 0), (0, y0 + .05, 0), .035, '#33363c', n=8)
    b.box('ev', 0, y0 - .08, 0, .14, .16, .12, '#26272b', bevel=.012)
    k = (y1 - y0) / reach
    for off, r in ((.0, .028), (.13, .010)):
        b.tube('ev', (0, y0 + off - .8 * k, -.8), (0, y0 + off + (y1 - y0), reach), r, '#4a4b50', n=8, caps=True)
    for t in (-.7, 0, .7, 1.4, reach - .04):
        b.tube('ev', (0, y0 + t * k, t), (0, y0 + .13 + t * k, t), .008, '#4a4b50', n=5)
    for s in (-.05, .05):  # talerze
        b.at(x, 0, z, rot)
        b.tube('ev', (s - .03, y0 - .8 * k, -.8), (s + .03, y0 - .8 * k, -.8), .13, '#17181b', n=16, caps=True)
    b.tube('ev', (0, y1, reach - .02), (0, y1 - .16, reach - .02), .02, '#26272b', n=7, caps=True)
    sa, ca = math.sin(a), math.cos(a)
    b.at(x + (reach + .02) * sa, y1 - .33, z + (reach + .02) * ca, rot)
    camera_body(b)
    b.at().thing()


def blinder(b, x, z, rot):
    """Panel 5 × 5 żarówek na statywie."""
    b.thing(x, z, .5, 2.4).at(x, 0, z, rot)
    b.box('ev', 0, 1.75, 0, .62, .62, .09, '#26272b', bevel=.01)
    for s in (-1, 1):
        b.box('ev', s * .33, 1.98, 0, .02, .14, .05, '#33363c')
    b.box('ev', 0, 1.70, 0, .68, .025, .04, '#33363c')
    b.tube('ev', (0, .6, 0), (0, 1.75, 0), .018, '#33363c', n=6)
    tripod_legs(b, .75, .48, .013)
    for i in range(5):
        for j in range(5):
            cx, cy = -.24 + i * .12, 1.82 + j * .12
            ring = [(cx + .042 * math.cos(t), cy + .042 * math.sin(t), .052) for t in np.linspace(0, 2 * math.pi, 10, endpoint=False)]
            b.add('evglow', ring, [(0, 0)] * 10, [tuple(range(10))], '#ffb9a0')
    b.at().thing()


def wash(b, p, aim, ceiling):
    """Mała lampa na drążku pod sufitem, zwrócona ku `aim`."""
    p, d = np.array(p), np.array(aim) - np.array(p)
    d /= np.linalg.norm(d)
    b.thing(p[0], p[2], .24, p[1] - .16, hangs=True)
    b.tube('ev', p + (0, .02, 0), (p[0], ceiling, p[2]), .012, '#33363c', n=6)
    b.lathe('ev', [(.05, ceiling - .03), (.05, ceiling)], '#33363c', n=12, cx=p[0], cz=p[2])
    b.tube('ev', p - d * .13, p + d * .11, .085, '#1d1e22', n=14, caps=True)
    s = np.cross(d, (0, 1, 0))
    s /= np.linalg.norm(s)
    u = np.cross(s, d)
    b.add('evglow', [p + d * .112 + .072 * (s * math.cos(i) + u * math.sin(i)) for i in np.linspace(0, 2 * math.pi, 14, endpoint=False)], [(0, 0)] * 14, [tuple(range(14))], '#ff4a3c')
    b.thing()


def moving_head(b, x, z, aim, color, h=1.95):
    """Ruchoma głowa na wieżyczce z kratownicy; `aim` = punkt, na który świeci."""
    b.thing(x, z, .43, h + .65).at(x, 0, z, 0)
    b.box('ev', 0, FLOOR, 0, .6, .03, .6, '#26272b', bevel=.006)
    q = .12
    for sx, sz in ((-q, -q), (q, -q), (q, q), (-q, q)):
        b.tube('ev', (sx, .02, sz), (sx, h, sz), .016, '#a9acb0', n=6)
    k = round(h / .3)
    for i in range(k):  # wykratowanie
        y0, y1 = .04 + (h - .06) * i / k, .04 + (h - .06) * (i + 1) / k
        for (ax, az), (bx, bz) in (((-q, -q), (q, -q)), ((q, -q), (q, q)), ((q, q), (-q, q)), ((-q, q), (-q, -q))):
            b.tube('ev', (ax, y0, az), (bx, y1, bz), .007, '#a9acb0', n=4)
    b.box('ev', 0, h, 0, .36, .02, .36, '#33363c', bevel=.004)
    p = np.array([x, h + .36, z])
    d = np.array(aim, float) - p
    yaw = math.degrees(math.atan2(d[0], d[2]))
    b.at(x, h + .02, z, yaw)
    b.box('ev', 0, 0, 0, .30, .10, .24, '#17181b', bevel=.012)
    for s in (-1, 1):
        b.box('ev', s * .15, .10, 0, .045, .30, .11, '#17181b', bevel=.01)
    b.at(0, 0, 0)
    d /= np.linalg.norm(d)
    b.tube('ev', p - d * .15, p + d * .14, .105, '#1d1e22', n=16, caps=True)
    b.tube('ev', p + d * .14, p + d * .19, .115, '#101114', n=16)
    s = np.cross(d, (0, 1, 0))
    s /= np.linalg.norm(s)
    u = np.cross(s, d)
    c = p + d * .175
    t = np.linspace(0, 2 * math.pi, 16, endpoint=False)
    b.add('evglow', [c + .108 * (s * math.cos(i) + u * math.sin(i)) for i in t], [(0, 0)] * 16, [tuple(range(16))], color)
    b.at().thing()


def speaker(b, x, z, rot):
    """Kolumna nagłośnienia na statywie, z subwooferem obok nogi."""
    b.thing(x, z, .55, 2.25).at(x, 0, z, rot)
    b.box('ev', 0, FLOOR, 0, .52, .56, .55, '#1d1e22', bevel=.015)
    b.quad('ev', (-.23, .04, .2765), (.23, .04, .2765), (.23, .50, .2765), (-.23, .50, .2765), '#2f3136')
    b.tube('ev', (0, .55, 0), (0, 1.55, 0), .018, '#33363c', n=8)
    w0, w1, d = .19, .13, .17  # skrzynka zwężana ku tyłowi
    o = [(w0, d), (-w0, d), (-w1, -d), (w1, -d)]
    b.slab('ev', o, 1.52, 2.20, '#1d1e22', bevel=.012, caps='tb')
    b.quad('ev', (-.17, 1.55, d + .002), (.17, 1.55, d + .002), (.17, 2.16, d + .002), (-.17, 2.16, d + .002), '#2f3136')
    for y, r in ((1.72, .135), (2.04, .06)):
        ring = [(r * math.cos(t), y + r * math.sin(t), d + .004) for t in np.linspace(0, 2 * math.pi, 18, endpoint=False)]
        b.add('ev', ring, [(p[0], p[1]) for p in ring], [tuple(range(18))], '#141518')
        ring = [(r * .4 * math.cos(t), y + r * .4 * math.sin(t), d + .006) for t in np.linspace(0, 2 * math.pi, 12, endpoint=False)]
        b.add('ev', ring, [(p[0], p[1]) for p in ring], [tuple(range(12))], '#3a3c42')
    b.at().thing()


def digit(b, g, n, x, y, z, h, color):
    """Cyfra podium z prostokątów, przodem ku +z."""
    w, t = h * .55, h * .16
    bars = {1: [(w * .5, 0, t, h), (w * .28, h - t * 1.6, t * 1.2, t)], 2: [(w / 2, 0, w, t), (w / 2, h / 2 - t / 2, w, t), (w / 2, h - t, w, t), (t / 2, t, t, h / 2 - t), (w - t / 2, h / 2, t, h / 2 - t)],
            3: [(w / 2, 0, w, t), (w / 2, h / 2 - t / 2, w * .8, t), (w / 2, h - t, w, t), (w - t / 2, t, t, h - 2 * t)]}[n]
    for i, (cx, y0, bw, bh) in enumerate(bars):
        x0 = x - w / 2 + cx
        zz = z + .0006 * i
        b.quad(g, (x0 - bw / 2, y + y0, zz), (x0 + bw / 2, y + y0, zz), (x0 + bw / 2, y + y0 + bh, zz), (x0 - bw / 2, y + y0 + bh, zz), color)


def podium(b, x, z, rot):
    a = math.radians(rot)
    for n, dx, h in ((1, 0, .60), (2, -.76, .42), (3, .76, .28)):
        px, pz = x + dx * math.cos(a), z - dx * math.sin(a)
        b.thing(px, pz, .5, h).at(px, 0, pz, rot)
        b.box('ev', 0, FLOOR, 0, .75, h + .01, .70, '#c9c5bb', bevel=.012)
        b.box('ev', 0, h, 0, .69, .012, .64, ('#b01e24', '#22344c', '#22344c')[n - 1], bevel=.004)
        b.box('ev', 0, .035, .352, .70, .03, .006, '#b01e24', skip='kb')
        digit(b, 'ev', n, 0, h * .5 - .08, .353, .19, '#22344c')
    b.at().thing()


def trophy(b, x, y, z, h, metal, winged=True):
    """Puchar: cokół, nóżka, czara, dwa ucha."""
    k = h / .42
    b.box('ev', x, y, z, .13 * k, .07 * k, .13 * k, '#1d1e22', bevel=.004)
    y += .07 * k
    b.lathe('ev', [(.05 * k, y), (.045 * k, y + .012 * k), (.014 * k, y + .04 * k), (.012 * k, y + .10 * k), (.024 * k, y + .115 * k), (.05 * k, y + .15 * k),
                   (.078 * k, y + .22 * k), (.088 * k, y + .32 * k), (.092 * k, y + .335 * k)], metal, n=20, cx=x, cz=z)
    b.lathe('ev', [(.02 * k, y + .14 * k), (.07 * k, y + .22 * k), (.088 * k, y + .334 * k)], shade(metal, .45), n=20, cx=x, cz=z, inside=True)
    if winged:
        for s in (-1, 1):
            p = [(x + s * (.075 + .055 * math.sin(math.pi * t)) * k, y + (.17 + .14 * t) * k, z) for t in np.linspace(0, 1, 6)]
            for q0, q1 in zip(p[:-1], p[1:]):
                b.tube('ev', q0, q1, .006 * k, metal, n=5)


def trophy_table(b, x, z, rot):
    """Stół z obrusem do ziemi, puchary i medale."""
    b.thing(x, z, .78, 1.3).at(x, 0, z, rot)
    o = [(px * .66, pz * .30) for px, pz in ((1, 1), (-1, 1), (-1, -1), (1, -1))]
    pts = []
    for (ax, az), (bx, bz) in zip(o, o[1:] + o[:1]):  # obrus: drobne fale u dołu
        m = 14 if abs(ax - bx) > .8 else 7
        pts += [(ax + (bx - ax) * i / m, az + (bz - az) * i / m) for i in range(m)]
    p = np.array(pts)
    wave = np.array([1 + .035 * math.sin(i * 1.9) for i in range(len(p))])[:, None]
    b.loft('ev', [lift(p * wave * 1.04, 1, FLOOR + .01), lift(p * (1 + (wave - 1) * .4), 1.01, .45), lift(p, 1, .765), lift(p, .985, .775)], '#22344c')
    b.slab('ev', [(px * .67, pz * .13) for px, pz in ((1, 1), (-1, 1), (-1, -1), (1, -1))], .776, .7775, RED)
    trophy(b, 0, .7775, -.04, .50, '#d9a83a')
    trophy(b, -.34, .7775, 0, .40, '#b9bcc0')
    trophy(b, .34, .7775, 0, .36, '#a8703f')
    for k in range(5):  # medale w rzędzie
        b.lathe('ev', [(.035, .7776), (.035, .785), (.001, .7852)], ('#d9a83a', '#b9bcc0', '#a8703f', '#d9a83a', '#b9bcc0')[k], n=12, cx=-.4 + k * .2, cz=.2)
    b.at().thing()


def judges(b, x, z, rot, seats=3):
    """Stół sędziowski: blat z osłoną, monitory, lampki, wody, kartki; sędziowie siedzą po stronie −z, patrzą ku +z."""
    a = math.radians(rot)
    W = seats * .75
    b.thing(x, z, W / 2 + .1, 1.25).at(x, 0, z, rot)
    b.box('ev', 0, .725, 0, W, .035, .70, '#d8d5ce', bevel=.006)
    b.box('ev', 0, .06, .31, W - .02, .665, .02, '#3f5a78', skip='t')
    b.box('ev', 0, .37, .3215, W - .02, .05, .004, RED, skip='kb')
    for s in (-1, 1):
        b.box('ev', s * (W / 2 - .06), FLOOR, 0, .04, .735, .60, '#c9c5bb', skip='tb')
    for i in range(seats):
        dx = (i - (seats - 1) / 2) * .75
        b.box('ev', dx, .76, .10, .20, .012, .14, DARK)
        b.box('ev', dx, .77, .13, .035, .12, .025, DARK)
        b.box('ev', dx, .86, .145, .42, .26, .03, DARK, bevel=.004)
        for q, c in (((-.19, .19, .885, 1.095), '#7fb4ff'), ((-.17, -.02, .91, .99), '#e8f1ff'), ((.02, .17, .91, 1.07), '#ff7f98')):  # ekran ku sędziemu
            e = .1295 - (.001 if c != '#7fb4ff' else 0)
            b.quad('evglow', (dx + q[1], q[2], e), (dx + q[0], q[2], e), (dx + q[0], q[3], e), (dx + q[1], q[3], e), c)
        b.slab('ev', [(dx + .02 + .105, -.10), (dx + .02 - .105, -.10), (dx + .02 - .105, -.31), (dx + .02 + .105, -.31)], .7605, .764, '#eceae4')
        bottle(b, 'ev', dx - .27, .76, -.02, '#5b7f99', .22)
        # lampka: podstawka, pałąk, klosz
        lx = dx + .30
        b.lathe('ev', [(.05, .76), (.05, .772), (.008, .778)], '#33363c', n=12, cx=lx, cz=.05)
        b.tube('ev', (lx, .77, .05), (lx, 1.08, .03), .006, '#33363c', n=5)
        b.tube('ev', (lx, 1.08, .03), (lx - .04, 1.12, -.12), .006, '#33363c', n=5)
        b.lathe('ev', [(.05, 1.07), (.035, 1.11), (.012, 1.13), (.001, 1.132)], RED, n=12, cx=lx - .04, cz=-.12)
        b.disc('evglow', .045, 1.074, '#ffd9a0', n=12, cx=lx - .04, cz=-.12, down=True)
    b.thing()
    for i in range(seats):
        dx = (i - (seats - 1) / 2) * .75
        cx, cz = x + dx * math.cos(a) - .62 * math.sin(a), z - dx * math.sin(a) - .62 * math.cos(a)
        b.thing(cx, cz, .3, 1.0)
        chair(b, 'ev', cx, cz, rot + (-8, 5, 12)[i % 3], '#6b7078')
        b.thing()
    b.at()


def photo_wall(b, x, z, rot, w=3.0, h=2.3):
    """Ścianka do zdjęć: granatowe płótno, łuki toru lotu i czerwony pas; bez napisów."""
    b.at(x, 0, z, rot)
    b.box('ev', 0, .03, 0, w, h, .05, '#22344c', bevel=.01)
    for s in (-1, 1):
        b.box('ev', s * (w / 2 - .25), FLOOR, -.05, .08, .045, .5, '#33363c', bevel=.006)
    e = .0265
    b.quad('ev', (-w / 2 + .02, .06, e), (w / 2 - .02, .06, e), (w / 2 - .02, .34, e), (-w / 2 + .02, .34, e), RED)
    for k, (amp, y0, c, ww) in enumerate(((1.25, .55, '#e4e2dc', .035), (.95, .60, '#d42f34', .06), (.70, .62, '#7f9bb0', .035), (.42, .66, '#e4e2dc', .02))):
        p = [((-.5 + t) * (w - .5), y0 + amp * math.sin(math.pi * t) ** .8, e + .001 * (k + 1)) for t in np.linspace(.0, 1, 30)]
        b.ribbon('ev', p, ww, (0, 0, 1), c)
    for cx, cy, r, c in ((.0, 1.05, .16, '#d42f34'), (-1.15, 1.95, .09, '#7f9bb0'), (1.2, 1.9, .12, '#e4e2dc')):
        ring = [(cx + r * math.cos(t), cy + r * math.sin(t), e + .006) for t in np.linspace(0, 2 * math.pi, 24, endpoint=False)]
        b.add('ev', ring, [(q[0], q[1]) for q in ring], [tuple(range(24))], c)
    b.at()


def banner(b, x, z, rot, top, h, w, color, trim):
    """Pionowa flaga z ukośnym dołem na drążku, wisi przy ścianie."""
    b.thing(x, z, w / 2 + .07, top - h, hangs=True).at(x, 0, z, rot)
    b.tube('ev', (-w / 2 - .06, top, 0), (w / 2 + .06, top, 0), .014, STEEL, n=6, caps=True)
    for s, e in ((1, .002), (-1, -.002)):
        q = lambda *p: [(px, py, e) for px, py in (p if s > 0 else p[::-1])]  # noqa: E731,B023
        for pts, c, d in ((((-w / 2, top - h + .22), (0, top - h), (w / 2, top - h + .22), (w / 2, top), (-w / 2, top)), color, 0),
                          (((-w / 2, top - h + .36), (0, top - h + .14), (0, top - h + .28), (-w / 2, top - h + .50)), trim, 1),
                          (((0, top - h + .14), (w / 2, top - h + .36), (w / 2, top - h + .50), (0, top - h + .28)), trim, 1),
                          (((-w / 2, top - .30), (w / 2, top - .30), (w / 2, top - .22), (-w / 2, top - .22)), trim, 1)):
            ps = [(px, py, pz + d * .002 * s) for px, py, pz in q(*pts)]
            b.add('ev', ps, [(p[0], p[1]) for p in ps], [tuple(range(len(ps)))], c)
    b.at().thing()


def bunting(b, p, q, sag, rnd, step=.30):
    """Girlanda trójkątów między dwoma punktami; dzielona na odcinki, bo każdy znika osobno."""
    p, q = np.asarray(p, float), np.asarray(q, float)
    L = np.linalg.norm(q - p)
    n = int(L / step)
    parts = max(1, round(L / 3))
    at = lambda t: p + (q - p) * t - np.array([0, sag * 4 * t * (1 - t), 0])  # noqa: E731
    cols = ('#b01e24', '#d8d5ce', '#2f4a6e', '#d9a83a', '#7f9bb0')
    for k in range(parts):
        i0, i1 = n * k // parts, n * (k + 1) // parts
        c = at((i0 + i1) / 2 / n)
        b.thing(c[0], c[2], L / parts / 2 + .05, float(min(at(i0 / n)[1], c[1], at(i1 / n)[1])) - .27, hangs=True)
        for i in range(i0, i1):
            a, e = at(i / n), at((i + 1) / n)
            b.tube('ev', a, e, .004, '#8b8e92', n=3)
            m = (a + e) / 2 + np.array([rnd.uniform(-.02, .02), -.25, rnd.uniform(-.02, .02)])
            t = [a + (e - a) * .08, m, a + (e - a) * .92]
            for f in ((0, 1, 2), (2, 1, 0)):
                b.add('ev', t, [(0, .25), (.13, 0), (.26, .25)], [f], cols[i % 5])
    b.thing()


def balloons(b, x, y, z, n, rnd):
    """Pęk balonów na obciążniku: nitki zbiegają się przy podłodze albo pęk wisi przy suficie (y > 3)."""
    hangs = y > 3
    b.thing(x, z, .55, y - .6 if hangs else y + .6, hangs=hangs)
    knot = np.array([x, y - .75 if hangs else FLOOR + .1, z])
    if not hangs:
        b.box('ev', x, FLOOR, z, .12, .11, .12, RED, bevel=.012)
    for i in range(n):
        r = rnd.uniform(.12, .155)
        a, e = i * 2.4, (i + .5) / n
        rad = .30 * math.sqrt(1 - (2 * e - 1) ** 2) + .04
        c = np.array([x + rad * math.cos(a), y + (e - .5) * .75, z + rad * math.sin(a)])
        b.ball('ev', c, r, ('#1d1e22', '#c4161c', '#d8d5ce', '#1d1e22', '#c4161c')[i % 5], n=14, m=9, squash=1.16)
        b.lathe('ev', [(.012, c[1] - r * 1.16 - .015), (.004, c[1] - r * 1.16 + .005)], '#33363c', n=5, cx=c[0], cz=c[2])
        if not hangs:
            b.tube('ev', knot, c - (0, r * 1.16, 0), .002, '#d8d5ce', n=3)
    b.thing()


def gift_bag(b, x, z, rot, color='#cfcac0'):
    b.at(x, 0, z, rot)
    b.box('ev', 0, FLOOR, 0, .3, .37, .13, color, skip='t')
    b.quad('ev', (-.15, .34, .065), (.15, .34, .065), (.15, .34, -.065), (-.15, .34, -.065), '#2b2724')
    for s in (-.062, .062):
        for x0, y0, x1, y1 in ((-.07, .36, -.05, .46), (-.05, .46, .05, .46), (.05, .46, .07, .36)):
            b.tube('ev', (x0, y0, s), (x1, y1, s), .004, '#8c2a22', n=4)
    b.at().thing()


def belt_line(b, line):
    """Słupki z taśmą; cały odcinek to jeden przedmiot, bo taśma nie może zostać bez słupków."""
    p = np.array(line)
    c = (p.min(0) + p.max(0)) / 2
    b.thing(*c, np.linalg.norm(p - c, axis=1).max() + .17, .98)
    for x, z in line:
        b.lathe('ev', [(.16, FLOOR), (.16, .02), (.03, .035), (.03, .93), (.036, .94), (.036, .97), (.001, .98)], '#4a4b50', n=14, cx=x, cz=z)
    for (xa, za), (xb, zb) in zip(line[:-1], line[1:]):
        q3 = lambda t, d: (xa + (xb - xa) * t, .92 - .08 * t * (1 - t) + d, za + (zb - za) * t)  # noqa: E731,B023
        for i in range(6):
            t0, t1 = i / 6, (i + 1) / 6
            q = (q3(t0, -.05), q3(t1, -.05), q3(t1, 0), q3(t0, 0))
            b.quad('ev', *q, RED)
            b.quad('ev', q[1], q[0], q[3], q[2], RED)
    b.thing()
