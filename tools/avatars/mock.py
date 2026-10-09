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
ap.add_argument('--helmet', default=None, choices=['g3', 'round', 'open'],
                help='kształt kasku (domyślnie g3; fun → open)')
ap.add_argument('--gender', default='m', choices=['m', 'f'])
args = ap.parse_args(argv)
OUT = Path(args.out)
OUT.mkdir(parents=True, exist_ok=True)
TAG = args.tag or f'{args.variant}-{args.palette}' + ('-f' if args.gender == 'f' else '')
RES = tuple(int(v) for v in args.res.split('x'))
# Eksport do aplikacji: rzadsze rurki i sfery kasku (budżet przeglądarki), rendery: gęste
TUBE_RES = (2, 3) if args.glb else (6, 8)  # (bevel_resolution, resolution_u)
HELMET_RES = (64, 48) if args.glb else (96, 72)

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


def material(name, color, rough=0.7, metal=0.0, coat=0.0, sheen=0.0, bump=0.0, bump_scale=160.0, spec=0.5):
    """`spec` = Specular IOR Level: tkaniny 0,2, bo przy czerni (albedo < 1 %) domyślne 4 % odbicia
    dielektryka rozmyte chropowatością dawało szary kombinezon zamiast czarnego."""
    m = bpy.data.materials.new(name)
    m.diffuse_color = srgb(color)  # kolor w podglądzie Workbench (--preview)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes['Principled BSDF']
    bsdf.inputs['Base Color'].default_value = srgb(color)
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    bsdf.inputs['Specular IOR Level'].default_value = spec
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
    # bez sheen: test kul 2026-10-09 — już 0,12 rozjaśniało czerń do szarości (warstwa sheen w Principled 4.x
    # jest mocna); czerń trzyma się przy spec ≤ 0,2
    'base': material('suit-base', PAL['base'], rough=0.78, bump=0.12, spec=0.15),
    'reinf': material('suit-reinf', PAL['reinf'], rough=0.62, bump=0.2, bump_scale=420.0, spec=0.2),
    'accent': material('suit-accent', PAL['accent'], rough=0.5, spec=0.3),
    'zipper': material('suit-zipper', PAL['zipper'], rough=0.35, metal=0.2),
    'glove': material('glove', PAL['glove'], rough=0.7, bump=0.1, bump_scale=300.0, spec=0.15),
    'boot': material('boot', PAL['boot'], rough=0.7, bump=0.15, bump_scale=200.0, spec=0.2),
    'sole': material('sole', PAL['sole'], rough=0.85, spec=0.2),
    'helmet': material('helmet', PAL['helmet'], rough=0.12, coat=0.6),
    'visor': material('visor', PAL['visor'], rough=0.05, metal=0.35, coat=1.0),
    'trim': material('trim', '#101114', rough=0.4),
    'vent': material('vent', '#040405', rough=0.9),
    'strap': material('strap', PAL['strap'], rough=0.75, bump=0.15, bump_scale=240.0, spec=0.2),
    'container': material('container', PAL['container'], rough=0.7, bump=0.15, bump_scale=240.0, spec=0.2),
    'container_top': material('container-top', PAL['container_top'], rough=0.7, spec=0.2),
    'cutaway': material('cutaway', '#D7262A', rough=0.8, bump=0.1, bump_scale=300.0, spec=0.2),
    'ring': material('ring', '#9A9EA3', rough=0.3, metal=1.0),
}

# ---------------------------------------------------------------- ciało + rig (MPFB)
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o, do_unlink=True)

macro = TargetService.get_default_macro_info_dict()
# dorosły, wysportowany; dwa ciała (m/f), różne kolory kombinezonu per flyer
if args.gender == 'f':
    macro.update(gender=0.08, age=0.5, muscle=0.58, weight=0.48, proportions=0.7, height=0.5)
    macro.update({k: v for k, v in dict(cupsize=0.55, firmness=0.65).items() if k in macro})
else:
    macro.update(gender=0.95, age=0.5, muscle=0.72, weight=0.46, proportions=0.7, height=0.6)
