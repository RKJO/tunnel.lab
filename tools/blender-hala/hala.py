"""Sala „Strefa” (dzień) i „Zawody” (wieczór): siatka .glb i światło wypalone w Cycles.

  <python z modułem bpy 5.3> hala.py <lobby|event|glb> <katalog> [próbki] [--widzowie people.blend audience.json]

`glb` zapisuje samą siatkę; `lobby` i `event` wypalają atlasy (E/pi bez koloru, .npy) i panoramę do odbić.
Kodowanie do WebP i pakowanie .glb: `pakuj.py`. Potrzebne: bpy, numpy, shapely, mapbox_earcut, pyoidn, pillow.
"""

import json
import math
import os
import sys
import time

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import geom  # noqa: E402
import uklad as U  # noqa: E402

MODE, OUT = sys.argv[1], os.path.abspath(sys.argv[2])
SPP = int(sys.argv[3]) if len(sys.argv) > 3 and sys.argv[3].isdigit() else 64
os.makedirs(OUT, exist_ok=True)
HERE = os.path.dirname(os.path.abspath(__file__))
TEX = os.path.join(HERE, 'textures')
ROOM = ('plain', 'roof', 'tiles', 'fabric', 'bandrim')  # wspólny atlas sali
SIZE = {'room': (2048, 2048), 'floor': (1280, 1024), 'ceil': (640, 512)}
ALBEDO = {'oak': '#ac8055', 'carpet': '#3e3e40', 'tiles': '#33343a', 'hera': '#898b98', 'fins': '#17181b', 'plenum': '#0b0c0e'}
NO_MAP = ('plain', 'roof', 'fins', 'plenum', 'globe', 'band', 'bandrim', 'bezel', 'ev', 'evglow')  # bez tekstury: puste uv0, lżejszy plik
event = MODE == 'event'

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
col = scene.collection


def material(name, color=None, vertex=False, emit=0.0, image=None, tint=1.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    sh = nt.nodes.new('ShaderNodeEmission' if emit else 'ShaderNodeBsdfDiffuse')
    if emit:
        sh.inputs['Strength'].default_value = emit
    if color is not None:
        sh.inputs['Color'].default_value = (*geom.srgb(color), 1) if isinstance(color, str) else (*color, 1)
    src = None
    if vertex:
        src = nt.nodes.new('ShaderNodeVertexColor')
        src.layer_name = 'Color'
        if tint != 1.0:
            mul = nt.nodes.new('ShaderNodeVectorMath')
            mul.operation = 'SCALE'
            mul.inputs['Scale'].default_value = tint
            nt.links.new(src.outputs[0], mul.inputs[0])
            src = mul
    if image:
        src = nt.nodes.new('ShaderNodeTexImage')
        src.image = bpy.data.images.load(image)
        uv = nt.nodes.new('ShaderNodeUVMap')
        uv.uv_map = 'UVMap'
        nt.links.new(uv.outputs[0], src.inputs[0])
    if src:
        nt.links.new(src.outputs[0], sh.inputs['Color'])
    nt.links.new(sh.outputs[0], out.inputs['Surface'])
    return m


def obj(name, charts, mat):
    pos, faces, uv0, uv1, color, smooth = geom.merge(charts)
    if name in NO_MAP:
        uv0 = np.zeros_like(uv0)
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(p) for p in geom.to_blender(pos)], [], faces)
    loops = np.zeros(len(me.loops), int)
    me.loops.foreach_get('vertex_index', loops)
    for nm, uv in (('UVMap', uv0), ('light', uv1), *zip(('occA', 'occB'), geom.occ_uv(geom.occ_of(charts)))):
        me.uv_layers.new(name=nm).data.foreach_set('uv', uv[loops].astype(np.float32).ravel())
    ca = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
    ca.data.foreach_set('color', np.hstack([color, np.ones((len(color), 1))]).astype(np.float32).ravel())
    me.polygons.foreach_set('use_smooth', smooth)
    me.materials.append(mat)
    ob = bpy.data.objects.new(name, me)
    col.objects.link(ob)
    return ob


