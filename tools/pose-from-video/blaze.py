"""BlazePose instead of RTMPose, for a computer that cannot fetch RTMPose's weights (a cloud session that reaches only package
registries): `detect.py --flyer … --model blaze`, `npm run wideo:stala -- … --detector blaze`.

It reads bodies upside down worse than RTMPose should, so it is not the first choice. Laid on several films at once the manikin
makes up for most of that; a single film it cannot save.

    venv/bin/pip install ai-edge-litert==2.5.0

The weights (pose_landmark_heavy.tflite, 28 MB, Apache-2.0) come at first run from the npm package @mediapipe/pose into
`~/.cache/blazepose`.
"""
import hashlib
import io
import os
import tarfile
import urllib.request

import cv2
import numpy as np

PACKAGE = 'https://registry.npmjs.org/@mediapipe/pose/-/pose-0.5.1675469404.tgz'
NAME, SHA = 'pose_landmark_heavy.tflite', '59e42d71bcd44cbdbabc419f0ff76686595fd265419566bd4009ef703ea8e1fe'
SIDE = 256  # the model's picture is SIDE x SIDE
WIDER = 1.25  # its body was taught to fill that much less than the whole of it
GAMMA = 0.65  # a dark suit before a dark door: the shadows are read lighter than the film shows them
LIMBS = [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]
# BlazePose's points in Halpe26's places (detect.py); the crown stays unseen, the neck and the mid-hip lie between two others.
PLACES = {0: 0, 1: 2, 2: 5, 3: 7, 4: 8, 5: 11, 6: 12, 7: 13, 8: 14, 9: 15, 10: 16, 11: 23, 12: 24, 13: 25, 14: 26, 15: 27, 16: 28,
          20: 31, 21: 32, 24: 29, 25: 30}
BETWEEN = {18: (11, 12), 19: (23, 24)}


def weights():
    path = os.path.expanduser(os.path.join('~', '.cache', 'blazepose', NAME))
    if not os.path.exists(path):
        with urllib.request.urlopen(PACKAGE, timeout=120) as answer, tarfile.open(fileobj=io.BytesIO(answer.read())) as package:
            data = package.extractfile(f'package/{NAME}').read()
        if hashlib.sha256(data).hexdigest() != SHA:
            raise SystemExit(f'ERROR: {PACKAGE}: wagi BlazePose są inne niż sprawdzone.')
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(f'{path}.{os.getpid()}', 'wb') as f:
            f.write(data)
        os.replace(f'{path}.{os.getpid()}', path)
    return path


def sure(v):
    return 1 / (1 + np.exp(-np.clip(v, -30, 30)))


def square(bgr, x, y, side, angle, pixels):
    """The square `side` wide round (x, y) of a picture, turned by `angle` (radians, clockwise), as pixels x pixels, and the
    2 x 3 matrix that leads its points back into the picture."""
    k, c, s = side / pixels, np.cos(angle), np.sin(angle)
    back = np.array([[k * c, -k * s, x - k * pixels / 2 * (c - s)], [k * s, k * c, y - k * pixels / 2 * (s + c)]])
    return cv2.warpAffine(bgr, back, (pixels, pixels), flags=cv2.INTER_AREA | cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_REPLICATE), back


def halpe(points, seen, anybody):
    """BlazePose's points in Halpe26's order, 26 x [x, y, sureness]."""
    out = np.zeros((26, 3))
    for place, i in PLACES.items():
        out[place] = *points[i], seen[i] * anybody
    for place, (i, j) in BETWEEN.items():
        out[place] = *((points[i] + points[j]) / 2), min(seen[i], seen[j]) * anybody
    return out


class Blaze:
    def __init__(self, threads=None):
        try:
            from ai_edge_litert.interpreter import Interpreter
        except ImportError:
            raise SystemExit('ERROR: --model blaze potrzebuje pakietu: venv/bin/pip install ai-edge-litert==2.5.0') from None
        self.net = Interpreter(weights(), num_threads=threads or os.cpu_count() or 2)
        self.net.allocate_tensors()
        self.takes = self.net.get_input_details()[0]['index']
        self.gives = {tuple(d['shape']): d['index'] for d in self.net.get_output_details()}
        self.lighter = np.array([255 * (v / 255) ** GAMMA for v in range(256)], np.uint8)

    def look(self, bgr, x, y, side, angle):
        """One reading of the square `side` wide round (x, y), turned by `angle` (radians, clockwise): 39 x [x, y] of the picture,
        how surely each was seen, and how surely there is anybody."""
        cut, back = square(bgr, x, y, side, angle, SIDE)
        cut = cv2.LUT(cv2.cvtColor(cut, cv2.COLOR_BGR2RGB), self.lighter)
        self.net.set_tensor(self.takes, cut[None].astype(np.float32) / 255)
        self.net.invoke()
        points = self.net.get_tensor(self.gives[(1, 195)]).reshape(39, 5)
        anybody = float(self.net.get_tensor(self.gives[(1, 1)])[0, 0])
        return points[:, :2] @ back[:, :2].T + back[:, 2], sure(points[:, 3]) * sure(points[:, 4]), anybody

    def stand(self, bgr, x, y, side, angle):
        """The same reading as Halpe26's 26 x [x, y, sureness]."""
        return halpe(*self.look(bgr, x, y, side, angle))

    def read(self, bgr, box, rotations=(0, 90, 180, 270)):
        """The flyer in his silhouette's box as detect.py wants him: (26 x [x, y, sureness], score, rotation). All ways up are
        tried, and the best is read once more in a square that stands as he does."""
        x, y = (box[0] + box[2]) / 2, (box[1] + box[3]) / 2
        side = WIDER * max(box[2] - box[0], box[3] - box[1])
        found = []
        for rotation in rotations:
            points, seen, anybody = self.look(bgr, x, y, side, -np.radians(rotation))
            found.append((anybody * seen[LIMBS].mean(), rotation, points, seen, anybody))
        best = max(found, key=lambda f: f[0])
        for _, rotation, points, _, _ in sorted(found, key=lambda f: -f[0])[:2]:
            # Points 33 and 34 are the middle of the hips and how far the body reaches from it, straight up.
            reach = points[34] - points[33]
            size = 2.5 * np.hypot(*reach)
            if 40 < size < 3 * side:
                again, seen, anybody = self.look(bgr, *points[33], size, np.arctan2(reach[1], reach[0]) + np.pi / 2)
                best = max(best, (anybody * seen[LIMBS].mean(), rotation, again, seen, anybody), key=lambda f: f[0])
        score, rotation, points, seen, anybody = best
        return halpe(points, seen, anybody), float(score), rotation
