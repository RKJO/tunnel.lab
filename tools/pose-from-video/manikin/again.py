"""The detector asked once more, now that it is known where he is and which way up.

A pose model learnt people who stand. Head down or flat on the air it takes left for right and his feet for his head; turned
so that he stands, the same picture is read far better. Where he is comes from the first search, so this reading tells only
what the outline cannot: which side is his left, and where his nose and ears are.
"""
import numpy as np

from .clock import crossing
from .model import ANKLE_L, ANKLE_R, HEAD, HIPS, joints

AROUND = 1.45  # of his height: the side of the square he is read in
SHORTEST = 0.35  # metres across the picture from his feet to his head: shorter, he flies at the camera, and no way up is up
FACE = (0, 3, 4)  # the nose and the ears
MEET = 0.1  # metres: lines of sight that pass farther apart looked at two different things


def detector(name):
    """`(picture, x, y, side, angle) -> 26 x [x, y, sureness]`, one reading of a square turned so that he stands; None for
    a detector that cannot be had here."""
    if name == 'blaze':
        from blaze import Blaze
        return Blaze(threads=1).stand
    if name != 'rtmpose':
        return None
    from blaze import square
    from rtmlib import BodyWithFeet
    pose = BodyWithFeet(mode='balanced', backend='onnxruntime', device='cpu').pose_model

    def stand(bgr, x, y, side, angle):
        cut, back = square(bgr, x, y, side, angle, 384)
        points, sure = pose(cut, bboxes=[[80, 40, 304, 344]])  # it widens the box by a quarter itself
        return np.column_stack([points[0] @ back[:, :2].T + back[:, 2], sure[0]])
    return stand


def standing(film, read, flights, bodies, stature):
    """One film read again: for every flight `{moment: 26 x [x, y, sureness]}`, in the film's pixels. Every moment is asked: one
    reading in three has his sides wrong, and only many of them together tell."""
    out = [{} for _ in flights]
    wanted = film.wanted(flights)
    for j, picture in film.read(wanted):
        for n, k, _ in wanted[j]:
            J = joints(bodies[n][k]).astype(float)
            seen = film.lens.facing(J[HIPS])
            if seen is None:
                continue
            _, _, _, at, metres = seen
            ends, ahead = film.lens.draw(np.stack([(J[ANKLE_L] + J[ANKLE_R]) / 2, J[HEAD]]))
            up, scale = ends[1] - ends[0], np.sqrt(abs(np.linalg.det(metres)))
            if ahead.min() < 0.2 or np.hypot(*up) < SHORTEST * scale:
                continue
            if not (-0.5 * scale < at[0] < film.lens.width + 0.5 * scale and -0.5 * scale < at[1] < film.lens.height + 0.5 * scale):
                continue
            out[n][k] = read(picture, at[0], at[1], AROUND * stature * scale, np.arctan2(up[1], up[0]) + np.pi / 2)
    return out


def faces(lenses, read, moments):
    """The nose and the ears in space, moment by moment, out of `read[film][moment]`: 26 places like the joined points', None
    but for these three, or None where the films do not agree on them."""
    out = [None] * moments
    for k in range(moments):
        found = [None] * 26
        for i in FACE:
            ways, sure = [], []
            for lens, own in zip(lenses, read):
                p = own.get(k)
                known = p is not None and p[i, 2] >= 0.4
                ways.append(lens.ways(p[i, :2]) if known else np.full((1, 3), np.nan))
                sure += [p[i, 2]] if known else []
            place, off = crossing(lenses, ways)
            if off[0] < MEET:
                found[i] = [*place[0], float(np.mean(sure))]
        out[k] = found if all(found[i] for i in FACE) else None
    return out
