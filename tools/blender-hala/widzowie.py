"""Widzowie w „Zawodach”: miejsca z widownia.json (`dosadz.py`), sylwetki z people.blend (MakeHuman, CC0; `ludzie.py`).

Pola miejsca: x, z, yaw (three: 0 = przód ku +Z), pose, y (wysokość podłogi pod stopami: stopień trybuny), seatY (siedzisko nad stopami),
look i nod (dodatkowy obrót i pochylenie głowy w stopniach), side ('L'/'R': w którą stronę zwraca się osoba w pozach rozmowy),
team (kolory kombinezonu), occ ([x, z, r, góra]: wspólny obrys ze sprzętem, z którym osoba ma znikać), koszulka (hex), kto (wymuszona sylwetka, np. 'p26').
"""

import json
import math
import random

import bmesh
import bpy
import numpy as np
from mathutils.bvhtree import BVHTree

import geom

CLOTHES = [('#33353b', 8), ('#3f434b', 8), ('#2f3d58', 9), ('#466585', 11), ('#6b6e73', 12), ('#574b40', 8), ('#5b6470', 11), ('#8b8f94', 9),
           ('#d9d5cd', 9), ('#8fa3b5', 9), ('#a68f73', 9), ('#9c3026', 6), ('#b0562f', 3), ('#4a6a58', 5), ('#7a4a5c', 4), ('#c9a24a', 2)]
BRIGHT = ('#d9d5cd', '#c9a24a')
TROUSERS = [('#41454e', 30), ('#34425c', 20), ('#3f5a74', 20), ('#5c5046', 12), ('#6b6e73', 12), ('#8a7a62', 6)]
# tło flyera na trybunie: średnie szarości i beże, żeby ciemny kombinezon się na nich rysował
MUTED = [('#77797d', 4), ('#8b8f94', 5), ('#8a7a62', 4), ('#a68f73', 5), ('#9a9184', 5), ('#7d8791', 3)]
MUTED_LOW = [('#6b6e73', 4), ('#7b6e5e', 4), ('#737b84', 3)]
# pas od ławki do płytek: w widoku od okien stoi tuż za dłońmi flyera
SOFT = MUTED + [('#3f434b', 3), ('#5b6470', 4), ('#466585', 4), ('#574b40', 4), ('#7a4a5c', 3)]
SILVER = '#8f8c88'
PALE = ('#8b8f94', '#77797d', '#7d8791', '#8fa3b5', '#d9d5cd', '#9a9184', '#6b6e73')  # z siwymi włosami zlewają się w kaptur
SKIN = [('#cf9d7b', 40), ('#d9a47f', 27), ('#c98f68', 18), ('#8a5a3c', 15)]
HAIR = [('#332a26', 28), ('#46301f', 36), ('#6b4a2e', 22), ('#8f7147', 12), ('#5e3a26', 6)]
GREY = [('#8f8c88', 45), ('#5d5752', 20), ('#46301f', 20), ('#332a26', 15)]  # od 45 lat
SHOES = [('#34343a', 60), ('#5a5550', 15), ('#c4c0b8', 8)]
CUPS = [('#e9e7e1', 6), ('#9c3026', 3), ('#5b7f99', 2)]
TEAMS = [('#22335a', '#b3262c', '#e9e7e1'), ('#a3242a', '#26272c', '#26272c'), ('#26375f', '#d9d5cd', '#e9e7e1'), ('#2b2d33', '#c8662a', '#26272c')]  # kombinezon, panel, kask
# Poza z widownia.json → pozy z biblioteki, od najbliższej.
LIKE = {'stand': ['stand', 'drink'], 'stand_phone': ['stand_phone'], 'stand_arms': ['stand_arms', 'stand'], 'clap': ['clap', 'stand_arms'],
        'cheer': ['cheer'], 'talk': ['talk', 'stand', 'drink'], 'drink': ['drink', 'stand'], 'text': ['text', 'stand'], 'judge': ['judge'],
        'suit': ['suit_helmet', 'suit'], 'teen': ['teen_phone'],
        'sit_sofa': ['sit_sofa'], 'sit_back': ['sit_back'], 'sit_phone': ['sit_phone'], 'sit_clap': ['sit_clap'], 'sit_cheer': ['sit_cheer'],
        'sit_talk': ['sit_talk'], 'sit_teen': ['sit_teen'], 'sit_suit': ['sit_suit'],
        'sit_floor': ['sit_floor', 'floor_clap'], 'floor_clap': ['floor_clap'], 'floor_kid': ['floor_kid'], 'floor_suit': ['floor_suit']}
