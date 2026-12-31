"""Invented low-poly spectators for tunnel.lab, built from MakeHuman/MPFB2 CC0 asset data.
Run:  MPFB_DATA=... LUDZIE_OUT=... python ludzie.py [--only p01,p05] [--no-render]
Outputs (next to this script): people.blend, people.json, sheet-*.png
Deterministic: every random number comes from a per-variant seed.

Conventions: metres, Z up, facing -Y, person's left = +X.
Origin = floor point (z=0) under the hips. sit_sofa: seat plane z=0.45, feet on z=0.
sit_floor: buttocks and feet on z=0.
"""
import sys, os, json, gzip, math, collections
import numpy as np
from scipy.spatial.transform import Rotation as Rot
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter, median_filter
import bpy, bmesh
from mathutils import Vector
from mathutils.bvhtree import BVHTree

OUT = os.environ.get('LUDZIE_OUT', os.path.dirname(os.path.abspath(__file__)))
D = os.environ.get('MPFB_DATA', 'mpfb2/src/mpfb/data').rstrip('/') + '/'  # github.com/makehumancommunity/mpfb2, zasoby CC0
SLOTS = ['skin', 'hair', 'top', 'bottom', 'shoes', 'phone', 'screen', 'panel', 'prop']  # panel: kontrastowy klin kombinezonu, prop: kask, kubek
X, Y, Z = np.eye(3)
UP = Z


def nz(v):
    v = np.asarray(v, float)
    return v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-12)


