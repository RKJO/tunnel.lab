"""Układ sali „Strefa” i „Zawody” (spec docs/superpowers/specs/2026-12-30-scenerie-tunelu-design.md): same bryły, bez Blendera."""

import math
import random

import mapbox_earcut as earcut
import numpy as np
from shapely.geometry import LineString, Point, Polygon, box as rect

from geom import Builder

X0, X1, Z0, Z1 = -12.5, 12.5, -9.0, 11.0  # ściany
FLOOR = -0.01
R = 2.1336
RING, CARPET, HOLE = 2.534, 4.2, 3.6
TILE, CLOTH = .8, .3  # metry na powtórzenie: płytki, tkanina
GRID_Y, HERA_Y, SOFFIT_Y = 4.6, 3.9, 3.7
GRID = Polygon([(X0, Z0), (8, Z0), (8, 2.5), (5, 7.2), (X0, 7.2)])
HERA = Polygon([(8, Z0), (X1, Z0), (X1, 7.2), (5, 7.2), (8, 2.5)])
BLACK, STEEL, BLUE = '#2a2b2f', '#b9bcc0', '#7f9bb0'

HEADS = {  # głowice szyn: (x, y, z) → punkt na podłodze
    'T1': [((x, 4.42, 4.7), (x + d, 0, 5.6)) for x, d in ((-8.2, .3), (-6.4, 0), (-4.4, .1), (-2.6, -.3), (-.6, .2), (1.4, -.2), (3.4, .4))],
    'T2': [((x, 4.42, -4.7), (x + d, 0, -4.1)) for x, d in ((-9, -.8), (-7, .8), (-4.6, 0), (-2.2, 0), (.4, .2), (3, .4), (5.6, .5))],
    'T3': [((-7.2, 4.42, z), (-6.3, 0, z + d)) for z, d in ((-5.5, .3), (-2.8, 0), (-.3, 0), (2.2, .3), (5.2, -.4))],
    'T4': [((x, 3.52, 9.0), (x, 1.6, 10.95)) for x in (5.4, 6.8, 8.2, 9.6, 11.0)],
    'T5': [((8.2, 3.72, z), (9.4, .8, z)) for z in (3.8, 4.8, 5.8, 6.8, 7.8)],
}

SOFAS = [  # id, x, z, obrót, kolor siedziska, kolor wałka (None = pufa)
    ('S1', -6.29, -.28, 87, 'navy', 'navy'), ('S2', -4.33, 3.54, 140, 'navy', 'red'), ('S3', -6.2, -3.1, 75, 'navy', 'navy'),
    ('S4', -2.2, -5.6, 12, 'navy', 'navy'), ('S5', 3.4, -6.0, -38, 'navy', 'navy'), ('S6', 8.4, -5.0, -80, 'grey', 'grey'),
    ('S7', 3.3, 6.6, 0, 'navy', None), ('S8', -1.9, 7.6, 165, 'navy', 'navy'),
]
FABRIC = {'navy': '#3c5675', 'red': '#d42f34', 'grey': '#7b8ea6'}


def planar(poly):
    """Wielokąt z dziurami → wierzchołki (x, z) i trójkąty."""
    out = []
    for g in getattr(poly, 'geoms', [poly]):
        if g.is_empty or g.geom_type != 'Polygon':
            continue
        rings = [np.array(g.exterior.coords)[:-1]] + [np.array(i.coords)[:-1] for i in g.interiors]
        v = np.vstack(rings)
        t = earcut.triangulate_float64(v, np.cumsum([len(r) for r in rings]).astype(np.uint32)).reshape(-1, 3)
        out.append((v, t))
    return out


def flat(b, group, poly, y, color, up, uv0=lambda x, z: (x, z)):
    for v, t in planar(poly):
        pos = [(x, y, z) for x, z in v]
        faces = []
        for f in t:
            a, c, d = (v[i] for i in f)
            ccw = (c[0] - a[0]) * (d[1] - a[1]) - (c[1] - a[1]) * (d[0] - a[0]) > 0  # w płaszczyźnie x–z dodatnie = w dół
            faces.append(tuple(int(i) for i in (f if ccw != up else f[::-1])))
        b.add(group, pos, [(x, z) for x, z in v], faces, color, uv0=[uv0(x, z) for x, z in v])


