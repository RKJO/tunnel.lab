"""Kontener spadochronu skydivera na innej postaci (właściciel 2026-10-09: u Skydiverki kontener za duży i
nieestetyczny, u Skydivera „rig faktycznie na plecach, poprawnie narysowany”; skydiverka ma mieć kobiecą sylwetkę).

    blender -b --factory-startup -P tools/avatars/container_swap.py -- skydiver.glb cel.glb wyjscie.glb
        [--cut 0.10] [--size 0.93] [--sink 0.012] [--harness]

1. U dawcy (`flyer-skydiver.glb` SPRZED kasku, `tripo_to_app.py`) wycina ściany kontenera: za linią kręgosłupa
   dalej niż `--cut` wzrostu, między pasem a barkami, w szerokości tułowia;
2. skaluje je do wzrostu celu × `--size` i stawia na plecach celu tak, że rant cięcia wchodzi `--sink` wzrostu pod
   najpłytsze miejsce pleców (talia) — przy łopatkach siedzi głębiej, więc szczeliny nie ma nigdzie;
3. wagi kości bierze z najbliższego wierzchołka pleców celu (kontener idzie za kręgosłupem), materiał i teksturę
   zostawia dawcy; dołącza do siatki celu.
Wynik idzie dalej do `helmet_swap.py` jak każdy cel (plik bez kasku).
"""
import math
import sys
from itertools import pairwise

import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

args = sys.argv[sys.argv.index('--') + 1:]
donor_path, target_path, dst = args[:3]
opt = lambda name, default: float(args[args.index(name) + 1]) if name in args else default
CUT, SIZE, SINK = opt('--cut', 0.10), opt('--size', 0.93), opt('--sink', 0.012)
SPINE = ('Hips', 'Spine', 'Spine1', 'Spine2')


def load(path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    arm = next(o for o in new if o.type == 'ARMATURE')
    mesh = next(o for o in new if o.type == 'MESH' and o.parent == arm)
    for o in new:
        if o.type == 'MESH' and o is not mesh:
            bpy.data.objects.remove(o, do_unlink=True)
    return arm, mesh


def frame(arm, mesh):
    """(podłoga, wzrost, y linii kręgosłupa) — wzrost jak w tripo_to_app.py: staw głowy = 0,871 wzrostu."""
    floor = min((mesh.matrix_world @ v.co).z for v in mesh.data.vertices)
    bone = lambda b: arm.matrix_world @ arm.data.bones['mixamorig:' + b].head_local
    stat = (bone('Head').z - floor) / 0.871
    return floor, stat, float(np.mean([bone(b).y for b in SPINE]))


bpy.ops.wm.read_factory_settings(use_empty=True)
d_arm, d_mesh = load(donor_path)
t_arm, t_mesh = load(target_path)
d_floor, d_stat, d_sp = frame(d_arm, d_mesh)
t_floor, t_stat, t_sp = frame(t_arm, t_mesh)

# 1. ściany kontenera u dawcy
dw = d_mesh.matrix_world
keep = []
for p in d_mesh.data.polygons:
    c = dw @ p.center
    zf = (c.z - d_floor) / d_stat
    if (c.y - d_sp) / d_stat > CUT and 0.54 < zf < 0.9 and abs(c.x) < 0.12 * d_stat:
        keep.append(p.index)

# 2. najpłytsze miejsce pleców celu na wysokości kontenera (talia) — tam rant cięcia ma wejść SINK pod skórę
tw = t_mesh.matrix_world
t_co = np.array([(tw @ v.co)[:] for v in t_mesh.data.vertices])
zs = (t_co[:, 2] - t_floor) / t_stat
backs = []
for zf in np.arange(0.58, 0.84, 0.02):
    sl = t_co[(np.abs(zs - zf) < 0.01) & (np.abs(t_co[:, 0]) < 0.08 * t_stat)]
    if len(sl):
        backs.append((sl[:, 1].max() - t_sp) / t_stat)
shallow = min(backs)
k = t_stat / d_stat * SIZE
ZC = 0.72  # środek kontenera w wysokości (ułamek wzrostu) — skala wokół niego, kontener zostaje na łopatkach

# osobny obiekt z wybranych ścian dawcy
bpy.ops.object.select_all(action='DESELECT')
bpy.context.view_layer.objects.active = d_mesh
d_mesh.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='DESELECT')
bpy.ops.object.mode_set(mode='OBJECT')
for i in keep:
    d_mesh.data.polygons[i].select = True
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.separate(type='SELECTED')
bpy.ops.object.mode_set(mode='OBJECT')
box = next(o for o in bpy.context.selected_objects if o is not d_mesh)
box.name = 'container'
for m in list(box.modifiers):
    box.modifiers.remove(m)
