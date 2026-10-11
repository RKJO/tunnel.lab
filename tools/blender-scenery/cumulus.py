"""Cumulus jako siatka gęstości: numpy → OpenVDB → Cycles. Następca szumu z węzłów (clouds.py), który dawał gładkie bryły.
  blender -b --factory-startup -P cumulus.py -- [--arch humilis|mediocris|…] [--seed 1] [--width 900] [--tower 1.0] [--voxel 4]
      [--view bok|dol|gora] [--samples 32] [--res 768x512] [--out cumulus/x.png]          próbny render jednej chmury
  blender -b --factory-startup -P cumulus.py -- --atlas [--only strzep,near] [--samples 48]   widoki archetypów i bliskich chmur → cumulus/atlas/
  python3 -I cumulus.py --pack                 atlasy, pole chmur i maska cieni dla aplikacji → public/sky/podhale/clouds/

Kształt (Bouthors–Neyret): hierarchia kul — na górnej powierzchni każdej kuli rosną mniejsze (stosunek promieni ~0,5),
cztery–pięć poziomów; gładka suma kul = kalafior z ostrymi bruzdami. Płaska podstawa = cięcie płaszczyzną. Szum fraktalny
(filtr widma, bez scipy) przesuwa powierzchnię: mało na wierzchołkach (ostre, oświetlone krawędzie), dużo przy podstawie
(strzępy). Gęstość w 1/m: cumulus ma ok. 0,3 g/m³ wody w kroplach 10 µm → ekstynkcja ~0,045/m.
Jako moduł: `cumulus(seed=…)` → (gęstość[x, y, z] float32, woksel w m), `write_vdb(...)`, `volume_material(...)`.
"""
import json, math, os, sys, time
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
MARGIN = 80.0  # m wokół kul: miejsce na przesunięcie powierzchni szumem


def fbm(shape, voxel, rng, lo, hurst=0.65, band=False):
    """Szum o odchyleniu 1: biały szum przefiltrowany w widmie (okresowy). Domyślnie fraktalny, fale od `lo` metrów w dół;
    `band`: jedna skala — fale wokół `lo` metrów (±30 %)."""
    fx, fy, fz = np.meshgrid(np.fft.fftfreq(shape[0], voxel), np.fft.fftfreq(shape[1], voxel), np.fft.rfftfreq(shape[2], voxel), indexing='ij', sparse=True)
    k = np.sqrt(fx * fx + fy * fy + fz * fz); k[0, 0, 0] = 1.0
    amp = np.exp(-(k * lo - 1.0) ** 2 / 0.18) if band else np.where(k >= 1.0 / lo, k ** -(hurst + 1.5), 0.0)
    n = np.fft.irfftn(np.fft.rfftn(rng.standard_normal(shape, dtype=np.float32)) * amp, s=shape)
    return (n / n.std()).astype(np.float32)


def blobs(rng, width, tower, levels, kids=5):
    """Kule (x, y, z, r) w metrach, z = 0 to podstawa chmury. Poziom 0: kłęby w eliptycznym obrysie, bliżej środka większe;
    kolejne poziomy rosną na górnej półkuli rodzica. `tower` skaluje wypiętrzenie (0,6 = humilis, 1,5 = wieża)."""
    out, level = [], []
    for _ in range(7):
        a, u = rng.uniform(0, 2 * math.pi), math.sqrt(rng.uniform(0, 1)) * 0.36
        r = width * rng.uniform(0.13, 0.20) * (1.25 - 1.6 * u)
        level.append((width * u * math.cos(a), width * 0.75 * u * math.sin(a), r * rng.uniform(0.25, 0.6) * min(tower, 1.2), r))
    x, y, z, r = max(level, key=lambda b: b[3])
    for _ in range(int(max(0.0, tower - 1.2) * 5)):                # wieża: komin kłębów nad największym, każdy trochę mniejszy
        x, y, z, r = x + rng.uniform(-0.25, 0.25) * r, y + rng.uniform(-0.25, 0.25) * r, z + rng.uniform(0.7, 0.95) * r, r * rng.uniform(0.82, 0.95)
        level.append((x, y, z, r))
    for depth in range(levels):
        out += level; nxt = []
        for x, y, z, r in level:
            for _ in range(kids if depth < 2 else kids - 1):
                a, c = rng.uniform(0, 2 * math.pi), 1.05 * rng.uniform(0, 1) ** (1.0 / max(tower, 0.3)) - 0.05  # tower > 1: dzieci bardziej w górę
                s, d, rr = math.sqrt(max(0.0, 1 - c * c)), r * rng.uniform(0.6, 0.9), r * rng.uniform(0.42, 0.62)
                nxt.append((x + d * s * math.cos(a), y + d * s * math.sin(a), z + d * c, rr))
        level = nxt
    return np.array(out + level, dtype=np.float32)


