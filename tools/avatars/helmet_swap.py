"""Jeden kask dla wszystkich flyerów (właściciel 2026-10-09): Cookie G35 z lustrzaną szybką, skydiverzy z kamerą.

    blender -b --factory-startup -P tools/avatars/helmet_swap.py -- dawca.glb cel.glb wyjscie.glb [--cam] [--scale 0.86]
        [--shell black|white] [--front +x|-x|+y|-y]

Dawca to albo **sam kask** (GLB z Tripo ze zdjęcia produktu, bez szkieletu — dziś `g35.glb`), albo rigowana postać
(`flyer-skydiver.glb` z własnym kaskiem — pierwsza wersja). Skrypt:
1. sam kask: obraca go przodem do -Y (Tripo eksportuje przodem w +X), skaluje do szerokości kasku dawcy-skydivera
   (`HELMET_W` × `--scale` × wzrost celu) i stawia środkiem bryły tam, gdzie siedział tamten (`HELMET_C` nad stawem
   głowy); z `--cam` dokłada na szczyt kamerę-bryłę jak GoPro (62×45×33 mm). Postać: bierze z niej siatkę głowy
   (średnia waga kości `mixamorig:Head` ≥ 0,5), bez skóry; bez `--cam` spłaszcza jej kamerę do skorupy;
2. szybkę rozpoznaje po pasie twarzy — ściany skierowane do przodu, na wysokości 1,5–10,6 % wzrostu nad stawem
   głowy (u postaci też po jasnym kolorze tekstury) — i daje jej materiał `visor`: przydymione lustro (metal 1,
   szorstkość 0,06; odbicia otoczenia dokłada Flyer.jsx). Twarzy nie widać;
3. skorupa dostaje jeden matowy lakier `--shell` (cały czarny albo cały biały, bez pasów) z mapą normalnych dawcy,
   jeśli ją ma;
4. u celu usuwa jego głowę z kaskiem (te same wagi) — kurczy ją do środka nowego kasku, szyja zostaje ciągła —
   i przypina kask sztywno do kości Head. Cel = pliki SPRZED zamiany (`tripo_to_app.py`), nie z `public/models/`.
Wzrost jak w tripo_to_app.py: staw głowy = 0,871 wzrostu.
"""
import math
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

args = sys.argv[sys.argv.index('--') + 1:]
donor_path, target_path, dst = args[:3]
keep_cam = '--cam' in args
scale = float(args[args.index('--scale') + 1]) if '--scale' in args else 0.86
shell = args[args.index('--shell') + 1] if '--shell' in args else 'black'
# Którą osią sam kask z Tripo patrzy do przodu: postacie eksportuje przodem w +X, model ze zdjęcia produktu
# zależnie od ujęcia (G35 z widoku 3/4: +Y). Obrót wokół Z, który sprowadza przód do -Y.
FRONT = {'+x': -90, '-x': 90, '+y': 180, '-y': 0}
front = args[args.index('--front') + 1] if '--front' in args else '+x'
visor_kind = args[args.index('--visor') + 1] if '--visor' in args else 'smoke'

# Kask dawcy-skydivera (ściany Head ≥ 0,5 bez szyi) w jednostkach wzrostu — właściciel przyjął jego rozmiar
# (×0,86). Szerokość i środek bryły względem stawu głowy; sam kask z Tripo dopasowujemy do tych liczb.
HELMET_W = 0.1549
HELMET_C = Vector((0, -0.0144, 0.0981))
HELMET_TRIS = 16000


def load(path):
    """Rigowana postać: (szkielet, siatka). Sam kask: (None, siatka przodem do -Y)."""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    arm = next((o for o in new if o.type == 'ARMATURE'), None)
    if arm is not None:
        mesh = next(o for o in new if o.type == 'MESH' and o.parent == arm)
        for o in new:
            if o.type == 'MESH' and o is not mesh:
                bpy.data.objects.remove(o, do_unlink=True)  # sfera „Icosphere” importera
        return arm, mesh
    meshes = [o for o in new if o.type == 'MESH']
    rot = Matrix.Rotation(math.radians(FRONT[front]), 4, 'Z')  # przód → -Y
    for o in meshes:
        for v in o.data.vertices:
            v.co = rot @ (o.matrix_world @ v.co)
        o.parent = None
        o.matrix_world.identity()
    bpy.ops.object.select_all(action='DESELECT')
    for o in meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    if len(meshes) > 1:
        bpy.ops.object.join()
    for o in new:
        if o.type != 'MESH' and o.name in bpy.data.objects:
            bpy.data.objects.remove(o, do_unlink=True)
    h = meshes[0]
    # Tripo HD to ~2 mln trójkątów; postać ma 40 tys., kaskowi starczy HELMET_TRIS
    if len(h.data.polygons) > HELMET_TRIS:
        dec = h.modifiers.new('dec', 'DECIMATE')
        dec.ratio = HELMET_TRIS / len(h.data.polygons)
        bpy.ops.object.modifier_apply(modifier='dec')
    return None, h


