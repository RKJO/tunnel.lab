"""Drugi kask, w typie Sky Helmets Fujin: `python3 tools/avatars/helmet_sky.py public/models/helmet-sky.glb`

Bryła z liczb, bez generatora i bez znaków producenta (numpy). Układ: metry, przód +Z, góra +Y, zero w środku skorupy.
Skorupa powstaje z profilu przodu, tyłu i boku. Szybka, dolny pas, zawias i szczeliny to pola wycięte z tej samej
powierzchni dokładnie po obrysie i wysunięte albo wsunięte o parę milimetrów, więc krawędzie są gładkie.
"""
import json
import struct
import sys

import numpy as np

# ---- profil w cm: przód (z, y), tył (z, y), bok (połowa szerokości, y), od czubka do dolnej krawędzi ----
FRONT = [(-1.6, 11.8), (2.0, 11.3), (5.2, 9.8), (7.9, 7.2), (9.9, 4.1), (11.4, .7), (12.6, -2.8), (13.3, -6.0), (13.2, -8.4), (12.3, -10.2), (10.6, -11.2)]
BACK = [(-1.6, 11.8), (-5.2, 11.3), (-8.4, 9.7), (-10.8, 7.2), (-12.5, 4.1), (-13.4, .7), (-13.5, -2.5), (-13.0, -5.4), (-12.3, -7.4), (-11.5, -8.7), (-10.5, -9.3)]
SIDE = [(0, 11.8), (3.9, 11.2), (7.0, 9.6), (9.3, 7.1), (10.7, 4.0), (11.2, .7), (11.1, -2.7), (10.6, -5.8), (9.9, -7.9), (9.1, -9.4), (8.1, -10.1)]
N_ANG, N_ROW = 88, 40


def spline(pts, t):
    """Catmull-Rom przez punkty profilu."""
    p = np.array(pts, float)
    p = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    k = np.minimum(t.astype(int), len(pts) - 2)
    f = (t - k)[:, None]
    a, b, c, d = p[k], p[k + 1], p[k + 2], p[k + 3]
    return .5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f ** 2 + (3 * b - a - 3 * c + d) * f ** 3)


def surface(ang, t):
    """Punkt skorupy: kąt od przodu, t = 0 czubek … 10 krawędź."""
    f, b, s = spline(FRONT, t), spline(BACK, t), spline(SIDE, t)
    # Przy czubku profile schodzą się w punkt poziomo; wygładzenie jak dla czaszy.
    c, si = np.cos(ang), np.sin(ang)
    n = 2.25                                   # przekrój trochę pełniejszy niż elipsa
    k = (abs(c) ** n + abs(si) ** n) ** (-1 / n)
    c, si = c * k, si * k
    mid = (f[:, 0] + b[:, 0]) / 2
    z = mid + (f[:, 0] - b[:, 0]) / 2 * c
    w = np.clip(abs(c), 0, 1) ** 2
    y = s[:, 1] * (1 - w) + np.where(c > 0, f[:, 1], b[:, 1]) * w
    return np.c_[s[:, 0] * si, y, z]


def normals(ang, t):
    e = 1e-3
    t = np.clip(t, .02, 9.98)
    du = surface(ang + e, t) - surface(ang - e, t)
    dt = surface(ang, t + e) - surface(ang, t - e)
    n = np.cross(dt, du)
    return n / np.linalg.norm(n, axis=1, keepdims=True)


# ---- pola na powierzchni: odległość od obrysu w cm, ujemna w środku ----
def smooth_min(a, b, k):
    h = np.clip(.5 + .5 * (b - a) / k, 0, 1)
    return b * (1 - h) + a * h - k * h * (1 - h)


HINGE = np.array([-3.6, 1.6])                  # (z, y) w widoku z boku


