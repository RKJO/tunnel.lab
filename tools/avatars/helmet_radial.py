# blender -b --factory-startup -P helmet_radial.py -- g35-tripo-hd.glb out_dir
# Canonical helmet frame: front = -Y, up = +Z, origin = bbox centre. Dumps the outer radial map r(az, el)
# (az 0 = front, positive toward +X; el = elevation) sampled every STEP degrees, plus the canonical HD mesh.
import bpy, sys, math
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

src, out = sys.argv[sys.argv.index("--") + 1:][:2]
STEP = 0.5
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
ob = meshes[0]
assert len(meshes) == 1, [o.name for o in meshes]
rot = Matrix.Rotation(math.pi, 4, "Z")  # donor looks at +Y
me = ob.data
M = rot @ ob.matrix_world
n = len(me.vertices)
co = np.empty(n * 3, np.float64); me.vertices.foreach_get("co", co); co = co.reshape(n, 3)
M3 = np.array(M.to_3x3()); T = np.array(M.translation)
co = co @ M3.T + T
c = (co.min(0) + co.max(0)) / 2
co -= c
me.vertices.foreach_set("co", co.ravel()); me.update()
ob.parent = None; ob.matrix_world = Matrix.Identity(4)
for o in list(bpy.data.objects):
    if o is not ob:
        bpy.data.objects.remove(o, do_unlink=True)
print("SIZE", (co.max(0) - co.min(0)).round(4))

dg = bpy.context.evaluated_depsgraph_get()
bvh = BVHTree.FromObject(ob, dg)
az = np.arange(-180, 180, STEP)
el = np.arange(-90 + STEP / 2, 90, STEP)
R = np.zeros((len(el), len(az)), np.float32)
big = 2.0
for i, e in enumerate(np.radians(el)):
    ce, se = math.cos(e), math.sin(e)
    for j, a in enumerate(np.radians(az)):
        d = Vector((math.sin(a) * ce, -math.cos(a) * ce, se))
        hit = bvh.ray_cast(d * big, -d, big)
        R[i, j] = (hit[0].length if hit[0] is not None else 0.0)   # 0 = the open bottom; helmet_build.py reads it so
np.save(f"{out}/radial.npy", R)
print("RADIAL", R.shape, float(R.min()), float(R.max()))
bpy.ops.wm.save_as_mainfile(filepath=f"{out}/helmet_hd.blend")
