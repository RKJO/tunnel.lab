"""Remaster of a flyer from its raw Tripo rig (2M triangles, 4096 textures) into an app-ready GLB.

    blender -b --factory-startup -P flyer_remaster.py -- rig.glb helmet.blend out.glb
        [--tris 32000] [--helmet-w 0.125] [--shoes-from donor_rig.glb] [--shoes white|keep]
        [--no-red-above 0.775] [--elbow-ratio 1.12] [--crotch 0.9] [--collar 0.852,0.870]

Final Czarny:   a4_rig.glb ... --shoes-from b3_rig.glb --no-red-above 0.775 --elbow-ratio 1.12
Final Czerwony: b3_rig.glb ... --crotch 0.9 --collar 0.852,0.870

Unlike tools/avatars/tripo_to_app.py (decimate + keep Tripo's UVs) this
1. corrects the anatomy on the raw mesh and skeleton together (numbers in units of stature H):
   A. legs lean forward from the ankles -> hips brought back over the ankles (hip 0.02 H ahead of the ankle joint);
   B. waist and pelvis are ~12 % too deep front-to-back -> depth scaled around the mid-depth line;
   B2. chest is 29-30 cm deep (95th percentile) and the upper back humps -> back pulled toward the chest by 9 %;
   C. belly sticks out past the chest -> tucked until the chest leads by 0.006 H;
   D. upper arms are 15-25 % thicker in depth than in height -> depth scaled around the arm axis;
   E. head over the shoulders (ear above the shoulder joint / chest mid-depth), neck follows;
   F. a bulge at the crotch (generator artefact on the red suit) is flattened by --crotch;
   G. the generated neck ends in shreds under the helmet -> replaced by a plain adult neck (12 cm) and a collar band
      laid over the edge the suit was cut along, moving with the shoulders under it;
2. removes the generated head, helmet and neck; with --shoes-from also everything below the trouser hem: the
   donor's shoes (the red flyer's clean low-top sneakers) come in and the trouser legs are drawn down to them;
3. bakes colour and a tangent normal map from the raw mesh onto a welded, decimated mesh with fresh UVs, then
   edits the baked colour where a 3D position decides (white shoes, socks, logo leftovers, crotch shading);
4. fixes the skeleton like tripo_to_app.py (no Root, ankles, tips), optionally moves a misplaced elbow joint
   (--elbow-ratio = upper arm : forearm) with the skin weights, and mounts the helmet rigidly on the Head bone.
"""
import math
import sys

import bpy
import numpy as np
from mathutils import Vector
from mathutils.kdtree import KDTree

args = sys.argv[sys.argv.index('--') + 1:]
src, helmet_blend, dst = args[:3]


def opt(name, default=None, cast=str):
    return cast(args[args.index(name) + 1]) if name in args else default


TRIS = opt('--tris', 32000, int)
HELMET_W = opt('--helmet-w', 0.125, float)   # helmet width in statures; a real full-face is ~22 cm = 0.122-0.125 H
SHOES_FROM = opt('--shoes-from')
SHOES = opt('--shoes', 'white')
NO_RED = opt('--no-red-above', None, float)
COLLAR = opt('--collar')                    # 'front,back' heights of the collar edge in statures; default: measured
ELBOW = opt('--elbow-ratio', None, float)
CROTCH = opt('--crotch', 0.5, float)
TEX = 2048
HELMET_UP = 0.069             # helmet centre above the head joint, statures
HEAD_CUT = 0.895              # everything above goes (it is inside the helmet)