def visor_field(p, _):
    x, y, z = p.T
    brow = y - (9.0 - .85 * (6.2 - z) * .75)    # górna krawędź opada od czoła do zawiasu
    chin = (-5.75 + .36 * (12.6 - z)) - y       # dolna wznosi się ku zawiasowi
    face = -smooth_min(-np.maximum(brow, chin), z - HINGE[0], 1.5)
    ear = np.hypot(z - HINGE[0], y - HINGE[1]) - 3.0
    return smooth_min(face, ear, 1.2)


def band_field(p, _):
    x, y, z = p.T
    return y - (-6.05 + .36 * (12.6 - np.maximum(z, -2)) - .16 * np.maximum(-2 - z, 0))


def hinge_field(p, _):
    x, y, z = p.T
    return np.hypot(z - HINGE[0], y - HINGE[1]) - 1.9


def slot_field(p, _):
    x, y, z = p.T
    d = np.full(len(p), 9.)
    for cy, half in ((-7.7, 1.15), (-9.0, .95)):
        d = np.minimum(d, np.hypot(np.maximum(abs(abs(x) - 2.5) - half, 0), y - cy) - .27)
    return np.where(z > 5, d, 9.)


# ---- siatka parametrów i dokładne cięcie po obrysie ----
# Gęściej tam, gdzie są małe szczeliny w szczęce: rzędy 7–9,6 i kąty do 24° od przodu.
rows = np.union1d(np.linspace(0, 10, N_ROW + 1), np.linspace(7, 9.6, 17))
ang = np.union1d(np.linspace(-np.pi, np.pi, N_ANG + 1), np.linspace(-.42, .42, 29))
rows, ang = (v[np.r_[True, np.diff(v) > 1e-3]] for v in (rows, ang))
N_ROW, N_ANG = len(rows) - 1, len(ang) - 1
A, T = np.meshgrid(ang, np.maximum(rows, .02))
UV = np.c_[A.ravel(), T.ravel()]
i = np.arange(N_ROW)[:, None] * (N_ANG + 1) + np.arange(N_ANG)
q = np.stack([i, i + N_ANG + 1, i + N_ANG + 2, i + 1], -1).reshape(-1, 4)
TRI = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])


def split(tris, uv, field):
    """Dzieli siatkę na część w polu i poza nim; zwraca też odcinki obrysu (wnętrze po lewej)."""
    d = field(surface(*uv.T), uv)
    d[abs(d) < 1e-4] = 1e-4
    uv, new, ins, outs, rim = list(map(tuple, uv)), {}, [], [], []

    def cut(a, b):
        k = (min(a, b), max(a, b))
        if k not in new:
            lo, hi = np.array(uv[a]), np.array(uv[b])
            da = d[a]
            for _ in range(18):                  # połowienie: punkt leży na obrysie, nie na cięciwie
                m = (lo + hi) / 2
                dm = field(surface(m[:1], m[1:]), None)[0]
                if (dm < 0) == (da < 0):
                    lo = m
                else:
                    hi = m
            new[k] = len(uv)
            uv.append(tuple((lo + hi) / 2))
        return new[k]
    for t in tris:
        t = [int(v) for v in t]
        s = [d[v] < 0 for v in t]
        if all(s) or not any(s):
            (ins if s[0] else outs).append(t)
            continue
        k = next(k for k in range(3) if s[k] != s[k - 1] and s[k] != s[(k + 1) % 3])
        a, b, c = t[k], t[(k + 1) % 3], t[(k + 2) % 3]
        ab, ac = cut(a, b), cut(a, c)
        one, two = [[a, ab, ac]], [[ab, b, c], [ab, c, ac]]
        (ins if d[a] < 0 else outs).extend(one)
        (outs if d[a] < 0 else ins).extend(two)
        rim.append((ab, ac) if d[a] < 0 else (ac, ab))
    return np.array(ins), np.array(outs), np.array(uv), np.array(rim)


# ---- części ----
parts = {}


def add(mat, p, n, tris):
    parts.setdefault(mat, []).append((np.asarray(p, float), np.asarray(n, float), np.asarray(tris, int)))


