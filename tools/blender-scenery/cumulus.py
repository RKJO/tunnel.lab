"""Cumulus jako siatka gęstości: numpy → OpenVDB → Cycles. Następca szumu z węzłów (clouds.py), który dawał gładkie bryły.
  blender -b --factory-startup -P cumulus.py -- [--seed 1] [--width 900] [--tower 1.0] [--voxel 4] [--view bok|dol|gora]
      [--phase hg|mie] [--aniso 0.35] [--sigma 0.05] [--vbounces 64] [--samples 32] [--res 768x512] [--out cumulus/x.png]

Kształt (Bouthors–Neyret): hierarchia kul — na górnej powierzchni każdej kuli rosną mniejsze (stosunek promieni ~0,5),
cztery–pięć poziomów; gładka suma kul = kalafior z ostrymi bruzdami. Płaska podstawa = cięcie płaszczyzną. Szum fraktalny
(filtr widma, bez scipy) przesuwa powierzchnię: mało na wierzchołkach (ostre, oświetlone krawędzie), dużo przy podstawie
(strzępy). Gęstość w 1/m: cumulus ma ok. 0,3 g/m³ wody w kroplach 10 µm → ekstynkcja ~0,045/m.
Jako moduł: `cumulus(seed=…)` → (gęstość[x, y, z] float32, woksel w m), `write_vdb(...)`, `volume_material(...)`.
"""
import math, os, sys, time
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
        level.append((width * u * math.cos(a), width * 0.75 * u * math.sin(a), r * rng.uniform(0.25, 0.6) * tower, r))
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


