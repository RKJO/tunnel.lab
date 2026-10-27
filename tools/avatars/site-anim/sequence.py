# Scenka Czarnego na made4.pl: ruchy Mixamo przeniesione na nasz awatar (obrót każdej kości w świecie względem
# spoczynku źródła, nałożony na spoczynek celu), z przejściem po scenie, postawą stania z innego klipu, opuszczonymi
# barkami i gestem „prezentuje” (celowanie ramieniem i przedramieniem, dłoń do góry). Instrukcja: README.md obok.
#   blender -b --factory-startup -P tools/avatars/site-anim/sequence.py -- czarny.json klatki/ [od do]
# Wyjście: klatki PNG z przezroczystym tłem + frames.json (rzut punktu końcowego, stóp, skala px/m, początek pętli).
import bpy, sys, json, math, os
from mathutils import Vector, Quaternion
from bpy_extras.object_utils import world_to_camera_view

ARGS = sys.argv[sys.argv.index('--') + 1:]
spec = json.load(open(ARGS[0]))
out = ARGS[1]
SCRIPT = next(sys.argv[i + 1] for i, a in enumerate(sys.argv) if a in ('-P', '--python'))
REPO = os.path.abspath(os.path.join(os.path.dirname(SCRIPT), '..', '..', '..'))
MIXAMO = os.path.expanduser(os.environ.get('MIXAMO_DIR', '~/workspace/priv/awatary-src/mixamo'))
FPS = 30
P = 'mixamorig:'
os.makedirs(out, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
bpy.ops.import_scene.gltf(filepath=os.path.join(REPO, spec['avatar']))
tgt = next(o for o in sc.objects if o.type == 'ARMATURE')
for o in [o for o in sc.objects if o.type == 'MESH' and o.parent != tgt]:
    bpy.data.objects.remove(o, do_unlink=True)


YBOT_HIPS = 0.998
tgt_h = (tgt.matrix_world @ tgt.data.bones[P + 'Hips'].head_local).z
tgt.scale = (YBOT_HIPS / tgt_h,) * 3
bpy.context.view_layer.update()

def sample(path):
    before = set(sc.objects)
    bpy.ops.import_scene.fbx(filepath=path)
    fps_src = sc.render.fps
    src = next(o for o in sc.objects if o.type == 'ARMATURE' and o not in before)
    names = [b.name for b in tgt.data.bones if b.name in src.data.bones]
    sw = src.matrix_world
    rest_q = {n: (sw @ src.data.bones[n].matrix_local).to_quaternion() for n in names}
    hips_rest = sw @ src.data.bones[P + 'Hips'].head_local
    a, b = (int(x) for x in src.animation_data.action.frame_range)
    step = max(1, round(fps_src / FPS))
    frames = []
    for f in range(a, b + 1, step):
        sc.frame_set(f)
        d = {n: (sw @ src.pose.bones[n].matrix).to_quaternion() @ rest_q[n].inverted() for n in names}
        frames.append((d, (sw @ src.pose.bones[P + 'Hips'].head) - hips_rest))
    for o in [o for o in sc.objects if o not in before]:
        bpy.data.objects.remove(o, do_unlink=True)
    return frames

clips = {name: sample(os.path.join(MIXAMO, file)) for name, file in spec['clips'].items()}
sc.render.fps = FPS

def rz(deg): return Quaternion((0, 0, 1), math.radians(deg))
def ry(deg): return Quaternion((0, 1, 0), math.radians(deg))
def smooth(x):
    x = min(1.0, max(0.0, x)); return x * x * (3 - 2 * x)
def yaw_of(q):
    f = q @ Vector((0, -1, 0)); return math.degrees(math.atan2(f.x, -f.y))
def qmean(qs):
    acc = Quaternion((0, 0, 0, 0)); ref = qs[0]
    for q in qs:
        acc = acc + (q if ref.dot(q) >= 0 else -q)
    acc.normalize(); return acc
def cut(fr, seg):
    i0 = int(round(seg.get('from', 0) * FPS)); i1 = int(round(seg['to'] * FPS)) if 'to' in seg else len(fr)
    return fr[i0:i1]

LEFT = [P + n for n in ('LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand', 'LeftHandMiddle1')]
RIGHT = [P + n for n in ('RightShoulder', 'RightArm', 'RightForeArm', 'RightHand', 'RightHandMiddle1')]

timeline, seg_start = [], []
base_yaw, base_pos = 0.0, Vector((0, 0, 0))
for si, seg in enumerate(spec['segments']):
    fr = cut(clips[seg['clip']], seg)
    if 'yaw' in seg:
        base_yaw = seg['yaw']
    loops = seg.get('loops', 1)
    h0 = fr[0][1]
    prog = fr[-1][1] - h0; prog.z = 0
    # postawa z innego klipu: drgania tego odcinka wokół jego średniej, osadzone na średniej postawie wzorca
    post = None
    if 'posture' in seg:
        pf = cut(clips[seg['posture']['clip']], seg['posture'])
        names = fr[0][0].keys()
        m_seg = {n: qmean([d[n] for d, _ in fr]) for n in names}
        m_post = {n: qmean([d[n] for d, _ in pf]) for n in names}
        hz_seg = sum(h.z for _, h in fr) / len(fr); hz_post = sum(h.z for _, h in pf) / len(pf)
        post = (m_seg, m_post, hz_post - hz_seg)
    q = rz(base_yaw)
    if seg.get('end_at_origin'):
        base_pos = -(q @ (prog * loops))
    local = []
    for loop in range(loops):
        # ostatnia klatka cyklu to pierwsza następnego (krok dalej): powtórzona zatrzymałaby chód na klatkę
        for i, (d, h) in enumerate(fr if loop == loops - 1 else fr[:-1]):
            d = dict(d)
            rel = h - h0 + prog * loop
            hz = h.z
            if post:
                m_seg, m_post, dz = post
                d = {n: (dq @ m_seg[n].inverted()) @ m_post[n] for n, dq in d.items()}
                hz += dz
            drop = seg.get('shoulder_drop', 0)
            if drop:
                for n in LEFT:
                    if n in d: d[n] = ry(drop) @ d[n]
                for n in RIGHT:
                    if n in d: d[n] = ry(-drop) @ d[n]
            local.append([d, rel, hz])
    # obroty lokalne (tułów, głowa) w czasie odcinka, przed obrotem całej postaci
    for ov in spec.get('rots', []):
        if ov['seg'] != si:
            continue
        r = rz(ov['z'])
        s0, s1, ramp = ov['start'] * FPS, ov['end'] * FPS, ov['ramp'] * FPS
        for i, item in enumerate(local):
            w = smooth((i - s0) / ramp) * (1 - smooth((i - (s1 - ramp)) / ramp))
            if w > 0:
                rw = Quaternion().slerp(r, w)
                for n in ov['bones']:
                    if n in item[0]: item[0][n] = rw @ item[0][n]
    seg_frames = []
    for d, rel, hz in local:
        rel = rel.copy(); rel.z = 0
        pos = base_pos + q @ rel; pos.z = hz
        seg_frames.append({'d': {n: q @ dq for n, dq in d.items()}, 'pos': pos, 'yaw': base_yaw})
    x = int(seg.get('xfade', 0))
    if timeline and x:
        prev = timeline[-1]
        for i in range(min(x, len(seg_frames))):
            s = smooth((i + 1) / (x + 1)); cur = seg_frames[i]
            cur['d'] = {n: prev['d'][n].slerp(dq, s) if n in prev['d'] else dq for n, dq in cur['d'].items()}
            cur['pos'] = prev['pos'].lerp(cur['pos'], s)
    seg_start.append(len(timeline))
    timeline += seg_frames
    if seg.get('move') or seg.get('end_at_origin'):
        base_pos = Vector((timeline[-1]['pos'].x, timeline[-1]['pos'].y, 0))
    if seg.get('turn'):
        base_yaw += yaw_of(fr[-1][0][P + 'Hips']) - yaw_of(fr[0][0][P + 'Hips'])
        print('TURN', seg['clip'], 'base_yaw ->', round(base_yaw, 1))

# --- nałożenie na szkielet celu, z celowaniem ramienia i przedramienia (gest „prezentuje”) ---
def ordered(bones):
    out_ = []
    def walk(b):
        out_.append(b)
        for c in b.children: walk(c)
    for b in bones:
        if b.parent is None: walk(b)
    return out_

tbones = [b for b in ordered(tgt.data.bones) if b.name in timeline[0]['d']]
tw_q = tgt.matrix_world.to_quaternion()
rest_q = {b.name: tw_q @ b.matrix_local.to_quaternion() for b in tbones}
for am in spec.get('aims', []):
    s0 = seg_start[am['seg']] + am['start'] * FPS; s1 = seg_start[am['seg']] + am['end'] * FPS; ramp = am['ramp'] * FPS
    want_local = Vector(am['dir']).normalized()
    for i, fr_ in enumerate(timeline):
        w = smooth((i - s0) / ramp) * (1 - smooth((i - (s1 - ramp)) / ramp))
        if w <= 0:
            continue
        d = fr_['d']
        cur = (d[am['bone']] @ rest_q[am['bone']]) @ Vector((0, 1, 0))
        want = rz(fr_['yaw']) @ want_local
        r = Quaternion(want, math.radians(am.get('twist', 0))) @ cur.rotation_difference(want)
        rw = Quaternion().slerp(r, w)
        for n in am['chain']:
            if n in d: d[n] = rw @ d[n]

# site.js po końcu filmu wraca do początku odcinka `loop_from`: ostatnia klatka musi być tą samą postawą, co klatka
# przed nim (to samo stanie przed pierwszym gestem i na końcu), inaczej przy każdym powrocie widać przeskok
loop_start = seg_start[spec['loop_from']]
a_, b_ = timeline[loop_start - 1], timeline[-1]
assert loop_start > 0 and (a_['pos'] - b_['pos']).length < 1e-4 and \
    all((a_['d'][n] - b_['d'][n]).magnitude < 1e-5 for n in a_['d']), \
    'czarny.json: ostatni odcinek musi być tym samym staniem, co odcinek przed loop_from'

n_frames = len(timeline)
hips_t_rest = tgt.matrix_world @ tgt.data.bones[P + 'Hips'].head_local
for pb in tgt.pose.bones:
    pb.rotation_mode = 'QUATERNION'
for i in range(n_frames):
    d, pos = timeline[i]['d'], timeline[i]['pos']
    arm_q = {}
    for bone in tbones:
        want_a = tw_q.inverted() @ (d[bone.name] @ rest_q[bone.name])
        if bone.parent is not None and bone.parent.name in arm_q:
            l = (bone.parent.matrix_local.inverted() @ bone.matrix_local).to_quaternion()
            basis = (arm_q[bone.parent.name] @ l).inverted() @ want_a
        else:
            basis = bone.matrix_local.to_quaternion().inverted() @ want_a
        arm_q[bone.name] = want_a
        pb = tgt.pose.bones[bone.name]
        pb.rotation_quaternion = basis
        pb.keyframe_insert('rotation_quaternion', frame=i + 1)
    want_head_a = tgt.matrix_world.inverted() @ (hips_t_rest + pos)
    rest = tgt.data.bones[P + 'Hips'].matrix_local
    hp = tgt.pose.bones[P + 'Hips']
    hp.location = rest.to_quaternion().inverted() @ (want_head_a - rest.translation)
    hp.keyframe_insert('location', frame=i + 1)
sc.frame_start, sc.frame_end = 1, n_frames

# --- światło i kamera ---
world = bpy.data.worlds.new('w'); sc.world = world; world.use_nodes = True
bg = world.node_tree.nodes['Background']
bg.inputs['Color'].default_value = (0.86, 0.82, 0.77, 1); bg.inputs['Strength'].default_value = spec.get('ambient', 0.45)
def sun(name, frm, energy, color):
    # słońca zamiast lamp: światło jednakowe na całej drodze wejścia (lampa obszarowa słabłaby z odległością)
    l = bpy.data.lights.new(name, 'SUN'); l.energy = energy; l.angle = math.radians(12); l.color = color
    o = bpy.data.objects.new(name, l); sc.collection.objects.link(o)
    o.rotation_euler = (Vector((0, 0, 0)) - Vector(frm)).to_track_quat('-Z', 'Y').to_euler()
S = spec['suns']  # kluczowe z przodu-lewej, wypełniające z prawej, kontra z tyłu
sun('key', (-2.6, -3.2, 3.4), S[0], (1, 0.96, 0.9))
sun('fill', (3.2, -2.6, 1.5), S[1], (0.92, 0.95, 1))
sun('rim', (1.8, 3.2, 3.0), S[2], (1, 0.95, 0.9))

c = spec['camera']
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); cam.data.lens = c.get('lens', 70)
sc.collection.objects.link(cam); sc.camera = cam
target = Vector((c.get('target_x', 0), 0, c.get('target_z', 1.0)))
yaw, elev = math.radians(c.get('yaw', 0)), math.radians(c.get('elev', 0))
dirv = Vector((math.sin(yaw) * math.cos(elev), -math.cos(yaw) * math.cos(elev), math.sin(elev)))
cam.location = target + dirv * c.get('dist', 7)
cam.rotation_euler = (target - cam.location).to_track_quat('-Z', 'Y').to_euler()

