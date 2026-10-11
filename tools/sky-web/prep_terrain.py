"""Dane terenu Podhala dla przeglądarki (three.js): siatka RTIN z progiem zależnym od odległości od osi zrzutu,
tekstury near/mid/far (WebP) i opis terrain.json. Wynik: public/sky/podhale/.
Wejście (poza gitem, tools/blender-scenery): terrain.npy + meta.json (DEM), ortho.jpg + ortho.json (GUGiK).
Satelita: Sentinel-2 cloudless 2017 (EOX, CC BY 4.0) pobierany z WMTS do cache tiles2017/ i składany w sat2017.jpg.
Sat. z 2018 (sat.jpg) jest NIEKOMERCYJNY — używany tylko z flagą --allow-2018 (prototyp lokalny).

Uruchamiać: python3 -I tools/sky-web/prep_terrain.py   (--no-download = tylko cache kafli, --tiles-only = pobierz i skończ)

Układ świata (metry, three.js): X = wschód, Y = góra (0 = poziom morza), Z = południe; początek na osi zrzutu.
Z Blendera (scene.py): x = Xb, y = wysokość, z = -(Yb + 10000), gdzie Xb = (lon-LON_C)*M_LON, Yb = (lat-LAT_C)*M_LAT.
"""
import argparse, io, json, math, os, sys, time, urllib.request
import numpy as np
from PIL import Image, ImageDraw

Image.MAX_IMAGE_PIXELS = None
HERE = os.path.dirname(os.path.abspath(__file__))
BL = os.path.normpath(os.path.join(HERE, '..', 'blender-scenery'))
OUT = os.path.normpath(os.path.join(HERE, '..', '..', 'public', 'sky', 'podhale'))
DBG = os.path.join(HERE, 'debug')
TILES = os.path.join(BL, 'tiles2017')

# --- stałe sceny (scene.py) ---
LAT_C, LON_C = 49.4625, 20.0375           # lotnisko Nowy Targ
M_LAT = 111320.0
M_LON = 111320.0 * math.cos(math.radians(LAT_C))
FLYER_Y = -10000.0                         # Yb osi zrzutu (10 km na południe od lotniska)
LAYER, ZOOM = 's2cloudless-2017_3857', 14
SAT_W, SAT_H = 9216, 10368                 # sat2017.jpg: ~6,3 m/px (natywne z14 ≈ 6,2 m/px na tej szerokości)
GRID = 2049                                # 2^11 + 1
FLOOR_M = 1500.0                           # poniżej tej odległości dozwolony błąd jest stały
TARGETS = {'full': 190_000, 'lite': 60_000, 'soft': 18_000}

meta = json.load(open(os.path.join(BL, 'meta.json')))
LAT0, LAT1, LON0, LON1 = meta['lat0'], meta['lat1'], meta['lon0'], meta['lon1']
to_x = lambda lon: (lon - LON_C) * M_LON
to_z = lambda lat: -((lat - LAT_C) * M_LAT - FLYER_Y)
T0 = time.time()
def log(*a): print(f'[{time.time() - T0:6.1f}s]', *a, flush=True)

# ============================================================ 1. satelita 2017 (WMTS EOX → cache → sat2017.jpg)
N = 2 ** ZOOM
tx = lambda lon: (np.asarray(lon, float) + 180) / 360 * N
def ty(lat):
    r = np.radians(np.asarray(lat, float))
    return (1 - np.log(np.tan(r) + 1 / np.cos(r)) / math.pi) / 2 * N
TX0, TX1 = int(tx(LON0)), int(tx(LON1))
TY0, TY1 = int(ty(LAT1)), int(ty(LAT0))

def fetch_tiles(no_download):
    """Sekwencyjnie, z cache na dysku i ponowieniem. Zwraca (liczba kafli, ile pobrano)."""
    os.makedirs(TILES, exist_ok=True)
    jobs = [(x, y) for x in range(TX0, TX1 + 1) for y in range(TY0, TY1 + 1)]
    got = 0
    for i, (x, y) in enumerate(jobs):
        p = os.path.join(TILES, f'{ZOOM}_{x}_{y}.jpg')
        if os.path.exists(p) and os.path.getsize(p) > 0:
            continue
        if no_download:
            sys.exit(f'brak kafla {x},{y} w cache (--no-download)')
        url = f'https://tiles.maps.eox.at/wmts/1.0.0/{LAYER}/default/g/{ZOOM}/{y}/{x}.jpg'
        req = urllib.request.Request(url, headers={'User-Agent': 'tunnel.lab-scenery-test'})
        for attempt in range(5):
            try:
                with urllib.request.urlopen(req, timeout=30) as r:
                    data = r.read()
                Image.open(io.BytesIO(data)).verify()
                break
            except Exception as e:
                err = e
                time.sleep(2 ** attempt)
        else:
            sys.exit(f'kafel {x},{y} nie pobrany po 5 próbach: {err}')
        with open(p + '.tmp', 'wb') as f: f.write(data)
        os.replace(p + '.tmp', p)
        got += 1
        time.sleep(0.05)
        if got % 100 == 0: log(f'pobrano {got} kafli (przejrzano {i + 1}/{len(jobs)})')
    return len(jobs), got