SKIP = ('p06',)  # szeroki rękaw z bliska wygląda jak rozcięty: tylko na trybunę
SEAT = .45  # wysokość siedziska, na której zbudowano pozy siedzące
LOD = [.56, .56, .30, .22]  # część trójkątów: podłoga r ≤ 5, dalej (kamera krąży na 9–12 m), kąty poza jej zasięgiem, trybuna


def level(s):
    if s['x'] > 11 and s['z'] < 2.6:
        return 3
    r = math.hypot(s['x'], s['z'])
    return 0 if r <= 5 else 1 if r <= 11.5 else 2


def pick(rnd, table):
    return rnd.choices([c for c, _ in table], [w for _, w in table])[0]


CLOTH = None  # 1 = tkanina, 0,8 = włosy, 0 = skóra; idzie w alfę wierzchołka, shader dokłada tam splot


def rnd_shade(z, k):
    return .9 + .1 * math.sin(z * 9)


def ss(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def turn(co, w, pivot, axis, deg):
    """Miękki obrót: każdy wierzchołek o `w`·`deg` stopni wokół osi przez `pivot` (układ Blendera, metry)."""
    a = np.radians(deg) * w
    i, j = {'x': (1, 2), 'y': (2, 0), 'z': (0, 1)}[axis]
    d = co - pivot
    out = co.copy()
    out[:, i] = pivot[i] + d[:, i] * np.cos(a) - d[:, j] * np.sin(a)
    out[:, j] = pivot[j] + d[:, i] * np.sin(a) + d[:, j] * np.cos(a)
    return out


def head_weight(co, neck, skull):
    """1 na głowie, 0 na barkach i na dłoniach z telefonem, płynnie wzdłuż szyi."""
    up = ss(neck[2] - .01, skull[2] + .02, co[:, 2])
    c = skull + (0, -.02, 0)
    return up * ss(.21, .155, np.hypot(co[:, 0] - c[0], co[:, 1] - c[1]))


def person(co, meta, s, rnd, girth):
    """Drobne różnice między osobami o tej samej sylwetce: tusza, pochylenie tułowia, zwrot głowy."""
    neck, skull = meta
    top = neck[2]
    sits = 'sit' in s['pose'] or 'floor' in s['pose']
    hip = top - .5 if sits else top * .64
    body = ss(neck[2] + .02, neck[2] - .10, co[:, 2])
    co = co * (1 + (girth - 1) * body[:, None] * (1, 1, 0))
    lean = ss(hip, top - .05, co[:, 2])
    pivot = np.array([0, 0, hip])
    calm = .4 if 'phone' in s['pose'] else 1  # telefon ma zostać skierowany na lot
    co = turn(co, lean, pivot, 'y', rnd.uniform(-3.5, 3.5) * calm)
    co = turn(co, lean, pivot, 'x', rnd.uniform(-3, 4) * calm)
    # zwrot: część bierze tułów, resztę głowa
    look = s.get('look', 0) + rnd.uniform(-7, 7)
    look = float(np.clip(look, -7, 7)) if 'phone' in s['pose'] or s['pose'] in ('teen', 'judge', 'text') else float(np.clip(look, -52, 52))
    co = turn(co, lean, pivot, 'z', look * .22)
    w = head_weight(co, neck, skull)
    co = turn(co, w, skull, 'x', np.clip(s.get('nod', 0) + rnd.uniform(-4, 4), -16, 22))
    return turn(co, w, skull, 'z', look * .78)


def tidy(ob):
    """Ciało i spodnie schowane pod bluzą: głębiej usuwamy, przy rąbku cofamy o centymetr. Inaczej po uproszczeniu przebijają przez materiał."""
    names = [m.name.split('.')[0].lower() if m else '' for m in ob.data.materials]
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bm.verts.ensure_lookup_table()
    is_top = lambda f: names[f.material_index] == 'top' or (names[f.material_index] == 'panel' and f.calc_center_median().z > hem)  # noqa: E731
    hem = min(v.co.z for f in bm.faces if names[f.material_index] == 'top' for v in f.verts)
    # kaptur i kołnierz to osobne kawałki bluzy: przodem na zewnątrz, bez czarnych zagłębień
    col = bm.verts.layers.float_color.get('Col')
    left, parts = {f for f in bm.faces if names[f.material_index] == 'top'}, []
    while left:
        todo, part = [left.pop()], []
        while todo:
            f = todo.pop()
            part.append(f)
            for g in {g for v in f.verts for g in v.link_faces} & left:
                left.discard(g)
                todo.append(g)
        parts.append(part)
    for part in sorted(parts, key=len)[:-1]:
        vs = {v for f in part for v in f.verts}
        mid = sum((v.co for v in vs), next(iter(vs)).co * 0) / len(vs)
        out = [(f, (f.calc_center_median() - mid) * 1) for f in part]
        rim = sorted(d.xy.length for _, d in out)[len(out) // 2]
        if sum(f.calc_area() * f.normal.xy.dot(d.xy) for f, d in out if d.xy.length > rim) < 0:
            bmesh.ops.reverse_faces(bm, faces=part)
        for v in vs:
            v[col] = [max(c, .62) for c in v[col][:3]] + [1]
    if ob.name.startswith('p34'):  # końce długich włosów wychodziły spod kaptura jak dziura w bluzie
        low = [f for f in bm.faces if names[f.material_index] == 'hair' and f.calc_center_median().y > ob['neck'][1] and f.calc_center_median().z < ob['neck'][2] - .02]
        bmesh.ops.delete(bm, geom=low, context='FACES')
    bm.normal_update()
    cover = BVHTree.FromPolygons([v.co[:] for v in bm.verts], [[v.index for v in f.verts] for f in bm.faces if is_top(f)])
    under = [f for f in bm.faces if names[f.material_index] in ('bottom', 'skin')]
    hid = set()
    for v in {v for f in under for v in f.verts}:
        if any(names[f.material_index] not in ('bottom', 'skin') for f in v.link_faces):
            continue
        n = v.normal
        hit = cover.ray_cast(v.co - n * .006, n, .055)
        if hit[0] is not None and hit[1].dot(n) > .2:
            hid.add(v)
    deep = {v for v in hid if all(e.other_vert(v) in hid for e in v.link_edges)}
    gone = [f for f in under if all(v in deep for v in f.verts)]
    for v in hid:
        v.co -= v.normal * .011
    bmesh.ops.delete(bm, geom=gone, context='FACES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    bm.to_mesh(ob.data)
    bm.free()


def close(me, names):
    """Krótkie rękawy zamyka ciemne denko: materiał jest jednostronny i bez niego widać czarną dziurę."""
    bm = bmesh.new()
    bm.from_mesh(me)
    col = bm.verts.layers.float_color.get('Col')

    def lids(kind, shortest, longest):
        edges = {e for e in bm.edges if e.is_boundary and names[e.link_faces[0].material_index] == kind}
        while edges:
            loop, todo = [], [edges.pop()]
            while todo:
                e = todo.pop()
                loop.append(e)
                for g in [g for v in e.verts for g in v.link_edges if g in edges]:
                    edges.discard(g)
                    todo.append(g)
            if len(loop) < 5 or not shortest < sum(e.calc_length() for e in loop) < longest:
                continue
            vs = {v for e in loop for v in e.verts}
            c = bm.verts.new(sum((v.co for v in vs), next(iter(vs)).co * 0) / len(vs))
            c[col] = (.35, .35, .35, 1)
            for e in loop:
                f = e.link_faces[0]
                a, b = next((x.vert, x.link_loop_next.vert) for x in f.loops if x.edge == e)
                n = bm.faces.new((b, a, c))
                n.material_index, n.smooth = f.material_index, True
    lids('top', .27, .62)
    bm.to_mesh(me)
    bm.free()


def load(blend, col):
    """Biblioteka: (poziom, poza) → [(nazwa, wierzchołki, ścianki, materiały, cień, (szyja, czaszka, wiek))]; poziomy z `LOD`."""
    with bpy.data.libraries.load(blend) as (src, dst):
        dst.objects = [n for n in src.objects if n.startswith('p')]
    lib = {}

    def arrays(me):
        co, raw = np.zeros(len(me.vertices) * 3, np.float32), np.zeros(len(me.vertices) * 4, np.float32)
        me.vertices.foreach_get('co', co)
        me.color_attributes['Col'].data.foreach_get('color', raw)  # wypieczone zagłębienia, brwi, usta i włosy
        return co.reshape(-1, 3).astype(float), raw.reshape(-1, 4)[:, :3]
    for ob in dst.objects:
        if ob is None or ob.type != 'MESH':
            continue
        neck, skull = np.array(ob['neck']), np.array(ob['skull'])
        names = [m.name.split('.')[0].lower() if m else '' for m in ob.data.materials]
        tidy(ob)
        # telefon i ekran zostają całe (14 trójkątów), upraszczamy resztę; w kaskach „phone” to szybka i upraszcza się z kaskiem
        whole = ([], [], [], np.zeros((0, 3)))
        if any(names[p.material_index] == 'screen' for p in ob.data.polygons):
            co, raw = arrays(ob.data)
            sel = [p for p in ob.data.polygons if names[p.material_index] in ('phone', 'screen')]
            ix = sorted({v for p in sel for v in p.vertices})
            at = {v: i for i, v in enumerate(ix)}
            co = co[ix]
            for p in sel:  # ekran 3 mm przed obudową, żeby nie migotał po kwantyzacji siatki
                if names[p.material_index] == 'screen':
                    for v in p.vertices:
                        co[at[v]] = np.array(ob.data.vertices[v].co) + np.array(p.normal) * .003
            whole = (co, [tuple(at[v] for v in p.vertices) for p in sel], [names[p.material_index] for p in sel], raw[ix])
            bm = bmesh.new()
            bm.from_mesh(ob.data)
            bmesh.ops.delete(bm, geom=[f for f in bm.faces if names[f.material_index] in ('phone', 'screen')], context='FACES')
            bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
            bm.to_mesh(ob.data)
            bm.free()
        w = head_weight(arrays(ob.data)[0], neck, skull)
        keep = ob.vertex_groups.new(name='keep')  # głowa traci trójkąty wolniej niż ubranie i dłonie
        for i in range(len(w)):
            keep.add([i], float(1 - .7 * w[i]), 'REPLACE')
        col.objects.link(ob)
        for lod, ratio in enumerate(LOD):
            mod = ob.modifiers.new('lod', 'DECIMATE')
            mod.ratio, mod.vertex_group, mod.vertex_group_factor = ratio, 'keep', 1.0
            dg = bpy.context.evaluated_depsgraph_get()
            me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
            ob.modifiers.remove(mod)
            close(me, names)
            co, raw = arrays(me)
            n = len(co)
            lib.setdefault((lod, ob.name.split('_', 1)[1].rsplit('_', 1)[0]), []).append(
                (ob.name.split('.')[0], np.vstack([co, np.reshape(whole[0], (-1, 3))]),
                 [tuple(p.vertices) for p in me.polygons] + [tuple(v + n for v in f) for f in whole[1]],
                 [names[p.material_index] for p in me.polygons] + whole[2], np.vstack([raw, whole[3]]), (neck, skull, ob['age'])))
        col.objects.unlink(ob)
    return lib


def place(blend, slots, col, material, seed=4):
    rnd = random.Random(seed)
    lib = load(blend, col)
    print('biblioteka', {k[1]: len(v) for k, v in lib.items() if k[0] == 0})
    body, screens, used, done, count = [], [], {}, [], {}
    for s in json.load(open(slots)):
        lod = level(s)
        near = [(math.hypot(s['x'] - q['x'], s['z'] - q['z']), q) for q in done]
        options = [(i, v) for i, p in enumerate(LIKE[s['pose']]) for v in lib.get((lod, p), [])]
        if s.get('kto'):
            options = [(0, v) for vs in lib.values() for v in vs if v[0].startswith(s['kto'])][lod:lod + 1]

        options = [o for o in options if o[1][0][:3] not in SKIP or lod == 3] or options

        def cost(o):  # ta sama sylwetka nigdy obok siebie, a dalej możliwie rzadko
            twins = [d for d, q in near if q['who'] == o[1][0]]
            return (sum(40 / (d + .3) ** 2 for d in twins if d < 6) + used.get(o[1][0], 0) + o[0] * 2.5, o[1][0])
        name, co, faces, mats, ao, (neck, skull, age) = min(options, key=cost)[1]
        if s['pose'] == 'judge':  # tabliczka z kartką, a nie świecący ekran
            mats = ['paper' if m == 'screen' else m for m in mats]
        beside = [q for d, q in near if d < 6 and q['who'] == name]
        mirror = s['side'] == 'R' if s.get('side') else (not beside[-1]['mirror'] if beside else rnd.random() < .5)
        if mirror:
            co, neck, skull = co * (-1, 1, 1), neck * (-1, 1, 1), skull * (-1, 1, 1)
            faces = [f[::-1] for f in faces]
        used[name] = used.get(name, 0) + 1
        close = [q for d, q in near if d < 1.7]
        calm = s['x'] > 2 and -7 < s['z'] < 1.5  # za flyerem w Swobodnej bez jasnych bluzek
        soft = -5.5 < s['x'] < .5 and s['z'] > 5.5
        behind = s['x'] > 11 and abs(s['z'] + 2.9) < 2.5
        for _ in range(60):
            top = pick(rnd, MUTED if behind else SOFT if soft else CLOTHES)
            if not (calm and top in BRIGHT) and not any(q['top'] == top for q in close):
                break
        for _ in range(20):
            hair = pick(rnd, GREY if age >= 45 else HAIR)
            if not (hair == SILVER and (s.get('koszulka') or top) in PALE) and not any(q['hair'] == hair and (d < 1.1 or q['who'] == name and d < 9) for d, q in near):
                break
        shoes = pick(rnd, SHOES)
        colors = {'skin': pick(rnd, SKIN), 'hair': hair, 'top': top, 'bottom': pick(rnd, MUTED_LOW if behind else TROUSERS), 'shoes': shoes, 'phone': '#141518', 'paper': '#d9d6cd', 'prop': pick(rnd, CUPS)}
        if 'panel' in mats:
            suit, panel, helmet = TEAMS[s.get('team', 0) % len(TEAMS)]
            colors.update(top=suit, bottom=suit, panel=panel, prop=helmet)
        if s['pose'] == 'judge' or s.get('mebel') == 'sedzia':
            colors.update(top='#b3262c')
            mats = ['collar' if m == 'top' and min(co[v][2] for v in f) > neck[2] - .035 else m for m, f in zip(mats, faces)]
        colors.update(collar='#34363c', sole='#1f1f23')
        if s.get('koszulka'):
            colors['top'] = s['koszulka']
        mats = ['sole' if m == 'shoes' and max(co[v][2] for v in f) < .036 else m for m, f in zip(mats, faces)]
        done.append(dict(x=s['x'], z=s['z'], who=name, mirror=mirror, top=colors['top'], hair=hair))
        count[s['pose']] = count.get(s['pose'], 0) + 1
        co = person(co, (neck, skull), s, rnd, rnd.uniform(.95, 1.07))
        k = rnd.uniform(.95, 1.05)
        yaw = s['yaw'] + rnd.uniform(-5, 5)
        # Blender z góry (z w górę, przód −Y) → układ three: (x, z, −y); przód −Y to +Z, czyli yaw 0
        p = np.stack([co[:, 0], co[:, 2], -co[:, 1]], -1) * k
        if s['pose'].startswith('sit_') and s['pose'] != 'sit_floor':
            # siedzisko dokładnie na wysokości mebla: skracamy lub wydłużamy tylko podudzia, stopy zostają na podłodze
            h, h0 = s['seatY'], SEAT * k
            shoe = .09
            y = p[:, 1]
            p[:, 1] = np.where(y > h0, y + h - h0, np.where(y < shoe, y, shoe + (y - shoe) * (h - shoe) / (h0 - shoe)))
        p = p @ geom.rot_y(yaw).T + (s['x'], s.get('y', 0), s['z'])
        # Wierzchołek na granicy materiałów dzielimy, żeby kolor się nie rozmywał.
        for target, want in ((body, lambda m: 'screen' not in m), (screens, lambda m: 'screen' in m)):
            index, pos, cols, fs, cloth, seen = {}, [], [], [], [], set()
            for f, m in zip(faces, mats):
                if not want(m) or len(set(f)) < 3 or (frozenset(f), m) in seen:  # upraszczanie zostawia podwójne trójkąty
                    continue
                seen.add((frozenset(f), m))
                out = []
                for v in f:
                    if (v, m) not in index:
                        index[(v, m)] = len(pos)
                        pos.append(p[v])
                        # ściągacze i rąbek ciemniejsze, żeby bluza nie była jednym kolorem
                        shade = 1.0 if m != 'top' else rnd_shade(co[v][2], k)
                        cols.append(geom.srgb(colors.get(m, '#7f93b8')) * shade * ao[v])
                        cloth.append(1.0 if m in ('top', 'bottom', 'panel', 'collar') else .8 if m == 'hair' else 0)
                    out.append(index[(v, m)])
                fs.append(tuple(out))
            if fs:
                sits = 'sit' in s['pose'] or 'floor' in s['pose']
                occ = tuple(s.get('occ') or (s['x'], s['z'], .45 if sits else .38, float(p[:, 1].max())))
                target.append((np.array(pos), np.array(cols), fs, np.array(cloth), np.tile(occ, (len(pos), 1))))
    print('widzów', len(done), 'pozy', count)
    print('sylwetki', dict(sorted(used.items())))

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
        loops = np.zeros(len(me.loops), int)
        me.loops.foreach_get('vertex_index', loops)
        zero = np.zeros((len(pos), 2))  # uv0 i uv1 puste, żeby dane znikania stały pod tym samym numerem co w sali
        for nm, uv in zip(('UVMap', 'light', 'occA', 'occB'), (zero, zero, *geom.occ_uv(np.vstack([q[4] for q in parts])))):
            me.uv_layers.new(name=nm).data.foreach_set('uv', uv[loops].astype(np.float32).ravel())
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