sc.render.engine = 'BLENDER_EEVEE'
sc.eevee.taa_render_samples = spec.get('samples', 8)
sc.render.film_transparent = True
sc.render.resolution_x, sc.render.resolution_y = spec['res']
sc.render.image_settings.file_format = 'PNG'
sc.render.image_settings.color_mode = 'RGBA'
try:
    sc.view_settings.view_transform = 'Filmic'
except TypeError:
    pass
bpy.context.view_layer.update()

W, H = spec['res']
def px(v):
    p = world_to_camera_view(sc, cam, v)
    return [round(p.x * W, 1), round((1 - p.y) * H, 1)]
meta = {'fps': FPS, 'frames': [], 'origin': px(Vector((0, 0, 0))),
        'px_per_m': (Vector(px(Vector((math.cos(yaw), math.sin(yaw), 0)))) - Vector(px(Vector((0, 0, 0))))).length,
        'seg_start': seg_start, 'loop_start': loop_start}
for f in range(1, n_frames + 1):
    sc.frame_set(f)
    mw = tgt.matrix_world
    lf = mw @ tgt.pose.bones[P + 'LeftToeBase'].head
    rf = mw @ tgt.pose.bones[P + 'RightToeBase'].head
    mid = (lf + rf) / 2; mid.z = 0
    meta['frames'].append({'lf': px(lf), 'rf': px(rf), 'feet_floor': px(mid), 'lfz': round(lf.z, 3), 'rfz': round(rf.z, 3)})
json.dump(meta, open(os.path.join(out, 'frames.json'), 'w'))

a, b = (int(ARGS[2]), int(ARGS[3])) if len(ARGS) > 3 else (1, n_frames)  # część klatek: dwa procesy naraz
sc.frame_start, sc.frame_end = a, min(b, n_frames)
sc.render.filepath = os.path.join(out, 'f_')
bpy.ops.render.render(animation=True)
print('DONE', n_frames, 'seg_start', seg_start)
