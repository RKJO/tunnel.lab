"""Short SC.7 Skyvan jako siatka z liczb: skorupa, wnętrze z otwartą tylną bramą, skrzydło, ogon, silniki, podwozie.

Układ (metry): `s` od czubka dziobu ku ogonowi, `y` w lewo, `z` w górę, z = 0 to podłoga kabiny. Punkt zerowy
modelu to krawędź podłogi w bramie (`EDGE`), bo tam stoi Skydiver. W pliku GLB: +X dziób, +Y góra, +Z prawa burta.
Wymiary z danych typu: rozpiętość 19,79, długość 12,21, wysokość 4,60, rozstaw kół 4,21, śmigła 2,59 m; reszta ze zdjęć.
"""
import math

import numpy as np

EDGE = 7.55      # koniec podłogi, metry od dziobu
SPAN = 19.79
CHORD = 1.78
WING_S, WING_Z = 4.42, 2.36   # krawędź natarcia i cięciwa przy kadłubie
ENG_Y, ENG_Z, PROP_S, PROP_R = 2.78, 2.03, 3.20, 1.295
TAIL_S, TAIL_Z, TAIL_HALF = 10.95, 1.62, 2.62
GROUND = -.95

# (s, połowa szerokości, spód, wierzch, promień dolny, promień górny)
ST = np.array([
    (0.00, .06, .52, .66, .05, .05), (0.05, .19, .43, .76, .15, .15), (0.16, .30, .35, .85, .22, .22), (0.38, .43, .25, .94, .30, .30),
    (0.60, .57, .12, 1.05, .33, .33), (0.80, .71, -.02, 1.21, .36, .34), (0.92, .80, -.08, 1.36, .37, .34), (1.20, .93, -.14, 1.57, .36, .37),
    (1.55, 1.02, -.16, 1.83, .34, .41), (1.85, 1.07, -.16, 2.01, .32, .44), (2.05, 1.09, -.16, 2.09, .31, .44), (2.34, 1.10, -.16, 2.17, .30, .42),
    (3.20, 1.10, -.16, 2.27, .27, .40), (3.70, 1.10, -.16, 2.38, .25, .44), (4.10, 1.10, -.16, 2.49, .24, .50), (5.00, 1.10, -.16, 2.54, .24, .55),
    (5.80, 1.10, -.16, 2.47, .24, .55), (6.80, 1.10, -.16, 2.28, .22, .42), (7.45, 1.10, -.16, 2.18, .14, .38), (7.62, 1.10, -.14, 2.16, .06, .37),
    (8.20, 1.09, -.01, 2.10, .05, .35), (9.00, 1.06, .24, 2.03, .05, .32), (9.80, 1.01, .54, 1.96, .05, .28), (10.50, .96, .84, 1.89, .05, .22),
    (11.00, .94, 1.12, 1.83, .05, .14), (11.32, .92, 1.36, 1.76, .05, .06),
])
OPEN = (EDGE, 10.95)  # między tymi przekrojami spodu nie ma: tylna brama jest podniesiona


def station(s):
    return [np.interp(s, ST[:, 0], ST[:, k]) for k in range(1, 6)]


def ring(s, n=7):
    """Przekrój: prostokąt o zaokrąglonych rogach, od środka spodu przez lewą burtę do środka wierzchu i dalej."""
    w, b, t, rb, rt = station(s)
    lim = min(w, (t - b) / 2) * .98
    rb, rt = min(rb, lim), min(rt, lim)
    half = [(f * (w - rb), b) for f in (0, .33, .66)]
    half += [(w - rb + rb * math.sin(a), b + rb - rb * math.cos(a)) for a in np.linspace(0, math.pi / 2, n)]
    lo, hi = b + rb, t - rt
    half += [(w, lo + f * (hi - lo)) for f in (.2, .4, .6, .8)]
    half += [(w - rt + rt * math.cos(a), hi + rt * math.sin(a)) for a in np.linspace(0, math.pi / 2, n)]
    half += [(f * (w - rt), t) for f in (.66, .33)]
    top = (0, t)
    return half + [top] + [(-y, z) for y, z in half[:0:-1]]


def side_y(s, z):
    """Szerokość burty na wysokości z."""
    w, b, t, rb, rt = station(s)
    lim = min(w, (t - b) / 2) * .98
    rb, rt = min(rb, lim), min(rt, lim)
    if z > t - rt:
        return w - rt + math.sqrt(max(0, rt ** 2 - (z - t + rt) ** 2))
    if z < b + rb:
        return w - rb + math.sqrt(max(0, rb ** 2 - (b + rb - z) ** 2))
    return w


def top_z(s, y):
    w, b, t, rb, rt = station(s)
    d = abs(y) - (w - rt)
    return t if d <= 0 else t - rt + math.sqrt(max(0, rt ** 2 - d ** 2))


