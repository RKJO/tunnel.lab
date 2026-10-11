"""Impostory chmur z filmu dla przeglądarki (three.js): każda chmura osobno, z osi zrzutu, łuk widoków równo w elewacji.
  blender -b --factory-startup -P bake_impostors.py -- [--list] [--ids 99,6,10 | --all] [--samples 32] [--step 8] [--ppd 26] [--view N]
      [--dest katalog] [--flat-ground] [flagi scene.py: --clouds, --cover, --sun-elev …]
Bez --ids/--all: próba na 3 chmurach (najbliższa osi, ok. 3 km, ok. 8 km). --list: tylko tabela chmur.
Scena to scene.py (runpy, --no-render --no-cloud-haze): te same chmury (ziarno 7), materiał, niebo, słońce, view transform.
Światło odbite od ziemi: prawdziwy teren filmu (niewidoczny dla kamery). --flat-ground zastępuje go płaszczyzną
o średnim albedo — pomiar 2026-10-11: chmura wychodzi wtedy ciemniejsza o (2, 3, 5)/255 (mniej niebieska, bo teren
filmu ma w shaderze mgłę), a oszczędność to tylko ~6 s na widok (BVH) + ~25 s na start.
Wynik: public/sky/podhale/clouds/c<id>_<nr>.webp (RGBA 8 bit, po view transformie filmu, alfa NIEpremultiplikowana)
i clouds.json — wszystko w układzie three.js: X wschód, Y góra (0 = poziom morza), Z południe, początek na osi zrzutu.
Arkusz kontrolny: python3 -I impostor_sheet.py
"""
import bpy, json, math, os, runpy, sys, time
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
user = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
def opt(name, default=None):
    return user[user.index(name) + 1] if name in user else default
DEST = os.path.abspath(opt('--dest', os.path.join(HERE, '..', '..', 'public', 'sky', 'podhale', 'clouds')))
REAL_TERRAIN = '--flat-ground' not in user
STEP = float(opt('--step', 8))        # krok elewacji między widokami, stopnie
PPD = float(opt('--ppd', 26))         # piksele na stopień: 1920 px przy poziomym polu filmu 73,7° (film 1280 px = 17,4)
ALT_HI, ALT_LO = 4000.0, 1000.0       # zakres wysokości flyera n.p.m., z którego chmura będzie oglądana
# Twarda zasada ze specu: żadnego impostora bliżej niż ~3 promienie chmury (≥ ~1,2 km). Bliska chmura filmu (nr 99)
# leży 1177 m od osi = 3,1 jej promienia — to ona jest „chmurą na 1,2 km”, stąd próg 1150, nie 1200.
MIN_DIST = float(opt('--min-dist', 1150))

sys.argv = sys.argv[:1] + ['--', '--no-render', '--no-cloud-haze'] + ([] if REAL_TERRAIN else ['--no-terrain']) + user
sc = runpy.run_path(os.path.join(HERE, 'scene.py'))
s = bpy.context.scene
bpy.context.view_layer.update()  # matrix_world ostatniej chmury (skala nadana po utworzeniu)
FX, FY = sc['FLYER_XY']
clouds = sorted((o for o in s.objects if o.name.startswith('Cloud')), key=lambda o: math.hypot(o.location.x - FX, o.location.y - FY))
for o in list(s.objects):
    if o not in clouds and not (REAL_TERRAIN and o.name == 'Terrain'): bpy.data.objects.remove(o)  # flyer, kamera filmu


def three(v, point=False):
    """Blender (X wschód, Y północ, Z góra, początek w lotnisku) → three.js z kontraktu."""
    return [round(v[0] - (FX if point else 0), 3), round(v[2], 3), round(-(v[1] - (FY if point else 0)), 3)]


def dist(o):
    return math.hypot(o.location.x - FX, o.location.y - FY)


def cid(o):
    return int(o.name[5:])