def build_sat2017(path):
    """Mozaika kafli → ramka równoodległa (jak prep.py, ale z interpolacją): poziomo liniowo, pionowo wiersz po wierszu."""
    ntx, nty = TX1 - TX0 + 1, TY1 - TY0 + 1
    mosaic = np.empty((nty * 256, ntx * 256, 3), np.uint8)
    for x in range(TX0, TX1 + 1):
        for y in range(TY0, TY1 + 1):
            im = Image.open(os.path.join(TILES, f'{ZOOM}_{x}_{y}.jpg')).convert('RGB')
            mosaic[(y - TY0) * 256:(y - TY0 + 1) * 256, (x - TX0) * 256:(x - TX0 + 1) * 256] = np.asarray(im)
    hm = mosaic.shape[0]
    box = (float(tx(LON0) * 256 - TX0 * 256), 0.0, float(tx(LON1) * 256 - TX0 * 256), float(hm))
    wide = np.asarray(Image.fromarray(mosaic).resize((SAT_W, hm), Image.BICUBIC, box=box))
    del mosaic
    lat = LAT1 - (np.arange(SAT_H) + 0.5) * (LAT1 - LAT0) / SAT_H
    r = np.clip(ty(lat) * 256 - TY0 * 256 - 0.5, 0, hm - 1.001)
    r0 = r.astype(int); f = (r - r0).astype(np.float32)
    out = np.empty((SAT_H, SAT_W, 3), np.uint8)
    for s in range(0, SAT_H, 512):
        sl = slice(s, s + 512); ff = f[sl, None, None]
        out[sl] = (wide[r0[sl]] * (1 - ff) + wide[r0[sl] + 1] * ff + 0.5).astype(np.uint8)
    Image.fromarray(out).save(path, quality=92)

# ============================================================ 2. DEM i siatka (2^k+1)²
dem = np.load(os.path.join(BL, 'terrain.npy')).astype(np.float32)
D_ROWS, D_COLS = dem.shape
DLAT, DLON = (LAT1 - LAT0) / D_ROWS, (LON1 - LON0) / D_COLS

def dem_at(lat, lon):
    """Dwuliniowo; piksele DEM to komórki (środek w +0,5), ramka = krawędzie komórek."""
    fi = np.clip((LAT1 - np.asarray(lat)) / DLAT - 0.5, 0, D_ROWS - 1.001)
    fj = np.clip((np.asarray(lon) - LON0) / DLON - 0.5, 0, D_COLS - 1.001)
    i0, j0 = fi.astype(int), fj.astype(int); a, b = fi - i0, fj - j0
    return ((dem[i0, j0] * (1 - b) + dem[i0, j0 + 1] * b) * (1 - a) + (dem[i0 + 1, j0] * (1 - b) + dem[i0 + 1, j0 + 1] * b) * a)

def resample_grid(S):
    """DEM → S×S (wiersz 0 = północ), narożniki siatki = narożniki ramki."""
    fi = np.clip(np.linspace(0, D_ROWS, S) - 0.5, 0, D_ROWS - 1.001); fj = np.clip(np.linspace(0, D_COLS, S) - 0.5, 0, D_COLS - 1.001)
    i0, j0 = fi.astype(int), fj.astype(int); a, b = (fi - i0)[:, None], (fj - j0)[None, :]
    rows = dem[i0] * (1 - a) + dem[i0 + 1] * a
    return (rows[:, j0] * (1 - b) + rows[:, j0 + 1] * b).astype(np.float32)

# ============================================================ 3. RTIN z progiem zależnym od odległości
def rtin_levels(M):
    """Trójkąty nie-liściowe poziom po poziomie: (ax,ay,bx,by); c wynika z a,b (przeciwprostokątna a–b, kąt prosty w c)."""
    ax, ay, bx, by = (np.array(v, np.int32) for v in ([0, M], [0, M], [M, 0], [M, 0]))
    levels = []
    for _ in range(2 * int(math.log2(M))):
        levels.append((ax.astype(np.int16), ay.astype(np.int16), bx.astype(np.int16), by.astype(np.int16)))
        mx, my = (ax + bx) >> 1, (ay + by) >> 1
        cx, cy = mx + my - ay, my + ax - mx
        ax, ay, bx, by = np.concatenate([cx, bx]), np.concatenate([cy, by]), np.concatenate([ax, cx]), np.concatenate([ay, cy])
    return levels

