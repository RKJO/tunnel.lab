"""Flight video -> 2D keypoints of the flyer in the chamber (Halpe26, pixels), one person per sampled frame.

Halpe26 = the 17 COCO points + head top, neck, mid-hip, toes and heels: under a helmet the head top and the
neck are surer than nose and ears, and the feet give the ankles something to hold on to.
rtmlib (YOLOX + RTMPose) runs on 4 rotations of each frame: the detector misses many head-down flyers
upright, and the pose model is surer when the body stands. Points go back to frame coordinates, the same
person found in several rotations is merged, and only people with hips inside the chamber rectangle count
(reflections in the glass, instructors and spectators outside it are dropped).

    python detect.py work/<id>.mp4 --step 5 --chamber x0,y0,x1,y1 --out work/<id>.keypoints.json --sheet work/<id>.jpg

`--rate 10` samples about ten frames a second whatever the film's frame rate, `--ranges 0.5-9,12-15.5` reads
only those seconds (the studio's helper detects just the labelled segments). Progress goes to stderr as
`done/todo`, one line per detected frame.

Each found flyer also gets `z`: how far every COCO point lies towards the camera (RTMW3D-x, see `body_depth`).
The points themselves stay RTMPose's, and of the depth only the head's is used (`fit.mjs`): on a flyer the 3D
model sees whether the head is nearer than the hips, and is wrong limb by limb (research 3.11).

Every frame also lists `persons`: everyone surely seen with hips in the chamber, in the same format, so a click
on the film can pick another flyer than the largest one (pick.mjs).

`--flyer work/<id>/flights.json` (flights.py, a fixed camera) says where the flyer is: the pose model reads his
silhouette's box and nobody is looked for, so a flyer the detector would miss is read too, and faster. With it `--model
blaze` reads him with BlazePose (blaze.py), where RTMPose's weights cannot be fetched; it gives no `z`.
"""
import argparse
import json
import os
import sys

import cv2
import numpy as np

ROTATE = {90: cv2.ROTATE_90_CLOCKWISE, 180: cv2.ROTATE_180, 270: cv2.ROTATE_90_COUNTERCLOCKWISE}
SCORE_POINTS = slice(5, 17)  # shoulders to ankles: the face points say little about the pose


def unrotate(kps, rot, w, h):
    """Points found on a frame rotated by `rot` (clockwise, as cv2.ROTATE_*) back in the w x h frame."""
    out = kps.copy()
    x, y = kps[:, 0], kps[:, 1]
    if rot == 90:
        out[:, 0], out[:, 1] = y, h - 1 - x
    elif rot == 180:
        out[:, 0], out[:, 1] = w - 1 - x, h - 1 - y
    elif rot == 270:
        out[:, 0], out[:, 1] = w - 1 - y, x
    return out


def to_rotated(kps, rot, w, h):
    """Points of the w x h frame on that frame rotated by `rot`: the inverse of `unrotate`."""
    return unrotate(kps, (360 - rot) % 360, *((w, h) if rot % 180 == 0 else (h, w)))


def bbox(kps):
    return kps[:, 0].min(), kps[:, 1].min(), kps[:, 0].max(), kps[:, 1].max()


def area(b):
    return max(0.0, b[2] - b[0]) * max(0.0, b[3] - b[1])


def iou(a, b):
    inter = area((max(a[0], b[0]), max(a[1], b[1]), min(a[2], b[2]), min(a[3], b[3])))
    union = area(a) + area(b) - inter
    return inter / union if union else 0.0


def merge_duplicates(found, threshold=0.6):
    """One entry per person: of overlapping boxes (IoU > threshold) the one with the higher score stays."""
    kept = []
    for f in sorted(found, key=lambda f: -f[1]):
        if all(iou(bbox(f[0]), bbox(k[0])) <= threshold for k in kept):
            kept.append(f)
    return kept


GUESS = 0.3  # below this score the detector saw a person in the glass or the frame of the chamber, not a body