def oak(b, rnd):
    """125 pasów po 16 cm, każdy z losowym rzędem desek tekstury (15 rzędów na 2,4 m): wzór się nie powtarza."""
    hole = Point(0, 0).buffer(3.4, 48)
    joints = [1.176, .413, 1.107, .704, .962, .516, .91, .452, .828, .289, .885, 1.156, .768, .488, .809]
    used, last, z = [], None, Z0
    while z < Z1 - 1e-6:
        row = rnd.choice([r for r in range(15) if r not in used[-3:]])
        used.append(row)
        for _ in range(40):
            shift = rnd.uniform(0, 2.4)
            j = (joints[row] - shift) % 1.2
            if last is None or min(abs(j - last), 1.2 - abs(j - last)) > .25:
                break
        last = j
        strip = rect(X0, z, X1, min(z + .16, Z1)).difference(hole)
        z0 = z
        # v w układzie Blendera (0 na dole obrazu), rząd 0 tekstury jest u góry
        flat(b, 'oak', strip, FLOOR, '#ffffff', True,
             lambda x, zz: ((x + shift) / 2.4, 1 - (row + (zz - z0) / .16 * .998 + .001) / 15))
        z += .16


def ceiling(b):
    ring = Point(0, 0).buffer(HOLE + .05, 64)
    grid = GRID.difference(ring)
    P, H, TH = .15, .08, .011
    for axis in (0, 1):
        lo, hi = (X0, X1) if axis == 0 else (Z0, 7.2)
        k = math.ceil(lo / P)
        while k * P < hi:
            c = k * P
            line = LineString([(c, Z0), (c, Z1)] if axis == 0 else [(X0, c), (X1, c)]).intersection(grid)
            for g in getattr(line, 'geoms', [line]):
                if g.is_empty or g.length < .02:
                    continue
                (ax, az), (bx, bz) = g.coords[0], g.coords[-1]
                y0, y1, t = GRID_Y, GRID_Y + H, TH / 2
                P3 = (lambda s, off, y: (c + off, y, s)) if axis == 0 else (lambda s, off, y: (s, y, c + off))
                s0, s1 = (az, bz) if axis == 0 else (ax, bx)
                if s0 > s1:
                    s0, s1 = s1, s0
                flip = axis == 1
                for (o0, ya, o1, yb, shade) in ((-t, y0, t, y0, 1.0), (t, y0, t, y1, .1), (-t, y1, -t, y0, .1)):
                    q = [P3(s0, o0, ya), P3(s1, o0, ya), P3(s1, o1, yb), P3(s0, o1, yb)]
                    b.quad('fins', *(q if flip else q[::-1]), (shade,) * 3)
            k += 1
    flat(b, 'plenum', GRID.difference(ring), 4.95, (1, 1, 1), False)
    flat(b, 'hera', HERA, HERA_Y, '#ffffff', False, lambda x, z: (x / 1.2, z / 1.2))
    # uskoki: raster → płyty (ukos), płyty → sufit gładki, raster → sufit gładki
    for (xa, za), (xb, zb), y0, y1 in (((8, 2.5), (8, Z0), HERA_Y, 4.95), ((5, 7.2), (8, 2.5), HERA_Y, 4.95),
                                       ((X0, 7.2), (5, 7.2), SOFFIT_Y, 4.95), ((5, 7.2), (X1, 7.2), SOFFIT_Y, HERA_Y)):
        b.quad('plain', (xb, y0, zb), (xa, y0, za), (xa, y1, za), (xb, y1, zb), BLUE)
    b.quad('plain', (X0, SOFFIT_Y, 7.2), (X1, SOFFIT_Y, 7.2), (X1, SOFFIT_Y, Z1), (X0, SOFFIT_Y, Z1), BLUE)
    for z in (-6.5, 6.0):
        b.tube('plain', (X0, 4.82, z), (8, 4.82, z), .16, '#141518', n=10, density=.3)
    # bęben nad otworem, jasna krawędź, czarna pokrywa
    b.lathe('plain', [(HOLE, 4.64), (HOLE, 6.8)], '#3a3c40', n=72, inside=True)
    b.lathe('plain', [(HOLE + .05, 4.57), (HOLE + .05, 6.8)], '#101114', n=48, density=.25)  # z zewnątrz: za rastrem ma być czarno
    b.lathe('plain', [(HOLE - .015, 4.57), (HOLE - .015, 4.64), (HOLE + .001, 4.641)], '#8b8e92', n=72, inside=True, density=.6)
    b.disc('plain', HOLE + .05, 4.57, '#8b8e92', r0=HOLE - .015, n=72, down=True, density=.6)
    b.disc('plain', HOLE, 6.8, '#141518', r0=2.2, n=48, down=True, density=.4)


