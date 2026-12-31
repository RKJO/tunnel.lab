"""Biały manekin: `python3 tools/avatars/mannequin.py xbot-z-mixamo.glb public/models/xbot.glb`

X Bot jest różowy i nie ma twarzy. Skrypt zmienia kolory (biały korpus, szare stawy) i wycina z głowy ciemny pas
na wysokości oczu, żeby było widać, gdzie manekin patrzy. Kształt, kości i wagi bez zmian.
"""
import json
import struct
import sys

import numpy as np

raw = open(sys.argv[1], 'rb').read()
n = struct.unpack('<I', raw[12:16])[0]
G = json.loads(raw[20:20 + n])
B = raw[28 + n:]
G.pop('animations', None)      # siedem ruchów z Mixamo; pozę i tak nakłada retarget.js
DTYPE = {5121: np.uint8, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
COMPS = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
KEYS = ('POSITION', 'NORMAL', 'TEXCOORD_0', 'JOINTS_0', 'WEIGHTS_0')


def acc(i):
    a = G['accessors'][i]
    v = G['bufferViews'][a['bufferView']]
    c = COMPS[a['type']]
    return np.frombuffer(B, DTYPE[a['componentType']], a['count'] * c, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, c)


assert len(G['materials']) == 2, 'inny plik albo już poprawiony'
linear = lambda h: [round(((int(h[i:i + 2], 16) / 255 + 0.055) / 1.055) ** 2.4, 4) for i in (1, 3, 5)] + [1]
surface = next(p for m in G['meshes'] for p in m['primitives'] if 'Joints' not in G['materials'][p['material']]['name'])
for m in G['materials']:
    m['pbrMetallicRoughness'] = {'baseColorFactor': linear('#77797d' if 'Joints' in m['name'] else '#cfcdc8'),
                                 'metallicFactor': 0, 'roughnessFactor': 0.6}
G['materials'].append({'name': 'gaze', 'doubleSided': True,
                       'pbrMetallicRoughness': {'baseColorFactor': linear('#1b1c1f'), 'metallicFactor': 0, 'roughnessFactor': 0.25}})

# ---- pas na oczach ----
skin = G['skins'][0]
bones = np.array([G['nodes'][j]['name'].split(':')[-1] for j in skin['joints']])
data = [acc(surface['attributes'][k]) for k in KEYS]
P, N, _, J, W = data
head = bones[J[np.arange(len(P)), W.argmax(1)]] == 'Head'
low, top = P[head, 1].min(), P[head, 1].max()
axis = np.array([P[head, 0].mean(), 0, P[head, 2].mean()])
side = np.radians(66)
# Pas to przód głowy po dobrej stronie czterech płaszczyzn (dół, góra, dwie skroniowe). Trójkąty na jego brzegu są
# cięte dokładnie na płaszczyźnie; wybór całych trójkątów dawał zęby.
planes = [(np.array([0, 1, 0]), low + 0.49 * (top - low)), (np.array([0, -1, 0]), -(low + 0.65 * (top - low)))]
for sg in (1, -1):
    d = np.array([sg * np.cos(side), 0, np.sin(side)])
    planes.append((d, d @ axis))
rows = [list(r) for r in zip(*data)]      # wierzchołek = [położenie, normalna, uv, kości, wagi]
made = {}


def cut(a, b, da, db, plane):
    """Nowy wierzchołek na przecięciu krawędzi z płaszczyzną; kości i wagi z bliższego końca (głowa to jedna kość)."""
    key = (min(a, b), max(a, b), plane)
    if key not in made:
        t = da / (da - db)
        near = rows[a] if t < 0.5 else rows[b]
        rows.append([x + (y - x) * t for x, y in zip(rows[a][:3], rows[b][:3])] + near[3:])
        made[key] = len(rows) - 1
    return made[key]


fan = lambda poly: [[poly[0], poly[k], poly[k + 1]] for k in range(1, len(poly) - 1)]
tri = acc(surface['indices']).reshape(-1, 3).astype(int)
front = head[tri].all(1) & (N[tri][:, :, 2].mean(1) > 0)
rest, gaze = tri[~front].tolist(), []
for poly in tri[front].tolist():
    for k, (d, at) in enumerate(planes):
        dist = [d @ rows[i][0] - at for i in poly]
        inside, outside = [], []
        for i, a in enumerate(poly):
            b, da, db = poly[(i + 1) % len(poly)], dist[i], dist[(i + 1) % len(poly)]
            (inside if da >= 0 else outside).append(a)
            if (da >= 0) != (db >= 0):
                new = cut(a, b, da, db, k)
                inside.append(new)
                outside.append(new)
        rest += fan(outside)
        poly = inside
    gaze += fan(poly)
print(f'głowa {low:.3f}–{top:.3f}, pas: {len(gaze)} trójkątów, nowych wierzchołków: {len(rows) - len(P)}')

# ---- zapis: tylko używane dane ----
blob, views, accessors = bytearray(), [], []


def add(values, like, target=None):
    a = {k: v for k, v in like.items() if k not in ('bufferView', 'byteOffset')}
    blob.extend(b'\0' * (-len(blob) % 4))
    views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': values.nbytes} | ({'target': target} if target else {}))
    accessors.append(a | {'bufferView': len(views) - 1, 'count': values.size // COMPS[a['type']]})
    blob.extend(values.tobytes())
    return len(accessors) - 1


index = {'componentType': 5125, 'type': 'SCALAR'}
for m in G['meshes']:
    for p in list(m['primitives']):
        old = {k: G['accessors'][i] for k, i in p['attributes'].items()}
        if p is surface:
            p['attributes'] = {k: add(np.array([r[i] for r in rows], DTYPE[old[k]['componentType']]), old[k], 34962)
                               for i, k in enumerate(KEYS)}
            m['primitives'].append({**p, 'indices': add(np.array(gaze, np.uint32), index, 34963), 'material': 2})
            p['indices'] = add(np.array(rest, np.uint32), index, 34963)
        else:
            p['attributes'] = {k: add(acc(i), old[k], 34962) for k, i in p['attributes'].items()}
            p['indices'] = add(acc(p['indices']), G['accessors'][p['indices']], 34963)
for s in G['skins']:
    s['inverseBindMatrices'] = add(acc(s['inverseBindMatrices']), G['accessors'][s['inverseBindMatrices']])
G['bufferViews'], G['accessors'], G['buffers'] = views, accessors, [{'byteLength': len(blob)}]
js = json.dumps(G, separators=(',', ':'), ensure_ascii=False).encode()
js += b' ' * (-len(js) % 4)
blob += b'\0' * (-len(blob) % 4)
G['buffers'][0]['byteLength'] = len(blob)
with open(sys.argv[2], 'wb') as f:
    f.write(struct.pack('<4sII', b'glTF', 2, 28 + len(js) + len(blob)) + struct.pack('<I4s', len(js), b'JSON') + js
            + struct.pack('<I4s', len(blob), b'BIN\0') + blob)