def ss(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# ------------------------------------------------------------------ base data
def load_base():
    V, F, g = [], collections.defaultdict(list), None
    with open(D + '3dobjs/base.obj') as fh:
        for l in fh:
            s = l.split()
            if not s:
                continue
            if s[0] == 'v':
                V.append([float(a) for a in s[1:4]])
            elif s[0] == 'g':
                g = s[1]
            elif s[0] == 'f':
                F[g].append([int(a.split('/')[0]) - 1 for a in s[1:]])
    return np.array(V), F


BV, BF = load_base()
W = json.load(open(D + 'rigs/standard/weights.default.json'))['weights']
RIG = json.load(open(D + 'rigs/standard/rig.default.json'))
RIG = RIG.get('bones', RIG)
BONES = []


def _order(b):
    if b in BONES:
        return
    if RIG[b]['parent']:
        _order(RIG[b]['parent'])
    BONES.append(b)


for _b in RIG:
    _order(_b)
BI = {b: i for i, b in enumerate(BONES)}
WM = np.zeros((len(BV), len(BONES)), np.float32)
for _b, _l in W.items():
    if _b in BI and _l:
        a = np.array(_l)
        WM[a[:, 0].astype(int), BI[_b]] = a[:, 1]
WM /= WM.sum(1, keepdims=True) + 1e-9
CUBES = {k: np.unique(np.concatenate(f)) for k, f in BF.items() if k.startswith('joint')}


def group_w(*pre):
    return WM[:, [i for i, b in enumerate(BONES) if b.startswith(pre)]].sum(1)


ARMW = {s: WM[:, [i for i, b in enumerate(BONES) if b.endswith('.' + s) and
        b.startswith(('upperarm', 'lowerarm', 'wrist', 'metacarpal', 'finger'))]].sum(1) for s in 'LR'}
HANDW = group_w('wrist', 'metacarpal', 'finger')
LEGW = {s: WM[:, [i for i, b in enumerate(BONES) if b.endswith('.' + s) and
        b.startswith(('upperleg', 'lowerleg', 'foot', 'toe'))]].sum(1) for s in 'LR'}
FOOTW = {s: WM[:, [i for i, b in enumerate(BONES) if b.endswith('.' + s) and
        b.startswith(('foot', 'toe'))]].sum(1) for s in 'LR'}
_tc = {}


def target(path):
    if path not in _tc:
        ix, d = [], []
        with gzip.open(D + 'targets/' + path + '.target.gz', 'rt') as fh:
            for l in fh:
                if l.startswith('#') or not l.strip():
                    continue
                s = l.split()
                ix.append(int(s[0]))
                d.append([float(a) for a in s[1:4]])
        _tc[path] = (np.array(ix, int), np.array(d).reshape(-1, 3))
    return _tc[path]


def morph(p):
    """Blend macro targets like MakeHuman does; returns metres, Z up, soles at z=0."""
    V = BV.copy()

    def add(path, w):
        if w > 1e-4:
            i, d = target(path)
            V[i] += d * w
    sex = 'male' if p['sex'] == 'm' else 'female'
    old, kid = np.clip((p['age'] - 25) / 65, 0, 1), np.clip((25 - p['age']) / 14, 0, 1) * (p['age'] < 18)
    ages = {'young': 1 - old - kid, 'old': old, 'child': kid}

    def lohi(x, a, b, c):
        return {a: max(0, 1 - 2 * x), b: 1 - abs(2 * x - 1), c: max(0, 2 * x - 1)}
    mus = lohi(p.get('muscle', .5), 'minmuscle', 'averagemuscle', 'maxmuscle')
    wei = lohi(p.get('weight', .5), 'minweight', 'averageweight', 'maxweight')
    h = p.get('hshape', 0.5)
    for a, wa in ages.items():
        if wa < 1e-4:
            continue
        for r, wr in p.get('race', {'caucasian': 1}).items():
            add(f'macrodetails/{r}-{sex}-{a}', wa * wr)
        for m, wm in mus.items():
            for q, wq in wei.items():
                w = wa * wm * wq
                add(f'macrodetails/universal-{sex}-{a}-{m}-{q}', w)
                add(f'macrodetails/height/{sex}-{a}-{m}-{q}-{"maxheight" if h > .5 else "minheight"}', w * abs(2 * h - 1))
    V = np.stack([V[:, 0], -V[:, 2], V[:, 1]], 1) * 0.1
    zmin, zmax = V[:13380, 2].min(), V[:13380, 2].max()
    V *= p['height'] / (zmax - zmin)
    V[:, 2] -= zmin * p['height'] / (zmax - zmin)
    hip = V[CUBES['joint-pelvis']].mean(0)
    V[:, :2] -= hip[:2]
    return V


def joints(V):
    def pt(e):
        s = e['strategy']
        if s == 'CUBE':
            return V[CUBES[e['cube_name']]].mean(0)
        if s == 'VERTEX':
            return V[e['vertex_index']]
        return V[e['vertex_indices']].mean(0)
    return {b: (pt(RIG[b]['head']), pt(RIG[b]['tail'])) for b in BONES}


# ------------------------------------------------------------------ posing
def rx(a): return Rot.from_euler('x', a, degrees=True).as_matrix()
def ry(a): return Rot.from_euler('y', a, degrees=True).as_matrix()
def rz(a): return Rot.from_euler('z', a, degrees=True).as_matrix()


def frame(u, side):
    u = nz(u)
    s = nz(side - u * np.dot(side, u))
    return np.stack([u, s, np.cross(u, s)], 1)


def minrot(a, b):
    a, b = nz(a), nz(b)
    c = np.cross(a, b)
    n = np.linalg.norm(c)
    if n < 1e-8:
        return np.eye(3)
    return Rot.from_rotvec(c / n * math.atan2(n, np.dot(a, b))).as_matrix()


class Body:
    """FK/IK on the MakeHuman default rig. R[b], t[b] map rest space to posed space."""

    def __init__(s, V):
        s.V = V
        s.J = joints(V)
        s.k = (V[:13380, 2].max()) / 1.75
        s.local, s.absR = {}, {}
        s.rootR, s.rootT = np.eye(3), np.zeros(3)
        s.solve()

    def head(s, b): return s.J[b][0]

    def solve(s, upto=None):
        s.R, s.t = {}, {}
        for b in BONES:
            h, p = s.J[b][0], RIG[b]['parent']
            if not p:
                R = s.rootR
                pv = s.J['pelvis.L'][0]
                s.R[b], s.t[b] = R, pv + s.rootT - R @ pv
                continue
            pos = s.R[p] @ h + s.t[p]
            R = s.absR[b] if b in s.absR else s.R[p] @ s.local.get(b, np.eye(3))
            s.R[b], s.t[b] = R, pos - R @ h

    def at(s, b, p): return s.R[b] @ p + s.t[b]
    def pos(s, b): return s.at(b, s.J[b][0])

    def limb(s, side, kind, tgt, pole, endR=None):
        """two-bone IK; tgt/pole in world; endR = absolute rotation of hand/foot."""
        a, b, c = (('upperarm', 'lowerarm', 'wrist') if kind == 'arm' else ('upperleg', 'lowerleg', 'foot'))
        a1, a2, b1, b2, c = f'{a}01.{side}', f'{a}02.{side}', f'{b}01.{side}', f'{b}02.{side}', f'{c}.{side}'
        for x in (a1, a2, b1, b2, c):
            s.absR.pop(x, None)
        s.solve()
        A, B, C = s.J[a1][0], s.J[b1][0], s.J[c][0]
        l1, l2 = np.linalg.norm(B - A), np.linalg.norm(C - B)
        S = s.pos(a1)
        d = tgt - S
        L = np.clip(np.linalg.norm(d), abs(l1 - l2) + .03, (l1 + l2) * .9985)
        d = nz(d)
        pole = nz(pole - d * np.dot(pole, d))
        ca = (l1 * l1 + L * L - l2 * l2) / (2 * l1 * L)
        E = S + d * l1 * ca + pole * l1 * math.sqrt(max(0, 1 - ca * ca))
        T = S + d * L
        sd = -np.cross(d, pole)
        u1, u2 = B - A, C - B
        rs = np.cross(u1, u2) if kind == 'arm' else -np.cross(nz(u1 + u2), -Y)
        RU = frame(E - S, sd) @ frame(u1, rs).T
        RL = frame(T - E, sd) @ frame(u2, rs).T
        par = s.R[RIG[a1]['parent']]
        rel = par.T @ RU
        sw = minrot(u1, rel @ u1)
        tw = Rot.from_matrix(sw.T @ rel).as_rotvec()
        s.absR[a1] = par @ sw @ Rot.from_rotvec(tw * .45).as_matrix()
        s.absR[a2] = RU
        s.absR[b1] = RL
        if endR is None:
            endR = RL
        rel = RL.T @ endR
        q = Rot.from_matrix(rel).as_quat()
        ax = nz(u2)
        ang = 2 * math.atan2(np.dot(q[:3], ax), q[3])
        ang = (ang + math.pi) % (2 * math.pi) - math.pi
        s.absR[b2] = RL @ Rot.from_rotvec(ax * ang * (.6 if kind == 'arm' else 0)).as_matrix()
        s.absR[c] = endR
        s.solve()

    def handR(s, side, fdir, palm):
        """rotation putting fingers along fdir and palm normal along palm."""
        w = s.J[f'wrist.{side}'][0]
        f = s.J[f'finger3-1.{side}'][0] - w
        ac = s.J[f'finger2-1.{side}'][0] - s.J[f'finger5-1.{side}'][0]   # pinky->index
        n = np.cross(f, ac) * (1 if side == 'L' else -1)                  # palm normal (rest: palms face down/in)
        s.palmsign = n
        fd = nz(fdir)
        return frame(fd, np.asarray(palm, float)) @ frame(f, n).T

    def curl(s, side, amounts, thumb=(0, 0, 0), spread=0):
        w = s.J[f'wrist.{side}'][0]
        f = s.J[f'finger3-1.{side}'][0] - w
        ac = s.J[f'finger2-1.{side}'][0] - s.J[f'finger5-1.{side}'][0]
        n = nz(np.cross(f, ac) * (1 if side == 'L' else -1))
        for i, am in zip((2, 3, 4, 5), amounts):
            for j in (1, 2, 3):
                b = f'finger{i}-{j}.{side}'
                u = nz(s.J[b][1] - s.J[b][0])
                axis = nz(np.cross(u, n))
                s.local[b] = Rot.from_rotvec(axis * math.radians(am * (1 if j < 3 else .7))).as_matrix()
        for j, am in zip((1, 2, 3), thumb):
            b = f'finger1-{j}.{side}'
            u = nz(s.J[b][1] - s.J[b][0])
            axis = nz(np.cross(u, n + .6 * nz(-ac) if j > 1 else n))
            s.local[b] = Rot.from_rotvec(axis * math.radians(am)).as_matrix()

    def skin(s, V=None, idx=None, Wm=None):
        """dual-quaternion skinning blended with LBS (keeps elbow/hip volume)."""
        V = s.V if V is None else V
        Wm = WM if Wm is None else Wm
        R = np.stack([s.R[b] for b in BONES])
        t = np.stack([s.t[b] for b in BONES])
        lbs = np.einsum('vb,bij,vj->vi', Wm, R, V, optimize=True) + Wm @ t
        q = Rot.from_matrix(R).as_quat()
        q[(q @ q[0]) < 0] *= -1
        # make every bone's hemisphere agree with its parent
        for i, b in enumerate(BONES):
            p = RIG[b]['parent']
            if p and np.dot(q[i], q[BI[p]]) < 0:
                q[i] *= -1
        tq = np.concatenate([t, np.zeros((len(t), 1))], 1)

        def mul(a, b):
            ax, ay, az, aw = a.T
            bx, by, bz, bw = b.T
            return np.stack([aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx,
                             aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz], 1)
        qd = .5 * mul(tq, q)
        a, b = Wm @ q, Wm @ qd
        n = np.linalg.norm(a, axis=1, keepdims=True)
        a, b = a / n, b / n
        conj = a * np.array([-1, -1, -1, 1])
        tr = 2 * mul(b, conj)[:, :3]
        v, w = a[:, :3], a[:, 3:]
        c = 2 * np.cross(v, V)
        dq = V + w * c + np.cross(v, c) + tr
        return dq * .5 + lbs * .5


def apply_pose(B, p, sit_plane=None):
    """p: dict of pose parameters (see VARIANTS)."""
    k = B.k
    B.local, B.absR = {}, {}
    sp = p.get('spine', (0, 0, 0))
    B.rootR = rz(p.get('yaw', 0)) @ ry(p.get('hiproll', 0)) @ rx(p.get('pelvis', 0))
    for b in ('spine05', 'spine04', 'spine03', 'spine02', 'spine01'):
        f = {'spine05': .1, 'spine04': .2, 'spine03': .25, 'spine02': .25, 'spine01': .2}[b]
        B.local[b] = rz(sp[2] * f) @ ry(sp[1] * f) @ rx(sp[0] * f)
    nk = p.get('head', (0, 0, 0))
    for b, f in (('neck01', .2), ('neck02', .15), ('neck03', .15), ('head', .5)):
        B.local[b] = rz(nk[2] * f) @ ry(nk[1] * f) @ rx(nk[0] * f)
    for s, sg in (('L', 1), ('R', -1)):
        up, fw = p.get('clav' + s, (0, 0))
        R = rz(-fw * sg) @ ry(-up * sg)
        B.local[f'clavicle.{s}'] = R
    # legs
    leglen = {s: np.linalg.norm(B.J[f'foot.{s}'][0] - B.J[f'upperleg01.{s}'][0]) for s in 'LR'}
    ank = B.J['foot.L'][0][2] + .018
    B.rootT = np.array(p.get('shift', (0, 0, 0)), float) * k
    seat = p.get('seat')
    if seat is None:
        B.solve()
        dz = []
        for s, sg in (('L', 1), ('R', -1)):
            fx, fy, *_ = p['foot' + s]
            h = B.pos(f'upperleg01.{s}')
            horiz = math.hypot(fx * k - h[0], fy * k - h[1])
            dz.append(ank + math.sqrt((leglen[s] * .9965) ** 2 - horiz ** 2) - h[2])
        B.rootT[2] += min(dz)
    for it in range(1 if seat is None else 3):
        for s, sg in (('L', 1), ('R', -1)):
            f = p['foot' + s]
            tgt = np.array([f[0] * k, f[1] * k, ank + (f[3] * k if len(f) > 3 else 0)])
            pole = np.array(p.get('knee' + s, (sg * .12 + math.sin(math.radians(f[2])) * .9, -1, 0)), float)
            fr = p.get('footR' + s)
            R = rz(f[2]) if fr is None else (None if isinstance(fr, str) else rz(fr[2]) @ ry(fr[1]) @ rx(fr[0]))
            if isinstance(fr, str):
                R = None
            B.limb(s, 'leg', tgt, pole, R)
        if seat is not None:
            v = B.skin()[15328:18002]
            sel = (LEGW['L'] + LEGW['R'])[15328:18002] < .6
            B.rootT[2] += seat - .012 - v[sel][:, 2].min()
            B.solve()
    phone = None
    if 'phone' in p:
        ph = p['phone']
        eye = (B.at('head', B.J['eye.L'][0]) + B.at('head', B.J['eye.R'][0])) / 2
        C = eye + np.array(ph['off']) * k
        n = nz(eye - C + np.array([0, 0, .02]))                    # screen normal -> eyes
        tilt = ph.get('roll', 0)
        side = nz(np.cross(n, UP))                                 # person's left
        up = np.cross(side, n)
        side, up = side * math.cos(math.radians(tilt)) + up * math.sin(math.radians(tilt)), \
            up * math.cos(math.radians(tilt)) - side * math.sin(math.radians(tilt))
        land = ph.get('land', False)
        phone = dict(C=C, n=n, side=side, up=up, land=land, size=ph.get('size', (.074, .156)))
        hw = ph['size'][0] / 2 if 'size' in ph else .076 if land else .036
        for s, sg in (('L', 1), ('R', -1)):
            if ph.get('hands', 'LR').find(s) < 0:
                continue
            fin = nz(-sg * side * (.62 if land else .55) + up * (.75 if land else .85) - n * .12)
            palm = nz(n * .88 - sg * side * .5)
            R = B.handR(s, fin, palm)
            # place so that the finger bases sit just behind the phone edge
            kn = B.J[f'finger3-1.{s}'][0] - B.J[f'wrist.{s}'][0]
            grip = C + sg * side * (hw + .012) - up * (-.010 if land else .006) - n * .027
            tgt = grip - R @ kn
            B.limb(s, 'arm', tgt, np.array([sg * ph.get('elbow', .45), .1, -1]), R)
            B.curl(s, (24, 26, 28, 30), (18, 24, 20))
        B.solve()
    chest = B.R['spine01'], B.t['spine01']
    for s, sg in (('L', 1), ('R', -1)):
        a = p.get('arm' + s)
        if not a:
            continue
        base = B.rootT + B.J['pelvis.L'][0] if a.get('rel', 'hip') == 'hip' else (
            np.zeros(3) if a['rel'] == 'world' else B.pos('spine01'))
        tgt = base + np.array(a['w']) * k
        R = B.handR(s, np.array(a['f'], float), np.array(a['p'], float))
        B.limb(s, 'arm', tgt, np.array(a.get('e', (sg * .3, 1, -.2)), float), R)
        B.curl(s, a.get('curl', (18, 20, 24, 28)), a.get('thumb', (5, 12, 12)))
        B.solve()
    return phone


# ------------------------------------------------------------------ mesh helpers
class M:
    """tiny triangle/quad soup: verts, faces, optional skin weights and extra per-vertex data."""

    def __init__(s, V, F, W=None, src=None):
        s.V, s.F, s.W, s.src = np.asarray(V, float), [list(f) for f in F], W, src


def submesh(V, faces, Wm=None):
    ix = np.unique(np.concatenate([np.array(f) for f in faces]))
    mp = {int(i): j for j, i in enumerate(ix)}
    return M(V[ix], [[mp[int(i)] for i in f] for f in faces], None if Wm is None else Wm[ix], ix)


def clip(m, f):
    """keep region f>0, cutting faces along the iso line."""
    V, Wm = list(m.V), None if m.W is None else list(m.W)
    f = np.asarray(f, float).copy()
    f[np.abs(f) < 2e-3] = 2e-3
    fl = list(f)
    cache, F = {}, []

    def cut(a, b):
        k = (min(a, b), max(a, b))
        if k not in cache:
            t = f[a] / (f[a] - f[b])
            V.append(m.V[a] * (1 - t) + m.V[b] * t)
            if Wm is not None:
                Wm.append(m.W[a] * (1 - t) + m.W[b] * t)
            fl.append(0)
            cache[k] = len(V) - 1
        return cache[k]
    for face in m.F:
        o = []
        for a, b in zip(face, face[1:] + face[:1]):
            if f[a] > 0:
                o.append(a)
            if (f[a] > 0) != (f[b] > 0):
                o.append(cut(a, b))
        if len(o) >= 3:
            F.append(o)
    if not F:
        return None
    used = np.unique(np.concatenate([np.array(x) for x in F]))
    mp = {int(i): j for j, i in enumerate(used)}
    return M(np.array(V)[used], [[mp[int(i)] for i in x] for x in F], None if Wm is None else np.array(Wm)[used])


def vnormals(V, F):
    N = np.zeros_like(V)
    for f in F:
        a = V[f]
        n = np.zeros(3)
        for i in range(1, len(f) - 1):
            n += np.cross(a[i] - a[0], a[i + 1] - a[0])
        N[f] += n
    return nz(N)


def edges(F):
    c = collections.Counter()
    for f in F:
        for a, b in zip(f, f[1:] + f[:1]):
            c[(min(a, b), max(a, b))] += 1
    return c


def smooth(V, F, it, w=.5, mask=None, keep_border=True):
    E = edges(F)
    A = np.array(list(E))
    bd = np.zeros(len(V), bool)
    bE = np.array([e for e, c in E.items() if c == 1]).reshape(-1, 2)
    if len(bE):
        bd[bE.ravel()] = True
    V = V.copy()
    for _ in range(it):
        S, n = np.zeros_like(V), np.zeros(len(V))
        ok = ~(bd[A[:, 0]] | bd[A[:, 1]])
        for (i, j), sel in (((0, 1), ok), ((1, 0), ok)):
            np.add.at(S, A[:, i], V[A[:, j]] * np.where(bd[A[:, i]], 0, 1)[:, None])
            np.add.at(n, A[:, i], np.where(bd[A[:, i]], 0, 1))
        if len(bE) and not keep_border:
            np.add.at(S, bE[:, 0], V[bE[:, 1]]); np.add.at(n, bE[:, 0], 1)
            np.add.at(S, bE[:, 1], V[bE[:, 0]]); np.add.at(n, bE[:, 1], 1)
        g = n > 0
        d = np.zeros_like(V)
        d[g] = S[g] / n[g, None] - V[g]
        V += d * w * (1 if mask is None else mask[:, None])
    return V


def polyproj(P, pts):
    """project onto polyline: t (segments), axis point."""
    best = np.full(len(P), 1e9)
    T, Q = np.zeros(len(P)), np.zeros_like(P)
    for i in range(len(pts) - 1):
        a, b = pts[i], pts[i + 1]
        u = (P - a) @ (b - a) / np.dot(b - a, b - a)
        lo = -5 if i == 0 else 0
        hi = 5 if i == len(pts) - 2 else 1
        c = np.clip(u, lo, hi)
        q = a + c[:, None] * (b - a)
        d = np.linalg.norm(P - q, axis=1)
        s = d < best
        best[s], T[s], Q[s] = d[s], i + c[s], q[s]
    return T, Q


# ------------------------------------------------------------------ garments (rest pose)
TIGHTS = [f for f in BF['helper-tights']]


def fields(B, V, Wa):
    """per-vertex params used to cut garments."""
    J = B.J
    arm, armL = {}, {}
    for s in 'LR':
        pts = [J[f'upperarm01.{s}'][0], J[f'lowerarm01.{s}'][0], J[f'wrist.{s}'][0]]
        arm[s] = polyproj(V, pts)
    leg = {s: polyproj(V, [J[f'upperleg01.{s}'][0], J[f'lowerleg01.{s}'][0], J[f'foot.{s}'][0]]) for s in 'LR'}
    return arm, leg


def wsum(Wa, side, pre):
    return Wa[:, [i for i, b in enumerate(BONES) if b.endswith('.' + side) and b.startswith(pre)]].sum(1)


ARMP = ('upperarm', 'lowerarm', 'wrist', 'metacarpal', 'finger')
LEGP = ('upperleg', 'lowerleg', 'foot', 'toe')


def neck_plane(B, drop=0., tilt=.5):
    n = nz([0, -tilt, 1])
    nk = B.J['neck01'][0]
    return nk + np.array([0, .02, .012 - drop]) * B.k, n


def drape_torso(m, B, ease, hem, flare, straight, armw, belly=0):
    """cylindrical re-shape: cloth bridges hollows and hangs down from chest/shoulder blades."""
    k = B.k
    V = m.V
    zt = B.J['upperarm01.L'][0][2] - .07 * k
    cy = np.interp(V[:, 2], [B.J['pelvis.L'][0][2], B.J['spine02'][0][2]],
                   [B.J['pelvis.L'][0][1] + .0, B.J['spine02'][0][1] - .03 * k])
    c = np.stack([np.zeros(len(V)), cy], 1)
    d = V[:, :2] - c
    r, th = np.linalg.norm(d, axis=1), np.arctan2(d[:, 1], d[:, 0])
    nt, nzv = 40, 26
    z0, z1 = hem - .02, zt + .05 * k
    sel = (armw < .35)
    G = np.zeros((nzv, nt))
    zs = np.linspace(z1, z0, nzv)
    zi = (z1 - V[:, 2]) / (z1 - z0) * (nzv - 1)
    ti = (th % (2 * math.pi)) / (2 * math.pi) * nt
    for i in range(nzv):
        for j in range(nt):
            dz = (zi - i) / 1.2
            dt = ((ti - j + nt / 2) % nt - nt / 2) / 1.2
            w = np.exp(-dz * dz - dt * dt) * sel
            G[i, j] = (w * r).sum() / (w.sum() + 1e-9)
    ang = np.arange(nt) / nt * 2 * math.pi
    H = G + ease
    # convexify every slice (support function -> hull radius)
    for i in range(nzv):
        P = np.stack([np.cos(ang), np.sin(ang)], 1) * H[i][:, None]
        sup = (P @ np.stack([np.cos(ang), np.sin(ang)])).max(0)
        hull = np.min(sup[None, :] / np.maximum(1e-3, np.cos(ang[:, None] - ang[None, :])) +
                      (np.cos(ang[:, None] - ang[None, :]) < .1) * 9, 1)
        H[i] = H[i] * .35 + np.maximum(H[i], hull) * .65
    # hang: radius may only shrink slowly going down
    dz = zs[0] - zs[1]
    for i in range(1, nzv):
        H[i] = np.maximum(H[i], H[i - 1] - dz * straight) if zs[i] < zt else H[i]
    H = gaussian_filter(H, (1, .8), mode=('nearest', 'wrap'))
    a = np.clip(zi, 0, nzv - 1.001)
    i0 = a.astype(int); fa = a - i0
    j0 = ti.astype(int) % nt; ft = ti - ti.astype(int); j1 = (j0 + 1) % nt
    Hv = (H[i0, j0] * (1 - ft) + H[i0, j1] * ft) * (1 - fa) + (H[i0 + 1, j0] * (1 - ft) + H[i0 + 1, j1] * ft) * fa
    Hv = Hv + flare * ss(zt - .15 * k, hem, V[:, 2])
    w = ss(z1, zt - .03 * k, V[:, 2]) * (1 - ss(.15, .5, armw))
    Hn = np.maximum(Hv, r)
    V[:, :2] = c + d * ((1 - w) + w * Hn / np.maximum(r, 1e-4))[:, None]


def make_top(B, g):
    k = B.k
    m = submesh(B.V, TIGHTS, WM)
    arm, leg = fields(B, m.V, m.W)
    aw = {s: wsum(m.W, s, ARMP) for s in 'LR'}
    P, n = neck_plane(B, g.get('neck', 0) * k, g.get('neck_tilt', .5))
    hem = B.J['pelvis.L'][0][2] + g['hem'] * k
    f = (m.V[:, 2] - hem)
    f = np.minimum(f, -(m.V - P) @ n)
    if g.get('vneck'):
        vd, vw = g['vneck']            # depth, half width
        zz = (P[2] - m.V[:, 2]) / (vd * k)
        front = m.V[:, 1] < B.J['spine01'][0][1] - .02
        f = np.where(front, np.minimum(f, np.abs(m.V[:, 0]) - vw * k * (1 - zz)), f)
    for s in 'LR':
        L = .28 * k
        f = np.where(aw[s] > .5, np.minimum(f, (g['sleeve'] - arm[s][0]) * L), f)
    m = clip(m, f)
    aw = {s: wsum(m.W, s, ARMP) for s in 'LR'}
    awt = aw['L'] + aw['R']
    N = vnormals(m.V, m.F)
    e = g.get('ease', .014)
    m.V = m.V + N * (e * .75)
    drape_torso(m, B, e * .4, hem, g.get('flare', .0) * k, g.get('straight', .12), awt)
    for s in 'LR':
        t, Q = polyproj(m.V, [B.J[f'upperarm01.{s}'][0], B.J[f'lowerarm01.{s}'][0], B.J[f'wrist.{s}'][0]])
        d = m.V - Q
        r = np.linalg.norm(d, axis=1)
        rm = np.interp(t, *zip(*g['sleeve_r'])) * k
        w = ss(.35, .8, aw[s]) * ss(.12, .4, t)
        m.V = Q + d * ((1 - w) + w * np.maximum(r, rm) / np.maximum(r, 1e-4))[:, None]
    m.V = smooth(m.V, m.F, 3, .5)
    return m, hem


def make_trousers(B, g, waist):
    k = B.k
    m = submesh(B.V, TIGHTS, WM)
    leg = fields(B, m.V, m.W)[1]
    lw = {s: wsum(m.W, s, LEGP) for s in 'LR'}
    f = waist - m.V[:, 2]
    for s in 'LR':
        f = np.where(lw[s] > .5, np.minimum(f, (g['len'] - leg[s][0]) * .4 * k), f)
        f = np.where(wsum(m.W, s, ARMP) > .3, -1, f)
    m = clip(m, f)
    lw = {s: wsum(m.W, s, LEGP) for s in 'LR'}
    N = vnormals(m.V, m.F)
    m.V = m.V + N * g.get('ease', .009)
    for s, sg in (('L', 1), ('R', -1)):
        t, Q = polyproj(m.V, [B.J[f'upperleg01.{s}'][0], B.J[f'lowerleg01.{s}'][0], B.J[f'foot.{s}'][0]])
        d = m.V - Q
        d -= 0
        r = np.linalg.norm(d, axis=1)
        rm = np.interp(t, *zip(*g['r'])) * k
        w = ss(.3, .7, lw[s]) * ss(.18, .5, t) * (m.V[:, 0] * sg > 0)
        x = Q + d * ((1 - w) + w * np.maximum(r, rm) / np.maximum(r, 1e-4))[:, None]
        # do not cross the mid plane
        bad = (x[:, 0] * sg < .004) & (w > 0)
        x[bad, 0] = sg * .004
        m.V = x
    m.V = smooth(m.V, m.F, 4, .5)
    return m


def make_skirt(B, g):
    k = B.k
    m = submesh(B.V, BF['helper-skirt'], WM)
    top = m.V[:, 2].max()
    zh = B.J['lowerleg01.L'][0][2] + g['skirt'] * k
    m = clip(m, m.V[:, 2] - zh)
    m.F = orient(m.V, m.F) if False else m.F
    N = vnormals(m.V, m.F)
    m.V += N * (.008 + .000 * ss(top - .12 * k, top, m.V[:, 2]))[:, None]
    t = ss(top - .2 * k, zh, m.V[:, 2])
    s = 1 + g.get('sflare', 0) * t
    m.V[:, 0] *= s
    m.V[:, 1] *= s
    return m


# ------------------------------------------------------------------ cloth simulation
def bobj(name, V, F, mats=()):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in V], [], [list(map(int, f)) for f in F])
    me.update()
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    return o


