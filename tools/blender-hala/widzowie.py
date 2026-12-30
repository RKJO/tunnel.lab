"""Widzowie w „Zawodach”: 46 miejsc z audience.json, sylwetki z people.blend (MakeHuman, CC0; `ludzie.py`)."""

import json
import math
import random

import bpy
import numpy as np

import geom

CLOTHES = [('#33353b', 20), ('#3f434b', 14), ('#2f3d58', 14), ('#466585', 12), ('#6b6e73', 9), ('#574b40', 7), ('#5b6470', 6),
           ('#d9d5cd', 6), ('#8fa3b5', 4), ('#a68f73', 3), ('#9c3026', 3), ('#b0562f', 2)]
TROUSERS = [('#2b2d33', 30), ('#2a3448', 25), ('#3f5a74', 25), ('#4a4038', 10), ('#6b6e73', 10)]
SKIN = [('#e8b795', 55), ('#d9a47f', 25), ('#c98f68', 12), ('#8a5a3c', 8)]
HAIR = [('#2a2422', 25), ('#46301f', 35), ('#6b4a2e', 20), ('#b48a4e', 12), ('#8f8c88', 8)]
SHOES = [('#2a2a2d', 60), ('#c4c0b8', 40)]
LIKE = {'stand': ['stand', 'stand_arms'], 'stand_phone': ['stand_phone'], 'stand_arms': ['stand_arms', 'stand'], 'clap': ['clap', 'stand', 'stand_arms'], 'cheer': ['cheer'],
        'sit_sofa': ['sit_sofa'], 'sit_floor': ['sit_floor']}


def pick(rnd, table):
    return rnd.choices([c for c, _ in table], [w for _, w in table])[0]


CLOTH = None  # 1 = tkanina, 0,8 = włosy, 0 = skóra; idzie w alfę wierzchołka, shader dokłada tam splot


def rnd_shade(z, k):
    return .9 + .1 * math.sin(z * 9)


