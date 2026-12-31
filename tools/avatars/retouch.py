"""Poprawki gotowego awatara (Czarny, Czerwony) wprost w pliku .glb — bez Blendera i bez generatora.

    python3 tools/avatars/retouch.py wejscie.glb wyjscie.glb black|red [--tilt 8] [--drop 1.0] [--back 1.3] [--overhang 4.5]

Wejście: plik sprzed poprawek (kolejne uruchomienie na wyniku nałożyłoby je drugi raz). Wymaga numpy i Pillow.

1. Kask: obrót wokół stawu Head (broda niżej), osadzenie niżej i do tyłu. Kości głowy zostają, więc pozycje też.
2. Kości rąk: bark, łokieć i nadgarstek na środek rękawa. Leżały 3–6 cm przed nim, więc skręt ramienia odsuwał
   rękaw od barku. Siatka w spoczynku się nie rusza; zmieniają się węzły kości i odwrotne macierze wiązania.
3. Szyja: węższa, wyśrodkowana nad kołnierzem i pochylona do przodu, żeby tył kasku wystawał za kark o
   `--overhang` cm (na zdjęciach z profilu, G35 i instruktorzy w tunelu, ok. 15–20% długości skorupy, czyli 4–5 cm;
   przed poprawką z 31.12.2026 było 0,7 cm).
4. Kolor i chropowatość według miejsca na ciele: każdy teksel dostaje położenie 3D, normalną i kość.
5. Materiały: chropowatość z mapy, lakier kasku, ciemna szybka.
"""
import argparse
import io
import json
import struct

import numpy as np
from PIL import Image

ap = argparse.ArgumentParser()
ap.add_argument('src')
ap.add_argument('dst')
ap.add_argument('who', choices=['black', 'red'])
ap.add_argument('--tilt', type=float, default=8)
ap.add_argument('--drop', type=float, default=1.0)
ap.add_argument('--back', type=float, default=1.3)
ap.add_argument('--overhang', type=float, default=4.5)
A = ap.parse_args()
BLACK = A.who == 'black'