def volume_material(phase='hybryda', aniso=0.35, diameter=20.0, sky=None):
    """Gęstość prosto z siatki (już w 1/m), albedo 1. `hg`: Henyey–Greenstein o anizotropii `aniso`; `mie`: fizyczna
    funkcja fazowa kropel (srebrna obwódka pod światło), wymaga setek odbić; `hybryda`: dwa pierwsze rozproszenia
    do przodu (g 0,85), dalsze izotropowe w ośrodku rzadszym o (1 − g) — relacja podobieństwa, zbiega przy ~32 odbiciach.
    `sky` = dict(elev, rot, alt, haze_km): perspektywa powietrzna jak w clouds.py (film i makiety; wypał impostorów jej nie
    chce — mgłę dokłada shader w przeglądarce)."""
    import bpy
    m = bpy.data.materials.new('Cumulus'); m.use_nodes = True; t = m.node_tree; t.nodes.clear()
    o = t.nodes.new('ShaderNodeOutputMaterial'); at = t.nodes.new('ShaderNodeAttribute'); at.attribute_name = 'density'
    fac = None
    if sky:  # fac = 1 − exp(−odległość/haze): albedo × (1 − fac), emisja fac · gęstość · kolor nieba przy horyzoncie
        camd = t.nodes.new('ShaderNodeCameraData'); k = t.nodes.new('ShaderNodeMath'); k.operation = 'MULTIPLY'
        k.inputs[1].default_value = -1.0 / sky['haze_km'] / 1000.0; t.links.new(camd.outputs['View Distance'], k.inputs[0])
        ex = t.nodes.new('ShaderNodeMath'); ex.operation = 'EXPONENT'; t.links.new(k.outputs[0], ex.inputs[0])
        fac = t.nodes.new('ShaderNodeMath'); fac.operation = 'SUBTRACT'; fac.inputs[0].default_value = 1.0; fac.use_clamp = True
        t.links.new(ex.outputs[0], fac.inputs[1])
        white = t.nodes.new('ShaderNodeMix'); white.data_type = 'RGBA'
        white.inputs[6].default_value = (1, 1, 1, 1); white.inputs[7].default_value = (0, 0, 0, 1); t.links.new(fac.outputs[0], white.inputs['Factor'])
    def scatter(g, scale=1.0):
        sc = t.nodes.new('ShaderNodeVolumeScatter'); sc.inputs['Color'].default_value = (1, 1, 1, 1)
        if sky: t.links.new(white.outputs[2], sc.inputs['Color'])
        if phase == 'mie': sc.phase = 'MIE'; sc.inputs['Diameter'].default_value = diameter
        else: sc.phase = 'HENYEY_GREENSTEIN'; sc.inputs['Anisotropy'].default_value = g
        mul = t.nodes.new('ShaderNodeMath'); mul.operation = 'MULTIPLY'; mul.inputs[1].default_value = scale
        t.links.new(at.outputs['Fac'], mul.inputs[0]); t.links.new(mul.outputs[0], sc.inputs['Density'])
        return sc.outputs[0]
    if phase == 'hybryda':
        lp = t.nodes.new('ShaderNodeLightPath'); deep = t.nodes.new('ShaderNodeMath'); deep.operation = 'GREATER_THAN'; deep.inputs[1].default_value = 1.5
        t.links.new(lp.outputs['Ray Depth'], deep.inputs[0])
        mix = t.nodes.new('ShaderNodeMixShader'); t.links.new(deep.outputs[0], mix.inputs['Fac'])
        t.links.new(scatter(0.85), mix.inputs[1]); t.links.new(scatter(0.0, 0.15), mix.inputs[2]); out = mix.outputs[0]
    else:
        out = scatter(aniso)
    if sky:
        geo = t.nodes.new('ShaderNodeNewGeometry')
        vec = t.nodes.new('ShaderNodeVectorMath'); vec.operation = 'MULTIPLY'; vec.inputs[1].default_value = (-1, -1, 0); t.links.new(geo.outputs['Incoming'], vec.inputs[0])
        hz = t.nodes.new('ShaderNodeVectorMath'); hz.operation = 'ADD'; hz.inputs[1].default_value = (0, 0, 0.03); t.links.new(vec.outputs[0], hz.inputs[0])
        hsky = t.nodes.new('ShaderNodeTexSky'); hsky.sky_type = 'MULTIPLE_SCATTERING'; hsky.sun_disc = False
        hsky.sun_elevation = sky['elev']; hsky.sun_rotation = sky['rot']; hsky.altitude = sky['alt']; hsky.aerosol_density = 1.5
        t.links.new(hz.outputs[0], hsky.inputs['Vector'])
        em = t.nodes.new('ShaderNodeEmission'); t.links.new(hsky.outputs[0], em.inputs['Color'])
        st = t.nodes.new('ShaderNodeMath'); st.operation = 'MULTIPLY'; t.links.new(fac.outputs[0], st.inputs[0]); t.links.new(at.outputs['Fac'], st.inputs[1])
        t.links.new(st.outputs[0], em.inputs['Strength'])
        add = t.nodes.new('ShaderNodeAddShader'); t.links.new(out, add.inputs[0]); t.links.new(em.outputs[0], add.inputs[1]); out = add.outputs[0]
    t.links.new(out, o.inputs['Volume'])
    return m


BASE = 2200.0  # m n.p.m.: wspólny poziom kondensacji całego pola — skoczek (4000 → 1000 m) mija chmury w połowie spadania
ARCHETYPES = {  # kształty wzorcowe; pole to ich kopie w różnej skali i obrocie
    'humilis': dict(seed=3, width=700.0, tower=0.6),
    'mediocris': dict(seed=1, width=900.0, tower=1.0),
    'mediocris2': dict(seed=5, width=1100.0, tower=1.1),
    'wieza': dict(seed=8, width=1000.0, tower=1.8),
    'strzep': dict(seed=11, width=420.0, tower=0.7, rough=1.6),
}
FIELDS = {  # wariant: pokrycie nieba, udział archetypów, chmury „pierwszego planu” (archetyp, odległość od osi m, azymut °, skala)
    'a': dict(cover=0.10, mix=dict(humilis=0.45, mediocris=0.25, mediocris2=0.10, strzep=0.20),
              hero=[('mediocris', 2100, 152, 1.0), ('strzep', 1900, 196, 1.0), ('mediocris2', 3300, 214, 1.0)]),
    'b': dict(cover=0.22, mix=dict(humilis=0.30, mediocris=0.28, mediocris2=0.18, strzep=0.14, wieza=0.10),
              hero=[('mediocris', 2100, 152, 1.0), ('strzep', 1900, 196, 1.0), ('wieza', 3000, 212, 1.1), ('mediocris2', 2600, 20, 1.0)]),
}