def cumulus(seed=1, width=900.0, tower=1.0, voxel=4.0, sigma=0.09, levels=4, rough=1.0, crease=0.3, edge=5.0, fine=2.5, billow=1.0):
    """Zwraca (gęstość[x, y, z] w 1/m, początek siatki w metrach względem środka podstawy)."""
    rng = np.random.default_rng(seed)
    b = blobs(rng, width, tower, levels)
    b = b[b[:, 2] + b[:, 3] > 0]                                    # kule w całości pod podstawą nic nie dają
    lo = np.array([(b[:, 0] - b[:, 3]).min() - MARGIN, (b[:, 1] - b[:, 3]).min() - MARGIN, -MARGIN])
    hi = (b[:, :3] + b[:, 3:4]).max(axis=0) + MARGIN
    shape = tuple(int(n) + (int(n) & 1) for n in np.ceil((hi - lo) / voxel))  # parzyste: irfftn odtwarza kształt
    ax = [lo[i] + (np.arange(shape[i], dtype=np.float32) + 0.5) * voxel for i in range(3)]
    # gładka suma kul: f = log Σ exp(κ(r − d)) / κ  (metry, > 0 w środku); κ = `crease` 0,3/m zaokrągla bruzdy na ~3 m
    K = crease
    acc = np.full(shape, math.exp(-K * MARGIN), dtype=np.float32)
    for x, y, z, r in b:
        i0 = [max(0, int((c - r - MARGIN - lo[i]) / voxel)) for i, c in enumerate((x, y, z))]
        i1 = [min(shape[i], int((c + r + MARGIN - lo[i]) / voxel) + 1) for i, c in enumerate((x, y, z))]
        gx, gy, gz = np.meshgrid(ax[0][i0[0]:i1[0]] - x, ax[1][i0[1]:i1[1]] - y, ax[2][i0[2]:i1[2]] - z, indexing='ij', sparse=True)
        acc[i0[0]:i1[0], i0[1]:i1[1], i0[2]:i1[2]] += np.exp(K * (r - np.sqrt(gx * gx + gy * gy + gz * gz)))
    f = np.log(acc) / K
    del acc
    z = ax[2][None, None, :]
    low = np.exp(-np.maximum(z, 0) / (0.12 * width))               # 1 przy podstawie, ~0 w górnej części
    # przesunięcie powierzchni: duże fale wszędzie (nieregularny obrys), drobne głównie nisko (strzępy na bokach i pod spodem)
    # przycięte do 0,9 marginesu: dalej od kul pole jest stałe, więc szum robiłby tam strzępy w całym pudełku
    f += np.clip(rough * (14.0 * fbm(shape, voxel, rng, 260.0) + (fine + 24.0 * low) * fbm(shape, voxel, rng, 70.0, hurst=0.5)), -0.9 * MARGIN, 0.9 * MARGIN)
    # drobny kalafior poniżej promienia najmniejszych kul: |szum jednej skali| ma obłe garby i ostre bruzdy (przejścia przez zero)
    for lam in (32.0, 16.0) if billow else ():
        f += billow * 0.2 * lam * (np.abs(fbm(shape, voxel, rng, lam, band=True)) - 0.8) * (1.0 - 0.6 * low)
    f = np.minimum(f, z + 5.0 * fbm(shape[:2] + (2,), voxel, rng, 300.0)[:, :, :1])  # płaska podstawa z lekką falą
    edge = edge + 30.0 * low                                          # szerokość strefy przejścia: ostro u góry, miękko nisko
    water = np.clip(0.3 + 0.7 * z / 250.0, 0.3, 1.0)                  # zawartość wody rośnie z wysokością nad podstawą
    return (sigma * water * np.clip(f / edge, 0.0, 1.0)).astype(np.float32), lo