def rtin_ratio(H, dist):
    """R(wierzchołek) = max po poddrzewie z (błąd w środku przeciwprostokątnej / dozwolony_błąd_na_k); wierzchołek aktywny, gdy R > k.
    Błąd/odległość propaguje się w górę jak w martini (maksimum z dzieci), więc siatka jest zagnieżdżona (bez szczelin)."""
    S = H.shape[0]; zf, df = H.ravel(), dist.ravel()
    E = np.zeros(S * S, np.float32)
    levels = rtin_levels(S - 1)
    for li in range(len(levels) - 1, -1, -1):
        ax, ay, bx, by = (a.astype(np.int32) for a in levels[li])
        mx, my = (ax + bx) >> 1, (ay + by) >> 1
        mi = my * S + mx
        r = np.abs((zf[ay * S + ax] + zf[by * S + bx]) * 0.5 - zf[mi]) / df[mi]
        if li < len(levels) - 1:
            cx, cy = mx + my - ay, my + ax - mx
            r = np.maximum(r, np.maximum(E[((ay + cy) >> 1) * S + ((ax + cx) >> 1)], E[((by + cy) >> 1) * S + ((bx + cx) >> 1)]))
        np.maximum.at(E, mi, r)
    return E.reshape(S, S)

def rtin_extract(E, k, count_only=False):
    """Liście drzewa dla progu k. Zwraca liczbę trójkątów albo tablice (ax,ay,bx,by,cx,cy,klucz DFS)."""
    S = E.shape[0]; M = S - 1; Ef = E.ravel(); nlev = 2 * int(math.log2(M))
    ax, ay, bx, by, cx, cy = (np.array(v, np.int32) for v in ([0, M], [0, M], [M, 0], [M, 0], [M, 0], [0, M]))
    key = np.array([0, 1], np.int64)
    out, n = [], 0
    for lvl in range(nlev + 1):
        mx, my = (ax + bx) >> 1, (ay + by) >> 1      # dla liści (nogi = 1) to tylko indeks do zamaskowania
        split = (np.abs(ax - cx) + np.abs(ay - cy) > 1) & (Ef[my * S + mx] > k)
        leaf = ~split
        n += int(leaf.sum())
        if not count_only:
            out.append(tuple(v[leaf] for v in (ax, ay, bx, by, cx, cy)) + (key[leaf] << (nlev - lvl),))
        if not split.any(): break
        ax, ay, bx, by, cx, cy, mx, my, key = (v[split] for v in (ax, ay, bx, by, cx, cy, mx, my, key))
        # dzieci: (c,a | kąt prosty w m) i (b,c | m); klucz = ścieżka bitowa (kolejność DFS → lokalność wierzchołków dla GPU)
        ax, ay, bx, by = np.concatenate([cx, bx]), np.concatenate([cy, by]), np.concatenate([ax, cx]), np.concatenate([ay, cy])
        cx, cy = np.concatenate([mx, mx]), np.concatenate([my, my])
        key = np.concatenate([key << 1, key << 1 | 1])
    return n if count_only else tuple(np.concatenate([o[i] for o in out]) for i in range(7))

def find_k(E, target):
    """Najmniejsze k, dla którego liczba trójkątów ≤ target (dzielenie połówkowe w skali log)."""
    lo, hi = 1e-5, 0.1
    for _ in range(40):
        mid = math.sqrt(lo * hi)
        if rtin_extract(E, mid, True) > target: lo = mid
        else: hi = mid
    return hi

def build_mesh(E, k, H, X0, dX, Z0, dZ):
    S = H.shape[0]; M = S - 1
    ax, ay, bx, by, cx, cy, key = rtin_extract(E, k)
    o = np.argsort(key, kind='stable')
    ax, ay, bx, by, cx, cy = (v[o].astype(np.int64) for v in (ax, ay, bx, by, cx, cy))
    cr = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)          # w osiach (kolumna, wiersz) = (X, Z)
    assert (cr != 0).all(), 'zdegenerowane trójkąty'
    flip = cr > 0                                               # chcemy cr < 0, czyli normalna +Y (reguła prawej dłoni)
    bx, cx = np.where(flip, cx, bx), np.where(flip, bx, cx)
    by, cy = np.where(flip, cy, by), np.where(flip, by, cy)
    flat = np.stack([ay * S + ax, by * S + bx, cy * S + cx], 1).ravel()
    uniq, first, inv = np.unique(flat, return_index=True, return_inverse=True)
    rank = np.empty(len(uniq), np.int64); rank[np.argsort(first)] = np.arange(len(uniq))   # numeracja wg pierwszego użycia
    idx = rank[inv].astype(np.uint32).reshape(-1, 3)
    g = uniq[np.argsort(first)]
    row, col = g // S, g % S
    pos = np.stack([X0 + col * dX, H[row, col], Z0 + row * dZ], 1).astype(np.float32)
    return pos, idx, row, col

