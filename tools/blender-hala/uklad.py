"""Układ sali „Strefa” i „Zawody” (spec docs/superpowers/specs/2026-12-30-scenerie-tunelu-design.md): same bryły, bez Blendera.

Pomieszczenie, trybuna i miejsca wszystkich przedmiotów; same przedmioty buduje `meble.py`.
"""

import math
import random

import mapbox_earcut as earcut
import numpy as np
from shapely.geometry import LineString, Point, Polygon, box as rect

import meble as M
from geom import Builder

X0, X1, Z0, Z1 = -13.5, 15.0, -10.0, 12.0  # ściany
FLOOR = -0.01
R = 2.1336
RING, CARPET, HOLE = 2.534, 4.4, 3.6
TILE, CLOTH = .8, .3  # metry na powtórzenie: płytki, tkanina
GRID_Y, HERA_Y, SOFFIT_Y, TOP = 4.6, 3.9, 3.7, 4.95
ZS, XH, ZH, XS = 8.0, 9.4, 2.6, 6.0  # uskoki sufitu: raster do z = ZS, płyty od x = XH, skos (XS, ZS)–(XH, ZH)
GRID = Polygon([(X0, Z0), (XH, Z0), (XH, ZH), (XS, ZS), (X0, ZS)])
HERA = Polygon([(XH, Z0), (X1, Z0), (X1, ZS), (XS, ZS), (XH, ZH)])
BLACK, STEEL, BLUE = '#2a2b2f', '#b9bcc0', '#7f9bb0'

HEADS = {  # głowice szyn: (x, y, z) → punkt na podłodze
    'T1': [((x, 4.42, 4.7), (x + d, 0, 6.0)) for x, d in ((-11.2, .3), (-9.2, .1), (-7.2, 0), (-5.0, .1), (-2.9, -.3), (-.8, .2), (1.4, -.2), (3.6, .4), (5.8, .3))],
    'T2': [((x, 4.42, -4.9), (x + d, 0, -5.6)) for x, d in ((-10.6, -.4), (-8.4, .4), (-6.0, 0), (-3.6, 0), (-1.2, 0), (1.2, .2), (3.6, .4), (6.2, .5), (8.4, .2))],
    'T3': [((-8.2, 4.42, z), (-7.3, 0, z + d)) for z, d in ((-7.0, .3), (-3.2, -.2), (-1.2, 0), (.8, 0), (2.8, .3), (6.6, -.2))],
    'T4': [((x, 3.52, 9.9), (x, 1.5, 11.95)) for x in (-12, -10.6, -8.8, -7.2, -5.5, 2.4, 4.0, 5.4, 6.8, 8.2)],
    'T5': [((9.0, 3.72, z), (10.2, .9, z)) for z in (5.6, 6.6, 7.6)] + [((9.0, 3.52, z), (10.2, .9, z)) for z in (8.6, 9.6)],
    'T6': [((10.0, 3.72, z), (12.6, .9, z + d)) for z, d in ((-7.4, .2), (-5.8, 0), (-4.2, 0), (-1.6, 0), (0, 0), (1.6, -.2))],
}

TRIBUNE = dict(x=11.0, z0=-8.0, z1=2.5, aisle=(-3.5, -2.3), rows=4, rise=.40, tread=.90)

BENCH = dict(r=7.35, a0=98.0, a1=130.0)  # ławka po łuku, środek w osi komory


def _ring(deg, r):
    return round(r * math.cos(math.radians(deg)), 2), round(r * math.sin(math.radians(deg)), 2)


# Siedziska: id, x, z, obrót, rodzaj (`meble.SEAT_KINDS`), kolor, kolor wałka. Miejsca zna też `widzowie`: nie przesuwać.
SOFAS = [
    # przy komorze, od strony kadru startowego
    ('S1', -6.95, -.45, 86, 'round', 'navy', None), ('S2', -5.95, 4.05, 124, 'sofa', 'navy', 'red'),
    ('S3', -6.57, 1.60, 105, 'round', 'grey', None),
    # pod oknami trzy grupy: dwie sofy i pufa przy stoliku, para puf z sofą obok osi komory, trójkąt przed ekranem
    ('W1', -6.05, -5.85, 60, 'sofa', 'navy', 'navy'), ('W2', -3.75, -7.85, 18, 'sofa', 'navy', 'red'), ('W3', -3.90, -5.75, -137, 'round', 'grey', None),
    ('W4', 2.85, -7.60, -20, 'sofa', 'grey', 'navy'), ('W5', .90, -8.00, 0, 'round', 'sand', None), ('W6', .45, -6.60, 15, 'hex', 'navy', None),
    ('W7', 5.30, -7.90, 0, 'round', 'navy', None), ('W8', 6.30, -7.20, 0, 'drum', 'red', None), ('W9', 6.95, -8.20, 10, 'hex', 'grey', None),
    # wyspa zachodnia wokół stolika
    ('A1', -11.18, -2.62, 100, 'sofa', 'navy', 'navy'), ('A2', -9.82, -4.48, 8, 'sofa', 'navy', 'grey'), ('A3', -8.73, -1.87, -140, 'round', 'grey', None),
    ('A4', -8.49, -3.35, -68, 'hex', 'sand', None), ('A5', -9.95, -1.83, 162, 'drum', 'red', None),
    # wyspa pod ekranami
    ('C1', -2.85, 9.45, 90, 'sofa', 'navy', 'navy'), ('C2', -1.32, 10.79, 175, 'round', 'navy', None), ('C3', .44, 9.59, -95, 'sofa', 'grey', 'red'),
    ('C4', -.92, 8.39, -15, 'drum', 'sand', None),
    # stolik przy barze
    ('D1', 5.37, 9.65, 120, 'round', 'navy', None), ('D2', 7.06, 10.06, -152, 'hex', 'red', None), ('D3', 6.33, 7.81, 8, 'hex', 'navy', None),
    ('D4', 7.71, 8.68, -75, 'hex', 'grey', None),
    # między komorą a trybuną
    ('E1', 8.20, -6.35, -52, 'sofa', 'grey', 'grey'), ('E2', 8.50, 2.90, -109, 'round', 'navy', None), ('E3', 9.35, 3.60, -111, 'drum', 'red', None),
    ('E4', 9.00, -4.70, 0, 'round', 'sand', None), ('E5', 9.20, -.70, 20, 'hex', 'red', None),
    ('K1', 9.95, -7.10, 12, 'cube', 'navy', None), ('K2', 10.15, -6.35, -20, 'cube', 'red', None), ('K3', 9.90, .75, 8, 'cube', 'navy', None),
    ('K4', 10.30, 1.60, -15, 'cube', 'grey', None), ('K5', 9.55, 1.45, 30, 'cube', 'sand', None),
    ('N1', -9.40, 6.30, 124, 'bean', 'navy', None), ('N2', -8.35, 7.25, 131, 'bean', 'red', None), ('N3', -9.75, 7.60, 128, 'bean', 'grey', None),
]
# To samo dla rozstawiania ludzi: id, x, z, wysokość siedziska, promień; ławka jako sześć miejsc.
SEATS = [(i, x, z, *M.SEAT_KINDS[kind][:2]) for i, x, z, _, kind, *_ in SOFAS] + [
    (f'L{k + 1}', *_ring(100.5 + 5.4 * k, BENCH['r']), *M.SEAT_KINDS['bench'][:2]) for k in range(6)]
