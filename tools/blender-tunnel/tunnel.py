"""Makieta pionowego tunelu w skali 1:1 (2026-10-26).

Obieg poglądowo, strefa siatki realistycznie. Wybrany układ to A (ISG/Bottrop: jeden kanał
powrotny, wentylatory 2×2 w pionie) ze szkłem do 11 m; B i C zostają do porównania.
Źródła liczb: docs/research-tunel-konstrukcja.md (A = schemat Bottrop/ISG, CC BY 4.0).

Tryb `przekroj`: wszystko przed płaszczyzną y = 0 zdjęte (konstrukcja), maszyny całe, ściany
cięte w kolorze przekroju; render przekroju i widoku z ukosa. Tryb `zblizenie`: strefa siatki
w całości (szkło z drzwiami, siatka, pierścień, honeycomb), światło hali; kadr z drzwi i na siatkę.

  blender -b --factory-startup --python tunnel.py -- <A|B|C> <katalog_wyjścia> [próbki] [tryb]

Tryby: przekroj | zblizenie (rendery) | eksport-siatka (tunnel-net.glb: strefa siatki do hali)
| eksport-przekroj (tunnel-section.glb: cały tunel w przekroju).
"""

import json
import math
import os
import sys

import bpy
import bmesh
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Matrix, Vector

ARGS = sys.argv[sys.argv.index("--") + 1:]
VARIANT, OUT = ARGS[0], ARGS[1]
SAMPLES = int(ARGS[2]) if len(ARGS) > 2 else 64
MODE = ARGS[3] if len(ARGS) > 3 else "przekroj"
EXPORT = MODE.startswith("eksport")  # .glb dla aplikacji zamiast renderu
# Zwężka, dyfuzor i honeycomb w całości (zbliżenie, siatka do hali) albo połowa y ≥ 0 (przekrój).
# Siatka, pierścień i szkło z drzwiami są zawsze pełne — w nich lata flyer.
FULL = MODE in ("zblizenie", "eksport-siatka")
TURN = 2 * math.pi if FULL else math.pi
REPO = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))

R = 14 * 0.3048 / 2  # promień komory 14 ft (src/scene/dimensions.js)
T = 0.35  # grubość ścian obiegu
RING = 0.4  # szerokość pierścienia siatki (kasety linek)
DOOR_AT, DOOR_W, DOOR_H = math.pi, 0.9, 2.0  # drzwi od strony sali (−x); wymiary jak w dimensions.js

# z = 0 to siatka, jak w aplikacji. legs: (x osi kanału powrotnego, szerokość w x).
# fans: (x, y, z, oś, średnica). D: głębokość obiegu (y).
VARIANTS = {
    "A": dict(  # ISG / Bottrop: jeden powrót, 4 wentylatory 2×2 w pionie (schemat Bottrop)
        # Szkło do 11 m (Aerodium PRO; właściciel 26.10: „przeszklić wyżej”), dyfuzor nad nim.
        bottom=-12.8, low_top=-5.0, contr_in=8.5, glass_top=11.0, tube_top=11.0,
        diff_top=17.0, diff_side=6.0, up_top=23.4, D=8.5, legs=[(10.6, 7.4)],
        fans=[(8.75, 1.9, 10.0, "z", 2.9), (12.45, 1.9, 10.0, "z", 2.9)], floor=(-13.0, 6.5),
    ),
    "B": dict(  # iFLY / SkyVenture: dwa powroty, wentylatory w górnym kanale, płytki dół
        bottom=-6.0, low_top=-2.5, contr_in=7.0, glass_top=5.0, tube_top=8.0,
        diff_top=13.0, diff_side=5.0, up_top=18.5, D=7.5, legs=[(-7.45, 4.0), (7.45, 4.0)],
        fans=[(-4.6, 0.0, 15.75, "x", 3.4), (4.6, 0.0, 15.75, "x", 3.4)], floor=(-13.0, 13.0),
    ),
    "C": dict(  # Hurricane Factory / METU: dwa powroty, wentylatory w pionach
        bottom=-10.0, low_top=-5.0, contr_in=8.5, glass_top=5.0, tube_top=7.0,
        diff_top=15.0, diff_side=5.5, up_top=20.5, D=8.5, legs=[(-7.6, 4.2), (7.6, 4.2)],
        fans=[(-7.6, 2.1, 4.0, "z", 3.3), (7.6, 2.1, 4.0, "z", 3.3)], floor=(-13.0, 13.0),
    ),
}
V = VARIANTS[VARIANT]