def tracks(b):
    for (x0, z0, x1, z1, y, c) in ((-9, 4.7, 4, 4.7, 4.5, BLACK), (-10, -4.7, 7, -4.7, 4.5, BLACK), (-7.2, -7, -7.2, 6.5, 4.5, BLACK),
                                   (5, 9, 12, 9, 3.6, '#d8d5ce'), (8.2, 3.5, 8.2, 8.5, 3.8, '#d8d5ce')):
        b.box('plain', (x0 + x1) / 2, y, (z0 + z1) / 2, abs(x1 - x0) + .035, .035, abs(z1 - z0) + .035, c, skip='t', density=.5)
    for name, heads in HEADS.items():
        c = BLACK if name in ('T1', 'T2', 'T3') else '#d8d5ce'
        for p, aim in heads:
            p, d = np.array(p), np.array(aim, float) - p
            d /= np.linalg.norm(d)
            b.tube('plain', p + (0, .09, 0), p, .012, c, n=6, density=.5)
            b.tube('plain', p - d * .07, p + d * .09, .045, c, n=12, density=.6)
            side = np.cross(d, (0, 1, 0))
            side /= np.linalg.norm(side)
            up = np.cross(side, d)
            q = p + d * .093
            ring = [q + .04 * (side * math.cos(a) + up * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 12, endpoint=False)]
            b.add('lamp', ring, [(0, 0)] * 12, [tuple(range(12))], (1, 1, 1))
            b.charts[-1].faces = [tuple(range(12))[::-1]]  # przodem w dół, ku sali


def walls(b, rnd):
    # --- okna (−Z)
    conc, fr = '#a5a9ab', BLACK  # chłodniejszy niż na zdjęciu: odbicie dębu i tak go ociepla
    b.box('plain', 0, 0, -8.85, 25, .35, .3, conc, skip='klrb')
    b.quad('plain', (X0, 3.6, -8.8), (X1, 3.6, -8.8), (X1, 4.6, -8.8), (X0, 4.6, -8.8), conc)
    b.quad('plain', (X0, 3.6, -9.2), (X1, 3.6, -9.2), (X1, 3.6, -8.8), (X0, 3.6, -8.8), conc)
    for x in (-11.7, -4, 4, 11.7):
        b.box('plain', x, 0, -8.8, .55, 4.6, .35, conc, bevel=.012, skip='ktb')
    for x in (-8.95, -6.55, -1.2, 1.2, 6.55, 8.95, -11.38, -4.32, -3.68, 3.68, 4.32, 11.38):
        b.box('plain', x, .35, -9.0, .07, 3.25, .14, fr, skip='kt', density=.7)
    for cx, w in ((-7.85, 7.1), (0, 7.4), (7.85, 7.1)):
        for y in (.35, 3.53):
            b.box('plain', cx, y, -9.0, w, .07, .14, fr, skip='k', density=.7)
        for k in range(10):
            b.box('plain', cx, 3.1 + k * .05, -8.95, w - .05, .006, .05, '#cfd2d4', skip='klr', density=.35)
    for k in range(14):
        b.box('plain', 10.17, 2.4 + k * .05, -8.95, 2.35, .006, .05, '#cfd2d4', skip='klr', density=.35)
    # --- płytki (+Z i powrót na +X)
    b.quad('tiles', (X1, .15, Z1), (X0, .15, Z1), (X0, SOFFIT_Y, Z1), (X1, SOFFIT_Y, Z1), '#ffffff', density=.55)
    b.quad('tiles', (X1 - .02, .15, 8.2), (X1 - .02, .15, Z1), (X1 - .02, SOFFIT_Y, Z1), (X1 - .02, SOFFIT_Y, 8.2), '#ffffff')
    b.quad('plain', (X1, 0, Z1 - .012), (X0, 0, Z1 - .012), (X0, .15, Z1 - .012), (X1, .15, Z1 - .012), '#1a1b1f', density=.5)
    # --- +X: okno, gładka ściana, lustro, kotara
    W = lambda z0, z1, y0, y1, c, **k: b.quad('plain', (X1, y0, z0), (X1, y0, z1), (X1, y1, z1), (X1, y1, z0), c, **k)  # noqa: E731
    W(-9, -8.6, 0, HERA_Y, conc)
    W(-8.6, -6.8, 0, .35, conc)
    W(-8.6, -6.8, 3.6, HERA_Y, conc)
    W(-6.8, 8.2, .15, HERA_Y, BLUE)
    W(-6.8, Z1, 0, .15, '#1a1b1f', density=.5)
    for z in (-8.55, -7.7, -6.85):
        b.box('plain', 12.45, .35, z, .14, 3.25, .07, fr, skip='rt', density=.7)
    for y in (.35, 3.53):
        b.box('plain', 12.45, y, -7.7, .14, .07, 1.75, fr, skip='r', density=.7)
    b.curtain('plain', (12.28, 5.5), (12.28, 8.05), .02, 3.85, .14, (.20, .30), '#8f1418', rnd)
    # --- granatowe kotary (−X)
    b.curtain('plain', (-12.27, 11), (-12.27, 4.7), .02, 4.5, .18, (.22, .38), '#22344c', rnd)
    b.curtain('plain', (-12.25, 4.6), (-12.25, -9), .02, 4.5, .18, (.22, .38), '#22344c', rnd)
    b.quad('plain', (-12.45, 0, 5.4), (-12.45, 0, 3.8), (-12.45, 4.6, 3.8), (-12.45, 4.6, 5.4), '#101114', density=.3)  # w przerwie kotar ma być ciemno
    b.box('plain', -12.2, 4.5, 1, .06, .04, 20, '#8b8e92', skip='l', density=.5)
    # drobiazgi na ścianach
    b.at(12.4, 3.0, 2.7, -90).box('plain', 0, 0, 0, .85, .30, .2, '#e4e2dc', bevel=.02, skip='k')
    b.at(-3.9, 3.2, -8.55, 0).box('plain', 0, 0, 0, .25, .4, .2, BLACK, bevel=.015, skip='k')
    b.at()
    for x, y, z in ((-5.6, 4.56, 1.6), (6.2, 4.56, -6.8), (-9.6, 4.56, 5.6)):
        b.lathe('plain', [(.02, y - .03), (.06, y - .02), (.06, y + .04)], '#e4e2dc', n=16, cx=x, cz=z)
    for x, y, z in ((-8.6, .22, 10.98), (2, .22, 10.98)):
        b.at(x, y, z, 180).box('plain', 0, 0, 0, .08, .08, .012, '#e4e2dc', skip='k')
    b.at()


