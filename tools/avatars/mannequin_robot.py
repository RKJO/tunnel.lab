"""Manekin bardziej robotyczny, mniej ludzki (właściciel 2026-10-09: „minimalnie bardziej umięśniony, bardziej
robotyczny, żeby nie przypominał człowieka”, poprawić przejście w nadgarstkach).

    blender -b --factory-startup -P tools/avatars/mannequin_robot.py -- manekin.glb wyjscie.glb [--muscle 1] [--hands 1.2]

Wejście: `flyer-mannequin.glb` z `tripo_to_app.py` (bez kasku). Skrypt:
1. stawy jak u robota (X Bot): pierścienie ciemnego metalu wokół szyi, barków, łokci, nadgarstków, talii, bioder,
   kolan i kostek — pas prostopadły do kości dziecka, tylko na ścianach tej kończyny (dominująca kość = rodzic
   albo dziecko stawu); reszta to biały błyszczący plastik;
2. `--muscle` (0 = bez zmian): wierzchołki odsunięte wzdłuż normalnej o garb sin(πt) na długości kości, z wagą tej
   kości — barki, ramiona, przedramiona, klatka, uda, łydki;
3. `--hands`: dłonie (waga Hand i palców) powiększone wokół stawu nadgarstka — dziś cienkie „łopatki”.
Szkielet i nazwy kości bez zmian — wynik przechodzi `glb-rig-check` jak wejście.
"""
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Vector

args = sys.argv[sys.argv.index('--') + 1:]
src, dst = args[:2]
opt = lambda name, default: float(args[args.index(name) + 1]) if name in args else default
MUSCLE, HANDS = opt('--muscle', 1.0), opt('--hands', 1.2)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
arm = next(o for o in bpy.context.scene.objects if o.type == 'ARMATURE')
mesh = next(o for o in bpy.context.scene.objects if o.type == 'MESH' and o.parent == arm)
for o in [o for o in bpy.context.scene.objects if o.type == 'MESH' and o is not mesh]:
    bpy.data.objects.remove(o, do_unlink=True)

W = arm.matrix_world
B = lambda name: arm.data.bones['mixamorig:' + name]
head = lambda name: W @ B(name).head_local
tail = lambda name: W @ B(name).tail_local
mw = mesh.matrix_world
inv = mw.inverted()
co = np.array([(mw @ v.co)[:] for v in mesh.data.vertices])
floor = co[:, 2].min()
stat = (head('Head').z - floor) / 0.871

# dominująca kość i waga każdej kości per wierzchołek
names = [g.name for g in mesh.vertex_groups]
wt = np.zeros((len(co), len(names)))
for v in mesh.data.vertices:
    for g in v.groups:
        wt[v.index, g.group] = g.weight
dom = np.array([names[i] for i in wt.argmax(1)])
col = {n: i for i, n in enumerate(names)}


def w_of(name):
    i = col.get('mixamorig:' + name)
    return wt[:, i] if i is not None else np.zeros(len(co))


# 2. mięśnie: garb wzdłuż kości (przed stawami, żeby pasy liczyć na nowym kształcie)
if MUSCLE > 0:
    normals = np.array([(mw.to_3x3() @ v.normal).normalized()[:] for v in mesh.data.vertices])
    bulge = {'Arm': 0.009, 'ForeArm': 0.006, 'UpLeg': 0.006, 'Leg': 0.007, 'Spine2': 0.007, 'Shoulder': 0.006}
    off = np.zeros(len(co))
    for side in ('Left', 'Right'):
        for bone, amt in bulge.items():
            name = bone if bone == 'Spine2' else side + bone
            if bone == 'Spine2' and side == 'Right':
                continue
            h, t = np.array(head(name)[:]), np.array(tail(name)[:])
            ax = t - h
            u = np.clip(((co - h) @ ax) / (ax @ ax), 0, 1)
            # łydka i przedramię grubsze w górnej części (szczyt ~0,35), reszta pośrodku
            peak = 0.35 if bone in ('Leg', 'ForeArm') else 0.5
            prof = np.where(u <= peak, np.sin(np.pi / 2 * u / peak), np.cos(np.pi / 2 * (u - peak) / (1 - peak))) ** 1.5
            off += amt * stat * MUSCLE * prof * w_of(name)
    co = co + normals * off[:, None]

