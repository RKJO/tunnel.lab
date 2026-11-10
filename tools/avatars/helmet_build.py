# blender -b --factory-startup -P helmet_build.py -- work_dir
# work_dir holds helmet_hd.blend + radial.npy (helmet_radial.py). Writes work_dir/helmet.blend with three
# objects in the canonical helmet frame (front -Y, up +Z, origin = bbox centre, donor units):
#   helmet_shell — outer shell, low-poly, normal map baked from the 2M-triangle donor
#   helmet_inner — dark lining seen through the bottom opening
#   helmet_visor — separate smooth visor with an analytic outline (material `visor`, as Flyer.jsx expects)
import bpy, sys, math, os
import numpy as np
from mathutils.geometry import delaunay_2d_cdt

work = sys.argv[sys.argv.index("--") + 1]
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import visor_outline as vo

STEP = 0.5
SHELL_TRIS, INNER_TRIS = 10000, 2400
NORMAL_PX = 1024

bpy.ops.wm.open_mainfile(filepath=f"{work}/helmet_hd.blend")
sc = bpy.context.scene
hd = next(o for o in sc.objects if o.type == "MESH")
R = np.load(f"{work}/radial.npy")
NEL, NAZ = R.shape


def angles(p):
    rad = np.linalg.norm(p, axis=1)
    az = np.degrees(np.arctan2(p[:, 0], -p[:, 1]))
    el = np.degrees(np.arcsin(np.clip(p[:, 2] / np.maximum(rad, 1e-9), -1, 1)))
    return az, el, rad


def lookup(grid, az, el):
    j = np.round((az + 180) / STEP).astype(int) % NAZ
    i = np.clip(np.round((el + 90 - STEP / 2) / STEP).astype(int), 0, NEL - 1)
    return grid[i, j]


def direction(az, el):
    a, e = np.radians(az), np.radians(el)
    return np.c_[np.sin(a) * np.cos(e), -np.cos(a) * np.cos(e), np.sin(e)]


def new_object(name, co, tris):
    used = np.unique(tris)
    remap = np.full(len(co), -1, np.int64); remap[used] = np.arange(len(used))
    co, tris = co[used], remap[tris]
    me = bpy.data.meshes.new(name)
    me.vertices.add(len(co)); me.vertices.foreach_set("co", co.astype(np.float32).ravel())
    me.loops.add(tris.size); me.loops.foreach_set("vertex_index", tris.astype(np.int32).ravel())
    me.polygons.add(len(tris)); me.polygons.foreach_set("loop_start", np.arange(0, tris.size, 3, dtype=np.int32))
    me.update(calc_edges=True); me.validate()
    me.polygons.foreach_set("use_smooth", np.ones(len(tris), bool))
    ob = bpy.data.objects.new(name, me); sc.collection.objects.link(ob)
    return ob


def big_parts(nv, t, min_faces=300):
    """Mask of triangles that belong to connected components with at least min_faces faces. The radial
    threshold leaves thousands of one-triangle crumbs along its edge; decimation keeps them as specks."""
    lab = np.arange(nv)
    while True:
        new = lab.copy()
        m = lab[t].min(1)
        for k in range(3):
            np.minimum.at(new, t[:, k], m)
        while True:                                   # pointer jumping
            nn = new[new]
            if np.array_equal(nn, new):
                break
            new = nn
        if np.array_equal(new, lab):
            break
        lab = new
    face_lab = lab[t[:, 0]]
    ids, counts = np.unique(face_lab, return_counts=True)
    keep = np.isin(face_lab, ids[counts >= min_faces])
    print(f"PARTS {len(ids)} components, kept {int((counts >= min_faces).sum())} with {int(keep.sum())} of {len(t)} faces")
    return keep


def only(*obs):
    bpy.ops.object.select_all(action="DESELECT")
    for o in obs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = obs[-1]


def decimate(ob, tris):
    only(ob)
    m = ob.modifiers.new("dec", "DECIMATE"); m.ratio = tris / len(ob.data.polygons)
    bpy.ops.object.modifier_apply(modifier="dec")
    ob.data.polygons.foreach_set("use_smooth", np.ones(len(ob.data.polygons), bool))


