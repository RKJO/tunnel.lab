"""Flyer xbot z pozą z playera (plik z `pose_export.mjs`).

Jako skrypt — kontrola przeniesienia pozy, bez terenu:
  blender -b --python flyer.py -- pose.json [kontrola.png]
drukuje POSE_ERR_CM (największa różnica macierzy kości) i renderuje widok z boku (Workbench).
"""
import bpy, json, math, os, sys
from mathutils import Matrix, Vector, Quaternion

HERE = os.path.dirname(os.path.abspath(__file__))
XBOT = os.path.join(HERE, '..', '..', 'public', 'models', 'xbot.glb')
# glTF (Y-up) → Blender (Z-up): (x, y, z) → (x, −z, y). Tak importer przekręca dane.
C = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))


def m4(e):
    """16 liczb kolumnami (three.js Matrix4.toArray) → Matrix."""
    return Matrix((e[0::4], e[1::4], e[2::4], e[3::4]))


def import_xbot():
    """Import glTF bez animacji, kombinezon granat/pomarańcz. Zwraca armaturę."""
    bpy.ops.import_scene.gltf(filepath=XBOT)
    imported = list(bpy.context.selected_objects)
    for o in imported:
        o.animation_data_clear()
    for a in list(bpy.data.actions):
        bpy.data.actions.remove(a)
    arm = next(o for o in imported if o.type == 'ARMATURE')
    arm.rotation_mode = 'QUATERNION'
    for pb in arm.pose.bones:
        pb.rotation_mode = 'QUATERNION'
    # kombinezon: ciemnoniebieski z pomarańczem — nic z xbota nie wygląda jak skóra
    for o in imported:
        if o.type == 'MESH':
            for slot in o.material_slots:
                if slot.material:
                    slot.material.use_nodes = True
                    b = slot.material.node_tree.nodes.get('Principled BSDF')
                    if b:
                        b.inputs['Base Color'].default_value = (0.02, 0.06, 0.25, 1) if 'Surface' in o.name else (0.9, 0.35, 0.05, 1)
                        b.inputs['Roughness'].default_value = 0.7
    return arm


def pose_bones(arm, rest, posed):
    """Macierze kości z glTF (spoczynek, po pozie; układ Armature) → baza każdej kości Blendera.
    Ruch sztywny kości w glTF (Mp·Mr⁻¹) przeniesiony na kość Blendera: P = C·Mp·Mr⁻¹·C⁻¹·L,
    gdzie L to spoczynek z importu (bind = rest w xbocie, sprawdzone). Baza lokalna z hierarchii
    Blendera: pose = pose_rodzica · L_rodzica⁻¹ · L · basis. Rodzice przed dziećmi.
    Zwraca błąd przeniesienia (cm) po przeliczeniu sceny."""
    P = {}
    for b in sorted(arm.data.bones, key=lambda b: len(b.parent_recursive)):
        L = b.matrix_local
        base = P[b.parent.name] @ b.parent.matrix_local.inverted() @ L if b.parent else L
        P[b.name] = C @ m4(posed[b.name]) @ m4(rest[b.name]).inverted() @ C.inverted() @ L if b.name in posed else base
        arm.pose.bones[b.name].matrix_basis = base.inverted() @ P[b.name]
    bpy.context.view_layer.update()
    return max(abs(v) for n in P for row in (arm.pose.bones[n].matrix - P[n]) for v in row)


def place(arm, at, orientation, scale, hips):
    """Sylwetka jak w Flyer.jsx: biodra w `at`, orientacja z playera (three.js [x,y,z,w]),
    skala do FLYER_HEIGHT (dane w cm)."""
    q = orientation
    R = C @ Quaternion((q[3], q[0], q[1], q[2])).to_matrix().to_4x4() @ C.inverted()
    arm.matrix_world = Matrix.Translation(at) @ R @ Matrix.Scale(0.01 * scale, 4) @ Matrix.Translation(-(C @ Vector(hips)))


def build_flyer(at, pose_path):
    """Jedna poza (pose.json). Zwraca (armatura, błąd przeniesienia w cm)."""
    data = json.load(open(pose_path))
    arm = import_xbot()
    err = pose_bones(arm, {n: d['rest'] for n, d in data['bones'].items()}, {n: d['posed'] for n, d in data['bones'].items()})
    place(arm, at, data['orientation'], data['scale'], data['hips'])
    bpy.context.view_layer.update()
    return arm, err


if __name__ == '__main__':
    argv = sys.argv[sys.argv.index('--') + 1:]
    s = bpy.context.scene
    for o in list(s.objects):
        bpy.data.objects.remove(o)
    arm, err = build_flyer(Vector((0, 0, 0)), argv[0])
    print('POSE_ERR_CM', err)
    assert err < 0.05, err
    if len(argv) > 1:
        s.render.engine = 'BLENDER_WORKBENCH'
        s.render.resolution_x, s.render.resolution_y = 800, 600
        cam = bpy.data.objects.new('Cam', bpy.data.cameras.new('C'))
        s.collection.objects.link(cam); s.camera = cam
        cam.location = (0, 4, 0); cam.rotation_euler = (math.radians(90), 0, math.radians(180))
        s.render.filepath = os.path.abspath(argv[1])
        bpy.ops.render.render(write_still=True)