class Mesh:
    """Płaty z materiałem i UV w metrach na „arkuszu” (`sheet`), z którego maluje `malowanie.py`."""

    def __init__(self):
        self.parts = {}

    def add(self, name, mat, verts, faces, uvs, smooth=True, flip=True, face=None):
        """`uvs`: lista par na każdy narożnik ścianki (0–1 w atlasie materiału)."""
        p = self.parts.setdefault(name, dict(mat=mat, v=[], f=[], uv=[], smooth=[]))
        o = len(p['v'])
        if face is not None:  # każda ścianka przodem do punktu (albo w kierunku) z `face(środek)`
            w = [np.array([-a, b, c], float) for a, b, c in verts]
            for k, f in enumerate(faces):
                d = np.asarray(face(np.mean([verts[i] for i in f], axis=0)), float) * (-1, 1, 1)
                if np.dot(normal(w, f), d) < 0:
                    faces[k], uvs[k] = tuple(f)[::-1], list(uvs[k])[::-1]
        elif flip:  # `s` biegnie ku ogonowi, więc układ (s, y, z) jest lewoskrętny
            faces, uvs = [tuple(f)[::-1] for f in faces], [list(u)[::-1] for u in uvs]
        p['v'] += [tuple(map(float, v)) for v in verts]
        p['f'] += [tuple(o + i for i in f) for f in faces]
        p['uv'] += [list(map(tuple, u)) for u in uvs]
        p['smooth'] += [smooth] * len(faces)


def normal(v, f):
    a, b, c = (np.asarray(v[f[i]], float) for i in (0, 1, 2))
    n = np.cross(b - a, c - a)
    if len(f) == 4:
        n = n + np.cross(c - a, np.asarray(v[f[3]], float) - a)
    ln = np.linalg.norm(n)
    return n / ln if ln else n


# --- Atlasy: gdzie w teksturze leży dany kawałek ---------------------------------------------------------------
# burty.webp 4096×2048: dwie burty, 12,4 m × 3,1 m każda (330 px/m)
SIDE = dict(w=12.4, h=3.1, z0=-.45)


def uv_side(s, y, z):
    v = (z - SIDE['z0']) / SIDE['h']
    u = s / SIDE['w']
    # lewa burta: dziób z lewej; prawa: dziób z prawej, żeby napisy czytały się na obu
    return (u, .5 + v * .5) if y > 0 else (1 - u, v * .5)


# platy.webp 4096×2048, układ w pikselach: (x, y od góry, px/m)
W, H = 4096, 2048
CELL = dict(top=(0, 0, 165), belly=(2048, 0, 165), wing_tl=(0, 420, 200), wing_tr=(2048, 420, 200), wing_bl=(0, 830, 200),
            wing_br=(2048, 830, 200), tail_t=(0, 1240, 200), tail_b=(1150, 1240, 200), fin_a=(2300, 1240, 200), fin_b=(2700, 1240, 200),
            nac=(3100, 1240, 180), strut=(0, 1600, 200), gear=(1300, 1600, 200), swatch=(3700, 1860, 1))


def cell(name, a, b):
    """Metry (a w prawo, b w dół) w komórce → UV."""
    x, y, k = CELL[name]
    return ((x + 4 + a * k) / W, 1 - (y + 4 + b * k) / H)


SWATCH = {k: i for i, k in enumerate(['white', 'body', 'dark', 'rubber', 'metal', 'red', 'green', 'soot', 'navy', 'cabin'])}


def swatch(name):
    i = SWATCH[name]
    return ((3700 + 20 + 40 * i) / W, 1 - 1900 / H)


# kabina.webp 2048×2048: burty wewnątrz, sufit, podłoga (165 px/m)
CAB = dict(left=(0, 0), right=(0, 400), roof=(0, 800), floor=(0, 1220), misc=(1152, 1220))
CAB_S0 = 2.5


def cab(name, a, b, k=225):
    x, y = CAB[name]
    return ((x + 4 + a * k) / 2048, 1 - (y + 4 + b * k * .85) / 2048)


def outline(name, a, b):
    return cab(name, a, b)


def hull_s():
    """Wspólne przekroje skorupy i wnętrza bramy: inaczej na dolnej krawędzi burty zostaje szpara."""
    ss = sorted(set(np.concatenate([ST[:, 0], np.arange(.6, 11.3, .3), [EDGE, OPEN[1]]]).round(4)))
    return [s for i, s in enumerate(ss) if i == 0 or s - ss[i - 1] > .03]


def hull(m):
    ss = hull_s()
    rings = [ring(s) for s in ss]
    n = len(rings[0])
    v = [(s, y, z) for s, r in zip(ss, rings) for y, z in r]
    faces, uvs = [], []
    for i in range(len(ss) - 1):
        for j in range(n):
            f = (i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j)
            mid = np.mean([v[k] for k in f], axis=0)
            nn = normal(v, f)
            if OPEN[0] - .01 < mid[0] < OPEN[1] and j in (0, 1, 2, n - 1, n - 2, n - 3):
                continue
            if abs(nn[1]) > .62 or (mid[0] < 1.3 and abs(nn[1]) > .45):
                sy = 1 if mid[1] > 0 else -1
                u = [uv_side(v[k][0], sy, v[k][2]) for k in f]
            elif nn[2] > 0:
                u = [cell('top', v[k][0], v[k][1] + 1.2) for k in f]
            else:
                u = [cell('belly', v[k][0], v[k][1] + 1.2) for k in f]
            side = abs(nn[1]) > .62 or (mid[0] < 1.3 and abs(nn[1]) > .45)
            faces.append((f[::-1], u[::-1], side))
    for want, name, mat in ((True, 'hull_side', 'burty'), (False, 'hull_flat', 'platy')):
        m.add(name, mat, v, [f for f, _, k in faces if k == want], [u for _, u, k in faces if k == want], flip=False)
    # czubek dziobu i zamknięcie ogona
    m.add('hull_flat', 'platy', rings and [(0, y, z) for y, z in rings[0]], [tuple(range(n))], [[swatch('dark')] * n], flip=False)
    m.add('hull_flat', 'platy', [(ss[-1], y, z) for y, z in rings[-1]], [tuple(range(n))[::-1]], [[swatch('red')] * n], flip=False)
    return n