def check_mesh(pos, idx, row, col, S, name):
    M = S - 1; T = len(idx); nv = len(pos)
    p = pos.astype(np.float64)
    u, v = p[idx[:, 1]] - p[idx[:, 0]], p[idx[:, 2]] - p[idx[:, 0]]
    ny = u[:, 2] * v[:, 0] - u[:, 0] * v[:, 2]
    assert (ny > 0).all(), f'{name}: normalne nie w górę ({(ny <= 0).sum()})'
    area = 0.5 * ny.sum()
    full_area = (p[:, 0].max() - p[:, 0].min()) * (p[:, 2].max() - p[:, 2].min())
    assert abs(area / full_area - 1) < 1e-6, f'{name}: pole {area / full_area}'
    e = np.concatenate([idx[:, [0, 1]], idx[:, [1, 2]], idx[:, [2, 0]]]).astype(np.int64)
    ek = np.minimum(e[:, 0], e[:, 1]) * nv + np.maximum(e[:, 0], e[:, 1])
    uk, cnt = np.unique(ek, return_counts=True)
    assert cnt.max() <= 2, f'{name}: krawędź w >2 trójkątach'
    a, b = uk[cnt == 1] // nv, uk[cnt == 1] % nv
    on = lambda r, c: ((r[a] == r[b]) & ((r[a] == 0) | (r[a] == M))) | ((c[a] == c[b]) & ((c[a] == 0) | (c[a] == M)))
    onb = on(row, col)
    assert onb.all(), f'{name}: {(~onb).sum()} krawędzi wolnych poza brzegiem (szczeliny / T-złącza)'
    blen = (np.abs(row[a] - row[b]) + np.abs(col[a] - col[b])).sum()
    assert blen == 4 * M, f'{name}: brzeg {blen} != {4 * M}'
    assert len(np.unique(idx)) == nv
    return uk, cnt

def mesh_error_report(E, k, H, rng, n=1_000_000):
    """Zejście po drzewie dla losowych punktów → wysokość z trójkąta vs DEM (i vs siatka 2049²), w pasach odległości."""
    S = H.shape[0]; M = S - 1; Ef = E.ravel(); nlev = 2 * int(math.log2(M))
    u, v = rng.uniform(0, M, n), rng.uniform(0, M, n)           # kolumna, wiersz (ułamkowe)
    r0 = u >= v
    ax = np.where(r0, 0, M).astype(np.int64); ay = ax.copy(); bx = np.where(r0, M, 0).astype(np.int64); by = bx.copy()
    cx = np.where(r0, M, 0).astype(np.int64); cy = np.where(r0, 0, M).astype(np.int64)
    for _ in range(nlev + 1):
        mx, my = (ax + bx) >> 1, (ay + by) >> 1
        split = (np.abs(ax - cx) + np.abs(ay - cy) > 1) & (Ef[my * S + mx] > k)
        if not split.any(): break
        d1 = (mx - cx) * (v - cy) - (my - cy) * (u - cx)
        d2 = (mx - cx) * (ay - cy) - (my - cy) * (ax - cx)
        in1 = d1 * d2 >= 0                                      # dziecko 1 = (c,a), dziecko 2 = (b,c)
        nax, nay = np.where(in1, cx, bx), np.where(in1, cy, by)
        nbx, nby = np.where(in1, ax, cx), np.where(in1, ay, cy)
        ax, ay, bx, by = np.where(split, nax, ax), np.where(split, nay, ay), np.where(split, nbx, bx), np.where(split, nby, by)
        cx, cy = np.where(split, mx, cx), np.where(split, my, cy)
    # współrzędne barycentryczne w (kolumna, wiersz)
    den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
    l1 = ((by - cy) * (u - cx) + (cx - bx) * (v - cy)) / den
    l2 = ((cy - ay) * (u - cx) + (ax - cx) * (v - cy)) / den
    l3 = 1 - l1 - l2
    assert (np.minimum(np.minimum(l1, l2), l3) > -1e-6).all(), 'punkt poza znalezionym trójkątem'
    zm = l1 * H[ay, ax] + l2 * H[by, bx] + l3 * H[cy, cx]
    i0, j0 = np.minimum(u.astype(int), M - 1), np.minimum(v.astype(int), M - 1)   # bilinear po siatce 2049²
    fu, fv = u - i0, v - j0
    zg = ((H[j0, i0] * (1 - fu) + H[j0, i0 + 1] * fu) * (1 - fv) + (H[j0 + 1, i0] * (1 - fu) + H[j0 + 1, i0 + 1] * fu) * fv)
    lat, lon = LAT1 - v / M * (LAT1 - LAT0), LON0 + u / M * (LON1 - LON0)
    zd = dem_at(lat, lon)
    d = np.hypot(to_x(lon), to_z(lat))
    allowed = k * np.maximum(d, FLOOR_M)
    rows = []
    for lo, hi in ((0, 3e3), (3e3, 10e3), (10e3, 20e3), (20e3, 1e9)):
        s = (d >= lo) & (d < hi)
        eg, ed, rg = np.abs(zm - zg)[s], np.abs(zm - zd)[s], (np.abs(zm - zg) / allowed)[s]
        rows.append(dict(band=f'{lo / 1e3:g}-{hi / 1e3:g} km' if hi < 1e8 else f'{lo / 1e3:g}+ km', n=int(s.sum()),
                         p50_grid=float(np.percentile(eg, 50)), p99_grid=float(np.percentile(eg, 99)), max_grid=float(eg.max()),
                         p50_dem=float(np.percentile(ed, 50)), p99_dem=float(np.percentile(ed, 99)), max_dem=float(ed.max()),
                         ratio_p99=float(np.percentile(rg, 99)), ratio_max=float(rg.max())))
    return rows

