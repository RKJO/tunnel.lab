# blender -b --factory-startup -P proportions.py -- file.glb
# Body proportions of an app GLB (front -Y) in statures, next to the textbook segment ratios
# (Drillis & Contini 1966, as reprinted in Winter, "Biomechanics and Motor Control of Human Movement").
import bpy, sys
import numpy as np

src = sys.argv[sys.argv.index("--") + 1]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
arm = next(o for o in bpy.context.scene.objects if o.type == "ARMATURE")
ob = next(o for o in bpy.context.scene.objects if o.type == "MESH" and o.find_armature() == arm)
me = ob.data; n = len(me.vertices)
co = np.empty(n * 3, np.float32); me.vertices.foreach_get("co", co); co = co.reshape(n, 3).astype(np.float64)
M = np.array(ob.matrix_world); co = co @ M[:3, :3].T + M[:3, 3]
J = {b.name.replace("mixamorig:", ""): np.array(arm.matrix_world @ b.head_local) for b in arm.data.bones}
# helmet vertices are rigid on Head: leave them out of body measurements
gi = ob.vertex_groups["mixamorig:Head"].index
hw = np.zeros(n)
for v in me.vertices:
    for g in v.groups:
        if g.group == gi:
            hw[v.index] = g.weight
body = co[hw < 0.99]
floor = co[:, 2].min()
H = (J["Head"][2] - floor) / 0.871
t = (body[:, 2] - floor) / H
x, y = body[:, 0] / H, body[:, 1] / H
d = lambda a, b: np.linalg.norm(J[a] - J[b]) / H


def ext(tc, xlim=None, half=0.006, axis=0):
    m = np.abs(t - tc) < half
    if xlim is not None:
        m &= np.abs(x) < xlim
    return np.ptp(body[m, axis]) / H if m.sum() > 10 else float("nan")


# crotch: highest point of the gap between the legs on the mid-plane
mid = np.abs(x) < 0.006
ts = np.arange(0.30, 0.60, 0.004)
filled = np.array([((np.abs(t - tc) < 0.004) & mid).sum() for tc in ts])
crotch = ts[np.argmax(filled > 0)]
rows = [
    ("shoulder joint height", (J["LeftArm"][2] - floor) / H, 0.818),
    ("hip joint height", (J["LeftUpLeg"][2] - floor) / H, 0.530),
    ("crotch height", crotch, 0.47),
    ("knee joint height", (J["LeftLeg"][2] - floor) / H, 0.285),
    ("thigh (hip-knee)", d("LeftUpLeg", "LeftLeg"), 0.245),
    ("shank (knee-ankle)", d("LeftLeg", "LeftFoot"), 0.246),
    ("upper arm (shoulder-elbow)", d("LeftArm", "LeftForeArm"), 0.172),
    ("forearm (elbow-wrist)", d("LeftForeArm", "LeftHand"), 0.146),
    ("upper arm : forearm", d("LeftArm", "LeftForeArm") / d("LeftForeArm", "LeftHand"), 1.18),
    ("hand (wrist-fingertip)", (np.abs(body[:, 0]).max() - abs(J["LeftHand"][0])) / H, 0.108),
    ("arm span", 2 * np.abs(body[:, 0]).max() / H, 1.03),
    ("shoulder joints apart", abs(J["LeftArm"][0] - J["RightArm"][0]) / H, 0.215),
    ("chest breadth (t 0.72)", ext(0.72, 0.16), 0.19),
    ("waist breadth (t 0.62)", ext(0.62, 0.16), 0.17),
    ("hip breadth (t 0.52)", ext(0.52), 0.191),
    ("shoe length", np.ptp(body[t < 0.04, 1]) / H, 0.165),
    ("shoe width", np.ptp(body[(t < 0.04) & (body[:, 0] > 0), 0]) / H, 0.060),
]
print(f"PROPORTIONS {src.split('/')[-1]}  (stature {H:.4f} units)")
for name, v, ref in rows:
    print(f"  {name:28s} {v:6.3f}   typical {ref:5.3f}   {100 * (v / ref - 1):+5.1f} %   {v * 180:6.1f} cm at 1.8 m")
# neck: cross-section around the Neck-Head axis between the collar and the helmet rim
print("  neck  t     width  depth   (cm at 1.8 m; adult male neck is about 12 x 12.5 cm, girth 38-40 cm)")
nx, ny = J["Neck"][0], J["Neck"][1]
hx, hy = J["Head"][0], J["Head"][1]
tn, th = (J["Neck"][2] - floor) / H, (J["Head"][2] - floor) / H
for tc in np.arange(0.83, 0.90, 0.01):
    u = np.clip((tc - tn) / (th - tn), 0, 1.6)
    ax, ay = (nx + (hx - nx) * u) / H, (ny + (hy - ny) * u) / H
    m = (np.abs(t - tc) < 0.004) & (np.hypot(x - ax, y - ay) < 0.06)
    if m.sum() > 10:
        print(f"        {tc:.2f}  {np.ptp(x[m]) * 180:5.1f}  {np.ptp(y[m]) * 180:5.1f}   n={int(m.sum())}")
