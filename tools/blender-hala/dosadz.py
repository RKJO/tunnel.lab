"""Rozsadza widzów „Zawodów” i zapisuje widownia.json: trybuna, krąg na podłodze, pufy, grupy stojące, obsługa.

  python dosadz.py [ziarno]        układ od nowa (z seats: `uklad.SEATS`, trybuna: `uklad.TRIBUNE`, meble: prawdziwe bryły)
  python dosadz.py --sprawdz       wypisuje błędy w widownia.json (nakładanie, meble, ściany, zasłonięty flyer); kod 1, gdy są

Zasady: nikt nie STOI w wycinku kamery startowej (165° ± 22°, r > 3) ani tuż przed flyerem i za nim (r < 7) w stałych ujęciach.
"""

import collections
import json
import math
import os
import random
import sys

import numpy as np

import uklad as U

HERE = os.path.dirname(os.path.abspath(__file__))
FILE = os.path.join(HERE, 'widownia.json')
# Kamery: (kąt, promień) od osi komory: Swobodna, Przód, Bok, sędziowie 75°, 165°, 255°.
CAMS = [(165, 10), (90, 6), (0, 6), (75, 4), (165, 4), (255, 4), (45, 6)]  # ostatnia: patrząc od śluzy
PHONE, HALF_VIEW = (-10.91, 2.92), 13.2  # kadr startowy na telefonie: oko i pół szerokości w stopniach
CALM = (-4.3, -1.5)  # z: dwa dolne rzędy trybuny za flyerem zostają puste
START, CELL = 165, .05
T = U.TRIBUNE
# Rodzaje mebli: jak głęboko od środka siedzi człowiek (biodra), ile osób i jak szeroko.
SPOTS = {'sofa': [(-.37, .47), (.37, .47)], 'round': [(0, .27)], 'hex': [(0, .18)], 'drum': [(0, .02)], 'cube': [(0, -.03)], 'bench': [(0, 0)], 'bean': [(0, .08)]}
HALF = {'sit_back': .40, 'sit_cheer': .43}  # pół szerokości siedzącego; reszta .28


def deg(x, z):
    return math.degrees(math.atan2(z, x)) % 360


def polar(a, r):
    return r * math.cos(math.radians(a)), r * math.sin(math.radians(a))


def wrap(a):
    return (a + 180) % 360 - 180


def to_tunnel(x, z, tx=0.0, tz=0.0):
    return math.degrees(math.atan2(tx - x, tz - z))


def solid():
    """Rzut brył mebli i ścian (wysokość 0,1–1,9 m) na siatkę 5 cm: tu nikt nie stoi."""
    x0, z0 = U.X0 - .5, U.Z0 - .5
    nx, nz = int((U.X1 - U.X0 + 1) / CELL), int((U.Z1 - U.Z0 + 1) / CELL)
    g = np.zeros((nx, nz), bool)
    for c in U.build().charts + U.event_props().charts:
        p = np.asarray(c.pos, float)
        for f in c.faces:
            q = p[list(f)]
            if q[:, 1].max() < .1 or q[:, 1].min() > 1.9 or c.group in ('ext', 'dno'):
                continue
            lo, hi = q.min(0), q.max(0)
            if max(hi[0] - lo[0], hi[2] - lo[2]) < CELL * 2:
                pts = q[:, [0, 2]]
            else:  # gęste próbki z wachlarza trójkątów
                pts = []
                for i in range(1, len(q) - 1):
                    n = int(max(np.linalg.norm(q[i] - q[0]), np.linalg.norm(q[i + 1] - q[0]), np.linalg.norm(q[i + 1] - q[i])) / .04) + 2
                    n = min(n, 400)
                    if n > 60 and abs(np.linalg.norm(np.cross((q[i] - q[0])[[0, 2]].tolist() + [0], (q[i + 1] - q[0])[[0, 2]].tolist() + [0]))) < 1e-6:
                        t = np.linspace(0, 1, n)[:, None]
                        a = [q[0], q[i], q[i + 1]]
                        pts += [(a[j] * (1 - t) + a[(j + 1) % 3] * t)[:, [0, 2]] for j in range(3)]
                        continue
                    s, t = np.meshgrid(np.linspace(0, 1, n), np.linspace(0, 1, n))
                    m = s + t <= 1.0001
                    s, t = s[m][:, None], t[m][:, None]
                    v = q[0] + s * (q[i] - q[0]) + t * (q[i + 1] - q[0])
                    v = v[(v[:, 1] > .1) & (v[:, 1] < 1.9)]
                    pts.append(v[:, [0, 2]])
                pts = np.vstack(pts)
            i, j = ((pts[:, 0] - x0) / CELL).astype(int), ((pts[:, 1] - z0) / CELL).astype(int)
            ok = (i >= 0) & (j >= 0) & (i < nx) & (j < nz)
            g[i[ok], j[ok]] = True
    return g