def cabin(m):
    """Wnętrze: burty, sufit, podłoga i skośne dolne krawędzie bramy. Ścianki patrzą do środka."""
    ss = np.concatenate([np.arange(2.60, EDGE, .46), [k for k in hull_s() if EDGE - .001 <= k <= OPEN[1] + .001]])
    hw = lambda s: station(s)[0] - .10 * (1 if s < 10.9 else 1)  # noqa: E731
    lo = lambda s: 0 if s <= EDGE else max(station(s)[1] + .015, -.12)  # noqa: E731
    hi = lambda s: float(np.interp(s, (2.9, 7.2, 7.9, 10.95), (1.98, 1.98, 1.93, 1.64)))  # noqa: E731
    for sign, name in ((1, 'left'), (-1, 'right')):
        v, f, u = [], [], []
        for s in ss:
            for t in np.linspace(0, 1, 6):
                z = lo(s) + (hi(s) - lo(s)) * t
                v.append((s, sign * hw(s), z))
        for i in range(len(ss) - 1):
            for j in range(5):
                k = i * 6 + j
                q = (k, k + 1, k + 7, k + 6)
                if sign < 0:
                    q = q[::-1]
                f.append(q)
                u.append([cab(name, v[p][0] - CAB_S0, 2.02 - v[p][2]) for p in q])
        m.add('cabin', 'kabina', v, f, u, False, face=lambda p: (0, -p[1], 0))
        # dolna krawędź burty w bramie: blacha między skorupą a wnętrzem
        rim = [s for s in ss if s >= EDGE - 1e-6]
        v = []
        for s in rim:
            w, b, _, rb, _ = station(s)
            v += [(s, sign * (w - rb), b), (s, sign * hw(s), lo(s))]
        f = [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(len(rim) - 1)]
        f = f if sign > 0 else [q[::-1] for q in f]
        f = [q[::-1] for q in f]
        m.add('cabin', 'kabina', v, f, [[cab('misc', v[p][0] - EDGE, .02 + .1 * (p % 2)) for p in q] for q in f], False, face=lambda p: (0, 0, -1))
    v = [(s, y * hw(s), hi(s)) for s in ss for y in (-1, -.5, 0, .5, 1)]
    f = [(i * 5 + j, i * 5 + j + 1, i * 5 + j + 6, i * 5 + j + 5) for i in range(len(ss) - 1) for j in range(4)]
    m.add('cabin', 'kabina', v, f, [[cab('roof', v[p][0] - CAB_S0, v[p][1] + 1.02) for p in q] for q in f], False, face=lambda p: (0, 0, -1))
    fs = [s for s in ss if s <= EDGE + 1e-6]
    v = [(s, y * hw(s), 0) for s in fs for y in (-1, -.5, 0, .5, 1)]
    f = [(i * 5 + j, i * 5 + j + 5, i * 5 + j + 6, i * 5 + j + 1) for i in range(len(fs) - 1) for j in range(4)]
    m.add('cabin', 'kabina', v, f, [[cab('floor', v[p][0] - CAB_S0, v[p][1] + 1.02) for p in q] for q in f], False, face=lambda p: (0, 0, 1))
    # kokpit widziany z bramy: słup w osi, dwa szerokie przejścia, podest, fotele, jasny pas szyby
    box(m, 'cabin_bits', (2.65, 0, .85), (.20, .42, 1.70), 'navy')
    box(m, 'cabin_bits', (2.65, 0, 1.84), (.20, .42, .28), 'white')
    box(m, 'cabin_bits', (2.20, 0, .175), (.80, 1.96, .35), 'cabin')
    box(m, 'cabin_bits', (EDGE + .010, 0, -.085), (.035, 2.19, .165), 'dark')
    for y in (-.8, .8):
        box(m, 'cabin_bits', (EDGE + .05, y, -.16), (.03, .03, .2), 'dark')
    tube(m, 'cabin_bits', (EDGE + .07, -.82, -.25), (EDGE + .07, .82, -.25), .016, 'dark')
    # belka wzdłuż dolnej krawędzi burty: zakrywa końce wręg, jak na zdjęciach
    for sg in (1, -1):
        v, f = [], []
        for s in [k for k in ss if k >= EDGE - 1e-6]:
            y, z = hw(s), lo(s)
            v += [(s, sg * (y - .06), z - .004), (s, sg * (y - .06), z + .10), (s, sg * y, z + .10), (s, sg * (y + .05), z - .004)]
        for i in range(len(v) // 4 - 1):
            f += [(i * 4 + a, i * 4 + b, i * 4 + 4 + b, i * 4 + 4 + a) for a, b in ((0, 1), (1, 2), (3, 0))]
        m.add('cabin_bits', 'platy', v, f, [[swatch('white')] * 4] * len(f), False,
              face=lambda p: (0, -sg if abs(p[1]) < hw(p[0]) - .05 else 0, 1 if p[2] > lo(p[0]) + .09 else -1 if p[2] < lo(p[0]) + .02 else 0))
    v = [(10.95, -hw(10.95), 1.64), (10.95, hw(10.95), 1.64), (10.95, hw(10.95), lo(10.95)), (10.95, -hw(10.95), lo(10.95))]
    m.add('cabin', 'kabina', v, [(0, 1, 2, 3)], [[cab('misc', .1, .3)] * 4], False, face=lambda p: (-1, 0, 0))
    for (y0, z0), (y1, z1), mat in (((-.95, .3), (.95, 1.25), 'cabin'), ((-.90, 1.25), (.90, 1.66), None), ((-.80, 1.66), (.80, 1.79), 'cabin')):
        v = [(1.80, y0, z0), (1.80, y1, z0), (1.80, y1, z1), (1.80, y0, z1)]
        m.add('okno' if mat is None else 'cabin_bits', 'okno' if mat is None else 'platy', v, [(0, 1, 2, 3)],
              [[swatch(mat or 'white')] * 4], False, face=lambda p: (1, 0, 0))
    for y in (-.45, 0, .45):
        box(m, 'cabin_bits', (1.83, y, 1.45), (.03, .045, .46), 'cabin')
    for k in (-1, 1):
        m.add('cabin_bits', 'platy', [(1.8, k * .95, .3), (2.62, k, .3), (2.62, k, 1.97), (1.8, k * .80, 1.78)], [(0, 1, 2, 3)], [[swatch('cabin')] * 4], False,
              face=lambda p: (0, -p[1], 0))
    m.add('cabin_bits', 'platy', [(1.8, -.80, 1.78), (2.62, -1, 1.97), (2.62, 1, 1.97), (1.8, .80, 1.78)], [(0, 1, 2, 3)],
          [[swatch('cabin')] * 4], False, face=lambda p: (0, 0, -1))
    # wręgi w bramie i poręcz pod sufitem
    for sg in (1, -1):
        box(m, 'cabin_bits', (5.3, sg * (hw(5.3) - .02), .99), (.06, .04, 1.96), 'white')
        box(m, 'cabin_bits', (EDGE - .04, sg * (hw(EDGE) - .03), .99), (.08, .06, 1.96), 'white')
    for s in (8.0, 8.8, 9.6, 10.4):
        for sg in (1, -1):
            a, b = lo(s) + .02, hi(s)
            box(m, 'cabin_bits', (s, sg * (hw(s) - .025), (a + b) / 2), (.05, .05, b - a), 'white')
    for sg in (1, -1):
        tube(m, 'cabin_bits', (3.6, sg * .82, 1.80), (7.9, sg * .82, 1.80), .017, 'metal')
        # lina nad głowami i skrzynka lampki przy bramie (świeci ją `Plane.jsx`)
        tube(m, 'cabin_bits', (2.9, sg * .46, 1.90), (EDGE - .1, sg * .46, 1.90), .008, 'metal', 6)
        box(m, 'cabin_bits', (EDGE - .32, sg * (hw(EDGE) - .05), 1.62), (.11, .07, .26), 'dark')
        # ławka składana wzdłuż burty i fotel pilota
        box(m, 'cabin_bits', (5.0, sg * .86, .40), (2.9, .24, .05), 'cabin')
        box(m, 'cabin_bits', (2.20, sg * .5, .72), (.5, .5, .14), 'cabin')
        box(m, 'cabin_bits', (2.42, sg * .5, 1.12), (.12, .48, .80), 'cabin')


def box(m, name, c, size, color):
    x, y, z = c
    a, b, d = (k / 2 for k in size)
    v = [(x + i * a, y + j * b, z + k * d) for i in (-1, 1) for j in (-1, 1) for k in (-1, 1)]
    f = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    m.add(name, 'platy', v, f, [[swatch(color)] * 4] * 6, False)


def tube(m, name, p, q, r, color, n=10, r2=None):
    p, q = np.asarray(p, float), np.asarray(q, float)
    r2 = r if r2 is None else r2
    ax = (q - p) / np.linalg.norm(q - p)
    a = np.cross(ax, (0, 0, 1) if abs(ax[2]) < .9 else (1, 0, 0))
    a /= np.linalg.norm(a)
    b = np.cross(ax, a)
    v = [c + rr * (math.cos(t) * a + math.sin(t) * b) for c, rr in ((p, r), (q, r2)) for t in np.linspace(0, 2 * math.pi, n, False)]
    f = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)] + [tuple(range(n))[::-1], tuple(range(n, 2 * n))]
    m.add(name, 'platy', v, f, [[swatch(color)] * len(q) for q in f])


