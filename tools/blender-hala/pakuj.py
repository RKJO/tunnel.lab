"""Wypał z hala.py → pliki aplikacji: WebP (sRGB, 8 bitów, wspólny mnożnik) i .glb z meshopt. pakuj.py <katalog wypału>"""

import json
import os
import shutil
import subprocess
import sys

import numpy as np
from PIL import Image

SRC = sys.argv[1]
HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, '..', '..'))
DST = os.path.join(REPO, 'public', 'hala')
os.makedirs(DST, exist_ok=True)
rng = np.random.default_rng(1)
scales = {}


def encode(name, a, scale, q):
    v = np.clip(a / scale, 0, 1)
    v = np.where(v <= .0031308, v * 12.92, 1.055 * v ** (1 / 2.4) - .055) * 255
    v = np.clip(v + rng.uniform(-.5, .5, v.shape), 0, 255).round().astype(np.uint8)
    p = os.path.join(DST, name + '.webp')
    Image.fromarray(v).save(p, quality=q, method=6, use_sharp_yuv=True)
    print(name, 'mnożnik', scale, os.path.getsize(p) // 1024, 'kB')


for hall in ('lobby', 'event'):
    for part in ('floor', 'ceil', 'room', 'pano'):
        f = os.path.join(SRC, f'{hall}-{part}.npy')
        if not os.path.exists(f):
            continue
        a = np.load(f)
        s = 8.0 if part == 'pano' else float(np.ceil(np.percentile(a, 99.9) * 4) / 4)
        scales.setdefault(hall, {})[part] = s
        encode(f'{hall}-{part}', a, s, 80 if part == 'pano' else 92 if part == 'ceil' else 86)
        bare = os.path.join(SRC, f'{hall}-bare.npy')
        if part == 'floor' and os.path.exists(bare):  # ta sama skala co podłoga z meblami: shader je miesza
            encode(f'{hall}-bare', np.load(bare), s, 80)
json.dump(scales, open(os.path.join(REPO, 'src', 'scene', 'hala.json'), 'w'), indent=2)

for f in ('oak', 'oak-rough', 'carpet', 'tiles', 'heraklith', 'fabric'):
    shutil.copy(os.path.join(HERE, 'textures', f + '.webp'), DST)
for f, q in (('ekrany', 88), ('ekrany-zawody', 88), ('okna-dzien', 82), ('okna-noc', 86)):
    Image.open(os.path.join(SRC, f + '.png')).save(os.path.join(DST, f + '.webp'), quality=q, method=6)
if os.path.exists(os.path.join(SRC, 'znak.png')):
    Image.open(os.path.join(SRC, 'znak.png')).save(os.path.join(DST, 'znak.webp'), quality=90, method=6)

cli = ['npx', '--yes', '@gltf-transform/cli@4']
for raw, out in (('hala-raw.glb', 'hala.glb'), ('zawody-raw.glb', 'zawody.glb')):
    src = os.path.join(SRC, raw)
    if not os.path.exists(src):
        continue
    dst, tmp = os.path.join(DST, out), os.path.join(SRC, 'tmp.glb')
    subprocess.run([*cli, 'weld', src, tmp], check=True, stdout=subprocess.DEVNULL)
    subprocess.run([*cli, 'meshopt', tmp, dst, '--level', 'medium', '--quantize-position', '14', '--quantize-texcoord', '14',
                    '--quantize-color', '12'], check=True, stdout=subprocess.DEVNULL)
    print(out, os.path.getsize(dst) // 1024, 'kB')
print('razem', sum(os.path.getsize(os.path.join(DST, f)) for f in os.listdir(DST)) // 1024, 'kB')