FABRIC = M.FABRIC
TABLES = [(-4.85, -6.75, .38, .40, M.OAK[1]), (-9.6, -2.9, .42, .38, '#d8d5ce'), (-1.2, 9.45, .45, .38, M.OAK[1]), (6.5, 9.0, .40, .46, '#d8d5ce'),
          (-10.45, 6.75, .26, .42, M.OAK[3])]  # x, z, promień, wysokość, blat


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
    """Pasy po 16 cm, każdy z losowym rzędem desek tekstury (15 rzędów na 2,4 m): wzór się nie powtarza."""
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
        lo, hi = (X0, X1) if axis == 0 else (Z0, ZS)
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
    flat(b, 'plenum', GRID.difference(ring), TOP, (1, 1, 1), False)
    flat(b, 'hera', HERA, HERA_Y, '#ffffff', False, lambda x, z: (x / 1.2, z / 1.2))
    # uskoki: raster → płyty (ukos), płyty → sufit gładki, raster → sufit gładki
    for (xa, za), (xb, zb), y0, y1 in (((XH, ZH), (XH, Z0), HERA_Y, TOP), ((XS, ZS), (XH, ZH), HERA_Y, TOP),
                                       ((X0, ZS), (XS, ZS), SOFFIT_Y, TOP), ((XS, ZS), (X1, ZS), SOFFIT_Y, HERA_Y)):
        b.quad('plain', (xb, y0, zb), (xa, y0, za), (xa, y1, za), (xb, y1, zb), BLUE, density=.6)
    b.quad('plain', (X0, SOFFIT_Y, ZS), (X1, SOFFIT_Y, ZS), (X1, SOFFIT_Y, Z1), (X0, SOFFIT_Y, Z1), BLUE, density=.55)
    for z in (-7.4, 6.4):
        b.tube('plain', (X0, 4.82, z), (XH if z < 0 else 7, 4.82, z), .16, '#141518', n=10, density=.3)
    # bęben nad otworem, jasna krawędź, czarna pokrywa
    b.lathe('plain', [(HOLE, 4.64), (HOLE, 6.8)], '#3a3c40', n=72, inside=True, density=.8)
    b.lathe('plain', [(HOLE + .05, 4.57), (HOLE + .05, 6.8)], '#101114', n=48, density=.25)  # z zewnątrz: za rastrem ma być czarno
    b.lathe('plain', [(HOLE - .015, 4.57), (HOLE - .015, 4.64), (HOLE + .001, 4.641)], '#8b8e92', n=72, inside=True, density=.6)
    b.disc('plain', HOLE + .05, 4.57, '#8b8e92', r0=HOLE - .015, n=72, down=True, density=.6)
    b.disc('plain', HOLE, 6.8, '#141518', r0=2.14, n=48, down=True, density=.4)


def tracks(b):
    for (x0, z0, x1, z1, y, c) in ((-12, 4.7, 6.6, 4.7, 4.5, BLACK), (-11.4, -4.9, 9.2, -4.9, 4.5, BLACK), (-8.2, -8, -8.2, 7.6, 4.5, BLACK),
                                   (-12.6, 9.9, -4.8, 9.9, 3.6, '#d8d5ce'), (1.8, 9.9, 8.8, 9.9, 3.6, '#d8d5ce'), (9.0, 5.2, 9.0, 7.98, 3.8, '#d8d5ce'),
                                   (9.0, 8.02, 9.0, 10, 3.6, '#d8d5ce'), (10.0, -7.9, 10.0, 2.1, 3.8, '#d8d5ce')):
        b.box('plain', (x0 + x1) / 2, y, (z0 + z1) / 2, abs(x1 - x0) + .035, .035, abs(z1 - z0) + .035, c, skip='t', density=.5)
        for t in (.12, .5, .88):  # zawiesia do sufitu
            x, z = x0 + (x1 - x0) * t, z0 + (z1 - z0) * t
            b.tube('plain', (x, y, z), (x, y + .1, z), .008, c, n=4, density=.3)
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


