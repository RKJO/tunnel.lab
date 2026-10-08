"""
Wizualizacje awatarów (makiety dla właściciela, 2026-10-08): ciało z MPFB2 (MakeHuman, CC0) + rig Mixamo
z MPFB, kombinezon jako strefy materiałów na siatce ciała (baza / wzmocnienia / rękawice / buty), lamówka
i zamek jako rurki wzdłuż szwów, kask full face, buty, dla skydivera kontener z uprzężą. Studio jak w
referencji (szare tło, trzy światła).

  blender -b --python mock.py -- --variant tunnel --palette white --out DIR [--preview] [--samples 48]
                                  [--res 900x1200] [--views front34,side,back] [--glb plik.glb]

Wymaga rozszerzenia MPFB (bl_ext.user_default.mpfb). Blender: Z w górę, przód postaci = -Y, lewa = +X.
"""
import argparse
import math
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector

from bl_ext.user_default.mpfb.services.humanservice import HumanService
from bl_ext.user_default.mpfb.services.targetservice import TargetService

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
ap = argparse.ArgumentParser()
ap.add_argument('--variant', default='tunnel', choices=['tunnel', 'skydiver', 'fun'])
ap.add_argument('--palette', default='white', choices=['white', 'black', 'fun'])
ap.add_argument('--out', required=True)
ap.add_argument('--preview', action='store_true', help='Workbench zamiast Cycles')
ap.add_argument('--samples', type=int, default=48)
ap.add_argument('--res', default='900x1200')
ap.add_argument('--views', default='front34,side,back')
ap.add_argument('--glb', default=None, help='eksport ciała z rigiem do GLB (bez kasku/butów)')
ap.add_argument('--tag', default=None)
args = ap.parse_args(argv)
OUT = Path(args.out)
OUT.mkdir(parents=True, exist_ok=True)
TAG = args.tag or f'{args.variant}-{args.palette}'
RES = tuple(int(v) for v in args.res.split('x'))

PALETTES = {
    # referencja: biały Poly Stretch, czarna Cordura, pomarańczowa lamówka, biały kask, niebieska uprząż
    'white': dict(base='#EDEDEA', accent='#F0821E', reinf='#1B1B1E', zipper='#1B1B1E', helmet='#F3F3F0',
                  visor='#0C0E12', glove='#E6E6E2', boot='#141518', sole='#2A2B2E', strap='#2C5FD6',
                  container='#17181C', container_top='#2C5FD6'),
    # czarny kombinezon z akcentem Made4 (#EF3B24 — dzisiejszy kask w aplikacji)
    'black': dict(base='#15161A', accent='#EF3B24', reinf='#2C2D33', zipper='#0D0D10', helmet='#121316',
                  visor='#08090B', glove='#1C1D21', boot='#0F1013', sole='#26272B', strap='#2A2B30',
                  container='#101114', container_top='#EF3B24'),
    # „fun”: czerń + limonka + magenta, kask otwarty z goglami
    'fun': dict(base='#1A1B22', accent='#C6FF00', reinf='#FF2D95', zipper='#0D0D10', helmet='#C6FF00',
                visor='#0C0E12', glove='#F2F2F0', boot='#F2F2F0', sole='#2A2B2E', strap='#C6FF00',
                container='#1A1B22', container_top='#FF2D95'),
}
PAL = PALETTES['fun' if args.variant == 'fun' else args.palette]


def srgb(hexcol):
    h = hexcol.lstrip('#')
    r, g, b = (int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))
    lin = lambda c: c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return (lin(r), lin(g), lin(b), 1.0)


def material(name, color, rough=0.7, metal=0.0, coat=0.0, sheen=0.0, bump=0.0, bump_scale=160.0):
    m = bpy.data.materials.new(name)
    m.diffuse_color = srgb(color)  # kolor w podglądzie Workbench (--preview)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes['Principled BSDF']
    bsdf.inputs['Base Color'].default_value = srgb(color)
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    if coat:
        bsdf.inputs['Coat Weight'].default_value = coat
    if sheen:
        bsdf.inputs['Sheen Weight'].default_value = sheen
    if bump:
        # splot tkaniny: drobny szum jako bump
        noise = nt.nodes.new('ShaderNodeTexNoise')
        noise.inputs['Scale'].default_value = bump_scale
        noise.inputs['Detail'].default_value = 3.0
        bmp = nt.nodes.new('ShaderNodeBump')
        bmp.inputs['Strength'].default_value = bump
        bmp.inputs['Distance'].default_value = 0.002
        nt.links.new(noise.outputs['Fac'], bmp.inputs['Height'])
        nt.links.new(bmp.outputs['Normal'], bsdf.inputs['Normal'])
    return m