def field(variant, seed=7, r_min=1800.0, r_max=30000.0):
    """Pole cumulusów wokół osi zrzutu: [(archetyp, x, y, skala, obrót)], x wschód / y północ w metrach od osi.
    Skupiska zamiast równego rozsiania (szum o fali ~12 km steruje gęstością), rozmiary log-normalne, nic bliżej niż `r_min`."""
    v, rng = FIELDS[variant], np.random.default_rng(seed)
    out = [(n, d * math.sin(math.radians(az)), d * math.cos(math.radians(az)), s, rng.uniform(0, 2 * math.pi)) for n, d, az, s in v['hero']]
    cell = 250.0; n = int(2 * r_max / cell) + (int(2 * r_max / cell) & 1)
    clump = fbm((n, n, 2), cell, rng, 12000.0)[:, :, 0]
    names, w = list(v['mix']), np.array(list(v['mix'].values())); area, goal = 0.0, v['cover'] * math.pi * (r_max ** 2 - r_min ** 2)
    while area < goal:
        x, y = rng.uniform(-r_max, r_max, 2); d = math.hypot(x, y)
        if not r_min * 1.3 < d < r_max or rng.uniform() > np.clip(0.45 + 0.8 * clump[int((x + r_max) / cell) % n, int((y + r_max) / cell) % n], 0.02, 1): continue
        name = names[rng.choice(len(names), p=w / w.sum())]; s = float(np.clip(rng.lognormal(-0.2, 0.4), 0.4, 1.5))
        out.append((name, x, y, s, rng.uniform(0, 2 * math.pi))); area += 0.5 * (ARCHETYPES[name]['width'] * s) ** 2
    return out


def build_field(variant, axis_xy, voxel=4.0, haze=None, phase='hybryda', r_max=30000.0):
    """Wstawia pole do bieżącej sceny jako obiekty Volume „Cloud<i>”; kopie archetypu dzielą dane (instancje).
    Siatki archetypów leżą w cumulus/<nazwa>_<woksel>.vdb i liczą się tylko raz."""
    import bpy
    mat, vols = volume_material(phase, sky=haze), {}
    places = field(variant, r_max=r_max)
    for i, (name, x, y, s, rot) in enumerate(places):
        if name not in vols:
            path = os.path.join(HERE, 'cumulus', f'{name}_{voxel:g}.vdb')
            if not os.path.exists(path):
                os.makedirs(os.path.dirname(path), exist_ok=True)
                dens, origin = cumulus(voxel=voxel, **ARCHETYPES[name]); write_vdb(path, dens, origin, voxel)
            vols[name] = bpy.data.volumes.new(name); vols[name].filepath = path; vols[name].materials.append(mat)
        ob = bpy.data.objects.new(f'Cloud{i}', vols[name]); bpy.context.scene.collection.objects.link(ob)
        ob.location = (axis_xy[0] + x, axis_xy[1] + y, BASE); ob.scale = (s, s, s); ob.rotation_euler = (0, 0, rot)
    print('FIELD', variant, len(places), 'chmur', {n: sum(p[0] == n for p in places) for n in vols}, flush=True)
    return places