for _ob in list(bpy.data.objects):  # domyślna scena: kostka, kamera, lampa
    bpy.data.objects.remove(_ob)


# --- materiały -------------------------------------------------------------------------------

def principled(name, color, metallic=0.0, rough=0.6, **extra):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Metallic"].default_value = metallic
    b.inputs["Roughness"].default_value = rough
    for k, v in extra.items():
        b.inputs[k].default_value = v
    return m


def sectioned(name, color):
    """Beton z kolorem przekroju na ścianach ciętych płaszczyzną y = 0 (normalna w stronę widza)."""
    m = principled(name, color, rough=0.85)
    if FULL or EXPORT:  # zbliżenie nic nie tnie; w .glb przekrój dostaje osobny materiał (mark_cut)
        return m
    nt = m.node_tree
    out = nt.nodes["Material Output"]
    body = nt.nodes["Principled BSDF"]
    cut = nt.nodes.new("ShaderNodeBsdfPrincipled")
    cut.inputs["Base Color"].default_value = (0.86, 0.33, 0.12, 1)
    cut.inputs["Roughness"].default_value = 0.9
    geo = nt.nodes.new("ShaderNodeNewGeometry")
    pos, nrm = nt.nodes.new("ShaderNodeSeparateXYZ"), nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(geo.outputs["Position"], pos.inputs[0])
    nt.links.new(geo.outputs["Normal"], nrm.inputs[0])
    near, facing, both = (nt.nodes.new("ShaderNodeMath") for _ in range(3))
    near.operation, facing.operation, both.operation = "LESS_THAN", "LESS_THAN", "MULTIPLY"
    nt.links.new(pos.outputs["Y"], near.inputs[0])
    near.inputs[1].default_value = 0.02
    nt.links.new(nrm.outputs["Y"], facing.inputs[0])
    facing.inputs[1].default_value = -0.5
    nt.links.new(near.outputs[0], both.inputs[0])
    nt.links.new(facing.outputs[0], both.inputs[1])
    mix = nt.nodes.new("ShaderNodeMixShader")
    nt.links.new(both.outputs[0], mix.inputs[0])
    nt.links.new(body.outputs[0], mix.inputs[1])
    nt.links.new(cut.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], out.inputs["Surface"])
    return m


def emission(name, color, strength):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.remove(nt.nodes["Principled BSDF"])
    e = nt.nodes.new("ShaderNodeEmission")
    e.inputs["Color"].default_value = (*color, 1)
    e.inputs["Strength"].default_value = strength
    nt.links.new(e.outputs[0], nt.nodes["Material Output"].inputs["Surface"])
    return m


MAT = {
    # W zbliżeniu ciemne wnętrze hali jak w aplikacji (Hall.jsx), w przekroju jasna makieta.
    "wall": sectioned("ściana", (0.30, 0.29, 0.28) if FULL else (0.78, 0.77, 0.74)),
    "floor": sectioned("podłoga", (0.10, 0.095, 0.09) if FULL else (0.42, 0.40, 0.38)),
    "glass": principled("szkło", (0.85, 0.93, 0.97), rough=0.03, **{"Transmission Weight": 1.0, "IOR": 1.5}),
    "steel": principled("stal", (0.62, 0.63, 0.65), metallic=1.0, rough=0.35),
    "dark": principled("stal ciemna", (0.12, 0.13, 0.14), metallic=0.6, rough=0.45),
    "fan": principled("wentylator", (0.20, 0.32, 0.45), metallic=0.3, rough=0.5),
    "comb": principled("honeycomb", (0.50, 0.51, 0.53), metallic=1.0, rough=0.5),
    "cable": principled("linka", (0.80, 0.81, 0.83), metallic=1.0, rough=0.3),
    "plate": principled("płyta", (0.58, 0.59, 0.60), metallic=1.0, rough=0.42),
    "pad": principled("próg", (0.05, 0.05, 0.055), rough=0.8),
    "led": emission("LED", (1.0, 0.97, 0.92), 6.0),
    "cut": principled("przekrój", (0.86, 0.33, 0.12), rough=0.9),
    "flow": emission("przepływ", (0.0, 0.35, 1.0), 1.3),
    "ground": principled("teren", (0.82, 0.82, 0.80), rough=0.95),
}


# --- geometria -------------------------------------------------------------------------------