MATS = {
    'base': material('suit-base', PAL['base'], rough=0.78, sheen=0.35, bump=0.12),
    'reinf': material('suit-reinf', PAL['reinf'], rough=0.62, bump=0.2, bump_scale=420.0),
    'accent': material('suit-accent', PAL['accent'], rough=0.5),
    'zipper': material('suit-zipper', PAL['zipper'], rough=0.35, metal=0.2),
    'glove': material('glove', PAL['glove'], rough=0.7, bump=0.1, bump_scale=300.0),
    'boot': material('boot', PAL['boot'], rough=0.7, bump=0.15, bump_scale=200.0),
    'sole': material('sole', PAL['sole'], rough=0.85),
    'helmet': material('helmet', PAL['helmet'], rough=0.12, coat=0.6),
    'visor': material('visor', PAL['visor'], rough=0.05, metal=0.35, coat=1.0),
    'trim': material('trim', '#101114', rough=0.4),
    'strap': material('strap', PAL['strap'], rough=0.75, bump=0.15, bump_scale=240.0),
    'container': material('container', PAL['container'], rough=0.7, bump=0.15, bump_scale=240.0),
    'container_top': material('container-top', PAL['container_top'], rough=0.7),
}

# ---------------------------------------------------------------- ciało + rig (MPFB)
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o, do_unlink=True)

macro = TargetService.get_default_macro_info_dict()
# dorosły, wysportowany, lekko męski — jeden wzorzec ciała dla wszystkich (właściciel: jedno ciało, różne kolory)
macro.update(gender=0.95, age=0.5, muscle=0.72, weight=0.46, proportions=0.7, height=0.6)
body = HumanService.create_human(macro_detail_dict=macro)
rig = HumanService.add_builtin_rig(body, 'mixamo')
body.name, rig.name = 'Flyer', 'Flyer.rig'

# bez geometrii pomocniczej (włosy, oczy, rajstopy itd. — maska MPFB „Hide helpers” zastosowana na stałe)
bpy.context.view_layer.objects.active = body
# targety MPFB to shape keys — modyfikatora nie da się zastosować, póki są; wypiekamy miks w siatkę bazową
if me_keys := body.data.shape_keys:
    bpy.ops.object.shape_key_remove(all=True, apply_mix=True)
for mod in list(body.modifiers):
    if mod.type == 'MASK':
        bpy.ops.object.modifier_apply(modifier=mod.name)
me = body.data
me.shade_smooth()

# HeadTop_End dla naszego kontraktu (Flyer.jsx mierzy wzrost HeadTop_End→LeftToeBase)
bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode='EDIT')
eb_head = rig.data.edit_bones['mixamorig:Head']
eb = rig.data.edit_bones.new('mixamorig:HeadTop_End')
eb.head = eb_head.tail.copy()
eb.tail = eb_head.tail + Vector((0, 0, 0.05))
eb.parent = eb_head
bpy.ops.object.mode_set(mode='OBJECT')

B = {b.name: (rig.matrix_world @ b.head_local, rig.matrix_world @ b.tail_local) for b in rig.data.bones}
bone_groups = {vg.index: vg.name for vg in body.vertex_groups if vg.name.startswith('mixamorig:')}
MW = body.matrix_world
verts_w = [MW @ v.co for v in me.vertices]


def dominant(v):
    best, w = None, 0.0
    for g in v.groups:
        if g.group in bone_groups and g.weight > w:
            best, w = bone_groups[g.group], g.weight
    return best


dom = [dominant(v) for v in me.vertices]
HEIGHT = max(p.z for p in verts_w)
print(f'[mock] wzrost siatki {HEIGHT:.3f} m, wierzchołków {len(me.vertices)}')


