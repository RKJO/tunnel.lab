"""Flight video -> what the film's camera did, frame by frame: where "up" is in the picture, where the film cuts
to another shot, and the lens.

A tunnel chamber is a vertical cylinder, so its straight lines are its verticals (glass seams, light strips,
posts). In the picture they aim at one vanishing point, and that point is where the tunnel's "up" lies for the
camera: it gives the camera's tilt and roll in every frame, whether the camera stands or follows the flyer up
the tunnel. Without it the tilt all frames share was taken for the camera's and removed, a flyer's own steady
slant with it (`path.mjs`).

    python camera.py work/<id>.mp4 --rate 10 --ranges 14-23 --out work/<id>.camera.json

Per sampled frame: `up` (see `up_direction`), `share` (how much of the picture's line length agrees: under about
0.4 the picture has too few verticals to trust) and `shot`, a number that grows at every hard cut. `focal` (pixels
at the film's width) is there only when the camera turned enough to measure it. Sampling follows detect.py's
`--rate` and `--ranges`, so both files speak of the same frames.
"""
import argparse
import json
import math
import os
import sys

import cv2
import numpy as np

from detect import parse_ranges, wanted

WIDTH = 960  # pictures are read at this width: enough for the lines, and the thresholds below are in its pixels

# A cut: the picture differs from the previous frame by more than CUT (0 the same, 2 nothing shared) and by more
# than CUT_RISE times what is usual around it. A camera swinging up the tunnel changes the picture as much
# within half a second, but in steps of 0.1-0.25; the RealFly film's cuts step by 0.7-1.9.
CUT = 0.6
CUT_RISE = 3