def mesh_object(name, verts, faces, mat, recalc=True, smooth=False):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    if smooth:  # gładkie powierzchnie: wspólne wierzchołki, w .glb kilka razy mniej danych niż płaskie ścianki
        me.shade_smooth()
    if recalc:
        bm = bmesh.new()
        bm.from_mesh(me)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(me)
        bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    if mat:
        me.materials.append(mat)
    return ob


def box(name, x0, x1, y0, y1, z0, z1, mat=None):
    v = [(x, y, z) for x in (x0, x1) for y in (y0, y1) for z in (z0, z1)]
    f = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    return mesh_object(name, v, f, mat)


def prism(name, r, z0, z1, mat=None, n=72):
    """Pełny walec (do wycinania otworów)."""
    ring = [(r * math.cos(2 * math.pi * i / n), r * math.sin(2 * math.pi * i / n)) for i in range(n)]
    v = [(x, y, z0) for x, y in ring] + [(x, y, z1) for x, y in ring]
    f = [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))]
    f += [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    return mesh_object(name, v, f, mat)


def apply_all(ob):
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    ob.modifiers.clear()
    ob.data = me


def boolean(ob, other, op):
    mod = ob.modifiers.new(op, "BOOLEAN")
    mod.operation, mod.object, mod.solver = op, other, "EXACT"
    apply_all(ob)
    bpy.data.objects.remove(other)


def half_loft(name, sections, thickness, mat, m=48, th0=0.0, turn=math.pi):
    """Powłoka przez przekroje (z, półbok, wykładnik superelipsy) dla kątów th0..th0+turn."""
    m = max(8, round(m * turn / math.pi))
    verts = []
    for z, a, n in sections:
        for i in range(m + 1):
            th = th0 + turn * i / m
            c, s = math.cos(th), math.sin(th)
            verts.append((a * math.copysign(abs(c) ** (2 / n), c), a * math.copysign(abs(s) ** (2 / n), s), z))
    w = m + 1
    faces = [(k * w + i, k * w + i + 1, (k + 1) * w + i + 1, (k + 1) * w + i)
             for k in range(len(sections) - 1) for i in range(m)]
    ob = mesh_object(name, verts, faces, mat, recalc=False, smooth=True)
    sol = ob.modifiers.new("grubość", "SOLIDIFY")
    sol.thickness, sol.offset = thickness, 1.0
    apply_all(ob)
    return ob


def smooth(t):
    return t * t * (3 - 2 * t)


def transition(z0, z1, a0, n0, a1, n1, k=14):
    return [(z0 + (z1 - z0) * i / k, a0 + (a1 - a0) * smooth(i / k), n0 + (n1 - n0) * smooth(i / k))
            for i in range(k + 1)]


def half_annulus(name, r0, r1, z0, z1, mat, m=72, turn=math.pi):
    m = round(m * turn / math.pi)
    v, f = [], []
    for i in range(m + 1):
        th = turn * i / m
        c, s = math.cos(th), math.sin(th)
        v += [(r0 * c, r0 * s, z0), (r1 * c, r1 * s, z0), (r1 * c, r1 * s, z1), (r0 * c, r0 * s, z1)]
    for i in range(m):
        a, b = 4 * i, 4 * (i + 1)
        f += [(a + j, a + (j + 1) % 4, b + (j + 1) % 4, b + j) for j in range(4)]
    f += [(0, 1, 2, 3), (4 * m + 3, 4 * m + 2, 4 * m + 1, 4 * m)]
    return mesh_object(name, v, f, mat)


def oriented_cylinder(name, a, b, r, mat, r_end=None, n=32):
    """Walec (albo stożek, gdy r_end) z punktu a do b."""
    a, b = Vector(a), Vector(b)
    axis = b - a
    rot = axis.to_track_quat("Z", "Y").to_matrix().to_4x4()
    r_end = r if r_end is None else r_end
    v = [(r * math.cos(2 * math.pi * i / n), r * math.sin(2 * math.pi * i / n), 0) for i in range(n)]
    v += [(r_end * math.cos(2 * math.pi * i / n), r_end * math.sin(2 * math.pi * i / n), axis.length) for i in range(n)]
    f = [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))]
    f += [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    ob = mesh_object(name, v, f, mat)
    ob.matrix_world = Matrix.Translation(a) @ rot
    return ob


def arrow(a, b):
    a, b = Vector(a), Vector(b)
    d = (b - a).normalized()
    head = b - d * 0.7
    oriented_cylinder("strzałka", a, head, 0.11, MAT["flow"])
    oriented_cylinder("grot", head, b, 0.32, MAT["flow"], r_end=0.001)


# --- obieg ------------------------------------------------------------------------------------

D, h = V["D"], V["D"] / 2
legs = V["legs"]
x_min = min([-V["contr_in"] / 2] + [x - w / 2 for x, w in legs])
x_max = max([V["contr_in"] / 2] + [x + w / 2 for x, w in legs])

# Wnętrze obiegu w przekroju xz jako suma prostokątów: górny kanał, kanały powrotne, dolny kanał.
rooms = [
    (min(-V["diff_side"] / 2, x_min), x_max, V["diff_top"], V["up_top"]),
    (x_min, x_max, V["bottom"], V["low_top"]),
] + [(x - w / 2, x + w / 2, V["bottom"], V["up_top"]) for x, w in legs]

shell = None
for i, (x0, x1, z0, z1) in enumerate(rooms):
    outer = box("obieg", x0 - T, x1 + T, 0, h + T, z0 - T, z1 + T, MAT["wall"])
    if shell is None:
        shell = outer
    else:
        boolean(shell, outer, "UNION")
for x0, x1, z0, z1 in rooms:
    boolean(shell, box("wnętrze", x0, x1, -1, h, z0, z1), "DIFFERENCE")
# Otwory: zwężka wchodzi w dolny kanał, dyfuzor w górny.
c, s = V["contr_in"] / 2, V["diff_side"] / 2
boolean(shell, box("otwór", -c, c, -1, c, V["low_top"] - 0.1, V["low_top"] + T + 0.1), "DIFFERENCE")
boolean(shell, box("otwór", -s, s, -1, s, V["diff_top"] - T - 0.1, V["diff_top"] + 0.1), "DIFFERENCE")

# Zwężka: kwadrat → koło (5:1 w A i C), dyfuzor: koło → kwadrat, rura komory nad szkłem.
half_loft("zwężka", transition(V["low_top"], 0, c, 12, R, 2), 0.25, MAT["wall"], turn=TURN)
if V["tube_top"] > V["glass_top"]:
    half_loft("rura", [(V["glass_top"], R, 2), (V["tube_top"], R, 2)], 0.3, MAT["wall"], turn=TURN)
half_loft("dyfuzor", transition(V["tube_top"], V["diff_top"], R, 2, s, 12), 0.3, MAT["wall"], turn=TURN)
if True:
    # Szkło z otworem drzwi do wysokości drzwi, wyżej pełne; rama i próg amortyzujący (Aerodium).
    gap = math.asin(DOOR_W / 2 / R)
    half_loft("szkło", [(0, R, 2), (DOOR_H, R, 2)], 0.04, MAT["glass"], m=96,
              th0=DOOR_AT + gap, turn=2 * math.pi - 2 * gap)
    half_loft("szkło", [(DOOR_H, R, 2), (V["glass_top"], R, 2)], 0.04, MAT["glass"], m=96, turn=2 * math.pi)
    posts = [Vector(((R + 0.03) * math.cos(DOOR_AT + g), (R + 0.03) * math.sin(DOOR_AT + g), 0)) for g in (gap, -gap)]
    for p in posts:
        oriented_cylinder("ościeżnica", p, p + Vector((0, 0, DOOR_H)), 0.05, MAT["dark"], n=4)
    oriented_cylinder("nadproże", posts[0] + Vector((0, 0, DOOR_H)), posts[1] + Vector((0, 0, DOOR_H)), 0.06, MAT["dark"], n=4)
    door_dir = Vector((math.cos(DOOR_AT), math.sin(DOOR_AT), 0))
    sill = door_dir * (R + RING + 0.15)
    oriented_cylinder("próg", sill - door_dir.cross(Vector((0, 0, 1))) * DOOR_W / 2,
                      sill + door_dir.cross(Vector((0, 0, 1))) * DOOR_W / 2, 0.12, MAT["pad"], n=12)


def honeycomb(z0, z1, half):
    """Plaster ze stali nierdzewnej pod zwężką: komórki 129 mm, głębokość 0,5 m (US10610793).

    Jedna kolumna komórek powielona wzdłuż x (instancing, EXT_mesh_gpu_instancing w .glb):
    5 tys. komórek jako osobna geometria ważyło 2 MB, kolumna z kopiami waży kilkadziesiąt kB.
    """
    a = 0.129 / math.sqrt(3)
    verts, faces = [], []
    for ri in range(int(2 * half / 0.129) + 1):
        y = -half + ri * 0.129
        if not FULL and y < 0:
            continue
        pts = [(a * math.cos(math.pi / 3 * k), y + a * math.sin(math.pi / 3 * k)) for k in range(4)]
        for (x0, y0), (x1, y1) in zip(pts, pts[1:]):  # trzy ściany na komórkę, resztę dają sąsiedzi
            b = len(verts)
            verts += [(x0, y0, z0), (x1, y1, z0), (x1, y1, z1), (x0, y0, z1)]
            faces.append((b, b + 1, b + 2, b + 3))
    column = mesh_object("honeycomb-kolumna", verts, faces, MAT["comb"], recalc=False)
    root = bpy.data.objects.new("honeycomb", None)
    bpy.context.collection.objects.link(root)
    column.parent = root
    for ci in range(int(2 * half / (1.5 * a)) + 1):
        ob = column if ci == 0 else bpy.data.objects.new("honeycomb-kolumna", column.data)
        if ci:
            bpy.context.collection.objects.link(ob)
            ob.parent = root
        ob.location = (-half + ci * 1.5 * a, 0.0645 if ci % 2 else 0, 0)


def cables():
    """Podłoga z linek: 2 × 61 linek 3/32" (2,4 mm) co 7 cm w dwóch warstwach (US7156744: 122 linki)."""
    pitch, rc, k, ends = 0.07, 0.0012, 6, R - 0.03
    verts, faces = [], []

    def tube(p0, p1):
        d = (p1 - p0).normalized()
        side = d.orthogonal().normalized()
        up = d.cross(side)
        b = len(verts)
        for p in (p0, p1):
            verts.extend(p + (side * math.cos(2 * math.pi * j / k) + up * math.sin(2 * math.pi * j / k)) * rc
                         for j in range(k))
        faces.extend((b + j, b + (j + 1) % k, b + k + (j + 1) % k, b + k + j) for j in range(k))

    n = int(2 * ends / pitch)
    for i in range(n + 1):
        u = (i - n / 2) * pitch
        half = math.sqrt(ends ** 2 - u ** 2)
        tube(Vector((u, -half, -0.030)), Vector((u, half, -0.030)))
        tube(Vector((-half, u, -0.0276)), Vector((half, u, -0.0276)))
    mesh_object("siatka", verts, faces, MAT["cable"], recalc=False, smooth=True)


honeycomb(V["low_top"] - 0.5, V["low_top"], c)
cables()

# Pierścień siatki: kasety linek pod płytą pokrywową równo z podłogą sali (US11707689).
half_annulus("pierścień", R - 0.03, R + RING, -0.3, 0, MAT["plate"], turn=2 * math.pi)
half_annulus("kasety", R + 0.05, R + RING - 0.05, -0.75, -0.3, MAT["dark"], turn=2 * math.pi)
if FULL:  # pierścień LED nad szkłem i ten u dołu (katalog Aerodium, GoAirborne Macau)
    half_annulus("LED", R + 0.05, R + 0.16, V["glass_top"] - 0.25, V["glass_top"] - 0.15, MAT["led"], turn=TURN)
floor = box("podłoga", V["floor"][0], V["floor"][1], -9.0 if FULL else 0, 9.0, -0.45, 0, MAT["floor"])
boolean(floor, prism("otwór", R + RING, -1, 1), "DIFFERENCE")
for x, w in legs:
    boolean(floor, box("otwór", x - w / 2 - T, x + w / 2 + T, -1, 10, -1, 1), "DIFFERENCE")
ground = box("teren", -80, 80, -40, 120, V["bottom"] - T - 0.2, V["bottom"] - T, MAT["ground"])


def corner_vanes(cx, cz, hx, hz, d_in, d_out):
    """Kierownice łukowe 90° na przekątnej narożnika (US7156744, METU: 8–13 rzędów)."""
    d_in, d_out = Vector(d_in), Vector(d_out)
    k = d_out - d_in
    inner = Vector((cx + k.x * hx, cz + k.y * hz))
    outer = Vector((cx - k.x * hx, cz - k.y * hz))
    n = max(5, round((outer - inner).length / 0.75))
    gap = (outer - inner).length / (n + 1)
    rv = gap * 1.15
    for i in range(1, n + 1):
        mid = inner + (outer - inner) * (i / (n + 1))
        o = mid + (d_out - d_in) * (rv * math.sqrt(0.5))
        arc = [o + (d_out * math.cos(p) + d_in * math.sin(p)) * rv
               for p in (math.pi / 2 + j * math.pi / 16 for j in range(9))]
        verts = [(p.x, y, p.y) for p in arc for y in (0.0, h)]
        faces = [(2 * j, 2 * j + 1, 2 * j + 3, 2 * j + 2) for j in range(8)]
        ob = mesh_object("kierownica", verts, faces, MAT["steel"], recalc=False, smooth=True)
        sol = ob.modifiers.new("grubość", "SOLIDIFY")
        sol.thickness = 0.04
        apply_all(ob)


up_z, low_z = (V["diff_top"], V["up_top"]), (V["bottom"], V["low_top"])
for x, w in legs:
    sgn = 1 if x > 0 else -1
    # Narożnik 1 (nad dyfuzorem): w górę → w stronę kanału; przy dwóch powrotach połówka.
    x0 = 0 if len(legs) == 2 else -s
    corner_vanes(sgn * (x0 + s) / 2, sum(up_z) / 2, (s - x0) / 2, (up_z[1] - up_z[0]) / 2, (0, 1), (sgn, 0))
    # Narożnik 2 (nad kanałem powrotnym): poziomo → w dół.
    corner_vanes(x, sum(up_z) / 2, w / 2, (up_z[1] - up_z[0]) / 2, (sgn, 0), (0, -1))
    # Narożnik 3 (pod kanałem powrotnym): w dół → do komory.
    corner_vanes(x, sum(low_z) / 2, w / 2, (low_z[1] - low_z[0]) / 2, (0, -1), (-sgn, 0))
    # Narożnik 4 (pod komorą): poziomo → w górę.
    x4 = 0 if len(legs) == 2 else -c
    corner_vanes(sgn * (x4 + c) / 2, sum(low_z) / 2, (c - x4) / 2, (low_z[1] - low_z[0]) / 2, (-sgn, 0), (0, 1))


def fan(x, y, z, axis, dia):
    """Wentylator osiowy: obudowa, gondola ze stożkiem, łopatki — całe, nie cięte przekrojem."""
    # Oś = kierunek przepływu: w górnym kanale od komory na zewnątrz, w pionie w dół.
    ax = Vector((math.copysign(1, x), 0, 0)) if axis == "x" else Vector((0, 0, -1))
    c0 = Vector((x, y, z))
    length = 0.55 * dia
    a, b = c0 - ax * length / 2, c0 + ax * length / 2
    # Obudowa jako cienka rura: walec minus walec.
    ring = oriented_cylinder("obudowa", a, b, dia / 2 + 0.12, MAT["fan"], n=64)
    boolean(ring, oriented_cylinder("wnętrze", a - ax * 0.1, b + ax * 0.1, dia / 2, None, n=64), "DIFFERENCE")
    oriented_cylinder("gondola", a - ax * 0.8, b, dia * 0.2, MAT["dark"])
    oriented_cylinder("stożek", a - ax * 0.8, a - ax * 0.8 - ax * dia * 0.3, dia * 0.2, MAT["dark"], r_end=0.02)
    side = ax.orthogonal().normalized()
    for k in range(7):
        rot = Matrix.Rotation(2 * math.pi * k / 7, 4, ax)
        d = (rot @ side.to_4d()).to_3d().normalized()
        tip = c0 + d * (dia / 2 - 0.08)
        root = c0 + d * dia * 0.2
        blade = oriented_cylinder("łopatka", root, tip, 0.22, MAT["steel"], r_end=0.16, n=6)
        blade.scale = (1, 0.18, 1)


for f in V["fans"]:
    fan(*f)

# Przepływ: strzałki na płaszczyźnie przekroju (w zbliżeniu ich nie ma).
gt, lt = V["glass_top"], V["low_top"]
mid_up, mid_low = sum(up_z) / 2, sum(low_z) / 2
for a, b in ([] if FULL else [((-1.5, 0, 2.4), (-1.5, 0, min(gt, 6) - 0.4)), ((1.5, 0, 2.4), (1.5, 0, min(gt, 6) - 0.4)),
                              ((0, 0, max(gt, V["tube_top"]) + 0.5), (0, 0, V["diff_top"] - 1.0)),
                              ((0, 0, lt + 0.5), (0, 0, -0.9)), ((0, 0, mid_low), (0, 0, lt - 0.9))]):
    arrow(a, b)
for x, w in ([] if FULL else legs):
    sgn = 1 if x > 0 else -1
    if VARIANT == "B":
        arrow((sgn * 1.0, 0, mid_up + 1.2), (sgn * 2.4, 0, mid_up + 1.2))
    else:
        arrow((sgn * 1.5, 0, mid_up), (x - sgn * (w / 2 + 0.6), 0, mid_up))
    arrow((x, 0, V["diff_top"] - 1.0), (x, 0, lt + 1.0))
    arrow((x - sgn * (w / 2 + 0.6), 0, mid_low), (sgn * (c - 1.5) if len(legs) == 1 else sgn * 1.8, 0, mid_low))


# --- eksport .glb dla aplikacji ------------------------------------------------------------------

def mark_cut(ob):
    """Ściany cięte płaszczyzną y = 0 dostają materiał przekroju (shader z węzłami nie wyjdzie do glTF)."""
    if ob.type != "MESH" or not ob.data.polygons:
        return
    ob.data.materials.append(MAT["cut"])
    slot = len(ob.data.materials) - 1
    for poly in ob.data.polygons:
        centre = ob.matrix_world @ poly.center
        normal = ob.matrix_world.to_3x3() @ poly.normal
        if abs(centre.y) < 0.02 and normal.y < -0.5:
            poly.material_index = slot


if EXPORT:
    # Siatka do hali: tylko to, co jest pod i przy siatce; szkło, drzwi i hala są w aplikacji.
    keep = ("siatka", "pierścień", "kasety", "zwężka", "honeycomb") if FULL else None
    bpy.ops.object.select_all(action="DESELECT")
    for ob in bpy.context.scene.objects:
        if ob.type not in ("MESH", "EMPTY") or ob.name.startswith("teren"):
            continue
        if keep is None or ob.name.startswith(keep):
            if not FULL and not ob.name.startswith("honeycomb"):
                mark_cut(ob)
            ob.select_set(True)
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, "tunnel-net.glb" if FULL else "tunnel-section.glb")
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_apply=True,
                              export_yup=True, export_cameras=False, export_lights=False,
                              export_animations=False, export_gpu_instances=True)
    print("GOTOWE", path, os.path.getsize(path))
    sys.exit(0)