def write_vdb(path, dens, origin, voxel):
    import openvdb
    g = openvdb.FloatGrid(); g.name = 'density'
    g.copyFromArray(dens, tolerance=1e-5)
    t = openvdb.createLinearTransform(voxelSize=voxel); t.postTranslate(tuple(float(v) + voxel / 2 for v in origin))
    g.transform = t
    openvdb.write(path, grids=[g])


def volume_material(aniso=0.35):
    """Gęstość prosto z siatki (już w 1/m), albedo 1, Henyey–Greenstein. Pomiar 2026-10-11 (768×512, 48 próbek):
    g 0,35 + 64 odbicia = 50 s, białe wierzchołki i szara podstawa jak na zdjęciach; funkcja Mie (256 odbić, 60 s)
    wychodzi z przodu szara, a „hybryda” (2 rozproszenia g 0,85, dalej izotropowo w rzadszym ośrodku) płaska i 3,6× wolniejsza.
    Bez mgły — perspektywę powietrzną dokłada shader w przeglądarce."""
    import bpy
    m = bpy.data.materials.new('Cumulus'); m.use_nodes = True; t = m.node_tree; t.nodes.clear()
    o = t.nodes.new('ShaderNodeOutputMaterial'); at = t.nodes.new('ShaderNodeAttribute'); at.attribute_name = 'density'
    sc = t.nodes.new('ShaderNodeVolumeScatter'); sc.phase = 'HENYEY_GREENSTEIN'
    sc.inputs['Color'].default_value = (1, 1, 1, 1); sc.inputs['Anisotropy'].default_value = aniso
    t.links.new(at.outputs['Fac'], sc.inputs['Density']); t.links.new(sc.outputs[0], o.inputs['Volume'])
    return m


BASE = 2200.0  # m n.p.m.: wspólny poziom kondensacji całego pola — skoczek (4000 → 1000 m) mija chmury w połowie spadania
ARCHETYPES = {  # kształty wzorcowe; pole to ich kopie w różnej skali
    'humilis': dict(seed=3, width=700.0, tower=0.6),
    'mediocris': dict(seed=1, width=900.0, tower=1.0),
    'mediocris2': dict(seed=5, width=1100.0, tower=1.1),
    'strzep': dict(seed=11, width=420.0, tower=0.7, rough=1.6),
}
# Atlas widoków archetypu dla przeglądarki: kolumna = azymut patrzenia (0 = na północ, co 45° przez wschód), wiersz = elewacja
# kierunku patrzenia (−30° = z góry … +30° = z dołu). Rzut prostokątny; słońce stoi w świecie, więc każda kolumna ma swoje światło.
ATLAS = dict(cell=256, cols=8, rows=7, elev0=-30.0, step=10.0)
# Pole „pogodne” (wybór właściciela 2026-10-11; gęstsze z wieżami odrzucone): pokrycie nieba, udział archetypów
# i chmury ustawione ręcznie (archetyp, odległość od osi m, azymut °, skala). Wieża: `tower` > 1,2 w `blobs`.
FIELD = dict(cover=0.10, mix=dict(humilis=0.45, mediocris=0.25, mediocris2=0.10, strzep=0.20),
             hero=[('mediocris', 2700, 152, 1.0), ('strzep', 2600, 196, 1.0), ('mediocris2', 3600, 214, 1.0)])