bw = box.matrix_world.copy()
box.parent = None
box.matrix_world.identity()
for v in box.data.vertices:
    w = bw @ v.co
    # wysokość od podłogi i odległość za kręgosłupem w jednostkach wzrostu → układ celu
    zf = (w.z - d_floor) / d_stat
    v.co = Vector((w.x / d_stat * t_stat * SIZE,
                   t_sp + (shallow - SINK) * t_stat + ((w.y - d_sp) / d_stat - CUT) * t_stat * SIZE,
                   t_floor + (ZC + (zf - ZC) * SIZE) * t_stat))

# 3. wagi z najbliższego wierzchołka celu (kontener i taśmy idą za ciałem)
kd = KDTree(len(t_co))
for i, c in enumerate(t_co):
    kd.insert(c, i)
kd.balance()
groups = {g.index: g.name for g in t_mesh.vertex_groups}


def skin_like_target(obj):
    obj.vertex_groups.clear()
    for v in obj.data.vertices:
        _, j, _ = kd.find(Vector(v.co))
        for g in t_mesh.data.vertices[j].groups:
            name = groups[g.group]
            vg = obj.vertex_groups.get(name) or obj.vertex_groups.new(name=name)
            vg.add([v.index], g.weight, 'REPLACE')


def material(name, color, rough, metal=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    return m


def harness():
    """Uprząż z czarnej taśmy dopasowanej do ciała celu: szelki od górnej krawędzi kontenera przez barki do bioder,
    pas piersiowy z klamrą, pętle udowe. Ścieżki z punktów w jednostkach wzrostu (x w bok, z od podłogi, y: −1 przód,
    +1 tył, 0 = nad ciałem), rzut na najbliższy punkt skóry, odsunięcie o grubość taśmy."""
    bm = bmesh.new()
    bm.from_mesh(t_mesh.data)
    bm.transform(t_mesh.matrix_world)
    bvh = BVHTree.FromBMesh(bm)
    bm.free()
    S, W, T = t_stat, 0.021 * t_stat, 0.004 * t_stat

    def at(x, z, side):
        return Vector((x * S, t_sp + side * 0.25 * S, t_floor + z * S))

    def path(points, step=0.008):
        """Gęsto po łamanej, rzut na skórę, wygładzenie — punkty na powierzchni + normalne."""
        pts = []
        for a, b in pairwise(points):
            n = max(2, int((b - a).length / (step * S)))
            pts += [a.lerp(b, t / n) for t in range(n)]
        pts.append(points[-1])
        surf = [bvh.find_nearest(p)[:2] for p in pts]
        co = [loc for loc, _ in surf]
        for _ in range(6):
            co = [co[0]] + [(co[i - 1] + co[i] * 2 + co[i + 1]) / 4 for i in range(1, len(co) - 1)] + [co[-1]]
        surf = [bvh.find_nearest(p)[:2] for p in co]
        return [(loc + nrm * T * 0.5, nrm) for loc, nrm in surf]

    straps = []
    for s in (1, -1):
        top = Vector((s * 0.055 * S, t_sp + (shallow + 0.02) * S, t_floor + 0.82 * S))
        over = Vector((s * 0.07 * S, t_sp, t_floor + 0.90 * S))
        straps.append(path([top, over, at(s * 0.07, 0.78, -1), at(s * 0.068, 0.70, -1), at(s * 0.072, 0.60, -1),
                            at(s * 0.085, 0.52, -1), at(s * 0.075, 0.46, -1)]))
        # pętla udowa wokół uda na wysokości 0,45 wzrostu
        cx = s * 0.058 * S
        ring = [Vector((cx + math.sin(a) * 0.12 * S, t_sp - math.cos(a) * 0.12 * S, t_floor + (0.455 + 0.012 * math.cos(a)) * S))
                for a in np.linspace(0, 2 * math.pi, 25)]
        straps.append(path(ring))
    straps.append(path([at(0.075, 0.70, -1), at(0.0, 0.70, -1), at(-0.075, 0.70, -1)]))

    bm = bmesh.new()
    for pts in straps:
        prev = None
        for i, (p, nrm) in enumerate(pts):
            tang = (pts[min(i + 1, len(pts) - 1)][0] - pts[max(i - 1, 0)][0]).normalized()
            side = tang.cross(nrm).normalized() * W / 2
            pair = (bm.verts.new(p + side), bm.verts.new(p - side))
            if prev:
                bm.faces.new((prev[0], prev[1], pair[1], pair[0]))
            prev = pair
    me = bpy.data.meshes.new('harness')
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new('harness', me)
    bpy.context.scene.collection.objects.link(obj)
    me.materials.append(material('webbing', (0.012, 0.012, 0.014), 0.8))
    for poly in me.polygons:
        poly.use_smooth = True
    sol = obj.modifiers.new('solid', 'SOLIDIFY')
    sol.thickness, sol.offset = T, 0
    bpy.ops.object.select_all(action='DESELECT')
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.modifier_apply(modifier='solid')
    # osprzęt jak u skydivera: metalowe klamry (pas piersiowy, przy pętlach udowych) i czerwona poduszka wyczepu
    metal = material('buckle', (0.6, 0.6, 0.62), 0.3, 1.0)
    red = material('cutaway', (0.55, 0.04, 0.03), 0.6)
    bits = [((0.0, 0.70), (0.03, 0.026), metal), ((0.075, 0.47), (0.026, 0.02), metal),
            ((-0.075, 0.47), (0.026, 0.02), metal), ((-0.07, 0.64), (0.024, 0.034), red)]
    for (x, z), (bw_, bh), mat in bits:
        bpy.ops.mesh.primitive_cube_add(size=1)
        bit = bpy.context.active_object
        loc, nrm = bvh.find_nearest(at(x, z, -1))[:2]
        bit.location = loc + nrm * T * 1.6
        bit.rotation_euler = nrm.to_track_quat('-Y', 'Z').to_euler()
        bit.scale = (bw_ * S, 0.007 * S, bh * S)
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
        bev = bit.modifiers.new('bevel', 'BEVEL')
        bev.width, bev.segments = 0.002 * S, 2
        bpy.ops.object.modifier_apply(modifier='bevel')
        bit.data.materials.append(mat)
        bpy.ops.object.select_all(action='DESELECT')
        bit.select_set(True)
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.join()
    return obj


parts = [box]
if '--harness' in args:
    parts.append(harness())
for o in parts:
    skin_like_target(o)
bpy.ops.object.select_all(action='DESELECT')
for o in parts:
    o.select_set(True)
t_mesh.select_set(True)
bpy.context.view_layer.objects.active = t_mesh
bpy.ops.object.join()
for o in (d_mesh, d_arm):
    bpy.data.objects.remove(o, do_unlink=True)
print(f'CONTAINER {dst}: {len(keep)} ścian kontenera, skala {k:.3f}, rant {shallow - SINK:+.3f} wzrostu za kręgosłupem')
bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', export_image_format='JPEG', export_jpeg_quality=86,
                          export_skins=True, export_animations=False, export_draco_mesh_compression_enable=False)