def sofa(b, x, z, rot, seat, bolster, rnd):
    b.at(x, 0, z, rot)
    b.lathe('plain', [(.80, FLOOR), (.82, .02), (.82, .21)], '#2b2724', n=48)
    c = FABRIC[seat]
    prof = [(.80, .20), (.88, .215), (.90, .25), (.90, .39)] + [
        (.85 + .05 * math.cos(a), .40 + .05 * math.sin(a)) for a in np.linspace(.2, math.pi / 2, 5)]
    b.lathe('fabric', prof, c, n=56, density=1.2)
    ring = [(.85 * math.cos(a), .45, .85 * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 56, endpoint=False)]
    b.add('fabric', ring, [(p[0], p[2]) for p in ring], [tuple(range(56))[::-1]], c, density=1.2)
    if bolster:
        # wałek: bryła obrotowa wokół osi X
        r, h = .21, .725
        prof = [(.001, -h), (r - .06, -h)] + [(r - .06 + .06 * math.sin(a), -h + .06 - .06 * math.cos(a)) for a in np.linspace(.3, math.pi / 2, 4)]
        prof += [(p[0], -p[1]) for p in prof[::-1]]
        pr, n = np.array(prof), 28
        ln = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(pr, axis=0), axis=1))])
        pos, uv, faces = [], [], []
        for j, (rr, s) in enumerate(prof):
            for i in range(n + 1):
                a = 2 * math.pi * i / n
                pos.append((s, .64 + rr * math.cos(a), -.52 + rr * math.sin(a)))
                uv.append((ln[j], r * a))
        for j in range(len(prof) - 1):
            for i in range(n):
                k = j * (n + 1) + i
                faces.append((k, k + 1, k + n + 2, k + n + 1))
        b.add('fabric', pos, uv, faces, FABRIC[bolster], smooth=True, density=1.2)
    b.at()