def place(blend, slots, col, material, seed=4):
    rnd = random.Random(seed)
    with bpy.data.libraries.load(blend) as (src, dst):
        dst.objects = [n for n in src.objects if n.startswith('p')]
    lib = {}
    # Dalszy rząd (`LOW`) ma połowę trójkątów: stoi co najmniej 5 m od osi i nikt nie widzi różnicy.
    for ob, low in [(o, False) for o in dst.objects] + [(o, True) for o in dst.objects]:
        if ob is None or ob.type != 'MESH':
            continue
        me = ob.data
        if low:
            col.objects.link(ob)
            mod = ob.modifiers.new('low', 'DECIMATE')
            mod.ratio = .5
            dg = bpy.context.evaluated_depsgraph_get()
            me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
            col.objects.unlink(ob)
        n = len(me.vertices)
        co = np.zeros(n * 3, np.float32)
        me.vertices.foreach_get('co', co)
        ca = me.color_attributes.get('Col')
        shade = np.ones((n, 3))
        if ca:  # wypieczone zagłębienia, brwi, usta i włosy
            raw = np.zeros(len(ca.data) * 4, np.float32)
            ca.data.foreach_get('color', raw)
            raw = raw.reshape(-1, 4)[:, :3]
            if ca.domain == 'POINT':
                shade = raw
            else:
                vi = np.zeros(len(me.loops), int)
                me.loops.foreach_get('vertex_index', vi)
                shade = np.zeros((n, 3))
                cnt = np.zeros((n, 1))
                np.add.at(shade, vi, raw)
                np.add.at(cnt, vi, 1)
                shade /= np.maximum(cnt, 1)
        names = [m.name.split('.')[0].lower() if m else '' for m in me.materials]
        lib.setdefault((low, ob.name.split('_', 1)[1].rsplit('_', 1)[0]), []).append((ob.name, co.reshape(-1, 3), [tuple(p.vertices) for p in me.polygons],
                                                                                [names[p.material_index] for p in me.polygons], shade))
    print('biblioteka', {k: len(v) for k, v in lib.items()})
    body, screens, used, recent = [], [], {}, []
    for i, s in enumerate(json.load(open(slots))):
        low = math.hypot(s['x'], s['z']) > 5
        options = [v for p in LIKE[s['pose']] for v in lib.get((low, p), [])]
        options = sorted(options, key=lambda v: used.get(v[0], 0))
        name, co, faces, mats, ao = options[0]
        if rnd.random() < .5:  # odbicie: ta sama sylwetka nie powtarza się obok
            co = co * (-1, 1, 1)
            faces = [f[::-1] for f in faces]
        used[name] = used.get(name, 0) + 1
        woman = name.endswith('_f')
        top = pick(rnd, CLOTHES)
        while top in recent or (top in ('#d9d5cd', '#8fa3b5') and s['x'] > 2):  # za flyerem w Swobodnej bez jasnych bluzek
            top = pick(rnd, CLOTHES)
        recent = [top, *recent[:1]]
        colors = {'skin': pick(rnd, SKIN), 'hair': pick(rnd, HAIR), 'top': top, 'bottom': pick(rnd, TROUSERS), 'shoes': pick(rnd, SHOES), 'phone': '#141518'}
        k = rnd.uniform(.97, 1.04) * (.98 if i < 3 else 1)
        yaw = s['yaw'] + rnd.uniform(-9, 9)
        # Blender z góry (z w górę, przód −Y) → układ three: (x, z, −y); przód −Y to +Z, czyli yaw 0
        p = np.stack([co[:, 0], co[:, 2], -co[:, 1]], -1) * k
        if s['pose'].startswith('sit_sofa'):
            p[:, 1] /= k
        p = p @ geom.rot_y(yaw).T + (s['x'], 0, s['z'])
        # Wierzchołek na granicy materiałów dzielimy, żeby kolor się nie rozmywał.
        for target, want in ((body, lambda m: 'screen' not in m), (screens, lambda m: 'screen' in m)):
            index, pos, cols, fs, cloth = {}, [], [], [], []
            for f, m in zip(faces, mats):
                if not want(m):
                    continue
                out = []
                for v in f:
                    if (v, m) not in index:
                        index[(v, m)] = len(pos)
                        pos.append(p[v])
                        # ściągacze i rąbek ciemniejsze, żeby bluza nie była jednym kolorem
                        shade = 1.0 if m != 'top' else rnd_shade(co[v][2], k)
                        cols.append(geom.srgb(colors.get(m, '#7f93b8')) * shade * ao[v])
                        cloth.append(1.0 if m in ('top', 'bottom') else .8 if m == 'hair' else 0)
                    out.append(index[(v, m)])
                fs.append(tuple(out))
            if fs:
                target.append((np.array(pos), np.array(cols), fs, np.array(cloth)))

    def mesh(name, parts, mat, smooth):
        pos = np.vstack([q[0] for q in parts])
        cols = np.vstack([q[1] for q in parts])
        faces, k = [], 0
        for q in parts:
            faces += [tuple(v + k for v in f) for f in q[2]]
            k += len(q[0])
        me = bpy.data.meshes.new(name)
        me.from_pydata([tuple(v) for v in geom.to_blender(pos)], [], faces)
        me.polygons.foreach_set('use_smooth', [smooth] * len(faces))
        ca = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
        ca.data.foreach_set('color', np.hstack([cols, np.ones((len(cols), 1))]).astype(np.float32).ravel())
        me.materials.append(mat)
        ob = bpy.data.objects.new(name, me)
        col.objects.link(ob)
        print(name, len(pos), 'wierzchołków', len(faces), 'ścianek')
        return ob

    global CLOTH
    CLOTH = np.concatenate([q[3] for q in body])[:, None]
    crowd = mesh('crowd', body, material('crowd', vertex=True), True)
    phones = mesh('phones', screens, material('phones', '#dce8ff', emit=4.0), False)
    return crowd, phones