# ============================================================ 4. tekstury
def save_webp(im, name):
    p = os.path.join(OUT, name); im.save(p, 'WEBP', quality=80, method=6)
    return os.path.getsize(p)

def make_textures(far_src, X0, X1, Z0, Z1):
    """near/mid z ortofoto dopasowanego kolorem do satelity, far z satelity. Obrazy: wiersz 0 = północ."""
    ortho = Image.open(os.path.join(BL, 'ortho.jpg')).convert('RGB')
    om = json.load(open(os.path.join(BL, 'ortho.json')))
    wo, ho = ortho.size
    ob = dict(xMin=to_x(om['lon0']), xMax=to_x(om['lon1']), zMin=to_z(om['lat1']), zMax=to_z(om['lat0']))
    sat = Image.open(far_src).convert('RGB')
    sw, sh = sat.size
    # --- dopasowanie koloru: średnia i odchylenie na kanał na wspólnym obszarze, w tej samej (zgrubnej) skali
    so = ortho.reduce(10)
    sbox = ((om['lon0'] - LON0) / (LON1 - LON0) * sw, (LAT1 - om['lat1']) / (LAT1 - LAT0) * sh,
            (om['lon1'] - LON0) / (LON1 - LON0) * sw, (LAT1 - om['lat0']) / (LAT1 - LAT0) * sh)
    ss = sat.resize(so.size, Image.BOX, box=sbox)
    ao, as_ = np.asarray(so, np.float64), np.asarray(ss, np.float64)
    mo, sdo, ms, sds = ao.mean((0, 1)), ao.std((0, 1)), as_.mean((0, 1)), as_.std((0, 1))
    gain = sds / sdo
    def match(im):
        a = (np.asarray(im, np.float32) - mo.astype(np.float32)) * gain.astype(np.float32) + ms.astype(np.float32)
        return Image.fromarray(np.clip(a + 0.5, 0, 255).astype(np.uint8))
    info = dict(ortho_mean=mo.round(1).tolist(), ortho_std=sdo.round(1).tolist(), sat_mean=ms.round(1).tolist(), sat_std=sds.round(1).tolist(),
                gain=gain.round(3).tolist())
    # --- mid: całe ortofoto, 2048 px szerokości
    mid = ortho.resize((2048, round(2048 * ho / wo)), Image.LANCZOS)
    # kontrola skoku barwy na granicy mid/far: pas 60 px wewnątrz krawędzi mid vs ten sam pas w satelicie
    def band_mean(img, w):
        a = np.asarray(img, np.float64); b = 60
        return np.concatenate([a[:b].reshape(-1, 3), a[-b:].reshape(-1, 3), a[:, :b].reshape(-1, 3), a[:, -b:].reshape(-1, 3)]).mean(0)
    sat_band = sat.resize(mid.size, Image.BOX, box=sbox)
    info['border_before'] = (band_mean(mid, 60) - band_mean(sat_band, 60)).round(1).tolist()
    mid_m = match(mid)
    info['border_after'] = (band_mean(mid_m, 60) - band_mean(sat_band, 60)).round(1).tolist()
    tex, sizes = {}, {}
    tex['mid'] = dict(img=mid_m, bounds=ob)
    # --- near: 3,3 × 3,3 km na osi, 2048², prosto z ortofoto w pełnej rozdzielczości
    half = 1650.0
    nb = dict(xMin=-half, xMax=half, zMin=-half, zMax=half)
    px = lambda x: (x - ob['xMin']) / (ob['xMax'] - ob['xMin']) * wo
    py = lambda z: (z - ob['zMin']) / (ob['zMax'] - ob['zMin']) * ho
    box = (px(-half), py(-half), px(half), py(half))
    assert 0 <= box[0] and box[2] <= wo and 0 <= box[1] and box[3] <= ho
    tex['near'] = dict(img=match(ortho.resize((2048, 2048), Image.LANCZOS, box=box)), bounds=nb)
    # --- far: satelita 2017 na całą ramkę DEM
    tex['far'] = dict(img=sat.resize((3552, 4096), Image.LANCZOS), bounds=dict(xMin=X0, xMax=X1, zMin=Z0, zMax=Z1))
    for name, t in tex.items():
        t['bytes'] = save_webp(t['img'], f'{name}.webp')
    return tex, info