# ---- plik ----
raw = open(A.src, 'rb').read()
json_len = struct.unpack('<I', raw[12:16])[0]
G = json.loads(raw[20:20 + json_len])
B = bytearray(raw[28 + json_len:])
DTYPE = {5121: np.uint8, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
COMPS = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


def acc(i):
    """Widok (zapisywalny) na dane akcesora."""
    a = G['accessors'][i]
    v = G['bufferViews'][a['bufferView']]
    n = COMPS[a['type']]
    assert 'byteStride' not in v, 'dane przeplatane'
    off = v.get('byteOffset', 0) + a.get('byteOffset', 0)
    return np.frombuffer(B, DTYPE[a['componentType']], a['count'] * n, off).reshape(-1, n)


mesh = G['meshes'][0]
names = [m['name'] for m in G['materials']]
prims = {names[p['material']]: p for p in mesh['primitives']}
assert 'metallicRoughnessTexture' not in G['materials'][names.index('suit')]['pbrMetallicRoughness'], 'plik już poprawiony'
suit = prims['suit']['attributes']
P, N, UV = acc(suit['POSITION']), acc(suit['NORMAL']), acc(suit['TEXCOORD_0'])
JN, W = acc(suit['JOINTS_0']), acc(suit['WEIGHTS_0']).astype(float)
W /= W.sum(1, keepdims=True)
skin = G['skins'][0]
bone = [G['nodes'][j]['name'].split(':')[-1] for j in skin['joints']]
IBM = acc(skin['inverseBindMatrices'])
bind = {b: np.linalg.inv(IBM[i].reshape(4, 4).T.astype(float)) for i, b in enumerate(bone)}
joint = {b: m[:3, 3].copy() for b, m in bind.items()}
dom = np.array(bone)[JN[np.arange(len(P)), W.argmax(1)]]
allP = np.concatenate([acc(p['attributes']['POSITION']) for p in mesh['primitives']])
SOLE = P[:, 1].min()
CM = np.ptp(allP[:, 1]) / 180


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# ---- 1. kask ----
c, s = np.cos(np.radians(A.tilt)), np.sin(np.radians(A.tilt))
R = np.array([[1, 0, 0], [0, c, -s], [0, s, c]], np.float32)
for name, prim in prims.items():
    if name == 'suit':
        continue
    p, n = acc(prim['attributes']['POSITION']), acc(prim['attributes']['NORMAL'])
    p[:] = (p - joint['Head']) @ R.T + joint['Head'] - [0, A.drop * CM, A.back * CM]
    n[:] = n @ R.T

# ---- 2. kości rąk ----
def limb_axis(side):
    """Środek rękawa (y, z) w barku, łokciu i nadgarstku: prosta przez środki przekrojów ramienia i przedramienia."""
    x = {k: joint[side + k][0] for k in ('Arm', 'ForeArm', 'Hand')}
    arm = np.isin(dom, [side + 'Arm', side + 'ForeArm', side + 'Hand'])

    def line(a, b):
        xs = a + (b - a) * np.linspace(0.3, 0.9, 13)
        mids = []
        for at in xs:
            q = P[arm & (abs(P[:, 0] - at) < 0.8 * CM)][:, 1:]
            mids.append((q.max(0) + q.min(0)) / 2)
        return [np.polyfit(xs, np.array(mids)[:, k], 1) for k in (0, 1)]

    up, low = line(x['Arm'], x['ForeArm']), line(x['ForeArm'], x['Hand'])
    at = lambda l, v: np.array([np.polyval(l[0], v), np.polyval(l[1], v)])
    return {'Arm': at(up, x['Arm']), 'ForeArm': (at(up, x['ForeArm']) + at(low, x['ForeArm'])) / 2, 'Hand': at(low, x['Hand'])}


node_of = {G['nodes'][j]['name'].split(':')[-1]: j for j in skin['joints']}
parent = {ch: i for i, n in enumerate(G['nodes']) for ch in n.get('children', [])}
moved = {}
for side in ('Left', 'Right'):
    for k, yz in limb_axis(side).items():
        moved[side + k] = np.array([joint[side + k][0], *yz])
    # Obojczyk i środek dłoni idą za sąsiadem: ich kierunek wyznacza pozę zerową, więc klatka i dłoń się nie przekręcą.
    moved[side + 'Shoulder'] = joint[side + 'Shoulder'] + moved[side + 'Arm'] - joint[side + 'Arm']
    moved[side + 'HandMiddle1'] = joint[side + 'HandMiddle1'] + moved[side + 'Hand'] - joint[side + 'Hand']
for b, at in moved.items():
    print(f'  kość {b}: {(np.linalg.norm(at - joint[b]) / CM):.1f} cm')
    bind[b][:3, 3] = at
for i, b in enumerate(bone):
    if b not in moved and G['nodes'][parent[skin['joints'][i]]]['name'].split(':')[-1] not in moved:
        continue
    par = G['nodes'][parent[skin['joints'][i]]]['name'].split(':')[-1]
    G['nodes'][skin['joints'][i]]['translation'] = (np.linalg.inv(bind[par]) @ bind[b])[:3, 3].tolist()
    IBM[i] = np.linalg.inv(bind[b]).T.reshape(16)

# ---- tekstury: położenie każdego teksela ----
color = G['images'][G['textures'][G['materials'][names.index('suit')]['pbrMetallicRoughness']['baseColorTexture']['index']]['source']]
normal = G['images'][G['textures'][G['materials'][names.index('suit')]['normalTexture']['index']]['source']]


def image(im):
    v = G['bufferViews'][im['bufferView']]
    o = v.get('byteOffset', 0)
    return np.asarray(Image.open(io.BytesIO(bytes(B[o:o + v['byteLength']]))).convert('RGB')).astype(float) / 255


rgb, nrm = image(color), image(normal)
H, WD = rgb.shape[:2]
tri = acc(prims['suit']['indices']).reshape(-1, 3).astype(int)
face = np.full((H, WD), -1, int)
bary = np.zeros((H, WD, 2), np.float32)
px = UV * [WD, H] - 0.5
for f, t in enumerate(tri):
    a, b, d = px[t]
    x0, y0 = np.floor(px[t].min(0)).astype(int)
    x1, y1 = np.ceil(px[t].max(0)).astype(int) + 1
    x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, WD), min(y1, H)
    det = (b[0] - a[0]) * (d[1] - a[1]) - (d[0] - a[0]) * (b[1] - a[1])
    if x1 <= x0 or y1 <= y0 or abs(det) < 1e-9:
        continue
    X, Y = np.meshgrid(np.arange(x0, x1), np.arange(y0, y1))
    u = ((X - a[0]) * (d[1] - a[1]) - (d[0] - a[0]) * (Y - a[1])) / det
    v = ((b[0] - a[0]) * (Y - a[1]) - (X - a[0]) * (b[1] - a[1])) / det
    m = (u >= -0.01) & (v >= -0.01) & (u + v <= 1.01)
    face[Y[m], X[m]] = f
    bary[Y[m], X[m]] = np.stack([u[m], v[m]], 1)