def material(name, color, rough, metal=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    return m, b


# ---- donor faces: outer skin / under the visor / lining
me = hd.data
nv, nf = len(me.vertices), len(me.polygons)
co = np.empty(nv * 3, np.float32); me.vertices.foreach_get("co", co); co = co.reshape(nv, 3).astype(np.float64)
assert len(me.loops) == nf * 3, "donor is expected to be triangles only"
tris = np.empty(nf * 3, np.int32); me.loops.foreach_get("vertex_index", tris); tris = tris.reshape(nf, 3)
# the donor is stitched from hundreds of patches that only touch: weld coincident vertices, otherwise every
# patch is decimated on its own and the seams tear open
q = np.round(co / 2e-5).astype(np.int64); q -= q.min(0)
key = (q[:, 0] * (int(q[:, 1].max()) + 1) + q[:, 1]) * (int(q[:, 2].max()) + 1) + q[:, 2]
_, first, inv = np.unique(key, return_index=True, return_inverse=True)
print(f"WELD {nv} -> {len(first)} vertices")
co, tris, nv = co[first], inv[tris], len(first)
ok = (tris[:, 0] != tris[:, 1]) & (tris[:, 1] != tris[:, 2]) & (tris[:, 0] != tris[:, 2])
tris = tris[ok]
cen = co[tris].mean(1)
az, el, rad = angles(cen)
outer_r = lookup(R, az, el)
# Lining = faces that look at the head (normal toward the centre) and sit well below the outermost surface.
# Depth alone is not enough: steep step walls (chin ledge under the visor) lie deep along the ray as well.
fn = np.cross(co[tris[:, 1]] - co[tris[:, 0]], co[tris[:, 2]] - co[tris[:, 0]])
facing = (fn * cen).sum(1) / (np.linalg.norm(fn, axis=1) * rad + 1e-20)
depth = outer_r - rad
lining = (outer_r == 0) | ((facing < -0.2) & (depth > 0.03))
is_outer = ~lining
poly = vo.outline()
under_visor = is_outer & vo.inside(az, el, poly, margin=0.4)   # no shell left to poke through the visor
is_inner = lining | ((facing < 0.1) & (depth > 0.02))      # a little wider than `lining`: overlap at the rim
print(f"FACES donor {nf}: shell {int((is_outer & ~under_visor).sum())}, under visor {int(under_visor.sum())}, lining {int(is_inner.sum())}")

shell_t = tris[is_outer & ~under_visor]
shell_t = shell_t[big_parts(nv, shell_t)]
inner_t = tris[is_inner]
inner_t = inner_t[big_parts(nv, inner_t)]
src_t = tris[is_outer]                      # bake source keeps the faces under the visor: rays cast from the
src_t = src_t[big_parts(nv, src_t)]         # strip next to the visor edge must still find the donor surface
shell_hd = new_object("shell_hd", co, src_t)
shell = new_object("helmet_shell", co, shell_t)
inner = new_object("helmet_inner", co, inner_t)
bpy.data.objects.remove(hd, do_unlink=True)
decimate(shell, SHELL_TRIS)
decimate(inner, INNER_TRIS)

# ---- shell: fresh UVs, normal map baked from the donor
sme = shell.data
sv = np.empty(len(sme.vertices) * 3, np.float32); sme.vertices.foreach_get("co", sv); sv = sv.reshape(-1, 3).astype(np.float64)
saz, sel, _ = angles(sv)
rho = (90 - sel) / (90 - sel.min() + 2.0) * 0.5
vuv = np.c_[0.5 + rho * np.sin(np.radians(saz)), 0.5 - rho * np.cos(np.radians(saz))]
li = np.empty(len(sme.loops), np.int32); sme.loops.foreach_get("vertex_index", li)
sme.uv_layers.new(name="UVMap").data.foreach_set("uv", vuv[li].astype(np.float32).ravel())
print(f"UV shell el {sel.min():.1f}..{sel.max():.1f}")
img = bpy.data.images.new("helmet_normal", NORMAL_PX, NORMAL_PX, alpha=False, is_data=True)
img.generated_color = (0.5, 0.5, 1.0, 1.0)
mat, bsdf = material("helmet-black", (0.012, 0.012, 0.014), 0.55)
nt = mat.node_tree
tex = nt.nodes.new("ShaderNodeTexImage"); tex.image = img
nt.nodes.active = tex
shell.data.materials.append(mat)
sc.render.engine = "CYCLES"; sc.cycles.device = "CPU"; sc.cycles.samples = 4
only(shell_hd, shell)
bpy.ops.object.bake(type="NORMAL", normal_space="TANGENT", use_selected_to_active=True,
                    cage_extrusion=0.012, max_ray_distance=0.03, margin=8)
img.filepath_raw = f"{work}/helmet_normal.png"; img.file_format = "PNG"; img.save()
img.pack()
nm = nt.nodes.new("ShaderNodeNormalMap")
nt.links.new(tex.outputs["Color"], nm.inputs["Color"])
nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
bpy.data.objects.remove(shell_hd, do_unlink=True)
# Step walls run along the projection rays, so their UV triangles collapse to slivers and the tangent frame
# there is garbage (dark jagged triangles under the visor). Those faces get the same lacquer without the map.
st = np.empty(len(sme.polygons) * 3, np.int32); sme.loops.foreach_get("vertex_index", st); st = st.reshape(-1, 3)
a3 = np.linalg.norm(np.cross(sv[st[:, 1]] - sv[st[:, 0]], sv[st[:, 2]] - sv[st[:, 0]]), axis=1)
e1, e2 = vuv[st[:, 1]] - vuv[st[:, 0]], vuv[st[:, 2]] - vuv[st[:, 0]]
ratio = np.abs(e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]) / (a3 + 1e-20)
sliver = ratio < 0.5 * np.median(ratio)
# their loops get a UV of their own, so the tangents of the mapped neighbours are built without them
luv = vuv[li].copy()
luv[np.repeat(sliver, 3)] = (0.004, 0.004)
sme.uv_layers.active.data.foreach_set("uv", luv.astype(np.float32).ravel())
plain, _ = material("helmet-black-plain", (0.012, 0.012, 0.014), 0.55)
shell.data.materials.append(plain)
sme.polygons.foreach_set("material_index", sliver.astype(np.int32))
print(f"SLIVERS {int(sliver.sum())} of {len(sliver)} shell faces without the normal map")