def reception(b, rnd):
    b.at(9.2, 0, 6.2, -90)  # przód ku −X
    b.box('plain', 0, 0, -.02, 3.5, .1, .6, '#101114', skip='tk')
    b.box('plain', 0, .1, -.03, 3.56, .96, .62, '#4a4b53', skip='ftb')
    n = 44
    for i in range(n):  # ryfle: trapez
        x = -1.8 + 3.6 * (i + .5) / n
        w = 3.6 / n / 2
        z0, z1 = .28, .305
        pts = [(x - w, z0), (x - w * .35, z1), (x + w * .35, z1), (x + w, z0)]
        for (xa, za), (xb, zb) in zip(pts[:-1], pts[1:]):
            b.quad('plain', (xa, .1, za), (xb, .1, zb), (xb, 1.06, zb), (xa, 1.06, za), '#4a4b53', density=.6)
    b.box('plain', 0, 1.06, 0, 3.64, .04, .7, '#d8d5ce', bevel=.006)
    b.box('plain', 0, .93, .33, 3.62, .05, .06, '#b01e24', bevel=.005, skip='k')
    b.box('plain', -.95, 1.1, -.1, .22, .02, .16, BLACK, bevel=.004)
    b.box('plain', -.95, 1.12, -.12, .04, .12, .03, BLACK)
    b.box('plain', -.95, 1.2, -.1, .56, .34, .03, BLACK, bevel=.004)
    b.box('plain', .5, 1.1, .1, .25, .16, .12, '#e9e7e1', bevel=.004)
    b.lathe('plain', [(.05, 1.1), (.05, 1.13), (.03, 1.16), (.001, 1.17)], STEEL, n=16, cx=1.1, cz=.15)
    b.at()
    b.at(12.3, 0, 3.8, -90).box('plain', 0, 0, 0, 2.4, .9, .35, '#2b2c30', bevel=.006, skip='k')
    for i, (w, h, c) in enumerate(((.3, .22, '#c8202a'), (.24, .3, '#d8d5ce'), (.34, .18, '#33363c'), (.2, .26, '#7f9bb0'))):
        b.box('plain', -.8 + i * .5, .9, 0, w, h, .2, c, bevel=.006, skip='k')
    b.at()
    for i, (z, y, d) in enumerate(((4.7, 2.75, .22), (5.4, 2.45, .30), (6.1, 2.85, .18), (6.9, 2.55, .26), (7.6, 2.8, .22))):
        b.tube('plain', (9.2, 3.9, z), (9.2, y + d / 2, z), .006, BLACK, n=5, density=.4)
        b.lathe('plain', [(.03, y + d / 2 - .01), (.03, y + d / 2 + .04)], BLACK, n=10, cx=9.2, cz=z)
        b.ball('globe', (9.2, y, z), d / 2, (1, 1, 1), n=20, m=12)
    # lustro: jasna tafla w ramie
    b.at(12.44, 1.9, 3.6, -90)
    ring = [(.6 * math.cos(a), .6 * math.sin(a), .02) for a in np.linspace(0, 2 * math.pi, 40, endpoint=False)]
    b.add('plain', ring, [(p[0], p[1]) for p in ring], [tuple(range(40))], '#aebac2')
    b.at()


def airlock(b):
    """Śluza przy drzwiach: czarna rama w kształcie lejka, otwarta ku komorze."""
    q = math.sqrt(.5)
    W = lambda r, t: (r * q - t * q, r * q + t * q)  # noqa: E731
    pts = [(2.62, -.6), (3.4, -1.2), (5, -1.2), (5, 1.2), (3.4, 1.2), (2.62, .6)]
    for r, t in pts:
        x, z = W(r, t)
        b.at(x, 0, z, 45).box('plain', 0, 0, 0, .06, 4.57, .06, BLACK, bevel=.008, skip='tb', density=.8)
    b.at()
    for i in range(5):
        (r0, t0), (r1, t1) = pts[i], pts[i + 1]
        (xa, za), (xb, zb) = W(r0, t0), W(r1, t1)
        L = math.hypot(xb - xa, zb - za)
        rot = math.degrees(math.atan2(-(zb - za), xb - xa))
        b.at((xa + xb) / 2, 0, (za + zb) / 2, rot)
        w = L - .06
        rails = [(4.4, .15)] + ([(2.26, .08)] if r1 >= 3.4 and r0 >= 3.4 else [])
        if i != 2:
            rails.append((0, .12))
        for y, h in rails:
            b.box('plain', 0, y, 0, w, h * .7, .05, BLACK, bevel=.006, density=.8)
        if i == 2:  # skrzydło w tylnej ścianie
            for x in (-.54, .54):
                b.box('plain', x, 0, 0, .07, 2.26, .08, BLACK, bevel=.004)
            b.box('plain', 0, .0, 0, 1.0, .1, .06, BLACK)
            b.box('plain', .47, .95, .05, .03, .3, .05, STEEL, bevel=.004)
            for x in (-.85, .85):
                b.box('plain', x, 0, 0, .55, .12, .07, BLACK, bevel=.004)
        for s in (1, -1):
            b.quad('aglass', (-s * w / 2, .1, s * .004), (s * w / 2, .1, s * .004), (s * w / 2, 4.4, s * .004), (-s * w / 2, 4.4, s * .004), (1, 1, 1))
        b.at()