def in_chamber(persons, chamber):
    """People whose hip midpoint is inside the chamber rectangle."""
    x0, y0, x1, y1 = chamber
    inside = []
    for p in persons:
        hx, hy = p[0][[11, 12], :2].mean(axis=0)
        if x0 <= hx <= x1 and y0 <= hy <= y1:
            inside.append(p)
    return inside


def best_in_chamber(persons, chamber):
    """The flyer: of people whose hip midpoint is inside the chamber, the largest surely seen one; a tie goes to
    the surer one. In a wide shot the largest "person" is a guess as big as the chamber (score ~0.2) and the
    flyer a small sure one, so guesses count only when nobody is sure, and then the surest wins."""
    inside = in_chamber(persons, chamber)
    sure = [p for p in inside if p[1] >= GUESS]
    if sure:
        return max(sure, key=lambda p: (area(bbox(p[0])), p[1]))
    return max(inside, key=lambda p: p[1], default=None)


def detect_frame(bgr, body, rotations=(0, 90, 180, 270), box=None):
    """Everyone in the frame as (points, score, rotation); with `box`, x0, y0, x1, y1 of the flyer's silhouette, only
    him, from the rotation the pose model is surest of."""
    h, w = bgr.shape[:2]
    found = []
    for rot in rotations:
        img = bgr if rot == 0 else cv2.rotate(bgr, ROTATE[rot])
        if box is None:
            kps, scores = body(img)
        else:
            corners = np.array([[box[0], box[1], 1], [box[2], box[3], 1]], dtype=float)
            kps, scores = body.pose_model(img, bboxes=[list(bbox(to_rotated(corners, rot, w, h)))])
        for k, s in zip(kps, scores):
            pts = unrotate(np.column_stack([k, s]), rot, w, h)
            found.append((pts, float(s[SCORE_POINTS].mean()), rot))
    return merge_duplicates(found) if box is None else [max(found, key=lambda f: f[1])]


LOST = 0.25  # seconds: a silhouette found this near in time still says where the flyer is
SPARE = 0.08  # of the box's longer side, all round: a silhouette may miss a dark foot or a hand


def silhouettes(path):
    """`box_at(t)` out of flights.py's file: the flyer's box at film second `t` with SPARE room, None where nobody was
    seen."""
    with open(path) as f:
        seen = [f for f in json.load(f).get('frames', []) if 'box' in f]
    times, boxes = np.array([f['t'] for f in seen]), np.array([f['box'] for f in seen], dtype=float)

    def box_at(t):
        if not len(times) or np.abs(times - t).min() > LOST:
            return None
        x0, y0, x1, y1 = (float(np.interp(t, times, boxes[:, k])) for k in range(4))
        room = SPARE * max(x1 - x0, y1 - y0)
        return [x0 - room, y0 - room, x1 + room, y1 + room]
    return box_at


Z_RANGE = 2.1744869  # metres of root-relative depth RTMW3D was trained over (`z_range` in its config)
Z_BINS = 144  # depth bins either side of the root: 576 SimCC bins / split ratio 2 / 2 (rtmlib 0.0.16 takes 192)
BOX_MARGIN = 0.1  # the points leave out the helmet's crown, the hands and the feet; the model was trained on whole people


def body_depth(bgr, kps, pose3d, rotations=(0, 90, 180, 270)):
    """How far each of the 17 COCO points lies towards the camera, in metres from the middle of the hips; None
    where the 3D model did not see the point. `kps` is the flyer already chosen (frame pixels): the model reads
    his box in every rotation and the reading it is surest of counts, as it too is surer of a body that stands."""
    h, w = bgr.shape[:2]
    seen = kps[kps[:, 2] >= GUESS] if (kps[:, 2] >= GUESS).any() else kps
    best = None
    for rot in rotations:
        x0, y0, x1, y1 = bbox(to_rotated(seen, rot, w, h))
        mx, my = BOX_MARGIN * (x1 - x0), BOX_MARGIN * (y1 - y0)
        img = bgr if rot == 0 else cv2.rotate(bgr, ROTATE[rot])
        _, scores, simcc, _ = pose3d(img, bboxes=[[x0 - mx, y0 - my, x1 + mx, y1 + my]])
        score = float(scores[0][SCORE_POINTS].mean())
        if best is None or score > best[0]:
            best = (score, simcc[0][:17, 2], scores[0][:17])
    away = (best[1] / Z_BINS - 1) * Z_RANGE  # the model's depth grows away from the camera
    return [round(float(v), 3) if c >= GUESS else None for v, c in zip(away[[11, 12]].mean() - away, best[2])]