# --- siatka ---------------------------------------------------------------------------------------
b = U.build()
# GOLA=1: podłoga bez ruchomych rzeczy (`thing`) i ludzi; aplikacja pokazuje ją tam, gdzie przedmiot zniknął z kadru.
BARE = bool(os.environ.get('GOLA'))
groups = {}
for c in b.charts:
    if BARE and c.occ != geom.NO_OCC:
        continue
    groups.setdefault(c.group, []).append(c)
density = geom.pack([c for g in ROOM for c in groups[g]], SIZE['room'][0], 2)
print('atlas sali', round(density, 1), 'px/m')
PLAN = lambda p: np.stack([(p[:, 0] - U.X0) / (U.X1 - U.X0), (U.Z1 - p[:, 2]) / (U.Z1 - U.Z0)], -1)  # noqa: E731  (v od dołu obrazu)
for g in ('oak', 'carpet', 'fins', 'plenum', 'hera'):
    for c in groups[g]:
        c.uv1 = PLAN(c.pos)

obs = {}
for g, charts in groups.items():
    if g in ('plain', 'roof', 'fabric'):
        m = material(g, vertex=True, tint=.53 if g == 'fabric' else 1.0)
    elif g in ALBEDO:
        m = material(g, ALBEDO[g])
    elif g == 'bandrim':
        m = material(g, '#101114')
    else:
        m = material(g, (1, 1, 1))
    obs[g] = obj(g, charts, m)


def card(name, s, uv, mat, both=False):
    """Prostokątny ekran z `c`, `rot`, `w`, `h`; uv = (u0, v0, u1, v1) w układzie Blendera."""
    bb = geom.Builder()
    bb.at(*s['c'], s['rot'])
    bb.thing(*s.get('occ', ()))
    w, h = s['w'] / 2, s['h'] / 2
    u0, v0, u1, v1 = uv
    bb.add(name, [(-w, -h, .03), (w, -h, .03), (w, h, .03), (-w, h, .03)], [(0, 0), (1, 0), (1, 1), (0, 1)], [(0, 1, 2, 3)], (1, 1, 1),
           uv0=[(u0, v0), (u1, v0), (u1, v1), (u0, v1)])
    return bb.charts


# Atlas ekranów 1024×768: LED (góra 512), niżej promo 512×256 i tablica 512×256 (pakuj.py).
A_LED, A_PROMO, A_BOARD = (0, 1 / 3, 1, 1), (0, 0, .5, 1 / 3), (.5, 0, 1, 1 / 3)
screens = [c for s, uv in zip(U.PROMO, (A_PROMO, A_LED, A_BOARD)) for c in card('s', s, uv, None)] + [c for s in U.BOARDS for c in card('s', s, A_BOARD, None)]
screens += [c for i, s in enumerate(U.MONITORS) for c in card('s', s, A_PROMO if i == 1 else A_BOARD, None)]
leds = card('s', U.LED, A_LED, None) + card('s', U.LED2, A_PROMO, None)
atlas = os.path.join(OUT, 'ekrany-zawody.png' if event else 'ekrany.png')
scr_mat = material('screens', image=atlas, emit=.6 if not event else 1.0) if os.path.exists(atlas) else material('screens', (.1, .2, .4), emit=.5)
obs['screens'] = obj('screens', screens, scr_mat)
bezel = geom.Builder()
for s in U.PROMO + U.BOARDS:
    bezel.at(*s['c'], s['rot'])
    bezel.box('plain', 0, -s['h'] / 2 - .012, 0, s['w'] + .024, s['h'] + .024, .05, '#0e0f11', skip='k')

# Widok za oknami: łuk r = 45 (kąt 195–345° i ten sam łuk za oknem na +X).
ext = geom.Builder()
N = 96
pos, uv, faces = [], [], []
for i in range(N + 1):
    a = math.radians(10 + 360 * i / N)
    for j, y in enumerate((-9, 24)):
        pos.append((45 * math.cos(a), y, 45 * math.sin(a)))
        uv.append((2 * i / N, j))
for i in range(N):
    k = 2 * i
    faces.append((k, k + 2, k + 3, k + 1))
ext.add('ext', pos, uv, faces, (1, 1, 1), uv0=uv)
# ziemia pod oknami, żeby z góry nie było widać końca świata
pos, uv, faces = [], [], []
for i in range(N + 1):
    a = 2 * math.pi * i / N
    for r in (12, 45):
        pos.append((r * math.cos(a), -9, r * math.sin(a)))
        uv.append((2 * i / N, .02))