def props(b, rnd):
    b.at(-4.6, 0, -2.6, 18).box('fabric', 0, .01, 0, .45, .44, .45, FABRIC['red'], bevel=.03, skip='b')
    b.at(4.75, 0, 1.75, -60)
    b.box('plain', 0, 0, 0, .36, .03, .36, STEEL, bevel=.006)
    b.box('plain', 0, .03, -.1, .3, 1.6, .02, '#2b2c30', bevel=.004)
    for k in range(4):
        b.box('plain', -.07, .35 + k * .33, -.05, .11, .21, .02, ('#c8202a', '#e9e7e1', '#3f5a74', '#e9e7e1')[k])
        b.box('plain', .07, .35 + k * .33, -.05, .11, .21, .02, ('#e9e7e1', '#33363c', '#c8202a', '#7f9bb0')[k])
    b.at()
    # fikus w donicy
    b.lathe('plain', [(.17, 0), (.225, .4), (.21, .42), (.2, .36)], '#d8d5ce', n=24, cx=11.3, cz=-8.0)
    b.disc('plain', .2, .36, '#2a211a', cx=11.3, cz=-8.0, n=20)
    b.tube('plain', (11.3, .3, -8), (11.34, 1.2, -8.02), .02, '#5a4632', n=6)
    for _ in range(150):
        a, e, r = rnd.uniform(0, 6.283), rnd.uniform(-.5, 1.3), rnd.uniform(.12, .48)
        c = np.array([11.32 + r * math.cos(a) * math.cos(e), 1.35 + .62 * math.sin(e), -8 + r * math.sin(a) * math.cos(e)])
        d = np.array([math.cos(a), rnd.uniform(-.7, .4), math.sin(a)])
        d /= np.linalg.norm(d)
        s = np.cross(d, (0, 1, 0))
        s /= np.linalg.norm(s)
        L, w = rnd.uniform(.10, .16), rnd.uniform(.03, .045)
        col = rnd.choice(('#3f5a34', '#4d6b3c', '#34492c'))
        for f in ((0, 1, 2, 3), (3, 2, 1, 0)):
            b.add('plain', [c, c + d * L * .5 + s * w, c + d * L, c + d * L * .5 - s * w], [(0, 0), (.5 * L, w), (L, 0), (.5 * L, -w)], [f], col, density=.4)
    # ławka, listwa na wykładzinie, mata w śluzie
    b.at(-8.5, 0, 10.65, 180).box('plain', 0, .37, 0, 2.4, .08, .4, '#8a6a48', bevel=.008)
    for x in (-1, 1):
        b.box('plain', x, 0, 0, .06, .37, .36, BLACK)
    b.at()
    b.lathe('plain', [(CARPET - .005, FLOOR + .012), (CARPET + .03, FLOOR + .001)], '#8b8e92', n=96, density=.6)
    b.box('plain', 0, FLOOR, 6.4, 25, .0015, .02, '#141518', skip='fklrb', density=.4)
    # papierowy kubek i gazeta
    b.lathe('plain', [(.028, .45), (.04, .54)], '#e9e7e1', n=14, cx=-5.75, cz=-2.45)
    b.at(-4.6, .452, 3.9, 25).box('plain', 0, 0, 0, .21, .006, .3, '#d9d5cd')
    b.at()