print('[mock] makra MPFB:', ', '.join(f'{k}={v}' for k, v in sorted(macro.items())))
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
    # stójka: pas wysokości, nie dominacja kości (wagi Neck/Spine2 mieszają się i dawały zygzak)
    if neck.z - 0.012 < c.z < neck.z + 0.06 and bone in ('mixamorig:Neck', 'mixamorig:Head', 'mixamorig:Spine2'):
        return 'reinf'
    return 'base'


slots = ['base', 'reinf', 'glove', 'boot']
for s in slots:
    me.materials.append(MATS[s])
for poly in me.polygons:
    poly.material_index = slots.index(zone_of_face(poly))

# Pod kombinezonem nie widać anatomii bazowego ciała: wygładzenie klatki piersiowej i krocza
# (grupa wierzchołków + modyfikator Smooth przed armaturą).
sp1_z = B['mixamorig:Spine1'][0].z
hips_z = B['mixamorig:Hips'][0].z
TORSO = {'mixamorig:Hips', 'mixamorig:Spine', 'mixamorig:Spine1', 'mixamorig:Spine2'}
_front = min(p.y for p, n in zip(verts_w, dom) if n in TORSO)
smooth_idx = [v.index for v, p, n in zip(me.vertices, verts_w, dom)
              if (n in ('mixamorig:Spine1', 'mixamorig:Spine2') and p.y < _front + 0.07 and abs(p.z - (sp1_z + 0.1)) < 0.11)
              or (n in ('mixamorig:Hips', 'mixamorig:LeftUpLeg', 'mixamorig:RightUpLeg') and abs(p.x) < 0.075
                  and hips_z - 0.16 < p.z < hips_z - 0.02 and p.y < _front + 0.12)]
vg_s = body.vertex_groups.new(name='smooth-under-suit')
vg_s.add(smooth_idx, 1.0, 'REPLACE')
sm = body.modifiers.new('under-suit', 'SMOOTH')
sm.vertex_group = 'smooth-under-suit'
sm.factor = 0.9
sm.iterations = 12
for mod in list(body.modifiers):
    if mod.type == 'ARMATURE':
        bpy.ops.object.modifier_move_to_index(modifier=mod.name, index=len(body.modifiers) - 1)

# ---------------------------------------------------------------- rurki: lamówka i zamek


def tube(name, pts, radius, mat, cyclic=False):
    cu = bpy.data.curves.new(name, 'CURVE')
    cu.dimensions = '3D'
    cu.bevel_depth = radius
    cu.bevel_resolution = TUBE_RES[0]
    cu.use_fill_caps = True
    cu.resolution_u = TUBE_RES[1]
    sp = cu.splines.new('NURBS')
    sp.points.add(len(pts) - 1)
    for p, co in zip(sp.points, pts):
        p.co = (co.x, co.y, co.z, 1.0)
    sp.use_endpoint_u = True
    sp.use_cyclic_u = cyclic
    sp.order_u = 3
    cu.materials.append(mat)
    ob = bpy.data.objects.new(name, cu)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def catmull(pts, n=6):
    """Zagęszczenie łamanej krzywą Catmull-Rom (n punktów na odcinek)."""
    if len(pts) < 2:
        return list(pts)
    P = [pts[0]] + list(pts) + [pts[-1]]
    out = []
    for i in range(1, len(P) - 2):
        p0, p1, p2, p3 = P[i - 1], P[i], P[i + 1], P[i + 2]
        for k in range(n):
            t = k / n
            out.append(0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t
                              + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3))
    out.append(pts[-1])
    return out


def ribbon(name, pts, width, mat, center_of, closed=False, thickness=0.004, lift=0.005):
    """Płaska taśma leżąca na ciele: pas quadów szerokości `width`, grubość przez Solidify na zewnątrz.
    `center_of(p)` daje punkt osi ciała na wysokości p — taśma kładzie się płasko do powierzchni."""
    pts = list(pts) if closed else catmull(pts, 6)
    n = len(pts)
    bm = bmesh.new()
    rows, outs = [], []
    for i, p in enumerate(pts):
        a = pts[(i + 1) % n] if closed else pts[min(i + 1, n - 1)]
        b = pts[(i - 1) % n] if closed else pts[max(i - 1, 0)]
        t = a - b
        t = t.normalized() if t.length > 1e-6 else Vector((0, 0, 1))
        out = p - center_of(p)
        out -= t * out.dot(t)
        out = out.normalized() if out.length > 1e-6 else Vector((0, -1, 0))
        s = t.cross(out).normalized()
        q = p + out * lift
        rows.append((bm.verts.new(q - s * width / 2), bm.verts.new(q + s * width / 2)))
        outs.append(out)
    for i in range(n if closed else n - 1):
        a0, a1 = rows[i]
        b0, b1 = rows[(i + 1) % n]
        bm.faces.new((a0, a1, b1, b0))
    bm.normal_update()
    if bm.faces and bm.faces[:][0].normal.dot(outs[0]) < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    mesh.shade_smooth()
    mesh.materials.append(mat)
    ob = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(ob)
    sol = ob.modifiers.new('sol', 'SOLIDIFY')
    sol.thickness = thickness
    sol.offset = 1.0
    return ob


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