def windows(b, conc):
    """Okna (−Z): parapet, nadproże z ościeżem, betonowe słupy, ramy i żaluzje."""
    z = Z0
    b.quad('plain', (X0, .35, z + .30), (X1, .35, z + .30), (X1, .35, z), (X0, .35, z), conc)
    b.quad('plain', (X0, FLOOR, z + .30), (X1, FLOOR, z + .30), (X1, .35, z + .30), (X0, .35, z + .30), conc)
    b.quad('plain', (X0, 3.6, z + .2), (X1, 3.6, z + .2), (X1, TOP, z + .2), (X0, TOP, z + .2), conc, density=.7)
    b.quad('plain', (X0, 3.6, z - .1), (X1, 3.6, z - .1), (X1, 3.6, z + .2), (X0, 3.6, z + .2), conc)
    for x, w in PILLARS:
        b.box('plain', x, FLOOR, z + .16, w, TOP - FLOOR, .42, conc, bevel=.012, skip='ktb')
    for x0, x1, panes in BAYS:
        cx, w = (x0 + x1) / 2, x1 - x0
        for i in range(panes + 1):
            x = x0 + .035 + (w - .07) * i / panes
            b.box('plain', x, .35, z, .07, 3.25, .14, BLACK, skip='kt', density=.7)
        for y in (.35, 3.53):
            b.box('plain', cx, y, z, w, .07, .14, BLACK, skip='k', density=.7)
        n = 16 if x0 > 10 else 10  # w narożniku żaluzja niżej
        for k in range(n):
            b.box('plain', cx, 3.1 + (k + 10 - n) * .05, z + .10, w - .05, .006, .05, '#cfd2d4', skip='klr', density=.3)


# słupy: środek, szerokość; przęsła okien między nimi: x0, x1, ile kwater
PILLARS = [(-13.15, .7), (-4.4, .6), (4.4, .6), (10.2, .6), (14.65, .7)]
BAYS = [(-12.8, -4.7, 3), (-4.1, 4.1, 3), (4.7, 9.9, 2), (10.5, 14.3, 2)]


def walls(b, rnd):
    conc = '#a5a9ab'  # chłodniejszy niż na zdjęciu: odbicie dębu i tak go ociepla
    windows(b, conc)
    # --- płytki (+Z i powrót na +X za barem)
    b.quad('tiles', (X1, .15, Z1), (X0, .15, Z1), (X0, SOFFIT_Y, Z1), (X1, SOFFIT_Y, Z1), '#ffffff', density=.5)
    b.quad('tiles', (X1 - .02, .15, 5.4), (X1 - .02, .15, Z1), (X1 - .02, SOFFIT_Y + .2, Z1), (X1 - .02, SOFFIT_Y + .2, 5.4), '#ffffff', density=.6)
    b.quad('plain', (X1 - .02, .15, 5.4), (X1 - .02, HERA_Y, 5.4), (X1, HERA_Y, 5.4), (X1, .15, 5.4), '#33343a', density=.3)
    b.quad('plain', (X1, FLOOR, Z1 - .012), (X0, FLOOR, Z1 - .012), (X0, .15, Z1 - .012), (X1, .15, Z1 - .012), '#1a1b1f', density=.5)
    b.quad('plain', (X1, .15, Z1 - .012), (X0, .15, Z1 - .012), (X0, .15, Z1), (X1, .15, Z1), '#1a1b1f', density=.2)
    # --- +X: narożne okno, gładka ściana nad trybuną, kotara
    W = lambda z0, z1, y0, y1, c, **k: b.quad('plain', (X1, y0, z0), (X1, y0, z1), (X1, y1, z1), (X1, y1, z0), c, **k)  # noqa: E731
    za, zb = -9.6, -8.2
    W(Z0, za, FLOOR, HERA_Y, conc)
    W(za, zb, FLOOR, .35, conc)
    W(za, zb, 3.6, HERA_Y, conc)
    W(zb, 2.4, 2.0, HERA_Y, BLUE)  # niżej jest trybuna
    W(zb, 2.4, FLOOR, 2.0, BLUE, density=.3)
    W(2.4, 5.4, FLOOR, HERA_Y, BLUE)
    W(-8.2, Z1, FLOOR, .15, '#1a1b1f', density=.5)
    for z in (za + .035, zb - .035):
        b.box('plain', X1 + .03, .35, z, .16, 3.25, .07, BLACK, skip='rt', density=.7)
    for y in (.35, 3.53):
        b.box('plain', X1 + .03, y, (za + zb) / 2, .16, .07, zb - za, BLACK, skip='r', density=.7)
    b.curtain('plain', (X1 - .22, 2.95), (X1 - .22, 5.2), .02, 3.72, .14, (.20, .30), '#8f1418', rnd)
    b.box('plain', X1 - .15, 3.72, 4.08, .06, .04, 2.4, '#8b8e92', skip='r', density=.4)
    # --- granatowe kotary (−X), za nimi ciemna ściana na całą wysokość
    b.quad('plain', (X0, FLOOR, Z1), (X0, FLOOR, Z0), (X0, TOP, Z0), (X0, TOP, Z1), '#101114', density=.25)
    b.curtain('plain', (X0 + .23, Z1 - .02), (X0 + .23, 7.95), .02, 3.68, .18, (.22, .38), '#22344c', rnd, density=.8)
    b.curtain('plain', (X0 + .25, 7.995), (X0 + .25, Z0 + .38), .02, 4.5, .18, (.22, .38), '#22344c', rnd, density=.8)
    b.box('plain', X0 + .3, 4.5, (Z0 + ZS) / 2, .06, .04, ZS - Z0 - .1, '#8b8e92', skip='l', density=.4)
    # drobiazgi na ścianach
    b.at(X1 - .1, 3.0, 5.7, -90).box('plain', 0, 0, 0, .85, .30, .2, '#e4e2dc', bevel=.02, skip='k')
    for x in (-4.4, 10.2):
        b.at(x, 3.2, Z0 + .45, 0).box('plain', 0, 0, 0, .25, .4, .2, BLACK, bevel=.015, skip='k')
    b.at()
    for x, y, z in ((-5.9, 4.56, 1.6), (6.4, 4.56, -6.8), (-10.6, 4.56, 5.8), (12.4, 3.86, -4.2), (3.4, 3.66, 10.9)):
        b.lathe('plain', [(.02, y - .03), (.06, y - .02), (.06, y + .04)], '#e4e2dc', n=16, cx=x, cz=z)
    for x, y, z in ((-6.8, .22, Z1 - .02), (2, .22, Z1 - .02)):
        b.at(x, y, z, 180).box('plain', 0, 0, 0, .08, .08, .012, '#e4e2dc', skip='k')
    b.at()
    flight_lines(b)


