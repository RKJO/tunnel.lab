"""Wysmuklenie postaci bez nowej generacji (właściciel 2026-10-09 o skydiverce: „bardziej kobieca i smuklejsza”,
a kredytów Tripo brak): wierzchołki zbliżają się promieniowo do osi swojej kości o zadany procent, wagą kości —
talia (Spine) i uda (UpLeg) chudną, biodra i klatka zostają, więc stosunek biodra/talia rośnie.

    blender -b --factory-startup -P tools/avatars/slim.py -- wejscie.glb wyjscie.glb [Spine=0.9 LeftUpLeg=0.9 ...]
"""
import sys

import bpy
import numpy as np
from mathutils import Vector

args = sys.argv[sys.argv.index('--') + 1:]
src, dst = args[:2]
FACTORS = {'Spine': 0.9, 'Spine1': 0.95, 'LeftUpLeg': 0.9, 'RightUpLeg': 0.9, 'LeftLeg': 0.95, 'RightLeg': 0.95}
for a in args[2:]:
    k, v = a.split('=')
    FACTORS[k] = float(v)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
mesh = next(o for o in bpy.data.objects if o.type == 'MESH' and o.parent == arm)
for o in [o for o in bpy.data.objects if o.type == 'MESH' and o is not mesh]:
    bpy.data.objects.remove(o, do_unlink=True)

axes = {}
for name, f in FACTORS.items():
    b = arm.data.bones[f'mixamorig:{name}']
    axes[name] = (arm.matrix_world @ b.head_local, arm.matrix_world @ b.tail_local, f, mesh.vertex_groups[f'mixamorig:{name}'].index)

moved = 0
for v in mesh.data.vertices:
    p = mesh.matrix_world @ v.co
    shift = Vector((0, 0, 0))
    for vg in v.groups:
        for name, (h, t, f, gi) in axes.items():
            if vg.group == gi and vg.weight > 0:
                d = t - h
                u = max(0.0, min(1.0, (p - h).dot(d) / d.length_squared))
                r = p - (h + d * u)
                r.z = 0 if name.startswith('Spine') else r.z  # talia: tylko w poziomie
                shift += r * ((f - 1) * vg.weight)
    if shift.length > 0:
        v.co = mesh.matrix_world.inverted() @ (p + shift)
        moved += 1
print(f'SLIM {dst}: {moved} wierzchołków, {FACTORS}')
bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', export_image_format='JPEG', export_jpeg_quality=86,
                          export_skins=True, export_animations=False, export_draco_mesh_compression_enable=False)