HELMET = args.helmet or ('open' if args.variant == 'fun' else 'g3')
head_h, head_t = B['mixamorig:Head']
hc = Vector((0.0, head_h.y - 0.01, head_h.z + 0.085))
HR = 0.118  # promień bazowy skorupy (głowa MPFB ma ok. 0,075 m połowy szerokości)


def helmet_deform(d, kind):
    """Kierunek na sferze jednostkowej → punkt skorupy w jednostkach HR: węższa z boków, spłaszczony tył,
    szczęka (chin bar) wysunięta do przodu jak w kaskach full face (Cookie G3 / Tonfly)."""
    sx, sy = (0.95, 1.0) if kind == 'round' else (0.90, 1.06)
    p = Vector((d.x * sx, d.y * sy, d.z))
    if d.y > 0.3:
        t = (d.y - 0.3) / 0.7
        p.y -= 0.13 * t * t * d.y
    if kind != 'open' and d.y < -0.15 and -0.9 < d.z < -0.05:
        bell = math.exp(-((d.z + 0.52) / 0.26) ** 2)
        p.y -= (0.2 if kind == 'round' else 0.27) * bell * (-d.y)
    return p


def sph_angles(d):
    """(azymut od przodu twarzy, elewacja) w stopniach."""
    return math.degrees(math.atan2(d.x, -d.y)), math.degrees(math.asin(max(-1.0, min(1.0, d.z))))


def in_window(d, kind, grow=0.0):
    """Okno wizjera (zaokrąglony prostokąt w kątach) albo, dla kasku otwartego, cały otwór na twarz."""
    phi, th = sph_angles(d)
    if kind == 'open':
        return abs(phi) < 58 + grow and th < 32 + grow
    w, lo, hi = (58, -10, 28) if kind == 'round' else (66, -16, 33)
    w, lo, hi = w + grow, lo - grow, hi + grow
    return (abs(phi) / w) ** 4 + (abs(th - (lo + hi) / 2) / ((hi - lo) / 2)) ** 4 < 1


def in_lens(d):
    phi, th = sph_angles(d)
    return (abs(phi) / 46) ** 2.2 + (abs(th - 2) / 8.5) ** 2.2 < 1


def in_bottom(d, kind, margin=0.0):
    """Otwór na szyję: z przodu na wysokości brody, z tyłu niżej (kark)."""
    _, th = sph_angles(d)
    if kind == 'open':
        return th < -30 + margin
    return th < -42 - 8 * (d.y + 1) / 2 + margin