def build(seed=7):
    b, rnd = Builder(), random.Random(seed)
    oak(b, rnd)
    q = math.sqrt(.5)
    funnel = Polygon([(r * q - t * q, r * q + t * q) for r, t in ((2.4, -.75), (3.4, -1.35), (5.2, -1.35), (5.2, 1.35), (3.4, 1.35), (2.4, .75))])
    carpet = Point(0, 0).buffer(CARPET, 48).union(funnel).difference(Point(0, 0).buffer(RING - .01, 48))
    flat(b, 'carpet', carpet, FLOOR + .008, '#ffffff', True)
    ceiling(b)
    tracks(b)
    walls(b, rnd)
    for _, x, z, rot, seat, bolster in SOFAS:
        sofa(b, x, z, rot, seat, bolster, rnd)
    reception(b, rnd)
    airlock(b)
    props(b, rnd)
    # biała tuba nad szybą: widoczna od środka i z zewnątrz (dwie powłoki), kołnierz
    for r, inside, c0, c1 in ((R, True, .86, 1.0), (R + .02, False, .10, .03)):
        for k in range(3):
            y0, y1 = 5 + .6 * k, 5.6 + .6 * k
            b.lathe('band', [(r, y0), (r, y1)], (1, 1, 1), n=48, inside=inside)
            ch = b.charts[-1]
            t = np.clip((ch.pos[:, 1] - 5) / 1.8, 0, 1)[:, None]
            ch.color = np.repeat(c0 + (c1 - c0) * t, 3, 1)
    for c in b.charts:  # raster widać tylko od dołu: odwrócona blaszka znika i zostaje goła płyta
        if c.group == 'fins':
            p = c.pos[list(c.faces[0])]
            assert np.cross(p[1] - p[0], p[2] - p[0])[1] < 1e-6
    # wszystko pod sufitem osobno: znika, gdy kamera patrzy na salę z góry
    for c in b.charts:
        if c.group == 'plain' and c.pos[:, 1].min() > 3.55:
            c.group = 'roof'
    for c in b.charts:
        if c.group in ('tiles', 'fabric'):
            c.uv0 = c.uv / (TILE if c.group == 'tiles' else CLOTH)
    b.lathe('bandrim', [(R - .01, 4.97), (R + .11, 4.97), (R + .11, 5.07), (R + .02, 5.07)], '#101114', n=60)
    return b


# --- Zawody ---------------------------------------------------------------------------------------

LED = dict(c=(-11.70, 2.25, 0.0), rot=90, w=7.6, h=3.8)
LED2 = dict(c=(6.5, 2.20, -8.2), rot=0, w=5.0, h=2.8)
PROMO = [dict(c=(x, 2.45, 10.95), rot=180, w=1.45, h=.82) for x in (-3.4, -1.85, -.30)]
BOARDS = [dict(c=(4.6, 2.45, 10.95), rot=180, w=1.64, h=.82), dict(c=(12.42, 2.45, 9.5), rot=-90, w=1.9, h=.95)]


