"""The remastered helmet (helmet_build.py's helmet.blend) on an app avatar that still wears the old one from
helmet_swap.py (materials `visor` and `helmet-black`), body untouched.

    blender -b --factory-startup -P tools/avatars/helmet_refit.py -- in.glb helmet.blend out.glb [--cam]

The old helmet goes (its camera with it); the new one is as wide as on the remastered flyers (0.125 statures),
centred over the old one and with its rim as low, so it sits on the neck the way the old one did; rigid on Head.
--cam puts a GoPro-like camera on top (62 x 45 x 33 mm at 1.8 m), as helmet_swap.py --cam did.
"""
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Vector

args = sys.argv[sys.argv.index('--') + 1:]
src, helmet_blend, dst = args[:3]
CAM = '--cam' in args
HELMET_W = 0.125
OLD = ('visor', 'helmet-black')

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
sc = bpy.context.scene
arm = next(o for o in sc.objects if o.type == 'ARMATURE')
body = next(o for o in sc.objects if o.type == 'MESH' and o.find_armature() is arm)
for o in [o for o in sc.objects if o.type == 'MESH' and o is not body]:
    bpy.data.objects.remove(o)                       # the importer's bone-shape icosphere
H = (arm.matrix_world @ arm.data.bones['mixamorig:Head'].head_local).z / 0.871
assert np.allclose(body.matrix_world, np.eye(4), atol=1e-3), 'the new parts are placed in the body mesh coordinates'

# ---- the old helmet: where it sat, then out
me = body.data
old_slots = [i for i, m in enumerate(me.materials) if m.name.split('.')[0] in OLD]
bm = bmesh.new()
bm.from_mesh(me)
old_faces = [f for f in bm.faces if f.material_index in old_slots]
assert old_faces, f'no old helmet (materials {OLD}) in {src}: refit takes a file from helmet_swap.py, not its own output'
ov = np.array([body.matrix_world @ v.co for v in {v for f in old_faces for v in f.verts}])
lo, hi = ov.min(0), ov.max(0)
bmesh.ops.delete(bm, geom=old_faces, context='FACES')
bm.to_mesh(me)
bm.free()
for i in sorted(old_slots, reverse=True):
    m = me.materials.pop(index=i)
    bpy.data.materials.remove(m)                     # the new parts bring `visor` and `helmet-black` by name
print(f'[refit] old helmet: {len(old_faces)} faces, {((hi - lo)[0]) / H * 180:.1f} cm wide at 1.8 m, rim at {lo[2] / H:.3f} H')

# ---- the new helmet
with bpy.data.libraries.load(helmet_blend) as (src_lib, into):
    into.objects = [n for n in src_lib.objects if n.startswith('helmet_')]
parts = [o for o in into.objects if o is not None]
s = HELMET_W * H / 0.82                              # the donor shell is 0.82 wide
for o in parts:
    sc.collection.objects.link(o)
    for v in o.data.vertices:
        v.co = v.co * s
nv = np.array([v.co for o in parts for v in o.data.vertices])
shift = np.r_[(lo[:2] + hi[:2]) / 2 - (nv.min(0)[:2] + nv.max(0)[:2]) / 2, lo[2] - nv.min(0)[2]]
for o in parts:
    for v in o.data.vertices:
        v.co = v.co + Vector(shift)
if CAM:
    nv = nv + shift
    size = np.array([0.062, 0.045, 0.033]) * H / 1.8
    bpy.ops.mesh.primitive_cube_add(size=1, location=((nv.min(0)[0] + nv.max(0)[0]) / 2,
                                                      (nv.min(0)[1] + nv.max(0)[1]) / 2 - 0.012 * H,
                                                      nv.max(0)[2] + size[2] / 2 - 0.004 * H))
    cam = bpy.context.active_object
    cam.scale = size
    bpy.ops.object.transform_apply(location=True, scale=True)
    bev = cam.modifiers.new('bevel', 'BEVEL')
    bev.width, bev.segments = 0.004 * H, 3
    bpy.ops.object.modifier_apply(modifier='bevel')
    cam.data.materials.append(next(m for m in bpy.data.materials if m.name.startswith('helmet-black-plain')))
    parts.append(cam)
uv_name = me.uv_layers.active.name
for o in parts:
    o.vertex_groups.new(name='mixamorig:Head').add(list(range(len(o.data.vertices))), 1.0, 'REPLACE')
    if not o.data.uv_layers:
        o.data.uv_layers.new(name=uv_name)
    o.data.uv_layers[0].name = uv_name
bpy.ops.object.select_all(action='DESELECT')
for o in parts + [body]:
    o.select_set(True)
bpy.context.view_layer.objects.active = body
bpy.ops.object.join()
print(f'[refit] new helmet x{s:.3f} ({HELMET_W * 180:.1f} cm wide at 1.8 m), rim at {lo[2] / H:.3f} H{", camera on top" if CAM else ""}')
bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', export_image_format='JPEG', export_jpeg_quality=88,
                          export_skins=True, export_animations=False, export_draco_mesh_compression_enable=False)
