"""Panorama nieba po `bake_sky.py`: bez kwadratów kompresji i bez trzypikselowej tarczy słońca (rysuje ją `SkyDome.jsx`).

Niebo jest gładkie, więc rozmycie niczego nie zabiera; przy horyzoncie w pionie prawie go nie ma.  wygladz_niebo.py [plik]"""
import json
import os
import sys

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter1d

HERE = os.path.dirname(os.path.abspath(__file__))
P = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '../../public/sky/podhale/sky.webp')
a = np.asarray(Image.open(P).convert('RGB'), np.float32)
h, w = a.shape[:2]
x, y, z = json.load(open(os.path.join(os.path.dirname(P), 'sky.json')))['sun']
u, v = int((np.arctan2(z, x) / (2 * np.pi) + .5) * w), int((.5 - np.arcsin(y) / np.pi) * h)
ring = np.concatenate([a[v - 9, u - 9:u + 10], a[v + 9, u - 9:u + 10]]).mean(0)
yy, xx = np.mgrid[:h, :w]
a[np.hypot(yy - v, xx - u) < 8] = ring
a = gaussian_filter1d(a, 26, axis=1, mode='wrap')
soft = gaussian_filter1d(a, 7, axis=0, mode='nearest')
light = gaussian_filter1d(a, 1.2, axis=0, mode='nearest')
k = np.clip((np.abs(yy - h / 2) - 14) / 50, 0, 1)[..., None]
a = light * (1 - k) + soft * k
Image.fromarray(np.clip(a + .5, 0, 255).astype(np.uint8)).save(P, lossless=True, method=6)
print(P, os.path.getsize(P) // 1024, 'kB')