# 3. dłonie wokół nadgarstka
if HANDS != 1:
    for side in ('Left', 'Right'):
        wrist = np.array(head(side + 'Hand')[:])
        w = sum(wt[:, i] for n, i in col.items() if n.startswith('mixamorig:' + side + 'Hand'))
        w = np.clip(w, 0, 1)[:, None]
        co = co + (co - wrist) * (HANDS - 1) * w

for v, c in zip(mesh.data.vertices, co):
    v.co = inv @ Vector(c)

# 1. pierścienie stawów: (kość-dziecko, rodzic albo None, połowa szerokości pasa w ułamku wzrostu). Z rodzicem: pas
# po obu stronach stawu (łokieć, kolano…); bez rodzica: pas tylko na początku kości-dziecka (bark, biodro, szyja) —
# inaczej łapał obojczyk, pierś i krocze jak łaty.
JOINTS = [('Neck', None, 0.012), ('Spine1', 'Spine', 0.012)]
for side in ('Left', 'Right'):
    JOINTS += [(side + 'Arm', None, 0.016), (side + 'ForeArm', side + 'Arm', 0.016),
               (side + 'Hand', side + 'ForeArm', 0.012), (side + 'UpLeg', None, 0.018),
               (side + 'Leg', side + 'UpLeg', 0.018), (side + 'Foot', side + 'Leg', 0.013)]
# Pas = dwa cięcia płaszczyzną prostopadłą do kości-dziecka (bisect) na ścianach tej kończyny — prosta, ostra
# krawędź pierścienia zamiast ząbków po trójkątach; nowe wierzchołki dziedziczą wagi z krawędzi.
bm = bmesh.new()
bm.from_mesh(mesh.data)
bm.transform(mw)
deform = bm.verts.layers.deform.active
dominant = lambda v: max(v[deform].items(), key=lambda kv: kv[1])[0] if v[deform] else -1
band = set()
for child, parent, half in JOINTS:
    j, t = head(child), tail(child)
    ax = (t - j).normalized()
    if parent is None:
        j = j + ax * half * stat  # pas na początku kości-dziecka
    limb = {col.get('mixamorig:' + n) for n in (child, parent) if n}
    need = 2 if parent else 3  # bez rodzica: cała ściana w kończynie — brzeg kończyny (pośladek) nie wchodzi w pas
    in_limb = lambda f, limb=limb, need=need: sum(dominant(v) in limb for v in f.verts) >= min(need, len(f.verts))
    for sgn in (1, -1):
        faces = [f for f in bm.faces if in_limb(f)]
        edges = list({e for f in faces for e in f.edges})
        verts = list({v for f in faces for v in f.verts})
        bmesh.ops.bisect_plane(bm, geom=faces + edges + verts, plane_co=j + ax * half * stat * sgn, plane_no=ax)
    band = {f for f in band if f.is_valid}
    for f in bm.faces:
        if in_limb(f) and abs((f.calc_center_median() - j).dot(ax)) < half * stat:
            band.add(f)
bm.transform(inv)


def material(name, color, rough, metal=0.0, coat=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if coat:
        b.inputs['Coat Weight'].default_value = coat
        b.inputs['Coat Roughness'].default_value = 0.08
    return m


mesh.data.materials.clear()
mesh.data.materials.append(material('mannequin-shell', (0.82, 0.83, 0.84), 0.38, coat=0.5))
mesh.data.materials.append(material('mannequin-joint', (0.07, 0.075, 0.08), 0.35, metal=1.0))
for f in bm.faces:
    f.material_index = 1 if f in band else 0
    f.smooth = True
bm.to_mesh(mesh.data)
bm.free()
n = len(band)
print(f'ROBOT {dst}: stawy {n} ścian, mięśnie ×{MUSCLE}, dłonie ×{HANDS}')
bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', export_image_format='JPEG', export_jpeg_quality=86,
                          export_skins=True, export_animations=False, export_draco_mesh_compression_enable=False)