# --- ludzie (skala) ----------------------------------------------------------------------------

def person(loc, rot):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(REPO, "public/models/flyer-tunnel-black.glb"))
    new = [o for o in bpy.data.objects if o not in before]
    root = bpy.data.objects.new("człowiek", None)
    bpy.context.collection.objects.link(root)
    for o in list(new):
        if o.name.startswith("Icosphere"):  # pomocnicza kula z eksportu Tripo, bez materiału
            bpy.data.objects.remove(o)
            continue
        o.animation_data_clear()
        if o.parent is None:
            o.parent = root
    # Model nie jest w metrach: wzrost z kości do 1,8 m, jak `FLYER_HEIGHT` w aplikacji (Flyer.jsx).
    arm = next(o for o in bpy.data.objects if o.type == "ARMATURE" and o.parent is root)
    bones = arm.data.bones
    tall = bones["mixamorig:HeadTop_End"].head_local.z - bones["mixamorig:LeftToeBase"].head_local.z
    root.location, root.rotation_euler = loc, rot
    root.scale = (1.8 / tall,) * 3


if FULL:  # flyer w belly głową do drzwi, widz w sali obok drzwi
    person((0.9, 0, 1.4), (math.radians(90), 0, math.radians(-90)))
    person((-3.6, 1.4, 0.0), (0, 0, math.radians(90)))