def fit_helmet(kind, base):
    """Środek i promień skorupy: najmniejszy promień, przy którym każdy wierzchołek głowy ma ≥ 1,2 cm
    prześwitu do skorupy (do wizjera ≥ 0,8 cm); przeszukanie siatki przesunięć w przód/tył i górę/dół."""
    head_pts = [p for p, n in zip(verts_w, dom) if n == 'mixamorig:Head']

    def clearance(c, R):
        worst, where = 1.0, None
        for p in head_pts:
            d = p - c
            r = d.length
            dn = d / r
            if in_bottom(dn, kind, margin=4.0):
                continue
            s = helmet_deform(dn, kind).length * R
            if kind == 'open' and in_window(dn, kind):
                if not in_lens(dn):
                    continue
                w = s * 1.025 - r - 0.006  # szybka gogli nad twarzą
            elif kind != 'open' and in_window(dn, kind):
                w = s * 1.012 - r - 0.008
            else:
                w = s - r - 0.012
            if w < worst:
                worst, where = w, dn
        return worst, where

    best, best_any = None, None
    for R in (0.112, 0.116, 0.12, 0.124, 0.128, 0.132, 0.136):
        for iy in range(-12, 5):
            for iz in range(-6, 15):
                c = base + Vector((0.0, iy * 0.005, iz * 0.005))
                w, where = clearance(c, R)
                if best_any is None or w > best_any[2]:
                    best_any = (c, R, w, where)
                if w >= 0 and (best is None or R < best[1] or (R == best[1] and w > best[2])):
                    best = (c, R, w)
        if best is not None:
            break
    if best is None:
        c, R, w, where = best_any
        print(f'[mock] kask {kind}: brak pełnego dopasowania, najlepsze R={R:.3f} zapas {w * 100:.1f} cm '
              f'w kierunku (azymut, elewacja)={tuple(round(a) for a in sph_angles(where))}')
        return c, R
    print(f'[mock] kask {kind}: środek {tuple(round(v, 3) for v in best[0])} (baza {tuple(round(v, 3) for v in base)}), '
          f'promień {best[1]:.3f}, zapas {best[2] * 100:.1f} cm')
    return best[0], best[1]