SOLID = solid()
SEATS = {s[0]: (s[1], s[2], s[4]) for s in U.SEATS}


def chairs():
    """Krzesła sędziów i operatora: środki z tych samych wzorów co `meble.judges` i `meble.console`."""
    out = [(c[0], c[1]) for c in {tuple(c.occ) for c in U.event_props().charts if abs(c.occ[2] - .3) < 1e-6 and abs(c.occ[3] - 1) < 1e-6}]
    x, z = 5.55, 2.85
    a = math.atan2(-x, -z)
    return out + [(x - .68 * math.sin(a) + .08 * math.cos(a), z - .68 * math.cos(a) - .08 * math.sin(a))]


CHAIRS = chairs()


def clear(x, z, r):
    """Czy koło o promieniu r nie dotyka mebla ani ściany."""
    n = int(r / CELL) + 1
    i, j = int((x - U.X0 + .5) / CELL), int((z - U.Z0 + .5) / CELL)
    d = np.arange(-n, n + 1)
    a, b = np.meshgrid(d, d, indexing='ij')
    m = np.hypot(a, b) * CELL <= r
    i, j = i + a[m], j + b[m]
    if i.min() < 0 or j.min() < 0 or i.max() >= SOLID.shape[0] or j.max() >= SOLID.shape[1]:
        return False
    return not SOLID[i, j].any()


def cut(x, z, half=.46):
    """Brzeg kadru telefonu przecina osobę na pół (bliżej niż 12 m od oka)."""
    ex, ez = PHONE
    d = math.hypot(x - ex, z - ez)
    off = abs(wrap(math.degrees(math.atan2(z - ez, x - ex) - math.atan2(-ez, -ex))))
    return d < 12 and abs(off - HALF_VIEW) < math.degrees(math.atan2(half, d))


def feet_cut(p):
    """To samo dla wyciągniętych stóp siedzących: sam but w rogu kadru wygląda jak śmieć."""
    t = math.radians(p['yaw'])
    reach = (.3, .55, .8) if p.get('kto') in ('p12', 'p15', 'p37') else (.3, .5, .7) if low(p) else (.1,)
    return any(cut(p['x'] + d * math.sin(t), p['z'] + d * math.cos(t), .24) for d in reach)


def belly(p):
    """Pas za brzuchem flyera w ujęciu Przód: nikt tam nie siedzi i nie sięga nogami."""
    t = math.radians(p['yaw'])
    return p['z'] < 0 and any(abs(p['x'] + d * math.sin(t)) < 1.1 + .25 * (d == 0) for d in (0, .6))


def low(p):
    return 'sit' in p['pose'] or 'floor' in p['pose']


def corridor(x, z):
    """Stojący przeszkadza w stałym ujęciu: przed flyerem albo tuż za nim."""
    r = math.hypot(x, z)
    if r > 3 and abs(wrap(deg(x, z) - START)) < 22:
        return 'wycinek startowy'
    along, across = x * math.sqrt(.5) + z * math.sqrt(.5), abs(x - z) * math.sqrt(.5)
    if 0 < along < 5.35 and across < 1.5:
        return 'śluza'
    if r >= 7:
        return None
    for a, d in CAMS:
        ux, uz = polar(a, 1)
        along, across = x * ux + z * uz, abs(x * uz - z * ux)  # along > 0: po stronie kamery
        if across < (1.15 if along > 0 else .65 * (d - along) / d + .25):
            return f'ujęcie {a}°'
    return None


