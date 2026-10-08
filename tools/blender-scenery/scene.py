"""Porównanie C: Podhale z prawdziwego DEM + Sentinel-2, niebo fizyczne, chmury wolumetryczne, flyer xbot.
blender --background --python scene.py -- [--preview] [--out plik.png] [--exposure -6.5] [--pose-check]
"""
import bpy, json, math, os, sys, time
import numpy as np
from mathutils import Matrix, Vector, Euler
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from clouds import cloud_material

HERE = os.path.dirname(os.path.abspath(__file__))  # dane (dem/, terrain.npy, sat.jpg, ortho.jpg, rendery) leżą obok skryptów, nie w git
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
def arg(name, default=None):
    return argv[argv.index(name) + 1] if name in argv else default
PREVIEW = '--preview' in argv
SAMPLES = int(arg('--samples', 16 if PREVIEW else 128))
POSE_CHECK = '--pose-check' in argv
OUT = os.path.join(HERE, arg('--out', 'c_podhale.png'))
EXPOSURE = float(arg('--exposure', -5.2))
SUN_ELEV = math.radians(float(arg('--sun-elev', 38)))
SUN_ROT = math.radians(float(arg('--sun-rot', 290)))
TILT = math.radians(float(arg('--tilt', -6)))
FOCAL = float(arg('--focal', 35))
RES = tuple(int(v) for v in arg('--res', '640x360' if PREVIEW else '1920x1080').split('x'))

meta = json.load(open(os.path.join(HERE, 'meta.json')))
LAT_C, LON_C = 49.4625, 20.0375  # lotnisko Nowy Targ (EPNT)
M_LAT = 111320.0
M_LON = 111320.0 * math.cos(math.radians(LAT_C))
AIRPORT_ALT = 630.0
FLYER_ALT = AIRPORT_ALT + float(arg('--agl', 1800))
HAZE_KM = float(arg('--haze-km', 28))
FLYER_XY = (0.0, -float(arg('--south-km', 10)) * 1000.0)  # na południe od lotniska, bliżej Tatr

s = bpy.context.scene
for o in list(s.objects): bpy.data.objects.remove(o)
ENGINE = arg('--engine', 'cycles')
if ENGINE == 'eevee':
    s.render.engine = 'BLENDER_EEVEE_NEXT' if 'BLENDER_EEVEE_NEXT' in [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items] else 'BLENDER_EEVEE'
    s.eevee.taa_render_samples = SAMPLES if '--samples' in argv else 32
    s.eevee.volumetric_start = 1.0; s.eevee.volumetric_end = 15000.0; s.eevee.volumetric_tile_size = '2'; s.eevee.volumetric_samples = 256
    s.eevee.use_volumetric_shadows = True
else:
    s.render.engine = 'CYCLES'
s.cycles.device = 'CPU'
s.cycles.samples = SAMPLES
s.cycles.use_denoising = True
s.cycles.volume_bounces = int(arg('--vbounces', 8))
s.cycles.max_bounces = 12
s.cycles.volume_step_rate = float(arg('--vstep', 1.5))
s.render.resolution_x, s.render.resolution_y = RES
s.render.resolution_percentage = 100
s.view_settings.view_transform = 'AgX'
s.view_settings.look = 'AgX - Medium High Contrast'
s.view_settings.exposure = EXPOSURE
s.render.film_transparent = False

# ---------- Niebo ----------
w = bpy.data.worlds.new('W'); s.world = w; w.use_nodes = True
nt = w.node_tree; nt.nodes.clear()
sky = nt.nodes.new('ShaderNodeTexSky'); sky.sky_type = 'MULTIPLE_SCATTERING'
sky.sun_elevation = SUN_ELEV; sky.sun_rotation = SUN_ROT; sky.altitude = FLYER_ALT
sky.air_density = 1.0; sky.aerosol_density = 1.5; sky.ozone_density = 1.0
bg = nt.nodes.new('ShaderNodeBackground'); out = nt.nodes.new('ShaderNodeOutputWorld')
nt.links.new(sky.outputs[0], bg.inputs[0]); nt.links.new(bg.outputs[0], out.inputs[0])