def plan(o):
    """Widoki chmury: równo w elewacji kierunku oś→środek dla wysokości flyera ALT_HI…ALT_LO; kadr dopasowany do
    obwiedni (walec eliptyczny wpisany w pudełko — poza nim gęstość jest zerowa, zob. `radial` w clouds.py) + 10 %."""
    c, D = o.location, dist(o)
    e0, e1 = math.atan2(c.z - ALT_HI, D), math.atan2(c.z - ALT_LO, D)
    n = max(2, math.ceil(math.degrees(e1 - e0) / STEP) + 1)
    hull = [o.matrix_world @ Vector((0.5 * math.cos(a), 0.5 * math.sin(a), z)) for a in (i * math.pi / 24 for i in range(48)) for z in (-0.5, 0.5)]
    views = []
    for i in range(n):
        e = e0 + (e1 - e0) * i / (n - 1)
        pos = Vector((FX, FY, c.z - D * math.tan(e)))
        f = (c - pos).normalized(); r = f.cross(Vector((0, 0, 1))).normalized(); u = r.cross(f)
        tx = 1.1 * max(abs((p - pos).dot(r)) / (p - pos).dot(f) for p in hull)
        ty = 1.1 * max(abs((p - pos).dot(u)) / (p - pos).dot(f) for p in hull)
        aspect = 2 if tx / ty >= 1.5 else 1          # szeroka chmura → 2:1, inaczej kwadrat
        tx = max(tx, aspect * ty); ty = tx / aspect
        w = int(min(1024, max(128, 2 ** round(math.log2(PPD * math.degrees(2 * math.atan(tx)))))))
        views.append(dict(elevDeg=round(math.degrees(e), 2), pos=pos, look=f, up=u, tx=tx, ty=ty, res=[w, w // aspect]))
    return views


def describe(o):
    c, sz = o.location, o.scale
    return dict(id=cid(o), center=three(c, True),
                # elipsoida ograniczająca = wpisana w pudełko chmury; półosie w osiach WŁASNYCH chmury (x', góra, z'),
                # obróconych wokół pionu o rotY (three.js: mesh.rotation.y = rotY)
                radii=[round(sz.x / 2, 1), round(sz.z / 2, 1), round(sz.y / 2, 1)], rotY=round(o.rotation_euler.z % math.pi, 5),
                distFromAxis=round(dist(o), 1), azimuthDeg=round(math.degrees(math.atan2(c.x - FX, c.y - FY)) % 360, 1),
                # elewacja oś→chmura na wysokościach, które pokazuje film (start i koniec spadania)
                filmElevDeg=[round(math.degrees(math.atan2(c.z - h, dist(o))), 1) for h in (sc['FLYER_ALT'], sc['FLYER_ALT'] - 220)],
                views=[])


plans = {o: plan(o) for o in clouds}
print('CLOUDS id dist_m azimuth size_m(w,d,h) center_alt views elev_range res')
for o in clouds:
    p = plans[o]
    print('CLOUD', cid(o), round(dist(o)), describe(o)['azimuthDeg'], [round(v) for v in o.scale], round(o.location.z), len(p),
          p[0]['elevDeg'], p[-1]['elevDeg'], p[0]['res'], p[-1]['res'])
if '--list' in user:
    sys.exit(0)

ok = [o for o in clouds if dist(o) >= MIN_DIST]
if '--all' in user: chosen = ok
elif opt('--ids'): chosen = [o for o in clouds if str(cid(o)) in opt('--ids').split(',')]
else: chosen = list(dict.fromkeys([ok[0]] + [min(ok, key=lambda o: abs(dist(o) - d)) for d in (3000, 8000)]))

# ---------- Światło odbite od ziemi ----------
if REAL_TERRAIN:
    bpy.data.objects['Terrain'].visible_camera = False
else:
    # Płaszczyzna zamiast 12 M trójkątów. Kolory = średnia liniowa tekstur terenu × 0,65 (--terrain-gain):
    # sat.jpg w promieniu 15 km od osi i ortho.jpg w swoim prostokącie; wysokość = średnia DEM w promieniu 10 km.
    meta, om = sc['meta'], json.load(open(os.path.join(HERE, 'ortho.json')))
    def ground(name, b, z, color):
        x0, x1 = ((b[k] - sc['LON_C']) * sc['M_LON'] for k in ('lon0', 'lon1')); y0, y1 = ((b[k] - sc['LAT_C']) * sc['M_LAT'] for k in ('lat0', 'lat1'))
        bpy.ops.mesh.primitive_plane_add(size=1, location=((x0 + x1) / 2, (y0 + y1) / 2, z))
        g = bpy.context.object; g.name = name; g.scale = (x1 - x0, y1 - y0, 1); g.visible_camera = False
        m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
        b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Roughness'].default_value = 1.0
        g.data.materials.append(m)
    ground('GroundSat', meta, 800.0, (0.021, 0.062, 0.035))
    ground('GroundOrtho', om, 801.0, (0.090, 0.107, 0.085))

# ---------- Render ----------
if '--samples' not in user: s.cycles.samples = 32
s.render.film_transparent = True
im = s.render.image_settings; im.file_format = 'WEBP'; im.color_mode = 'RGBA'; im.color_depth = '8'; im.quality = 85
cd = bpy.data.cameras.new('Imp'); cd.clip_start = 10; cd.clip_end = 200000; cd.sensor_fit = 'AUTO'
cam = bpy.data.objects.new('Imp', cd); s.collection.objects.link(cam); s.camera = cam; cam.rotation_mode = 'QUATERNION'
os.makedirs(DEST, exist_ok=True)
sd = sc['SUN_ROT'], sc['SUN_ELEV']
doc = dict(
    world='three.js: X wschód, Y góra (0 = poziom morza), Z południe; początek na osi zrzutu',
    colorSpace=f'display sRGB po view transformie filmu ({s.view_settings.view_transform}, {s.view_settings.look}, ekspozycja {s.view_settings.exposure:.1f} EV)',
    premultiplied=False,  # WebP/PNG z Blendera: kolor NIE jest pomnożony przez alfę; alfa = 1 − transmitancja
    sun=[round(v, 5) for v in three((math.sin(sd[0]) * math.cos(sd[1]), math.cos(sd[0]) * math.cos(sd[1]), math.sin(sd[1])))],
    haze='brak — mgłę (1 − exp(−d/28 km)) dokłada shader w przeglądarce', depth='brak — paralaksa z elipsoidy (center, radii, rotY)',
    samples=s.cycles.samples, denoise=bool(s.cycles.use_denoising), volumeBounces=s.cycles.volume_bounces, volumeStepRate=s.cycles.volume_step_rate,
    ground='prawdziwy teren' if REAL_TERRAIN else 'płaszczyzna o średnim albedo terenu', altRange=[ALT_HI, ALT_LO], elevStepDeg=STEP,
    seconds=0, clouds=[describe(o) for o in clouds])
t_all = time.time()
for o in chosen:
    for c in clouds: c.hide_render = c is not o
    entry = next(e for e in doc['clouds'] if e['id'] == cid(o))
    for i, v in enumerate(plans[o]):
        if opt('--view') and i != int(opt('--view')): continue  # diagnostyka: tylko jeden widok
        cam.location = v['pos']; cam.rotation_quaternion = v['look'].to_track_quat('-Z', 'Y')
        cd.angle = 2 * math.atan(max(v['tx'], v['ty']))
        s.render.resolution_x, s.render.resolution_y = v['res']
        name = f'c{cid(o)}_{i:02d}.webp'
        s.render.filepath = os.path.join(DEST, name)
        t0 = time.time(); bpy.ops.render.render(write_still=True)
        entry['views'].append(dict(elevDeg=v['elevDeg'], file=name, camPos=three(v['pos'], True), fovDeg=round(math.degrees(2 * math.atan(v['ty'])), 3),
                                   up=three(v['up']), res=v['res'], seconds=round(time.time() - t0, 1)))
        doc['seconds'] = round(time.time() - t_all, 1)
        json.dump(doc, open(os.path.join(DEST, 'clouds.json'), 'w'), indent=1, ensure_ascii=False)  # po każdym widoku: przerwany wypał nie ginie
        print('VIEW', name, v['res'], 'elev', v['elevDeg'], 'seconds', entry['views'][-1]['seconds'], flush=True)
print('TOTAL_SECONDS', doc['seconds'], 'views', sum(len(e['views']) for e in doc['clouds']))
