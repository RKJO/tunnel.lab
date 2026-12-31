"""Siatka hali z list w Pythonie: każdy płat (chart) ma swój prostokąt w atlasie światła, więc rozkład UV jest znany.

Układ jak w three.js: x, y w górę, z ku kamerze „Przód”, metry. Zamiana na układ Blendera dopiero w `to_blender`.
"""

import math

import numpy as np


def rot_y(deg):
    """Obrót jak three `rotation.y`: 0 = przód ku +Z, dodatni ku +X."""
    a = math.radians(deg)
    c, s = math.cos(a), math.sin(a)
    return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])


def srgb(h):
    """Hex → liniowe RGB."""
    v = np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)]) / 255
    return np.where(v <= 0.04045, v / 12.92, ((v + 0.055) / 1.055) ** 2.4)


NO_OCC = (0.0, 0.0, 0.0, 0.0)  # nic, co miałoby znikać


class Chart:
    def __init__(self, group, pos, uv, faces, color, density=1.0, uv0=None, smooth=False):
        self.group, self.pos, self.uv = group, np.asarray(pos, float), np.asarray(uv, float)
        self.uv = self.uv - self.uv.min(0)
        self.faces, self.color, self.density = faces, color, density
        self.uv0 = self.uv if uv0 is None else np.asarray(uv0, float)
        self.smooth = smooth
        self.size = self.uv.max(0)
        self.occ = NO_OCC


