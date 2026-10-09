"""Postać z Tripo (rig v1.0, `spec: mixamo`) -> plik flyera do `public/models/`.

    blender -b --factory-startup -P tools/avatars/tripo_to_app.py -- wejscie.glb wyjscie.glb [trojkaty=40000]

Kontrakt silnika: `scripts/glb-rig-check.mjs` i `src/scene/retarget.js`. Skrypt:
1. obraca szkielet i siatkę o -90° wokół Z Blendera — Tripo stoi przodem w +X, silnik chce przodu w +Z glTF
   i lewej strony postaci w +X;
2. usuwa kość `Root` (leży na podłodze i jest obrócona); korzeniem zostaje `mixamorig:Hips`, więc rodzic bioder
   nie ma obrotu (retarget liczy pozę w jego układzie). Wagi `Root`, jeśli są, przechodzą na biodra;
3. podnosi `Left/RightFoot` z podeszwy na wysokość kostki (0,048 wzrostu, jak xbot) — inaczej stopa obraca się
   wokół podeszwy, a goleń wychodzi o kilka cm za długa;
4. dodaje końcówki, których szuka retarget, a których Tripo nie daje: `HeadTop_End` (czubek głowy pod kaskiem),
   `Left/RightHandMiddle1` (nasada środkowego palca);
5. decymuje siatkę (wagi skóry zostają), zmniejsza tekstury (kolor 2048, normalne i ORM 1024);
6. wygładza cieniowanie i matowi kombinezon: w ORM poza głową szorstkość ≥ 0,82 i zero metalu (kask, wizjer
   i twarz zostają błyszczące); model bez tekstur (manekin) dostaje jednolity, matowy biały;
7. eksportuje GLB z JPEG, bez animacji i bez kompresji geometrii.

Wzrost bez kasku szacuje ze stawu głowy (0,871 wzrostu), bo czubek siatki to kask albo kamera, a biodra auto-rig
potrafi osadzić za nisko. Zamienione miejscami kostkę i palce (auto-rig na skydiverze) prostuje przed podniesieniem
kostki.
"""
import math
import sys

import bpy
import numpy as np

args = sys.argv[sys.argv.index('--') + 1:]
src, dst = args[0], args[1]
max_tris = int(args[2]) if len(args) > 2 else 40000

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
arm = next(o for o in bpy.context.scene.objects if o.type == 'ARMATURE')
meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH' and o.parent == arm]
# Importer glTF dokłada sferę „Icosphere” do rysowania kości — nie należy do postaci i nie może trafić do eksportu.
for o in [o for o in bpy.context.scene.objects if o.type == 'MESH' and o not in meshes]:
    bpy.data.objects.remove(o, do_unlink=True)

# 1. obrót: przód +X Blendera -> -Y Blendera (= +Z glTF), zastosowany na szkielecie i siatkach
for o in bpy.context.scene.objects:
    if o.parent is None:
        o.rotation_mode = 'XYZ'
        o.rotation_euler.z -= math.radians(90)
bpy.context.view_layer.update()
bpy.ops.object.select_all(action='DESELECT')
for o in (arm, *meshes):
    o.select_set(True)
bpy.context.view_layer.objects.active = arm
bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)

floor = min((o.matrix_world @ v.co).z for o in meshes for v in o.data.vertices)

bpy.ops.object.mode_set(mode='EDIT')
eb = arm.data.edit_bones
bone = lambda name: eb[f'mixamorig:{name}']
hips, head = bone('Hips'), bone('Head')
# Czubek głowy pod kaskiem: staw głowy u Tripo leży na 0,871 wzrostu (A3, B2: 0,819 z 0,940), więc wzrost liczymy
# od niego — biodra potrafią być osadzone za nisko (skydiver z uprzężą), a czubek siatki to kask albo kamera.
stature = (head.head.z - floor) / 0.871

# 2. bez kości Root: biodra są korzeniem
root = eb.get('Root')
if root is not None:
    hips.parent = None
    eb.remove(root)

# 3. stopy: palce przed kostką (przód = -Y), kostka zamiast podeszwy. Auto-rig potrafi zamienić je miejscami
#    (skydiver: `Foot` z przodu buta, `ToeBase` przy pięcie) — wtedy stopa w pozie obracałaby się do tyłu.
for side in ('Left', 'Right'):
    foot, toe = bone(f'{side}Foot'), bone(f'{side}ToeBase')
    if toe.head.y > foot.head.y:
        foot.head.xy, toe.head.xy = toe.head.xy.copy(), foot.head.xy.copy()
    ankle = floor + 0.048 * stature
    if foot.head.z < ankle:
        foot.head.z = ankle


def tip(name, parent, head, direction):
    b = eb.new(f'mixamorig:{name}')
    b.head = head
    b.tail = head + direction.normalized() * 0.02 * stature
    b.parent = eb[f'mixamorig:{parent}']
    b.use_connect = False


# 4. końcówki
top = head.head.copy()
top.z = floor + stature
tip('HeadTop_End', 'Head', top, top - head.head)
for side in ('Left', 'Right'):
    hand, fore = bone(f'{side}Hand'), bone(f'{side}ForeArm')
    d = (hand.head - fore.head).normalized()
    tip(f'{side}HandMiddle1', f'{side}Hand', hand.head + d * 0.05 * stature, d)