def kill(*obs):
    for o in obs:
        me = o.data
        bpy.data.objects.remove(o)
        bpy.data.meshes.remove(me)


def sim(rest, start, F, colliders, pin, frames=26, stiff=12, bend=.8, scale=1.0, thick=.004):
    sc = bpy.context.scene
    o = bobj('cloth', start, F)
    o.shape_key_add(name='Basis')
    kr = o.shape_key_add(name='rest')
    c = rest.mean(0)
    kr.data.foreach_set('co', ((rest - c) * scale + c).astype(np.float32).ravel())
    vg = o.vertex_groups.new(name='pin')
    for i in np.nonzero(pin > 0)[0]:
        vg.add([int(i)], float(pin[i]), 'REPLACE')
    md = o.modifiers.new('c', 'CLOTH')
    s = md.settings
    s.rest_shape_key = kr
    s.quality = 7
    s.mass = .25
    s.tension_stiffness = s.compression_stiffness = stiff
    s.shear_stiffness = stiff * .5
    s.bending_stiffness = bend
    s.tension_damping = s.compression_damping = 12
    s.shear_damping = 12
    s.bending_damping = .8
    s.air_damping = 4
    s.vertex_group_mass = 'pin'
    s.pin_stiffness = 3
    cs = md.collision_settings
    cs.use_collision = True
    cs.distance_min = thick
    cs.collision_quality = 3
    cs.use_self_collision = False
    cols = []
    for (v, f, th) in colliders:
        q = bobj('col', v, f)
        cm = q.modifiers.new('k', 'COLLISION')
        q.collision.thickness_outer = th
        q.collision.cloth_friction = 12
        q.collision.use_culling = True
        cols.append(q)
    sc.frame_start, sc.frame_end = 1, frames
    md.point_cache.frame_start, md.point_cache.frame_end = 1, frames
    for fr in range(1, frames + 1):
        sc.frame_set(fr)
    dg = bpy.context.evaluated_depsgraph_get()
    e = o.evaluated_get(dg).to_mesh()
    out = np.empty(len(e.vertices) * 3, np.float32)
    e.vertices.foreach_get('co', out)
    out = out.reshape(-1, 3).astype(float)
    kill(o, *cols)
    sc.frame_set(1)
    return out


