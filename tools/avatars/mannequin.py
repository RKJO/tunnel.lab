"""Biały manekin: `python3 tools/avatars/mannequin.py xbot-z-mixamo.glb public/models/xbot.glb`

X Bot jest różowy. Skrypt zmienia kolory (biały korpus, szare stawy) i wyrzuca animacje. Kształt, kości i wagi bez zmian.
Ciemny pas na oczach był tu do 2026-12-31, właściciel kazał go usunąć.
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


def acc(i):
    a = G['accessors'][i]
    v = G['bufferViews'][a['bufferView']]
    c = COMPS[a['type']]
    return np.frombuffer(B, DTYPE[a['componentType']], a['count'] * c, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, c)


assert len(G['materials']) == 2, 'inny plik albo już poprawiony'
linear = lambda h: [round(((int(h[i:i + 2], 16) / 255 + 0.055) / 1.055) ** 2.4, 4) for i in (1, 3, 5)] + [1]
for m in G['materials']:
    m['pbrMetallicRoughness'] = {'baseColorFactor': linear('#77797d' if 'Joints' in m['name'] else '#cfcdc8'),
                                 'metallicFactor': 0, 'roughnessFactor': 0.6}

# ---- zapis: tylko używane dane ----
blob, views, accessors = bytearray(), [], []


def add(values, like, target=None):
    a = {k: v for k, v in like.items() if k not in ('bufferView', 'byteOffset')}
    blob.extend(b'\0' * (-len(blob) % 4))
    views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': values.nbytes} | ({'target': target} if target else {}))
    accessors.append(a | {'bufferView': len(views) - 1, 'count': values.size // COMPS[a['type']]})
    blob.extend(values.tobytes())
    return len(accessors) - 1


for m in G['meshes']:
    for p in m['primitives']:
        p['attributes'] = {k: add(acc(i), G['accessors'][i], 34962) for k, i in p['attributes'].items()}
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