def head_info(arm, mesh):
    hz = (arm.matrix_world @ arm.data.bones['mixamorig:Head'].head_local)
    floor = min((mesh.matrix_world @ v.co).z for v in mesh.data.vertices)
    return hz, (hz.z - floor) / 0.871


def head_weights(mesh):
    g = mesh.vertex_groups['mixamorig:Head'].index
    w = np.zeros(len(mesh.data.vertices))
    for v in mesh.data.vertices:
        for vg in v.groups:
            if vg.group == g:
                w[v.index] = vg.weight
    return w


def head_faces(mesh, w):
    return [p.index for p in mesh.data.polygons if w[list(p.vertices)].mean() >= 0.5]


# Szybka (`--visor`): mirror = pierwsze lustro (metal 1, szorstkość 0,06 — na gładkiej bryle wciąż ostre smugi);
# smoke = ciemne lustro jak okulary przeciwsłoneczne (metal 0,8 z przyciemnieniem); tint = przyciemniany poliwęglan
# (ciemny dielektryk + przezroczysty lakier, w three.js clearcoat); milk = mleczna, matowiona szyba.
VISOR = {
    'mirror': {'color': (0.13, 0.15, 0.18), 'metal': 1.0, 'rough': 0.06},
    'smoke': {'color': (0.05, 0.055, 0.065), 'metal': 0.8, 'rough': 0.14},
    'tint': {'color': (0.012, 0.013, 0.016), 'metal': 0.0, 'rough': 0.3, 'coat': 1.0, 'coat_rough': 0.04},
    'milk': {'color': (0.14, 0.15, 0.17), 'metal': 0.0, 'rough': 0.5, 'coat': 0.4, 'coat_rough': 0.12},
}


def visor_material():
    v = VISOR[visor_kind]
    m = bpy.data.materials.new('visor')
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = (*v['color'], 1)
    b.inputs['Metallic'].default_value = v['metal']
    b.inputs['Roughness'].default_value = v['rough']
    if 'coat' in v:
        b.inputs['Coat Weight'].default_value = v['coat']
        b.inputs['Coat Roughness'].default_value = v['coat_rough']
    return m


def fabric_material(name, color):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Roughness'].default_value = 0.85
    return m


SHELL = {'black': (0.012, 0.012, 0.014, 1), 'white': (0.86, 0.86, 0.85, 1)}


def shell_material(normal_img):
    """Skorupa kasku w jednym kolorze (właściciel: cały czarny albo cały biały, bez pasów): matowy lakier jak
    Cookie G35, rzeźba (wloty, zawiasy) z mapy normalnych dawcy, gdy jest. Szybka zostaje lustrem."""
    m = bpy.data.materials.new(f'helmet-{shell}')
    m.use_nodes = True
    nt = m.node_tree
    b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = SHELL[shell]
    b.inputs['Roughness'].default_value = 0.5
    b.inputs['Metallic'].default_value = 0.0
    if normal_img is not None:
        tex = nt.nodes.new('ShaderNodeTexImage')
        tex.image = normal_img
        tex.image.colorspace_settings.name = 'Non-Color'
        nm = nt.nodes.new('ShaderNodeNormalMap')
        nt.links.new(tex.outputs['Color'], nm.inputs['Color'])
        nt.links.new(nm.outputs['Normal'], b.inputs['Normal'])
    return m


def paint_shell(mesh, faces, normal_img):
    mesh.data.materials.append(shell_material(normal_img))
    idx = len(mesh.data.materials) - 1
    for i in faces:
        mesh.data.polygons[i].material_index = idx
    return len(faces)