def sheet(mat, tris, uv, lift=0.):
    used, idx = np.unique(tris, return_inverse=True)
    u = uv[used]
    n = normals(*u.T)
    add(mat, surface(*u.T) + n * lift, n, idx.reshape(-1, 3))


def wall(mat, rim, uv, top, low, bevel=.0):
    """Ścianka wzdłuż obrysu od wysokości `top` do `low`, normalna na zewnątrz pola; `bevel` odsuwa jej dół (faza)."""
    a, b = uv[rim[:, 0]], uv[rim[:, 1]]
    pa, pb, na, nb = surface(*a.T), surface(*b.T), normals(*a.T), normals(*b.T)
    out = np.cross(pb - pa, na + nb)
    out /= np.linalg.norm(out, axis=1, keepdims=True) + 1e-12
    # normalna wspólna w wierzchołku, żeby ścianka nie była fasetowana
    acc = np.zeros((len(uv), 3))
    np.add.at(acc, rim[:, 0], out)
    np.add.at(acc, rim[:, 1], out)
    acc /= np.linalg.norm(acc, axis=1, keepdims=True) + 1e-12
    oa, ob = acc[rim[:, 0]], acc[rim[:, 1]]
    p = np.concatenate([pa + na * top, pb + nb * top, pb + nb * low + ob * bevel, pa + na * low + oa * bevel])
    slope = np.array([abs(top - low), bevel]) / np.hypot(top - low, bevel)
    sign = 1 if top > low else -1
    nn = lambda o, n: (o * slope[0] * sign + n * slope[1])
    m, k = len(rim), np.arange(len(rim))
    f = np.concatenate([np.c_[k, k + m, k + 2 * m], np.c_[k, k + 2 * m, k + 3 * m]])
    if sign < 0:
        f = f[:, ::-1]
    add(mat, p, np.concatenate([nn(oa, na), nn(ob, nb), nn(ob, nb), nn(oa, na)]), f[:, ::-1])


SHELL, VISOR, TRIM, CLOTH = 'helmet-sky-shell', 'visor', 'helmet-sky-trim', 'helmet-liner'
visor, rest, uv, rim_v = split(TRI, UV, visor_field)
band, crown, uv, rim_b = split(rest, uv, band_field)
slots, band, uv, rim_s = split(band, uv, slot_field)
ear, visor, uv, rim_h = split(visor, uv, hinge_field)
EDGE = .05
sheet(SHELL, crown, uv)
sheet(SHELL, band, uv, .1)                      # dolny pas wystaje 1 mm nad skorupę
wall(TRIM, rim_b, uv, .1, -.02, EDGE)
sheet(VISOR, visor, uv, .22)                    # szybka leży na skorupie
wall(TRIM, rim_v, uv, .22, -.1, EDGE)
sheet(TRIM, ear, uv, .42)
wall(TRIM, rim_h, uv, .42, .2, .1)
sheet(TRIM, slots, uv, -.45)
wall(TRIM, rim_s, uv, -.45, .1)

# Kołnierz z tkaniny: od dolnej krawędzi w dół, pod spód i do środka. Zamyka też widok do wnętrza.
ring = np.linspace(-np.pi, np.pi, 73)
edge = surface(ring, np.full(73, 10.))
c0 = edge[:-1].mean(0)
loops = []
for scale, drop in ((.985, -.5), (.97, .6), (.93, 1.5), (.85, 2.0), (.74, 1.9), (.66, 1.2), (.62, -1.0), (.60, -6.0)):
    back = np.clip(-np.cos(ring), 0, 1)[:, None]  # z tyłu kołnierz schodzi niżej, przy brodzie prawie go nie widać
    r = c0 + (edge - c0) * [scale, 1, scale]
    r[:, 1:2] -= drop * (.45 + .75 * back) if drop > 0 else drop
    loops.append(r)