def as_json(p, z):
    kps, score, rot = p
    return {'rot': rot, 'score': round(score, 3),
            'kps': [[round(float(x), 1), round(float(y), 1), round(float(c), 3)] for x, y, c in kps], 'z': z}


def frame_people(bgr, found, chamber, pose3d, rotations=(0, 90, 180, 270)):
    """(best, chosen, persons): the flyer `best_in_chamber` picks, as raw detection and as JSON, and everyone
    surely seen with hips in the chamber, so the user can click another flyer on the film (pick.mjs). The chosen
    one is in `persons` unless only a guess was found; then `persons` is empty."""
    best = best_in_chamber(found, chamber)
    # ponytail: body_depth (RTMW3D in four rotations) runs for every person, so a frame with a coach in the
    # chamber costs twice; run it only for the picked flyer (after pick.mjs) if group films get slow.
    sure = [p for p in in_chamber(found, chamber) if p[1] >= GUESS]
    depth = lambda p: body_depth(bgr, p[0], pose3d, rotations) if pose3d else None
    persons = [as_json(p, depth(p)) for p in sure]
    if best is None:
        return None, None, persons
    chosen = next((j for p, j in zip(sure, persons) if p is best), None)
    return best, chosen or as_json(best, depth(best)), persons


def parse_ranges(text):
    """'0.5-9,12-15.5' -> [(0.5, 9.0), (12.0, 15.5)]; nothing -> the whole film."""
    return [tuple(float(v) for v in part.split('-')) for part in text.split(',')] if text else None


def wanted(t, ranges):
    return ranges is None or any(a <= t < b for a, b in ranges)