# Margines wokół płatów (mipmapy): teksel przejmuje opis najbliższego sąsiada.
for _ in range(10):
    empty = face < 0
    for ax, sh in ((0, 1), (0, -1), (1, 1), (1, -1)):
        near = np.roll(face, sh, ax)
        take = empty & (near >= 0) & (face < 0)
        face[take] = near[take]
        bary[take] = np.roll(bary, sh, ax)[take]
        rgb[take] = np.roll(rgb, sh, ax)[take]
        nrm[take] = np.roll(nrm, sh, ax)[take]
on = face >= 0
T = tri[face[on]]
w = np.stack([1 - bary[on].sum(1), bary[on][:, 0], bary[on][:, 1]], 1)
mix = lambda v: (v[T] * w[..., None]).sum(1)
pos, nor = mix(P), mix(N)
nor /= np.linalg.norm(nor, axis=1, keepdims=True) + 1e-9
part = dom[T[np.arange(len(T)), w.argmax(1)]]
col, nmap = rgb[on], nrm[on]
lum = col @ [0.3, 0.59, 0.11]
y = (pos[:, 1] - SOLE) / CM                # cm nad podeszwą
mid = joint['Hips'][0]
X = (pos[:, 0] - mid) / CM
hexrgb = lambda h: np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)]) / 255
rough = np.full(len(col), 0.74)

# ---- 4. kolory ----
hand = np.zeros(len(col), bool)
for side, sg in (('Left', 1), ('Right', -1)):
    wrist = joint[side + 'Hand'][0]
    hand |= (np.char.startswith(part.astype(str), side + 'Hand') | (part == side + 'ForeArm')) & (sg * (pos[:, 0] - wrist) > -1.5 * CM)
foot = np.isin(part, ['LeftFoot', 'RightFoot', 'LeftToeBase', 'RightToeBase', 'LeftLeg', 'RightLeg'])
shoe = foot & (y < 13) & ((lum > 0.42) & (np.ptp(col, axis=1) < 0.2) | (y < 9))
flesh = (y > 144) & ~hand & (abs(X) < 9) & np.isin(part, ['Neck', 'Head'])
skin_c = np.array([0.66, 0.47, 0.45]) if BLACK else np.array([0.42, 0.31, 0.26])
is_skin = flesh & (np.linalg.norm(col - skin_c, axis=1) < 0.16)
cloth = ~(hand | shoe | is_skin)
redish = (col[:, 0] > 0.38) & (col[:, 1] < 0.3) & (col[:, 0] > 1.7 * col[:, 2])