for i in range(N):
    k = 2 * i
    faces.append((k, k + 2, k + 3, k + 1))
ext.add('ext', pos, uv, faces, (1, 1, 1), uv0=uv)

if MODE == 'glb':
    leds_ob = obj('led', leds, scr_mat)
    obj('ext', ext.charts, scr_mat)
    obj('bezel', bezel.charts, material('bezel', '#0e0f11'))
    # Materiały sali nie liczą światła, więc normalne czyta tylko połysk dębu i płytek oraz szyba śluzy; reszta ma stałą.
    for o in scene.objects:
        if o.type == 'MESH' and o.name not in ('oak', 'tiles', 'aglass'):
            o.data.normals_split_custom_set([(0, 0, 1)] * len(o.data.loops))
    bpy.ops.object.select_all(action='SELECT')
    path = os.path.join(OUT, 'hala-raw.glb')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_yup=True, export_animations=False,
                              export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_materials='PLACEHOLDER',
                              export_active_vertex_color_when_no_material=True, export_tangents=False)
    print('GOTOWE', path, os.path.getsize(path))
    sys.exit(0)

# --- światło --------------------------------------------------------------------------------------
B = lambda p: tuple(geom.to_blender(np.asarray(p, float)))  # noqa: E731
rnd = np.random.default_rng(5)


def light(kind, pos, aim, watts, color, size=(.1, .1), cone=70, blend=.5, soft=.05):
    d = bpy.data.lights.new('l', kind)
    d.energy = watts
    d.color = geom.srgb(color)
    if kind == 'AREA':
        d.shape, d.size, d.size_y = 'RECTANGLE', *size
    else:
        d.shadow_soft_size = soft
        d.spot_size, d.spot_blend = math.radians(cone), blend
    o = bpy.data.objects.new('l', d)
    col.objects.link(o)
    from mathutils import Vector
    o.location = B(pos)
    o.rotation_euler = (Vector(B(aim)) - Vector(B(pos))).to_track_quat('-Z', 'Y').to_euler()
    o.visible_camera = False
    return o


area = lambda L, w, h: math.pi * w * h * L  # noqa: E731
WARM, NEUT, DAY, COOL, RED = '#ffe7ce', '#fff1e0', '#e4eeff', '#cfe0ff', '#ff2721'


def spots(name, watts, color, cone, every=1):
    for i, (p, a) in enumerate(U.HEADS[name]):
        if i % every == 0:
            light('SPOT', np.array(p) + (0, -.1, 0), np.array(a, float) + rnd.normal(0, .08, 3) * (1, 0, 1), watts * rnd.uniform(.9, 1.1), color, cone=cone)