else:
    person((-0.9, 1.0, 1.4), (math.radians(90), 0, math.radians(90)))  # flyer w belly nad siatką
    person((-4.0, 2.6, 0.0), (0, 0, 0))  # widz na podłodze sali
for act in list(bpy.data.actions):
    bpy.data.actions.remove(act)

# --- światło, kamery, render --------------------------------------------------------------------

scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.samples = SAMPLES
scene.cycles.use_denoising = True
scene.world = bpy.data.worlds.new("świat")
scene.world.use_nodes = True
bg = scene.world.node_tree.nodes["Background"]
bg.inputs["Color"].default_value = (0.02, 0.02, 0.022, 1) if FULL else (0.93, 0.93, 0.92, 1)
bg.inputs["Strength"].default_value = 1.0 if FULL else 0.9
if FULL:  # lampy sufitowe hali nad strefą wejścia
    for k in range(4):
        ang = math.pi / 4 + k * math.pi / 2
        lamp = bpy.data.objects.new("hala", bpy.data.lights.new("hala", "AREA"))
        lamp.data.energy, lamp.data.size, lamp.data.color = 700, 2.5, (1.0, 0.95, 0.88)
        lamp.location = (5 * math.cos(ang), 5 * math.sin(ang), 7)
        bpy.context.collection.objects.link(lamp)