# Chmury największe na ekranie dostają własny pasek widoków z prawdziwego azymutu w wyższej rozdzielczości — komórka atlasu
# (256 px na ~1,2 km) byłaby u nich powiększana dwukrotnie.
NEAR = dict(count=6, cell=512, voxel=3.0)
SUN = (38.0, 290.0)  # elewacja i azymut słońca w stopniach, jak w filmie (scene.py)
SHADOW = dict(half=20000.0, size=2048)  # maska cieni chmur: kwadrat ±20 km wokół osi, ~20 m na piksel
# Wysoka warstwa drobnych chmur (altocumulus z referencji właściciela): płaszczyzna nad skoczkiem z teksturą kafla
# `tile` metrów — zawsze oglądana z dołu, więc płaska geometria jest poprawna i nie potrzebuje Cycles.
HIGH = dict(alt=6500.0, tile=9000.0, size=2048)
TMP = os.path.join(HERE, 'cumulus', 'atlas')
CLOUDS_DIR = os.path.join(HERE, '..', '..', 'public', 'sky', 'podhale', 'clouds')


def field(seed=7, r_min=2600.0, r_max=30000.0):
    """Pole cumulusów wokół osi zrzutu: [(archetyp, x, y, skala)], x wschód / y północ w metrach od osi.
    Skupiska zamiast równego rozsiania (szum o fali ~12 km steruje gęstością), rozmiary log-normalne. Nic bliżej niż `r_min`:
    z 2,6 km chmura na 2450 m jest widziana pod ±31° przez całe spadanie — tyle obejmują wiersze atlasu."""
    v, rng = FIELD, np.random.default_rng(seed)
    out = [(n, d * math.sin(math.radians(az)), d * math.cos(math.radians(az)), s) for n, d, az, s in v['hero']]
    cell = 250.0; n = int(2 * r_max / cell) + (int(2 * r_max / cell) & 1)
    clump = fbm((n, n, 2), cell, rng, 12000.0)[:, :, 0]
    names, w = list(v['mix']), np.array(list(v['mix'].values())); area, goal = 0.0, v['cover'] * math.pi * (r_max ** 2 - r_min ** 2)
    while area < goal:
        x, y = rng.uniform(-r_max, r_max, 2); d = math.hypot(x, y)
        if not r_min < d < r_max or rng.uniform() > np.clip(0.45 + 0.8 * clump[int((x + r_max) / cell) % n, int((y + r_max) / cell) % n], 0.02, 1): continue
        name = names[rng.choice(len(names), p=w / w.sum())]; s = float(np.clip(rng.lognormal(-0.2, 0.4), 0.4, 1.5))
        out.append((name, x, y, s)); area += 0.5 * (ARCHETYPES[name]['width'] * s) ** 2
    return out


def nearest(places):
    """Indeksy `NEAR['count']` chmur największych na ekranie (szerokość / odległość od osi) — ta sama lista przy wypale
    i przy pakowaniu."""
    size = lambda i: ARCHETYPES[places[i][0]]['width'] * places[i][3] / math.hypot(places[i][1], places[i][2])
    return sorted(range(len(places)), key=size, reverse=True)[:NEAR['count']]