if __name__ == '__main__':
    import bpy
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    def arg(name, default=None):
        return argv[argv.index(name) + 1] if name in argv else default
    seed, voxel = int(arg('--seed', 1)), float(arg('--voxel', 4))
    out = os.path.join(HERE, arg('--out', f'cumulus/s{seed}.png')); os.makedirs(os.path.dirname(out), exist_ok=True)
    t0 = time.time()
    dens, origin = cumulus(seed, float(arg('--width', 900)), float(arg('--tower', 1.0)), voxel, float(arg('--sigma', 0.09)),
                           int(arg('--levels', 4)), float(arg('--rough', 1.0)), float(arg('--crease', 0.3)), float(arg('--edge', 5.0)), float(arg('--fine', 2.5)), float(arg('--billow', 1.0)))
    vdb = os.path.splitext(out)[0] + '.vdb'; write_vdb(vdb, dens, origin, voxel)
    size = np.array(dens.shape) * voxel
    print('GRID', dens.shape, 'size_m', size.round(), 'fill', round(float((dens > 0).mean()), 3), 'gen_s', round(time.time() - t0, 1), flush=True)

    s = bpy.context.scene
    for o in list(s.objects): bpy.data.objects.remove(o)
    s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'
    s.cycles.samples = int(arg('--samples', 32)); s.cycles.use_denoising = True
    s.cycles.volume_bounces = s.cycles.max_bounces = int(arg('--vbounces', 64))
    s.render.resolution_x, s.render.resolution_y = (int(v) for v in arg('--res', '768x512').split('x'))
    s.view_settings.view_transform = 'AgX'; s.view_settings.look = 'AgX - Medium High Contrast'
    s.view_settings.exposure = float(arg('--exposure', -4.8))       # światło, niebo i wywołanie jak w filmie (scene.py)
    w = bpy.data.worlds.new('W'); s.world = w; w.use_nodes = True; nt = w.node_tree; nt.nodes.clear()
    sky = nt.nodes.new('ShaderNodeTexSky'); sky.sky_type = 'MULTIPLE_SCATTERING'
    sky.sun_elevation = math.radians(float(arg('--sun-elev', 38))); sky.sun_rotation = math.radians(float(arg('--sun-rot', 290)))
    sky.altitude = BASE; sky.aerosol_density = 1.5
    bg = nt.nodes.new('ShaderNodeBackground'); wo = nt.nodes.new('ShaderNodeOutputWorld')
    nt.links.new(sky.outputs[0], bg.inputs[0]); nt.links.new(bg.outputs[0], wo.inputs[0])
    bpy.ops.mesh.primitive_plane_add(size=80000, location=(0, 0, 700))
    gm = bpy.data.materials.new('G'); gm.use_nodes = True
    gm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.06, 0.075, 0.07, 1)  # jasność średniego terenu filmu, bez zieleni (w wypale świeci prawdziwy teren z mgłą)
    bpy.context.object.data.materials.append(gm)

    vol = bpy.data.volumes.new('Cumulus'); vol.filepath = vdb
    ob = bpy.data.objects.new('Cumulus', vol); s.collection.objects.link(ob)
    ob.location = (0, 0, BASE); ob.data.materials.append(volume_material(arg('--phase', 'hybryda'), float(arg('--aniso', 0.35))))
    # Kamera na północ od chmury patrzy na południe, jak ujęcie Bok w aplikacji: słońce z prawej, trochę zza pleców.
    mid = origin[2] + size[2] / 2
    dist, dz = {'bok': (1500, -250), 'dol': (1500, -1000), 'gora': (1500, 1100)}[arg('--view', 'bok')]
    cam = bpy.data.objects.new('Cam', bpy.data.cameras.new('C')); s.collection.objects.link(cam); s.camera = cam
    cam.data.clip_end = 200000; cam.data.angle = 2 * math.atan(0.62 * max(size[0], size[2] * 1.5) / dist)
    from mathutils import Vector
    cam.location = (0, dist, BASE + mid + dz); cam.rotation_mode = 'QUATERNION'
    cam.rotation_quaternion = (Vector((0, 0, BASE + mid)) - cam.location).to_track_quat('-Z', 'Y')
    s.render.filepath = out
    t1 = time.time(); bpy.ops.render.render(write_still=True)
    print('RENDER_SECONDS', round(time.time() - t1, 1), out, flush=True)