def sheet(tiles, cols=4):
    rows = [np.hstack(tiles[i:i + cols] + [np.zeros_like(tiles[0])] * (cols - len(tiles[i:i + cols])))
            for i in range(0, len(tiles), cols)]
    return np.vstack(rows)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('video')
    ap.add_argument('--step', type=int, default=5, help='every n-th frame')
    ap.add_argument('--rate', type=float, help='frames sampled per second of film, instead of --step')
    ap.add_argument('--ranges', help='from-to seconds, comma separated; default: the whole film')
    ap.add_argument('--chamber', help='x0,y0,x1,y1 in pixels; default: the whole frame')
    ap.add_argument('--flyer', help="flights.py's JSON: read the flyer in his silhouette's box instead of looking for people")
    ap.add_argument('--model', choices=('rtmpose', 'blaze'), default='rtmpose', help='blaze: see blaze.py; only with --flyer')
    ap.add_argument('--rotations', default='0,90,180,270')
    ap.add_argument('--out', help='default: work/<video name>.keypoints.json')
    ap.add_argument('--sheet', help='JPEG with 8 frames and the chosen skeleton, for a look by eye')
    a = ap.parse_args()
    if a.model == 'blaze' and not a.flyer:
        ap.error('--model blaze reads a body whose place is known: it needs --flyer')

    from rtmlib import BodyWithFeet, RTMPose3d, Wholebody3d, draw_skeleton  # heavy import, keeps the tests fast

    cap = cv2.VideoCapture(a.video)
    fps = cap.get(cv2.CAP_PROP_FPS)
    w, h = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH)), int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    # A single PNG (a render from the player) opens as an image sequence with a negative frame count.
    total = max(1, int(cap.get(cv2.CAP_PROP_FRAME_COUNT)))
    chamber = [int(v) for v in a.chamber.split(',')] if a.chamber else [0, 0, w, h]
    rotations = tuple(int(r) for r in a.rotations.split(','))
    step = max(1, round(fps / a.rate)) if a.rate else a.step
    ranges = parse_ranges(a.ranges)
    sampled = [i for i in range(0, total, step) if wanted(i / fps, ranges)]
    box_at = silhouettes(a.flyer) if a.flyer else None
    for_sheet = {sampled[int(j)] for j in np.linspace(0, len(sampled) - 1, 8)} if a.sheet and sampled else set()
    if a.model == 'blaze':
        from blaze import Blaze
        body, pose3d = Blaze(), None
        read = lambda bgr, box: [body.read(bgr, box, rotations)]
    else:
        body = BodyWithFeet(mode='balanced', backend='onnxruntime', device='cpu')
        # The first run fetches 369 MB from Hugging Face into ~/.cache/rtmlib.
        pose3d = RTMPose3d(Wholebody3d.MODE['balanced']['pose'], backend='onnxruntime', device='cpu')
        read = lambda bgr, box: detect_frame(bgr, body, rotations, box)

    frames, tiles = [], []
    todo = set(sampled)
    for i in range(sampled[-1] + 1 if sampled else 0):
        # grab() decodes but skips the conversion to an image, so the frame numbers stay exact.
        # ponytail: a range far into the film pays for the way there (a reel: ~400 frames/s); seek with
        # CAP_PROP_POS_FRAMES once long films are the norm and its frame accuracy is checked on them.
        if not cap.grab():
            break
        if i not in todo:
            continue
        ok, bgr = cap.retrieve()
        if not ok:
            break
        t = round(i / fps, 3)
        box = box_at(t) if box_at else None
        found = [] if box_at and box is None else read(bgr, box)
        best, chosen, persons = frame_people(bgr, found, chamber, pose3d, rotations)
        frames.append({'i': i, 't': t, **(chosen or {'rot': None, 'score': 0, 'kps': None}), 'persons': persons})
        if i in for_sheet:
            img = bgr.copy()
            cv2.rectangle(img, tuple(chamber[:2]), tuple(chamber[2:]), (255, 255, 0), 2)
            if best:
                img = draw_skeleton(img, best[0][None, :, :2], best[0][None, :, 2], kpt_thr=0.3)
            cv2.putText(img, f'{t:5.1f}s score={frames[-1]["score"]:.2f} rot={frames[-1]["rot"]}', (20, 50),
                        cv2.FONT_HERSHEY_SIMPLEX, 1.4, (255, 255, 0), 3)
            tiles.append(cv2.resize(img, (480, int(480 * h / w))))
        print(f'{len(frames)}/{len(sampled)}', file=sys.stderr, flush=True)

    if not frames:
        raise SystemExit(f'{a.video}: no frames read (wrong path, unreadable file, or --step longer than the clip)')
    out = a.out or os.path.join('work', os.path.splitext(os.path.basename(a.video))[0] + '.keypoints.json')
    with open(out, 'w') as f:
        json.dump({'video': os.path.splitext(os.path.basename(a.video))[0], 'fps': fps, 'step': step,
                   'width': w, 'height': h, 'chamber': chamber, 'frames': frames}, f)
    if a.sheet and tiles:
        cv2.imwrite(a.sheet, sheet(tiles), [cv2.IMWRITE_JPEG_QUALITY, 85])

    s = np.array([f['score'] for f in frames])
    print(f'{out}: {len(frames)} frames, score>=0.5 in {np.mean(s >= 0.5):.0%}, nobody in {np.mean(s == 0):.0%}')
    print('   t[s]   n  >=0.5  mean  rotations')
    for t0 in range(int(frames[0]['t']) // 5 * 5, int(frames[-1]['t']) + 1, 5):
        win = [f for f in frames if t0 <= f['t'] < t0 + 5]
        if win:
            sc = np.array([f['score'] for f in win])
            rots = {r: sum(f['rot'] == r for f in win) for r in rotations}
            print(f'{t0:4d}-{t0 + 5:<3d}{len(win):3d}  {np.mean(sc >= 0.5):5.0%}  {sc.mean():.2f}  {rots}')


if __name__ == '__main__':
    main()