def standing_ok(x, z, people, gap=.62):
    if math.hypot(x, z) < 4.55 or (x > T['x'] - .45 and z < T['z1'] + .4) or not clear(x, z, .27) or corridor(x, z) or cut(x, z):
        return False
    return all(math.hypot(x - p['x'], z - p['z']) > (.80 if low(p) else gap) for p in people)


def make(x, z, yaw, pose, look=0, **kw):
    return dict(x=round(x, 2), z=round(z, 2), yaw=round(wrap(yaw), 1), pose=pose, seatY=kw.pop('seatY', 0), y=round(kw.pop('y', 0), 2), look=round(look, 1), **kw)


# --- trybuna ----------------------------------------------------------------------------------------
def tribune(rnd, people):
    """Paczki po 2–4 osoby z przerwami; stopy na stopniu niżej. Im wyżej i dalej od środka, tym luźniej."""
    bag = []
    base = (['sit_sofa'] * 17 + ['sit_phone'] * 7 + ['sit_clap'] * 5 + ['sit_talk'] * 5 + ['sit_back'] * 4 + ['sit_cheer'] * 3 + ['sit_teen'] * 4)
    for k in range(T['rows']):
        free = CALM if k < 2 else (T['aisle'][0] - .08, T['aisle'][1] + .08)
        for z0, z1 in ((T['z0'] + .35, free[0] - .30), (free[1] + .30, T['z1'] - .35)):
            z = z0 + rnd.uniform(0, .45)
            left = rnd.choice((2, 3, 3, 4))
            prev = None
            while z < z1:
                if not bag:
                    bag = base[:]
                    rnd.shuffle(bag)
                x = T['x'] + k * T['tread'] + .33 + rnd.uniform(-.03, .05)
                under = [p for p in people if abs(p['x'] - x + T['tread']) < .3]
                pick = next((i for i, q in enumerate(bag) if not (prev and q == prev['pose'] and q != 'sit_sofa')
                             and not (q == 'sit_back' and k < 3) and not (q == 'sit_talk' and left < 2)), 0)
                pose = bag.pop(pick)
                x += .07 * (pose == 'sit_back')  # wyciągnięte nogi
                if prev:
                    z = max(z, prev['z'] + HALF.get(prev['pose'], .29) + HALF.get(pose, .29) + rnd.uniform(.0, .07))
                    if z > z1:
                        break
                want = to_tunnel(x, z)
                turn = max(-16, min(16, wrap(want + 90) * .6))
                p = make(x, z, -90 + turn, pose, wrap(want + 90 - turn), y=T['rise'] * k, seatY=T['rise'], nod=6 + 1.5 * k)
                if pose == 'sit_talk':  # do sąsiada po stronie rosnącego z: przodem do −X lewa ręka wskazuje +z
                    p.update(side='L', look=round(rnd.uniform(0, 14), 1), nod=0)
                elif prev and prev['pose'] == 'sit_talk' and pose in ('sit_sofa', 'sit_teen'):
                    p.update(look=round(rnd.uniform(28, 46), 1) * -1, nod=0)
                people.append(p)
                prev = p
                left -= 1
                z += .56
                if left <= 0:  # przerwa między paczkami: jedno albo dwa puste miejsca
                    z += rnd.choice((.35, .45, .6))
                    left, prev = rnd.choice((2, 2, 3, 4)), None


