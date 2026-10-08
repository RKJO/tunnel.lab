"""Przygotowanie danych terenu: wycinek DEM (Copernicus GLO-30) + mozaika Sentinel-2 cloudless (EOX).
Wynik: terrain.npy (float32 wysokości, wiersz 0 = północ), sat.jpg (ta sama ramka, equirectangular), meta.json.
Uruchamiać: python3 -I prep.py
"""
import io, json, math, os, sys, urllib.request
import numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
HERE = os.path.dirname(os.path.abspath(__file__))
DEM = os.path.join(HERE, '..', 'dem')
LAT0, LAT1, LON0, LON1 = 49.10, 49.70, 19.60, 20.40  # Podhale: Nowy Targ, Tatry na południu
STEP = int(sys.argv[3]) if len(sys.argv) > 3 else 1  # krok DEM w pikselach (30 m)

def tile(lat_tile, lon_tile):
    name = f'Copernicus_DSM_COG_10_N{lat_tile}_00_E0{lon_tile}_00_DEM'
    return np.asarray(Image.open(os.path.join(DEM, name + '.tif')), dtype=np.float32)

row = lambda lat: int(round((50 - lat) * 3600))
col = lambda lon: int(round((lon - 19) * 3600))
full = np.concatenate([tile(49, 19), tile(49, 20)], axis=1)  # lon 19..21, lat 50..49
h = full[row(LAT1):row(LAT0):STEP, col(LON0):col(LON1):STEP]
np.save(os.path.join(HERE, 'terrain.npy'), h)
print('terrain', h.shape, 'min', h.min(), 'max', h.max())

# --- Sentinel-2 cloudless (EOX, CC BY 4.0 dla 2016–2018; nowsze CC BY-NC-SA) ---
Z = int(sys.argv[2]) if len(sys.argv) > 2 else 14
N = 2 ** Z
def tx(lon): return (lon + 180) / 360 * N
def ty(lat):
    r = math.radians(lat)
    return (1 - math.log(math.tan(r) + 1 / math.cos(r)) / math.pi) / 2 * N
x0, x1 = int(tx(LON0)), int(tx(LON1))
y0, y1 = int(ty(LAT1)), int(ty(LAT0))
mosaic = Image.new('RGB', ((x1 - x0 + 1) * 256, (y1 - y0 + 1) * 256))
layer = sys.argv[1] if len(sys.argv) > 1 else 's2cloudless-2018_3857'
for x in range(x0, x1 + 1):
    for y in range(y0, y1 + 1):
        url = f'https://tiles.maps.eox.at/wmts/1.0.0/{layer}/default/g/{Z}/{y}/{x}.jpg'
        req = urllib.request.Request(url, headers={'User-Agent': 'tunnel.lab-scenery-test'})
        with urllib.request.urlopen(req, timeout=30) as r:
            mosaic.paste(Image.open(io.BytesIO(r.read())).convert('RGB'), ((x - x0) * 256, (y - y0) * 256))
print('mosaic', mosaic.size, 'tiles', (x1 - x0 + 1) * (y1 - y0 + 1))

# reprojekcja Mercator → equirectangular: każdy wiersz wyjścia bierze wiersz mozaiki dla swojej szerokości
W, H = 2880 * 3, 2160 * 3  # ~9 m/px
m = np.asarray(mosaic)
out = np.empty((H, W, 3), np.uint8)
xs = ((np.linspace(LON0, LON1, W, endpoint=False) + (LON1 - LON0) / W / 2).__array__())
xcols = np.clip(((np.vectorize(tx)(xs) - x0) * 256).astype(int), 0, m.shape[1] - 1)
for i in range(H):
    lat = LAT1 - (i + 0.5) * (LAT1 - LAT0) / H
    r = int((ty(lat) - y0) * 256)
    out[i] = m[min(max(r, 0), m.shape[0] - 1)][xcols]
Image.fromarray(out).save(os.path.join(HERE, 'sat.jpg'), quality=92)
json.dump({'lat0': LAT0, 'lat1': LAT1, 'lon0': LON0, 'lon1': LON1, 'rows': int(h.shape[0]), 'cols': int(h.shape[1]),
           'step_m': STEP * 30, 'layer': layer}, open(os.path.join(HERE, 'meta.json'), 'w'))
print('sat', out.shape)