def head_center(head, stature):
    return head + Vector((0, 0, 0.07 * stature))


def in_window(p, c, az=78, el=(-42, 24)):
    """Czy punkt leży w okienku szybki: kąt w poziomie od przodu (-Y) i wysokość kątowa względem środka głowy."""
    d = p - c
    a = math.degrees(math.atan2(d.x, -d.y))
    h = math.degrees(math.atan2(d.z, math.hypot(d.x, d.y)))
    return abs(a) <= az and el[0] <= h <= el[1]


def skin_sampler(mesh):
    """Kolor tekstury pod środkiem ściany -> czy to skóra (twarz pod szybką). Bez tekstury: nic nie jest skórą."""
    img = next((i for i in bpy.data.images if i.name.lower().startswith('color') and i.users), None)
    if img is None or mesh.data.uv_layers.active is None:
        return lambda p, lum=0, warm=0: False
    W, H = img.size
    px = np.empty(W * H * 4, np.float32)
    img.pixels.foreach_get(px)
    px = px.reshape(H, W, 4)
    uv = mesh.data.uv_layers.active.data

    def skin(p, lum=0.28, warm=0.03):
        u = np.mean([uv[k].uv for k in p.loop_indices], axis=0)
        col = px[min(H - 1, int(u[1] * H)), min(W - 1, int(u[0] * W)), :3]
        return col.mean() > lum and col[0] - col[2] > warm
    return skin


def mark_visor(mesh, faces, c, el=(-42, 24), use_skin=True):
    """Ściany szybki -> materiał `visor`: zewnętrzna powłoka w okienku plus (u postaci) skóra przy jego bokach
    (szybka zachodzi aż pod zawias). Sam kask bez tekstury: tylko okienko — inaczej próbkowałby teksturę CELU
    po własnych UV i łapał losowe ściany. Zwraca ich liczbę."""
    polys = mesh.data.polygons
    skin = skin_sampler(mesh) if use_skin else (lambda p, lum=0, warm=0: False)
    r = np.array([(polys[i].center - c).length for i in faces])
    outer = 0.65 * np.median(r)
    visor = [i for i, ri in zip(faces, r)
             if (ri > outer and in_window(polys[i].center, c, el=el))
             or (in_window(polys[i].center, c, az=100, el=(-45, 28)) and skin(polys[i], 0.22, 0.02))]
    mesh.data.materials.append(visor_material())
    idx = len(mesh.data.materials) - 1
    for i in visor:
        polys[i].material_index = idx
    return len(visor)


def drop_skin(mesh, faces, c):
    """Skóra dawcy poza szybką (szyja, wnętrze kasku) — po przeszczepie widać by ją pod kaskiem."""
    polys = mesh.data.polygons
    skin = skin_sampler(mesh)
    return [i for i in faces if not in_window(polys[i].center, c, az=100, el=(-45, 28)) and skin(polys[i])]


def flatten_camera(mesh, verts, head_z):
    """Kamera na szczycie (przekrój < 45 % szerokości kasku) — rzut na kulę dopasowaną do kopuły pod nią."""
    co = np.array([mesh.data.vertices[i].co[:] for i in verts])
    zs = np.arange(co[:, 2].max(), head_z, -0.002)
    width = [np.ptp(co[np.abs(co[:, 2] - z) < 0.002, 0]) if np.any(np.abs(co[:, 2] - z) < 0.002) else 0 for z in zs]
    wmax = max(width)
    cut = next(z for z, wd in zip(zs, width) if wd > 0.45 * wmax)
    dome = co[(co[:, 2] <= cut) & (co[:, 2] > cut - 0.04)]
    A = np.c_[2 * dome, np.ones(len(dome))]
    sol, *_ = np.linalg.lstsq(A, (dome ** 2).sum(1), rcond=None)
    center, radius = sol[:3], math.sqrt(sol[3] + (sol[:3] ** 2).sum())
    n = 0
    for i, cc in zip(verts, co):
        if cc[2] > cut:
            d = cc - center
            mesh.data.vertices[i].co = Vector(center + d / np.linalg.norm(d) * radius * 0.99)
            n += 1
    return cut, n