def flight_lines(b):
    """Grafika na ścianie nad trybuną: trzy współosiowe łuki toru lotu wychodzą zza ekranu, czwarty (czerwony) kończy się krążkiem.
    Spokojna, bo stoi w tle flyera."""
    x = X1 - .012
    arcs = [((-7.6, 2.5), (1.8, 2.5), 1.15, .05, '#a9bfd0'), ((-6.9, 2.45), (1.1, 2.45), .86, .025, '#d8d5ce'), ((-6.2, 2.42), (.4, 2.42), .56, .09, '#5f7d96'),
            ((-2.2, 3.0), (2.1, 3.25), .32, .04, '#b8383c')]
    dots = []
    for k, ((z0, y0), (z1, y1), amp, w, c) in enumerate(arcs):
        t = np.linspace(0, 1, 40)
        b.ribbon('plain', [(x - .0015 * k, y0 + (y1 - y0) * u + amp * math.sin(math.pi * u), z0 + (z1 - z0) * u) for u in t], w, (-1, 0, 0), c, density=.5)
        dots += [(z1, y1, .12, c)] if k == 3 else [(z0, y0, .06 + w * .8, c), (z1, y1, .06 + w * .4, c)]
    for z, y, r, c in dots:
        ring = [(x - .008, y + r * math.sin(a), z + r * math.cos(a)) for a in np.linspace(0, 2 * math.pi, 24, endpoint=False)]
        b.add('plain', ring, [(p[2], p[1]) for p in ring], [tuple(range(24))], c, density=.5)


def boards(b, rnd, z0, z1, plank):
    """Deski wzdłuż z o losowych długościach i odcieniach; `plank(za, zb, kolor)` dokłada jedną."""
    z, last = z0, None
    while z < z1 - 1e-6:
        e = min(z1, z + rnd.uniform(1.3, 2.4))
        if z1 - e < .5:
            e = z1
        last = rnd.choice([c for c in M.OAK if c != last])  # spoinę widać po zmianie odcienia; szczelina dawała rwane kreski
        plank(z, e, last)
        z = e