L = np.stack(loops)
du, dv = np.gradient(L, axis=1), np.gradient(L, axis=0)
du[:, 0] = du[:, -1] = L[:, 1] - L[:, -2]
nl = np.cross(dv, du)
nl /= np.linalg.norm(nl, axis=-1, keepdims=True)
m = np.arange(len(loops) - 1)[:, None] * 73 + np.arange(72)
add(CLOTH, L.reshape(-1, 3), nl.reshape(-1, 3),
    np.concatenate([np.stack([m, m + 73, m + 74], -1).reshape(-1, 3), np.stack([m, m + 74, m + 1], -1).reshape(-1, 3)]))

# ---- zapis ----
MATS = {
    SHELL: {'pbrMetallicRoughness': {'baseColorFactor': [.014, .014, .016, 1], 'metallicFactor': 0, 'roughnessFactor': .38},
            'extensions': {'KHR_materials_clearcoat': {'clearcoatFactor': .6, 'clearcoatRoughnessFactor': .18}}},
    VISOR: {'pbrMetallicRoughness': {'baseColorFactor': [.13, .14, .16, 1], 'metallicFactor': 1, 'roughnessFactor': .06}},
    TRIM: {'pbrMetallicRoughness': {'baseColorFactor': [.01, .01, .011, 1], 'metallicFactor': 0, 'roughnessFactor': .95}},
    CLOTH: {'pbrMetallicRoughness': {'baseColorFactor': [.008, .008, .009, 1], 'metallicFactor': 0, 'roughnessFactor': .95}},
}
blob, views, accs, prims, total = bytearray(), [], [], [], 0


def put(a, comp, kind, target, **extra):
    blob.extend(b'\0' * (-len(blob) % 4))
    views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': a.nbytes, 'target': target})
    accs.append({'bufferView': len(views) - 1, 'componentType': comp, 'count': len(a) if kind != 'SCALAR' else a.size, 'type': kind, **extra})
    blob.extend(a.tobytes())
    return len(accs) - 1


for mi, name in enumerate(MATS):
    base, P, N, F = 0, [], [], []
    for p, n, f in parts[name]:
        fn = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]])
        wrong = (fn * n[f].sum(1)).sum(1) < 0
        f = np.where(wrong[:, None], f[:, ::-1], f)
        P.append(p), N.append(n), F.append(f + base)
        base += len(p)
    P, N, F = np.concatenate(P) / 100, np.concatenate(N), np.concatenate(F)
    N /= np.linalg.norm(N, axis=1, keepdims=True)
    assert np.isfinite(P).all() and np.isfinite(N).all() and len(P) < 65536
    P, N = P.astype(np.float32), N.astype(np.float32)
    total += len(F)
    print(f'  {name}: {len(F)} trójkątów')
    prims.append({'attributes': {'POSITION': put(P, 5126, 'VEC3', 34962, min=P.min(0).tolist(), max=P.max(0).tolist()),
                                 'NORMAL': put(N, 5126, 'VEC3', 34962)},
                  'indices': put(F.astype(np.uint16).ravel(), 5123, 'SCALAR', 34963), 'material': mi})
blob += b'\0' * (-len(blob) % 4)
G = {'asset': {'version': '2.0'}, 'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': [{'mesh': 0, 'name': 'helmet-sky'}],
     'meshes': [{'primitives': prims}], 'materials': [{'name': k, 'doubleSided': True, **v} for k, v in MATS.items()],
     'extensionsUsed': ['KHR_materials_clearcoat'], 'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': len(blob)}]}
js = json.dumps(G, separators=(',', ':')).encode()
js += b' ' * (-len(js) % 4)
with open(sys.argv[1], 'wb') as f:
    f.write(struct.pack('<4sII', b'glTF', 2, 28 + len(js) + len(blob)) + struct.pack('<I4s', len(js), b'JSON') + js
            + struct.pack('<I4s', len(blob), b'BIN\0') + blob)
print(f'{sys.argv[1]}: {total} trójkątów, {(28 + len(js) + len(blob)) / 1e6:.2f} MB')