# --- podłoga ----------------------------------------------------------------------------------------
FLOOR_RING = [(96, 137, 3.50), (146, 187, 3.50), (195, 237, 3.52), (72, 94, 3.52), (238, 252, 3.52), (287, 322, 4.02), (74, 94, 4.36), (100, 144, 4.36), (150, 187, 4.36), (198, 232, 4.36)]  # kąty i promień
# (poza, sylwetka, pół szerokości): wyciągnięte nogi, podparcie z tyłu i kask potrzebują więcej miejsca i pierwszego rzędu
LEGS = [('sit_floor', 'p12', .36), ('sit_floor', 'p15', .46), ('floor_suit', 'p37', .58)]
CROSS = [('sit_floor', 'p13', .36), ('sit_floor', 'p14', .36), ('floor_clap', 'p36', .36), ('floor_kid', 'p35', .35)]


def floor(rnd, people):
    seated = []
    for a0, a1, r in FLOOR_RING:
        back = r > 4.2
        a, left, prev = a0 + rnd.uniform(0, 3), rnd.choice((3, 4)), None
        while a < a1:
            rr = r + rnd.uniform(-.06, .08)
            x, z = polar(a, rr)
            bag = CROSS if back else LEGS + CROSS
            count = collections.Counter(s[3] for s in seated)
            near = {s[3] for s in seated if math.hypot(x - s[0], z - s[1]) < 1.75}
            fits = [q for q in bag if q[1] not in near and all(math.hypot(x - s[0], z - s[1]) > (q[2] + s[2] if s[4] == back else .86) for s in seated)]
            # drugi rząd patrzy w przerwach między głowami pierwszego
            behind = back and any(s[4] != back and abs(wrap(a - deg(s[0], s[1]))) < 5 for s in seated)
            if not fits or behind or cut(x, z) or not clear(x, z, .24) or any(math.hypot(x - p['x'], z - p['z']) < .8 for p in people if not p.get('_f')):
                a += 1
                continue
            pose, who, half = min(fits, key=lambda q: count[q[1]] + rnd.random() * .9)
            turn = rnd.uniform(-12, 12)
            people.append(make(x, z, to_tunnel(x, z) + turn, pose, -turn + rnd.uniform(-10, 10), kto=who, _f=1, **(dict(team=len(seated)) if 'suit' in pose else {})))
            if feet_cut(people[-1]) or belly(people[-1]):
                people.pop()
                a += 1
                continue
            seated.append((x, z, half, who, back))
            left -= 1
            a += math.degrees(.55 / r)
            if left <= 0:
                a, left = a + rnd.uniform(5, 9), rnd.choice((2, 3))
    for p in people:
        p.pop('_f', None)


# --- pufy i ławka -----------------------------------------------------------------------------------
# Kto siedzi gdzie: (mebel, które miejsce, poza). Reszta mebli zostaje wolna.
SIT = [('S1', 0, 'sit_phone'), ('S2', 0, 'sit_sofa'), ('S2', 1, 'sit_talk'), ('S3', 0, 'sit_sofa'), ('S3', 1, 'sit_sofa'),
       ('W1', 0, 'sit_clap'), ('W1', 1, 'sit_sofa'), ('W2', 0, 'sit_sofa'), ('W2', 1, 'sit_teen'), ('W3', 0, 'sit_talk'), ('W4', 1, 'sit_sofa'), ('W4', 0, 'sit_phone'),
       ('W7', 0, 'sit_phone'), ('W9', 0, 'sit_sofa'), ('E1', 1, 'sit_suit'), ('E1', 0, 'sit_suit'), ('E2', 0, 'sit_sofa'),
       ('N1', 0, 'floor_kid'), ('L1', 0, 'sit_sofa'), ('L2', 0, 'sit_clap'), ('L4', 0, 'sit_phone'), ('L5', 0, 'sit_sofa'),
       ('C3', 0, 'sit_talk'), ('C3', 1, 'sit_sofa'), ('D1', 0, 'sit_talk'), ('D2', 0, 'sit_sofa'), ('D4', 0, 'sit_talk'), ('N3', 0, 'floor_clap'), ('A2', 0, 'sit_talk'), ('A2', 1, 'sit_sofa')]
ROUND = ('D1', 'D2', 'D3', 'D4')