sun = bpy.data.objects.new("słońce", bpy.data.lights.new("słońce", "SUN"))
sun.data.energy, sun.data.angle = (0.0 if FULL else 3.2), math.radians(3)
sun.rotation_euler = (math.radians(50), math.radians(-12), math.radians(-35))
bpy.context.collection.objects.link(sun)

cx = (x_min + x_max) / 2
z_lo, z_hi = V["bottom"] - T, V["up_top"] + T
cz = (z_lo + z_hi) / 2


def camera(name, loc, ortho=None, lens=38):
    cam = bpy.data.objects.new(name, bpy.data.cameras.new(name))
    bpy.context.collection.objects.link(cam)
    cam.location = loc
    cam.data.clip_end = 400
    if ortho:
        cam.data.type, cam.data.ortho_scale = "ORTHO", ortho
        cam.rotation_euler = (math.radians(90), 0, 0)
    else:
        cam.data.lens = lens
        target = bpy.data.objects.new("cel", None)
        bpy.context.collection.objects.link(target)
        target.location = (cx, 2.0, cz - 1.0)
        tr = cam.constraints.new("TRACK_TO")
        tr.target, tr.track_axis, tr.up_axis = target, "TRACK_NEGATIVE_Z", "UP_Y"
    return cam


os.makedirs(OUT, exist_ok=True)