def stage(samples, res, sun_elev=SUN[0], sun_rot=SUN[1], vbounces=64, exposure=-4.8):
    """Pusta scena ze światłem filmu (scene.py): niebo i słońce, wywołanie AgX −4,8 EV, płaska ziemia „Ground”
    o jasności średniego terenu filmu bez zieleni (odbija światło pod podstawy chmur)."""
    import bpy
    s = bpy.context.scene
    for o in list(s.objects): bpy.data.objects.remove(o)
    s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'; s.cycles.samples = samples; s.cycles.use_denoising = True
    s.cycles.volume_bounces = s.cycles.max_bounces = vbounces    # limit łączny obcina też odbicia w objętości
    s.render.resolution_x, s.render.resolution_y = res
    s.view_settings.view_transform = 'AgX'; s.view_settings.look = 'AgX - Medium High Contrast'; s.view_settings.exposure = exposure
    w = bpy.data.worlds.new('W'); s.world = w; w.use_nodes = True; nt = w.node_tree; nt.nodes.clear()
    sky = nt.nodes.new('ShaderNodeTexSky'); sky.sky_type = 'MULTIPLE_SCATTERING'
    sky.sun_elevation = math.radians(sun_elev); sky.sun_rotation = math.radians(sun_rot); sky.altitude = BASE; sky.aerosol_density = 1.5
    bg = nt.nodes.new('ShaderNodeBackground'); wo = nt.nodes.new('ShaderNodeOutputWorld')
    nt.links.new(sky.outputs[0], bg.inputs[0]); nt.links.new(bg.outputs[0], wo.inputs[0])
    bpy.ops.mesh.primitive_plane_add(size=80000, location=(0, 0, 700)); g = bpy.context.object; g.name = 'Ground'
    gm = bpy.data.materials.new('G'); gm.use_nodes = True; b = gm.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (0.06, 0.075, 0.07, 1); b.inputs['Roughness'].default_value = 1.0
    g.data.materials.append(gm)
    cam = bpy.data.objects.new('Cam', bpy.data.cameras.new('C')); s.collection.objects.link(cam); s.camera = cam
    cam.data.clip_end = 200000; cam.rotation_mode = 'QUATERNION'
    return s, cam


def add_volume(vdb, mat):
    import bpy
    vol = bpy.data.volumes.new('Cumulus'); vol.filepath = vdb; vol.materials.append(mat)
    ob = bpy.data.objects.new('Cumulus', vol); bpy.context.scene.collection.objects.link(ob); ob.location = (0, 0, BASE)
    return ob


def bake_atlas(arg):
    """Widoki do cumulus/atlas/ (RGBA, alfa niepomnożona) + meta.json (kadr, środek): archetypy jako
    <nazwa>_<wiersz>_<kolumna>.png, najbliższe chmury pola jako near<k>_<wiersz>_0.png z ich prawdziwego azymutu."""
    import bpy
    from mathutils import Vector
    os.makedirs(TMP, exist_ok=True)
    A = ATLAS
    s, cam = stage(int(arg('--samples', 48)), (A['cell'], A['cell']))
    s.render.film_transparent = True; im = s.render.image_settings; im.file_format = 'PNG'; im.color_mode = 'RGBA'
    bpy.data.objects['Ground'].visible_camera = False; cam.data.type = 'ORTHO'
    mat, mpath = volume_material(), os.path.join(TMP, 'meta.json')
    meta = json.load(open(mpath)) if os.path.exists(mpath) else {}

    def views(key, name, azimuths, voxel, cell, **shape):
        t0 = time.time(); vdb = os.path.join(TMP, key + '.vdb')
        dens, origin = cumulus(voxel=voxel, **ARCHETYPES[name], **shape); write_vdb(vdb, dens, origin, voxel)
        pts = np.argwhere(dens[::2, ::2, ::2] > 0) * 2 * voxel + origin  # obwiednia: kula na pudełku zajętych wokseli
        c = (pts.min(axis=0) + pts.max(axis=0)) / 2; R = float(np.linalg.norm(pts - c, axis=1).max()) + 2 * voxel
        ob = add_volume(vdb, mat); target = Vector((c[0], c[1], BASE + c[2])); cam.data.ortho_scale = 2.06 * R
        s.render.resolution_x = s.render.resolution_y = cell
        for j, az in enumerate(azimuths):
            for i in range(A['rows']):
                el = math.radians(A['elev0'] + i * A['step'])
                d = Vector((math.sin(az) * math.cos(el), math.cos(az) * math.cos(el), math.sin(el)))  # patrzymy od osi ku chmurze
                cam.location = target - d * 6 * R; cam.rotation_quaternion = d.to_track_quat('-Z', 'Y')
                s.render.filepath = os.path.join(TMP, f'{key}_{i}_{j}.png'); bpy.ops.render.render(write_still=True)
        bpy.data.volumes.remove(ob.data)                              # usuwa też obiekt
        meta[key] = dict(frame=round(2.06 * R, 1), center=[round(float(v), 1) for v in c])
        json.dump(meta, open(mpath, 'w'), indent=1)                   # po każdej chmurze: przerwany wypał nie ginie
        print('ATLAS', key, meta[key], 'seconds', round(time.time() - t0), flush=True)

    only = arg('--only').split(',') if arg('--only') else list(ARCHETYPES) + ['near']
    for name in only:
        if name in ARCHETYPES:                                       # komórka 256 px na ~1,2 km kadru = ~5 m na piksel
            views(name, name, [math.radians(j * 360.0 / A['cols']) for j in range(A['cols'])], 4.0, A['cell'])
    if 'near' in only:
        places = field()
        for k, i in enumerate(nearest(places)):
            name, x, y, _ = places[i]
            views(f'near{k}', name, [math.atan2(x, y)], NEAR['voxel'], NEAR['cell'], levels=5)