def lathe(m, name, mat, prof, c, axis, uvf, n=28):
    """Bryła obrotowa wokół osi `s` (axis 0) albo `y` (axis 1); profil: (wzdłuż osi, promień)."""
    v = []
    for a, r in prof:
        for i in range(n + 1):
            t = 2 * math.pi * i / n
            q = (a, r * math.cos(t), r * math.sin(t)) if axis == 0 else (r * math.cos(t), a, r * math.sin(t))
            v.append(tuple(c[k] + q[k] for k in range(3)))
    f = []
    for j in range(len(prof) - 1):
        for i in range(n):
            k = j * (n + 1) + i
            q = (k, k + 1, k + n + 2, k + n + 1)
            f.append(q if axis == 1 else q[::-1])
    m.add(name, mat, v, f, [[uvf(p // (n + 1), (p % (n + 1)) / n) for p in q] for q in f], flip=False)


def airfoil(t=.14, n=12):
    """Profil 0–1 od spływu wierzchem do natarcia i spodem z powrotem: (x, z)."""
    x = .5 * (1 - np.cos(np.linspace(0, math.pi, n + 1)))
    th = 5 * t * (.2969 * np.sqrt(x) - .126 * x - .3516 * x ** 2 + .2843 * x ** 3 - .1015 * x ** 4)
    camber = .10 * x * (1 - x) * (1 - .4 * x)
    up = [(a, c + h) for a, c, h in zip(x, camber, th)]
    dn = [(a, c - h) for a, c, h in zip(x, camber, th)]
    return up[::-1], dn


def slab(m, name, secs, cells, vertical=False, t=.14, closed=True, n=12, flip=1, cap='body'):
    """Płat z przekrojów `(s, y, z, cięciwa, zaklinowanie°)`; `cells` = (wierzch, spód) → funkcja UV."""
    up, dn = airfoil(t, n)
    for pts, uvf, top in ((up, cells[0], True), (dn, cells[1], False)):
        v, uvv = [], []
        for k, (s, y, z, c, inc) in enumerate(secs):
            a = math.radians(inc)
            for x, h in pts:
                ds, dh = c * (x * math.cos(a) + h * math.sin(a)), c * (h * math.cos(a) - x * math.sin(a))
                v.append((s + ds, y + dh, z) if vertical else (s + ds, y, z + dh))
                uvv.append(uvf(k, x * c))
        q = len(pts)
        f = [(i * q + j, i * q + j + 1, (i + 1) * q + j + 1, (i + 1) * q + j) for i in range(len(secs) - 1) for j in range(q - 1)]
        if flip < 0:
            f = [k[::-1] for k in f]
        m.add(name, 'platy', v, f, [[uvv[p] for p in k] for k in f])
    if closed:
        for k in (0, -1):
            s, y, z, c, inc = secs[k]
            a = math.radians(inc)
            pts = up + dn[1:-1]
            v = [((s + c * (x * math.cos(a) + h * math.sin(a))), y + (c * h if vertical else 0),
                  z + (0 if vertical else c * (h * math.cos(a) - x * math.sin(a)))) for x, h in pts]
            other = np.array(secs[k + 1 if k == 0 else k - 1][:3])
            m.add(name, 'platy', v, [tuple(range(len(v)))], [[swatch(cap)] * len(v)], False, face=lambda p: np.array(secs[k][:3]) - other)


def wing(m):
    half = SPAN / 2
    for sg, top, bot in ((1, 'wing_tl', 'wing_bl'), (-1, 'wing_tr', 'wing_br')):
        ys = [.0, 1.2, 3, 4.8, 6.62, 6.70, 8.4, 9.45, 9.72, half]
        cs = [CHORD] * 5 + [1.66] * 3 + [1.62, 1.36]
        secs = [(WING_S + max(0, 1.66 - c) * .85, sg * y, WING_Z + y * math.tan(math.radians(2)), c, 2.5) for y, c in zip(ys, cs)]
        slab(m, 'wing', secs, (lambda k, x, t=top: cell(t, ys[k], x), lambda k, x, b=bot: cell(b, ys[k], x)), flip=-sg, cap='red')
        # zastrzał: od pylonu podwozia do skrzydła
        y0, y1 = 1.75, 4.45
        z1 = WING_Z + y1 * math.tan(math.radians(2)) - .06
        a = [(4.97, sg * y0, -.02, .36, 0), (5.22, sg * y1, z1, .33, 0)]
        ln = math.dist(a[0][:3], a[1][:3])
        slab(m, 'wing', a, (lambda k, x: cell('strut', k * ln, x), lambda k, x: cell('strut', k * ln, .4 + x)), t=.24, n=8, flip=-sg)
        # prowadnice klap pod skrzydłem
        for y in (1.9, 4.2, 6.4):
            z = WING_Z + y * math.tan(math.radians(2)) - .10
            box(m, 'bits', (5.95, sg * y, z - .03), (.55, .035, .11), 'body')
        # światło lądowania na zastrzale
        lathe(m, 'bits', 'platy', [(-.10, .02), (-.08, .085), (.05, .09), (.09, .04)], (5.12, sg * 4.45, z1 - .03), 0, lambda j, i: swatch('metal'), 14)


def fairing(m):
    """Miękkie przejście z garbu na skrzydło: łuk od burty na wierzch płata."""
    for sg, top in ((1, 'wing_tl'), (-1, 'wing_tr')):
        v, u, nn = [], [], 7
        ss = np.linspace(4.52, 6.12, 9)
        for s in ss:
            e = math.sin(math.pi * np.clip((s - 4.52) / 1.6, 0, 1)) ** .5
            for t in np.linspace(0, 1, nn):
                y = .80 + .75 * t
                zw = WING_Z + y * math.tan(math.radians(2)) + CHORD * float(np.interp((s - WING_S) / CHORD, (0, .1, .3, .6, 1), (.0, .06, .095, .06, -.045)))
                zh = top_z(s, y) if y < 1.09 else zw
                v.append((s, sg * y, max(zw, zh) - .03 + .10 * e * (1 - t) ** 2 * (t > 0) + .028 * e * (1 - t)))
                u.append(cell(top, y, min(max(s - WING_S, 0), 1.7)))
        f = [(i * nn + j, i * nn + j + 1, (i + 1) * nn + j + 1, (i + 1) * nn + j) for i in range(8) for j in range(nn - 1)]
        m.add('wing', 'platy', v, f, [[u[p] for p in q] for q in f], face=lambda p: (0, 0, 1))


def tail(m):
    H = TAIL_HALF
    c = 1.28
    secs = [(TAIL_S, y, TAIL_Z, c, 0) for y in (H, 1.2, 0, -1.2, -H)]
    ys = [H - s[1] for s in secs]
    slab(m, 'tail', secs, (lambda k, x: cell('tail_t', ys[k], x), lambda k, x: cell('tail_b', ys[k], x)), t=.13, cap='red')
    z0, z1 = 1.06, 3.60
    for sg in (1, -1):
        zs = [z0, z0 + .03, z0 + .10, (z0 + z1) / 2, z1 - .10, z1 - .03, z1]
        cs = [1.27, 1.31, 1.32, 1.32, 1.32, 1.31, 1.27]
        s0 = 12.21 - 1.32
        secs = [(s0 + (1.32 - k) * .6, sg * H, z, k, 0) for z, k in zip(zs, cs)]
        slab(m, 'tail', secs, (lambda k, x: cell('fin_a', x, z1 - zs[k]), lambda k, x: cell('fin_b', x, z1 - zs[k])), vertical=True, t=.11, flip=1, cap='red')


def engine(m):
    for sg, name in ((1, 'L'), (-1, 'R')):
        c = (0, sg * ENG_Y, ENG_Z)
        prof = [(3.34, .20), (3.35, .27), (3.42, .33), (3.60, .375), (4.10, .40), (4.55, .39), (4.85, .345), (5.10, .27), (5.30, .16), (5.42, .0)]
        ln = [p[0] - 3.34 for p in prof]
        lathe(m, 'nacelle', 'platy', prof, c, 0, lambda j, i: cell('nac', ln[j] * 1.3, i * 1.9), 32)
        # pylon między gondolą a skrzydłem
        secs = [(4.00, sg * ENG_Y, ENG_Z + .05, 1.75, 0), (4.35, sg * ENG_Y, WING_Z + .12, 1.35, 0)]
        up, dn = airfoil(.40, 10)
        pts = up + dn[1:-1]
        v = [(a + k * x, sg * ENG_Y + k * h, z) for a, _, z, k, _ in secs for x, h in pts]
        q = len(pts)
        f = [(i, (i + 1) % q, q + (i + 1) % q, q + i) for i in range(q)]
        m.add('nacelle', 'platy', v, f, [[cell('gear', .3 + .02 * i, .3 + .2 * (p >= q)) for p in g] for i, g in enumerate(f)],
              face=lambda p: (p[0] - 4.9, (p[1] - sg * ENG_Y) * 6, 0))
        m.add('nacelle', 'platy', v[:q], [tuple(range(q))], [[swatch('body')] * q], False, face=lambda p: (0, 0, -1))
        # sierp wlotu pod kołpakiem: warga i ciemny otwór
        for r, ds, col in ((1.0, 0, 'body'), (.80, -.012, 'soot')):
            t = np.linspace(0, 2 * math.pi, 22, False)
            rim = [(3.335 + ds, sg * ENG_Y + .23 * r * math.cos(k), ENG_Z - .235 + (.085 * r) * math.sin(k) + .10 * (1 - math.cos(k) ** 2 * 1.0) * -.4 + .02) for k in t]
            back = [(3.60, y, z) for _, y, z in rim]
            n = len(rim)
            m.add('nacelle', 'platy', rim, [tuple(range(n))], [[swatch(col)] * n], False, face=lambda p: (-1, 0, 0))
            if col == 'body':
                g = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
                m.add('nacelle', 'platy', rim + back, g, [[swatch(col)] * 4] * n, face=lambda p: (0, p[1] - sg * ENG_Y, p[2] - ENG_Z + .235))
        # wydech pod skrzydłem: krótka szeroka rura
        tube(m, 'nacelle', (4.72, sg * ENG_Y, 1.86), (5.27, sg * (ENG_Y + .04), 1.72), .175, 'metal', 20, .165)
        d = np.array([.55, sg * .04, -.14]) / np.linalg.norm([.55, .04, .14])
        o = np.array([5.27, sg * (ENG_Y + .04), 1.72]) + d * .004
        a = np.cross(d, (0, 0, 1))
        a /= np.linalg.norm(a)
        b = np.cross(d, a)
        m.add('nacelle', 'platy', [o + .148 * (math.cos(k) * a + math.sin(k) * b) for k in np.linspace(0, 2 * math.pi, 20, False)], [tuple(range(20))],
              [[swatch('soot')] * 20], False, face=lambda p: d)
        # kołpak i łopaty; śmigło w locie to smuga (`dysk`)
        lathe(m, 'spinner_' + name, 'platy', [(2.80, .0), (2.82, .05), (2.90, .11), (3.04, .17), (3.20, .205), (3.32, .215), (3.33, .0)],
              c, 0, lambda j, i: swatch('dark'), 24)
        for k in range(3):
            a = 2 * math.pi * k / 3
            d = np.array([0, math.cos(a), math.sin(a)])
            e = np.array([0, -math.sin(a), math.cos(a)])
            v, f, u = [], [], []
            for r, ch, tw in ((.18, .13, 62), (.45, .20, 48), (.85, .22, 34), (1.15, .19, 27), (1.235, .16, 25), (PROP_R, .08, 24)):
                t = math.radians(tw)
                ax = np.array([-math.sin(t), 0, 0]) + math.cos(t) * e
                nn = np.cross(d, ax)
                for w, h in ((-.5, 0), (-.15, .06), (.5, 0), (-.15, -.06)):
                    v.append(np.array([PROP_S, sg * ENG_Y, ENG_Z]) + d * r + ax * ch * w + nn * ch * h)
            for i in range(5):
                for j in range(4):
                    f.append((i * 4 + j, i * 4 + (j + 1) % 4, i * 4 + 4 + (j + 1) % 4, i * 4 + 4 + j))
                    u.append([swatch('dark')] * 4)
            f.append((20, 21, 22, 23)), u.append([swatch('body')] * 4)
            m.add('blades_' + name, 'platy', v, f, u, flip=False)
        s = PROP_S
        m.add('dysk_' + name, 'smiglo', [(s, sg * ENG_Y + y * PROP_R * 1.02, ENG_Z + z * PROP_R * 1.02) for y, z in ((-1, -1), (1, -1), (1, 1), (-1, 1))],
              [(0, 1, 2, 3)], [[(0, 0), (1, 0), (1, 1), (0, 1)]], False)


def wheel(m, c, r, w):
    prof = [(-w / 2, r * .52), (-w / 2, r * .80), (-w * .40, r * .93), (-w * .2, r), (w * .2, r), (w * .40, r * .93), (w / 2, r * .80), (w / 2, r * .52)]
    lathe(m, 'gear', 'platy', prof, c, 1, lambda j, i: swatch('rubber'), 28)
    for sg in (1, -1):
        lathe(m, 'gear', 'platy', [(sg * w * .5, r * .54), (sg * w * .36, r * .44), (sg * w * .36, r * .20), (sg * w * .52, r * .16), (sg * w * .52, 0)][::sg], c, 1,
              lambda j, i: swatch('white'), 20)


def gear(m):
    for sg in (1, -1):
        # gondola: kropla pod końcem krótkiej płetwy
        st = [(4.60, .01, -.22), (4.66, .09, -.23), (4.78, .15, -.24), (4.95, .20, -.25), (5.20, .205, -.24), (5.50, .17, -.20), (5.80, .10, -.13), (6.12, .005, -.05)]
        n, v, f = 16, [], []
        for s, r, z in st:
            v += [(s, sg * 1.85 + r * math.cos(t), z + r * .98 * math.sin(t)) for t in np.linspace(0, 2 * math.pi, n, False)]
        for i in range(len(st) - 1):
            f += [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for j in range(n)]
        m.add('gear', 'platy', v, f, [[cell('gear', v[p][0] - 4.6, .5 + v[p][2]) for p in q] for q in f],
              face=lambda p: (0, p[1] - sg * 1.85, p[2] - np.interp(p[0], [k[0] for k in st], [k[2] for k in st])))
        secs = [(4.72, sg * 1.04, -.09, 1.18, 0), (4.74, sg * 1.75, -.12, 1.10, 0)]
        slab(m, 'gear', secs, (lambda k, x: cell('gear', k * .7, x), lambda k, x: cell('gear', k * .7 + 1.4, x)), t=.17, n=8, flip=-sg)
        tube(m, 'gear', (5.20, sg * 1.88, -.30), (5.38, sg * 1.93, -.60), .055, 'metal')
        tube(m, 'gear', (5.40, sg * 1.90, -.60), (5.40, sg * 2.10, -.60), .045, 'metal')
        wheel(m, (5.40, sg * 2.105, -.60), .37, .25)
    tube(m, 'gear', (.92, 0, -.02), (.98, 0, -.40), .055, 'body')
    for sg in (1, -1):
        box(m, 'gear', (1.0, sg * .13, -.47), (.09, .03, .26), 'body')
    box(m, 'gear', (.99, 0, -.35), (.10, .28, .05), 'body')
    wheel(m, (1.0, 0, -.56), .30, .19)


def patch(m, name, mat, quads, uv=None):
    for v in quads:
        m.add(name, mat, v, [tuple(range(len(v)))], [uv or [swatch('dark')] * len(v)], False)


WINDOWS = [(2.96, 1.02), (3.82, 1.02), (4.68, 1.02), (6.03, 1.02), (7.01, 1.02)]
WIN = (.35, .38)


def windows(m):
    """Szyby leżą 6 mm nad poszyciem; od środka świecą niebem (`okno`)."""
    a, b = WIN[0] / 2, WIN[1] / 2
    shape = [(math.copysign(1, math.cos(t)) * abs(math.cos(t)) ** .34 * a, math.copysign(1, math.sin(t)) * abs(math.sin(t)) ** .34 * b)
             for t in np.linspace(0, 2 * math.pi, 24, False)]
    for sg in (1, -1):
        for s, z in WINDOWS:
            pane = [(s + p, sg * (side_y(s + p, z + q) + .006), z + q) for p, q in shape]
            m.add('glass', 'szyba', pane, [tuple(range(24)) if sg < 0 else tuple(range(24))[::-1]], [[(.5, .5)] * 24], False)
            # wypukła ramka: rzuca cień i łapie błysk, więc szyba nie jest naklejką
            out, n = [(s + p * 1.16, sg * (side_y(s + p * 1.16, z + q * 1.16) + .002), z + q * 1.16) for p, q in shape], len(shape)
            lip = [(s + p * 1.10, sg * (side_y(s + p * 1.1, z + q * 1.1) + .016), z + q * 1.10) for p, q in shape]
            rim = [(s + p, sg * (side_y(s + p, z + q) + .005), z + q) for p, q in shape]
            m.add('frames', 'platy', out + lip + rim, [(r * n + i, r * n + (i + 1) % n, (r + 1) * n + (i + 1) % n, (r + 1) * n + i) for r in (0, 1) for i in range(n)],
                  [[swatch('metal' if r else 'body')] * 4 for r in (0, 1) for _ in range(n)], face=lambda p: (0, sg, 0))
            inner = [(s + p * .9, sg * (1.10 - .10 - .008), z + q * .9) for p, q in shape]
            m.add('okno', 'okno', inner, [tuple(range(24)) if sg > 0 else tuple(range(24))[::-1]], [[(.5, .5)] * 24], False)
        # duża szyba boczna z pionową szprosą i okno w drzwiach załogi
        for quad in ([(1.07, 1.37), (1.72, 1.35), (1.72, 1.88), (1.52, 1.72)], [(1.76, 1.35), (1.99, 1.34), (1.99, 1.97), (1.76, 1.90)],
                     [(2.14, 1.42), (2.46, 1.42), (2.46, 1.88), (2.14, 1.86)]):
            grid(m, quad, lambda s, z: (s, sg * (side_y(s, z) + .006), z), sg)
    # dwie tafle z przodu ze słupkiem w osi
    for k in (-1, 1):
        n = 8
        v, f = [], []
        for i in range(n + 1):
            for j in range(n + 1):
                y = .025 + ((.64 + .07 * j / n) - .025) * i / n
                s = (.93 + .07 * (y / .66) ** 2) * (1 - j / n) + 1.54 * j / n
                v.append((s - .004, k * y, top_z(s, y) + .006))
        for i in range(n):
            for j in range(n):
                q = i * (n + 1) + j
                f.append((q, q + n + 1, q + n + 2, q + 1))
        m.add('glass', 'szyba', v, f, [[(v[p][2] - 1.2, .5) for p in q] for q in f], face=lambda p: (-1, 0, 1))


def grid(m, quad, fn, sg, n=6):
    v, f = [], []
    A, B, C, D = (np.asarray(q, float) for q in quad)
    for i in range(n + 1):
        for j in range(n + 1):
            p, q = i / n, j / n
            s, z = (A * (1 - p) + B * p) * (1 - q) + (D * (1 - p) + C * p) * q
            v.append(fn(s, z))
    for i in range(n):
        for j in range(n):
            k = i * (n + 1) + j
            t = (k, k + 1, k + n + 2, k + n + 1)
            f.append(t if sg > 0 else t[::-1])
    m.add('glass', 'szyba', v, f, [[(.5, .5)] * 4] * len(f))


def small(m):
    """Anteny, rurka Pitota, wycieraczki, światła: drobiazgi, po których oko poznaje skalę."""
    slab(m, 'bits', [(2.6, 0, top_z(2.6, 0) - .02, .22, 0), (2.72, 0, top_z(2.6, 0) + .30, .10, 0)],
         (lambda k, x: swatch('body'), lambda k, x: swatch('body')), vertical=True, t=.10, n=5)
    for s in (2.3, 7.9, 9.3):
        tube(m, 'bits', (s, .12, top_z(s, .12) - .02), (s + .03, .12, top_z(s, .12) + .28), .014, 'dark', 6, .008)
    for sg in (1, -1):
        tube(m, 'bits', (.90, sg * side_y(.90, .55) - sg * .02, .55), (.55, sg * (side_y(.90, .55) + .05), .55), .014, 'metal', 8)
        tube(m, 'bits', (.96, sg * .15, top_z(.96, .15) + .02), (1.33, sg * .42, top_z(1.33, .42) + .025), .010, 'dark', 6)
        # lewe światło czerwone, prawe zielone
        lathe(m, 'bits', 'platy', [(-.10, .0), (-.07, .03), (.04, .035), (.08, .0)], (WING_S + .45, sg * (SPAN / 2 + .02), WING_Z + .345), 0,
              lambda j, i: swatch('red' if sg > 0 else 'green'), 10)


def build():
    m = Mesh()
    hull(m)
    cabin(m)
    wing(m)
    fairing(m)
    tail(m)
    engine(m)
    gear(m)
    windows(m)
    small(m)
    return m