def bvh(V, F):
    return BVHTree.FromPolygons([tuple(v) for v in V], [list(map(int, f)) for f in F])


def push_out(V, tree, gap, maxd=.06):
    V = V.copy()
    for i, v in enumerate(V):
        co, n, _, d = tree.find_nearest(Vector(v), maxd)
        if co is None:
            continue
        s = (Vector(v) - co).dot(n)
        if s < gap:
            V[i] = np.array(co + n * gap)
    return V


# ------------------------------------------------------------------ shoes
def make_shoe(B, s, g):
    k = B.k
    ix = np.nonzero(FOOTW[s][:13380] > .5)[0]
    P = B.V[ix]
    y0, y1 = P[:, 1].max() + .012, P[:, 1].min() - .016        # heel, toe
    zs = -.018
    ankle = B.J[f'foot.{s}'][0]
    st = np.array([0, .10, .27, .45, .64, .82, .94, 1.0])
    wmul = np.array([.62, .96, .98, .97, 1.0, .93, .70, .36])
    high = g.get('ankle', .125) * k
    top = np.array([high * .92, high, high, .092 * k, .070 * k, .052 * k, .043 * k, .030 * k])
    rings = []
    cs = []
    for q, wm, h in zip(st, wmul, top):
        y = y0 + (y1 - y0) * q
        low = (np.abs(P[:, 1] - y) < .03) & (P[:, 2] < .05 * k)
        X_ = P[low, 0]
        c, hw = (X_.max() + X_.min()) / 2, (X_.max() - X_.min()) / 2
        hw = np.clip(hw, .030 * k, .050 * k) * wm + .004
        if q > .9:
            c = cs[-1] * .7 + c * .3
        cs.append(c)
        collar = q < .3
        a1 = min(.85, .040 * k / hw) if collar else .66
        prof = [(-.95, 0), (-1.02, .030), (-a1, .78), (0, 1.0 if not collar else .97), (a1, .78), (1.02, .030), (.95, 0)]
        lift = .012 * ss(.8, 1, q)
        rings.append(([[c + a * hw, y, zs + lift + (b * h if b > .3 else b)] for a, b in prof], c))
    V = np.array([p for r, _ in rings for p in r])
    n = 7
    F = []
    for i in range(len(rings) - 1):
        for j in range(n - 1):
            F.append([i * n + j, i * n + j + 1, (i + 1) * n + j + 1, (i + 1) * n + j])
        F.append([i * n + n - 1, i * n, (i + 1) * n, (i + 1) * n + n - 1])
    F.append([n - 1 - j for j in range(n)])
    F.append([(len(rings) - 1) * n + j for j in range(n)])
    sole = np.array([i % n in (0, 1, 5, 6) for i in range(len(V))])
    b = f'foot.{s}'
    V = (B.R[b] @ V.T).T + B.t[b]
    col = np.where(sole, 1., .72)
    return V, F, col


def orient(V, F):
    me = bpy.data.meshes.new('t')
    me.from_pydata([tuple(v) for v in V], [], F)
    bm = bmesh.new(); bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    F = [[v.index for v in f.verts] for f in bm.faces]
    bm.free(); bpy.data.meshes.remove(me)
    return F


# ------------------------------------------------------------------ hair
HAIRLINE = {   # azimuth from face front (deg) -> lower limit as fraction of head height (chin 0, crown 1)
    'short': [(0, .84), (30, .82), (52, .70), (68, .60), (78, .44), (86, .55), (108, .56), (122, .30), (145, .16), (180, .15)],
    'reced': [(0, .93), (25, .90), (45, .82), (62, .66), (78, .46), (86, .55), (108, .56), (122, .30), (150, .16), (180, .15)],
    'long': [(0, .86), (25, .83), (48, .72), (64, .56), (80, .40), (100, .44), (122, .42), (150, .40), (180, .40)],
    'up': [(0, .85), (30, .82), (52, .70), (68, .58), (80, .46), (88, .56), (108, .56), (122, .32), (150, .2), (180, .18)],
}


def make_hair(B, h, bodyV, avoid, rng):
    """radial shell over the skull (posed space) with optional hanging length, bun or ponytail."""
    kind = h['kind']
    Rh, th = B.R['head'], B.t['head']
    k = B.k
    hv = B.V[:13380]
    hm = [f for f in BF['body'] if min(WM[f][:, [BI['head']]].min(), 1) > .3 and hv[f, 2].min() > B.J['neck01'][0][2]]
    head_ix = np.nonzero(WM[:13380, BI['head']] > .5)[0]
    zt = hv[head_ix, 2].max()
    chin = B.J['jaw'][1][2] - .012 * k
    H = zt - chin
    eye = B.J['eye.L'][0]
    back = hv[head_ix, 1].max()
    c = np.array([0, back - .098 * k, chin + H * .60])
    tree = bvh(B.V[:13380], [f for f in BF['body'] if B.V[f, 2].min() > B.J['neck01'][0][2] - .03])
    na, ne = 40, 18
    line = HAIRLINE[h.get('line', 'short')]
    az = np.arange(na) / na * 2 * math.pi - math.pi          # 0 = front
    Rad = np.zeros((ne * 2, na))
    el = np.linspace(math.pi / 2, -math.pi / 2 * .75, ne * 2)
    for i, e in enumerate(el):
        for j, a in enumerate(az):
            d = Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)))
            hit = tree.ray_cast(Vector(c), d, .4)
            Rad[i, j] = hit[3] if hit[0] else np.nan
    Rad = np.where(np.isnan(Rad), np.nanmedian(Rad), Rad)
    Rad = np.minimum(Rad, median_filter(Rad, (3, 7), mode='wrap') + .002)
    Rad = gaussian_filter(Rad, (.6, .8), mode=('nearest', 'wrap'))

    def rad(e, a):
        x = (math.pi / 2 - e) / (el[0] - el[-1]) * (ne * 2 - 1)
        x = np.clip(x, 0, ne * 2 - 1.001)
        y = ((a + math.pi) / (2 * math.pi) * na) % na
        i, j = int(x), int(y); fx, fy = x - i, y - j; j2 = (j + 1) % na
        return (Rad[i, j] * (1 - fy) + Rad[i, j2] * fy) * (1 - fx) + (Rad[i + 1, j] * (1 - fy) + Rad[i + 1, j2] * fy) * fx
    ph = rng.uniform(0, 6.28, 8)
    fr = rng.integers(5, 14, 4)

    def clump(a, e):
        return (math.sin(a * fr[0] + ph[0] + 2.2 * math.sin(e * 2 + ph[4])) * .5 + math.sin(a * fr[1] + ph[1] - e * 3) * .35 +
                math.sin(a * 3 + e * 6 + ph[2]) * .45 + math.sin(e * 9 + a * 2 + ph[3]) * .35)
    T, TB, TF, amp = h.get('top', .03), h.get('side', .015), h.get('front', .025), h.get('amp', .004)
    nr = h.get('rows', 10)
    rows = []
    part = h.get('part')
    for i in range(nr + 1):
        q = i / nr
        ring = []
        for a in az:
            free = 0 if kind not in ('long', 'bob') else float(ss(h.get('open', 62) - 8, h.get('open', 62) + 10, abs(math.degrees(a))))
            ad = abs(math.degrees(a))
            zl = np.interp(ad, *zip(*line))
            zl = zl + .012 * math.sin(a * fr[2] + ph[5]) + .008 * math.sin(a * 17 + ph[6])
            # elevation at which the ray crosses the hairline height
            lo, hi = -1.25, math.pi / 2
            for _ in range(16):
                mid = (lo + hi) / 2
                if c[2] + rad(mid, a) * math.sin(mid) > chin + zl * H:
                    hi = mid
                else:
                    lo = mid
            e = math.pi / 2 + (hi - math.pi / 2) * q ** .9
            th_ = TB + (T - TB) * ss(.15, 1.2, e)
            th_ += (TF - TB) * ss(75, 20, ad) * ss(1.5, .7, e) * .9
            th_ *= (1 - ss(.86, 1.0, q) * h.get('rim', .75) * (1 - free))
            th_ += amp * clump(a, e) * ss(0, .25, q)
            if part is not None:
                x_ = math.sin(a) * math.cos(e)
                th_ -= .010 * math.exp(-((x_ - part) / .09) ** 2) * (ad < 110)
            r = rad(e, a) + max(th_, .0015)
            ring.append(c + r * np.array([math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)]))
        rows.append(np.array(ring))
    rows = [r @ Rh.T + th for r in rows]
    cH = Rh @ c + th
    V, F, C = [], [], []
    shade = np.array([.80 + .20 * math.sin(a * fr[1] + ph[1]) * math.sin(a * 7 + ph[0]) for a in az])

    def grid(rows, closed=True, sh=None):
        o = len(V)
        n = len(rows[0])
        for ri, r in enumerate(rows):
            V.extend(r)
            C.extend(shade[:n] if sh is None else sh[ri])
        for i in range(len(rows) - 1):
            for j in range(n if closed else n - 1):
                j2 = (j + 1) % n
                F.append([o + i * n + j, o + (i + 1) * n + j, o + (i + 1) * n + j2, o + i * n + j2])
    if kind in ('long', 'bob'):
        L = h['len'] * k
        nd = h.get('drows', 7)
        # columns behind the face opening hang down
        amin = h.get('open', 62)
        hang = ss(amin - 8, amin + 10, np.abs(np.degrees(az)))
        base = rows[-1]
        dirn = nz(-UP * 1.0 + (Rh @ -UP) * .25)
        prev = [r.copy() for r in rows]
        # let the outer hair fall from the widest point instead of hugging the nape
        ctr = cH
        for j in range(na):
            if hang[j] <= 0:
                continue
            wide = 0
            for r in prev:
                d = r[j] - ctr; d2 = d - UP * np.dot(d, UP)
                wide = max(wide, np.linalg.norm(d2))
                m_ = np.linalg.norm(d2)
                if m_ < wide and np.dot(d, UP) < .02:
                    r[j] = r[j] + nz(d2) * (wide - m_) * .8 * hang[j]
        rows = prev
        base = rows[-1]
        drop = []
        lj = L * (.93 + .05 * np.sin(az * 5 + ph[1]) + .03 * np.sin(az * 11 + ph[2])) * (.55 + .45 * hang)
        for i in range(1, nd + 1):
            q = i / nd
            r = base.copy()
            for j in range(na):
                if hang[j] <= 0:
                    # tuck under: stays at the hairline
                    r[j] = base[j] + (cH - base[j]) * .02 * i
                    continue
                d = base[j] - ctr; d -= UP * np.dot(d, UP); d = nz(d)
                x = base[j] + dirn * lj[j] * q
                x = x - d * h.get('taper', .02) * q * q + d * amp * 1.6 * math.sin(az[j] * fr[0] + q * 4 + ph[3])
                r[j] = x
            drop.append(r)
        cols = [j for j in range(na) if hang[j] > .02]
        cols = sorted(cols, key=lambda j: (az[j] % (2 * math.pi)))
        dr = np.array([base] + drop)[:, cols]
        bk = Rh @ Y; bk = nz(bk - UP * (bk @ UP))
        sdv = np.cross(UP, bk)
        for i in range(1, len(dr)):                       # gather slightly towards the back
            q = i / nd
            off = (dr[i] - ctr) @ sdv
            dr[i] -= np.outer(off * h.get('gather', .14) * q, sdv)
        for it in range(6):
            g = dr.copy()
            g[1:-1] = .5 * dr[1:-1] + .25 * (dr[:-2] + dr[2:])
            g[1:, 1:-1] = .5 * g[1:, 1:-1] + .25 * (g[1:, :-2] + g[1:, 2:])
            dr[1:] = g[1:]
            for i in range(1, len(dr)):
                dr[i] = push_out(dr[i], avoid, .024, .14)
        for i in range(1, len(dr)):                       # strand clumps
            q = i / nd
            o_ = dr[i] - ctr; o_ -= np.outer(o_ @ UP, UP); o_ = nz(o_)
            a_ = az[cols]
            dr[i] += o_ * ss(0, .35, q) * (amp * (.6 + q) * (np.sin(a_ * fr[0] + ph[3] + q) + .35 * np.sin(a_ * 13 + ph[1] - q)) + .004)[:, None]
        # connect only hanging columns: split grid into cap + curtain
        grid(rows)
        outer = list(dr)
        shc = [shade[cols]] * len(outer)
        inner = []
        for r in outer[::-1]:
            d = r - ctr; d[:, 2] = 0
            inner.append(r - nz(d) * .018)
        grid(outer + inner, closed=False, sh=shc + [shade[cols] * .7] * len(inner))
    else:
        inner = [r + (cH - r) * .10 for r in rows[-1:]]
        grid(rows + inner, sh=[shade] * len(rows) + [shade * .5])
    if kind in ('pony', 'bun'):
        a = h.get('tail_el', 25)
        d = Rh @ np.array([0, math.cos(math.radians(a)), math.sin(math.radians(a))])
        r0 = rad(math.radians(a), math.pi) + .012
        P0 = cH + d * r0
        if kind == 'bun':
            rb = h.get('bun', .042) * k
            P = P0 + d * rb * .75
            rr = []
            for i in range(7):
                e = math.pi / 2 - math.pi * i / 6
                rr.append(np.array([P + rb * (1 + .09 * math.sin(3 * t + i * 1.7 + ph[1])) * (math.cos(e) * (math.cos(t) * nz(np.cross(d, UP)) + math.sin(t) * nz(np.cross(d, np.cross(d, UP)))) + .85 * math.sin(e) * d)
                                    for t in np.arange(12) / 12 * 2 * math.pi]))
            grid(rr, sh=[.72 + .28 * np.sin(np.arange(12) * 1.7 + i) for i in range(7)])
        else:
            L = h['len'] * k
            pts, p_, v_ = [P0 - d * .01], P0 - d * .01, d * 1.0
            for i in range(8):
                v_ = nz(v_ * .55 - UP * (.35 + .12 * i))
                p_ = p_ + v_ * L / 8
                if avoid is not None:
                    p_ = push_out(np.array([p_]), avoid, .03, .15)[0]
                pts.append(p_)
            rr = []
            rad_ = [.013, .024, .030, .031, .030, .027, .022, .015, .004]
            for i, p_ in enumerate(pts):
                t_ = nz(pts[min(i + 1, 8)] - pts[max(i - 1, 0)])
                s_ = nz(np.cross(t_, Rh @ X)); x_ = nz(np.cross(s_, t_))
                rr.append(np.array([p_ + rad_[i] * k * (1.15 * math.cos(t) * x_ + .8 * math.sin(t) * s_) * (1 + .12 * math.sin(3 * t + i))
                                    for t in np.arange(8) / 8 * 2 * math.pi]))
            grid(rr, sh=[.72 + .28 * np.sin(np.arange(8) * 2.1 + i * .3) for i in range(9)])
    V = np.array(V)
    F2 = [f for f in F]
    return V, orient(V, F2), np.array(C)