# ============================================================ 5. podgląd kontrolny
def wire_png(path, pos, uk, nv, win, ppm, rings):
    """Widok z góry: krawędzie siatki w oknie win=(xmin,xmax,zmin,zmax) [m], ppm = px/m."""
    x0, x1, z0, z1 = win
    W, Hh = int((x1 - x0) * ppm), int((z1 - z0) * ppm)
    im = Image.new('RGB', (W, Hh), (16, 18, 22)); dr = ImageDraw.Draw(im)
    a, b = uk // nv, uk % nv
    P = np.stack([(pos[:, 0] - x0) * ppm, (pos[:, 2] - z0) * ppm], 1)
    seg = np.concatenate([P[a], P[b]], 1)
    ok = (np.maximum(seg[:, 0], seg[:, 2]) >= 0) & (np.minimum(seg[:, 0], seg[:, 2]) <= W) & (np.maximum(seg[:, 1], seg[:, 3]) >= 0) & (np.minimum(seg[:, 1], seg[:, 3]) <= Hh)
    for s in seg[ok]: dr.line(tuple(s), fill=(110, 200, 150), width=1)
    cx, cz = (0 - x0) * ppm, (0 - z0) * ppm
    for r in rings:
        dr.ellipse((cx - r * ppm, cz - r * ppm, cx + r * ppm, cz + r * ppm), outline=(230, 80, 80))
        dr.text((cx + r * ppm * 0.71 + 3, cz - r * ppm * 0.71), f'{r / 1000:g} km', fill=(230, 120, 120))
    dr.line((cx - 25, cz, cx + 25, cz), fill=(255, 220, 0), width=2); dr.line((cx, cz - 25, cx, cz + 25), fill=(255, 220, 0), width=2)
    im.save(path)

def tex_png(path, tex, win, ppm):
    x0, x1, z0, z1 = win
    W, Hh = int((x1 - x0) * ppm), int((z1 - z0) * ppm)
    im = Image.new('RGB', (W, Hh), (16, 18, 22)); dr = ImageDraw.Draw(im)
    cols = {'far': (80, 160, 255), 'mid': (255, 90, 90), 'near': (255, 220, 0)}
    for name in ('far', 'mid', 'near'):
        b = tex[name]['bounds']
        bx0, bx1, bz0, bz1 = (b['xMin'] - x0) * ppm, (b['xMax'] - x0) * ppm, (b['zMin'] - z0) * ppm, (b['zMax'] - z0) * ppm
        w, h = round(bx1 - bx0), round(bz1 - bz0)
        if w < 2 or h < 2: continue
        im.paste(tex[name]['img'].resize((w, h), Image.BILINEAR), (round(bx0), round(bz0)))
        dr.rectangle((bx0, bz0, bx1, bz1), outline=cols[name], width=2)
        dr.text((max(bx0, 0) + 6, max(bz0, 0) + 6), name, fill=cols[name])
    cx, cz = (0 - x0) * ppm, (0 - z0) * ppm
    dr.line((cx - 30, cz, cx + 30, cz), fill=(0, 255, 255), width=2); dr.line((cx, cz - 30, cx, cz + 30), fill=(0, 255, 255), width=2)
    im.save(path)