def event_props(seed=11):
    b, rnd = Builder(), random.Random(seed)
    for s in (LED, LED2):
        x, y, z = s['c']
        b.at(x, 0, z, s['rot'])
        b.box('ev', 0, y - s['h'] / 2 - .04, -.09, s['w'] + .08, s['h'] + .08, .1, '#0e0f11', skip='')
        for t in (-.42, 0, .42):
            b.box('ev', t * s['w'], 0, -.2, .08, y + s['h'] / 2, .08, '#26272b')
            b.box('ev', t * s['w'], 0, -.1, .1, .05, .7, '#26272b')
    for x, z, rot in ((-3.0, -7.6, 22), (6.6, 8.3, -142)):
        b.at(x, 0, z, rot)
        b.box('ev', 0, 1.75, 0, .62, .62, .09, '#26272b', bevel=.01)
        b.tube('ev', (0, .6, 0), (0, 1.75, 0), .018, '#33363c', n=6)
        for k in range(3):
            a = 2 * math.pi * k / 3 + .4
            b.tube('ev', (0, .75, 0), (.5 * math.cos(a), .01, .5 * math.sin(a)), .013, '#33363c', n=5)
        for i in range(5):
            for j in range(5):
                cx, cy = -.24 + i * .12, 1.82 + j * .12
                ring = [(cx + .042 * math.cos(t), cy + .042 * math.sin(t), .052) for t in np.linspace(0, 2 * math.pi, 10, endpoint=False)]
                b.add('evglow', ring, [(0, 0)] * 10, [tuple(range(10))], '#ffb9a0')
    b.at(-4.9, 0, -4.3, 48.7)
    b.box('ev', 0, 1.58, -.05, .05, .06, .12, '#1a1b1f', bevel=.008)
    b.lathe('ev', [(.05, 1.36), (.05, 1.42)], '#33363c', n=12)
    b.tube('ev', (.1, 1.42, -.1), (.3, 1.25, -.45), .012, '#33363c', n=6, caps=True)
    b.box('ev', 0, 1.42, 0, .16, .16, .3, '#1a1b1f', bevel=.015)
    b.tube('ev', (0, 1.5, .15), (0, 1.5, .27), .045, '#101114', n=12, caps=True)
    b.tube('ev', (0, .8, 0), (0, 1.42, 0), .02, '#33363c', n=6)
    for k in range(3):
        a = 2 * math.pi * k / 3 + .5
        b.tube('ev', (0, .95, 0), (.4 * math.cos(a), .01, .4 * math.sin(a)), .014, '#33363c', n=5)
    b.at(5.0, 0, -4.1, -51)
    b.box('ev', 0, .70, 0, 1.6, .04, .6, '#e4e2dc', bevel=.006)
    for x in (-.74, .74):
        for z in (-.24, .24):
            b.box('ev', x, 0, z, .04, .7, .04, '#33363c')
    b.box('ev', -.2, .74, 0, .33, .015, .23, '#8b8e92', bevel=.003)
    b.box('ev', -.2, .755, .11, .33, .22, .01, '#33363c')
    for x in (.35, .47):
        b.lathe('ev', [(.032, .74), (.032, .9), (.014, .94), (.014, .97)], '#5b6470', n=10, cx=x, cz=.05)
    b.at()
    belts = [[(2.83, 4.67), (4.24, 6.08)], [(4.67, 2.83), (6.08, 4.24)], [(.39, -3.18), (1.40, -2.88), (2.26, -2.26), (2.88, -1.40)]]
    for line in belts:
        for x, z in line:
            b.lathe('ev', [(.16, 0), (.16, .02), (.03, .035), (.03, .93), (.036, .94), (.036, .97), (.001, .98)], '#4a4b50', n=14, cx=x, cz=z)
        for (xa, za), (xb, zb) in zip(line[:-1], line[1:]):
            for i in range(6):
                t0, t1 = i / 6, (i + 1) / 6
                sag = lambda t: .92 - .08 * t * (1 - t)  # noqa: E731
                p = lambda t, d: (xa + (xb - xa) * t, sag(t) + d, za + (zb - za) * t)  # noqa: E731
                for q in ((p(t0, -.05), p(t1, -.05), p(t1, 0), p(t0, 0)),):
                    b.quad('ev', *q, '#b01e24')
                    b.quad('ev', q[1], q[0], q[3], q[2], '#b01e24')
    for n, cx, cy, cz in ((12, 7.4, 3.05, 8.3), (9, 11.6, 3.1, 5.2), (14, -11.0, 3.5, 5.0), (9, -11.0, 3.4, -5.2), (7, 10.2, 3.2, -8.2)):
        for _ in range(n):
            r = rnd.uniform(.12, .16)
            c = (cx + rnd.gauss(0, .24), cy + rnd.gauss(0, .2), cz + rnd.gauss(0, .24))
            col = '#1d1e22' if rnd.random() < .6 else '#c4161c'
            b.ball('ev', c, r, col, n=12, m=8, squash=1.15)
            if rnd.random() < .4:
                b.tube('ev', (c[0], c[1] - r, c[2]), (c[0] + .05, c[1] - r - rnd.uniform(.4, .9), c[2]), .003, '#d8d5ce', n=3)
    for x, z, rot in ((-3.35, 1.95, 30), (4.55, -6.9, -15)):
        b.at(x, 0, z, rot).box('ev', 0, 0, 0, .3, .36, .13, '#cfcac0', skip='t')
        b.quad('ev', (-.15, .34, .065), (.15, .34, .065), (.15, .34, -.065), (-.15, .34, -.065), '#2b2724')
        for s in (-.062, .062):
            for x0, y0, x1, y1 in ((-.07, .36, -.05, .46), (-.05, .46, .05, .46), (.05, .46, .07, .36)):
                b.tube('ev', (x0, y0, s), (x1, y1, s), .004, '#8c2a22', n=4)
    b.at()
    for x, z in ((-3.1, 1.5), (-5.2, -1.6), (3.6, -3.4)):
        b.lathe('ev', [(.032, 0), (.032, .16), (.014, .2), (.014, .22)], '#5b6470', n=10, cx=x, cz=z)
    return b