def seg_t(p, a, b):
    """Parametr rzutu p na odcinek a→b (0 = a, 1 = b)."""
    ab = b - a
    return (p - a).dot(ab) / max(ab.length_squared, 1e-9)


def zone_of_face(poly):
    c = MW @ poly.center
    names = [dom[i] for i in poly.vertices]
    names = [n for n in names if n]
    if not names:
        return 'base'
    bone = max(set(names), key=names.count)
    if 'Hand' in bone:
        return 'glove'
    if bone.endswith('Foot') or bone.endswith('ToeBase'):
        return 'boot'
    for side in ('Left', 'Right'):
        knee, _ = B[f'mixamorig:{side}Leg']
        d = c - knee
        if (d.z / 0.115) ** 2 + (math.hypot(d.x, d.y) / 0.09) ** 2 < 1:
            return 'reinf'
        elbow, _ = B[f'mixamorig:{side}ForeArm']
        if (c - elbow).length < 0.068:
            return 'reinf'
        arm_a, _ = B[f'mixamorig:{side}Arm']
        t = seg_t(c, arm_a, elbow)
        if bone.endswith(f'{side}Arm') and 0.42 <= t <= 0.6:
            return 'reinf'  # opaska na ramieniu
        hand, _ = B[f'mixamorig:{side}Hand']
        t = seg_t(c, elbow, hand)
        if bone.endswith(f'{side}ForeArm') and t >= 0.84:
            return 'reinf'  # mankiet
    neck, _ = B['mixamorig:Neck']
    if bone in ('mixamorig:Neck', 'mixamorig:Head') and c.z < neck.z + 0.06:
        return 'reinf'  # stójka
    return 'base'


slots = ['base', 'reinf', 'glove', 'boot']
for s in slots:
    me.materials.append(MATS[s])
for poly in me.polygons:
    poly.material_index = slots.index(zone_of_face(poly))

# ---------------------------------------------------------------- rurki: lamówka i zamek


def tube(name, pts, radius, mat, offset_n=None):
    cu = bpy.data.curves.new(name, 'CURVE')
    cu.dimensions = '3D'
    cu.bevel_depth = radius
    cu.bevel_resolution = 6
    cu.use_fill_caps = True
    cu.resolution_u = 8
    sp = cu.splines.new('NURBS')
    sp.points.add(len(pts) - 1)
    for p, co in zip(sp.points, pts):
        p.co = (co.x, co.y, co.z, 1.0)
    sp.use_endpoint_u = True
    sp.order_u = 3
    cu.materials.append(mat)
    ob = bpy.data.objects.new(name, cu)
    bpy.context.scene.collection.objects.link(ob)
    return ob


TORSO = {'mixamorig:Hips', 'mixamorig:Spine', 'mixamorig:Spine1', 'mixamorig:Spine2'}


def smooth(pts, k=2):
    """Średnia krocząca po punktach (skrajne wierzchołki plasterków skaczą przód/tył)."""
    out = []
    for i in range(len(pts)):
        win = pts[max(0, i - k):i + k + 1]
        out.append(sum(win, Vector()) / len(win))
    return out


def seam_points(side_sign, z_top, z_bot, step=0.03):
    """Boczny szew: w każdym plasterku wysokości skrajny wierzchołek tułowia/nogi po danej stronie."""
    pts = []
    z = z_top
    leg = 'Left' if side_sign > 0 else 'Right'
    legs = {f'mixamorig:{leg}UpLeg', f'mixamorig:{leg}Leg'}
    while z > z_bot:
        cand = [p for p, n in zip(verts_w, dom) if n and abs(p.z - z) < 0.016 and (n in TORSO or n in legs)]
        if cand:
            p = max(cand, key=lambda q: side_sign * q.x)
            pts.append(Vector((p.x + side_sign * 0.003, p.y, z)))
        z -= step
    return smooth(pts)


def zipper_points(z_top, z_bot, step=0.02):
    pts = []
    z = z_top
    while z > z_bot:
        cand = [p for p, n in zip(verts_w, dom) if n and abs(p.z - z) < 0.011 and abs(p.x) < 0.03
                and (n in TORSO or n == 'mixamorig:Neck')]
        if cand:
            p = min(cand, key=lambda q: q.y)  # najbardziej z przodu
            pts.append(Vector((0.0, p.y - 0.003, z)))
        z -= step
    return smooth(pts, 1)