def make_cap(B, rng):
    """baseball cap: smooth crown + visor, hair slot is still used for the hair below."""
    raise NotImplementedError


# ------------------------------------------------------------------ accessories on the top slot
def ring_loops(F, least=5):
    E = [e for e, c in edges(F).items() if c == 1]
    adj = collections.defaultdict(list)
    for a, b in E:
        adj[a].append(b); adj[b].append(a)
    seen, loops = set(), []
    for s in adj:
        if s in seen:
            continue
        L, cur, prev = [s], s, None
        seen.add(s)
        while True:
            nx = [x for x in adj[cur] if x not in seen]
            if not nx:
                break
            cur = nx[0]; seen.add(cur); L.append(cur)
        if len(L) > least:
            loops.append(L)
    return loops


def resample_loop(P, n):
    P = np.vstack([P, P[:1]])
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    t = np.arange(n) / n * s[-1]
    return np.stack([np.interp(t, s, P[:, i]) for i in range(3)], 1)


def neck_loop(m, V, B):
    nk = B.pos('neck01')
    best = min(ring_loops(m.F), key=lambda L: np.linalg.norm(V[L].mean(0) - nk))
    return V[best]


def make_collar(B, P, g):
    """shirt collar (stand + fold) or hood, built on the posed neckline loop."""
    n = 15
    P = resample_loop(P, n)
    c = P.mean(0)
    up = B.R['neck01'] @ UP
    fw = B.R['spine01'] @ -Y
    out = P - c
    out -= np.outer(out @ up, up)
    out = nz(out)
    front = (out @ fw)
    k = B.k
    if g == 'collar':
        h = .027 * k * (1 - .35 * ss(.5, 1, front))
        r1 = P + out * .003 - up * .016
        r2 = P + up * h[:, None] - out * .008
        r3 = P + up * (h * .95)[:, None] + out * .002
        r4 = P + out * (.016 + .006 * ss(.5, 1, front))[:, None] - up * (.008 + .012 * ss(.55, .95, front))[:, None]
        rr = [r1, r2, r3, r4]
        shd = [.7, .8, 1, 1]
    elif g == 'band':
        r1 = P - out * .002 - up * .004
        r2 = P + up * .016 - out * .004
        r3 = P + up * .015 - out * .012
        rr, shd = [r1, r2, r3], [.8, .9, .6]
    elif g == 'hood':
        b = ss(.35, -.75, front)[:, None]
        fl = np.clip(out @ (B.R['spine01'] @ X), -1, 1)[:, None]
        # an empty hood lying on the shoulder blades: thick roll at the nape, bag hanging down the back
        r0 = P - up * .012 + out * .002
        r1 = P + out * (.006 + .016 * b) - up * (.012 + .150 * b * k)
        r2 = P + out * (.012 + .052 * b) - up * (.004 + .115 * b * k)
        r3 = P + out * (.014 + .066 * b) + up * (.008 - .040 * b)
        r4 = P + out * (.008 + .040 * b) + up * (.016 + .016 * b)
        r5 = P + out * (-.006 + .008 * b) + up * (.010 - .002 * b)
        rr, shd = [r0, r1, r2, r3, r4, r5], [.6, .8, .95, 1, .85, .45]
    V = np.vstack(rr)
    F = []
    for i in range(len(rr) - 1):
        for j in range(n):
            F.append([i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j])
    # outward orientation relative to the ring
    f = F[0]
    nn = np.cross(V[f[1]] - V[f[0]], V[f[2]] - V[f[0]])
    if nn @ out[0] < 0 and g != 'collar' or g == 'collar' and nn @ out[0] < 0:
        F = [x[::-1] for x in F]
    return V, F, np.repeat(shd, n)


def behind_phone(V, ph):
    """squeeze fingers that would pierce the phone flat against its back."""
    sx, sy = (ph['up'], ph['side']) if ph['land'] else (ph['side'], ph['up'])
    d = V - ph['C']
    a, b, c = d @ sx, d @ sy, d @ ph['n']
    w_, h_ = ph.get('size', (.074, .156))
    w = ss(w_ / 2 + .019, w_ / 2 + .005, np.abs(a)) * ss(h_ / 2 + .019, h_ / 2 + .005, np.abs(b)) * (np.abs(c) < .09)
    c2 = np.minimum(c, -.0085 - np.maximum(.05 - c, 0) * .5)
    return V + ph['n'] * ((c2 - c) * w)[:, None]


