"""Materiał chmury cumulus (Principled Volume) — wspólny dla scene.py i cloud_test.py.
Pole gęstości w metrach (pozycja świata), więc rozmiar kłębów nie zależy od skali pudełka.
"""
import bpy


def _math(t, op, a=None, b=None, c=None, clamp=False):
    n = t.nodes.new('ShaderNodeMath'); n.operation = op; n.use_clamp = clamp
    for i, v in enumerate((a, b, c)):
        if v is None: continue
        if isinstance(v, (int, float)): n.inputs[i].default_value = v
        else: t.links.new(v, n.inputs[i])
    return n.outputs[0]


def cloud_material(args):
    """args(name, default) -> wartość z linii poleceń."""
    m = bpy.data.materials.new('Cloud'); m.use_nodes = True; t = m.node_tree; t.nodes.clear()
    o = t.nodes.new('ShaderNodeOutputMaterial')
    vol = t.nodes.new('ShaderNodeVolumePrincipled')
    vol.inputs['Color'].default_value = (1, 1, 1, 1)
    vol.inputs['Anisotropy'].default_value = float(args('--aniso', 0.35))  # 0,55 dawało szare boki chmur; mniej do przodu = jaśniej z boku

    coord = t.nodes.new('ShaderNodeTexCoord')
    geo = t.nodes.new('ShaderNodeNewGeometry')
    km = t.nodes.new('ShaderNodeVectorMath'); km.operation = 'SCALE'; km.inputs['Scale'].default_value = 0.001
    t.links.new(geo.outputs['Position'], km.inputs[0])  # pozycja w km

    # --- obwiednia z Generated (0..1 w pudełku): walec z zaokrągleniem + profil pionowy ---
    sep = t.nodes.new('ShaderNodeSeparateXYZ'); t.links.new(coord.outputs['Generated'], sep.inputs[0])
    dx = _math(t, 'SUBTRACT', sep.outputs['X'], 0.5); dy = _math(t, 'SUBTRACT', sep.outputs['Y'], 0.5)
    r2 = _math(t, 'ADD', _math(t, 'MULTIPLY', dx, dx), _math(t, 'MULTIPLY', dy, dy))
    radial = _math(t, 'MULTIPLY_ADD', r2, -4.0, 1.0, clamp=True)            # 1 w środku, 0 na brzegu
    radial = _math(t, 'POWER', radial, 0.6)
    zb = t.nodes.new('ShaderNodeMapRange'); zb.inputs['From Min'].default_value = 0.0; zb.inputs['From Max'].default_value = 0.12
    t.links.new(sep.outputs['Z'], zb.inputs['Value'])                        # płaska podstawa
    zt = t.nodes.new('ShaderNodeMapRange'); zt.inputs['From Min'].default_value = 1.0; zt.inputs['From Max'].default_value = 0.35
    t.links.new(sep.outputs['Z'], zt.inputs['Value'])                        # zanik ku wierzchołkowi
    env = _math(t, 'MULTIPLY', radial, _math(t, 'MULTIPLY', zb.outputs[0], zt.outputs[0]))

    # --- kształt: kłęby (Voronoi smooth F1) + szum billowy ---
    vor = t.nodes.new('ShaderNodeTexVoronoi'); vor.feature = 'SMOOTH_F1'
    vor.inputs['Scale'].default_value = float(args('--puff', 2.2)); vor.inputs['Smoothness'].default_value = 0.35
    t.links.new(km.outputs[0], vor.inputs['Vector'])
    puffs = _math(t, 'SUBTRACT', 1.0, vor.outputs['Distance'])              # 1 w środku kłębu
    big = t.nodes.new('ShaderNodeTexNoise'); big.inputs['Scale'].default_value = 0.9
    big.inputs['Detail'].default_value = 6.0; big.inputs['Roughness'].default_value = 0.6
    t.links.new(km.outputs[0], big.inputs['Vector'])
    shape = _math(t, 'MULTIPLY_ADD', puffs, 0.55, _math(t, 'MULTIPLY', big.outputs['Fac'], 0.6))

    # --- detal erodujący brzegi ---
    det = t.nodes.new('ShaderNodeTexNoise'); det.inputs['Scale'].default_value = 7.0
    det.inputs['Detail'].default_value = 6.0; det.inputs['Roughness'].default_value = 0.65
    t.links.new(km.outputs[0], det.inputs['Vector'])

    # density = clamp((shape*env - próg - erozja) * k) * d_max
    cover = float(args('--cover', 0.42))
    d = _math(t, 'SUBTRACT', _math(t, 'MULTIPLY', shape, env), cover)
    d = _math(t, 'SUBTRACT', d, _math(t, 'MULTIPLY', _math(t, 'SUBTRACT', 1.0, det.outputs['Fac']), 0.12))
    d = _math(t, 'MULTIPLY', d, float(args('--cloud-k', 6.0)), clamp=True)
    d = _math(t, 'MULTIPLY', d, float(args('--cloud-d', 0.1)))
    t.links.new(d, vol.inputs['Density'])
    t.links.new(vol.outputs[0], o.inputs['Volume'])
    return m