class Builder:
    def __init__(self):
        self.charts = []
        self.M, self.T = np.eye(3), np.zeros(3)
        self.occ = NO_OCC

    def thing(self, x=None, z=0, r=0, top=0, hangs=False):
        """Wszystko dodane po tym wywołaniu to jeden przedmiot: walec o środku (x, z), promieniu r, od podłogi do `top`
        (`hangs`: od `top` w górę). Gdy stanie między kamerą a tunelem, w aplikacji znika w całości. Bez argumentów: koniec."""
        self.occ = NO_OCC if x is None else (x, z, -r if hangs else r, top)
        return self

    def at(self, x=0, y=0, z=0, rot=0):
        self.M, self.T = rot_y(rot), np.array([x, y, z], float)
        return self

    def add(self, group, pos, uv, faces, color, **kw):
        pos = np.asarray(pos, float) @ self.M.T + self.T
        c = srgb(color) if isinstance(color, str) else np.asarray(color, float)
        self.charts.append(Chart(group, pos, uv, faces, c, **kw))
        self.charts[-1].occ = self.occ

    def quad(self, group, a, b, c, d, color, nu=1, nv=1, **kw):
        """Prostokąt a-b-c-d przeciwnie do zegara, patrząc od przodu; a-b to oś u, a-d oś v."""
        a, b, c, d = (np.asarray(p, float) for p in (a, b, c, d))
        w, h = np.linalg.norm(b - a), np.linalg.norm(d - a)
        pos, uv, faces = [], [], []
        for j in range(nv + 1):
            for i in range(nu + 1):
                s, t = i / nu, j / nv
                pos.append((a * (1 - s) + b * s) * (1 - t) + (d * (1 - s) + c * s) * t)
                uv.append((s * w, t * h))
        for j in range(nv):
            for i in range(nu):
                k = j * (nu + 1) + i
                faces.append((k, k + 1, k + nu + 2, k + nu + 1))
        self.add(group, pos, uv, faces, color, **kw)

    def box(self, group, cx, y0, cz, w, h, d, color, bevel=0.0, skip='', **kw):
        """Prostopadłościan: środek podstawy (cx, y0, cz), ścięte krawędzie pionowe i górne przy `bevel`."""
        b = bevel
        x0, x1, z0, z1, y1 = cx - w / 2, cx + w / 2, cz - d / 2, cz + d / 2, y0 + h
        Q = lambda *p: self.quad(group, *p, color, **kw)  # noqa: E731
        yt = y1 - b
        if 'f' not in skip:
            Q((x0 + b, y0, z1), (x1 - b, y0, z1), (x1 - b, yt, z1), (x0 + b, yt, z1))
        if 'k' not in skip:
            Q((x1 - b, y0, z0), (x0 + b, y0, z0), (x0 + b, yt, z0), (x1 - b, yt, z0))
        if 'r' not in skip:
            Q((x1, y0, z1 - b), (x1, y0, z0 + b), (x1, yt, z0 + b), (x1, yt, z1 - b))
        if 'l' not in skip:
            Q((x0, y0, z0 + b), (x0, y0, z1 - b), (x0, yt, z1 - b), (x0, yt, z0 + b))
        if 't' not in skip:
            Q((x0 + b, y1, z1 - b), (x1 - b, y1, z1 - b), (x1 - b, y1, z0 + b), (x0 + b, y1, z0 + b))
        if 'b' not in skip and y0 > 0.05:
            Q((x0 + b, y0, z0 + b), (x1 - b, y0, z0 + b), (x1 - b, y0, z1 - b), (x0 + b, y0, z1 - b))
        if b:
            Q((x0 + b, yt, z1), (x1 - b, yt, z1), (x1 - b, y1, z1 - b), (x0 + b, y1, z1 - b))
            Q((x1 - b, yt, z0), (x0 + b, yt, z0), (x0 + b, y1, z0 + b), (x1 - b, y1, z0 + b))
            Q((x1, yt, z1 - b), (x1, yt, z0 + b), (x1 - b, y1, z0 + b), (x1 - b, y1, z1 - b))
            Q((x0, yt, z0 + b), (x0, yt, z1 - b), (x0 + b, y1, z1 - b), (x0 + b, y1, z0 + b))
            Q((x1 - b, y0, z1), (x1, y0, z1 - b), (x1, yt, z1 - b), (x1 - b, yt, z1))
            Q((x0, y0, z1 - b), (x0 + b, y0, z1), (x0 + b, yt, z1), (x0, yt, z1 - b))
            Q((x1, y0, z0 + b), (x1 - b, y0, z0), (x1 - b, yt, z0), (x1, yt, z0 + b))
            Q((x0 + b, y0, z0), (x0, y0, z0 + b), (x0, yt, z0 + b), (x0 + b, yt, z0))
            # trójkąty w narożach fazy
            for X, sx in ((x0, 1), (x1, -1)):
                for Z, sz in ((z0, 1), (z1, -1)):
                    t = [(X + sx * b, yt, Z), (X, yt, Z + sz * b), (X + sx * b, y1, Z + sz * b)]
                    self.add(group, t, [(0, 0), (b, 0), (0, b)], [(0, 1, 2) if sx * sz > 0 else (2, 1, 0)], color, **kw)

    def lathe(self, group, profile, color, n=40, cx=0, cz=0, inside=False, a0=0.0, a1=360.0, **kw):
        """Bryła obrotowa z profilu (r, y) od dołu do góry; `inside` = widać ją od środka."""
        kw.setdefault('smooth', True)
        prof = np.asarray(profile, float)
        ln = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(prof, axis=0), axis=1))])
        rm = max(prof[:, 0].max(), 1e-4)
        t0, t1 = math.radians(a0), math.radians(a1)
        pos, uv, faces = [], [], []
        for j, (r, y) in enumerate(prof):
            for i in range(n + 1):
                a = t0 + (t1 - t0) * i / n
                pos.append((cx + r * math.cos(a), y, cz + r * math.sin(a)))
                uv.append((rm * (t1 - t0) * i / n, ln[j]))
        for j in range(len(prof) - 1):
            for i in range(n):
                k = j * (n + 1) + i
                f = (k + 1, k, k + n + 1, k + n + 2)  # na zewnątrz
                faces.append(f[::-1] if inside else f)
        self.add(group, pos, uv, faces, color, **kw)

    def disc(self, group, r, y, color, n=40, cx=0, cz=0, r0=0.0, down=False, plan=None, **kw):
        """Koło albo pierścień; bez `r0` jako wachlarz."""
        pos, uv, faces = [], [], []
        ring = [2 * math.pi * i / n for i in range(n)]
        if r0:
            for rr in (r0, r):
                pos += [(cx + rr * math.cos(a), y, cz + rr * math.sin(a)) for a in ring]
            faces = [(i, n + i, n + (i + 1) % n, (i + 1) % n) for i in range(n)]
        else:
            pos = [(cx + r * math.cos(a), y, cz + r * math.sin(a)) for a in ring]
            faces = [tuple(range(n))]
        faces = faces if down else [f[::-1] for f in faces]
        uv = [(p[0], p[2]) for p in pos]
        self.add(group, pos, uv, faces, color, **kw)

    def tube(self, group, p, q, r, color, n=8, caps=False, **kw):
        p, q = np.asarray(p, float), np.asarray(q, float)
        ax = q - p
        L = np.linalg.norm(ax)
        ax = ax / L
        side = np.cross(ax, (0, 1, 0) if abs(ax[1]) < 0.9 else (1, 0, 0))
        side /= np.linalg.norm(side)
        up = np.cross(ax, side)
        pos, uv = [], []
        for e, c in ((0, p), (L, q)):
            for i in range(n + 1):
                a = 2 * math.pi * i / n
                pos.append(c + r * (side * math.cos(a) + up * math.sin(a)))
                uv.append((r * a, e))
        faces = [(i, i + 1, n + 2 + i, n + 1 + i) for i in range(n)]
        self.add(group, pos, uv, faces, color, smooth=True, **kw)
        if caps:
            for c, s in ((p, -1), (q, 1)):
                ps = [c + r * (side * math.cos(2 * math.pi * i / n) + up * math.sin(2 * math.pi * i / n)) for i in range(n)]
                f = tuple(range(n))
                self.add(group, ps, [(r * math.cos(2 * math.pi * i / n), r * math.sin(2 * math.pi * i / n)) for i in range(n)],
                         [f if s > 0 else f[::-1]], color, **kw)

    def ball(self, group, c, r, color, n=14, m=9, squash=1.0, **kw):
        c = np.asarray(c, float)
        prof = [(max(r * math.sin(math.pi * j / m), 1e-4), -r * squash * math.cos(math.pi * j / m)) for j in range(m + 1)]
        M, T = self.M, self.T
        self.T = T + M @ c
        self.lathe(group, prof, color, n=n, **kw)
        self.M, self.T = M, T

    def loft(self, group, rings, color, caps='t', **kw):
        """Bryła z obrysów: `rings` to kolejne pierścienie (x, y, z) od dołu do góry, każdy o tej samej liczbie punktów,
        w kierunku rosnącego kąta (cos → x, sin → z). `caps`: 't' góra, 'b' dół."""
        kw.setdefault('smooth', True)
        rings = np.asarray(rings, float)
        m, n = rings.shape[:2]
        ring = np.concatenate([rings, rings[:, :1]], 1)
        s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(ring, axis=1), axis=2).max(0))])
        h = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(rings, axis=0), axis=2).mean(1))])
        uv = [(s[i], h[j]) for j in range(m) for i in range(n + 1)]
        faces = [(k + 1, k, k + n + 1, k + n + 2) for j in range(m - 1) for i in range(n) for k in (j * (n + 1) + i,)]
        self.add(group, ring.reshape(-1, 3), uv, faces, color, **kw)
        for c, r in (('b', rings[0]), ('t', rings[-1])):
            if c in caps:
                f = tuple(range(n))
                self.add(group, r, r[:, (0, 2)], [f[::-1] if c == 't' else f], color, **kw)

    def slab(self, group, pts, y0, y1, color, bevel=0.0, **kw):
        """Płyta o obrysie `pts` [(x, z)…] w kierunku rosnącego kąta; `bevel` ścina górną krawędź."""
        p = np.asarray(pts, float)
        c = p.mean(0)
        k = 1 - bevel / np.linalg.norm(p - c, axis=1).min() if bevel else 1
        at = lambda q, y: [(x, y, z) for x, z in q]  # noqa: E731
        rings = [at(p, y0), at(p, y1 - bevel)] + ([at(c + (p - c) * k, y1)] if bevel else [])
        self.loft(group, rings, color, smooth=False, **kw)

    def ribbon(self, group, pts, width, normal, color, **kw):
        """Płaska wstęga szerokości `width` wzdłuż łamanej, leżąca przodem ku `normal`."""
        p, n = np.asarray(pts, float), np.asarray(normal, float)
        d = np.gradient(p, axis=0)
        s = np.cross(n, d)
        s *= width / 2 / np.linalg.norm(s, axis=1)[:, None]
        ln = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))])
        m = len(p)
        self.add(group, np.vstack([p - s, p + s]), [(t, 0) for t in ln] + [(t, width) for t in ln],
                 [(i, i + 1, m + i + 1, m + i) for i in range(m - 1)], color, **kw)

    def curtain(self, group, path0, path1, y0, y1, depth, pitch, color, rnd, gaps=(), nv=6, **kw):
        """Kotara między dwoma punktami (x, z): fałdy o losowej szerokości, wzór wzdłuż łuku; przód po prawej stronie ruchu."""
        p, q = np.asarray(path0, float), np.asarray(path1, float)
        L = np.linalg.norm(q - p)
        d = (q - p) / L
        n = np.array([-d[1], d[0]])
        s, pts = 0.0, []
        while s < L:
            w = rnd.uniform(*pitch)
            amp = depth * rnd.uniform(0.7, 1.1)
            skew = rnd.uniform(0.35, 0.65)
            for k in range(6):
                t = k / 6
                u = (t / skew / 2) if t < skew else 0.5 + (t - skew) / (1 - skew) / 2
                pts.append((s + w * t, amp * math.sin(math.pi * u) ** 1.4))
            s += w
        pts = [(a, b) for a, b in pts if a <= L] + [(L, 0)]
        sway = [rnd.uniform(-0.02, 0.02) for _ in pts]
        xy = np.array([p + d * a + n * b for a, b in pts])
        ln = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(xy, axis=0), axis=1))])
        pos, uv, faces = [], [], []
        m = len(pts)
        for j in range(nv + 1):
            t = j / nv
            for i, (a, b) in enumerate(pts):
                g = 1.0 - 0.45 * t  # u góry marszczenie płytsze
                e = p + d * (a + sway[i] * (1 - t)) + n * b * g
                pos.append((e[0], y0 + (y1 - y0) * t, e[1]))
                uv.append((ln[i], (y1 - y0) * t))
        for j in range(nv):
            for i in range(m - 1):
                k = j * m + i
                faces.append((k, k + 1, k + m + 1, k + m))
        self.add(group, pos, uv, faces, color, smooth=True, **kw)