def make_phone(ph):
    (w, h), t = ph.get('size', (.074, .156)), .0085
    if ph['land']:
        sx, sy = ph['up'], ph['side']
    else:
        sx, sy = ph['side'], ph['up']
    n, C = ph['n'], ph['C']
    V = [C + sx * a * w / 2 + sy * b * h / 2 + n * c * t / 2 for c in (-1, 1) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    F = [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]
    S = [C + sx * a * (w / 2 - .003) + sy * b * (h / 2 - .003) + n * (t / 2 + .0008) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    F = orient(V, F)
    SF = [0, 1, 2, 3]
    if np.dot(np.cross(S[1] - S[0], S[2] - S[0]), n) < 0:
        SF = SF[::-1]
    return np.array(V), F, np.array(S), [SF]


def lathe(prof, c, ax, sx, n=10, squash=1.):
    """small body of revolution: prof = (radius, along axis)"""
    ax, sx = nz(ax), nz(sx - nz(ax) * np.dot(nz(ax), sx))
    sy = np.cross(ax, sx)
    V = [c + ax * h + r * (math.cos(t) * sx * squash + math.sin(t) * sy) for r, h in prof for t in np.arange(n) / n * 2 * math.pi]
    F = [[i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j] for i in range(len(prof) - 1) for j in range(n)]
    F += [list(range(n))[::-1], [(len(prof) - 1) * n + j for j in range(n)]]
    return np.array(V), orient(np.array(V), F)


def make_helmet(c, up, fwd):
    """full-face tunnel helmet: shell + dark visor; returns (slot, V, F) pieces"""
    up = nz(up); fwd = nz(fwd - up * np.dot(fwd, up)); side = np.cross(up, fwd)
    n, m = 14, 9
    V, F, S = [], [], []
    for i in range(m):
        e = math.pi / 2 - (math.pi * .80) * i / (m - 1)
        for j in range(n):
            a = j / n * 2 * math.pi
            r = np.array([.115 * math.sin(a), .145 * math.cos(a)]) * math.cos(e) * (1.0 if math.cos(a) < .3 or e > -.35 else 1.08)
            V.append(c + side * r[0] + fwd * r[1] + up * (.128 * math.sin(e) if e > 0 else .150 * math.sin(e)))
    V = np.array(V)
    for i in range(m - 1):
        for j in range(n):
            q = [i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j]
            az = min(j + .5, n - j - .5)
            F.append(q); S.append(az < 3.2 and i in (3, 4))
    F.append([(m - 1) * n + j for j in range(n)]); S.append(True)
    F = orient(V, F)
    return [('prop', V, [f for f, s in zip(F, S) if not s]), ('phone', V, [f for f, s in zip(F, S) if s])]


def make_items(B, spec):
    out = []
    for kind, where in spec.get('items', ()):
        k = B.k
        if where in ('L', 'R'):
            w, kn = B.pos(f'wrist.{where}'), B.pos(f'finger3-1.{where}')
            a = spec['posep']['arm' + where]
            f, p = nz(np.array(a['f'], float)), np.array(a['p'], float)
            p = nz(p - f * np.dot(p, f))
            grip = kn + f * .012 + p * .034
        if kind == 'helmet' and where in ('L', 'R'):   # trzymany za krawędź szczęki
            out += make_helmet(grip + np.array([0, 0, -.135]) + p * .06, np.array([.15, .2, 1]), np.array([.2, -1, .1]))
        elif kind == 'helmet':                          # na kolanach albo pod ręką
            c = B.rootT + B.J['pelvis.L'][0] * np.array([0, 1, 1]) + np.array(where) * k
            if spec['posep'].get('seat') == 0:   # obok siedzącego na podłodze: kask stoi na podłodze
                c[2] = .121
            out += make_helmet(c, np.array([0, 0 if spec['posep'].get('seat') == 0 else .12, 1]), np.array([.2, -1, 0]))
        elif kind == 'cup':
            v, F = lathe([(.028, -.055), (.038, .055)], grip, UP + .1 * f, X)
            out.append(('prop', v, F))
        elif kind == 'bottle':
            v, F = lathe([(.031, -.09), (.032, .06), (.014, .10), (.014, .125)], grip, UP + .1 * f, X)
            out.append(('prop', v, F))
    return out


# ------------------------------------------------------------------ reduction
def decimate(V, F, C, tris, sym=False, weld=True):
    o = bobj('d', V, F)
    a = o.data.color_attributes.new('c', 'FLOAT_COLOR', 'POINT')
    C = np.asarray(C, float)
    if C.ndim == 1:
        C = np.repeat(C[:, None], 3, 1)
    a.data.foreach_set('color', np.hstack([C, np.ones((len(C), 1))]).astype(np.float32).ravel())
    bm = bmesh.new(); bm.from_mesh(o.data)
    if weld:
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    n = len(bm.faces)
    bm.to_mesh(o.data); bm.free()
    if n > tris:
        md = o.modifiers.new('d', 'DECIMATE')
        md.ratio = tris / n
        md.use_collapse_triangulate = True
        md.use_symmetry = sym
        md.symmetry_axis = 'X'
    dg = bpy.context.evaluated_depsgraph_get()
    e = o.evaluated_get(dg).to_mesh()
    v = np.array([x.co[:] for x in e.vertices])
    f = [list(p.vertices) for p in e.polygons]
    c = np.array([x.color[:3] for x in e.color_attributes['c'].data]).reshape(-1, 3)
    kill(o)
    return v, f, c


def cut_line(V, F, C):
    """cut faces where C[:, 1] changes sign, so a suit panel gets a clean edge after decimation"""
    V, C, out, cache = list(V), list(C), [], {}
    f = np.array([c[1] for c in C])
    f[np.abs(f) < 1e-3] = 1e-3

    def mid(a, b):
        k = (min(a, b), max(a, b))
        if k not in cache:
            t = np.clip(f[a] / (f[a] - f[b]), .04, .96)
            V.append(V[a] * (1 - t) + V[b] * t)
            c = C[a] * (1 - t) + C[b] * t
            c[1] = 0
            C.append(c)
            cache[k] = len(V) - 1
        return cache[k]
    for q in F:
        for sg in (1, -1):
            o = []
            for a, b in zip(q, q[1:] + q[:1]):
                if f[a] * sg > 0:
                    o.append(a)
                if f[a] * f[b] < 0:
                    o.append(mid(a, b))
            if len(o) > 2:
                out.append(o)
    return np.array(V), out, np.array(C)


def suit_panel(B, V, Wm, leg):
    """> 0 inside the contrasting panel: whole sleeves and a stripe down the side of the trousers"""
    if not leg:
        a = np.maximum(wsum(Wm, 'L', ARMP), wsum(Wm, 'R', ARMP))
        side = (np.abs(V[:, 0]) / B.k - .150 + .25 * np.maximum(0, V[:, 2] - B.J['spine02'][0][2])) * 4
        return np.maximum(a - .45, np.minimum(side, .3))
    out = np.full(len(V), -.5)
    for s, sg in (('L', 1), ('R', -1)):
        Q = polyproj(V, [B.J[f'upperleg01.{s}'][0], B.J[f'lowerleg01.{s}'][0], B.J[f'foot.{s}'][0]])[1]
        d = nz(V - Q)
        out = np.where(V[:, 0] * sg > 0, d[:, 0] * sg - .80, out)
    return out


def hems(V, F, C, depth=.016, inw=.010):
    """turn open borders inwards so sleeves/hems/trouser legs show a thick, dark edge."""
    V, F, C = list(V), [list(f) for f in F], list(C)
    arr = np.array(V)
    N = vnormals(arr, F)
    dirE = {}
    for f in F:
        for a, b in zip(f, f[1:] + f[:1]):
            dirE[(a, b)] = f
    for L in ring_loops(F):
        P = arr[L]
        cen = P.mean(0)
        nb = collections.defaultdict(list)
        o = len(V)
        for i, vi in enumerate(L):
            # inward = opposite normal, plus back into the garment
            inn = cen - P[i]
            faces = [x for (a, b), x in dirE.items() if a == vi]
            fc = np.mean([arr[x].mean(0) for x in faces], 0) - P[i]
            V.append(P[i].copy()); C.append(np.array(C[vi]) * .8)
            V.append(P[i] - N[vi] * inw + nz(fc) * depth * .6)
            C.append(np.array(C[vi]) * .35)
        n = len(L)
        for i in range(n):
            a, b = L[i], L[(i + 1) % n]
            if (a, b) in dirE:
                F.append([o + 2 * ((i + 1) % n), o + 2 * i, o + 2 * i + 1, o + 2 * ((i + 1) % n) + 1])
            elif (b, a) in dirE:
                F.append([o + 2 * i, o + 2 * ((i + 1) % n), o + 2 * ((i + 1) % n) + 1, o + 2 * i + 1])
    return np.array(V), F, np.array(C)


# ------------------------------------------------------------------ one person
TOPS = {
    'tshirt': dict(hem=-.03, sleeve=.62, ease=.014, straight=.10, sleeve_r=[(0, 0), (.3, .062), (.62, .074)], neck=.012, flare=.008),
    'tshirt_w': dict(hem=-.01, sleeve=.50, ease=.011, straight=.35, sleeve_r=[(0, 0), (.3, .056), (.5, .060)], neck=-.012, flare=.004, neck_tilt=.55),
    'longsleeve': dict(hem=-.03, sleeve=1.97, ease=.013, straight=.16, sleeve_r=[(0, 0), (.4, .060), (1, .053), (1.6, .044), (2, .037)], neck=.01, flare=.006),
    'shirt': dict(hem=-.045, sleeve=1.95, ease=.015, straight=.10, sleeve_r=[(0, 0), (.4, .067), (1, .060), (1.6, .049), (2, .039)], neck=.006, flare=.006, neck_tilt=.45),
    'hoodie': dict(hem=-.03, sleeve=1.98, ease=.026, straight=.06, sleeve_r=[(0, 0), (.4, .078), (1, .070), (1.75, .060), (1.9, .042), (2, .040)], neck=0, flare=-.008),
    'jacket': dict(hem=-.085, sleeve=1.94, ease=.024, straight=.22, sleeve_r=[(0, 0), (.4, .072), (1, .064), (2, .050)], neck=-.004, flare=.012, neck_tilt=.4, vneck=(.17, .055)),
    'tank': dict(hem=.10, sleeve=.13, ease=.009, straight=.6, sleeve_r=[(0, 0), (1, 0)], neck=.022, neck_tilt=.95),
}
BOTTOMS = {
    'jeans': dict(len=1.98, ease=.008, r=[(0, 0), (.5, .082), (1, .070), (1.5, .064), (2, .066)]),
    'slim': dict(len=1.93, ease=.006, r=[(0, 0), (.5, .070), (1, .058), (1.5, .052), (2, .045)]),
    'chino': dict(len=1.99, ease=.010, r=[(0, 0), (.5, .088), (1, .077), (1.5, .072), (2, .070)]),
    'wide': dict(len=2.0, ease=.010, r=[(0, 0), (.5, .092), (1, .092), (1.5, .096), (2, .100)]),
}

exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'ludzie_warianty.py')).read())


def seat_collider(p):
    z = p['seat']
    q = .8
    V = [(-q, -.30 if z > .1 else -2, z - .3), (q, -.30 if z > .1 else -2, z - .3), (q, 1, z - .3), (-q, 1, z - .3)]
    V += [(a, b, z) for a, b, _ in V]
    F = [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]
    return np.array(V, float), F, .003


