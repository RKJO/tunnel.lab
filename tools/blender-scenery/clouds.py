"""Materiał chmury cumulus (Principled Volume) — wspólny dla scene.py i cloud_test.py.
Pole gęstości w metrach (pozycja świata), więc rozmiar kłębów nie zależy od skali pudełka.

Budowa jak w grach (Nubis/Schneider): obwiednia pudełka × kształt (kłęby Voronoi + szum) − pokrycie,
potem EROZJA krawędzi odwróconym Voronoi o dużej częstotliwości ważona „bliskością krawędzi” —
to robi kalafiorowe wierzchołki i poszarpane brzegi zamiast watowych kul. Ostry próg (--cloud-k)
daje twarde oświetlone krawędzie, płaska podstawa od obwiedni.
"""
import bpy


def _math(t, op, a=None, b=None, c=None, clamp=False):
    n = t.nodes.new('ShaderNodeMath'); n.operation = op; n.use_clamp = clamp
    for i, v in enumerate((a, b, c)):
        if v is None: continue
        if isinstance(v, (int, float)): n.inputs[i].default_value = v
        else: t.links.new(v, n.inputs[i])
    return n.outputs[0]


def _voronoi(t, vec, scale, smooth=0.0, feature='F1'):
    v = t.nodes.new('ShaderNodeTexVoronoi'); v.feature = 'SMOOTH_F1' if smooth else feature
    v.inputs['Scale'].default_value = scale
    if smooth: v.inputs['Smoothness'].default_value = smooth
    t.links.new(vec, v.inputs['Vector']); return v.outputs['Distance']


def _noise(t, vec, scale, detail, rough):
    n = t.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = scale
    n.inputs['Detail'].default_value = detail; n.inputs['Roughness'].default_value = rough
    t.links.new(vec, n.inputs['Vector']); return n.outputs['Fac']


def cloud_material(args):
    """args(name, default) -> wartość z linii poleceń."""
    m = bpy.data.materials.new('Cloud'); m.use_nodes = True; t = m.node_tree; t.nodes.clear()
    o = t.nodes.new('ShaderNodeOutputMaterial')
    vol = t.nodes.new('ShaderNodeVolumePrincipled')
    vol.inputs['Color'].default_value = (1, 1, 1, 1)
    vol.inputs['Anisotropy'].default_value = float(args('--aniso', 0.2))  # 0,55 dawało szare boki; mniej do przodu = jaśniej z boku (test: 0,2 + gęstość 0,05 + 16 odbić = najjaśniej)

    coord = t.nodes.new('ShaderNodeTexCoord')
    geo = t.nodes.new('ShaderNodeNewGeometry')
    km = t.nodes.new('ShaderNodeVectorMath'); km.operation = 'SCALE'; km.inputs['Scale'].default_value = 0.001
    t.links.new(geo.outputs['Position'], km.inputs[0])  # pozycja w km
    P = km.outputs[0]

    # --- obwiednia z Generated (0..1 w pudełku): walec z zaokrągleniem + profil pionowy ---
    sep = t.nodes.new('ShaderNodeSeparateXYZ'); t.links.new(coord.outputs['Generated'], sep.inputs[0])
    dx = _math(t, 'SUBTRACT', sep.outputs['X'], 0.5); dy = _math(t, 'SUBTRACT', sep.outputs['Y'], 0.5)
    r2 = _math(t, 'ADD', _math(t, 'MULTIPLY', dx, dx), _math(t, 'MULTIPLY', dy, dy))
    radial = _math(t, 'MULTIPLY_ADD', r2, -4.0, 1.0, clamp=True)            # 1 w środku, 0 na brzegu
    radial = _math(t, 'POWER', radial, 0.5)
    zb = t.nodes.new('ShaderNodeMapRange'); zb.inputs['From Min'].default_value = 0.0; zb.inputs['From Max'].default_value = 0.08
    t.links.new(sep.outputs['Z'], zb.inputs['Value'])                        # płaska, ostra podstawa
    zt = t.nodes.new('ShaderNodeMapRange'); zt.inputs['From Min'].default_value = 1.0; zt.inputs['From Max'].default_value = 0.55
    t.links.new(sep.outputs['Z'], zt.inputs['Value'])                        # zanik dopiero w górnej połowie — wieże robi szum
    env = _math(t, 'MULTIPLY', radial, _math(t, 'MULTIPLY', zb.outputs[0], zt.outputs[0]))

    # --- kształt: kłęby (Voronoi smooth F1, dwie oktawy) + szum billowy ---
    # Koszt = tekstury na krok marszu × odbicia w objętości. Jedna oktawa gładkiego Voronoi (najdroższy węzeł),
    # szum z 3 oktawami, erozja zwykłym Voronoi F1 — wersja z dwiema oktawami kłębów i dodatkowym szumem
    # 7/km wyglądała podobnie, a liczyła się 4× dłużej (17 min na klatkę 960×540).
    puff = float(args('--puff', 2.2))
    puffs = _math(t, 'SUBTRACT', 1.0, _voronoi(t, P, puff, smooth=0.3))      # 1 w środku kłębu
    big = _noise(t, P, 0.9, 3.0, 0.6)
    shape = _math(t, 'MULTIPLY_ADD', puffs, 0.55, _math(t, 'MULTIPLY', big, 0.6))

    cover = float(args('--cover', 0.42))
    base = _math(t, 'SUBTRACT', _math(t, 'MULTIPLY', shape, env), cover)     # >0 = wnętrze chmury

    # --- erozja krawędzi: odwrócony Voronoi o dużej częstotliwości, najmocniej tam, gdzie gęstość mała ---
    edge = _math(t, 'SUBTRACT', 1.0, _math(t, 'MULTIPLY', base, 6.0, clamp=True), clamp=True)   # 1 na brzegu, 0 w środku
    worley = _voronoi(t, P, float(args('--erode-scale', 14.0)))              # 0 w środku komórki, ~1 na ścianach
    erosion = _math(t, 'SUBTRACT', 1.0, worley)
    d = _math(t, 'SUBTRACT', base, _math(t, 'MULTIPLY', _math(t, 'MULTIPLY', erosion, edge), float(args('--erode', 0.18))))

    # density = clamp(d * k) * d_max — duże k = cienka strefa przejścia = ostre krawędzie
    d = _math(t, 'MULTIPLY', d, float(args('--cloud-k', 12.0)), clamp=True)
    d = _math(t, 'MULTIPLY', d, float(args('--cloud-d', 0.07)))  # mniejsza ekstynkcja niż 0,1 = światło wchodzi głębiej i wraca — bielsze chmury; 0,05 to już dłuższy marsz
    t.links.new(d, vol.inputs['Density'])
    t.links.new(vol.outputs[0], o.inputs['Volume'])
    return m
