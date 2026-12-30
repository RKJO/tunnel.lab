"""Dosadza widzów w widownia.json tak, żeby nikt nie stał za flyerem ani przed nim w stałych ujęciach. dosadz.py <ilu> [ziarno]"""

import json
import math
import os
import random
import sys

from uklad import SOFAS

HERE = os.path.dirname(os.path.abspath(__file__))
FILE = os.path.join(HERE, 'widownia.json')
# Oko kamery (x, y, z): Swobodna, Przód, Bok, drzwi, drzwi na telefonie, sędziowie 75° i 255°.
P = lambda deg, r, y: (r * math.cos(math.radians(deg)), y, r * math.sin(math.radians(deg)))  # noqa: E731
CAMS = [P(165, 10, 2), (0, 2.2, 6), (6, 2.2, 0), P(45, 2.6, 1.7), P(45, 4.2, 1.7), P(75, 4, 2), P(255, 4, 2)]
# Strefy: (x0, x1, z0, z1, waga, pozy)
ZONES = [(-6.5, 1.5, 4.6, 8.6, 5, ('stand', 'clap', 'stand_phone', 'cheer', 'stand_arms')),
         (5.4, 8.4, 3.8, 8.8, 3, ('stand', 'clap', 'stand_phone', 'stand_arms')),
         (-9.5, -4.2, -8.0, -4.6, 2, ('stand', 'stand_phone', 'clap', 'cheer')),
         (-5.2, -2.6, -4.2, 4.2, 3, ('sit_floor',)),
         (2.8, 6.6, -7.6, -4.6, 2, ('clap', 'stand', 'stand_phone'))]


def free(x, z, pose, people):
    r = math.hypot(x, z)
    if r < (3.6 if pose == 'sit_floor' else 3.3):
        return False
    if any(math.hypot(x - sx, z - sz) < 1.2 for _, sx, sz, *_ in SOFAS):
        return False
    if any(math.hypot(x - p['x'], z - p['z']) < (.8 if 'sit' in pose + p['pose'] else .58) for p in people):
        return False
    along, across = (x + z) * math.sqrt(.5), abs(x - z) * math.sqrt(.5)
    if along > 0 and across < 1.7 and along < 6.4:  # śluza i jej kolejka
        return False
    top = 1.0 if pose == 'sit_floor' else 2.05
    for cx, cy, cz in CAMS:
        d = math.hypot(x - cx, z - cz)
        if d < 2.4:
            return False
        axis = math.hypot(cx, cz)
        turn = abs((math.atan2(z - cz, x - cx) - math.atan2(-cz, -cx) + math.pi) % (2 * math.pi) - math.pi)
        if turn > math.atan2(1.35, axis) + math.atan2(.35, d):
            continue
        # linia od oka przez dół flyera (0,9 m) na wysokości tej osoby
        if cy + (.9 - cy) * d / axis < top and not (d < axis and cy + (.9 - cy) * d / axis > top):
            return False
    return True


def main():
    n, rnd = int(sys.argv[1]), random.Random(int(sys.argv[2]) if len(sys.argv) > 2 else 5)
    people = json.load(open(FILE))
    added = tries = 0
    while added < n and tries < 40000:
        tries += 1
        x0, x1, z0, z1, _, poses = rnd.choices(ZONES, [z[4] for z in ZONES])[0]
        x, z, pose = rnd.uniform(x0, x1), rnd.uniform(z0, z1), rnd.choice(poses)
        near = min((math.hypot(x - p['x'], z - p['z']) for p in people), default=0)
        if near > 1.15 or not free(x, z, pose, people):  # ludzie stoją w grupach
            continue
        people.append(dict(x=round(x, 2), z=round(z, 2), yaw=round(math.degrees(math.atan2(-x, -z)), 1), pose=pose, seatY=0))
        added += 1
    json.dump(people, open(FILE, 'w'), indent=0)
    print('dosadzonych', added, 'razem', len(people))


main()