def shadow_mask(places, voxel=8.0):
    """Cień pola na płaszczyźnie poziomu morza, widziany z góry (wiersz 0 = północ): 0 = słońce, 255 = pełny cień.
    Każdy woksel chmury rzuca cień wzdłuż promienia słońca, więc warstwę na wysokości z przesuwamy o z / tg(elewacji)
    od słońca; shader terenu cofa się tym samym promieniem z wysokości punktu (`Terrain.jsx`), stąd poziom odniesienia 0."""
    from PIL import Image, ImageFilter
    el, az = (math.radians(v) for v in SUN)
    slope = np.array([math.sin(az), math.cos(az)]) / math.tan(el)   # przesunięcie cienia w metrach na metr wysokości (ku słońcu)
    half, n = SHADOW['half'], SHADOW['size']; px = 2 * half / n
    tau, maps = np.zeros((n, n), np.float32), {}
    for name, x, y, s in places:
        if name not in maps:                                         # grubość optyczna archetypu wzdłuż słońca, podstawa na z = 0
            dens, origin = cumulus(voxel=voxel, **ARCHETYPES[name])
            off = [np.round(-slope * (origin[2] + (k + 0.5) * voxel) / voxel).astype(int) for k in range(dens.shape[2])]
            lo = np.min(off, axis=0); m = np.zeros(np.array(dens.shape[:2]) + np.max(off, axis=0) - lo, np.float32)
            for k, o in enumerate(off):
                i, j = o - lo; m[i:i + dens.shape[0], j:j + dens.shape[1]] += dens[:, :, k] * voxel / math.sin(el)
            maps[name] = (m, origin[:2] + lo * voxel)
        m, corner = maps[name]
        w, h = (max(1, round(d * voxel * s / px)) for d in m.shape)  # m[x, y] → obraz [wiersz = −y, kolumna = x]
        im = np.asarray(Image.fromarray(m.T[::-1]).resize((w, h), Image.BILINEAR)) * s
        c0 = int(round((x + s * corner[0] - slope[0] * BASE + half) / px)); r0 = int(round((half - (y + s * corner[1] - slope[1] * BASE)) / px)) - h
        cs, rs = slice(max(c0, 0), min(c0 + w, n)), slice(max(r0, 0), min(r0 + h, n))
        if cs.start < cs.stop and rs.start < rs.stop:
            tau[rs, cs] += im[rs.start - r0:rs.stop - r0, cs.start - c0:cs.stop - c0]
    shade = 1.0 - np.exp(-tau)
    d = np.minimum.outer(*(np.minimum(np.arange(n), n - 1 - np.arange(n)),) * 2)  # zanik do zera na 3 % brzegu: poza maską jest słońce
    shade *= np.clip(d / (0.03 * n), 0.0, 1.0)
    return Image.fromarray((shade * 255 + 0.5).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8))