lintel = []  # świecą tylko na beton; przy suficie robiły smugę na rastrze
bright = float(os.environ.get('MOC', 1))
LEDGE = 6 if event else 10  # radiancja światła przy ławce, dobrana próbą
MX, MZ, WX, WZ = (U.X0 + U.X1) / 2, (U.Z0 + U.Z1) / 2, U.X1 - U.X0, U.Z1 - U.Z0
if not event:
    for x0, x1, _ in U.BAYS:
        x, w = (x0 + x1) / 2, x1 - x0 - .2
        light('AREA', (x, 2.0, U.Z0 - .15), (x, 1.7, 0), area(4.3, w, 3.2) * bright, DAY, (w, 3.2))
    light('AREA', (U.X1 + .12, 2.0, -8.9), (0, 1.8, -8.9), area(3.2, 1.3, 3.2) * bright, DAY, (1.3, 3.2))
    spots('T3', 520, WARM, 78)
    spots('T1', 520, WARM, 88)
    spots('T2', 300, WARM, 78)
    spots('T4', 260, NEUT, 80)
    spots('T5', 190, NEUT, 80)
    spots('T6', 230, NEUT, 92)
    for x in (-3.6, -1.2, 1.2, 10.4, 12.6):
        light('SPOT', (x, 3.55, 9.8), (x, 1.6, 11.95), 260, NEUT, cone=80)
    for z, w in ((-7, 130), (-4.8, 120), (-2.6, 130), (-.4, 130), (1.8, 150), (4.1, 260)):  # ściana i łuki nad trybuną, kotara
        light('SPOT', (12.2, 3.7, z), (15, 2.0, z), w * rnd.uniform(.95, 1.05), NEUT, cone=78, blend=1)
    for z, w in ((-8.4, 330), (-5.6, 360), (-2.8, 420), (0, 480), (2.8, 440), (5.6, 380), (8.6, 300), (10.8, 230)):
        light('SPOT', (-10.5, 4.4 if z < U.ZS else 3.6, z), (-13.2, 1.9, z), w * rnd.uniform(1.0, 1.4), WARM, cone=110, blend=1, soft=.2)
    light('AREA', (12.0, 3.86, -2.4), (12.0, 0, -2.4), area(1.0, 1.6, 10), NEUT, (1.6, 10))
    light('AREA', (12.4, 3.66, 9.6), (12.4, 0, 9.6), area(1.2, 2.4, 3), NEUT, (2.4, 3))  # zaplecze baru
    light('AREA', (-1.5, 3.66, 10), (-1.5, 0, 10), area(.55, 22, 1.6), NEUT, (22, 1.6))
    for x, w in ((-8.8, 7), (0, 7), (6.4, 5)):  # beton nad oknami, z dala od uskoku przy x = 9,4
        lintel.append(light('AREA', (x, 4.2, -7.4), (x, 4.05, -9.8), 9.3 * w, NEUT, (w, .4)))
    light('AREA', (-3.45, 1.5, 7.75), (-2.95, .22, 6.85), area(LEDGE, 4.6, .3), NEUT, (4.6, .3))  # bok ławki od strony ściany, z bliska: spod sufitu trzeba by prześwietlić podłogę
    tube_l, globe_l = 3.0, 2.5
else:
    light('AREA', (-12.5, 2.25, 0), (0, 2.1, 0), area(3.0, 7.6, 3.8), '#ff5a90', (7.6, 3.8))
    light('AREA', (6.5, 2.2, -9.2), (6.5, 2.0, 0), area(1.8, 5, 2.8), '#8ab6ff', (5, 2.8))
    light('AREA', (-1.2, 2.55, 11.8), (-1.2, 2.2, 0), area(1.3, 4.5, .82), '#8ab6ff', (4.5, .82))
    # Rozproszone tło sali: bez niego cienie były czarne, a na zdjęciach z pokazu widać w nich ludzi.
    light('AREA', (MX, 4.35, MZ), (MX, 0, MZ), area(.32, WX - 5, WZ - 4), '#e3e8ea', (WX - 5, WZ - 4))
    light('AREA', (MX, 2.6, MZ), (MX, 5, MZ), area(.22, WX - 5, WZ - 4), '#e3e8ea', (WX - 5, WZ - 4))
    for x, z in ((-12.2, 6.9), (-12.2, -6.7), (-5, 11.0), (0, -9.2)):  # miękkie światło od ścian: plecy ludzi i mebli nie mogą być czarne
        light('AREA', (x, 3.2, z), (0, 1.2, 0), area(.45, 3, 1), '#e9e6ea', (3, 1))
    for p, aim in U.WASH:  # czerwień na krawędzi otworu; start przed obudową lampy
        d = np.array(aim) - np.array(p)
        light('SPOT', np.array(p) + d * .45 / np.linalg.norm(d), aim, 500, RED, cone=95, blend=1, soft=.4)
    for ang in (120, 210, 300):
        a = math.radians(ang)
        light('SPOT', (3.35 * math.cos(a), 4.5, 3.35 * math.sin(a)), (0, 1.0, 0), 700, '#fff3e7', cone=48)
    spots('T3', 330, WARM, 74, 2)
    spots('T1', 330, WARM, 84, 2)
    spots('T2', 240, WARM, 76, 2)
    spots('T5', 200, NEUT, 80, 2)
    # Trybuna: światło z przodu i z góry, żeby było widać twarze, ale ciemniej niż przy komorze.
    spots('T6', 105, '#ffeedd', 95)
    light('AREA', (9.7, 3.6, -2.7), (13.2, 1.2, -2.7), area(.75, 9.5, .8), '#f3e9e4', (9.5, .8))
    for z in (-6.8, -4.6, -.6, 1.6):
        light('SPOT', (12.4, 3.7, z), (15, 2.1, z), 60, '#e4ecf8', cone=80, blend=1, soft=.2)
    light('SPOT', (12.6, 3.75, 4.1), (14.8, 1.8, 4.1), 230, RED, cone=85)
    light('AREA', (12.4, 3.66, 8.4), (12.4, 0, 8.4), area(.6, 2.4, 4), WARM, (2.4, 4))  # zaplecze baru
    for x in (-11, -6.5, -1.5, 2.5, 11.8):
        light('SPOT', (x, 4.3 if x < 9 else 3.6, -6.8), (x, 2.4 if x < 9 else 1.8, -9.9), 95, COOL, cone=130 if x < 9 else 85, blend=1, soft=.2)
    for x in (-11.4, -8, -5.4, -2, 2.4, 5.6, 8.6):
        light('SPOT', (x, 3.5, 9.6), (x, 1.5, 11.95), 125, COOL, cone=88, blend=1)
    for z in (5.4, 6.7, 10.4):
        light('SPOT', (-10.6, 4.4 if z < U.ZS else 3.6, z), (-13.2, 1.9, z), 130, '#ffb9c4', cone=110, blend=1, soft=.2)
    light('SPOT', (-8.6, 4.35, -6.6), (-12.0, 1.0, -7.4), 420, '#fff0e2', cone=62, blend=.8, soft=.15)  # podium i ścianka
    for x, z in U.PANELS:  # panele żarówek
        k = 1 / math.hypot(x, z)
        light('AREA', (x - .1 * x * k, 2.05, z - .1 * z * k), (0, 1.4, 0), 40, '#ffe0c8', (.6, .6))
    for x, z, c in U.HEADS_EV:  # ruchome głowy
        k = .5 / math.hypot(x, z)
        light('SPOT', (x - x * k, 2.33, z - z * k), (0, 3.1, 0), 260, c, cone=22, blend=.4)
    light('AREA', (-3.45, 1.5, 7.75), (-2.95, .22, 6.85), area(LEDGE, 4.6, .3), '#e6e6ee', (4.6, .3))  # bok ławki od strony ściany, z bliska: spod sufitu trzeba by prześwietlić podłogę
    tube_l, globe_l = 1.1, .25