def poufs(rnd, people):
    rot = {s[0]: (s[3], s[4]) for s in U.SOFAS}
    for sid, x, z, y, r in U.SEATS:
        rot.setdefault(sid, (to_tunnel(x, z), 'bench'))
        a, kind = rot[sid]
        if kind in ('round', 'hex', 'drum', 'cube') and sid not in ROUND:
            a = to_tunnel(x, z)
        for sid2, k, pose in SIT:
            if sid2 != sid:
                continue
            dx, dz = SPOTS[kind][k] if sid != 'S3' else ((-.30, .20), (.30, .20))[k]
            t = math.radians(a)
            px, pz = x + dx * math.cos(t) + dz * math.sin(t), z - dx * math.sin(t) + dz * math.cos(t)
            want = wrap(to_tunnel(px, pz) - a)
            if sid in ROUND:  # przy stoliku: do siebie, nie do tunelu
                want = 0
            p = make(px, pz, a + max(-14, min(14, want)), pose, max(-45, min(45, want - max(-14, min(14, want)))), seatY=y, mebel=sid)
            if 'floor' in pose:  # po turecku na worku
                p.update(y=round(y - .02, 2), seatY=0)
            if pose == 'sit_talk':
                p.update(side='L' if dx < 0 else 'R', look=0)
            if sid == 'S3':  # plecy w dolnym brzegu kadru telefonu; niskie sylwetki, żeby reguła znikania ich nie chowała
                p.update(kto=('p10', 'p25')[k])
            if sid == 'W3':
                p['koszulka'] = '#466585'
            if pose == 'sit_suit':
                p['team'] = 0
            people.append(p)
    # sędziowie za stołem (krzesła z `meble.judges`), nogi pod blatem
    x, z = 5.05, -4.55
    a = to_tunnel(x, z)
    t = math.radians(a)
    for i, pose in enumerate(('sit_sofa', 'sit_sofa', 'sit_sofa')):
        dx, dz = (i - 1) * .75, -.59
        people.append(make(x + dx * math.cos(t) + dz * math.sin(t), z - dx * math.sin(t) + dz * math.cos(t), a, pose, 0, seatY=.50, mebel='sedzia',
                           kto=('p17', 'p11', 'p10')[i], occ=[5.05, -4.55, 1.225, 1.25]))
    # operator tunelu przy pulpicie (`meble.console`)
    x, z = 6.09, 3.22
    people.append(make(x, z, to_tunnel(x, z), 'sit_sofa', 0, seatY=.50, mebel='sedzia', kto='p17', occ=[5.55, 2.85, 1.0, 1.32]))


# --- stojący ----------------------------------------------------------------------------------------
WATCH = ['stand_phone', 'stand_arms', 'clap', 'stand_phone', 'cheer', 'drink', 'stand_phone', 'clap', 'stand_arms']
CHAT = ['talk', 'drink', 'stand_arms', 'text']
CROWD = [  # (rodzaj, x, z, ile, pozy albo None, dodatki): 'widok' = patrzą na lot, 'kolo' = rozmawiają
    ('widok', -1.9, 8.3, 2, ['stand_phone', 'stand_arms'], dict(kto='p07', koszulka='#7a4a5c')), ('widok', -5.2, 8.6, 2, ['clap', 'stand_phone'], {}), ('widok', -4.5, 7.4, 2, ['cheer', 'teen'], {}), ('widok', -8.3, 5.9, 2, ['stand_phone', 'clap'], {}),   # za ławką i dalej od kadru
    ('kolo', 2.4, 7.3, 2, ['drink', 'talk'], {}), ('kolo', 3.3, 9.0, 3, None, {}), ('widok', 6.7, 5.2, 3, None, {}),       # od płytek do baru
    ('kolo', 8.5, 7.2, 3, None, {}),                                                                                    # przy barze
    ('widok', 3.0, -5.7, 3, ['stand_phone', 'clap', 'teen'], {}), ('kolo', -8.6, -6.3, 3, None, {}), ('kolo', -9.9, 9.0, 2, ['talk', 'drink'], {}),
    ('widok', 4.15, 4.55, 3, ['suit', 'suit', 'suit'], dict(team=1)),                                                   # następna drużyna przed śluzą
]
# kamera → wspólny obrys z operatorem, ten sam co w `uklad.event_props` (M.tripod_camera)
CAMERAS = {(-5.85, -2.55): [-6.08, -2.66, .80, 1.95], (7.1, .95): [7.39, .97, .84, 1.95]}
CREW = [(-6.47, -2.85, 'stand', 'p03'), (7.85, 1.0, 'stand', 'p01'), (4.1, -6.35, 'judge', None), (2.35, 5.0, 'judge', None),  # operatorzy kamer, sędzia liniowy, obsługa drzwi
        (11.3, 6.7, 'talk', 'bar'), (11.4, 8.7, 'drink', 'bar')]