def high_layer():
    """Tekstura wysokiej warstwy: R = grubość kłaczków (fale ~780 i ~390 m + drobny szum; okresowa, kafel `HIGH['tile']`),
    G = pokrycie w dużej skali (plamy i przerwy; shader próbkuje je w innej skali, żeby kafel się nie powtarzał).
    Oba kanały: 128 = średnia, ±5 odchyleń na pełny zakres — próg gęstości ustawia shader (`HighClouds` w Clouds.jsx)."""
    from PIL import Image
    n, px, rng = HIGH['size'], HIGH['tile'] / HIGH['size'], np.random.default_rng(3)
    flat = lambda lam, **kw: fbm((n, n, 2), px, rng, lam, **kw)[:, :, 0]
    u8 = lambda a: (np.clip(0.5 + a / a.std() / 5.0, 0, 1) * 255 + 0.5).astype(np.uint8)
    tuft = u8(flat(780.0, band=True) + 0.5 * flat(390.0, band=True) + 0.3 * flat(180.0, hurst=0.6))
    return Image.fromarray(np.dstack([tuft, u8(flat(0.45 * HIGH['tile'])), tuft]))


def pack():
    """Zwykły Python z PIL: skleja widoki w atlasy WebP (alfa NIEpomnożona — mnoży ją WebGL przy wgrywaniu tekstury,
    `premultiplyAlpha`) i zapisuje pole chmur w układzie three.js: X wschód, Y góra (0 = poziom morza), Z południe, początek na osi."""
    from PIL import Image
    A, meta = ATLAS, json.load(open(os.path.join(TMP, 'meta.json')))
    names = [n for n in ARCHETYPES if n in meta]; os.makedirs(CLOUDS_DIR, exist_ok=True)

    def atlas(key, cols):
        first = Image.open(os.path.join(TMP, f'{key}_0_0.png')); c = first.width
        out = np.zeros((A['rows'] * c, cols * c, 4), np.uint8)
        for i in range(A['rows']):
            for j in range(cols):
                out[i * c:(i + 1) * c, j * c:(j + 1) * c] = np.asarray(Image.open(os.path.join(TMP, f'{key}_{i}_{j}.png')).convert('RGBA'))
        a = out[..., 3]                                              # pod przezroczystym kolor brzegu, nie czerń: stratna kompresja
        out[a == 0, :3] = np.median(out[(a > 0) & (a < 128), :3], axis=0)  # rozmywa sąsiadów i zaciemniałaby krawędzie
        return Image.fromarray(out)

    for name in names:
        im = atlas(name, A['cols']); im.save(os.path.join(CLOUDS_DIR, name + '.webp'), quality=88, method=6, exact=True)
        # połowa rozdzielczości dla telefonu i programowego WebGL: atlasy to ~80 MB pamięci GPU, tu ~20 MB
        im.resize((im.width // 2, im.height // 2), Image.LANCZOS).save(os.path.join(CLOUDS_DIR, name + '-lite.webp'), quality=86, method=6, exact=True)
    places = [p for p in field() if p[0] in names]

    def world(n, x, y, s, c):                                        # środek kadru chmury w układzie three.js
        return [round(x + s * c[0], 1), round(BASE + s * c[2], 1), round(-(y + s * c[1]), 1)]
    inst = [[names.index(n), *world(n, x, y, s, meta[n]['center']), round(s, 3)] for n, x, y, s in places]
    near = []
    for k, i in enumerate(nearest(places)):                          # pasek bliskiej chmury: 1 kolumna, tylko poziom `full`
        key, (n, x, y, s) = f'near{k}', places[i]
        if key not in meta: break
        atlas(key, 1).save(os.path.join(CLOUDS_DIR, key + '.webp'), quality=88, method=6, exact=True)
        inst[i].append(len(near)); near.append(dict(file=key + '.webp', frame=meta[key]['frame'], at=world(n, x, y, s, meta[key]['center'])))
    inst.sort(key=lambda p: -(p[1] ** 2 + p[3] ** 2))                # od najdalszej: kamera nie odchodzi od osi, więc kolejność jest stała
    shadow_mask(places).save(os.path.join(CLOUDS_DIR, 'shadow.webp'), quality=80, method=6)
    high_layer().save(os.path.join(CLOUDS_DIR, 'high.webp'), quality=90, method=6)
    doc = dict(atlas=dict(cols=A['cols'], rows=A['rows'], elev0=A['elev0'], step=A['step']), shadow=dict(file='shadow.webp', half=SHADOW['half']),
               high=dict(file='high.webp', alt=HIGH['alt'], tile=HIGH['tile']),
               archetypes=[dict(name=n, file=n + '.webp', lite=n + '-lite.webp', frame=meta[n]['frame']) for n in names], near=near, instances=inst)
    json.dump(doc, open(os.path.join(CLOUDS_DIR, 'field.json'), 'w'), separators=(',', ':'))
    print('PACK', len(inst), 'chmur,', len(names), 'atlasów,', len(near), 'bliskich')


if __name__ == '__main__':
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    def arg(name, default=None):
        return argv[argv.index(name) + 1] if name in argv else default
    if '--pack' in sys.argv: pack(); sys.exit(0)
    if '--atlas' in argv: bake_atlas(arg); sys.exit(0)
    import bpy
    from mathutils import Vector
    voxel = float(arg('--voxel', 4))
    out = os.path.join(HERE, arg('--out', 'cumulus/test.png')); os.makedirs(os.path.dirname(out), exist_ok=True)
    t0 = time.time()
    A = ARCHETYPES.get(arg('--arch'), {})
    dens, origin = cumulus(int(arg('--seed', A.get('seed', 1))), float(arg('--width', A.get('width', 900))), float(arg('--tower', A.get('tower', 1.0))), voxel,
                           float(arg('--sigma', 0.09)), int(arg('--levels', 4)), float(arg('--rough', A.get('rough', 1.0))), float(arg('--crease', 0.3)),
                           float(arg('--edge', 5.0)), float(arg('--fine', 2.5)), float(arg('--billow', 1.0)))
    vdb = os.path.splitext(out)[0] + '.vdb'; write_vdb(vdb, dens, origin, voxel)
    size = np.array(dens.shape) * voxel
    print('GRID', dens.shape, 'size_m', size.round(), 'fill', round(float((dens > 0).mean()), 3), 'gen_s', round(time.time() - t0, 1), flush=True)
    s, cam = stage(int(arg('--samples', 32)), [int(v) for v in arg('--res', '768x512').split('x')], float(arg('--sun-elev', 38)),
                   float(arg('--sun-rot', 290)), int(arg('--vbounces', 64)), float(arg('--exposure', -4.8)))
    add_volume(vdb, volume_material(float(arg('--aniso', 0.35))))
    # Kamera na północ od chmury patrzy na południe, jak ujęcie Bok w aplikacji: słońce z prawej, trochę zza pleców.
    mid = origin[2] + size[2] / 2
    dist, dz = {'bok': (1500, -250), 'dol': (1500, -1000), 'gora': (1500, 1100)}[arg('--view', 'bok')]
    cam.data.angle = 2 * math.atan(0.62 * max(size[0], size[2] * 1.5) / dist)
    cam.location = (0, dist, BASE + mid + dz)
    cam.rotation_quaternion = (Vector((0, 0, BASE + mid)) - cam.location).to_track_quat('-Z', 'Y')
    s.render.filepath = out
    t1 = time.time(); bpy.ops.render.render(write_still=True)
    print('RENDER_SECONDS', round(time.time() - t1, 1), out, flush=True)