def replace(name, mat):
    if name in obs:  # przy GOLA brakuje lamp i śluzy
        obs[name].data.materials[0] = mat


replace('band', material('band', '#fffcf6', emit=tube_l))
replace('globe', material('globe', NEUT, emit=globe_l))
replace('lamp', material('lamp', WARM, emit=.01))
if 'aglass' in obs:
    obs['aglass'].hide_render = True
bez = obj('bezel', bezel.charts, material('bezel', '#0e0f11'))

vertex_bake, people = [], []
if event:
    ev = U.event_props()
    if BARE:
        ev.charts = [c for c in ev.charts if c.occ == geom.NO_OCC]
    vertex_bake.append(obj('ev', [c for c in ev.charts if c.group == 'ev'], material('ev', vertex=True)))
    glow = [c for c in ev.charts if c.group == 'evglow']
    evglow = obj('evglow', glow, material('evglow', vertex=True)) if glow else None
    if '--widzowie' in sys.argv and not BARE:
        i = sys.argv.index('--widzowie')
        import widzowie
        crowd, phones = widzowie.place(sys.argv[i + 1], sys.argv[i + 2], col, material)
        vertex_bake.append(crowd)
        people = [crowd, phones]

# --- wypał ----------------------------------------------------------------------------------------
scene.render.engine = 'CYCLES'
cy = scene.cycles
cy.device, cy.samples = 'CPU', SPP
cy.max_bounces, cy.diffuse_bounces = 6, 5
cy.sample_clamp_indirect = 3
cy.caustics_reflective = cy.caustics_refractive = False
cy.use_adaptive_sampling = False
scene.world = bpy.data.worlds.new('w')
scene.world.use_nodes = True
scene.world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0
bk = scene.render.bake
bk.margin = 0
bk.use_clear = False
bk.use_pass_direct = bk.use_pass_indirect = True
bk.use_pass_color = False