def groups(rnd, people):
    for x, z, pose, who in CREW:
        if who == 'bar':  # obsługa za ladą, twarzą do gości
            people.append(make(x, z, -90, pose, rnd.uniform(-12, 12), koszulka='#b3262c'))
            continue
        for k in range(400):
            q = (x + rnd.gauss(0, .004 * k), z + rnd.gauss(0, .004 * k))
            if standing_ok(*q, people):
                gear = next((c for c in CAMERAS if math.hypot(q[0] - c[0], q[1] - c[1]) < 1.2), None)
                occ = dict(occ=CAMERAS[gear]) if gear else {}
                people.append(make(*q, to_tunnel(*q), pose, 0, **occ, **(dict(kto=who) if who else {})))
                break
        else:
            print('brak miejsca dla obsługi', x, z)
    n = 0
    for kind, cx, cz, count, poses, extra in CROWD:
        mine = []
        for i in range(count):
            pose = poses[i % len(poses)] if poses else (CHAT if kind == 'kolo' else WATCH)[(n + i * (1 if kind == 'kolo' else 3)) % (len(CHAT) if kind == 'kolo' else len(WATCH))]
            for k in range(900):
                spread = .35 + .0012 * k
                if kind == 'kolo':  # krąg ~0,45–0,6 m wokół środka, otwarty ku tunelowi
                    a = to_tunnel(cx, cz) + 180 + (i - (count - 1) / 2) * 290 / count + rnd.gauss(0, 9)
                    rr = .56 + rnd.gauss(0, .05) + .0006 * k
                    x, z = cx + rr * math.sin(math.radians(a)), cz + rr * math.cos(math.radians(a))
                else:
                    x, z = cx + rnd.gauss(0, spread), cz + rnd.gauss(0, spread)
                if not standing_ok(x, z, people):
                    continue
                if mine and kind != 'kolo' and min(math.hypot(x - p['x'], z - p['z']) for p in mine) > .95:
                    continue
                want = to_tunnel(x, z)
                if kind == 'kolo':
                    yaw = to_tunnel(x, z, cx, cz)
                    look = wrap(want - yaw) if rnd.random() < .35 else 0
                    look = max(-45, min(45, look))
                    if pose == 'talk':
                        yaw -= 10
                else:
                    turn = rnd.uniform(-20, 20)
                    yaw, look = want + turn, -turn
                    if rnd.random() < .16 and mine and 'phone' not in pose:  # zagaduje sąsiada
                        look = max(-50, min(50, wrap(to_tunnel(x, z, mine[-1]['x'], mine[-1]['z']) - yaw)))
                p = make(x, z, yaw, pose, look, **(extra if 'kto' not in extra or not mine else {}))  # wymuszona sylwetka: tylko pierwsza osoba
                people.append(p)
                mine.append(p)
                break
            else:
                print('brak miejsca', kind, cx, cz, pose)
        n += count
    # rodzice z nastolatkami
    for i, p in enumerate([p for p in people if p['pose'] == 'stand_phone']):
        if i % 4 == 1:
            p['pose'] = 'teen'