def add_camera(helmet, k):
    """Kamera skydivera jako bryła na szczycie kasku: zaokrąglony prostopadłościan jak GoPro (62×45×33 mm przy
    1,8 m), obiektywem do przodu, lekko wtopiony w kopułę."""
    co = np.array([v.co[:] for v in helmet.data.vertices])
    lo, hi = co.min(0), co.max(0)
    size = Vector((0.034, 0.025, 0.018)) * k
    bpy.ops.mesh.primitive_cube_add(size=1, location=((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2 - 0.012 * k,
                                                      hi[2] + size.z / 2 - 0.004 * k))
    cam = bpy.context.active_object
    cam.scale = size
    bpy.ops.object.transform_apply(scale=True)
    bev = cam.modifiers.new('bevel', 'BEVEL')
    bev.width, bev.segments = 0.004 * k, 3
    bpy.ops.object.modifier_apply(modifier='bevel')
    bpy.ops.object.select_all(action='DESELECT')
    cam.select_set(True)
    helmet.select_set(True)
    bpy.context.view_layer.objects.active = helmet
    bpy.ops.object.join()


def trim_spikes(helmet, sectors=24):
    """Dół kasku z Tripo ma zwisające „sople” (cienkie trójkąty ze zdecymowanej błony otworu, do 4 cm pod krawędzią).
    Krawędź = 3. percentyl wysokości wierzchołków w sektorze azymutu (wygładzony po okręgu); wszystko niżej wraca
    na nią — bez dziur w siatce. Zwraca liczbę dociągniętych wierzchołków."""
    co = np.array([v.co[:] for v in helmet.data.vertices])
    cx, cy = co[:, 0].mean(), co[:, 1].mean()
    az = np.arctan2(co[:, 0] - cx, -(co[:, 1] - cy))
    sec = ((az + math.pi) / (2 * math.pi) * sectors).astype(int) % sectors
    rim = np.array([np.percentile(co[sec == i, 2], 3) for i in range(sectors)])
    rim = (np.roll(rim, 1) + rim + np.roll(rim, -1)) / 3
    t = (az + math.pi) / (2 * math.pi) * sectors - 0.5  # interpolacja liniowa między środkami sektorów
    i0 = np.floor(t).astype(int)
    f = t - i0
    lim = rim[i0 % sectors] * (1 - f) + rim[(i0 + 1) % sectors] * f
    low = np.where(co[:, 2] < lim)[0]
    for i in low:
        helmet.data.vertices[i].co.z = float(lim[i])
    return len(low)


def smooth_visor(helmet, c, k, az=76, el=(-21, 25), n=(48, 24), p=4.0, gap=0.0025, skirt=0.006, smooth=14):
    """Szybka jako osobna, gładka bryła (właściciel 2026-10-09: ząbkowana krawędź i rozbłyski na szybce z wybranych
    ścian skorupy). Siatka kątowa (azymut od przodu -Y, wysokość nad środkiem głowy `c`) w kształcie zaokrąglonego
    prostokąta (superelipsa stopnia `p`), promień = rzut promienia z zewnątrz na skorupę, wygładzony na siatce
    (idzie za krzywizną skorupy, bez grudek z Tripo), `gap` nad skorupą; rant wchodzi `skirt` w skorupę, żeby przy
    krawędzi nie było szczeliny. Skorupa wystająca pod szybką jest dociskana do środka. Wymiary × k (wzrost)."""
    from mathutils.bvhtree import BVHTree
    bm = bmesh.new()
    bm.from_mesh(helmet.data)
    bvh = BVHTree.FromBMesh(bm)
    bm.free()
    em, eh = (el[0] + el[1]) / 2, (el[1] - el[0]) / 2

    def direction(a, h):
        a, h = math.radians(a), math.radians(h)
        return Vector((math.sin(a) * math.cos(h), -math.cos(a) * math.cos(h), math.sin(h)))

    # punkty siatki: kwadrat [-1,1]² zmapowany gładko na superelipsę (x = u·(1 − |v|^p/2)^(1/p) i symetrycznie —
    # brzeg trafia dokładnie w zaokrąglony prostokąt, a wnętrze nie ma załamań na przekątnych)
    us, vs = np.linspace(-1, 1, n[0] + 1), np.linspace(-1, 1, n[1] + 1)
    pts = np.array([(u * (1 - abs(v) ** p / 2) ** (1 / p), v * (1 - abs(u) ** p / 2) ** (1 / p)) for v in vs for u in us])
    hits = []
    for x, y in pts:
        d = direction(x * az, em + y * eh)
        loc, *_ = bvh.ray_cast(c + d * 0.5, -d)  # z zewnątrz do środka: pierwsze trafienie = zewnętrzna powłoka
        hits.append((loc - c).length if loc is not None else np.nan)
    nu, nv = n[0] + 1, n[1] + 1
    hits = np.array(hits).reshape(nv, nu)
    hits = np.where(np.isnan(hits), np.nanmedian(hits), hits)
    # wygładzenie promieni na siatce (filtr 3×3, ~9° kątowo): szybka idzie za krzywizną skorupy, bez jej grudek
    sm = hits.copy()
    for _ in range(smooth):
        q = np.pad(sm, 1, mode='edge')
        sm = sum(q[1 + dj:nv + 1 + dj, 1 + di:nu + 1 + di] for dj in (-1, 0, 1) for di in (-1, 0, 1)) / 9
    lift = min(max(0.0, np.percentile(hits - sm, 90)), 0.003 * k)  # grudki nie przebijają szybki; resztę dociśniemy
    rv = sm + lift + gap * k

    r = rv.ravel()
    bm = bmesh.new()
    verts = [bm.verts.new(c + direction(x * az, em + y * eh) * ri) for (x, y), ri in zip(pts, r)]
    for j in range(nv - 1):
        for i in range(nu - 1):
            a0 = j * nu + i
            bm.faces.new((verts[a0], verts[a0 + 1], verts[a0 + nu + 1], verts[a0 + nu]))
    shield = BVHTree.FromBMesh(bm)  # sama tafla, bez rantu — do docisku skorupy niżej
    # rant: obwód siatki wciągnięty w skorupę
    ring = [j * nu + i for j, i in ([(0, i) for i in range(nu)] + [(j, nu - 1) for j in range(1, nv)]
                                   + [(nv - 1, i) for i in range(nu - 2, -1, -1)] + [(j, 0) for j in range(nv - 2, 0, -1)])]
    inner = [bm.verts.new(c + (verts[i].co - c).normalized() * (r[i] - (gap + skirt) * k)) for i in ring]
    rim = [bm.faces.new((verts[ring[t]], verts[ring[t - 1]], inner[t - 1], inner[t])) for t in range(len(ring))]
    bm.normal_update()
    bm.faces.ensure_lookup_table()
    mid = bm.faces[(nv // 2) * (nu - 1) + (nu - 1) // 2]
    if mid.normal.dot(mid.calc_center_median() - c) < 0:
        bmesh.ops.reverse_faces(bm, faces=list(bm.faces))
    # skorupa pod szybką: wszystko, co wystaje ponad (szybka − 1 mm) na promieniu ze środka głowy, wraca pod nią
    pressed = 0
    for vert in helmet.data.vertices:
        d = vert.co - c
        _, _, _, t = shield.ray_cast(c, d.normalized())
        if t is not None and d.length > t - 0.001 * k:
            vert.co = c + d.normalized() * (t - 0.001 * k)
            pressed += 1
    me = bpy.data.meshes.new('visor')
    bm.to_mesh(me)
    bm.free()
    for poly in me.polygons:
        poly.use_smooth = True
    me.materials.append(visor_material())
    me.materials.append(next(m for m in helmet.data.materials if m and m.name.startswith('helmet-')))  # rant jak skorupa
    for poly in me.polygons[len(me.polygons) - len(rim):]:
        poly.material_index = 1
    obj = bpy.data.objects.new('visor', me)
    bpy.context.scene.collection.objects.link(obj)
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    helmet.select_set(True)
    bpy.context.view_layer.objects.active = helmet
    bpy.ops.object.join()
    return len(me.polygons) - len(rim), pressed


def balaclava(mesh, neck_z):
    """Szyja pod kaskiem w ciemnej kominiarce (właściciel 2026-10-09: twarzy nie trzeba pokazywać; z tyłu między
    kaskiem a kołnierzem prześwitywała różowa skóra): ściany z wagą Neck+Head ≥ 0,5 nad nasadą szyi dostają
    ciemną tkaninę."""
    w = np.zeros(len(mesh.data.vertices))
    for name in ('mixamorig:Neck', 'mixamorig:Head'):
        g = mesh.vertex_groups.get(name)
        if g is None:
            continue
        for v in mesh.data.vertices:
            for vg in v.groups:
                if vg.group == g.index:
                    w[v.index] += vg.weight
    mesh.data.materials.append(fabric_material('balaclava', (0.018, 0.018, 0.02)))
    idx = len(mesh.data.materials) - 1
    n = 0
    for poly in mesh.data.polygons:
        # tylko nad nasadą szyi — niżej wagi szyi sięgają w kołnierz i klatkę (czerwony kombinezon dostawał łaty)
        if w[list(poly.vertices)].mean() >= 0.5 and poly.center.z >= neck_z:
            poly.material_index = idx
            n += 1
    return n


bpy.ops.wm.read_factory_settings(use_empty=True)
d_arm, d_mesh = load(donor_path)
d_normal = next((i for i in bpy.data.images if i.name.lower().startswith('normal')), None)
same = d_arm is not None and bpy.path.basename(donor_path) == bpy.path.basename(target_path)

if same:
    d_head, d_stat = head_info(d_arm, d_mesh)
    d_c = head_center(d_head, d_stat)
    hf = head_faces(d_mesh, head_weights(d_mesh))
    n = mark_visor(d_mesh, hf, d_c)
    visor_idx = len(d_mesh.data.materials) - 1
    skin = set(drop_skin(d_mesh, hf, d_c))
    ns = paint_shell(d_mesh, [i for i in hf if i not in skin and d_mesh.data.polygons[i].material_index != visor_idx], d_normal)
    out_arm, out_mesh = d_arm, d_mesh
    print(f'HELMET {dst}: dawca = cel, szybka {n} ścian, skorupa {shell} {ns} ścian')
else:
    t_arm, t_mesh = load(target_path)
    t_head, t_stat = head_info(t_arm, t_mesh)
    t_c = head_center(t_head, t_stat)
    cam = ''
    if d_arm is None:
        # sam kask: szerokość i miejsce jak kask dawcy-skydivera po --scale
        helmet = d_mesh
        helmet.name = 'helmet'
        k = scale * t_stat
        co = np.array([v.co[:] for v in helmet.data.vertices])
        lo, hi = co.min(0), co.max(0)
        s = HELMET_W * k / (hi[0] - lo[0])
        c0 = Vector((lo + hi) / 2)
        for v in helmet.data.vertices:
            v.co = t_head + HELMET_C * k + (v.co - c0) * s
        # Skorupa: lekkie wygładzenie grudek z Tripo (objętość zostaje) i gładkie cieniowanie — fasety zdecymowanej
        # siatki łapały światło jak iskry. Przed kamerą, żeby nie zaokrąglić jej krawędzi.
        bpy.ops.object.select_all(action='DESELECT')
        bpy.context.view_layer.objects.active = helmet
        helmet.select_set(True)
        sm = helmet.modifiers.new('smooth', 'LAPLACIANSMOOTH')
        sm.lambda_factor, sm.iterations, sm.use_volume_preserve = 0.6, 3, True
        bpy.ops.object.modifier_apply(modifier='smooth')
        spikes = trim_spikes(helmet)
        for poly in helmet.data.polygons:
            poly.use_smooth = True
        if keep_cam:
            add_camera(helmet, k)
            cam = ', kamera GoPro na szczycie'
        paint_shell(helmet, [p.index for p in helmet.data.polygons], d_normal)
        # Szybka G35 jako osobna gładka bryła nad szczęką (właściciel: „dół kasku biały” — lustro do brody odbijało
        # jasne studio; potem: ząbkowana krawędź i rozbłyski) — od −21° w dół zostaje matowa skorupa.
        n_visor, pressed = smooth_visor(helmet, t_c, k)
        how = f'kask G35 ×{s:.3f}, szybka gładka ({visor_kind}, docisk {pressed} wierzchołków skorupy), sople {spikes}'
    else:
        # kask z głowy rigowanego dawcy jako osobny obiekt
        d_head, d_stat = head_info(d_arm, d_mesh)
        bpy.ops.object.select_all(action='DESELECT')
        bpy.context.view_layer.objects.active = d_mesh
        d_mesh.select_set(True)
        d_c = head_center(d_head, d_stat)
        hf = head_faces(d_mesh, head_weights(d_mesh))
        keep = set(hf) - set(drop_skin(d_mesh, hf, d_c))  # przed trybem edycji: tam dane UV są puste
        bpy.ops.object.mode_set(mode='EDIT')
        bm = bmesh.from_edit_mesh(d_mesh.data)
        bm.faces.ensure_lookup_table()
        for f in bm.faces:
            f.select_set(f.index in keep)
        bmesh.update_edit_mesh(d_mesh.data)
        bpy.ops.mesh.separate(type='SELECTED')
        bpy.ops.object.mode_set(mode='OBJECT')
        helmet = next(o for o in bpy.context.selected_objects if o is not d_mesh)
        helmet.name = 'helmet'
        n_visor = mark_visor(helmet, [p.index for p in helmet.data.polygons], d_c)
        visor_idx = len(helmet.data.materials) - 1
        paint_shell(helmet, [p.index for p in helmet.data.polygons if p.material_index != visor_idx], d_normal)
        if not keep_cam:
            cut, n = flatten_camera(helmet, range(len(helmet.data.vertices)), d_head.z)
            cam = f', kamera spłaszczona ({n} wierzchołków ponad {cut:.3f})'
        # kask na staw głowy celu, skala: rozmiar z aplikacji × stosunek wzrostu
        k = scale * t_stat / d_stat
        for v in helmet.data.vertices:
            v.co = t_head + (helmet.matrix_world @ v.co - d_head) * k
        for o in (d_mesh, d_arm):
            bpy.data.objects.remove(o, do_unlink=True)
        how = f'kask dawcy ×{k:.3f}'

    # głowa celu (z jej kaskiem) ściśnięta w poziomie do walca szyi (waga Head = siła): pod kaskiem widać
    # przedłużenie szyi, nie brodę ani drzazgi skurczonej twarzy; szyja zostaje ciągła
    t_w = head_weights(t_mesh)
    neck = t_arm.matrix_world @ t_arm.data.bones['mixamorig:Neck'].head_local
    g = t_mesh.vertex_groups['mixamorig:Neck'].index
    nw = np.array([next((vg.weight for vg in v.groups if vg.group == g), 0.0) for v in t_mesh.data.vertices])
    pick = np.where(nw >= 0.5)[0] if (nw >= 0.5).sum() >= 50 else np.argsort(nw)[-200:]  # skydiver: szyja w kasku Tripo
    ring = [math.hypot(t_mesh.data.vertices[i].co.x - neck.x, t_mesh.data.vertices[i].co.y - neck.y) for i in pick]
    r_neck = 1.1 * float(np.percentile(ring, 85))  # pełna szyja, nie „łodyżka” pod kaskiem
    for v in t_mesh.data.vertices:
        w = t_w[v.index]
        if w > 0:
            dx, dy = v.co.x - neck.x, v.co.y - neck.y
            rh = math.hypot(dx, dy)
            if rh > r_neck:
                f = (r_neck + (rh - r_neck) * (1 - w)) / rh
                v.co.x, v.co.y = neck.x + dx * f, neck.y + dy * f
    cam += f', kominiarka {balaclava(t_mesh, neck.z)} ścian'
    drop = [p for p in t_mesh.data.polygons if t_w[list(p.vertices)].mean() >= 0.5]

    # sztywno na kości Head
    helmet.parent = None
    helmet.matrix_world.identity()
    helmet.vertex_groups.clear()
    vg = helmet.vertex_groups.new(name='mixamorig:Head')
    vg.add(list(range(len(helmet.data.vertices))), 1.0, 'REPLACE')
    for m in list(helmet.modifiers):
        helmet.modifiers.remove(m)
    bpy.ops.object.select_all(action='DESELECT')
    helmet.select_set(True)
    t_mesh.select_set(True)
    bpy.context.view_layer.objects.active = t_mesh
    bpy.ops.object.join()
    out_arm, out_mesh = t_arm, t_mesh
    print(f'HELMET {dst}: zmniejszono {len(drop)} ścian głowy celu do środka kasku, {how}, szybka {n_visor} ścian, skorupa {shell}{cam}')

bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', export_image_format='JPEG', export_jpeg_quality=86,
                          export_skins=True, export_animations=False, export_draco_mesh_compression_enable=False)