def denoise(img, mask):
    """Dziury wypełnione najbliższym sąsiadem, potem OIDN (filtr map światła)."""
    import pyoidn
    from scipy.ndimage import distance_transform_edt
    idx = distance_transform_edt(~mask, return_distances=False, return_indices=True)
    img = np.ascontiguousarray(img[tuple(idx)].astype(np.float32))
    out = np.zeros_like(img)
    dev = pyoidn.Device()
    dev.commit()
    f = pyoidn.Filter(dev, pyoidn.OIDN_FILTER_TYPE_RT_LIGHTMAP)
    f.set_image(pyoidn.OIDN_IMAGE_COLOR, img, pyoidn.OIDN_FORMAT_FLOAT3, img.shape[1], img.shape[0])
    f.set_image(pyoidn.OIDN_IMAGE_OUTPUT, out, pyoidn.OIDN_FORMAT_FLOAT3, img.shape[1], img.shape[0])
    f.commit()
    f.execute()
    out = np.clip(out, 0, None)
    return out[tuple(distance_transform_edt(~mask, return_distances=False, return_indices=True))]


def bake(name, targets, div=1):
    t = time.time()
    w, h = (s // div for s in SIZE[name])
    im = bpy.data.images.new(name, w, h, float_buffer=True, alpha=False)
    im.colorspace_settings.name = 'Non-Color'
    im.pixels.foreach_set(np.full(w * h * 4, -1, np.float32))
    bpy.ops.object.select_all(action='DESELECT')
    for o in targets:
        o.select_set(True)
        o.data.uv_layers.active = o.data.uv_layers['light']
        o.data.uv_layers['light'].active_render = True
        nt = o.data.materials[0].node_tree
        n = nt.nodes.new('ShaderNodeTexImage')
        n.image = im
        for x in nt.nodes:
            x.select = False
        n.select = True
        nt.nodes.active = n
    bpy.context.view_layer.objects.active = targets[0]
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, use_clear=False, margin=0, uv_layer='light')
    px = np.zeros(w * h * 4, np.float32)
    im.pixels.foreach_get(px)
    px = px.reshape(h, w, 4)[..., :3]
    mask = px[..., 0] >= 0
    np.save(os.path.join(OUT, f'{MODE}-{"bare" if BARE else name}.npy'), denoise(px, mask)[::-1])  # wiersz 0 = góra obrazu
    print(name, 'zapełnienie', round(float(mask.mean()), 2), 'p50/p99', np.percentile(px[mask], (50, 99)).round(3), round(time.time() - t), 's', flush=True)


only = ['floor'] if BARE else os.environ.get('TYLKO', 'floor,ceil,room,verts,pano').split(',')
div = int(os.environ.get('DZIEL', 1))
if 'floor' in only:
    bake('floor', [obs['oak'], obs['carpet']], div)
if 'ceil' in only:
    # Raster jest z blaszek: światło bierze z płaszczyzny zastępczej na jego wysokości.
    px = geom.Builder()
    from shapely.geometry import Point
    U.flat(px, 'proxy', U.GRID.difference(Point(0, 0).buffer(U.HOLE, 48)), U.GRID_Y - .005, '#17181b', False)
    for c in px.charts:
        c.uv1 = PLAN(c.pos)
    proxy = obj('proxy', px.charts, material('proxy', '#17181b'))
    obs['fins'].hide_render = True
    for o in lintel:
        o.hide_render = True
    bake('ceil', [proxy, obs['hera']], div)
    for o in lintel:
        o.hide_render = False
    bpy.data.objects.remove(proxy)
    obs['fins'].hide_render = False
if 'room' in only:
    # Ludzie w aplikacji potrafią zniknąć, więc nie zostawiają cienia na meblach i ścianach (na podłodze tak: jest wersja GOLA).
    for o in people:
        o.visible_shadow = o.visible_diffuse = False
    bake('room', [obs[g] for g in ROOM], div)
    for o in people:
        o.visible_shadow = o.visible_diffuse = True