def sphere_part(name, kind, keep, scale=1.0, mat_of=None, res=None, smooth_iters=8, center=None):
    """Fragment zdeformowanej sfery: zostają ściany, dla których keep(kierunek) jest prawdą. Brzeg wycięcia
    jest wygładzany wzdłuż pętli brzegowej (bez tego krawędź okna idzie schodkami po siatce sfery)."""
    res = res or HELMET_RES
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=res[0], v_segments=res[1], radius=1.0)
    drop = []
    for f in bm.faces:
        d = f.calc_center_median().normalized()
        if keep(d):
            f.material_index = mat_of(d) if mat_of else 0
        else:
            drop.append(f)
    bmesh.ops.delete(bm, geom=drop, context='FACES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    bverts = [v for v in bm.verts if v.is_boundary]
    for _ in range(smooth_iters):
        new = {}
        for v in bverts:
            nb = [e.other_vert(v) for e in v.link_edges if e.is_boundary]
            if len(nb) == 2:
                new[v] = (v.co * 0.4 + (nb[0].co + nb[1].co) * 0.3).normalized()
        for v, co in new.items():
            v.co = co
    for v in bm.verts:
        v.co = helmet_deform(v.co.normalized(), kind) * HR * scale
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    mesh.shade_smooth()
    ob = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(ob)
    ob.location = center or hc
    return ob


def shell_mat(d):
    phi, th = sph_angles(d)
    if HELMET == 'g3' and abs(phi) < 9 and -31 < th < -25:
        return 1  # wlot powietrza na szczęce
    if HELMET == 'round' and abs(abs(phi) - 15) < 5 and 54 < th < 68:
        return 1  # dwa wloty na czubku
    return 0


def solid(ob, thickness, sub=2, rim_mat=None):
    sol = ob.modifiers.new('sol', 'SOLIDIFY')
    sol.thickness = thickness
    sol.offset = 1.0
    sol.use_rim = True
    if rim_mat is not None:
        sol.material_offset_rim = rim_mat
    s = ob.modifiers.new('sub', 'SUBSURF')
    s.levels = s.render_levels = sub


def boundary_loop(ob):
    """Zamknięta pętla brzegu siatki (punkty w świecie), do ramki gogli."""
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    edges = [e for e in bm.edges if e.is_boundary]
    nxt = {}
    for e in edges:
        a, b = e.verts
        nxt.setdefault(a, []).append(b)
        nxt.setdefault(b, []).append(a)
    start = edges[0].verts[0]
    loop, prev, cur = [start], None, start
    while True:
        cand = [v for v in nxt[cur] if v is not prev]
        if not cand or cand[0] is start:
            break
        prev, cur = cur, cand[0]
        loop.append(cur)
    pts = [ob.matrix_world @ v.co for v in loop]
    bm.free()
    return pts


hc, HR = fit_helmet(HELMET, hc)
helmet = sphere_part('helmet', HELMET, lambda d: not in_window(d, HELMET) and not in_bottom(d, HELMET),
                     mat_of=shell_mat)
helmet.data.materials.append(MATS['helmet'])
helmet.data.materials.append(MATS['vent'])
helmet.data.materials.append(MATS['trim'])
solid(helmet, 0.0065, rim_mat=2)

if HELMET == 'open':
    # gogle: szybka jako łata na sferze o 2 % większej, ramka = rurka po brzegu szybki, pasek dookoła tyłu
    # gogle liczone od środka oczu (czubek nosa = najbardziej wysunięty punkt głowy, oczy 3,5 cm wyżej),
    # szybka przylega do twarzy: najdalszy punkt twarzy w jej obrysie ma 1 cm luzu
    head_pts = [p for p, n in zip(verts_w, dom) if n == 'mixamorig:Head']
    nose = min(head_pts, key=lambda p: p.y)
    lc = Vector((0.0, hc.y, nose.z + 0.035))
    lens_scale = 0.6
    for p in head_pts:
        d = p - lc
        dn = d.normalized()
        if in_lens(dn):
            lens_scale = max(lens_scale, (d.length + 0.01) / (helmet_deform(dn, 'open').length * HR))
    lens = sphere_part('lens', 'open', in_lens, scale=lens_scale, center=lc)
    lens.data.materials.append(MATS['visor'])
    solid(lens, 0.003)
    tube('goggle-frame', boundary_loop(lens), 0.0055, MATS['trim'], cyclic=True)
    # pasek: dookoła skorupy na wysokości oczu (tył), kończy się przy ramce (przód)
    strap_z = lc.z - hc.z
    strap = []
    for a in range(64, 297, 8):
        d = Vector((math.sin(math.radians(a)), -math.cos(math.radians(a)), 0.0))
        p = helmet_deform(d, 'open') * HR * 1.04
        strap.append(hc + Vector((p.x, p.y, strap_z)))
    tube('goggle-strap', strap, 0.0045, MATS['trim'])
else:
    visor = sphere_part('visor', HELMET, lambda d: in_window(d, HELMET, grow=4.0), scale=1.012)
    visor.data.materials.append(MATS['visor'])
    solid(visor, 0.0025)
    for s in (1, -1):
        p = helmet_deform(Vector((s * 1.0, 0.0, 0.035)).normalized(), HELMET) * HR
        hinge = add_mesh_object(f'hinge{s}', bpy.ops.mesh.primitive_cylinder_add, radius=0.016, depth=0.006,
                                vertices=32, location=hc + p + Vector((s * 0.0095, 0.0, 0.0)),
                                rotation=(0.0, math.radians(90), 0.0))
        bev = hinge.modifiers.new('bev', 'BEVEL')
        bev.width = 0.002
        bev.segments = 3
        hinge.data.shade_smooth()
        hinge.data.materials.append(MATS['trim'])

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
    # wygładzenie zlewa palce w nosek buta, dopiero potem napompowanie
    sm = boot.modifiers.new('smooth', 'SMOOTH')
    sm.factor = 1.0
    sm.iterations = 14
    disp = boot.modifiers.new('inflate', 'DISPLACE')
    disp.strength = 0.016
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
    # klapa z osłoną pinów na górze kontenera i uchwyt BOC na dole (prawa strona = -X)
    flap = add_mesh_object('container-flap', bpy.ops.mesh.primitive_cube_add, size=1.0,
                           location=(0.0, back_y + 0.085 + 0.085 + 0.004, cz + 0.13))
    flap.scale = (0.13, 0.012, 0.1)
    bpy.ops.object.transform_apply(scale=True)
    bev = flap.modifiers.new('bev', 'BEVEL')
    bev.width = 0.005
    bev.segments = 4
    flap.data.shade_smooth()
    flap.data.materials.append(MATS['container'])
    boc = add_mesh_object('container-boc', bpy.ops.mesh.primitive_uv_sphere_add, radius=0.018, segments=24,
                          ring_count=12, location=(-0.14, back_y + 0.17, cz - 0.17))
    boc.data.shade_smooth()
    boc.data.materials.append(MATS['trim'])

    # uprząż: płaskie taśmy 4,5 cm leżące na ciele (zamiast okrągłych rurek z rundy 1)
    sh_z = B['mixamorig:LeftShoulder'][0].z
    chest_z = sp2.z - 0.02
    hip_z = B['mixamorig:Hips'][0].z - 0.02
    torso_pts = [p for p, n in zip(verts_w, dom) if n in TORSO or n == 'mixamorig:Neck']

    def torso_center(p):
        band = [q for q in torso_pts if abs(q.z - p.z) < 0.03]
        if not band:
            return Vector((0.0, (front_y + back_y) / 2, p.z))
        return Vector((sum(q.x for q in band) / len(band), sum(q.y for q in band) / len(band), p.z))

    for s in (1, -1):
        pts = [Vector((s * 0.1, back_y + 0.03, cz + 0.2)), Vector((s * 0.11, back_y - 0.02, sh_z + 0.07)),
               Vector((s * 0.1, front_y - 0.006, chest_z + 0.02)), Vector((s * 0.1, front_y - 0.004, chest_z - 0.12)),
               Vector((s * 0.1, front_y + 0.0, hip_z)), Vector((s * 0.13, back_y - 0.03, hip_z - 0.04)),
               Vector((s * 0.1, back_y + 0.03, cz - 0.2))]
        ribbon(f'strap{s}', pts, 0.045, MATS['strap'], torso_center)
        # pas udowy: zamknięta taśma wokół uda
        side = 'Left' if s > 0 else 'Right'
        up = B[f'mixamorig:{side}UpLeg'][0]
        z = up.z - 0.14
        ring = [p for p, n in zip(verts_w, dom) if n == f'mixamorig:{side}UpLeg' and abs(p.z - z) < 0.012]
        if ring:
            cx = sum(p.x for p in ring) / len(ring)
            cy = sum(p.y for p in ring) / len(ring)
            r = max(math.hypot(p.x - cx, p.y - cy) for p in ring) + 0.008
            circ = [Vector((cx + r * math.cos(a), cy + r * math.sin(a), z)) for a in
                    [i / 32 * 2 * math.pi for i in range(32)]]
            ribbon(f'legstrap{s}', circ, 0.045, MATS['strap'], lambda p, c=Vector((cx, cy, 0)): Vector((c.x, c.y, p.z)),
                   closed=True)
    chest = [Vector((-0.1, front_y - 0.012, chest_z - 0.03)), Vector((0.0, front_y - 0.018, chest_z - 0.03)),
             Vector((0.1, front_y - 0.012, chest_z - 0.03))]
    ribbon('cheststrap', chest, 0.04, MATS['strap'], torso_center)
    buckle = add_mesh_object('buckle', bpy.ops.mesh.primitive_cube_add, size=1.0,
                             location=(0.0, front_y - 0.03, chest_z - 0.03))
    buckle.scale = (0.05, 0.014, 0.036)
    bpy.ops.object.transform_apply(scale=True)
    bev = buckle.modifiers.new('bev', 'BEVEL')
    bev.width = 0.004
    bev.segments = 3
    buckle.data.materials.append(MATS['trim'])
    # uchwyt wyczepienia (czerwona poduszka, prawa strona) i rączka zapasowego (metalowe D, lewa strona)
    cut = add_mesh_object('cutaway', bpy.ops.mesh.primitive_cube_add, size=1.0,
                          location=(-0.1, front_y - 0.028, chest_z - 0.13))
    cut.scale = (0.048, 0.03, 0.036)
    bpy.ops.object.transform_apply(scale=True)
    bev = cut.modifiers.new('bev', 'BEVEL')
    bev.width = 0.012
    bev.segments = 6
    cut.data.shade_smooth()
    cut.data.materials.append(MATS['cutaway'])
    ring = add_mesh_object('reserve-ring', bpy.ops.mesh.primitive_torus_add, major_radius=0.022, minor_radius=0.004,
                           location=(0.1, front_y - 0.026, chest_z - 0.13), rotation=(math.radians(90), 0.0, 0.0))
    ring.data.shade_smooth()
    ring.data.materials.append(MATS['ring'])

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


light('key', (-2.6, -3.2, 3.2), 1000, 2.2, (1.0, 0.97, 0.93))
light('fill', (3.2, -2.6, 1.4), 220, 3.0, (0.9, 0.94, 1.0))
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
# Filmic, nie AgX: AgX podnosił czernie tak, że czarny kombinezon wychodził szary (2026-10-09)
scene.view_settings.view_transform = 'Filmic'
scene.view_settings.look = 'Medium High Contrast'

target_head = bpy.data.objects.new('target_head', None)
scene.collection.objects.link(target_head)
target_head.location = hc + Vector((0.0, 0.0, -0.02))

D = HEIGHT * 2.55
HD = 0.95
VIEWS = {  # nazwa: (pozycja kamery, cel, ogniskowa)
    'front34': ((-math.sin(math.radians(35)) * D, -math.cos(math.radians(35)) * D, HEIGHT * 0.58), target, 55),
    'front': ((0.0, -D, HEIGHT * 0.58), target, 55),
    'side': ((-D, 0.0, HEIGHT * 0.56), target, 55),
    'back': ((math.sin(math.radians(20)) * D, math.cos(math.radians(20)) * D, HEIGHT * 0.58), target, 55),
    'head34': (hc + Vector((-math.sin(math.radians(38)) * HD, -math.cos(math.radians(38)) * HD, 0.14)), target_head, 85),
    'headside': (hc + Vector((-HD, 0.0, 0.1)), target_head, 85),
    'headfront': (hc + Vector((0.0, -HD, 0.1)), target_head, 85),
}
for view in [v for v in args.views.split(',') if v]:
    loc, tgt, lens = VIEWS[view]
    cam.location = loc
    cam.constraints[0].target = tgt
    cam_data.lens = lens
    scene.render.filepath = str(OUT / f'{TAG}-{view}.png')
    bpy.ops.render.render(write_still=True)
    print('[mock] zapisano', scene.render.filepath)

if args.glb:
    # Pełny zestaw do aplikacji: ciało + rig + akcesoria jako osobne siatki skinowane do tego samego rigu.
    # Kask i gogle na kości głowy, kontener na Spine2, reszta (lamówka, zamek, buty, taśmy) dostaje wagi
    # od najbliższego wierzchołka ciała, więc wygina się razem z nim.
    from mathutils.kdtree import KDTree

    for ob in [o for o in bpy.data.objects if o.type == 'CURVE']:
        bpy.ops.object.select_all(action='DESELECT')
        ob.select_set(True)
        bpy.context.view_layer.objects.active = ob
        bpy.ops.object.convert(target='MESH')
    acc = [o for o in bpy.data.objects if o.type == 'MESH' and o is not body]
    kd = KDTree(len(verts_w))
    for i, p in enumerate(verts_w):
        kd.insert(p, i)
    kd.balance()
    HEAD_ONLY = {'helmet', 'visor', 'hinge1', 'hinge-1', 'lens', 'goggle-frame', 'goggle-strap'}
    for ob in acc:
        bpy.ops.object.select_all(action='DESELECT')
        ob.select_set(True)
        bpy.context.view_layer.objects.active = ob
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        for m in ob.modifiers:
            if m.type == 'SUBSURF':
                m.levels = 1 if ob.name.startswith(('boot', 'sole')) else 0
        if ob.name in HEAD_ONLY or ob.name.startswith('container'):
            vg = ob.vertex_groups.new(name='mixamorig:Head' if ob.name in HEAD_ONLY else 'mixamorig:Spine2')
            vg.add(list(range(len(ob.data.vertices))), 1.0, 'REPLACE')
        else:
            by_name = {}
            for v in ob.data.vertices:
                _, idx, _ = kd.find(v.co)
                for g in me.vertices[idx].groups:
                    name = bone_groups.get(g.group)
                    if name and g.weight > 0.0:
                        by_name.setdefault(name, []).append((v.index, g.weight))
            for name, items in by_name.items():
                vg = ob.vertex_groups.new(name=name)
                for vi, w in items:
                    vg.add([vi], w, 'REPLACE')
        arm = ob.modifiers.new('arm', 'ARMATURE')
        arm.object = rig
        ob.parent = rig
        ob.matrix_parent_inverse = rig.matrix_world.inverted()
    bpy.ops.object.select_all(action='DESELECT')
    for ob in acc + [body, rig]:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.export_scene.gltf(filepath=args.glb, export_format='GLB', use_selection=True, export_yup=True,
                              export_apply=True, export_animations=False, export_skins=True,
                              export_materials='EXPORT')
    print('[mock] GLB', args.glb, 'siatki:', ', '.join(o.name for o in acc + [body]))
bpy.ops.wm.save_as_mainfile(filepath=str(OUT / f'{TAG}.blend'))