def tribune(b, rnd):
    """Trybuna pod ścianą +X: cztery stopnie w dębie, schodki pośrodku, stalowe noski z listwą światła, poręcz, luźne poduchy."""
    t = TRIBUNE
    x0, rise, tread, n = t['x'], t['rise'], t['tread'], t['rows']
    a0, a1 = t['aisle']
    xb = x0 + n * tread
    for z0, z1 in ((t['z0'], a0), (a1, t['z1'])):
        for k in range(n):
            xf, y0, y1 = x0 + k * tread, rise * k, rise * (k + 1)
            b.quad('plain', (xf + .03, y0 + FLOOR, z0), (xf + .03, y0 + FLOOR, z1), (xf + .03, y0 + .035, z1), (xf + .03, y0 + .035, z0), '#17171a', density=.3)  # cień pod deską
            ya = y0 + .03  # front: jedna deska na całą wysokość
            boards(b, rnd, z0, z1, lambda p, q, c: b.quad('plain', (xf, ya, p), (xf, ya, q), (xf, y1, q), (xf, y1, p), c, density=.6))  # noqa: B023
            b.quad('plain', (xf, y0 + .03, z1), (xf, y0 + .03, z0), (xf + .03, y0 + .03, z0), (xf + .03, y0 + .03, z1), '#17171a', density=.2)
            m = 5
            for j in range(m):  # siedzisko
                xa, xc = xf + .02 + (tread - .02) * j / m, xf + .02 + (tread - .02) * (j + 1) / m
                boards(b, rnd, z0, z1, lambda p, q, c: b.quad('plain', (xa, y1, q), (xc, y1, q), (xc, y1, p), (xa, y1, p), c, density=.6))  # noqa: B023
            b.box('plain', xf - .006, y1 - .034, (z0 + z1) / 2, .053, .036, z1 - z0, STEEL, bevel=.006, density=.5)
            b.quad('globe', (xf - .006, y1 - .05, z0), (xf - .006, y1 - .05, z1), (xf - .006, y1 - .036, z1), (xf - .006, y1 - .036, z0), (1, 1, 1))
    # schodki: dwa na każdy stopień, węższe i niższe
    hs, ht = rise / 2, tread / 2
    for k in range(2 * n):
        xf, y1 = x0 + k * ht, hs * (k + 1)
        b.quad('plain', (xf, y1 - hs + FLOOR, a0), (xf, y1 - hs + FLOOR, a1), (xf, y1, a1), (xf, y1, a0), '#5b4633', density=.5)
        b.quad('plain', (xf, y1, a1), (xf + ht, y1, a1), (xf + ht, y1, a0), (xf, y1, a0), '#33343a', density=.6)
        b.box('plain', xf + .018, y1 - .004, (a0 + a1) / 2, .04, .008, a1 - a0, '#d8d5ce', density=.4)
    # boki: schodkowy obrys z czarnej płyty; te same płyty zamykają policzki schodków
    prof = []
    for k in range(n):
        prof += [(x0 + k * tread, rise * k), (x0 + k * tread, rise * (k + 1))]
    out = [(x0, FLOOR), *prof[1:], (xb, rise * n), (xb, FLOOR)]
    for z, front in ((t['z0'], False), (t['z1'], True), (a0, True), (a1, False)):
        for (xp, _), (xq, y) in zip(out[1:-1:2], out[2:-1:2]):  # prostokąt pod każdym stopniem
            q = [(xp, FLOOR, z), (xq, FLOOR, z), (xq, y, z), (xp, y, z)]
            b.quad('plain', *(q if front else (q[1], q[0], q[3], q[2])), '#2b2c30' if z in (t['z0'], t['z1']) else '#7a5b3f', density=.4)
    # oparcie ostatniego rzędu: pionowe lamele do ściany
    top = rise * n + .62
    b.quad('plain', (xb + .03, FLOOR, t['z0']), (xb + .03, FLOOR, t['z1']), (xb + .03, top, t['z1']), (xb + .03, top, t['z0']), '#241c15', density=.4)
    m = 70
    for i in range(m):
        z = t['z0'] + (t['z1'] - t['z0']) * (i + .5) / m
        b.box('plain', xb + .015, rise * n - .01, z, .03, .61, .095, rnd.choice(M.OAK), skip='rbt', density=.3)
    b.box('plain', (xb + X1) / 2 - .01, top - .02, (t['z0'] + t['z1']) / 2, X1 - xb + .04, .04, t['z1'] - t['z0'] + .04, M.OAK[2], bevel=.006, skip='r', density=.7)
    for z, front in ((t['z0'], False), (t['z1'], True)):
        q = [(xb, FLOOR, z), (X1, FLOOR, z), (X1, top, z), (xb, top, z)]
        b.quad('plain', *(q if front else (q[1], q[0], q[3], q[2])), '#2b2c30', density=.4)
    # poręcz przy schodkach i barierki na bokach
    for z, first in ((a1 + .04, 0), (t['z0'] + .05, 1), (t['z1'] - .05, 1)):
        p = [(x0 + (k + .5) * tread, rise * (k + 1), z) for k in range(first, n)]
        for (x, y, zz) in p:
            b.tube('plain', (x, y, zz), (x, y + .90, zz), .018, STEEL, n=8, density=.4)
            b.lathe('plain', [(.045, y), (.045, y + .008), (.018, y + .014)], STEEL, n=12, cx=x, cz=zz, density=.3)
        for h in (.90, .48):
            for q0, q1 in zip(p[:-1], p[1:]):
                b.tube('plain', (q0[0], q0[1] + h, z), (q1[0], q1[1] + h, z), .021 if h > .5 else .010, STEEL, n=8, density=.4)
    # luźne poduchy: z tyłu stopnia, żeby siedzący mieli wolną krawędź
    groups = ((0, -7.2, 'navy red'), (0, .75, 'grey navy sand'), (1, -5.35, 'navy grey'), (1, -1.75, 'red navy'), (2, -7.0, 'sand navy grey'), (2, .3, 'navy red'),
              (3, -7.2, 'grey navy'), (3, -4.7, 'navy red'), (3, .8, 'navy grey navy'))
    loose = [(k, z + .45 * i, c, 1) for k, z, row in groups for i, c in enumerate(row.split())]
    for k, z, c, lean in loose + [(0, -4.4, 'grey', 0), (0, -1.3, 'navy', 0), (1, 1.7, 'sand', 0), (2, -4.5, 'red', 0)]:
        cushion(b, x0 + k * tread + .655, rise * (k + 1), z, c, lean, rnd)


def cushion(b, x, y, z, color, lean, rnd):
    """Płaska poducha 42 cm; `lean` = oparta o wyższy stopień."""
    o = M.ngon(4, .42 / math.sqrt(2), .05, math.pi / 4, seg=2)
    rings = [[(px * k, h, pz * k) for px, pz in o] for k, h in ((.90, 0), (1, .025), (1.0, .045), (.90, .072), (.55, .082))]
    r = np.array(rings)
    a = math.radians(rnd.uniform(-14, 14))
    r = r @ np.array([[math.cos(a), 0, -math.sin(a)], [0, 1, 0], [math.sin(a), 0, math.cos(a)]])
    if lean:  # obrót wokół osi z: dół przy krawędzi stopnia, góra oparta
        t = math.radians(70)
        px, py = r[..., 0].copy(), r[..., 1].copy()
        r[..., 0], r[..., 1] = px * math.cos(t) - py * math.sin(t), px * math.sin(t) + py * math.cos(t)
        r[..., 1] -= r[..., 1].min()
        r[..., 0] += .243 - r[..., 0].max()
    b.at(x, y + .001, z)
    b.loft('fabric', r, FABRIC[color], caps='tb', density=.7)
    b.at()