def build(spec, use_sim=True):
    rng = np.random.default_rng(spec['seed'])
    V = morph(spec)
    B = Body(V)
    pose = spec['posep']
    phone = apply_pose(B, pose)
    PV = B.skin()
    k = B.k
    parts = []          # (V, F, colour, slot)
    bodyF = BF['body']
    body = (PV[:13380], bodyF)
    base_cols = [(PV[:13380], bodyF, .004)]
    if pose.get('seat') is not None:
        base_cols.append(seat_collider(pose))
    outer = [body]
    tg = dict(TOPS[spec['top']], **spec.get('topx', {}))
    dress = spec.get('dress')
    # --- bottoms
    if not dress:
        bg = dict(BOTTOMS[spec['bottom']], **spec.get('botx', {}))
        hem = B.J['pelvis.L'][0][2] + tg['hem'] * k
        tr = make_trousers(B, bg, max(hem + .10 * k, B.J['pelvis.L'][0][2] + (.115 if pose.get('seat') is not None else .06) * k))
        st = smooth(B.skin(tr.V, Wm=tr.W), tr.F, 4, .5, keep_border=False)
        if use_sim:
            pin = ss(hem - .05 * k, hem + .02 * k, tr.V[:, 2])
            st = sim(st, st, tr.F, base_cols, pin, frames=26, stiff=16, bend=.5, scale=bg.get('scale', 1.045))
            st = smooth(st, tr.F, 1, .35)
        outer.append((st, tr.F))
        c = np.ones(len(st))
        if spec.get('suit'):
            c = np.stack([c, suit_panel(B, tr.V, tr.W, True), c * 0], 1)
        parts.append(['bottom', st, tr.F, c, spec.get('tb', 420), True])
        base_cols2 = base_cols + [(st, tr.F, .003)]
    else:
        sk = make_skirt(B, dress)
        st = B.skin(sk.V, Wm=sk.W)
        top = sk.V[:, 2].max()
        if use_sim:
            pin = (sk.V[:, 2] > top - .03 * k).astype(float)
            st = sim(st, st, sk.F, base_cols, pin, frames=34, stiff=10, bend=.4, scale=1.01)
            st = smooth(st, sk.F, 1, .35)
        outer.append((st, sk.F))
        parts.append([dress.get('slot', 'bottom'), st, sk.F, np.ones(len(st)), 300, True])
        base_cols2 = base_cols + [(st, sk.F, .003)]
    # --- top
    t, hem = make_top(B, tg)
    st = smooth(B.skin(t.V, Wm=t.W), t.F, 4, .5, keep_border=False)
    if use_sim:
        P, n = neck_plane(B, tg.get('neck', 0) * k, tg.get('neck_tilt', .5))
        pin = .9 * ss(.035, .0, -(t.V - P) @ n)
        if spec.get('pin_sleeves'):
            for s in 'LR':
                tt_ = polyproj(t.V, [B.J[f'upperarm01.{s}'][0], B.J[f'lowerarm01.{s}'][0], B.J[f'wrist.{s}'][0]])[0]
                pin = np.maximum(pin, ss(.4, .8, wsum(t.W, s, ARMP)) * ss(*spec['pin_sleeves'], tt_))
        st = sim(st, st, t.F, base_cols2, pin, frames=34, stiff=tg.get('stiff', 14), bend=tg.get('bend', .3), scale=tg.get('scale', 1.055))
        st = smooth(st, t.F, 1, .35)
    outer.append((st, t.F))
    c = np.ones(len(st))
    if spec.get('suit'):
        c = np.stack([c, suit_panel(B, t.V, t.W, False), c * 0], 1)
    parts.append(['top', st, t.F, c, spec.get('tt', 620), True])
    col = spec.get('collar')
    if col:
        cv, cf, cc = make_collar(B, neck_loop(t, st, B), col)
        parts.append(['top', cv, cf, cc, 9999, False])
    # --- skin: head+neck, hands/arms, lower legs
    bm = M(B.V[:13380], bodyF, WM[:13380])
    P, n = neck_plane(B, tg.get('neck', 0) * k, tg.get('neck_tilt', .5))
    MARG = (.055 if tg['sleeve'] > 1 else .11) * k
    f = (bm.V - P) @ n + MARG
    if tg.get('vneck'):
        vd, vw = tg['vneck']
        zz = (P[2] - bm.V[:, 2]) / (vd * k)
        f = np.where((bm.V[:, 1] < B.J['spine01'][0][1] - .02), np.maximum(f, vw * k * (1 - zz) * 1.2 + .02 - np.abs(bm.V[:, 0])), f)
    f = np.where((ARMW['L'] + ARMW['R'])[:13380] > .5, -1, f)
    f_raw = f
    hidden = ss(-MARG + .0, -MARG, 0) if False else None
    hb = M(bm.V - vnormals(bm.V, bodyF) * (.007 * ss(MARG * .8, MARG * .3, f_raw))[:, None], bm.F, bm.W)
    hd = clip(hb, f)
    if spec['hair']['kind'] != 'bald':
        # drop the scalp hidden under the hair so the face keeps its triangles
        hv = hd.V
        ix = np.nonzero(WM[:13380, BI['head']] > .5)[0]
        zt, chin = B.V[ix, 2].max(), B.J['jaw'][1][2] - .012 * k
        yb = B.V[ix, 1].max() - .098 * k
        ad = np.abs(np.degrees(np.arctan2(hv[:, 0], -(hv[:, 1] - yb))))
        lim = np.interp(ad, *zip(*HAIRLINE[spec['hair'].get('line', 'short')]))
        hd = clip(hd, (lim + .09 - (hv[:, 2] - chin) / (zt - chin)) * .2)
    # simplify symmetrically in the rest pose, then pose the light mesh
    hd = drop_hidden(hd, bvh(B.V[:13380], bodyF))
    full = hd
    fz = ss(.10 * k, .06 * k, np.abs(hd.V[:, 2] - B.J['eye.L'][0][2] + .03 * k)) * (hd.V[:, 1] < B.J['eye.L'][0][1] + .02) * (hd.V[:, 1] > B.V[:13380, 1][WM[:13380, BI['head']] > .5].min() + .022 * k)
    hd.V = smooth(hd.V, hd.F, 3, .5, mask=fz)
    v, F, _ = decimate(hd.V, hd.F, np.ones(len(hd.V)), spec.get('th', 540), sym=True)
    near = cKDTree(full.V).query(v, k=3)
    ww = 1 / (near[0] + 1e-5)
    Wh = (full.W[near[1]] * (ww / ww.sum(1, keepdims=True))[:, :, None]).sum(1)
    hd = M(v, F, Wh)
    cH = np.ones((len(hd.V), 3))
    face_colour(B, hd.V, cH, spec)
    parts.append(['skin', B.skin(hd.V, Wm=hd.W), hd.F, cH, 9999, False])
    for s in 'LR':
        T = polyproj(bm.V, [B.J[f'upperarm01.{s}'][0], B.J[f'lowerarm01.{s}'][0], B.J[f'wrist.{s}'][0]])[0]
        long_ = tg['sleeve'] > 1
        ab = M(bm.V - vnormals(bm.V, bodyF) * (.012 * ss(tg['sleeve'] - .04, tg['sleeve'] - .16, T))[:, None], bm.F, bm.W)
        a = clip(ab, np.where(ARMW[s][:13380] > (.5 if long_ else .12), (T - tg['sleeve'] + (.16 if long_ else .42)) * .28, -1))
        av_ = B.skin(a.V, Wm=a.W)
        if phone:
            av_ = behind_phone(av_, phone)
        parts.append(['skin', av_, a.F, np.ones(len(a.V)), 190 if tg['sleeve'] > 1.5 else 225, False])
        if dress:
            T = polyproj(bm.V, [B.J[f'upperleg01.{s}'][0], B.J[f'lowerleg01.{s}'][0], B.J[f'foot.{s}'][0]])[0]
            a = clip(bm, np.where(LEGW[s][:13380] > .5, np.minimum(T - .75, 2.08 - T), -1))
            parts.append(['skin', B.skin(a.V, Wm=a.W), a.F, np.ones(len(a.V)), 90, False])
        v, F, c = make_shoe(B, s, spec.get('shoe', {}))
        parts.append(['shoes', v, orient(v, F), c, 9999, False])
    # --- hair
    if spec['hair']['kind'] != 'bald':
        av = np.vstack([PV[:13380], st]); fa = bodyF + [[i + 13380 for i in q] for q in t.F]
        v, F, c = make_hair(B, spec['hair'], PV, bvh(av, fa), rng)
        parts.append(['hair', v, F, c, spec['hair'].get('tris', 430), False])
    # --- eyes: tiny dark balls behind the lids
    for s in ('l', 'r'):
        e = submesh(B.V, BF[f'helper-{s}-eye'], WM)
        c = e.V.mean(0); r = np.ptp(e.V[:, 0]) / 2
        u = nz(e.V - c)
        cc = np.where((-u[:, 1] > .86)[:, None], [[.06, .05, .05]], [[.75, .8, .85]])
        front = [q for q in e.F if (-u[q, 1]).mean() > .25]
        parts.append(['skin', B.skin(e.V, Wm=e.W), front, cc, 14, False])
    if phone:
        v, F, sv, sf = make_phone(phone)
        parts.append(['phone', v, F, np.ones(len(v)), 9999, False])
        parts.append(['screen', sv, sf, np.ones(len(sv)), 9999, False])
    for slot, v, F in make_items(B, spec):
        parts.append([slot, v, F, np.ones(len(v)), 9999, False])
    ob = finish(spec, parts)
    put_meta(ob, B, spec)
    return ob


def put_meta(ob, B, spec):
    """what the crowd script needs to turn a head: pivot at the neck, centre of the head"""
    ob['neck'] = [float(x) for x in B.pos('neck01')]
    ob['skull'] = [float(x) for x in B.pos('head')]
    ob['suit'] = int(bool(spec.get('suit')))


def only_pose(spec):
    B = Body(morph(spec))
    apply_pose(B, spec['posep'])
    return B


def drop_hidden(m, tree):
    """remove inner surfaces (mouth bag, nostrils) that can never be seen."""
    d = nz(np.random.default_rng(3).normal(size=(48, 3)))
    N = vnormals(m.V, m.F)
    keep = []
    for f in m.F:
        c, n = m.V[f].mean(0), nz(N[f].mean(0))
        esc = 0
        for q in d[d @ n > .15]:
            if tree.ray_cast(Vector(c + n * .0008), Vector(q), .25)[0] is None:
                esc += 1
        if esc > 1:
            keep.append(f)
    s = submesh(m.V, keep, m.W)
    # close the small openings that remain (lips, nostrils, skin folds) so no black slits show
    V, F, Wm = list(s.V), s.F, list(s.W)
    have = {(a, b) for f in F for a, b in zip(f, f[1:] + f[:1])}
    for L in ring_loops_any(F):
        P = s.V[L]
        if np.linalg.norm(P - np.roll(P, 1, 0), axis=1).sum() > .26:
            continue
        V.append(P.mean(0)); Wm.append(s.W[L].mean(0))
        for a, b in zip(L, L[1:] + L[:1]):
            if (a, b) in have:
                F.append([b, a, len(V) - 1])
            elif (b, a) in have:
                F.append([a, b, len(V) - 1])
    return M(np.array(V), F, np.array(Wm))


def ring_loops_any(F):
    return ring_loops(F, 2)


def face_colour(B, V, C, spec):
    """soft vertex-colour cues: brows, lips, eye sockets, stubble."""
    k = B.k
    e = B.J['eye.L'][0]
    m = B.J['jaw'][0]
    x, y, z = np.abs(V[:, 0]), V[:, 1], V[:, 2]
    fr = y < e[1] + .03 * k
    brow = np.exp(-((z - e[2] - .021 * k) / (.007 * k)) ** 2) * ss(.056, .046, x / k) * ss(.008, .014, x / k) * fr
    C *= (1 - .24 * brow)[:, None]
    sock = np.exp(-((z - e[2]) / (.010 * k)) ** 2 - ((x - e[0]) / (.018 * k)) ** 2) * fr
    C *= (1 - .2 * sock)[:, None]
    lipz = LIP(B)
    lip = np.exp(-((z - lipz) / (.009 * k)) ** 2) * ss(.028, .018, x / k) * fr
    C *= 1 - lip[:, None] * np.array([.15, .35, .3])
    if spec.get('beard'):
        b = ss(e[2] - .045 * k, e[2] - .070 * k, z) * ss(e[2] - .17 * k, e[2] - .14 * k, z) * (y < e[1] + .085 * k)
        C *= (1 - spec['beard'] * b * (1 - .5 * lip))[:, None]