def only(*obs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = obs[-1]


def load_rig(path):
    """Raw Tripo rig, turned to face -Y (the engine's +Z in glTF), transforms applied. -> (armature, mesh)"""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    arm = next(o for o in new if o.type == 'ARMATURE')
    mesh = next(o for o in new if o.type == 'MESH' and o.parent == arm)
    extra = [o for o in new if o.type == 'MESH' and o is not mesh]
    new = [o for o in new if o not in extra]
    for o in extra:
        bpy.data.objects.remove(o, do_unlink=True)          # importer's bone-shape icosphere
    for o in new:
        if o.parent is None:
            o.rotation_mode = 'XYZ'
            o.rotation_euler.z -= math.radians(90)
    bpy.context.view_layer.update()
    only(mesh, arm)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    return arm, mesh


def get_co(ob):
    n = len(ob.data.vertices)
    a = np.empty(n * 3, np.float32)
    ob.data.vertices.foreach_get('co', a)
    M = np.array(ob.matrix_world)
    return a.reshape(n, 3).astype(np.float64) @ M[:3, :3].T + M[:3, 3]


def set_co(ob, w):
    Mi = np.array(ob.matrix_world.inverted())
    ob.data.vertices.foreach_set('co', (w @ Mi[:3, :3].T + Mi[:3, 3]).astype(np.float32).ravel())
    ob.data.update()


def triangles(ob):
    me = ob.data
    assert len(me.loops) == len(me.polygons) * 3, 'mesh is expected to be triangles only'
    t = np.empty(len(me.loops), np.int32)
    me.loops.foreach_get('vertex_index', t)
    return t.reshape(-1, 3)


def vertex_colors(ob):
    """sRGB colour of the mesh's base-colour texture under every vertex (1024 px copy is plenty)."""
    me = ob.data
    img = next(n.image for m in me.materials for n in m.node_tree.nodes
               if n.type == 'TEX_IMAGE' and n.image and n.image.name.lower().startswith('color'))
    small = img.copy()
    small.scale(1024, 1024)
    px = np.empty(1024 * 1024 * 4, np.float32)
    small.pixels.foreach_get(px)
    px = px.reshape(1024, 1024, 4)
    bpy.data.images.remove(small)
    uv = np.empty(len(me.loops) * 2, np.float32)
    me.uv_layers.active.data.foreach_get('uv', uv)
    li = np.empty(len(me.loops), np.int32)
    me.loops.foreach_get('vertex_index', li)
    vuv = np.zeros((len(me.vertices), 2), np.float32)
    vuv[li] = uv.reshape(-1, 2)
    ix = np.clip((vuv[:, 0] % 1.0 * 1024).astype(int), 0, 1023)
    iy = np.clip((vuv[:, 1] % 1.0 * 1024).astype(int), 0, 1023)
    return px[iy, ix, :3]


def delete_faces(ob, mask):
    n = len(ob.data.polygons)
    only(ob)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_mode(type='FACE')
    bpy.ops.mesh.select_all(action='DESELECT')       # the importer leaves everything selected
    bpy.ops.object.mode_set(mode='OBJECT')
    ob.data.polygons.foreach_set('select', mask)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.delete(type='FACE')
    bpy.ops.object.mode_set(mode='OBJECT')
    assert len(ob.data.polygons) == n - int(mask.sum()), (len(ob.data.polygons), n, int(mask.sum()))


is_skin = lambda c: (c[..., 0] > 0.35) & (c[..., 1] > 0.5 * c[..., 0]) & (c[..., 1] < 0.92 * c[..., 0]) & (c[..., 2] > 0.3 * c[..., 0])
is_red = lambda c: (c[..., 0] > 0.16) & (c[..., 1] < 0.5 * c[..., 0]) & (c[..., 2] < 0.55 * c[..., 0])
lum = lambda c: 0.2126 * c[..., 0] + 0.7152 * c[..., 1] + 0.0722 * c[..., 2]
smooth01 = lambda u: np.clip(u, 0, 1) ** 2 * (3 - 2 * np.clip(u, 0, 1))

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
arm, hd = load_rig(src)
co = get_co(hd)
vcol = vertex_colors(hd)
floor = co[:, 2].min()
jnames = [b.name for b in arm.data.bones]
J = np.array([arm.matrix_world @ b.head_local for b in arm.data.bones])       # joints, moved with the mesh
ji = lambda name: jnames.index(f'mixamorig:{name}')
jy = lambda name: J[ji(name), 1]
jz = lambda name: J[ji(name), 2]
H = (jz('Head') - floor) / 0.871
print(f'[remaster] {src}: {len(co)} vertices, stature {H:.4f}, floor {floor:.4f}')


def profile(p):
    """Trunk side profile per height: t (statures), front, back (y, model units). Arms excluded by |x|."""
    t = (p[:, 2] - floor) / H
    trunk = np.abs(p[:, 0]) < 0.105 * H
    ts = np.arange(0.02, 1.0, 0.004)
    idx = np.clip(((t - 0.02) / 0.004 + 0.5).astype(int), 0, len(ts) - 1)
    front = np.full(len(ts), np.inf); back = np.full(len(ts), -np.inf)
    np.minimum.at(front, idx[trunk], p[trunk, 1]); np.maximum.at(back, idx[trunk], p[trunk, 1])
    k = np.exp(-0.5 * (np.arange(-9, 10) / 3.0) ** 2); k /= k.sum()
    sm = lambda a: np.convolve(np.r_[a[:1].repeat(9), a, a[-1:].repeat(9)], k, 'valid')
    return ts, sm(front), sm(back)


# ---- the correction field: built step by step on the mesh, replayed on the joints
steps = []          # functions p (n, 3) -> p, each a closure over numbers measured from the mesh at that point


def apply(fn):
    global co, J
    co, J = fn(co), fn(J)
    steps.append(fn)


# A. hips back over the ankles
ta = (0.5 * (jz('LeftFoot') + jz('RightFoot')) - floor) / H + 0.02
lean = 0.5 * (jy('LeftUpLeg') + jy('RightUpLeg')) - 0.5 * (jy('LeftFoot') + jy('RightFoot'))
dA = (-0.020 * H) - lean


def step_a(p, ta=ta, th=0.56, dA=dA):
    u = np.clip(((p[:, 2] - floor) / H - ta) / (th - ta), 0, 1)
    q = p.copy(); q[:, 1] += dA * (0.5 * u + 0.5 * smooth01(u)); return q


apply(step_a)
print(f'[A] hip {lean / H:+.3f} H ahead of the ankle -> moved {dA / H:+.3f} H')

# B. waist and pelvis depth
ts, front, back = profile(co)
mid = 0.5 * (front + back)


def step_b(p, ts=ts, mid=mid):
    t = (p[:, 2] - floor) / H
    w = smooth01((t - 0.42) / 0.08) * (1 - smooth01((t - 0.64) / 0.07))
    m = np.interp(t, ts, mid)
    q = p.copy(); q[:, 1] = m + (p[:, 1] - m) * (1 - 0.10 * w); return q


apply(step_b)

# B2. chest depth: the back comes toward the chest, the front stays
ts, front, back = profile(co)
chest_depth = float(np.median((back - front)[(ts > 0.72) & (ts < 0.80)]))


def step_b2(p, ts=ts, front=front):
    t = (p[:, 2] - floor) / H
    w = smooth01((t - 0.64) / 0.08) * (1 - smooth01((t - 0.86) / 0.04))
    w = w * (1 - smooth01((np.abs(p[:, 0]) - 0.10 * H) / (0.055 * H)))
    f = np.interp(t, ts, front)
    q = p.copy(); q[:, 1] = f + (p[:, 1] - f) * (1 - 0.09 * w); return q


apply(step_b2)
print(f'[B] waist/pelvis depth -10 %; [B2] chest {chest_depth / H * 180:.1f} cm deep -> -9 % from the back')

# C. belly behind the chest
ts, front, back = profile(co)
mid = 0.5 * (front + back)
chest = np.median(front[(ts > 0.72) & (ts < 0.78)])
band = (ts > 0.56) & (ts < 0.66)
belly, tb = front[band].min(), ts[band][front[band].argmin()]
dC = float(np.clip(chest - belly + 0.006 * H, 0, 0.03 * H))


def step_c(p, ts=ts, mid=mid, front=front, tb=tb, dC=dC):
    t = (p[:, 2] - floor) / H
    m, f = np.interp(t, ts, mid), np.interp(t, ts, front)
    wz = np.exp(-0.5 * ((t - tb) / 0.05) ** 2)
    wy = np.clip((m - p[:, 1]) / np.maximum(m - f, 1e-6), 0, 1)
    wx = 1 - 0.45 * np.clip(np.abs(p[:, 0]) / (0.1 * H), 0, 1) ** 2
    trunk = (np.abs(p[:, 0]) < 0.16 * H) & (t > 0.40) & (t < 0.80)
    q = p.copy(); q[:, 1] += dC * wz * wy * wx * trunk; return q


apply(step_c)
print(f'[C] belly {(chest - belly) / H:+.3f} H past the chest -> tucked {dC / H:.3f} H')

# D. upper arm depth, around the shoulder-elbow axis
for side, sgn in (('Left', 1), ('Right', -1)):
    a, b = J[ji(f'{side}Arm')].copy(), J[ji(f'{side}ForeArm')].copy()

    def step_d(p, a=a, b=b, sgn=sgn):
        x = p[:, 0] * sgn
        w = smooth01((x - 0.135 * H) / (0.03 * H)) * (1 - smooth01((x - 0.25 * H) / (0.04 * H)))
        w = w * ((p[:, 2] - floor) / H > 0.70)
        u = np.clip((p[:, 0] - a[0]) / (b[0] - a[0]), 0, 1)
        axis_y = a[1] + (b[1] - a[1]) * u
        q = p.copy(); q[:, 1] = axis_y + (p[:, 1] - axis_y) * (1 - 0.13 * w); return q
    apply(step_d)

# E. head over the shoulders
ts, front, back = profile(co)
chest_mid = np.interp(0.76, ts, 0.5 * (front + back))
ear = 0.5 * (0.5 * (jy('LeftArm') + jy('RightArm')) + chest_mid)
dE = ear - jy('Head')


def step_e(p, dE=dE):
    u = smooth01(((p[:, 2] - floor) / H - 0.825) / 0.046)
    q = p.copy(); q[:, 1] += dE * u; return q


apply(step_e)
print(f'[D] upper arms depth -13 %; [E] head joint moved {dE / H:+.3f} H to sit over the shoulders')

# F. crotch bulge: what sticks out past the front of the upper thighs right beside it is pulled in
tt = (co[:, 2] - floor) / H
ts_f = np.arange(0.44, 0.60, 0.004)
side_f = np.full(len(ts_f), np.inf)
beside = (np.abs(co[:, 0]) > 0.05 * H) & (np.abs(co[:, 0]) < 0.065 * H) & (tt > 0.438) & (tt < 0.598)
np.minimum.at(side_f, np.clip(((tt[beside] - 0.44) / 0.004 + 0.5).astype(int), 0, len(ts_f) - 1), co[beside, 1])
kf = np.exp(-0.5 * (np.arange(-4, 5) / 1.5) ** 2); kf /= kf.sum()
side_f = np.convolve(np.r_[side_f[:1].repeat(4), side_f, side_f[-1:].repeat(4)], kf, 'valid')


def step_f(p, ts_f=ts_f, side_f=side_f):
    t = (p[:, 2] - floor) / H
    w = (1 - smooth01((np.abs(p[:, 0]) - 0.028 * H) / (0.02 * H))) * smooth01((t - 0.455) / 0.015) * (1 - smooth01((t - 0.57) / 0.015))
    over = np.maximum((np.interp(t, ts_f, side_f) - 0.004 * H) - p[:, 1], 0)
    q = p.copy(); q[:, 1] += CROTCH * w * over; return q


before = co[:, 1].copy()
apply(step_f)
print(f'[F] crotch: {int((co[:, 1] - before > 1e-5).sum())} vertices pulled in, at most {(co[:, 1] - before).max() / H * 180:.1f} cm')
ts_body, front_body, _ = profile(co)

# G. neck. The generated neck ends in shreds of the old helmet, dark fabric climbs up the nape and the stump
#    shows under the new helmet. It is replaced: everything above a clean collar edge goes, and a plain neck
#    of adult size (12 cm wide and deep, leaning forward, widening into the shoulders) rises from inside the
#    collar deep into the helmet.
nk, hj = J[ji('Neck')].copy(), J[ji('Head')].copy()
tt = (co[:, 2] - floor) / H
axis = lambda t: nk[:2] + (hj[:2] - nk[:2]) * np.clip((np.asarray(t) * H + floor - nk[2]) / (hj[2] - nk[2]), -0.5, 1.6)[:, None]
ax_v = axis(tt)
r_axis = np.linalg.norm(co[:, :2] - ax_v, axis=1)
gi = hd.vertex_groups['mixamorig:Head'].index
head_w = np.zeros(len(hd.data.vertices), np.float32)
for v in hd.data.vertices:
    for g in v.groups:
        if g.group == gi:
            head_w[v.index] = g.weight
            break
central = is_skin(vcol) & (np.abs(co[:, 0] - ax_v[:, 0]) < 0.02 * H) & (r_axis < 0.07 * H)
s_c = co[:, 1] - ax_v[:, 1]
front_skin = central & (tt > 0.83) & (tt < 0.89) & (s_c < 0.02 * H) & (s_c > -0.06 * H)
skin_ref = is_skin(vcol) & (r_axis < 0.06 * H) & (tt > 0.85) & (tt < 0.89)
skin_rgb = np.median(vcol[skin_ref], axis=0) if skin_ref.sum() > 100 else np.array([0.62, 0.45, 0.40])
if COLLAR:
    c_front, c_back = (float(v) for v in COLLAR.split(','))
else:
    c_front = float(np.percentile(tt[front_skin], 2)) + 0.002 if front_skin.sum() > 50 else 0.85
    c_back = c_front + 0.018
th_v = front_skin & (head_w < 0.6) & (tt > c_front) & (tt < c_front + 0.02)
throat = float(np.clip(np.percentile(s_c[th_v], 10), -0.022 * H, -0.005 * H)) if th_v.sum() > 50 else -0.012 * H
cloth = ~is_skin(vcol) & (head_w < 0.3) & (r_axis < 0.09 * H) & (tt > c_front - 0.03) & (tt < c_front)
cloth_rgb = np.median(vcol[cloth], axis=0) if cloth.sum() > 100 else np.array([0.14, 0.11, 0.15])
print(f'[G] neck rebuilt: collar edge {c_front:.3f} H in front, {c_back:.3f} H at the nape; throat {throat / H * 180:+.1f} cm from the axis; skin {skin_rgb.round(2)}')

head_j = J[ji('Head')].copy()
SEG = 40
phi = np.linspace(0, 2 * np.pi, SEG, endpoint=False)
to_lin = lambda c: np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def neck_ring(tq, grow=0.0):
    """One ring of the neck at heights tq (per angle): 12 cm across and deep at 1.8 m, a little wider at the
    nape than at the throat, leaning forward, flaring into the shoulders below the collar. grow = offset outward."""
    tq = np.broadcast_to(np.asarray(tq, float), phi.shape)
    ax = axis(tq)
    flare = smooth01((c_back + 0.006 - tq) / 0.045)
    a = 0.0335 * H * (1 + 0.40 * flare) * (1 + 0.07 * np.sin(phi)) + grow
    b = 0.0330 * H * (1 + 0.22 * flare) + grow
    cy = ax[:, 1] + throat + 0.002 * H + 0.033 * H - 0.2 * (tq - 0.875) * H
    return np.c_[ax[:, 0] + a * np.cos(phi), cy + b * np.sin(phi), floor + tq * H]


t_top = c_front + (c_back - c_front) * (0.5 + 0.5 * np.sin(phi))    # the collar's top edge, per direction
top0 = neck_ring(t_top, 0.0045 * H)
NC = top0[:, :2].mean(0)                                             # the collar's centre, seen from above
rel = lambda p: p[..., :2] - NC
da = np.arctan2(rel(top0)[:, 1], rel(top0)[:, 0])
o_ = np.argsort(da)
at_dir = lambda a_, v: np.interp(a_, da[o_], v[o_], period=2 * np.pi)   # per-direction value at angles a_

# ---- what goes: the generated head, helmet and neck, the fabric above the collar edge, and (with a shoe
#      donor) everything below the trouser hem
tri = triangles(hd)
cen = co[tri].mean(1)
t = (cen[:, 2] - floor) / H
fcol = vcol[tri].mean(1)
fax = axis(t)
s_f = cen[:, 1] - fax[:, 1]
r_f = np.hypot(cen[:, 0] - fax[:, 0], s_f)
r_ell = np.hypot(cen[:, 0] - fax[:, 0], 0.8 * (s_f - 0.03 * H))
# the edge is a plane through the neck that rises toward the nape, and beyond the neck it climbs with the
# shoulder slope so that the trapezius is never cut
t_cut = c_front - 0.012 + (c_back - c_front) * np.clip((s_f + 0.02 * H) / (0.08 * H), 0, 1) + 0.7 * np.maximum(0, r_ell - 0.045 * H) / H
# ... except where the trapezius stands higher than that plane near the neck: more than 2 cm out from the collar
# it stays (up to 2 cm above the plane; old helmet and hood stand higher), so the collar band stays narrow
r_c = np.linalg.norm(rel(cen), axis=1)
trapezius = (r_c > at_dir(np.arctan2(rel(cen)[:, 1], rel(cen)[:, 0]), np.linalg.norm(rel(top0), axis=1)) + 0.011 * H) \
    & (t < t_cut + 0.012) & ~is_skin(fcol)
zone = (r_f < 0.13 * H) & (t > 0.83)
gone = (t > HEAD_CUT) | (zone & (t > t_cut) & ~trapezius) | (zone & is_skin(fcol)) | ((head_w[tri].mean(1) >= 0.5) & (t > 0.835))
n_head = int(gone.sum())
toe_new, leg_centre = {}, {}
if SHOES_FROM:
    vt = (co[:, 2] - floor) / H
    for side, sgn in (('Left', 1), ('Right', -1)):
        knee, ankle = J[ji(f'{side}Leg')], J[ji(f'{side}Foot')]
        leg_axis = lambda p: ankle[:2] + (knee[:2] - ankle[:2]) * np.clip((p[:, 2] - ankle[2]) / (knee[2] - ankle[2]), 0, 1)[:, None]
        r_leg = np.linalg.norm(cen[:, :2] - leg_axis(cen), axis=1) / H
        r_v = np.linalg.norm(co[:, :2] - leg_axis(co), axis=1) / H
        mine_v = co[:, 0] * sgn > 0
        hem = None
        for tc in np.arange(0.05, 0.16, 0.0025):          # first height where dark cloth rings the whole leg
            m = mine_v & (np.abs(vt - tc) < 0.002) & (r_v < 0.045)
            dark = m & (lum(vcol) < 0.25) & ~is_skin(vcol)
            if dark.sum() < 30 or dark.sum() < 0.8 * m.sum():
                continue
            d_ = co[dark, :2] - leg_axis(co[dark])
            if len(np.unique((np.degrees(np.arctan2(d_[:, 1], d_[:, 0])) // 30).astype(int))) >= 11:
                hem = float(tc)
                break
        assert hem is not None, 'trouser hem not found'
        mine = cen[:, 0] * sgn > 0
        cloth_f = (lum(fcol) < 0.25) & ~is_skin(fcol)
        gone |= mine & ((t < hem - 0.008) | ((t < hem + 0.004) & ~cloth_f))
        leg_centre[side] = co[mine_v & (np.abs(vt - (hem + 0.006)) < 0.006) & (r_v < 0.045), :2].mean(0)
        # the trouser leg is drawn down over the ankle into the shoe, like on the red suit
        t1, t_to = 0.27, 0.058
        cuff = mine_v & (vt >= hem - 0.004) & (vt < hem + 0.05)
        kc = 1 - 0.06 * (1 - smooth01((vt[cuff] - hem) / 0.05))        # elastic cuff
        la = leg_axis(co[cuff])
        co[cuff, :2] = la + (co[cuff, :2] - la) * kc[:, None]
        low = mine_v & (vt < t1)
        co[low, 2] = floor + H * (t1 - (t1 - vt[low]) * (t1 - t_to) / (t1 - hem))
        print(f'[remaster] {side} leg: hem at {hem:.3f} H brought down to {t_to} H')
    print(f'[remaster] old shoes: {int(gone.sum()) - n_head} faces')
set_co(hd, co)
if SHOES == 'white' and not SHOES_FROM:
    vt = (co[:, 2] - floor) / H
    own = np.where((vt < 0.03) | ((vt < 0.09) & ~is_red(vcol)))[0]
    hd.vertex_groups.new(name='shoe').add(own.tolist(), 1.0, 'REPLACE')
delete_faces(hd, gone)
print(f'[remaster] head, old helmet and neck removed: {n_head} faces')

def ring_object(name, rings, weights, colour, shade=None):
    """Mesh from stacked rings (n, SEG, 3) with bone weights per vertex {bone: (n*SEG,)} and a plain colour
    (sRGB), optionally shaded per vertex. Returns the object."""
    n = len(rings)
    quads = [(i * SEG + j, i * SEG + (j + 1) % SEG, (i + 1) * SEG + (j + 1) % SEG, (i + 1) * SEG + j)
             for i in range(n - 1) for j in range(SEG)]
    me_ = bpy.data.meshes.new(name)
    me_.from_pydata(np.asarray(rings).reshape(-1, 3).tolist(), [], quads)
    me_.update()
    ob = bpy.data.objects.new(name, me_)
    sc.collection.objects.link(ob)
    only(ob)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.mesh.quads_convert_to_tris()
    bpy.ops.object.mode_set(mode='OBJECT')
    me_.polygons.foreach_set('use_smooth', np.ones(len(me_.polygons), bool))
    me_.uv_layers.new(name=hd.data.uv_layers[0].name)
    for bname, w in weights.items():
        g = ob.vertex_groups.new(name=bname)
        for i_, w_ in enumerate(w):
            if w_ > 1e-4:
                g.add([i_], float(w_), 'REPLACE')
    m_ = bpy.data.materials.new(name)
    m_.use_nodes = True
    bs = next(nd for nd in m_.node_tree.nodes if nd.type == 'BSDF_PRINCIPLED')
    if shade is None:
        bs.inputs['Base Color'].default_value = (*to_lin(np.asarray(colour)), 1)
    else:
        ca = me_.color_attributes.new('shade', 'FLOAT_COLOR', 'POINT')
        lin = to_lin(np.asarray(colour))[None, :] * np.asarray(shade)[:, None]
        ca.data.foreach_set('color', np.c_[lin, np.ones(len(lin))].astype(np.float32).ravel())
        at = m_.node_tree.nodes.new('ShaderNodeVertexColor')
        at.layer_name = 'shade'
        m_.node_tree.links.new(at.outputs['Color'], bs.inputs['Base Color'])
    me_.materials.append(m_)
    return ob


# neck: chest -> neck -> head by height, so the hidden base stays with the collar and the top follows the helmet
tr = np.linspace(c_front - 0.045, 0.935, 18)
neck_rings = np.stack([neck_ring(t_) for t_ in tr])
tv = np.repeat(tr, SEG)


def neck_weights(t_):
    """Bone weights of the neck skin at heights t_. Head starts just under its joint (0.871 H): skin lower down
    with Head weight turns about a point above it, against the rest of the neck, and folds into a crease when the
    head tips back."""
    u1 = smooth01((t_ - (c_front - 0.04)) / 0.035)
    u2 = smooth01((t_ - 0.861) / 0.04)
    return {'mixamorig:Head': u2, 'mixamorig:Neck': u1 * (1 - u2), 'mixamorig:Spine2': (1 - u1) * (1 - u2)}


neck_w = neck_weights(tv)
# skin a touch darker where the collar and the helmet shade it
shade_at = lambda t_: 0.9 * (0.80 + 0.20 * smooth01((t_ - (c_front - 0.004)) / 0.02)) * (1 - 0.22 * smooth01((t_ - 0.885) / 0.03))
neck_shade = shade_at(tv)
# collar: a band from the neck down over the edge the fabric was cut along. A band of its own shape left that edge
# showing beside it (the edge is 1-4 cm further out and up to 2 cm higher than a plain ring, and the suit is open
# there), so the band is built on the edge as it came out of the cut: per direction the outermost open edge of the
# kept suit, welded like the low-poly. Its lower rings take the skin weights of the suit under them, so it stays
# on the shoulders when they move.
OVER = 0.006 * H                                    # how far the band reaches past the edge, over the suit
hco = get_co(hd)
htri = triangles(hd)
_, weld = np.unique(np.round(hco / 2e-5).astype(np.int64), axis=0, return_inverse=True)
weld = weld.ravel()
wt = np.sort(weld[htri], axis=1)
ed, cnt = np.unique(np.concatenate([wt[:, [0, 1]], wt[:, [1, 2]], wt[:, [0, 2]]]), axis=0, return_counts=True)
pos = np.zeros((weld.max() + 1, 3))
pos[weld] = hco
bv = pos[np.unique(ed[cnt == 1])]
br = np.linalg.norm(rel(bv), axis=1)
bt = (bv[:, 2] - floor) / H
keep_b = (br < 0.085 * H) & (bt > c_front - 0.03) & (bt < c_back + 0.03)
bv, br = bv[keep_b], br[keep_b]
ba = np.arctan2(rel(bv)[:, 1], rel(bv)[:, 0])
dirs = rel(top0) / np.linalg.norm(rel(top0), axis=1)[:, None]
r_e, z_e = np.full(SEG, np.nan), np.full(SEG, np.nan)
for j in range(SEG):
    s = np.abs((ba - da[j] + np.pi) % (2 * np.pi) - np.pi) < np.radians(7)
    if s.any():
        k = np.argmax(br[s])
        r_e[j], z_e[j] = br[s][k], bv[s][k, 2]
assert np.isfinite(r_e).sum() > 0.8 * SEG, 'cut edge around the neck not found'
jj = np.arange(SEG)
r_e = np.interp(jj, jj[np.isfinite(r_e)], r_e[np.isfinite(r_e)], period=SEG)
z_e = np.interp(jj, jj[np.isfinite(z_e)], z_e[np.isfinite(z_e)], period=SEG)
nb_max = lambda v: np.maximum.reduce([np.roll(v, -1), v, np.roll(v, 1)])   # nothing between two directions sticks out
ring_smooth = lambda v: sum(w_ * np.roll(v, k_) for k_, w_ in zip(range(-2, 3), (0.1, 0.2, 0.4, 0.2, 0.1)))
r_e, z_e = ring_smooth(nb_max(r_e)), ring_smooth(nb_max(z_e))           # an even band, not the cut's teeth
# the suit just past the edge: its top surface there, where the band goes in
hn = np.where((np.linalg.norm(rel(hco), axis=1) < 0.12 * H) & ((hco[:, 2] - floor) / H > c_front - 0.07)
              & ((hco[:, 2] - floor) / H < c_back + 0.04))[0]
z_s = z_e - 0.004 * H
for j in range(SEG):
    p_ = NC + dirs[j] * (r_e[j] + OVER)
    m_ = (np.linalg.norm(hco[hn, :2] - p_, axis=1) < 0.006 * H) & (np.abs(hco[hn, 2] - z_e[j] + 0.015 * H) < 0.025 * H)
    if m_.any():
        z_s[j] = min(hco[hn][m_, 2].max(), z_e[j] + 0.004 * H)
ring0 = np.c_[NC + dirs * (r_e + OVER)[:, None], z_s - 0.003 * H]                      # just under the suit
ring1 = np.c_[NC + dirs * (r_e + 0.0015 * H)[:, None], np.maximum(z_e, z_s) + 0.003 * H]  # over the edge
t_raise = np.maximum(0, (ring1[:, 2] - floor) / H + 0.003 - t_top)
t_top = t_top + t_raise
top = neck_ring(t_top, 0.0045 * H)
mid = 0.5 * (ring1 + top)
mid[:, :2] += dirs * 0.001 * H                                                         # a rounded band
collar_rings = np.stack([ring0, ring1, mid, top, neck_ring(t_top - 0.004, 0.0005 * H)])
# weights: the two lower rings move with the suit under them, the top two with the neck skin they hug
gname = {g.index: g.name for g in hd.vertex_groups}
body_w = []
for j in range(SEG):
    i = hn[np.argmin(np.linalg.norm(hco[hn] - ring0[j], axis=1))]
    w_ = {gname[g.group]: g.weight for g in hd.data.vertices[i].groups
          if gname[g.group].startswith('mixamorig:') and g.weight > 1e-4}
    body_w.append({b: w / sum(w_.values()) for b, w in w_.items()})
neck_top = neck_weights(t_top)
bones_ = sorted(set(neck_top) | {b for w_ in body_w for b in w_})
body_b = lambda b: np.array([w_.get(b, 0.0) for w_ in body_w])
top_b = lambda b: neck_top.get(b, np.zeros(SEG))
collar_w = {b: np.concatenate([body_b(b), body_b(b), 0.5 * (body_b(b) + top_b(b)), top_b(b), top_b(b)]) for b in bones_}
print(f'[G] collar on the cut edge: edge {r_e.min() / H * 180:.1f}-{r_e.max() / H * 180:.1f} cm from the neck centre, '
      f'band top raised up to {t_raise.max() * 180:.1f} cm')
extras_lp = []
for make_lp in (False, True):
    parts_ = [ring_object('neck', neck_rings, neck_w, skin_rgb, None if make_lp else neck_shade),
              ring_object('collar', collar_rings, collar_w, cloth_rgb)]
    if make_lp:
        extras_lp = parts_
        parts_[0].vertex_groups.new(name='neck_skin').add(list(range(len(parts_[0].data.vertices))), 1.0, 'REPLACE')
    else:
        for p_ in parts_:          # bake source only: the low-poly copy of the raw mesh must not keep them
            p_.vertex_groups.new(name='bake_only').add(list(range(len(p_.data.vertices))), 1.0, 'REPLACE')
        only(*parts_, hd)
        bpy.ops.object.join()
print(f'[G] neck {len(tr)}x{SEG} from {tr[0]:.3f} to {tr[-1]:.3f} H and a collar band joined; cloth {cloth_rgb.round(2)}')

# ---- shoes from the donor rig: cut at the trouser hem, moved foot by foot onto this flyer's ankles
if SHOES_FROM:
    d_arm, d_mesh = load_rig(SHOES_FROM)
    dco = get_co(d_mesh)
    dcol = vertex_colors(d_mesh)
    dfloor = dco[:, 2].min()
    dJ = {b.name.replace('mixamorig:', ''): np.array(d_arm.matrix_world @ b.head_local) for b in d_arm.data.bones}
    dH = (dJ['Head'][2] - dfloor) / 0.871
    dtri = triangles(d_mesh)
    dt = (dco[:, 2] - dfloor) / dH
    shoe_v = (dt < 0.03) | ((dt < 0.09) & ~is_red(dcol))
    keep = shoe_v[dtri].all(1)
    k = H / dH
    new = dco.copy()
    for side, sgn in (('Left', 1), ('Right', -1)):
        a_d, t_d = dJ[f'{side}Foot'], dJ[f'{side}ToeBase']
        if t_d[1] > a_d[1]:
            a_d, t_d = t_d, a_d                       # auto-rig sometimes swaps ankle and toe
        a_b, t_b = J[ji(f'{side}Foot')], J[ji(f'{side}ToeBase')]
        if t_b[1] > a_b[1]:
            a_b, t_b = t_b, a_b
        th = math.atan2(*(t_b[:2] - a_b[:2])[::-1]) - math.atan2(*(t_d[:2] - a_d[:2])[::-1])
        R = np.array([[math.cos(th), -math.sin(th)], [math.sin(th), math.cos(th)]])
        m = dco[:, 0] * sgn > 0
        d_leg = m & (dt > 0.09) & (dt < 0.105) & is_red(dcol)
        c_d = dco[d_leg, :2].mean(0)                  # donor's trouser centre just above its shoe
        a_b = np.r_[leg_centre[side] - k * (c_d - a_d[:2]) @ R.T, a_b[2]]
        new[m, :2] = a_b[:2] + k * (dco[m, :2] - a_d[:2]) @ R.T
        new[m, 2] = floor + k * (dco[m, 2] - dfloor)
        toe = np.r_[a_b[:2] + k * (t_d[:2] - a_d[:2]) @ R.T, floor + k * (t_d[2] - dfloor)]
        toe_new[side] = toe
        print(f'[remaster] {side} shoe from donor: turned {math.degrees(th):+.1f} deg, x{k:.3f}')
    set_co(d_mesh, new)
    delete_faces(d_mesh, ~keep)
    for m in list(d_mesh.modifiers):
        d_mesh.modifiers.remove(m)
    d_mesh.parent = None
    d_mesh.data.uv_layers[0].name = hd.data.uv_layers[0].name
    sv = d_mesh.vertex_groups.new(name='shoe')
    sv.add(list(range(len(d_mesh.data.vertices))), 1.0, 'REPLACE')
    bpy.data.objects.remove(d_arm, do_unlink=True)
    only(d_mesh, hd)
    bpy.ops.object.join()
    print(f'[remaster] donor shoes joined: {int(keep.sum())} faces')

# ---- skeleton: corrected joints, then the same fixes as tripo_to_app.py
only(arm)
bpy.ops.object.mode_set(mode='EDIT')
eb = arm.data.edit_bones
Mi = arm.matrix_world.inverted()
for b in eb:
    old = np.array([arm.matrix_world @ b.head, arm.matrix_world @ b.tail])
    for fn in steps:
        old = fn(old)
    b.head, b.tail = Mi @ Vector(old[0]), Mi @ Vector(old[1])
bone = lambda name: eb[f'mixamorig:{name}']
hips, head = bone('Hips'), bone('Head')
root = eb.get('Root')
if root is not None:
    hips.parent = None
    eb.remove(root)
for side in ('Left', 'Right'):
    foot, toe = bone(f'{side}Foot'), bone(f'{side}ToeBase')
    if toe.head.y > foot.head.y:
        foot.head.xy, toe.head.xy = toe.head.xy.copy(), foot.head.xy.copy()
    if side in toe_new:
        shift = Mi @ Vector(toe_new[side]) - toe.head
        toe.head, toe.tail = toe.head + shift, toe.tail + shift
    ankle = floor + 0.048 * H
    if foot.head.z < ankle:
        foot.head.z = ankle
elbow_move = {}
if ELBOW:
    for side in ('Left', 'Right'):
        sh, el, wr = bone(f'{side}Arm'), bone(f'{side}ForeArm'), bone(f'{side}Hand')
        along = (wr.head - sh.head).normalized()
        want = (wr.head - sh.head).length * ELBOW / (1 + ELBOW)
        shift = along * (want - (el.head - sh.head).dot(along))
        elbow_move[side] = (np.array(arm.matrix_world @ sh.head), np.array(arm.matrix_world @ wr.head),
                            np.array(arm.matrix_world @ el.head), np.array(arm.matrix_world @ (el.head + shift)))
        el.head, el.tail = el.head + shift, el.tail + shift
        print(f'[remaster] {side} elbow moved {shift.length / H * 180:.1f} cm toward the hand (upper arm : forearm = {ELBOW})')


def tip(name, parent, at, direction):
    b = eb.new(f'mixamorig:{name}')
    b.head = at
    b.tail = at + direction.normalized() * 0.02 * H
    b.parent = eb[f'mixamorig:{parent}']
    b.use_connect = False


top = head.head.copy()
top.z = floor + H
tip('HeadTop_End', 'Head', top, top - head.head)
for side in ('Left', 'Right'):
    hand, fore = bone(f'{side}Hand'), bone(f'{side}ForeArm')
    d = (hand.head - fore.head).normalized()
    tip(f'{side}HandMiddle1', f'{side}Hand', hand.head + d * 0.05 * H, d)
bpy.ops.object.mode_set(mode='OBJECT')

# ---- low-poly: welded copy, decimated, fresh UVs
only(hd)
bpy.ops.object.duplicate()
lp = bpy.context.view_layer.objects.active
lp.name = 'flyer'
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.mesh.remove_doubles(threshold=2e-5)
bpy.ops.object.mode_set(mode='OBJECT')
print(f'[remaster] welded: {len(hd.data.vertices)} -> {len(lp.data.vertices)} vertices')
dec = lp.modifiers.new('dec', 'DECIMATE')
dec.ratio = TRIS / len(lp.data.polygons)
bpy.ops.object.modifier_move_to_index(modifier='dec', index=0)
bpy.ops.object.modifier_apply(modifier='dec')
vg_root, vg_hips = lp.vertex_groups.get('Root'), lp.vertex_groups.get('mixamorig:Hips')
if vg_root is not None and vg_hips is not None:
    for v in lp.data.vertices:
        for g in v.groups:
            if g.group == vg_root.index and g.weight > 0:
                vg_hips.add([v.index], g.weight, 'ADD')
    lp.vertex_groups.remove(vg_root)
# stray shards left by the head removal: components that are not the body (shoes are 2-6 % each)
lt0 = triangles(lp)
lab = np.arange(len(lp.data.vertices))
while True:
    new = lab.copy()
    m = lab[lt0].min(1)
    for kk in range(3):
        np.minimum.at(new, lt0[:, kk], m)
    while not np.array_equal(new[new], new):
        new = new[new]
    if np.array_equal(new, lab):
        break
    lab = new
ids, counts = np.unique(lab[lt0[:, 0]], return_counts=True)
small = np.isin(lab[lt0[:, 0]], ids[counts < 0.008 * len(lt0)])
bo = lp.vertex_groups['bake_only'].index
bo_v = np.array([any(g.group == bo and g.weight > 0.5 for g in v.groups) for v in lp.data.vertices])
small |= bo_v[lt0].all(1)                  # the decimated copy of the bake-only neck and collar
lp.vertex_groups.remove(lp.vertex_groups['bake_only'])

print(f'[remaster] low-poly components: {sorted(counts.tolist(), reverse=True)[:8]}; removing {int(small.sum())} stray faces')
if small.any():
    delete_faces(lp, small)
only(*extras_lp, lp)
bpy.ops.object.join()
bpy.ops.mesh.customdata_custom_splitnormals_clear()
lp.data.polygons.foreach_set('use_smooth', np.ones(len(lp.data.polygons), bool))
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=math.radians(76), island_margin=0.002, area_weight=0.0)
bpy.ops.object.mode_set(mode='OBJECT')
lco = get_co(lp)
ltri = triangles(lp)

# ---- elbow: skin weights follow the joint. Every arm vertex takes the weights of the vertex that sat
#      at the same place relative to the OLD elbow.
if ELBOW:
    names = [g.name for g in lp.vertex_groups]
    for side, sgn in (('Left', 1), ('Right', -1)):
        S, W, e_old, e_new = elbow_move[side]
        L = np.linalg.norm(W - S)
        a = (W - S) / L
        u = (lco - S) @ a / L
        idx = np.where((u > 0.08) & (u < 0.97) & (lco[:, 0] * sgn > abs(S[0])))[0]
        uo, un = (e_old - S) @ a / L, (e_new - S) @ a / L
        src_u = np.where(u[idx] <= un, u[idx] * uo / un, uo + (u[idx] - un) * (1 - uo) / (1 - un))
        tree = KDTree(len(idx))
        for n_, i in enumerate(idx):
            tree.insert(lco[i], n_)
        tree.balance()
        old_w = [[(g.group, g.weight) for g in lp.data.vertices[i].groups] for i in idx]
        for n_, i in enumerate(idx):
            _, hit, _ = tree.find(lco[i] + (src_u[n_] - u[i]) * L * a)
            for g, _w in old_w[n_]:
                lp.vertex_groups[g].remove([int(i)])
            for g, w_ in old_w[hit]:
                lp.vertex_groups[g].add([int(i)], w_, 'REPLACE')
        print(f'[remaster] {side} arm: weights of {len(idx)} vertices re-centred on the new elbow')

# ---- bake colour and normals from the raw mesh, and the position of every texel for the colour edits
mat = bpy.data.materials.new('suit')
mat.use_nodes = True
nt = mat.node_tree
bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
bsdf.inputs['Roughness'].default_value = 0.85
bsdf.inputs['Metallic'].default_value = 0.0
img_c = bpy.data.images.new('flyer_color', TEX, TEX, alpha=False)
img_n = bpy.data.images.new('flyer_normal', TEX, TEX, alpha=False, is_data=True)
img_n.generated_color = (0.5, 0.5, 1.0, 1.0)
img_p = bpy.data.images.new('flyer_pos', TEX, TEX, alpha=False, float_buffer=True, is_data=True)
tex_c = nt.nodes.new('ShaderNodeTexImage'); tex_c.image = img_c
tex_n = nt.nodes.new('ShaderNodeTexImage'); tex_n.image = img_n
tex_p = nt.nodes.new('ShaderNodeTexImage'); tex_p.image = img_p


def tagged_faces(name):
    """Faces whose vertices are all in the helper group `name`; the group is removed (a group without a bone
    must not reach the exporter)."""
    if name not in lp.vertex_groups:
        return None
    gi_ = lp.vertex_groups[name].index
    w_ = np.zeros(len(lp.data.vertices), np.float32)
    for v in lp.data.vertices:
        for g in v.groups:
            if g.group == gi_:
                w_[v.index] = g.weight
    lp.vertex_groups.remove(lp.vertex_groups[name])
    return w_[ltri].min(1) > 0.5


shoe_faces = tagged_faces('shoe')
neck_faces = tagged_faces('neck_skin')
lp.data.materials.clear()
lp.data.materials.append(mat)
lp.data.polygons.foreach_set('material_index', np.zeros(len(lp.data.polygons), np.int32))
sc.render.engine = 'CYCLES'
sc.cycles.device = 'CPU'
sc.cycles.samples = 4
sc.render.bake.margin = 6
arm_mods = [(o, m) for o in (hd, lp) for m in o.modifiers if m.type == 'ARMATURE']
for o, m in arm_mods:
    m.show_viewport = m.show_render = False          # bake in the rest pose, no skinning in the way
only(hd, lp)
nt.nodes.active = tex_c
bpy.ops.object.bake(type='DIFFUSE', pass_filter={'COLOR'}, use_selected_to_active=True,
                    cage_extrusion=0.002, max_ray_distance=0.004, margin=6)
nt.nodes.active = tex_n
bpy.ops.object.bake(type='NORMAL', normal_space='TANGENT', use_selected_to_active=True,
                    cage_extrusion=0.002, max_ray_distance=0.004, margin=6)
only(lp)
nt.nodes.active = tex_p
sc.cycles.samples = 1                                 # the position pass adds its samples up instead of averaging
bpy.ops.object.bake(type='POSITION', use_selected_to_active=False, margin=6)
for o, m in arm_mods:
    m.show_viewport = m.show_render = True
nm = nt.nodes.new('ShaderNodeNormalMap')
nt.links.new(tex_c.outputs['Color'], bsdf.inputs['Base Color'])
nt.links.new(tex_n.outputs['Color'], nm.inputs['Color'])
nt.links.new(nm.outputs['Normal'], bsdf.inputs['Normal'])
nt.nodes.remove(tex_p)

# ---- colour edits decided in 3D
C = np.empty(TEX * TEX * 4, np.float32); img_c.pixels.foreach_get(C); C = C.reshape(TEX, TEX, 4)
P = np.empty(TEX * TEX * 4, np.float32); img_p.pixels.foreach_get(P); P = P.reshape(TEX, TEX, 4)[..., :3].astype(np.float64)
bpy.data.images.remove(img_p)
valid = np.abs(P).sum(-1) > 0
lo, hi = P[valid].min(0), P[valid].max(0)
print(f'[bake] position map {lo.round(3)}..{hi.round(3)}, mesh {lco.min(0).round(3)}..{lco.max(0).round(3)}')
assert np.abs(hi - lco.max(0)).max() < 0.01 and np.abs(lo - lco.min(0)).max() < 0.01, 'position bake does not match the mesh'
tP = (P[..., 2] - floor) / H


def uv_mask(faces):
    """Texels covered by the given low-poly faces."""
    luv = np.empty(len(lp.data.loops) * 2, np.float32); lp.data.uv_layers.active.data.foreach_get('uv', luv)
    luv = luv.reshape(-1, 3, 2) * TEX
    mask = np.zeros((TEX, TEX), bool)
    for a3, b3, c3 in luv[faces]:
        x0, y0 = np.floor(np.minimum(np.minimum(a3, b3), c3)).astype(int).clip(0, TEX - 1)
        x1, y1 = np.ceil(np.maximum(np.maximum(a3, b3), c3)).astype(int).clip(0, TEX - 1)
        ys, xs = np.mgrid[y0:y1 + 1, x0:x1 + 1] + 0.5
        d = (b3[1] - c3[1]) * (a3[0] - c3[0]) + (c3[0] - b3[0]) * (a3[1] - c3[1])
        if abs(d) < 1e-12:
            continue
        l1 = ((b3[1] - c3[1]) * (xs - c3[0]) + (c3[0] - b3[0]) * (ys - c3[1])) / d
        l2 = ((c3[1] - a3[1]) * (xs - c3[0]) + (a3[0] - c3[0]) * (ys - c3[1])) / d
        mask[y0:y1 + 1, x0:x1 + 1] |= (l1 >= -0.08) & (l2 >= -0.08) & (1 - l1 - l2 >= -0.08)
    return mask


def box(a, r):
    """Box blur of a 2D array, radius r texels."""
    for ax in (0, 1):
        c = np.cumsum(np.pad(a, [(r + 1, r) if i == ax else (0, 0) for i in (0, 1)]), axis=ax)
        a = np.take(c, np.arange(2 * r + 1, c.shape[ax]), axis=ax) - np.take(c, np.arange(0, c.shape[ax] - 2 * r - 1), axis=ax)
    return a


rgb = C[..., :3]
# the neck is plain skin, but its bake also caught the collar's lip 1 mm off the skin: a dark rim that slides up
# the neck as a line once the neck bends. Its texels get the shaded skin the neck was built with.
NK = uv_mask(neck_faces) & valid
nv = np.unique(ltri[neck_faces])
kd_n = KDTree(len(nv))
for i_, v_ in enumerate(nv):
    kd_n.insert(lco[v_], i_)
kd_n.balance()
ys, xs = np.nonzero(NK)
on_neck = np.array([kd_n.find(P[y_, x_])[2] for y_, x_ in zip(ys, xs)]) < 0.012 * H    # not a texel of a neighbour island
ys, xs = ys[on_neck], xs[on_neck]
to_srgb = lambda c: np.where(c <= 0.0031308, c * 12.92, 1.055 * np.power(np.maximum(c, 0), 1 / 2.4) - 0.055)
want = to_srgb(to_lin(np.asarray(skin_rgb))[None, :] * shade_at(tP[ys, xs])[:, None])
ratio = lum(rgb[ys, xs]) / np.maximum(lum(want), 1e-4)
print(f'[paint] neck: {len(ys)} texels set to the shaded skin; baked/expected brightness median {np.median(ratio):.2f}, '
      f'{int((ratio < 0.6).sum())} were dark')
rgb[ys, xs] = want
if SHOES == 'white':
    S = uv_mask(shoe_faces) & valid & (tP < 0.12)
    L0 = lum(rgb)
    ref = np.percentile(L0[S], 85)
    shade = 0.86 + 0.14 * np.clip(L0 / max(ref, 1e-4), 0, 1.15)
    rgb[S] = np.array([0.905, 0.905, 0.89]) * shade[S][:, None]          # white leather, laces and midsole
    tread = S & (tP < 0.0045)
    rgb[tread] *= 0.62                                                   # outsole
    print(f'[paint] white shoes: {int(S.sum())} texels')
if NO_RED is not None:
    other = np.maximum(rgb[..., 1], rgb[..., 2])
    red = valid & (tP > NO_RED) & (rgb[..., 0] > 1.3 * other + 0.02) & (rgb[..., 0] < 0.6)      # skin is brighter and stays
    grow = box(red.astype(np.float32), 5) > 0
    known = (valid & ~grow & (tP > NO_RED) & (lum(rgb) < 0.25)).astype(np.float32)
    wsum = box(known, 14)
    fill = np.stack([box(rgb[..., i] * known, 14) for i in range(3)], -1) / np.maximum(wsum, 1e-6)[..., None]
    ok = grow & (wsum > 4)
    rgb[ok] = fill[ok]
    print(f'[paint] logo leftovers above {NO_RED} H: {int(red.sum())} red texels, {int(ok.sum())} repainted from their surroundings')
flatten_n = None
if CROTCH > 0.5:
    xP = np.abs(P[..., 0]) / H
    frontish = P[..., 1] < np.interp(tP, ts_body, front_body) + 0.035 * H
    region = valid & frontish & (tP > 0.445) & (tP < 0.595) & (xP < 0.055)
    ring = valid & frontish & (tP > 0.47) & (tP < 0.57) & (xP > 0.05) & (xP < 0.075) & is_red(rgb)
    if region.sum() > 500 and ring.sum() > 500:
        # long fades: a repainted patch with a visible border on the thighs would be worse than the panel
        w = (1 - smooth01((xP - 0.02) / 0.032)) * smooth01((tP - 0.452) / 0.03) * (1 - smooth01((tP - 0.562) / 0.03)) * region
        base = np.median(rgb[ring], axis=0)
        rf = region.astype(np.float32)
        local = box(lum(rgb) * rf, 10) / np.maximum(box(rf, 10), 1e-6)
        detail = np.clip(lum(rgb) / np.maximum(local, 1e-4), 0.8, 1.2)
        rgb += (0.75 * w)[..., None] * (base[None, None, :] * (1 + 0.5 * (detail - 1))[..., None] - rgb)
        flatten_n = 0.85 * w
        print(f'[paint] crotch panel repainted with the suit colour beside it {base.round(2)}, relief flattened')
C[..., :3] = np.clip(rgb, 0, 1)
img_c.pixels.foreach_set(C.ravel()); img_c.update()
if flatten_n is not None:
    N = np.empty(TEX * TEX * 4, np.float32); img_n.pixels.foreach_get(N); N = N.reshape(TEX, TEX, 4)
    N[..., :3] += flatten_n[..., None] * (np.array([0.5, 0.5, 1.0], np.float32) - N[..., :3])
    img_n.pixels.foreach_set(N.ravel()); img_n.update()
for img, name in ((img_c, 'color'), (img_n, 'normal')):
    img.filepath_raw = dst[:-4] + f'_{name}.png'
    img.file_format = 'PNG'
    img.save()
bpy.data.objects.remove(hd, do_unlink=True)

# ---- helmet: scaled to the wanted width, centred over the head joint, rigid on Head
with bpy.data.libraries.load(helmet_blend) as (src_lib, into):
    into.objects = [n for n in src_lib.objects if n.startswith('helmet_')]
parts = [o for o in into.objects if o is not None]
s = HELMET_W * H / 0.82                              # donor shell is 0.82 wide
centre = Vector((head_j[0], head_j[1] - 0.009 * H, head_j[2] + HELMET_UP * H))
for o in parts:
    sc.collection.objects.link(o)
    for v in o.data.vertices:
        v.co = centre + v.co * s
    vg = o.vertex_groups.new(name='mixamorig:Head')
    vg.add(list(range(len(o.data.vertices))), 1.0, 'REPLACE')
    if not o.data.uv_layers:
        o.data.uv_layers.new(name=lp.data.uv_layers.active.name)
    else:
        o.data.uv_layers[0].name = lp.data.uv_layers.active.name
only(*parts, lp)
bpy.ops.object.join()
lp.data.polygons.foreach_set('use_smooth', np.ones(len(lp.data.polygons), bool))
print(f'[remaster] helmet x{s:.3f} ({HELMET_W * 180:.1f} cm wide at 1.8 m) at {[round(c, 4) for c in centre]}')

while lp.data.color_attributes:                     # the neck's bake shading must not ship as vertex colours
    lp.data.color_attributes.remove(lp.data.color_attributes[0])
bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', export_image_format='JPEG', export_jpeg_quality=88,
                          export_skins=True, export_animations=False,
                          export_draco_mesh_compression_enable=False)
print(f'REMASTER {dst}: {len(lp.data.polygons)} triangles, stature {H:.3f}')
