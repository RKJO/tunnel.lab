"""Skyvan: siatka → GLB z drugim UV i wypalonym światłem popołudnia nad Podhalem (słońce i niebo z `sky.json`).

    python wypal.py KATALOG [próbki]        # wymaga wcześniej: python malowanie.py KATALOG/tex
Światło jest wypalone dla jednego kursu samolotu (`HEADING`), więc `samolot.js` musi mieć ten sam.
"""
import json
import math
import os
import sys
import time

import bpy
import numpy as np
from mathutils import Vector

import skyvan as S

OUT, SPP = sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 64
SKY = os.path.join(os.path.dirname(__file__), '../../public/sky/podhale')
HEADING = -100          # kąt kursu w układzie studia: 0 = +X, 90 = +Z (jak `at()` w CameraRig)
SIZE = int(os.environ.get('ROZMIAR', 2048))

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
sky = json.load(open(os.path.join(SKY, 'sky.json')))
model = S.build()


def image(name, data=False):
    im = bpy.data.images.load(os.path.join(OUT, 'tex', name))
    if data:
        im.colorspace_settings.name = 'Non-Color'
    return im


def material(name):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt, b = m.node_tree, m.node_tree.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value = .4
    if name in ('burty', 'platy', 'kabina'):
        t = nt.nodes.new('ShaderNodeTexImage')
        t.image = image(name + '.png')
        nt.links.new(t.outputs[0], b.inputs['Base Color'])
        nr, sep = nt.nodes.new('ShaderNodeTexImage'), nt.nodes.new('ShaderNodeSeparateColor')
        nr.image = image(name + '-nr.png', True)
        nt.links.new(nr.outputs[0], sep.inputs[0])
        nt.links.new(sep.outputs[2], b.inputs['Roughness'])
        # R, G → normalna; Z odtwarzamy, bo w B siedzi szorstkość
        z = nt.nodes.new('ShaderNodeCombineColor')
        z.inputs[2].default_value = 1
        nm = nt.nodes.new('ShaderNodeNormalMap')
        nm.uv_map = 'uv'
        for k in (0, 1):
            nt.links.new(sep.outputs[k], z.inputs[k])
        nt.links.new(z.outputs[0], nm.inputs['Color'])
        if '--podglad' in sys.argv:
            nt.links.new(nm.outputs[0], b.inputs['Normal'])
    elif name == 'szyba':
        b.inputs['Base Color'].default_value = (.012, .016, .02, 1)
        b.inputs['Roughness'].default_value = .06
    elif name == 'okno':
        b.inputs['Base Color'].default_value = (0, 0, 0, 1)
        b.inputs['Emission Color'].default_value = (.62, .78, 1, 1)
        b.inputs['Emission Strength'].default_value = 9
    elif name == 'smiglo':
        t = nt.nodes.new('ShaderNodeTexImage')
        t.image = image('smiglo.png')
        nt.links.new(t.outputs[0], b.inputs['Base Color'])
        nt.links.new(t.outputs[1], b.inputs['Alpha'])
    return m


mats, obs = {}, {}
for name, p in model.parts.items():
    me = bpy.data.meshes.new(name)
    # ruchome części stoją we własnym zerze, żeby kręciły się wokół osi śmigła
    side = {'L': 1, 'R': -1}.get(name[-1]) if name[:-2] in ('spinner', 'blades', 'dysk') else None
    o0 = (S.EDGE - S.PROP_S, side * S.ENG_Y, S.ENG_Z) if side else (0, 0, 0)
    me.from_pydata([(S.EDGE - s - o0[0], y - o0[1], z - o0[2]) for s, y, z in p['v']], [], p['f'])
    uv = me.uv_layers.new(name='uv')
    uv.data.foreach_set('uv', np.array([c for f in p['uv'] for c in f], np.float32).ravel())
    me.polygons.foreach_set('use_smooth', p['smooth'])
    if p['mat'] not in mats:
        mats[p['mat']] = material(p['mat'])
    me.materials.append(mats[p['mat']])
    ob = bpy.data.objects.new(name, me)
    ob.location = o0
    scene.collection.objects.link(ob)
    obs[name] = ob


def only(*names):
    bpy.ops.object.select_all(action='DESELECT')
    for n in names:
        obs[n].select_set(True)
    bpy.context.view_layer.objects.active = obs[names[0]]


# jedna bryła na materiał; ostre krawędzie z kąta, gładkie płaty bez kantów
STATIC = [n for n in obs if n[:-2] not in ('spinner', 'blades', 'dysk') and n not in ('glass', 'okno')]
only(*STATIC)
bpy.ops.object.join()
body = bpy.context.view_layer.objects.active
body.name = body.data.name = 'body'
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.mesh.remove_doubles(threshold=.0004)
bpy.ops.object.mode_set(mode='OBJECT')
bpy.ops.object.shade_smooth_by_angle(angle=math.radians(38))
light = body.data.uv_layers.new(name='light')
body.data.uv_layers.active = light
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=.0025, area_weight=.0, correct_aspect=False, scale_to_bounds=False)
bpy.ops.object.mode_set(mode='OBJECT')
print('ścianki', len(body.data.polygons), flush=True)