liner, _ = material("helmet-liner", (0.008, 0.008, 0.009), 0.95)
inner.data.materials.append(liner)
# the lining shares a band with the shell at the rim: sink it 1 mm into the wall so the two never fight
ime = inner.data
iv = np.empty(len(ime.vertices) * 3, np.float32); ime.vertices.foreach_get("co", iv)
inr = np.empty(len(ime.vertices) * 3, np.float32); ime.vertices.foreach_get("normal", inr)
ime.vertices.foreach_set("co", iv - inr * 0.004); ime.update()

# ---- visor: low-order surface fitted to the donor inside the outline, lifted just above it
azg = np.arange(-180, 180, STEP); elg = np.arange(-90 + STEP / 2, 90, STEP)
AZG, ELG = np.meshgrid(azg, elg)
inside = vo.inside(AZG, ELG, poly)
ridge = np.abs(AZG) < 4.0                       # the donor has a stray vertical ridge down the visor centre
fit_at = inside & ~ridge & (R > 0)


def basis(a, e):
    a, e = a / 75.0, (e + 4.0) / 34.0
    return np.stack([a ** (2 * i) * e ** j for i in range(4) for j in range(5)], axis=-1)


coef, *_ = np.linalg.lstsq(basis(AZG[fit_at], ELG[fit_at]), R[fit_at].astype(np.float64), rcond=None)
fit = lambda a, e: basis(np.asarray(a, float), np.asarray(e, float)) @ coef
band = fit_at & ~vo.inside(AZG, ELG, poly, margin=4.0)       # the frame strip the visor edge rests on
lift = max(float((R[band] - fit(AZG[band], ELG[band])).max()), 0.0) + 0.002
res = R[fit_at] - fit(AZG[fit_at], ELG[fit_at])
print(f"VISOR fit residual rms {res.std():.4f}, max {np.abs(res).max():.4f}; lift {lift:.4f}")

GRID = 3.0
ga, ge = np.meshgrid(np.arange(-72, 72.1, GRID), np.arange(-36, 30.1, GRID))
ga, ge = ga.ravel(), ge.ravel()
keep = vo.inside(ga, ge, poly, margin=1.6)
edge = poly[::2]                                 # 240 boundary points
pts2 = np.r_[edge, np.c_[ga[keep], ge[keep]]]
ne = len(edge)
out_v, _, out_f, *_ = delaunay_2d_cdt([tuple(p) for p in pts2], [(i, (i + 1) % ne) for i in range(ne)], [], 1, 1e-6)
out_v = np.array([tuple(v) for v in out_v])
vt = np.array([f for f in out_f if len(f) == 3], np.int64)
assert len(vt) == len(out_f), "CDT returned non-triangles"
surf = direction(out_v[:, 0], out_v[:, 1]) * (fit(out_v[:, 0], out_v[:, 1]) + lift)[:, None]
# winding: normals must point away from the helmet centre
n0 = np.cross(surf[vt[:, 1]] - surf[vt[:, 0]], surf[vt[:, 2]] - surf[vt[:, 0]])
flip = (n0 * surf[vt].mean(1)).sum(1) < 0
vt[flip] = vt[flip][:, ::-1]
# edge wall (the visor is a sheet): boundary ring repeated 3 mm deeper, own vertices so the edge stays crisp
d2 = np.linalg.norm(out_v[:, None, :] - edge[None, :, :], axis=2)
ring = d2.argmin(0)                               # CDT vertex index of every boundary point
assert d2.min(0).max() < 1e-4
top_ring = surf[ring]
low_ring = top_ring * (1 - 0.012 / np.linalg.norm(top_ring, axis=1, keepdims=True))
base = len(surf)
wall_co = np.r_[top_ring, low_ring]
i = np.arange(ne); j = (i + 1) % ne
wall = np.r_[np.c_[base + i, base + ne + i, base + j], np.c_[base + j, base + ne + i, base + ne + j]]
all_co = np.r_[surf, wall_co]
wn = np.cross(all_co[wall[:, 1]] - all_co[wall[:, 0]], all_co[wall[:, 2]] - all_co[wall[:, 0]])
outward = all_co[wall].mean(1) - surf.mean(0)
if (wn * outward).sum() < 0:
    wall = wall[:, ::-1]
visor = new_object("helmet_visor", all_co, np.r_[vt, wall])
vmat, _ = material("visor", (0.13, 0.15, 0.18), 0.06, metal=1.0)
visor.data.materials.append(vmat)

for o in (shell, inner, visor):
    print("OBJ", o.name, "tris", len(o.data.polygons), "verts", len(o.data.vertices))
bpy.ops.wm.save_as_mainfile(filepath=f"{work}/helmet.blend")