def pack(charts, size, margin=3, start=80.0):
    """Półkowe pakowanie płatów w kwadrat `size` px; zwraca px/m i zapisuje `uv1` (0–1) w płatach."""
    def attempt(d):
        items = []
        for c in charts:
            w, h = c.size * d * c.density
            turn = h > w
            if turn:
                w, h = h, w
            items.append((max(2, math.ceil(h)) + 2 * margin, max(2, math.ceil(w)) + 2 * margin, turn, c))
        items.sort(key=lambda t: (-t[0], -t[1]))
        x = y = shelf = 0
        out = []
        for h, w, turn, c in items:
            if w > size:
                return None
            if x + w > size:
                x, y, shelf = 0, y + shelf, 0
            if y + h > size:
                return None
            out.append((c, x + margin, y + margin, turn))
            x += w
            shelf = max(shelf, h)
        return out

    lo, hi = 1.0, start * 4
    for _ in range(24):
        mid = (lo + hi) / 2
        lo, hi = (mid, hi) if attempt(mid) else (lo, mid)
    for c, x, y, turn in attempt(lo):
        uv = c.uv * lo * c.density
        if turn:
            uv = uv[:, ::-1]
        c.uv1 = (uv + (x, y) + 0.5) / size
    return lo


def merge(charts):
    """Płaty jednej grupy → jedna siatka: pozycje, trójkąty/czworokąty, uv0, uv1, kolor, gładkość."""
    pos, uv0, uv1, col, faces, smooth = [], [], [], [], [], []
    k = 0
    for c in charts:
        pos.append(c.pos)
        uv0.append(c.uv0)
        uv1.append(getattr(c, 'uv1', c.uv0))
        col.append(c.color if np.ndim(c.color) == 2 else np.tile(c.color, (len(c.pos), 1)))
        faces += [tuple(i + k for i in f) for f in c.faces]
        smooth += [c.smooth] * len(c.faces)
        k += len(c.pos)
    return np.vstack(pos), faces, np.vstack(uv0), np.vstack(uv1), np.vstack(col), smooth


def occ_uv(occ):
    """(x, z, r, top) w metrach → dwie pary 0–1 do zapisania jako uv2 i uv3 (zakres ±32 m i ±8 m, `occlusion.js`)."""
    o = np.asarray(occ, float)
    return o[..., :2] / 64 + .5, o[..., 2:] / 16 + .5


def occ_of(charts):
    return np.vstack([np.tile(c.occ, (len(c.pos), 1)) for c in charts])


def to_blender(p):
    p = np.asarray(p, float)
    return np.stack([p[..., 0], -p[..., 2], p[..., 1]], -1)