# Światło: ten sam kurs i to samo niebo, które widać w aplikacji
h = math.radians(HEADING)
phi = math.atan2(math.cos(h), math.sin(h))   # kurs w układzie świata Blendera (WORLD_YAW_DEG = 90)
c, s = math.cos(-phi), math.sin(-phi)
x, y, z = sky['sun'][0], -sky['sun'][2], sky['sun'][1]
sun = Vector((x * c - y * s, x * s + y * c, z))
peak = max(sky['sunIrradiance'])
L = bpy.data.lights.new('sun', 'SUN')
L.energy, L.color, L.angle = peak, [v / peak for v in sky['sunIrradiance']], math.radians(.6)
lo = bpy.data.objects.new('sun', L)
lo.rotation_euler = sun.to_track_quat('Z', 'Y').to_euler()
scene.collection.objects.link(lo)
w = bpy.data.worlds.new('w')
scene.world = w
w.use_nodes = True
nt = w.node_tree
env, mp, tc = (nt.nodes.new(k) for k in ('ShaderNodeTexEnvironment', 'ShaderNodeMapping', 'ShaderNodeTexCoord'))
env.image = bpy.data.images.load(os.path.join(SKY, 'sky-env.hdr'))
mp.inputs['Rotation'].default_value = (0, 0, phi)
nt.links.new(tc.outputs['Generated'], mp.inputs['Vector'])
nt.links.new(mp.outputs[0], env.inputs['Vector'])
# dół panoramy to sama mgła; słoneczne pola Podhala oddają więcej światła i bez nich spód i brama są czarne
sep, lo_mask, add = nt.nodes.new('ShaderNodeSeparateXYZ'), nt.nodes.new('ShaderNodeMath'), nt.nodes.new('ShaderNodeMix')
lo_mask.operation, lo_mask.inputs[1].default_value = 'LESS_THAN', 0
add.data_type, add.blend_type = 'RGBA', 'ADD'
nt.links.new(tc.outputs['Generated'], sep.inputs[0])
nt.links.new(sep.outputs[2], lo_mask.inputs[0])
nt.links.new(lo_mask.outputs[0], add.inputs['Factor'])
nt.links.new(env.outputs[0], add.inputs[6])
add.inputs[7].default_value = (4.6, 4.3, 3.7, 1)
nt.links.new(add.outputs[2], nt.nodes['Background'].inputs[0])
print('słońce w układzie samolotu', [round(v, 2) for v in sun], flush=True)

scene.render.engine = 'CYCLES'
cy = scene.cycles
cy.samples, cy.use_denoising, cy.max_bounces, cy.diffuse_bounces = SPP, True, 6, 5
for n, ob in obs.items():
    if n.startswith(('blades', 'dysk')) and n in bpy.data.objects:
        ob.hide_render = True

if '--podglad' in sys.argv:
    for n in ('dysk_L', 'dysk_R'):
        obs[n].hide_render = False
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c'))
    scene.collection.objects.link(cam)
    scene.camera = cam
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.exposure = sky['exposureEV']
    scene.render.resolution_x, scene.render.resolution_y = 1280, 800
    V = dict(front=((24, 15, 3.5), (.5, 0, 1), 32), air=((17, -12, 7), (.6, 0, 1), 32), rear=((-8.5, 3.6, 1.2), (0, 0, 1.0), 48),
             side=((.6, 34, 1.5), (.7, 0, 1.4), 22), below=((-13, 8, -11), (.5, 0, 1), 36), cab=((-5.0, .3, 1.3), (3, 0, .9), 45))
    for k in os.environ.get('UJECIA', ','.join(V)).split(','):
        pos, aim, f = V[k]
        cam.location, cam.data.angle = pos, math.radians(f)
        cam.rotation_euler = (Vector(aim) - Vector(pos)).to_track_quat('-Z', 'Y').to_euler()
        scene.render.filepath = os.path.join(OUT, f'b-{k}.png')
        bpy.ops.render.render(write_still=True)
    sys.exit()

if '--siatka' not in sys.argv:  # sama siatka: światło zostaje z poprzedniego wypału
    t = time.time()
    im = bpy.data.images.new('light', SIZE, SIZE, float_buffer=True, alpha=False)
    im.colorspace_settings.name = 'Non-Color'
    im.pixels.foreach_set(np.full(SIZE * SIZE * 4, -1, np.float32))
    for m in body.data.materials:
        n = m.node_tree.nodes.new('ShaderNodeTexImage')
        n.image = im
        m.node_tree.nodes.active = n
    only('hull_side') if 'hull_side' in bpy.data.objects else None
    bpy.ops.object.select_all(action='DESELECT')
    body.select_set(True)
    bpy.context.view_layer.objects.active = body
    light = body.data.uv_layers['light']
    body.data.uv_layers.active = light
    cy.use_denoising = False
    cy.seed = int(os.environ.get('ZIARNO', 0))
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, use_clear=False, margin=0, uv_layer='light')
    px = np.zeros(SIZE * SIZE * 4, np.float32)
    im.pixels.foreach_get(px)
    px = px.reshape(SIZE, SIZE, 4)[..., :3][::-1]
    mask = px[..., 0] >= 0
    np.savez_compressed(os.path.join(OUT, f'light-{cy.seed}.npz'), px=px, mask=mask)
    print('światło', SIZE, 'zapełnienie', round(float(mask.mean()), 2), 'p5/p50/p99', np.percentile(px[mask], (5, 50, 99)).round(2),
          round(time.time() - t), 's', flush=True)
body.data.uv_layers.active = body.data.uv_layers['uv']
# plik nie niesie materiałów, więc ich nazwy idą w nazwach obiektów
bpy.ops.object.select_all(action='DESELECT')
body.select_set(True)
bpy.context.view_layer.objects.active = body
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.separate(type='MATERIAL')
bpy.ops.object.mode_set(mode='OBJECT')
for ob in bpy.context.selected_objects:
    ob.name = ob.data.name = ob.data.materials[ob.data.polygons[0].material_index].name
bpy.ops.object.select_all(action='SELECT')
lo.select_set(False)
path = os.path.join(OUT, 'skyvan-raw.glb')
bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_yup=True, export_animations=False,
                          export_materials='PLACEHOLDER')
print('GOTOWE', path, os.path.getsize(path), flush=True)