def dye(mask, h, keep=0.45, lo=0.7, hi=1.35):
    """Nowy kolor z zachowaną częścią jasności (fałdy, szwy)."""
    l = lum[mask]
    k = np.clip((l + 0.02) / (np.median(l) + 0.02), lo, hi) ** keep
    col[mask] = hexrgb(h) * k[:, None]


# Kombinezon zostaje w kolorach sprzed 30.12.2026, z szerokim panelem na boku (właściciel 31.12). Poprawki punktowe:
arm = cloth & (np.char.endswith(part.astype(str), 'Arm') | np.char.endswith(part.astype(str), 'Shoulder'))
if BLACK:
    # Czerwone kropki na rękawach (śmieci z generatora); bliżej tułowia zaczyna się panel pod pachą.
    stray = arm & (abs(X) > 27) & (col[:, 0] > 1.5 * col[:, 2]) & (col[:, 0] > 0.12)
    col[stray] = np.median(col[arm & ~stray], axis=0)
else:
    # Czarny mankiet miała tylko jedna ręka.
    cuff = cloth & ~redish & np.char.endswith(part.astype(str), 'ForeArm')
    red = np.median(col[arm & redish], axis=0)
    dye(cuff, '#%02x%02x%02x' % tuple(int(c * 255 + 0.5) for c in red), keep=0.3)

back = smooth(-0.15, 0.35, nor[:, 1])[hand][:, None]
col[hand] = hexrgb('#96989b') * back + hexrgb('#2c2d30') * (1 - back)
rough[hand] = 0.62
# Szyja zostaje w kolorze skóry: ciemny golf z 30.12.2026 cofnięty na uwagę właściciela 31.12.

upper, sole = shoe & (y >= 2.6), foot & (y < 2.6)
dye(upper, '#bdbcb8', keep=0.35, lo=0.75, hi=1.05)
col[sole] = hexrgb('#3a3b3e')
rough[upper], rough[sole], rough[is_skin] = 0.55, 0.85, 0.6

# Zgnieciona powierzchnia butów i „piżamowe” fałdy tułowia: słabsza mapa normalnych.
flat = np.array([0.5, 0.5, 1.0])
trunk = cloth & np.isin(part, ['Hips', 'Spine', 'Spine1', 'Spine2'])
for m, k in ((shoe, 0.55), (trunk, 0.4), (hand, 0.6)):
    nmap[m] += (flat - nmap[m]) * k

rgb[on], nrm[on] = np.clip(col, 0, 1), nmap
rmap = np.full((H, WD), 0.74)
rmap[on] = rough

# ---- 3. szyja ----
tube = P[(P[:, 1] > joint['Head'][1] + 4 * CM)]
axis_x = (tube[:, 0].max() + tube[:, 0].min()) / 2
near = (P[:, 1] > joint['Head'][1] - 1 * CM) & (abs(P[:, 0] - axis_x) < 8 * CM)
cz = np.interp(P[:, 1], *zip(*[(lv, (P[near & (abs(P[:, 1] - lv) < 1 * CM)][:, 2].max() + P[near & (abs(P[:, 1] - lv) < 1 * CM)][:, 2].min()) / 2)
                              for lv in np.unique(np.round(P[near][:, 1] / CM / 2) * 2 * CM)]))
k = 0.13 * smooth(joint['Head'][1] - 1 * CM, joint['Head'][1] + 3 * CM, P[:, 1]) * near
P[:, 0] -= ((P[:, 0] - axis_x) * k).astype(np.float32)
P[:, 2] -= ((P[:, 2] - cz) * k).astype(np.float32)
# Szyja to osobna bryła: sąsiadujące wierzchołki od najwyższego punktu siatki w dół.
_, weld = np.unique(P.round(5), axis=0, return_inverse=True)
weld = weld.ravel()
neck = np.zeros(weld.max() + 1, bool)
neck[weld[P[:, 1].argmax()]] = True
while True:
    grow = neck[weld[tri]].any(1)
    before = neck.sum()
    neck[weld[tri[grow]]] = True
    if neck.sum() == before:
        break