# ============================================================ main
def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--no-download', action='store_true', help='tylko cache kafli, bez sieci')
    ap.add_argument('--tiles-only', action='store_true', help='pobierz kafle i zakończ')
    ap.add_argument('--rebuild-sat', action='store_true', help='przelicz sat2017.jpg z cache nawet jeśli istnieje')
    ap.add_argument('--allow-2018', action='store_true', help='AWARYJNIE: far z sat.jpg 2018 (NC) gdy 2017 niedostępny')
    args = ap.parse_args()
    os.makedirs(OUT, exist_ok=True); os.makedirs(DBG, exist_ok=True)

    sat_path = os.path.join(BL, 'sat2017.jpg')
    far_license = 'CC BY 4.0'
    n_tiles = n_got = None
    if args.allow_2018:
        sat_path, far_license = os.path.join(BL, 'sat.jpg'), 'NC — tylko prototyp lokalny'
        log('UWAGA: far z sat.jpg (2018, licencja NC)')
    else:
        n_tiles, n_got = fetch_tiles(args.no_download)
        log(f'kafle {LAYER} z{ZOOM}: {n_tiles}, pobrano teraz {n_got}')
        if args.tiles_only: return
        if n_got or args.rebuild_sat or not os.path.exists(sat_path):
            build_sat2017(sat_path); log('sat2017.jpg', os.path.getsize(sat_path) // 1024 // 1024, 'MB')

    # --- siatka
    X0, X1, Z0, Z1 = to_x(LON0), to_x(LON1), to_z(LAT1), to_z(LAT0)          # Z0 = północ (mniejsze z)
    S = GRID; dX, dZ = (X1 - X0) / (S - 1), (Z1 - Z0) / (S - 1)
    H = resample_grid(S)
    xs, zs = X0 + np.arange(S) * dX, Z0 + np.arange(S) * dZ
    dist = np.maximum(np.hypot(xs[None, :], zs[:, None]), FLOOR_M).astype(np.float32)
    E = rtin_ratio(H, dist); log('RTIN: błędy policzone')
    drop_lat, drop_lon = LAT_C + FLYER_Y / M_LAT, LON_C
    levels, rng = {}, np.random.default_rng(1)
    for name, target in TARGETS.items():
        k = find_k(E, target)
        pos, idx, row, col = build_mesh(E, k, H, X0, dX, Z0, dZ)
        uk, _ = check_mesh(pos, idx, row, col, S, name)
        p = os.path.join(OUT, f'terrain-{name}.bin')
        with open(p, 'wb') as f:
            f.write(np.array([len(pos), idx.size], '<u4').tobytes()); f.write(pos.astype('<f4').tobytes()); f.write(idx.astype('<u4').tobytes())
        rep = mesh_error_report(E, k, H, rng)
        levels[name] = dict(file=f'terrain-{name}.bin', verts=len(pos), tris=len(idx), k=float(f'{k:.4g}'), bytes=os.path.getsize(p))
        log(f'{name}: k={k:.3e} verts={len(pos)} tris={len(idx)} {os.path.getsize(p) / 1e6:.2f} MB; siatka OK (2 trójkąty/krawędź, brak szczelin, normalne w górę)')
        print(f'   pas        n         p50  p99  max [m vs siatka 2049] | p50  p99  max [m vs DEM] | p99/dozw  max/dozw')
        for r in rep:
            print(f"   {r['band']:<10}{r['n']:>8}  {r['p50_grid']:6.2f} {r['p99_grid']:6.2f} {r['max_grid']:7.2f}        | {r['p50_dem']:6.2f} {r['p99_dem']:6.2f} {r['max_dem']:7.2f}      | {r['ratio_p99']:5.2f}  {r['ratio_max']:5.2f}")
        levels[name]['errors'] = rep
        if name == 'full':
            full = (pos, uk)
            # 99. percentyl błędu w każdym pasie nie przekracza dozwolonego więcej niż o 50 % (RTIN mierzy tylko w środkach przeciwprostokątnych)
            assert all(r['ratio_p99'] <= 1.5 for r in rep), 'błąd siatki full ponad progiem'

    # --- tekstury
    tex, tinfo = make_textures(sat_path, X0, X1, Z0, Z1)
    log('tekstury', {k: f"{v['bytes'] / 1e6:.2f} MB" for k, v in tex.items()}, tinfo)

    # --- opis
    ground = float(dem_at(drop_lat, drop_lon))
    srcs = [
        dict(name='Copernicus DEM GLO-30 (DSM, 1″)', use='teren', license='Copernicus DEM — wolna licencja z podaniem źródła',
             attribution='Contains modified Copernicus data. © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved. (brzmienie do potwierdzenia)'),
        dict(name='EOxCloudless Sentinel-2 cloudless 2017' if far_license == 'CC BY 4.0' else 'EOxCloudless Sentinel-2 cloudless 2018',
             use='far.webp', license=far_license, url='https://cloudless.eox.at',
             attribution='EOxCloudless https://cloudless.eox.at by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2017)'
             if far_license == 'CC BY 4.0' else 'EOxCloudless https://cloudless.eox.at by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2017 & 2018)',
             note='Źródło licencji: WMTSCapabilities.xml warstwy s2cloudless-2017_3857 (CC BY 4.0). Strona cloudless.eox.at/license-non-commercial wymienia CC BY tylko dla 2016, więc 2017 warto potwierdzić u EOX.'
             if far_license == 'CC BY 4.0' else 'CC BY-NC-SA 4.0; tylko lokalny prototyp, nie publikować'),
        dict(name='Ortofotomapa Geoportal.gov.pl (GUGiK)', use='near.webp, mid.webp', license='dane PZGiK udostępniane otwarcie (Pgik art. 40a), wymagane wskazanie źródła',
             attribution='Źródło: Główny Urząd Geodezji i Kartografii, Geoportal.gov.pl (brzmienie do potwierdzenia)'),
    ]
    tj = dict(
        version=1,
        coordinates='Metry, three.js: X = wschód, Y = góra (0 = poziom morza), Z = południe (-Z = północ). Początek na osi zrzutu, na poziomie morza. '
                    'Z Blendera (scene.py): x = Xb, y = wysokość, z = -(Yb + 10000), Xb = (lon-lonC)*mLon, Yb = (lat-latC)*mLat. Obrazy: wiersz 0 = północ (zMin).',
        scene=dict(latC=LAT_C, lonC=LON_C, mLat=M_LAT, mLon=round(M_LON, 3), dropSouthOfAirportM=-FLYER_Y),
        drop=dict(lat=round(drop_lat, 6), lon=drop_lon, groundY=round(ground, 2)),
        grid=S,
        extent=dict(xMin=round(X0, 1), xMax=round(X1, 1), zMin=round(Z0, 1), zMax=round(Z1, 1), lat0=LAT0, lat1=LAT1, lon0=LON0, lon1=LON1),
        heightMin=round(float(H.min()), 1), heightMax=round(float(H.max()), 1),
        meshFormat='little-endian: Uint32 nVerts, Uint32 nIdx (= 3*trójkąty), Float32[nVerts*3] (x,y,z), Uint32[nIdx]; trójkąty CCW patrząc z góry (normalna +Y)',
        meshRule=f'RTIN; dozwolony błąd pionowy = k * max(d, {FLOOR_M:g} m), d = odległość pozioma od osi zrzutu',
        levels={n: {k: v for k, v in l.items() if k != 'errors'} for n, l in levels.items()},
        textures={n: dict(file=f'{n}.webp', width=t['img'].width, height=t['img'].height, bytes=t['bytes'],
                          bounds={k: round(v, 1) for k, v in t['bounds'].items()},
                          mPerPx=round((t['bounds']['xMax'] - t['bounds']['xMin']) / t['img'].width, 2)) for n, t in tex.items()},
        textureColorMatch=tinfo,
        haze_m=28000, terrainGain=0.65, sunBlender=dict(elevDeg=38, rotDeg=290),
        sources=srcs,
    )
    if far_license != 'CC BY 4.0': tj['textures']['far']['license'] = far_license
    json.dump(tj, open(os.path.join(OUT, 'terrain.json'), 'w'), indent=1, ensure_ascii=False)

    # --- podglądy
    pos, uk = full
    wire_png(os.path.join(DBG, 'mesh-full.png'), pos, uk, len(pos), (X0, X1, Z0, Z1), 1 / 25, (1500, 3000, 10000, 20000, 30000))
    wire_png(os.path.join(DBG, 'mesh-full-zoom.png'), pos, uk, len(pos), (-4000, 4000, -4000, 4000), 1 / 4, (1500, 3000))
    tex_png(os.path.join(DBG, 'textures.png'), tex, (X0, X1, Z0, Z1), 1 / 40)
    tex_png(os.path.join(DBG, 'textures-zoom.png'), tex, (-7000, 7000, -7000, 7000), 1 / 7)
    log('gotowe; kafle', n_tiles, 'pobrano', n_got)

if __name__ == '__main__':
    main()