def LIP(B):
    ix = np.unique(np.concatenate(BF['helper-upper-teeth']))
    ix2 = np.unique(np.concatenate(BF['helper-lower-teeth']))
    return (B.V[ix, 2].min() + B.V[ix2, 2].max()) / 2


def finish(spec, parts):
    VV, FF, CC, SS_ = [], [], [], []
    o = 0
    for slot, v, F, c, tris, hem in parts:
        two = np.ndim(c) == 2 and spec.get('suit') and slot in ('top', 'bottom') and hem
        v, F, c = decimate(v, F, c, tris)
        if two:
            v, F, c = cut_line(v, F, c)
        if hem:
            v, F, c = hems(v, F, c)
        for q in F:
            FF.append([i + o for i in q])
            SS_.append(SLOTS.index('panel' if two and np.mean(c[q, 1]) > 0 else slot))
        if two:
            c = np.repeat(c[:, :1], 3, 1)
        VV.append(v); CC.append(c)
        o += len(v)
    V, C = np.vstack(VV), np.vstack(CC)
    V[:, 2] = np.maximum(V[:, 2], 0)          # flatten contact areas onto the floor
    # vertex ambient occlusion (only from the figure itself + floor)
    N = vnormals(V, FF)
    tree = bvh(V, FF)
    rng = np.random.default_rng(1)
    dirs = nz(rng.normal(size=(40, 3)))
    ao = np.ones(len(V))
    for i in range(len(V)):
        d = nz(dirs + N[i] * 1.02)
        p0 = V[i] + N[i] * .006
        occ = 0
        for q in d:
            h = tree.ray_cast(Vector(p0), Vector(q), .35)
            if h[0] is not None:
                occ += 1 - h[3] / .35 * .7
        ao[i] = 1 - occ / len(d)
    C = np.clip(C * (.55 + .45 * ao)[:, None], 0, 1)
    name = spec['name']
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in V], [], FF)
    ob = bpy.data.objects.new(name, me)
    for s in SLOTS:
        me.materials.append(material(s))
    me.polygons.foreach_set('material_index', np.array(SS_, np.int32))
    a = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
    a.data.foreach_set('color', np.hstack([C, np.ones((len(C), 1))]).astype(np.float32).ravel())
    bm = bmesh.new(); bm.from_mesh(me)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-5)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    lay = bm.loops.layers.uv.new('UVMap')
    si = SLOTS.index('screen')
    for f in bm.faces:
        if f.material_index in (si, si - 1):
            f.smooth = False
        else:
            f.smooth = True
    bm.to_mesh(me); bm.free()
    for q in ('pose', 'sex', 'age'):
        ob[q] = spec[q]
    ob['height_m'] = spec['height']
    ob['palette'] = json.dumps(spec['pal'])
    return ob


DEFCOL = dict(skin=(.55, .34, .25), hair=(.05, .03, .02), top=(.12, .15, .22), bottom=(.05, .06, .09), shoes=(.35, .35, .35),
              phone=(.02, .02, .02), screen=(.6, .75, 1), panel=(.6, .6, .6), prop=(.7, .7, .7))


def material(s, rgb=None, tag=''):
    n = s + tag
    if n in bpy.data.materials:
        return bpy.data.materials[n]
    m = bpy.data.materials.new(n)
    m.use_nodes = True
    rgb = rgb or DEFCOL[s]
    m.diffuse_color = (*rgb, 1)
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value = dict(skin=.6, hair=.62, phone=.25).get(s, .85)
    if s == 'screen':
        b.inputs['Emission Color'].default_value = (*rgb, 1)
        b.inputs['Emission Strength'].default_value = 3
        b.inputs['Base Color'].default_value = (0, 0, 0, 1)
        return m
    ca = nt.nodes.new('ShaderNodeVertexColor'); ca.layer_name = 'Col'
    mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'
    mx.inputs['Factor'].default_value = 1
    mx.inputs[6].default_value = (*rgb, 1)
    nt.links.new(ca.outputs['Color'], mx.inputs[7])
    nt.links.new(mx.outputs[2], b.inputs['Base Color'])
    return m


# ------------------------------------------------------------------ rendering
def render(obs, path, az, rowlen, dark=False, res=(1500, 900), zoom=None, samples=20, height=1.95):
    sc = bpy.context.scene
    col = bpy.data.collections.new('sheet'); sc.collection.children.link(col)
    tmp = []
    rows = math.ceil(len(obs) / rowlen)
    a = math.radians(az)
    sx = 1.0
    w = sx * rowlen
    for i, o in enumerate(obs):
        q = o.copy(); q.data = o.data
        col.objects.link(q); tmp.append(q)
        q.rotation_euler = (0, 0, a)
        r, c = divmod(i, rowlen)
        q.location = ((c - (rowlen - 1) / 2) * sx, 0, -r * height)
        for s in range(len(q.material_slots)):
            q.material_slots[s].link = 'OBJECT'
            nm = SLOTS[s]
            q.material_slots[s].material = material(nm, tuple(json.loads(o['palette']).get(nm, DEFCOL[nm])), '_' + o.name)
        fl = bobj('fl', [(-.5 + q.location.x, -.6, q.location.z - .001), (.5 + q.location.x, -.6, q.location.z - .001), (.5 + q.location.x, .8, q.location.z - .001), (-.5 + q.location.x, .8, q.location.z - .001)], [[0, 1, 2, 3]])
        fl.data.materials.append(material('floor', (.18, .18, .19) if not dark else (.03, .03, .035), '_d' if dark else '_l'))
        fl.visible_shadow = False
        tmp.append(fl)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); col.objects.link(cam); tmp.append(cam)
    cam.data.type = 'ORTHO'
    hh = height * rows
    asp = res[0] / res[1]
    cam.data.ortho_scale = max(w, hh * asp) if zoom is None else zoom[2]
    zc = height / 2 - (rows - 1) * height / 2 - .03
    cam.location = (0 if zoom is None else zoom[0], -10, zc if zoom is None else zoom[1])
    cam.location.z += 10 * math.tan(math.radians(6))
    cam.rotation_euler = (math.radians(84), 0, 0)
    sc.camera = cam
    wd = bpy.data.worlds.get('w') or bpy.data.worlds.new('w'); sc.world = wd
    wd.use_nodes = True
    bg = wd.node_tree.nodes['Background']
    bg.inputs[0].default_value = (.5, .52, .55, 1) if not dark else (.10, .12, .2, 1)
    bg.inputs[1].default_value = .55 if not dark else .10

    def sun(rot, e, c, ang=.15):
        l = bpy.data.lights.new('s', 'SUN'); l.energy = e; l.color = c; l.angle = ang
        o = bpy.data.objects.new('s', l); o.rotation_euler = [math.radians(x) for x in rot]
        col.objects.link(o); tmp.append(o)
    if dark:
        sun((-62, 0, 35), 5, (1, .08, .10)); sun((-58, 0, -38), 5, (.15, .35, 1)); sun((35, 0, 20), .12, (.8, .85, 1))
    else:
        sun((50, 0, -35), 3.2, (1, .97, .92)); sun((60, 0, 60), .8, (.8, .88, 1))
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = samples
    sc.cycles.use_denoising = True
    sc.cycles.max_bounces = 3
    sc.render.threads_mode = 'FIXED'; sc.render.threads = 2
    sc.view_settings.view_transform = 'AgX' if not dark else 'Standard'
    sc.render.resolution_x, sc.render.resolution_y = res
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
    for q in tmp:
        d = q.data
        bpy.data.objects.remove(q)
        if isinstance(d, bpy.types.Mesh) and d.users == 0:
            bpy.data.meshes.remove(d)
    bpy.data.collections.remove(col)


def main():
    import time
    args = sys.argv[1:]
    only = args[args.index('--only') + 1].split(',') if '--only' in args else None
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.gravity = (0, 0, -9.81)
    obs, info = [], []
    for sp in VARIANTS:
        if only and sp['name'][:3] not in only:
            continue
        t = time.time()
        o = build(sp, '--no-sim' not in args)
        obs.append(o)
        c = np.array([v.co[:] for v in o.data.vertices])
        info.append(dict(name=sp['name'], pose=sp['pose'], sex=sp['sex'], age=sp['age'], height=sp['height'],
                         tris=len(o.data.polygons), verts=len(o.data.vertices), hair=sp['hair']['kind'],
                         bbox=[c.min(0).round(3).tolist(), c.max(0).round(3).tolist()], palette=sp['pal']))
        print(sp['name'], len(o.data.polygons), 'tris', np.bincount([q.material_index for q in o.data.polygons], minlength=7).tolist(), info[-1]['bbox'], round(time.time() - t, 1), 's', flush=True)
    for o in obs:
        sc.collection.objects.link(o)
    if '--dopisz' in args:  # do gotowej biblioteki: nowe zastępują stare o tej samej nazwie, reszta zostaje
        new = {o.name for o in obs}
        with bpy.data.libraries.load(OUT + '/people.blend') as (src, dst):
            dst.objects = [n for n in src.objects if n not in new and not n.endswith('.001')]
        have = {o.name.split('.')[0]: o for o in dst.objects}
        for sp in VARIANTS:
            if sp['name'] in have:
                put_meta(have[sp['name']], only_pose(sp), sp)
                sc.collection.objects.link(have[sp['name']])
        info = [i for i in json.load(open(OUT + '/people.json')) if i['name'] not in new] + info
    if not only or '--dopisz' in args:
        json.dump(info, open(OUT + '/people.json', 'w'), indent=1)
        for i, o in enumerate(obs):
            o.location = (i * 1.0, 0, 0)
        for o in obs:
            o.location = (0, 0, 0)
        every = {o for o in sc.collection.objects if o.type == 'MESH'}  # wprost do nadpisywanej biblioteki Blender nie zapisze
        bpy.data.libraries.write(OUT + '/people-nowe.blend', every, compress=True)
        os.replace(OUT + '/people-nowe.blend', OUT + '/people.blend')
    for o in obs:
        sc.collection.objects.unlink(o)
    if '--no-render' in args:
        return
    pre = OUT + '/sheet-' if not only else OUT + '/t-'
    n = len(obs)
    rl = min(n, 7 if n > 5 else n)
    r = math.ceil(n / rl)
    res = (260 * rl, int(260 * 1.95 * r)) if n > 5 else (380 * rl, 740)
    render(obs, pre + 'front.png', 35, rl, res=res)
    render(obs, pre + 'back.png', 180 + 35, rl, res=res)
    if '--dark' in args or not only:
        render(obs, pre + 'dim.png', 180 - 20, rl, dark=True, res=res)


if __name__ == '__main__':
    main()