if FULL:
    scene.render.resolution_x, scene.render.resolution_y = 1600, 1000
    shots = []
    door = camera("drzwi", (2.6 * math.cos(DOOR_AT), 2.6 * math.sin(DOOR_AT), 1.7), lens=20.8)
    door.data.sensor_fit = "VERTICAL"  # fov 60° w pionie, jak kadr startowy playera (CameraRig.jsx)
    door.constraints[0].target.location = (0, 0, 1.5)
    shots.append((door, "drzwi"))
    net_cam = camera("siatka", (-1.0, -1.25, 2.4), lens=22)
    net_cam.constraints[0].target.location = (0.7, 0.8, -0.35)
    shots.append((net_cam, "siatka"))
    for cam, tag in shots:
        scene.camera = cam
        scene.render.filepath = os.path.join(OUT, f"{VARIANT}-{tag}.png")
        bpy.ops.render.render(write_still=True)
    print("GOTOWE", VARIANT, "zbliżenie")
    sys.exit(0)

scene.render.resolution_x, scene.render.resolution_y = 1000, 1400
width, height = (x_max - x_min) + 2 * T, z_hi - z_lo
section = camera("przekrój", (cx, -100, cz), ortho=max(height * 1.08, width * 1.15 * 1400 / 1000))
three_q = camera("3/4", (cx - 30, -46, cz + 14), lens=40)