# ---------- Teren ----------
def build_terrain():
    h = np.load(os.path.join(HERE, 'terrain.npy'))
    rows, cols = h.shape
    lats = np.linspace(meta['lat1'], meta['lat0'], rows)
    lons = np.linspace(meta['lon0'], meta['lon1'], cols)
    X = (lons[None, :] - LON_C) * M_LON
    Y = (lats[:, None] - LAT_C) * M_LAT
    X = np.broadcast_to(X, h.shape); Y = np.broadcast_to(Y, h.shape)
    verts = np.stack([X, Y, h], axis=-1).reshape(-1, 3).astype(np.float32)
    # quady: (r,c),(r+1,c),(r+1,c+1),(r,c+1) — w kolejności przeciwnej do wskazówek patrząc z góry
    r = np.arange(rows - 1)[:, None]; c = np.arange(cols - 1)[None, :]
    i0 = r * cols + c
    faces = np.stack([i0, i0 + cols, i0 + cols + 1, i0 + 1], axis=-1).reshape(-1, 4).astype(np.int32)
    me = bpy.data.meshes.new('Terrain')
    me.vertices.add(len(verts)); me.vertices.foreach_set('co', verts.ravel())
    nf = len(faces)
    me.loops.add(nf * 4); me.loops.foreach_set('vertex_index', faces.ravel())
    me.polygons.add(nf)
    me.polygons.foreach_set('loop_start', np.arange(0, nf * 4, 4, dtype=np.int32))
    me.polygons.foreach_set('loop_total', np.full(nf, 4, dtype=np.int32))
    uv = me.uv_layers.new(name='UV')
    u = (faces % cols) / (cols - 1); v = 1.0 - (faces // cols) / (rows - 1)
    uv.data.foreach_set('uv', np.stack([u, v], axis=-1).reshape(-1).astype(np.float32))
    me.update(calc_edges=True); me.validate()
    me.polygons.foreach_set('use_smooth', np.ones(nf, dtype=bool))
    ob = bpy.data.objects.new('Terrain', me); s.collection.objects.link(ob)
    m = bpy.data.materials.new('TerrainMat'); m.use_nodes = True
    t = m.node_tree; bsdf = t.nodes['Principled BSDF']
    img = t.nodes.new('ShaderNodeTexImage'); img.image = bpy.data.images.load(os.path.join(HERE, 'sat.jpg'))
    color = img.outputs['Color']
    opath = os.path.join(HERE, 'ortho.jpg')
    if os.path.exists(opath):
        om = json.load(open(os.path.join(HERE, 'ortho.json')))
        u0 = (om['lon0'] - meta['lon0']) / (meta['lon1'] - meta['lon0']); u1 = (om['lon1'] - meta['lon0']) / (meta['lon1'] - meta['lon0'])
        v0 = (om['lat0'] - meta['lat0']) / (meta['lat1'] - meta['lat0']); v1 = (om['lat1'] - meta['lat0']) / (meta['lat1'] - meta['lat0'])
        uvn = t.nodes.new('ShaderNodeUVMap'); uvn.uv_map = 'UV'
        mp = t.nodes.new('ShaderNodeMapping'); mp.vector_type = 'POINT'
        mp.inputs['Location'].default_value = (-u0 / (u1 - u0), -v0 / (v1 - v0), 0); mp.inputs['Scale'].default_value = (1 / (u1 - u0), 1 / (v1 - v0), 1)
        t.links.new(uvn.outputs['UV'], mp.inputs['Vector'])
        oimg = t.nodes.new('ShaderNodeTexImage'); oimg.image = bpy.data.images.load(opath); oimg.extension = 'CLIP'
        t.links.new(mp.outputs[0], oimg.inputs['Vector'])
        sp = t.nodes.new('ShaderNodeSeparateXYZ'); t.links.new(mp.outputs[0], sp.inputs[0])
        def edge(v, a, b):
            n = t.nodes.new('ShaderNodeMapRange'); n.interpolation_type = 'SMOOTHSTEP'; n.inputs['From Min'].default_value = a; n.inputs['From Max'].default_value = b
            t.links.new(v, n.inputs['Value']); return n.outputs[0]
        mk = t.nodes.new('ShaderNodeMath'); mk.operation = 'MULTIPLY'; t.links.new(edge(sp.outputs['X'], 0, 0.06), mk.inputs[0]); t.links.new(edge(sp.outputs['X'], 1, 0.94), mk.inputs[1])
        mk2 = t.nodes.new('ShaderNodeMath'); mk2.operation = 'MULTIPLY'; t.links.new(edge(sp.outputs['Y'], 0, 0.06), mk2.inputs[0]); t.links.new(edge(sp.outputs['Y'], 1, 0.94), mk2.inputs[1])
        mask = t.nodes.new('ShaderNodeMath'); mask.operation = 'MULTIPLY'; t.links.new(mk.outputs[0], mask.inputs[0]); t.links.new(mk2.outputs[0], mask.inputs[1])
        mix = t.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'
        t.links.new(mask.outputs[0], mix.inputs['Factor']); t.links.new(color, mix.inputs[6]); t.links.new(oimg.outputs['Color'], mix.inputs[7])
        color = mix.outputs[2]
    t.links.new(color, bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = 1.0
    # perspektywa powietrzna: z odległością teren przechodzi w kolor nieba przy horyzoncie (w tym azymucie)
    out_node = t.nodes['Material Output']
    geo = t.nodes.new('ShaderNodeNewGeometry'); camd = t.nodes.new('ShaderNodeCameraData')
    vec = t.nodes.new('ShaderNodeVectorMath'); vec.operation = 'MULTIPLY'; vec.inputs[1].default_value = (-1, -1, 0)
    t.links.new(geo.outputs['Incoming'], vec.inputs[0])
    hz = t.nodes.new('ShaderNodeVectorMath'); hz.operation = 'ADD'; hz.inputs[1].default_value = (0, 0, 0.03)
    t.links.new(vec.outputs[0], hz.inputs[0])
    hsky = t.nodes.new('ShaderNodeTexSky'); hsky.sky_type = 'MULTIPLE_SCATTERING'
    hsky.sun_elevation = SUN_ELEV; hsky.sun_rotation = SUN_ROT; hsky.altitude = FLYER_ALT; hsky.aerosol_density = 1.5; hsky.sun_disc = False
    t.links.new(hz.outputs[0], hsky.inputs['Vector'])
    emis = t.nodes.new('ShaderNodeEmission'); t.links.new(hsky.outputs[0], emis.inputs['Color'])
    k = t.nodes.new('ShaderNodeMath'); k.operation = 'MULTIPLY'; k.inputs[1].default_value = -1.0 / HAZE_KM / 1000.0
    t.links.new(camd.outputs['View Distance'], k.inputs[0])
    ex = t.nodes.new('ShaderNodeMath'); ex.operation = 'EXPONENT'; t.links.new(k.outputs[0], ex.inputs[0])
    fac = t.nodes.new('ShaderNodeMath'); fac.operation = 'SUBTRACT'; fac.inputs[0].default_value = 1.0; t.links.new(ex.outputs[0], fac.inputs[1])
    mixs = t.nodes.new('ShaderNodeMixShader')
    t.links.new(fac.outputs[0], mixs.inputs['Fac']); t.links.new(bsdf.outputs[0], mixs.inputs[1]); t.links.new(emis.outputs[0], mixs.inputs[2])
    t.links.new(mixs.outputs[0], out_node.inputs['Surface'])
    me.materials.append(m)
    return ob

# ---------- Chmury ----------

def add_cloud(mat, loc, size, seed):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    c = bpy.context.object; c.scale = size; c.name = f'Cloud{seed}'
    c.rotation_euler = (0, 0, seed * 0.7)
    c.data.materials.append(mat)
    c.visible_shadow = True
    return c

# ---------- Flyer ----------
def rotate_about_head(pb, axis, deg):
    """Obrót kości pozy wokół osi w układzie armatury, pivot = głowa kości."""
    head = pb.matrix.to_translation()
    R = Matrix.Rotation(math.radians(deg), 4, axis)
    pb.matrix = Matrix.Translation(head) @ R @ Matrix.Translation(-head) @ pb.matrix
    bpy.context.view_layer.update()

def build_flyer(at):
    bpy.ops.import_scene.gltf(filepath='/home/rjozwiak/workspace/priv/tunnel.lab/public/models/xbot.glb')
    imported = list(bpy.context.selected_objects)
    for o in imported:
        o.animation_data_clear()
    for a in list(bpy.data.actions): bpy.data.actions.remove(a)
    arm = [o for o in imported if o.type == 'ARMATURE'][0]
    for o in list(bpy.data.objects):
        if o.type in ('LIGHT', 'CAMERA') or o.name in ('Cube', 'Icosphere'):
            bpy.data.objects.remove(o)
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
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode='POSE')
    pb = arm.pose.bones
    B = lambda n: pb['mixamorig:' + n]
    # postać stoi, twarz w -Y (Blender), głowa +Z, lewa ręka +X. Belly: łokcie zgięte do przodu, kolana w górę.
    # ramiona z T-pozy: lekko w dół (abdukcja ~75°) i do przodu
    for side, sgn in (('Left', 1), ('Right', -1)):
        rotate_about_head(B(side + 'Arm'), 'Y', -sgn * 15)       # ramię z poziomu lekko w dół
        rotate_about_head(B(side + 'Arm'), 'Z', sgn * 10)        # trochę do przodu
        rotate_about_head(B(side + 'ForeArm'), 'Z', sgn * 80)    # przedramię do przodu (ku -Y)
        rotate_about_head(B(side + 'UpLeg'), 'Y', -sgn * 22)     # nogi rozstawione
        rotate_about_head(B(side + 'UpLeg'), 'X', 15)           # biodra lekko do tyłu (wygięcie)
        rotate_about_head(B(side + 'Leg'), 'X', 70)             # kolana zgięte, stopy ku plecom (+Y)
    rotate_about_head(B('Spine1'), 'X', 8)
    rotate_about_head(B('Head'), 'X', -25)                        # głowa uniesiona
    bpy.ops.object.mode_set(mode='OBJECT')
    # połóż na brzuchu: twarz (-Y) w dół (-Z), głowa (+Z) ku zachodowi (-X): kamera patrzy na południe, widzi bok
    arm.rotation_mode = 'XYZ'
    arm.rotation_euler = Euler((math.radians(-90), 0, math.radians(90)), 'XYZ')  # test: patrz pose-check
    arm.location = at
    bpy.context.view_layer.update()
    return arm

terrain = build_terrain()
flyer_at = Vector((FLYER_XY[0], FLYER_XY[1], FLYER_ALT))
flyer = build_flyer(flyer_at)

cm = cloud_material(arg)
base = FLYER_ALT - 400
rng = np.random.default_rng(7)
for i in range(7):
    x = FLYER_XY[0] + float(rng.uniform(-5000, 5000)); y = FLYER_XY[1] - float(rng.uniform(1200, 9000))
    wsize = float(rng.uniform(1200, 2600)); hsize = float(rng.uniform(450, 750))
    add_cloud(cm, (x, y, base + hsize / 2 + float(rng.uniform(-100, 300))), (wsize, wsize * float(rng.uniform(0.6, 1.0)), hsize), i)


add_cloud(cm, (FLYER_XY[0] - 420, FLYER_XY[1] - 1100, base - 120), (750, 520, 280), 99)

# ---------- Kamera ----------
cam_data = bpy.data.cameras.new('C'); cam_data.lens = FOCAL; cam_data.clip_end = 200000; cam_data.sensor_width = 36
cam = bpy.data.objects.new('Cam', cam_data); s.collection.objects.link(cam); s.camera = cam
if POSE_CHECK:
    cam.location = flyer_at + Vector((0, 6, 0.3)); cam.rotation_euler = (math.radians(90), 0, math.radians(180))
else:
    cam.location = flyer_at + Vector((0, 5.5, 0.5))
    cam.rotation_euler = (math.radians(90) + TILT, 0, math.radians(180))  # patrzy na -Y (południe)

s.render.filepath = OUT
t0 = time.time(); bpy.ops.render.render(write_still=True)
print('RENDER_SECONDS', round(time.time() - t0, 1), OUT)