def zone(p):
    if p.get('mebel'):
        return 'sędziowie i operator' if p['mebel'] == 'sedzia' else 'pufy i ławka'
    if p['y'] > 0 or (p['x'] > T['x'] and low(p)):
        return 'trybuna'
    return 'podłoga' if low(p) else 'stojący'


def check(people):
    bad = []
    for i, p in enumerate(people):
        if p.get('mebel') == 'sedzia' and not any(math.hypot(p['x'] - c[0], p['z'] - c[1]) < .12 for c in CHAIRS):
            bad.append(f"{i} {p['pose']} ({p['x']}, {p['z']}): krzesło stoi gdzie indziej")
        if p.get('mebel') not in (None, 'sedzia') and p['mebel'] not in SEATS:
            bad.append(f"{i}: nie ma mebla {p['mebel']}")
        elif p.get('mebel') in SEATS and math.hypot(p['x'] - SEATS[p['mebel']][0], p['z'] - SEATS[p['mebel']][1]) > SEATS[p['mebel']][2]:
            bad.append(f"{i} {p['pose']}: poza meblem {p['mebel']}")
        w = f"{i} {p['pose']} ({p['x']}, {p['z']})"
        for q in people[:i]:
            d = math.hypot(p['x'] - q['x'], p['z'] - q['z'])
            lim = .5 if not low(p) and not low(q) else .55
            if d < lim:
                bad.append(f'{w} i {q["pose"]} ({q["x"]}, {q["z"]}): {d:.2f} m')
        if not (U.X0 + .3 < p['x'] < 14.45 and U.Z0 + .3 < p['z'] < U.Z1 - .3):
            bad.append(w + ': poza salą')
        on = zone(p)
        if belly(p):
            bad.append(w + ': za flyerem w ujęciu Przód')
        if on != 'trybuna' and p.get('mebel') != 'sedzia' and p.get('mebel') != 'S3' and (cut(p['x'], p['z'], .42) or feet_cut(p)):
            bad.append(w + ': ucięty brzegiem kadru telefonu')
        if on == 'stojący':
            if not clear(p['x'], p['z'], .22):
                bad.append(w + ': w meblu')
            if p['x'] > T['x'] - .35 and p['z'] < T['z1'] + .4:
                bad.append(w + ': w trybunie')
            if corridor(p['x'], p['z']):
                bad.append(w + ': zasłania, ' + corridor(p['x'], p['z']))
        elif on == 'podłoga':
            r = math.hypot(p['x'], p['z'])
            if not 3.35 < r < 4.5:
                bad.append(w + f': r {r:.2f} poza kręgiem')
            if not clear(p['x'], p['z'], .20):
                bad.append(w + ': w meblu')
        elif on == 'trybuna':
            k = round(p['y'] / T['rise'])
            if not .2 < p['x'] - T['x'] - k * T['tread'] < .5 or abs(p['seatY'] - T['rise']) > .01:
                bad.append(w + ': nie na stopniu')
            if T['aisle'][0] - .3 < p['z'] < T['aisle'][1] + .3 or not T['z0'] + .25 < p['z'] < T['z1'] - .25:
                bad.append(w + ': w przejściu albo za krawędzią')
            if k < 2 and CALM[0] < p['z'] < CALM[1]:
                bad.append(w + ': na tle flyera')
    return bad


def main():
    if '--sprawdz' not in sys.argv:
        rnd, people = random.Random(int(sys.argv[1]) if len(sys.argv) > 1 else 25), []
        poufs(rnd, people)
        floor(rnd, people)
        groups(rnd, people)
        tribune(rnd, people)
        with open(FILE, 'w') as f:
            f.write('[\n' + ',\n'.join(json.dumps(p, ensure_ascii=False) for p in people) + '\n]\n')
    people = json.load(open(FILE))
    print('razem', len(people), dict(collections.Counter(zone(p) for p in people)))
    print('pozy', dict(collections.Counter(p['pose'] for p in people)))
    bad = check(people)
    print('\n'.join('BŁĄD ' + b for b in bad) or 'sprawdzone: bez błędów')
    sys.exit(bool(bad))


if __name__ == '__main__':
    main()