# Punkty opisu na przekroju (procenty obrazu) — numeracja wspólna dla wszystkich wariantów.
x_leg, w_leg = legs[-1]
labels = {
    1: (-1.7, 0, 2.6), 2: (R * 0.55, 0, 0), 3: (c * 0.55, 0, lt / 2), 4: (-c * 0.6, 0, lt - 0.3),
    5: (-c * 0.45 if len(legs) == 1 else -2.0, 0, mid_low), 6: (0, 0, (V["tube_top"] + V["diff_top"]) / 2),
    7: (-s * 0.5 if len(legs) == 1 else 1.4, 0, mid_up), 8: tuple(V["fans"][-1][:3]),
    9: (x_leg, 0, (lt + V["diff_top"]) / 2 + 3.0), 10: ((c + x_leg - w_leg / 2) / 2, 0, mid_low),
    11: (-4.0, 0, 0.9),
}
scene.camera = section
bpy.context.view_layer.update()
marks = {k: [round(100 * u, 1), round(100 * (1 - v), 1)]
         for k, (u, v, _) in ((k, world_to_camera_view(scene, section, Vector(p))) for k, p in labels.items())}
with open(os.path.join(OUT, f"{VARIANT}-labels.json"), "w") as fh:
    json.dump(marks, fh)

for cam, tag in ((section, "przekroj"), (three_q, "34")):
    scene.camera = cam
    scene.render.filepath = os.path.join(OUT, f"{VARIANT}-{tag}.png")
    bpy.ops.render.render(write_still=True)
print("GOTOWE", VARIANT, json.dumps(marks))
