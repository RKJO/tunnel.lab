"""Ortofotomapa Geoportalu (GUGiK, WMTS StandardResolution, EPSG:3857 z=16, ~1.5 m/px) na najbliższą okolicę flyera.
Wynik: ortho.jpg (equirectangular) + ortho.json (ramka). Uruchamiać: python3 -I prep_ortho.py
Licencja: dane PZGiK udostępniane otwarcie (ustawa Pgik art. 40a), wymagane źródło „GUGiK”.
"""
import io, json, math, os, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
HERE = os.path.dirname(os.path.abspath(__file__))
LAT0, LAT1, LON0, LON1 = 49.30, 49.44, 19.96, 20.12
Z = int(sys.argv[1]) if len(sys.argv) > 1 else 16
N = 2 ** Z
URL = ('https://mapy.geoportal.gov.pl/wss/service/PZGIK/ORTO/WMTS/StandardResolution?SERVICE=WMTS&REQUEST=GetTile'
       '&VERSION=1.0.0&LAYER=ORTOFOTOMAPA&STYLE=default&FORMAT=image/jpeg&TILEMATRIXSET=EPSG:3857'
       '&TILEMATRIX=EPSG:3857:{z}&TILEROW={y}&TILECOL={x}')

def tx(lon): return (lon + 180) / 360 * N
def ty(lat):
    r = math.radians(lat)
    return (1 - math.log(math.tan(r) + 1 / math.cos(r)) / math.pi) / 2 * N

x0, x1 = int(tx(LON0)), int(tx(LON1))
y0, y1 = int(ty(LAT1)), int(ty(LAT0))
mosaic = Image.new('RGB', ((x1 - x0 + 1) * 256, (y1 - y0 + 1) * 256))

def fetch(xy):
    x, y = xy
    req = urllib.request.Request(URL.format(z=Z, x=x, y=y), headers={'User-Agent': 'Mozilla/5.0 tunnel.lab'})
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                return xy, Image.open(io.BytesIO(r.read())).convert('RGB')
        except Exception as e:
            err = e
    print('FAIL', xy, err); return xy, None

jobs = [(x, y) for x in range(x0, x1 + 1) for y in range(y0, y1 + 1)]
with ThreadPoolExecutor(6) as ex:
    for (x, y), im in ex.map(fetch, jobs):
        if im: mosaic.paste(im, ((x - x0) * 256, (y - y0) * 256))
print('mosaic', mosaic.size, 'tiles', len(jobs))

MPX = 1.6  # m/px wyjścia
W = int((LON1 - LON0) * 111320 * math.cos(math.radians((LAT0 + LAT1) / 2)) / MPX)
H = int((LAT1 - LAT0) * 111320 / MPX)
m = np.asarray(mosaic)
out = np.empty((H, W, 3), np.uint8)
xs = np.linspace(LON0, LON1, W, endpoint=False) + (LON1 - LON0) / W / 2
xcols = np.clip(((np.vectorize(tx)(xs) - x0) * 256).astype(int), 0, m.shape[1] - 1)
for i in range(H):
    lat = LAT1 - (i + 0.5) * (LAT1 - LAT0) / H
    r = int((ty(lat) - y0) * 256)
    out[i] = m[min(max(r, 0), m.shape[0] - 1)][xcols]
Image.fromarray(out).save(os.path.join(HERE, 'ortho.jpg'), quality=90)
json.dump({'lat0': LAT0, 'lat1': LAT1, 'lon0': LON0, 'lon1': LON1, 'z': Z, 'mpx': MPX}, open(os.path.join(HERE, 'ortho.json'), 'w'))
print('ortho', out.shape)