bpy.ops.object.mode_set(mode='OBJECT')

# 5. siatka: decymacja przed Armature, wagi Root -> Hips, tekstury
for o in meshes:
    tris = sum(len(p.vertices) - 2 for p in o.data.polygons)
    if tris > max_tris:
        m = o.modifiers.new('dec', 'DECIMATE')
        m.ratio = max_tris / tris
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.modifier_move_to_index(modifier='dec', index=0)
        bpy.ops.object.modifier_apply(modifier='dec')
    vg_root, vg_hips = o.vertex_groups.get('Root'), o.vertex_groups.get('mixamorig:Hips')
    if vg_root is not None and vg_hips is not None:
        for v in o.data.vertices:
            for g in v.groups:
                if g.group == vg_root.index and g.weight > 0:
                    vg_hips.add([v.index], g.weight, 'ADD')
        o.vertex_groups.remove(vg_root)

for img in bpy.data.images:
    size = 2048 if img.name.lower().startswith('color') else 1024
    if max(img.size) > size:
        img.scale(size, size)

# 6. gładkie cieniowanie (decymacja psuje normalne z pliku) i matowy materiał kombinezonu: generator daje tkaninie
#    połysk; szorstkość z ORM podnosimy wszędzie poza głową (kask, wizjer i twarz mają wagę kości Head), bez tekstur
#    (manekin) — jednolity, matowy, ciepły biały.
for o in meshes:
    bpy.context.view_layer.objects.active = o
    bpy.ops.mesh.customdata_custom_splitnormals_clear()
    for p in o.data.polygons:
        p.use_smooth = True


def head_mask(o, w, h):
    """Maska UV ścian głowy (średnia waga `mixamorig:Head` ≥ 0,5), poszerzona o 2 px na szwy."""
    g = o.vertex_groups['mixamorig:Head'].index
    weight = np.zeros(len(o.data.vertices))
    for v in o.data.vertices:
        for vg in v.groups:
            if vg.group == g:
                weight[v.index] = vg.weight
    uv = o.data.uv_layers.active.data
    mask = np.zeros((h, w), bool)
    for p in o.data.polygons:
        if weight[list(p.vertices)].mean() < 0.5:
            continue
        pts = np.array([uv[i].uv for i in p.loop_indices]) * (w, h)
        for k in range(1, len(pts) - 1):
            a, b, c = pts[0], pts[k], pts[k + 1]
            x0, y0 = np.floor(np.minimum(np.minimum(a, b), c)).astype(int).clip(0, (w - 1, h - 1))
            x1, y1 = np.ceil(np.maximum(np.maximum(a, b), c)).astype(int).clip(0, (w - 1, h - 1))
            ys, xs = np.mgrid[y0:y1 + 1, x0:x1 + 1] + 0.5
            d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
            if abs(d) < 1e-12:
                continue
            l1 = ((b[1] - c[1]) * (xs - c[0]) + (c[0] - b[0]) * (ys - c[1])) / d
            l2 = ((c[1] - a[1]) * (xs - c[0]) + (a[0] - c[0]) * (ys - c[1])) / d
            inside = (l1 >= -0.02) & (l2 >= -0.02) & (1 - l1 - l2 >= -0.02)
            mask[y0:y1 + 1, x0:x1 + 1] |= inside
    for _ in range(2):
        m = mask.copy()
        m[1:] |= mask[:-1]; m[:-1] |= mask[1:]; m[:, 1:] |= mask[:, :-1]; m[:, :-1] |= mask[:, 1:]
        mask = m
    return mask


orm = next((i for i in bpy.data.images if i.name.lower().startswith('orm')), None)
if orm is not None:
    w, h = orm.size
    px = np.empty(w * h * 4, np.float32)
    orm.pixels.foreach_get(px)
    px = px.reshape(h, w, 4)
    head = head_mask(meshes[0], w, h)
    print(f'ORM {w}x{h}: głowa {head.mean():.1%} tekstury, szorstkość kombinezonu przed {px[..., 1][~head].mean():.2f}')
    px[..., 1] = np.where(head, px[..., 1], np.maximum(px[..., 1], 0.82))  # G = szorstkość
    px[..., 2] = np.where(head, px[..., 2], 0.0)  # B = metaliczność
    orm.pixels.foreach_set(px.ravel())
    orm.update()
for mat in {s.material for o in meshes for s in o.material_slots if s.material}:
    bsdf = next((n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if bsdf is not None and not any(n.type == 'TEX_IMAGE' for n in mat.node_tree.nodes):
        bsdf.inputs['Base Color'].default_value = (0.86, 0.85, 0.83, 1)
        bsdf.inputs['Roughness'].default_value = 0.55
        bsdf.inputs['Metallic'].default_value = 0.0

bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', export_image_format='JPEG', export_jpeg_quality=86,
                          export_skins=True, export_animations=False, export_draco_mesh_compression_enable=False)
done = sum(len(p.vertices) - 2 for o in meshes for p in o.data.polygons)
print(f'TRIPO_TO_APP {dst}: {done} trójkątów, wzrost bez kasku {stature:.3f} (jedn. modelu), podłoga {floor:.3f}')