armpit_z = B['mixamorig:LeftArm'][0].z - 0.06
ankle_z = B['mixamorig:LeftFoot'][0].z + 0.03
for s in (1, -1):
    pts = seam_points(s, armpit_z, ankle_z)
    if len(pts) > 3:
        tube(f'piping{s}', pts, 0.0035, MATS['accent'])
zp = zipper_points(B['mixamorig:Neck'][0].z + 0.02, B['mixamorig:Hips'][0].z - 0.1)
if len(zp) > 3:
    tube('zipper', zp, 0.0028, MATS['zipper'])

# ---------------------------------------------------------------- kask


def add_mesh_object(name, mesh_op, **kw):
    mesh_op(**kw)
    ob = bpy.context.active_object
    ob.name = name
    return ob


head_h, head_t = B['mixamorig:Head']
hc = Vector((0.0, head_h.y - 0.01, head_h.z + 0.085))
helmet = add_mesh_object('helmet', bpy.ops.mesh.primitive_uv_sphere_add, radius=0.119, segments=64,
                         ring_count=40, location=hc)
helmet.scale = (0.93, 1.1, 1.0)
bpy.ops.object.transform_apply(scale=True)
helmet.data.shade_smooth()
if args.variant == 'fun':
    # kask otwarty: górna część kuli + gogle
    hm = helmet.data
    hm.materials.append(MATS['helmet'])
    hm.materials.append(MATS['trim'])
    for poly in hm.polygons:
        n = poly.normal
        if n.z < -0.05 or (n.y < -0.25 and n.z < 0.35):
            poly.material_index = 1  # dół i twarz: „wycięte” — ciemne wnętrze
    goggles = add_mesh_object('goggles', bpy.ops.mesh.primitive_torus_add, major_radius=0.062, minor_radius=0.02,
                              location=hc + Vector((0, -0.11, 0.01)), rotation=(math.radians(90), 0, 0))
    goggles.scale = (1.35, 1.0, 0.8)
    goggles.data.materials.append(MATS['trim'])
    lens = add_mesh_object('lens', bpy.ops.mesh.primitive_uv_sphere_add, radius=0.075, segments=48, ring_count=24,
                           location=hc + Vector((0, -0.06, 0.01)))
    lens.scale = (1.15, 0.75, 0.62)
    lens.data.shade_smooth()
    lens.data.materials.append(MATS['visor'])
else:
    hm = helmet.data
    hm.materials.append(MATS['helmet'])
    hm.materials.append(MATS['visor'])
    hm.materials.append(MATS['trim'])
    for poly in hm.polygons:
        n = poly.normal
        if n.y < -0.4 and -0.28 < n.z < 0.56:
            poly.material_index = 1  # wizjer
        elif n.y < -0.28 and -0.36 < n.z < 0.66:
            poly.material_index = 2  # ciemna ramka wizjera
    sub = helmet.modifiers.new('sub', 'SUBSURF')
    sub.levels = sub.render_levels = 1