def signature(bgr):
    """Hue and saturation histograms on a 4 x 4 grid: a cut changes where things are, not only the colours."""
    hsv = cv2.cvtColor(cv2.resize(bgr, (160, 88), interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2HSV)
    cells = []
    for gy in range(4):
        for gx in range(4):
            cell = hsv[gy * 22:(gy + 1) * 22, gx * 40:(gx + 1) * 40]
            hist = cv2.calcHist([cell], [0, 1], None, [12, 8], [0, 180, 0, 256]).flatten()
            cells.append(hist / max(hist.sum(), 1))
    return np.concatenate(cells)


def cuts(steps, fps):
    """Indices at which a new shot starts, from the distance of each frame's signature to the previous one's."""
    steps = np.asarray(steps, dtype=float)
    k = max(2, round(fps * 0.5))
    return [i for i in range(1, len(steps))
            if steps[i] > CUT and steps[i] > CUT_RISE * np.median(steps[max(0, i - k):i + k])]


def segments(gray):
    """Line segments at least 4 % of the picture's width long, as rows x1, y1, x2, y2."""
    lines = cv2.createLineSegmentDetector(cv2.LSD_REFINE_STD).detect(gray)[0]
    if lines is None:
        return np.zeros((0, 4))
    lines = lines.reshape(-1, 4).astype(float)
    return lines[np.hypot(lines[:, 2] - lines[:, 0], lines[:, 3] - lines[:, 1]) > 0.04 * gray.shape[1]]


def vanishing(lines, tries=600, tolerance=2.0, seed=1):
    """The point most segments aim at, counted by their length: (homogeneous point, share of all length).

    ponytail: the lens is taken for a pinhole. A wide action camera bends the verticals near the picture's edge,
    which costs agreeing length there; undistort first if films from such cameras read poorly.
    """
    if len(lines) < 4:
        return None, 0.0
    rng = np.random.default_rng(seed)
    p1 = np.c_[lines[:, :2], np.ones(len(lines))]
    p2 = np.c_[lines[:, 2:], np.ones(len(lines))]
    through = np.cross(p1, p2)
    mid = (p1 + p2) / 2
    along = lines[:, 2:] - lines[:, :2]
    length = np.linalg.norm(along, axis=1)
    along = along / length[:, None]
    cos = math.cos(math.radians(tolerance))

    def agreeing(v):
        to = v[:2][None, :] - v[2] * mid[:, :2]  # from each midpoint towards v, also for v at infinity
        return np.abs((to * along).sum(axis=1)) > cos * np.maximum(np.linalg.norm(to, axis=1), 1e-12)

    best, best_score = None, 0.0
    for _ in range(tries):
        i, j = rng.choice(len(lines), 2, replace=False, p=length / length.sum())
        v = np.cross(through[i], through[j])
        if np.linalg.norm(v) < 1e-9:
            continue
        score = length[agreeing(v)].sum()
        if score > best_score:
            best, best_score = v, score
    if best is None:
        return None, 0.0
    # Once more on all that agree: the point nearest to their lines, longer segments counting for more.
    ok = agreeing(best)
    rows = through[ok] / np.linalg.norm(through[ok][:, :2], axis=1)[:, None] * length[ok][:, None]
    return np.linalg.svd(rows)[2][-1], float(best_score / length.sum())


def up_direction(point, cx, cy, width):
    """The vanishing point as a unit direction [x, y, z] in the camera's axes (x right, y down, z ahead) for a
    lens whose focal length equals the picture's width; for another focal length f scale x and y by width / f.
    Of the two opposite directions the one of an upright camera: "up" points up the picture, and for a camera
    looking straight along the tunnel, ahead."""
    d = np.array([(point[0] - cx * point[2]) / width, (point[1] - cy * point[2]) / width, point[2]])
    d /= np.linalg.norm(d)
    if d[1] > 1e-6 or (abs(d[1]) <= 1e-6 and d[2] < 0):
        d = -d
    return d


def focal_from_homography(h):
    """The focal length (pixels) of each of two pictures taken by a camera that only turned in between, from
    the homography between them in coordinates centred on the picture's middle. OpenCV's `focalsFromHomography`
    (stitching, autocalib.cpp); None for a picture the homography does not settle."""
    h = (h / h[2, 2]).flatten()

    def pick(v1, v2, d1, d2):
        if v1 < v2:
            v1, v2, d1, d2 = v2, v1, d2, d1
        if v1 > 0 and v2 > 0:
            return math.sqrt(v1 if abs(d1) > abs(d2) else v2)
        return math.sqrt(v1) if v1 > 0 else None

    def over(a, b):
        return a / b if b else -1.0

    d1, d2 = h[6] * h[7], (h[7] - h[6]) * (h[7] + h[6])
    second = pick(over(-(h[0] * h[1] + h[3] * h[4]), d1), over(h[0] ** 2 + h[3] ** 2 - h[1] ** 2 - h[4] ** 2, d2), d1, d2)
    d1, d2 = h[0] * h[3] + h[1] * h[4], h[0] ** 2 + h[1] ** 2 - h[3] ** 2 - h[4] ** 2
    first = pick(over(-h[2] * h[5], d1), over(h[5] ** 2 - h[2] ** 2, d2), d1, d2)
    return first, second


MOVED = 15  # pixels the background must move between two frames before their homography says anything of the lens
ENOUGH = 5  # this many pairs of frames must agree to a focal length before the film gets one


def focal_between(a, b, matcher):
    """One estimate of the focal length from two frames' (keypoints, descriptors), or None: too few matches, a
    camera that stood still, or a homography that fits no single lens."""
    if a[1] is None or b[1] is None:
        return None
    matches = matcher.match(a[1], b[1])
    if len(matches) < 30:
        return None
    pa = np.float32([a[0][m.queryIdx] for m in matches])
    pb = np.float32([b[0][m.trainIdx] for m in matches])
    h, inliers = cv2.findHomography(pa, pb, cv2.RANSAC, 2.0)
    if h is None or np.median(np.linalg.norm(pa - pb, axis=1)[inliers.ravel() == 1]) < MOVED:
        return None
    first, second = focal_from_homography(h)
    # Each alone swings by a factor of two with the noise; their geometric mean holds within a tenth.
    return math.sqrt(first * second) if first and second else None


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('video')
    ap.add_argument('--step', type=int, default=5, help='every n-th frame')
    ap.add_argument('--rate', type=float, help='frames sampled per second of film, instead of --step')
    ap.add_argument('--ranges', help='from-to seconds, comma separated; default: the whole film')
    ap.add_argument('--out', help='default: work/<video name>.camera.json')
    a = ap.parse_args()

    cap = cv2.VideoCapture(a.video)
    fps = cap.get(cv2.CAP_PROP_FPS)
    w, h = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH)), int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    total = max(1, int(cap.get(cv2.CAP_PROP_FRAME_COUNT)))
    step = max(1, round(fps / a.rate)) if a.rate else a.step
    ranges = parse_ranges(a.ranges)
    sampled = [i for i in range(0, total, step) if wanted(i / fps, ranges)]
    if not sampled:
        raise SystemExit(f'{a.video}: no frames in {a.ranges}')
    todo = set(sampled)
    size = (WIDTH, round(h * WIDTH / w))
    orb = cv2.ORB_create(3000)
    matcher = cv2.BFMatcher(cv2.NORM_HAMMING, crossCheck=True)

    # Every frame from the first sampled one on is looked at for cuts; the sampled ones also for lines and features.
    steps, read, previous = [], {}, None
    for i in range(sampled[-1] + 1):
        if not cap.grab():
            break
        if i < sampled[0]:
            continue
        ok, bgr = cap.retrieve()
        if not ok:
            break
        sig = signature(bgr)
        steps.append(0.0 if previous is None else float(np.abs(sig - previous).sum() / 16))
        previous = sig
        if i in todo:
            gray = cv2.cvtColor(cv2.resize(bgr, size), cv2.COLOR_BGR2GRAY)
            point, share = vanishing(segments(gray))
            points, descriptors = orb.detectAndCompute(gray, None)
            centre = np.float32([size[0] / 2, size[1] / 2])
            read[i] = {'up': None if point is None else up_direction(point, size[0] / 2, size[1] / 2, size[0]),
                       'share': share, 'features': (np.float32([p.pt for p in points]) - centre, descriptors)}
            print(f'{len(read)}/{len(sampled)}', file=sys.stderr, flush=True)

    starts = [sampled[0] + k for k in cuts(steps, fps)]
    frames, focals, before = [], [], None
    for i in sampled:
        if i not in read:
            break
        shot = sum(s <= i for s in starts)
        if before is not None and before[0] == shot:
            focal = focal_between(before[1], read[i]['features'], matcher)
            if focal:
                focals.append(focal)
        before = (shot, read[i]['features'])
        up = read[i]['up']
        frames.append({'i': i, 't': round(i / fps, 3), 'shot': shot, 'share': round(read[i]['share'], 3),
                       'up': None if up is None else [round(float(v), 5) for v in up]})

    focal = float(np.median(focals)) * w / WIDTH if len(focals) >= ENOUGH else None
    out = a.out or os.path.join('work', os.path.splitext(os.path.basename(a.video))[0] + '.camera.json')
    with open(out, 'w') as f:
        json.dump({'video': os.path.splitext(os.path.basename(a.video))[0], 'fps': fps, 'step': step, 'width': w,
                   'height': h, 'focal': focal and round(focal, 1), 'cuts': [round(s / fps, 3) for s in starts],
                   'frames': frames}, f)
    lens = f'focal {focal:.0f} px ({2 * math.degrees(math.atan(w / 2 / focal)):.0f}° across)' if focal else 'lens not measured (the camera did not turn)'
    sure = np.mean([f['share'] >= 0.4 for f in frames])
    print(f'{out}: {len(frames)} frames, verticals sure in {sure:.0%}, {len(starts)} cuts, {lens}')


if __name__ == '__main__':
    main()