def bar(b, rnd):
    """Recepcja i bar w narożniku +X/+Z: lada, hokery, zaplecze z ekspresem, lodówką i półkami."""
    desk, brew = M.counter(b, 10.35, 7.8, 4.2)
    b.thing(*desk).at(10.35, 0, 6.6, -90)  # kasa i tablet na części recepcyjnej
    b.box('plain', 0, 1.08, -.12, .22, .02, .16, BLACK, bevel=.004)
    b.box('plain', 0, 1.10, -.14, .04, .12, .03, BLACK)
    b.box('plain', 0, 1.18, -.12, .52, .32, .03, BLACK, bevel=.004)
    b.box('plain', .62, 1.08, .1, .25, .16, .12, '#e9e7e1', bevel=.004)
    b.lathe('plain', [(.05, 1.08), (.05, 1.11), (.03, 1.14), (.001, 1.15)], STEEL, n=16, cx=-.6, cz=.15)
    b.thing(*brew)
    M.coffee_machine(b, 10.42, 1.08, 9.25, 90)
    for i in range(3):  # klosz z ciastkami i słoje
        b.lathe('plain', [(.06, 1.08), (.065, 1.10), (.065, 1.22), (.05, 1.24)], ('#c9a06a', '#8a5a3c', '#d8c9a4')[i], n=14, cx=10.3, cz=8.2 + i * .17, density=.4)
        b.lathe('plain', [(.055, 1.24), (.055, 1.262), (.012, 1.27), (.012, 1.29), (.001, 1.291)], STEEL, n=14, cx=10.3, cz=8.2 + i * .17, density=.3)
    b.thing()
    for z, c in ((6.15, 'navy'), (6.75, 'red'), (8.1, 'navy'), (8.7, 'navy')):
        M.stool(b, 9.62, z, 90 + rnd.uniform(-18, 18), c)
    for z, y in ((6.0, 2.42), (6.95, 2.42), (7.9, 2.42), (8.85, 2.42), (9.6, 2.42)):
        M.pendant(b, 10.35, z, HERA_Y if z < ZS else SOFFIT_Y, y, .17, ('#22344c', '#8f1418', '#22344c', '#22344c', '#8f1418')[round(z) % 5])
    # zaplecze przy ścianie: szafki, blat, dwie półki, lodówka z napojami (za kamerą nigdy nie stoi, więc bez oznaczenia)
    b.at(X1 - .32, 0, 7.6, -90)
    b.box('plain', 0, FLOOR, -.02, 3.0, .1, .54, '#101114', skip='tkb', density=.3)
    for i in range(5):
        b.box('plain', -1.2 + i * .6, .09, 0, .592, .77, .58, '#3a3c44' if i % 2 else '#33353c', bevel=.004, skip='kb', density=.4)
        b.box('plain', -1.2 + i * .6, .76, .295, .2, .016, .018, STEEL, density=.3)
    b.box('plain', 0, .86, 0, 3.04, .04, .62, '#d8d5ce', bevel=.006, skip='k', density=.7)
    for y in (1.42, 1.84):
        b.box('plain', 0, y, -.17, 2.9, .03, .24, M.OAK[1], bevel=.004, skip='k', density=.6)
    cols = ('#5b7f99', '#a33a33', '#d9a83a', '#46614a', '#c9c5bb')
    for i in range(16):
        M.bottle(b, 'plain', -1.36 + i * .115 + (.1 if i > 7 else 0), 1.45, -.17, cols[(i * 3) % 5], .24 + .03 * (i % 3), density=.3)
    for i in range(9):
        M.cup(b, 'plain', .72 + i * .08, 1.45, -.18)
    for i in range(12):
        M.cup(b, 'plain', -1.35 + i * .1, 1.87, -.17, '#e4e2dc' if i % 4 else '#c8202a')
    for i in range(4):
        b.box('plain', .3 + i * .28, 1.87, -.17, .2, .16 + .05 * (i % 2), .16, ('#c8202a', '#d8d5ce', '#22344c', '#d9a83a')[i], bevel=.006, density=.4)
    b.lathe('plain', [(.07, .90), (.09, .93), (.09, 1.12), (.06, 1.16), (.03, 1.17)], STEEL, n=18, cx=-1.0, cz=.02, density=.4)
    b.box('plain', -.5, .90, -.02, .34, .24, .28, BLACK, bevel=.012, density=.4)
    b.at(X1 - .36, 0, 9.55, -90)
    b.box('plain', 0, FLOOR, 0, .68, 1.95, .66, '#1d1e22', bevel=.012, skip='kb', density=.5)
    b.box('plain', 0, .14, .331, .60, 1.56, .004, '#39434d', skip='kb', density=.5)
    b.box('plain', 0, 1.74, .332, .60, .15, .006, '#c8202a', skip='kb', density=.4)
    for k in range(5):
        b.box('plain', 0, .16 + k * .30, .336, .58, .012, .006, STEEL, skip='kb', density=.3)
        for i in range(7):  # rzędy napojów za szybą
            c = cols[(i // 2 + k) % 5]
            b.quad('plain', (-.255 + i * .08, .175 + k * .30, .337), (-.20 + i * .08, .175 + k * .30, .337), (-.20 + i * .08, .175 + k * .30 + .19, .337), (-.255 + i * .08, .175 + k * .30 + .19, .337), c, density=.3)
    b.box('plain', -.27, .7, .345, .02, .5, .03, STEEL, bevel=.004, density=.3)
    b.at()


def airlock(b):
    """Śluza przy drzwiach: czarna rama w kształcie lejka, otwarta ku komorze. Znika w całości."""
    b.thing(2.69, 2.69, 1.5, 4.6)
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
    b.thing()


MONITORS = []  # ekrany stojące na podłodze (pulpit, tablica); wypełnia `props`, rysuje `hala.py`


def props(b, rnd):
    """Wszystko, co nie jest siedziskiem ani barem."""
    for t in TABLES:
        M.table(b, *t, rnd)
    # ściana +Z od lewej: szafki, wieszak z kombinezonami, półki z kaskami
    M.lockers(b, -11.35, Z1 - .24, 8, rnd)
    M.suit_rail(b, -8.05, Z1 - .32, 2.5, rnd)
    M.helmet_wall(b, -5.45, Z1 - .0, 2.3, rnd)
    b.thing(-11.35, 10.55, 1.0, .72).at(-11.35, 0, 10.55, 180)  # ławka do przebierania
    b.box('plain', 0, .38, 0, 1.9, .06, .38, M.OAK[1], bevel=.01, density=.7)
    for x in (-.8, .8):
        b.box('plain', x, FLOOR, 0, .06, .39, .34, BLACK, density=.4)
    b.at(-10.75, .441, 10.55, 160)
    M.helmet(b, 0, 0, 0, '#e4e2dc', '#23262c')
    b.at().thing()
    # stanowisko operatora obok śluzy, tablica z lotami, ulotki
    MONITORS[:] = M.console(b, 5.55, 2.85, math.degrees(math.atan2(-5.55, -2.85))) + M.totem(b, 8.35, 5.55, -125)
    M.rack(b, 9.75, 4.85, -100)
    for x, z, kind, pot in ((14.0, -9.0, 'fikus', '#d8d5ce'), (-12.3, -8.6, 'palma', '#33343a'), (-4.4, -9.2, 'sansewieria', '#d8d5ce'), (2.6, -9.35, 'sansewieria', '#d8d5ce'),
                            (2.6, 11.3, 'fikus', '#33343a'), (12.6, 3.3, 'sansewieria', '#33343a'), (13.6, 3.5, 'palma', '#33343a'), (-12.4, 8.9, 'fikus', '#d8d5ce'),
                            (9.9, 11.4, 'sansewieria', '#d8d5ce')):
        M.plant(b, x, z, kind, rnd, pot)
    # lampy nad wyspami: nad głowami, zwieszone z niskiego sufitu
    for x, z, y, r, c in ((-1.75, 9.35, 2.50, .24, '#22344c'), (-1.2, 9.75, 2.72, .19, '#8f1418'), (-.68, 9.3, 2.58, .21, '#33343a'), (6.35, 8.9, 2.5, .22, '#22344c'), (6.8, 9.3, 2.72, .18, '#c9c5bb')):
        M.pendant(b, x, z, SOFFIT_Y, y, r, c)
    M.bench(b.thing(-2.9, 6.5, 2.3, .46), BENCH['r'], BENCH['a0'], BENCH['a1'], 'blue')
    b.thing()
    # listwa na brzegu wykładziny i dylatacja pod uskokiem sufitu
    b.lathe('plain', [(CARPET - .005, FLOOR + .012), (CARPET + .03, FLOOR + .001)], '#8b8e92', n=96, density=.5)
    b.box('plain', (X0 + X1) / 2, FLOOR, ZS, X1 - X0, .0015, .008, '#6b4d33', skip='fklrb', density=.4)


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
    tribune(b, rnd)
    for _, x, z, rot, kind, color, bolster in SOFAS:
        M.seat(b, x, z, rot, kind, color, bolster, rnd)
    bar(b, rnd)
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
    b.disc('band', R + .02, 6.8, (.90, .90, .90), n=48, down=True)  # jasna pokrywa: inaczej u góry widać czarny bęben
    for c in b.charts:  # raster widać tylko od dołu: odwrócona blaszka znika i zostaje goła płyta
        if c.group == 'fins':
            p = c.pos[list(c.faces[0])]
            assert np.cross(p[1] - p[0], p[2] - p[0])[1] < 1e-6
    # wszystko pod sufitem osobno: znika, gdy kamera patrzy na salę z góry
    for c in b.charts:
        if c.group == 'plain' and c.pos[:, 1].min() > 3.55 and c.occ[3] == 0:
            c.group = 'roof'
    for c in b.charts:
        if c.group in ('tiles', 'fabric'):
            c.uv0 = c.uv / (TILE if c.group == 'tiles' else CLOTH)
    b.lathe('bandrim', [(R - .01, 4.97), (R + .11, 4.97), (R + .11, 5.07), (R + .02, 5.07)], '#101114', n=60)
    return b


# --- Zawody ---------------------------------------------------------------------------------------

LED = dict(c=(-12.72, 2.25, 0.0), rot=90, w=7.6, h=3.8)
LED2 = dict(c=(6.5, 2.20, -9.42), rot=0, w=5.0, h=2.8)
PROMO = [dict(c=(x, 2.55, Z1 - .05), rot=180, w=1.45, h=.82) for x in (-2.75, -1.20, .35)]
BOARDS = [dict(c=(4.6, 2.45, Z1 - .05), rot=180, w=1.64, h=.82), dict(c=(X1 - .08, 2.75, 7.6), rot=-90, w=1.9, h=.95),
          dict(c=(X1 - .06, 3.06, -2.9), rot=-90, w=2.4, h=1.2)]  # ostatni: nad trybuną, w osi przejścia

PANELS = [(-8.85, -6.35), (-8.0, 9.55)]  # panele żarówek
HEADS_EV = [(3.60, -9.10, '#ffe3cf'), (9.95, -8.75, '#cfe0ff')]  # ruchome głowy
# czerwone lampy pod sufitem: (gdzie wiszą, punkt na krawędzi otworu, na który świecą)
WASH = [(tuple(np.round((5.9 * math.cos(a), 3.6, 5.9 * math.sin(a)), 3)), tuple(np.round((3.8 * math.cos(a), 4.6, 3.8 * math.sin(a)), 3)))
        for a in map(math.radians, (75, 200, 318))]


def event_props(seed=11):
    """Wyposażenie zawodów. Ekrany LED stoją poza zasięgiem kamery, więc nie mają oznaczenia `thing`."""
    b, rnd = Builder(), random.Random(seed)
    for s in (LED, LED2):
        x, y, z = s['c']
        b.at(x, 0, z, s['rot'])
        b.box('ev', 0, y - s['h'] / 2 - .04, -.09, s['w'] + .08, s['h'] + .08, .1, '#0e0f11', skip='')
        for t in (-.42, 0, .42):
            b.box('ev', t * s['w'], FLOOR, -.18, .06, y + s['h'] / 2, .06, '#26272b')
            b.box('ev', t * s['w'], FLOOR, -.1, .1, .05, .3, '#26272b')
        b.box('ev', 0, FLOOR, -.05, s['w'], y - s['h'] / 2 - .03, .04, '#141518', skip='tb')  # maskownica pod ekranem
    b.at()
    # światło
    face = lambda x, z: math.degrees(math.atan2(-x, -z))  # noqa: E731
    for x, z in PANELS:
        M.blinder(b, x, z, face(x, z))
    for x, z, c in HEADS_EV:
        M.moving_head(b, x, z, (0, 3.1, 0), c)
    for p, aim in WASH:
        M.wash(b, p, aim, GRID_Y)
    # nagłośnienie po bokach dużego ekranu
    M.speaker(b, -11.75, 4.75, face(-11.75, 4.75))
    M.speaker(b, -11.75, -5.05, face(-11.75, -5.05))
    # kamery
    M.tripod_camera(b, -5.85, -2.55, face(-5.85, -2.55), (-6.08, -2.66, .80, 1.95))
    M.tripod_camera(b, 7.1, .95, face(7.1, .95), (7.39, .97, .84, 1.95))
    M.jib(b, -6.35, 7.85, face(-6.35, 7.85))
    # sędziowie, podium, puchary, ścianka
    M.judges(b, 5.05, -4.55, face(5.05, -4.55))
    M.photo_wall(b, -12.85, -7.35, 90)
    M.podium(b, -11.55, -7.35, 90)
    M.trophy_table(b, -10.55, -9.0, 25)
    # taśmy: przy śluzie, przy szybie od okien i przed podium
    for line in ([(2.83, 4.67), (4.24, 6.08)], [(4.67, 2.83), (4.95, 1.70)], [(1.30, -2.92), (2.06, -2.45), (2.52, -1.97)],
                 [(-10.3, -6.15), (-9.75, -7.3), (-9.65, -8.1)]):
        M.belt_line(b, line)
    # dekoracje
    for x, y, z, n in ((-12.3, 1.75, -5.95, 9), (9.75, 1.8, 4.1, 9), (-6.5, 1.7, 10.7, 8), (12.2, 3.30, 5.2, 12), (-12.4, 3.35, 9.9, 12), (11.9, 3.25, -9.1, 9)):
        M.balloons(b, x, y, z, n, rnd)
    for p, q, sag in (((-13.1, 3.55, 8.4), (-6.6, 3.55, 11.4), .30), ((-6.6, 3.55, 11.4), (-.2, 3.55, 11.2), .28), ((-.2, 3.55, 11.2), (6.4, 3.55, 11.4), .30),
                      ((6.4, 3.55, 11.4), (10.6, 3.55, 11.2), .22), ((-12.9, 4.35, -9.3), (-4.7, 4.35, -9.3), .30), ((10.6, 3.75, 2.75), (14.7, 3.75, 5.0), .2)):
        M.bunting(b, p, q, sag, rnd)
    for x, z, rot, top, h, w, c, tr in ((-4.4, -9.30, 0, 3.05, 1.9, .55, '#b01e24', '#e4e2dc'), (10.2, -9.33, 0, 3.05, 1.9, .55, '#22344c', '#d42f34'), (14.86, 2.72, -90, 3.4, 1.9, .4, '#b01e24', '#e4e2dc')):
        M.banner(b, x, z, rot, top, h, w, c, tr)
    # Torby przy nogach siedzisk, butelki na stolikach i przy pufach: znikają razem z meblem, przy którym stoją.
    seat = {i: (x, z, rot, kind) for i, x, z, rot, kind, *_ in SOFAS}
    for i, turn, c in (('S2', -95, '#cfcac0'), ('W2', 100, '#b01e24'), ('W9', 90, '#cfcac0'), ('A3', 120, '#cfcac0'), ('D1', -110, '#22344c')):
        x, z, rot, kind = seat[i]
        a, d = math.radians(rot + turn), M.SEAT_KINDS[kind][1] + .12
        b.thing(*M.seat_occ(x, z, kind))
        M.gift_bag(b, x + d * math.sin(a), z + d * math.cos(a), rot + turn, c)
    for t, turn in ((0, 1.2), (1, 2.6), (2, .6), (3, 4.0), (3, 2.2)):
        x, z, r, h, _ = TABLES[t]
        b.thing(*M.table_occ(x, z, r, h))
        M.bottle(b, 'ev', x + r * .68 * math.cos(turn), h, z + r * .68 * math.sin(turn), '#5b7f99', .23)
    for i, turn in (('S1', 80), ('E2', 70), ('K3', -90)):
        x, z, rot, kind = seat[i]
        a, d = math.radians(rot + turn), M.SEAT_KINDS[kind][1] + .07
        b.thing(*M.seat_occ(x, z, kind))
        M.bottle(b, 'ev', x + d * math.sin(a), FLOOR, z + d * math.cos(a), '#5b7f99', .23)
    b.thing()
    # listwy świetlne na noskach trybuny świecą mocniej niż za dnia
    t = TRIBUNE
    for z0, z1 in ((t['z0'], t['aisle'][0]), (t['aisle'][1], t['z1'])):
        for k in range(t['rows']):
            x, y = t['x'] + k * t['tread'] - .0075, t['rise'] * (k + 1)
            b.quad('evglow', (x, y - .05, z0), (x, y - .05, z1), (x, y - .036, z1), (x, y - .036, z0), '#ffcf9a')
    return b


def things(charts):
    """Lista przedmiotów: (x, z, promień, wysokość); promień ujemny = wisi od tej wysokości."""
    return sorted({tuple(round(float(v), 3) for v in c.occ) for c in charts if any(c.occ)})