# ---------------------------------------------------------------- buty
for side in ('Left', 'Right'):
    fv = [p for p, n in zip(verts_w, dom) if n in (f'mixamorig:{side}Foot', f'mixamorig:{side}ToeBase')]
    if not fv:
        continue
    lo = Vector((min(p.x for p in fv), min(p.y for p in fv), min(p.z for p in fv)))
    hi = Vector((max(p.x for p in fv), max(p.y for p in fv), max(p.z for p in fv)))
    size = hi - lo
    c = (lo + hi) / 2
    # niski but: kopia ścian stopy napompowana o 1 cm wzdłuż normalnych (kształt stopy, nie klocek)
    foot_bones = {f'mixamorig:{side}Foot', f'mixamorig:{side}ToeBase'}
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.faces.ensure_lookup_table()
    drop = [f for f in bm.faces if not all(dom[v.index] in foot_bones for v in f.verts)]
    bmesh.ops.delete(bm, geom=drop, context='FACES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    bmesh.ops.scale(bm, vec=(1.06, 1.04, 1.0), verts=bm.verts)
    bootmesh = bpy.data.meshes.new(f'boot{side}')
    bm.to_mesh(bootmesh)
    bm.free()
    boot = bpy.data.objects.new(f'boot{side}', bootmesh)
    bpy.context.scene.collection.objects.link(boot)
    boot.matrix_world = MW.copy()
    boot.location.z -= 0.004
    disp = boot.modifiers.new('inflate', 'DISPLACE')
    disp.strength = 0.011
    disp.mid_level = 0.0
    sub = boot.modifiers.new('sub', 'SUBSURF')
    sub.levels = sub.render_levels = 1
    bootmesh.shade_smooth()
    bootmesh.materials.append(MATS['boot'])
    sole = add_mesh_object(f'sole{side}', bpy.ops.mesh.primitive_cube_add, size=1.0,
                           location=(c.x, c.y - 0.006, lo.z + 0.006))
    sole.scale = (size.x + 0.044, size.y + 0.056, 0.024)
    bpy.ops.object.transform_apply(scale=True)
    bev = sole.modifiers.new('bev', 'BEVEL')
    bev.width = 0.01
    bev.segments = 4
    sole.data.materials.append(MATS['sole'])

# ---------------------------------------------------------------- skydiver: luźniejszy kombinezon, kontener, uprząż
if args.variant == 'skydiver':
    vg = body.vertex_groups.new(name='suit')
    idx = [v.index for v, n in zip(me.vertices, dom)
           if n and 'Hand' not in n and not n.endswith('Foot') and not n.endswith('ToeBase')
           and n not in ('mixamorig:Head', 'mixamorig:HeadTop_End')]
    vg.add(idx, 1.0, 'REPLACE')
    disp = body.modifiers.new('loose', 'DISPLACE')
    disp.vertex_group = 'suit'
    disp.strength = 0.012
    disp.mid_level = 0.0
    tex = bpy.data.textures.new('wrinkles', 'CLOUDS')
    tex.noise_scale = 0.07
    tex.noise_depth = 2
    wr = body.modifiers.new('wrinkles', 'DISPLACE')
    wr.vertex_group = 'suit'
    wr.texture = tex
    wr.strength = 0.009
    wr.mid_level = 0.5
    # armatura na końcu stosu
    for mod in list(body.modifiers):
        if mod.type == 'ARMATURE':
            bpy.ops.object.modifier_move_to_index(modifier=mod.name, index=len(body.modifiers) - 1)

    sp2 = B['mixamorig:Spine2'][0]
    sp1 = B['mixamorig:Spine1'][0]
    torso = [p for p, n in zip(verts_w, dom) if n in TORSO and abs(p.z - sp1.z) < 0.12]
    back_y = max(p.y for p in torso)
    front_y = min(p.y for p in torso)
    cz = sp1.z + 0.06
    cont = add_mesh_object('container', bpy.ops.mesh.primitive_cube_add, size=1.0,
                           location=(0.0, back_y + 0.085, cz))
    cont.scale = (0.33, 0.17, 0.44)
    bpy.ops.object.transform_apply(scale=True)
    cont.data.shade_smooth()
    bev = cont.modifiers.new('bev', 'BEVEL')
    bev.width = 0.05
    bev.segments = 8
    cont.data.materials.append(MATS['container'])
    cont.data.materials.append(MATS['container_top'])
    for poly in cont.data.polygons:
        if (cont.matrix_world @ poly.center).z > cz + 0.13:
            poly.material_index = 1
    sh_z = B['mixamorig:LeftShoulder'][0].z
    chest_z = sp2.z - 0.02
    hip_z = B['mixamorig:Hips'][0].z - 0.02
    for s in (1, -1):
        pts = [Vector((s * 0.1, back_y + 0.03, cz + 0.2)), Vector((s * 0.11, back_y - 0.02, sh_z + 0.07)),
               Vector((s * 0.1, front_y - 0.006, chest_z + 0.02)), Vector((s * 0.1, front_y - 0.004, chest_z - 0.12)),
               Vector((s * 0.1, front_y + 0.0, hip_z)), Vector((s * 0.13, back_y - 0.03, hip_z - 0.04)),
               Vector((s * 0.1, back_y + 0.03, cz - 0.2))]
        tube(f'strap{s}', pts, 0.013, MATS['strap'])
        # pas udowy: okrąg wokół uda
        up = B[f'mixamorig:{"Left" if s > 0 else "Right"}UpLeg'][0]
        z = up.z - 0.14
        ring = [p for p, n in zip(verts_w, dom) if n == f'mixamorig:{"Left" if s > 0 else "Right"}UpLeg'
                and abs(p.z - z) < 0.012]
        if ring:
            cx = sum(p.x for p in ring) / len(ring)
            cy = sum(p.y for p in ring) / len(ring)
            r = max(math.hypot(p.x - cx, p.y - cy) for p in ring) + 0.012
            circ = [Vector((cx + r * math.cos(a), cy + r * math.sin(a), z)) for a in
                    [i / 24 * 2 * math.pi for i in range(25)]]
            tube(f'legstrap{s}', circ, 0.012, MATS['strap'])
    chest = [Vector((-0.1, front_y - 0.012, chest_z - 0.03)), Vector((0.0, front_y - 0.018, chest_z - 0.03)),
             Vector((0.1, front_y - 0.012, chest_z - 0.03))]
    tube('cheststrap', chest, 0.011, MATS['strap'])

# ---------------------------------------------------------------- studio
scene = bpy.context.scene
world = bpy.data.worlds.new('studio')
scene.world = world
world.use_nodes = True
bg = world.node_tree.nodes['Background']
bg.inputs['Color'].default_value = (0.09, 0.09, 0.095, 1.0)
bg.inputs['Strength'].default_value = 1.0

target = bpy.data.objects.new('target', None)
scene.collection.objects.link(target)
target.location = (0.0, 0.0, HEIGHT * 0.53)


def track(ob):
    c = ob.constraints.new('TRACK_TO')
    c.target = target
    c.track_axis = 'TRACK_NEGATIVE_Z'
    c.up_axis = 'UP_Y'


def light(name, loc, energy, size, color=(1, 1, 1)):
    l = bpy.data.lights.new(name, 'AREA')
    l.energy = energy
    l.size = size
    l.color = color
    ob = bpy.data.objects.new(name, l)
    scene.collection.objects.link(ob)
    ob.location = loc
    track(ob)
    return ob


light('key', (-2.6, -3.2, 3.2), 1100, 2.2, (1.0, 0.97, 0.93))
light('fill', (3.2, -2.6, 1.4), 350, 3.0, (0.9, 0.94, 1.0))
light('rim', (1.4, 3.2, 2.6), 700, 1.5)

cam_data = bpy.data.cameras.new('cam')
cam_data.lens = 55
cam = bpy.data.objects.new('cam', cam_data)
scene.collection.objects.link(cam)
scene.camera = cam
track(cam)

scene.render.resolution_x, scene.render.resolution_y = RES
scene.render.image_settings.file_format = 'PNG'
if args.preview:
    scene.render.engine = 'BLENDER_WORKBENCH'
    scene.display.shading.light = 'STUDIO'
    scene.display.shading.color_type = 'MATERIAL'
else:
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = args.samples
    scene.cycles.use_denoising = True
    scene.render.use_persistent_data = True
scene.view_settings.view_transform = 'AgX'
scene.view_settings.look = 'AgX - Medium High Contrast'

D = HEIGHT * 2.55
VIEWS = {
    'front34': (-math.sin(math.radians(35)) * D, -math.cos(math.radians(35)) * D, HEIGHT * 0.58),
    'front': (0.0, -D, HEIGHT * 0.58),
    'side': (-D, 0.0, HEIGHT * 0.56),
    'back': (math.sin(math.radians(20)) * D, math.cos(math.radians(20)) * D, HEIGHT * 0.58),
}
for view in args.views.split(','):
    cam.location = VIEWS[view]
    scene.render.filepath = str(OUT / f'{TAG}-{view}.png')
    bpy.ops.render.render(write_still=True)
    print('[mock] zapisano', scene.render.filepath)

if args.glb:
    bpy.ops.object.select_all(action='DESELECT')
    body.select_set(True)
    rig.select_set(True)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.export_scene.gltf(filepath=args.glb, export_format='GLB', use_selection=True, export_yup=True,
                              export_apply=True, export_animations=False, export_skins=True,
                              export_materials='EXPORT')
    print('[mock] GLB', args.glb)
bpy.ops.wm.save_as_mainfile(filepath=str(OUT / f'{TAG}.blend'))
