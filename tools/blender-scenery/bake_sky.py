"""Wypał nieba z filmów dla przeglądarki (three.js): panorama equirect + mała liniowa mapa otoczenia.
  blender -b --factory-startup -P bake_sky.py -- [flagi scene.py, np. --sun-elev 38 --exposure -4.8]
Wynik w public/sky/podhale/:
  sky.webp     2048×1024, 8 bit, po view transformie filmu (AgX, ekspozycja jak scene.py), z tarczą słońca
  sky-env.hdr  256×128, liniowe (Radiance RGBE → RGBELoader/HDRLoader), BEZ tarczy słońca — słońce w aplikacji
               to directionalLight o natężeniu `sunIrradiance` z sky.json (inaczej liczone byłoby dwa razy)
  sky.json     kierunek do słońca (three.js), natężenia, ustawienia koloru
Mapowanie: środek obrazu = wschód (+X three.js), w prawo południe (+Z), u=0,25 północ, brzegi = zachód —
czyli domyślne mapowanie equirect three.js (`uv.x = atan(dir.z, dir.x)/2π + 0,5`) bez żadnego obrotu.
"""
import bpy, json, math, os, runpy, sys, tempfile
import numpy as np
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, '..', '..', 'public', 'sky', 'podhale'))
user = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
sys.argv = sys.argv[:1] + ['--', '--no-terrain', '--no-render'] + user
sc = runpy.run_path(os.path.join(HERE, 'scene.py'))  # dokładnie to niebo, ekspozycja i view transform co film
s = bpy.context.scene
for o in list(s.objects): bpy.data.objects.remove(o)  # samo niebo: bez chmur i flyera


def three(v):
    """Blender (X wschód, Y północ, Z góra) → three.js z kontraktu (X wschód, Y góra, Z południe); kierunki."""
    return [v[0], v[2], -v[1]]


def sun_dir_blender(elev, rot):
    """Kierunek DO słońca węzła Sky Texture: obrót 0 = +Y (północ), dodatni zgodnie z zegarem (azymut kompasowy).
    Sprawdzane niżej na renderze (jasny punkt panoramy)."""
    return (math.sin(rot) * math.cos(elev), math.cos(rot) * math.cos(elev), math.sin(elev))


cd = bpy.data.cameras.new('Pano'); cd.type = 'PANO'; cd.panorama_type = 'EQUIRECTANGULAR'
cam = bpy.data.objects.new('Pano', cd); s.collection.objects.link(cam); s.camera = cam
cam.location = (*sc['FLYER_XY'], sc['FLYER_ALT'])  # oś zrzutu, wysokość startu filmu
cam.rotation_mode = 'QUATERNION'; cam.rotation_quaternion = Vector((1, 0, 0)).to_track_quat('-Z', 'Y')  # środek = wschód
s.cycles.samples = 32; s.cycles.use_denoising = False; s.cycles.use_adaptive_sampling = False  # niebo jest analityczne
sky = s.world.node_tree.nodes['Sky Texture']


def render(path, fmt, res, **kw):
    s.render.resolution_x, s.render.resolution_y = res
    im = s.render.image_settings; im.file_format = fmt; im.color_mode = 'RGB'
    for k, v in kw.items(): setattr(im, k, v)
    s.render.filepath = path; bpy.ops.render.render(write_still=True)


def load(path):
    """HDR → (h, w, 3) float, wiersz 0 = dół; kierunki pikseli (three.js) i kąt bryłowy piksela."""
    img = bpy.data.images.load(path); w, h = img.size
    px = np.empty(w * h * 4, np.float32); img.pixels.foreach_get(px)
    lon = ((np.arange(w) + 0.5) / w - 0.5) * 2 * math.pi; lat = ((np.arange(h) + 0.5) / h - 0.5) * math.pi
    lon, lat = np.meshgrid(lon, lat)
    d = np.stack([np.cos(lat) * np.cos(lon), np.sin(lat), np.cos(lat) * np.sin(lon)], -1)
    return px.reshape(h, w, 4)[..., :3], d, np.cos(lat) * (2 * math.pi / w) * (math.pi / h)


os.makedirs(OUT, exist_ok=True)
# potem: python wygladz_niebo.py (bez kwadratów kompresji i tarczy słońca)
render(os.path.join(OUT, 'sky.webp'), 'WEBP', (2048, 1024), color_depth='8', quality=92)
tmp = os.path.join(tempfile.mkdtemp(), 'sky_full.hdr')
render(tmp, 'HDR', (2048, 1024))  # ten sam kadr liniowo: pomiar słońca
sky.sun_disc = False
render(os.path.join(OUT, 'sky-env.hdr'), 'HDR', (256, 128))

# --- pomiar: jasny punkt panoramy vs kierunek z ustawień; natężenia do ustawienia świateł awatara ---
L, d, dw = load(tmp)
lum = L @ np.array([0.2126, 0.7152, 0.0722], np.float32)
disc = lum > lum.max() * 0.05
measured = (d[disc] * lum[disc][:, None]).sum(0); measured /= np.linalg.norm(measured)
sun = three(sun_dir_blender(sc['SUN_ELEV'], sc['SUN_ROT']))
err = math.degrees(math.acos(min(1.0, float(measured @ np.array(sun)))))
print('SUN_THREE', [round(v, 4) for v in sun], 'MEASURED', measured.round(4).tolist(), 'ERR_DEG', round(err, 3))
assert err < 0.5, 'jasny punkt panoramy nie leży tam, gdzie słońce z ustawień — sprawdź sun_dir_blender / mapowanie'
E, de, dwe = load(os.path.join(OUT, 'sky-env.hdr'))
up = np.clip(de[..., 1], 0, None) * dwe
info = dict(
    sun=[round(v, 5) for v in sun], sunElevDeg=math.degrees(sc['SUN_ELEV']), sunAzimuthDeg=math.degrees(sc['SUN_ROT']) % 360,
    sunMeasured=[round(float(v), 5) for v in measured], sunErrDeg=round(err, 3),
    mapping='equirect: środek = +X (wschód), u=0.75 = +Z (południe), u=0.25 = -Z (północ); domyślne mapowanie three.js bez obrotu',
    world='three.js: X wschód, Y góra (0 = poziom morza), Z południe; początek na osi zrzutu',
    altitude=sc['FLYER_ALT'], viewTransform=s.view_settings.view_transform, look=s.view_settings.look, exposureEV=s.view_settings.exposure,
    # liniowe, jednostki sceny Cyclesa (bez ekspozycji): natężenie słońca na płaszczyźnie prostopadłej do promieni
    # (= directionalLight.color × intensity przy mapie otoczenia ×1) i nieba na płaszczyźnie poziomej
    sunIrradiance=[round(float(v), 3) for v in (L[disc] * dw[disc][:, None]).sum(0)],
    skyIrradianceHorizontal=[round(float(v), 3) for v in (E * up[..., None]).sum((0, 1))],
    files=dict(sky='sky.webp', env='sky-env.hdr'), envHasSunDisc=False,
)
json.dump(info, open(os.path.join(OUT, 'sky.json'), 'w'), indent=1, ensure_ascii=False)
print('SKY_JSON', json.dumps(info, ensure_ascii=False))
