"""Wypał i malowanie → `public/samolot/`: tekstury, mapa światła, .glb z meshopt.  pakuj.py KATALOG"""
import glob
import json
import os
import subprocess
import sys

import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt

SRC = sys.argv[1]
REPO = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
DST = os.path.join(REPO, 'public', 'samolot')
os.makedirs(DST, exist_ok=True)
EXPOSURE = 2 ** json.load(open(os.path.join(REPO, 'public/sky/podhale/sky.json')))['exposureEV']


def denoise(img):
    import pyoidn as o
    d = o.Device()
    d.commit()
    f = o.Filter(d, o.OIDN_FILTER_TYPE_RT_LIGHTMAP)
    out = np.zeros_like(img)
    f.set_image(o.OIDN_IMAGE_COLOR, img, o.OIDN_FORMAT_FLOAT3, img.shape[1], img.shape[0])
    f.set_image(o.OIDN_IMAGE_OUTPUT, out, o.OIDN_FORMAT_FLOAT3, img.shape[1], img.shape[0])
    f.commit()
    f.execute()
    return out


parts = [np.load(f) for f in sorted(glob.glob(os.path.join(SRC, 'light-*.npz')))]
mask = parts[0]['mask']
px = np.mean([p['px'] for p in parts], axis=0).astype(np.float32) * EXPOSURE


def fill(a):
    """Puste piksele biorą kolor najbliższej wyspy, inaczej mipmapy wciągają tło i na szwach są kreski."""
    i = distance_transform_edt(~mask, return_distances=False, return_indices=True)
    return a[i[0], i[1]]


px = np.maximum(fill(denoise(np.ascontiguousarray(fill(px)))), 0)
scale = float(np.ceil(np.percentile(px[mask], 99.9) * 20) / 20)
v = np.clip(px / scale, 0, 1)
v = np.where(v <= .0031308, v * 12.92, 1.055 * v ** (1 / 2.4) - .055) * 255
v = np.clip(v + np.random.default_rng(1).uniform(-.5, .5, v.shape), 0, 255).round().astype(np.uint8)
Image.fromarray(v).save(os.path.join(DST, 'swiatlo.webp'), quality=88, method=6, use_sharp_yuv=True)
json.dump({'light': scale}, open(os.path.join(REPO, 'src', 'scene', 'samolot.json'), 'w'))
print('próbki z', len(parts), 'części, mnożnik', scale)

for name, size in (('burty', (4096, 2048)), ('platy', (4096, 2048)), ('kabina', (2048, 2048))):
    Image.open(os.path.join(SRC, 'tex', name + '.png')).resize(size).save(os.path.join(DST, name + '.webp'), quality=84, method=6)
    # WebP zapisuje kolor w połowie rozdzielczości i psuje normalne, stąd AVIF 4:4:4
    nr = Image.open(os.path.join(SRC, 'tex', name + '-nr.png'))
    nr.resize((size[0] // 2, size[1] // 2), Image.LANCZOS).save(os.path.join(DST, name + '-nr.avif'), quality=72, subsampling='4:4:4')
Image.open(os.path.join(SRC, 'tex', 'smiglo.png')).save(os.path.join(DST, 'smiglo.webp'), quality=85, method=6)

cli = ['npx', '--yes', '@gltf-transform/cli@4']
raw, tmp, out = os.path.join(SRC, 'skyvan-raw.glb'), os.path.join(SRC, 'tmp.glb'), os.path.join(DST, 'skyvan.glb')
subprocess.run([*cli, 'weld', raw, tmp], check=True, stdout=subprocess.DEVNULL)
subprocess.run([*cli, 'meshopt', tmp, out, '--level', 'medium', '--quantize-position', '14', '--quantize-texcoord', '14'], check=True, stdout=subprocess.DEVNULL)
for f in sorted(os.listdir(DST)):
    print(f, os.path.getsize(os.path.join(DST, f)) // 1024, 'kB')
print('razem', sum(os.path.getsize(os.path.join(DST, f)) for f in os.listdir(DST)) // 1024, 'kB')