neck = neck[weld]
assert neck.sum() < 2000, 'szyja zrośnięta z kombinezonem'
level = neck & (abs((P[:, 1] - SOLE) / CM - 160) < 1)        # kark tuż pod krawędzią skorupy
shell = min(acc(p['attributes']['POSITION'])[:, 2].min() for name, p in prims.items() if name != 'suit')
lean = shell / CM + A.overhang - P[level, 2].min() / CM
print(f'  szyja do przodu: {lean:.1f} cm')
P[neck, 2] += (lean * CM * smooth(148, 159, (P[neck, 1] - SOLE) / CM)).astype(np.float32)

# ---- 5. materiały i zapis ----
def jpeg(a, q, size=None):
    im = Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))
    if size:
        im = im.resize((size, size), Image.LANCZOS)
    f = io.BytesIO()
    im.save(f, 'JPEG', quality=q, subsampling=0 if q > 90 else 2)
    return f.getvalue()


def replace(im, data):
    G['bufferViews'].append({'buffer': 0, 'byteLength': len(data)})
    im['bufferView'], im['mimeType'] = len(G['bufferViews']) - 1, 'image/jpeg'
    extra[im['bufferView']] = data


extra = {}
replace(color, jpeg(rgb, 90))
replace(normal, jpeg(nrm, 88))
orm = np.stack([np.ones_like(rmap), rmap, np.zeros_like(rmap)], -1)
G['images'].append({'name': f'flyer-tunnel-{A.who}_rough'})
replace(G['images'][-1], jpeg(orm, 85, 1024))
G['textures'].append({'source': len(G['images']) - 1, 'sampler': G['textures'][0].get('sampler', 0)})
mats = {m['name']: m for m in G['materials']}
mats['suit']['pbrMetallicRoughness'] |= {'metallicFactor': 0, 'roughnessFactor': 1,
                                         'metallicRoughnessTexture': {'index': len(G['textures']) - 1}}
mats['visor']['pbrMetallicRoughness'] |= {'baseColorFactor': [0.13, 0.14, 0.16, 1], 'roughnessFactor': 0.06}
for n in ('helmet-black', 'helmet-black-plain'):
    mats[n]['pbrMetallicRoughness']['roughnessFactor'] = 0.45
    mats[n].setdefault('extensions', {})['KHR_materials_clearcoat'] = {'clearcoatFactor': 0.3, 'clearcoatRoughnessFactor': 0.35}
G['extensionsUsed'] = sorted({*G.get('extensionsUsed', []), 'KHR_materials_clearcoat'})
for prim in mesh['primitives']:
    i = prim['attributes']['POSITION']
    G['accessors'][i]['min'], G['accessors'][i]['max'] = acc(i).min(0).tolist(), acc(i).max(0).tolist()

used = {a['bufferView'] for a in G['accessors']} | {i['bufferView'] for i in G['images']}
out, views, index = bytearray(), [], {}
for i, v in enumerate(G['bufferViews']):
    if i not in used:
        continue
    o = v.get('byteOffset', 0)
    data = extra.get(i) or bytes(B[o:o + v['byteLength']])
    out += b'\0' * (-len(out) % 4)
    index[i] = len(views)
    views.append({**v, 'byteOffset': len(out)})
    out += data
out += b'\0' * (-len(out) % 4)
G['bufferViews'], G['buffers'] = views, [{'byteLength': len(out)}]
for o in G['accessors'] + G['images']:
    o['bufferView'] = index[o['bufferView']]
js = json.dumps(G, separators=(',', ':'), ensure_ascii=False).encode()
js += b' ' * (-len(js) % 4)
with open(A.dst, 'wb') as f:
    f.write(struct.pack('<4sII', b'glTF', 2, 28 + len(js) + len(out)) + struct.pack('<I4s', len(js), b'JSON') + js
            + struct.pack('<I4s', len(out), b'BIN\0') + out)
print(f'{A.dst}: {(28 + len(js) + len(out)) / 1e6:.2f} MB')
