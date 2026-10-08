"""Szybka scena do strojenia chmury: jedno pudełko nad płaską ziemią. blender -b --python cloud_test.py -- --out x.png [--cover ..]"""
import bpy, math, os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from clouds import cloud_material

HERE = os.path.dirname(os.path.abspath(__file__))
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
def arg(name, default=None):
    return argv[argv.index(name) + 1] if name in argv else default

s = bpy.context.scene
for o in list(s.objects): bpy.data.objects.remove(o)
s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'
s.cycles.samples = int(arg('--samples', 24)); s.cycles.use_denoising = True
s.cycles.volume_bounces = int(arg('--vbounces', 8)); s.cycles.max_bounces = 12
s.cycles.volume_step_rate = float(arg('--vstep', 1.5))
s.render.resolution_x, s.render.resolution_y = (int(v) for v in arg('--res', '640x360').split('x'))
s.view_settings.view_transform = 'AgX'; s.view_settings.look = 'AgX - Medium High Contrast'
s.view_settings.exposure = -5.2

w = bpy.data.worlds.new('W'); s.world = w; w.use_nodes = True
nt = w.node_tree; nt.nodes.clear()
sky = nt.nodes.new('ShaderNodeTexSky'); sky.sky_type = 'MULTIPLE_SCATTERING'
sky.sun_elevation = math.radians(38); sky.sun_rotation = math.radians(290); sky.altitude = 2400; sky.aerosol_density = 1.5
bg = nt.nodes.new('ShaderNodeBackground'); out = nt.nodes.new('ShaderNodeOutputWorld')
nt.links.new(sky.outputs[0], bg.inputs[0]); nt.links.new(bg.outputs[0], out.inputs[0])

bpy.ops.mesh.primitive_plane_add(size=60000, location=(0, 0, 0))
g = bpy.context.object; gm = bpy.data.materials.new('G'); gm.use_nodes = True
gm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.08, 0.16, 0.05, 1); g.data.materials.append(gm)

cm = cloud_material(arg)
for i, (loc, size) in enumerate([((0, -2200, 2000 + 300), (1800, 1400, 600)), ((-1600, -3800, 2000 + 250), (1300, 1100, 500)), ((2200, -5200, 2000 + 350), (2400, 1800, 700))]):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    c = bpy.context.object; c.scale = size; c.data.materials.append(cm)

cam = bpy.data.objects.new('Cam', bpy.data.cameras.new('C')); cam.data.lens = 35; cam.data.clip_end = 100000
s.collection.objects.link(cam); s.camera = cam
cam.location = (0, 0, 2400); cam.rotation_euler = (math.radians(86), 0, math.radians(180))
s.render.filepath = os.path.join(HERE, arg('--out', 'cloud_test.png'))
t0 = time.time(); bpy.ops.render.render(write_still=True); print('RENDER_SECONDS', round(time.time() - t0, 1))
