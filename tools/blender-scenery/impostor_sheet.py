"""Arkusz kontrolny impostorów: widoki każdej wypalonej chmury na ciemnoniebieskim tle obok wycinka klatki filmu.
  python3 -I impostor_sheet.py [katalog z clouds.json] [wynik.png]
Wycinek filmu (ujęcie Bok, frames_v3_bok) = ten sam kadr kątowy co widok impostora, ale z pozycji kamery filmu
(homografia obrotu); obok widok impostora najbliższy elewacją (żółta ramka), dalej wszystkie widoki.
Kamera filmu: 24 mm / 36 mm, 1280×720, patrzy na południe, pochylenie −5,2° (dopasowane do nieba w klatce —
bake_sky.py daje tę samą panoramę z błędem < 1/255), ~3,5 m na północ od osi, wysokość 2430 m − spadek z frames.json.
"""
import json, math, os, sys
import numpy as np
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', '..', 'public', 'sky', 'podhale', 'clouds')
OUT = sys.argv[2] if len(sys.argv) > 2 else os.path.join(HERE, 'impostors_debug', 'sheet.png')
BG, TH, COLS = (24, 48, 96), 256, 8   # tło, wysokość kafla, kafli w wierszu
doc = json.load(open(os.path.join(SRC, 'clouds.json')))
falls = [f['fall'] for f in json.load(open(os.path.join(HERE, 'frames.json')))['frames']]
PITCH, FPX = math.radians(-5.2), 640 / (18 / 24)
F = np.array([0, math.sin(PITCH), math.cos(PITCH)]); R = np.array([-1.0, 0, 0]); U = np.cross(R, F)   # three.js: południe = +Z
norm = lambda v: v / np.linalg.norm(v)


def film_crop(cloud, view, frame):
    """Wycinek klatki filmu o tym samym kadrze kątowym co `view`, z pozycji kamery filmu; None, gdy środek poza klatką."""
    pos = np.array([0, 2430.3 - falls[frame - 1], -3.5]); c = np.array(cloud['center'])
    look = norm(c - pos); right = norm(np.cross(look, [0, 1, 0])); up = np.cross(right, look)
    w, h = view['res']; k = np.linalg.norm(c - np.array(view['camPos'])) / np.linalg.norm(c - pos)  # ta sama wielkość w metrach
    ty = math.tan(math.radians(view['fovDeg']) / 2) * k; tx = ty * w / h
    A = np.stack([2 * tx / w * right, -2 * ty / h * up, look + tx * (1 / w - 1) * right - ty * (1 / h - 1) * up], 1)
    H = np.stack([FPX * R + 640 * F, -FPX * U + 360 * F, F]) @ A
    cx, cy, cz = H @ [w / 2, h / 2, 1]
    if cz <= 0 or not (0 <= cx / cz < 1280 and 0 <= cy / cz < 720): return None, None
    img = Image.open(os.path.join(HERE, 'frames_v3_bok', f'f{frame:04d}.png')).convert('RGB')
    elev = math.degrees(math.asin(look[1]))
    return img.transform((w, h), Image.Transform.PERSPECTIVE, (H / H[2, 2]).ravel()[:8], Image.Resampling.BICUBIC, fillcolor=(0, 0, 0)), elev


def tile(img, label, mark=None):
    img = img.resize((round(TH * img.width / img.height), TH), Image.Resampling.LANCZOS)
    d = ImageDraw.Draw(img); d.rectangle((0, 0, 6 * len(label) + 6, 13), fill=(0, 0, 0)); d.text((3, 1), label, fill=(255, 255, 255))
    if mark: d.rectangle((0, 0, img.width - 1, TH - 1), outline=mark, width=3)
    return img


rows = []
for cloud in doc['clouds']:
    if not cloud['views']: continue
    views = []
    for v in cloud['views']:
        im = Image.open(os.path.join(SRC, v['file'])).convert('RGBA'); bg = Image.new('RGBA', im.size, BG + (255,)); bg.alpha_composite(im)
        views.append(bg.convert('RGB'))
    # klatka filmu: koniec (chmura pod flyerem wyżej w kadrze) albo początek — ta, w której środek chmury jest w kadrze
    tiles, near = [], None
    for frame in (len(falls), 1):
        pos_y = 2430.3 - falls[frame - 1]
        e_film = math.degrees(math.atan2(cloud['center'][1] - pos_y, cloud['distFromAxis']))
        near = min(range(len(views)), key=lambda i: abs(cloud['views'][i]['elevDeg'] - e_film))
        crop, elev = film_crop(cloud, cloud['views'][near], frame)
        if crop: tiles.append(tile(crop, f'FILM kl. {frame}, elew. {elev:.1f}', (255, 255, 255))); break
    else:
        ph = Image.new('RGB', (TH, TH), (60, 60, 60)); tiles.append(tile(ph, 'FILM: poza kadrem (Bok)')); near = None
    for i, (im, v) in enumerate(zip(views, cloud['views'])):
        tiles.append(tile(im, f"{v['elevDeg']:+.1f}  {v['res'][0]}x{v['res'][1]}  {v['seconds']:.0f}s", (255, 220, 0) if i == near else None))
    head = Image.new('RGB', (10, 18), (0, 0, 0))
    rows.append((f"chmura {cloud['id']}: {cloud['distFromAxis']:.0f} m od osi, azymut {cloud['azimuthDeg']:.0f}, "
                 f"pudelko {[round(2 * r) for r in cloud['radii']]} m (x', wys., z'), {len(views)} widokow, proby {doc['samples']}", tiles))

W = max(sum(t.width for t in tiles[i:i + COLS]) + 4 * COLS for _, tiles in rows for i in range(0, len(tiles), COLS))
Hh = sum(20 + (TH + 4) * math.ceil(len(tiles) / COLS) for _, tiles in rows)
sheet = Image.new('RGB', (W, Hh), (0, 0, 0)); d = ImageDraw.Draw(sheet); y = 0
for title, tiles in rows:
    d.text((4, y + 4), title, fill=(255, 255, 255)); y += 20
    for i in range(0, len(tiles), COLS):
        x = 0
        for t in tiles[i:i + COLS]: sheet.paste(t, (x, y)); x += t.width + 4
        y += TH + 4
os.makedirs(os.path.dirname(OUT), exist_ok=True); sheet.save(OUT)
print('SHEET', OUT, sheet.size)