if 'verts' in only and vertex_bake:
    cy.samples = SPP * 4
    for o in vertex_bake:
        t = time.time()
        me = o.data
        ca = me.color_attributes.new('bake', 'FLOAT_COLOR', 'POINT')
        me.color_attributes.active_color = ca
        bpy.ops.object.select_all(action='DESELECT')
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, target='VERTEX_COLORS')
        n = len(me.vertices)
        lm, alb = np.zeros(n * 4, np.float32), np.zeros(n * 4, np.float32)
        me.color_attributes['bake'].data.foreach_get('color', lm)
        me.color_attributes['Color'].data.foreach_get('color', alb)
        lm, alb = lm.reshape(-1, 4)[:, :3], alb.reshape(-1, 4)[:, :3]
        np.save(os.path.join(OUT, f'event-verts-{o.name}.npy'), lm)
        # Wygładzenie po sąsiadach: światło w rzadkich wierzchołkach dawało na plecach plamy i twarde granice.
        edges = np.zeros(len(me.edges) * 2, int)
        me.edges.foreach_get('vertices', edges)
        e0, e1 = edges[::2], edges[1::2]
        for _ in range(3):
            acc, cnt = np.zeros_like(lm), np.zeros((n, 1))
            for p, q in ((e0, e1), (e1, e0)):
                np.add.at(acc, p, lm[q])
                np.add.at(cnt, p, 1)
            lm = .5 * lm + .5 * np.where(cnt > 0, acc / np.maximum(cnt, 1), lm)
        lm = lm + .04  # najgłębszy cień: żeby nikt nie był czarną plamą
        cloth = getattr(widzowie, 'CLOTH', np.zeros((n, 1))) if o.name == 'crowd' else np.zeros((n, 1))
        out = np.hstack([np.clip(lm * alb, 0, 1), cloth]).astype(np.float32)
        me.color_attributes['Color'].data.foreach_set('color', out.ravel())
        me.color_attributes.active_color = me.color_attributes['Color']
        me.color_attributes.remove(me.color_attributes['bake'])
        print('wierzchołki', o.name, n, 'p50/p99', np.percentile(lm, (50, 99)).round(3), round(time.time() - t), 's', flush=True)
    bpy.ops.object.select_all(action='DESELECT')
    for o in vertex_bake + [evglow] + ([phones] if '--widzowie' in sys.argv else []):
        o.select_set(True)
    path = os.path.join(OUT, 'zawody-raw.glb')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_yup=True, export_animations=False,
                              export_vertex_color='ACTIVE', export_materials='PLACEHOLDER', export_texcoords=True, export_normals=False)
    print('GOTOWE', path, os.path.getsize(path), flush=True)
if 'pano' in only:
    # Panorama ze środka komory (0; 1,6; 0), środek kadru ku +X — tak czyta ją three (EquirectangularReflectionMapping).
    t = time.time()
    replace('band', material('band2', '#fffcf6', emit=1.0 if not event else .6))
    # Dół panoramy: siatka i zwężka nie wchodzą do wypału, a flyer ma dostać z dołu trochę światła.
    px = geom.Builder()
    px.disc('dno', 2.5, -.3, (1, 1, 1), n=40)
    obj('dno', px.charts, material('dno', '#ffffff', emit=.14 if not event else .1))
    replace('lamp', material('lamp2', WARM, emit=12.0))
    ext_img = os.path.join(OUT, 'okna-noc.png' if event else 'okna-dzien.png')
    obj('ext', ext.charts, material('ext', image=ext_img, emit=.5 if event else 3.0))
    if event:
        obj('led', leds, material('led', image=atlas, emit=1.6))
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    col.objects.link(cam)
    scene.camera = cam
    cam.data.type = 'PANO'
    cam.data.panorama_type = 'EQUIRECTANGULAR'
    cam.location = B((0, 1.6, 0))
    cam.rotation_euler = (math.pi / 2, 0, -math.pi / 2)
    scene.render.resolution_x, scene.render.resolution_y = 1024, 512
    cy.samples = SPP * 2
    cy.use_denoising = True
    scene.view_settings.view_transform = 'Raw'
    scene.render.image_settings.file_format = 'OPEN_EXR'
    scene.render.image_settings.color_depth = '32'
    scene.render.filepath = os.path.join(OUT, f'{MODE}-pano.exr')
    bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(scene.render.filepath)
    im.colorspace_settings.name = 'Non-Color'
    px = np.zeros(1024 * 512 * 4, np.float32)
    im.pixels.foreach_get(px)
    np.save(os.path.join(OUT, f'{MODE}-pano.npy'), px.reshape(512, 1024, 4)[::-1, :, :3])
    print('panorama', round(time.time() - t), 's', flush=True)
json.dump({'density': density}, open(os.path.join(OUT, 'info.json'), 'w'))
