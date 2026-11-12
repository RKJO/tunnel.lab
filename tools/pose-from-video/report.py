"""Sheet for the owner: video frames with RTMPose points (red) and the fitted rig projected back (green).

    python report.py work/<id>.mp4 work/<id>.fits.json --out work/<id>-fit.jpg [--frames 12]

`fits.json` comes from draft.mjs (one fitted frame per entry, with `i`, `t`, `label`, `projected`, `residualPx`).
"""
import argparse
import json

import cv2
import numpy as np

from detect import sheet

# Halpe26 limbs: arms, legs, shoulders, hips, torso sides, then neck to head top and the feet (heel, big toe).
LIMBS = [(5, 7), (7, 9), (6, 8), (8, 10), (11, 13), (13, 15), (12, 14), (14, 16), (5, 6), (11, 12), (5, 11), (6, 12),
         (18, 17), (15, 24), (15, 20), (16, 25), (16, 21)]
RED, GREEN, CYAN = (40, 40, 230), (60, 220, 60), (255, 255, 0)


def draw(img, pts, colour, conf=None):
    for a, b in LIMBS:
        if max(a, b) >= len(pts):  # COCO-17 input: no head top, neck or feet
            continue
        if pts[a] is None or pts[b] is None or (conf is not None and min(conf[a], conf[b]) < 0.3):
            continue
        cv2.line(img, tuple(int(v) for v in pts[a]), tuple(int(v) for v in pts[b]), colour, 3, cv2.LINE_AA)
    for k, p in enumerate(pts):
        if p is not None and (conf is None or conf[k] >= 0.3):
            cv2.circle(img, (int(p[0]), int(p[1])), 5, colour, -1, cv2.LINE_AA)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('video')
    ap.add_argument('fits')
    ap.add_argument('--keypoints', help='detect.py output; default: next to the video')
    ap.add_argument('--out', required=True)
    ap.add_argument('--frames', type=int, default=12)
    a = ap.parse_args()

    with open(a.fits) as f:
        fits = json.load(f)
    with open(a.keypoints or a.video.rsplit('.', 1)[0] + '.keypoints.json') as f:
        kps = {fr['i']: fr['kps'] for fr in json.load(f)['frames']}
    chosen = [fits[int(j)] for j in np.linspace(0, len(fits) - 1, min(a.frames, len(fits)))]
    cap = cv2.VideoCapture(a.video)
    tiles = []
    for f in chosen:
        cap.set(cv2.CAP_PROP_POS_FRAMES, f['i'])
        ok, img = cap.read()
        if not ok:
            continue
        points = kps.get(f['i'])
        if points:
            draw(img, [p[:2] for p in points], RED, [p[2] for p in points])
        draw(img, f['projected'], GREEN)
        cv2.putText(img, f"{f['t']:.1f}s {f['label']} res={f['residualPx']:.0f}px", (20, 50),
                    cv2.FONT_HERSHEY_SIMPLEX, 1.3, CYAN, 3)
        h, w = img.shape[:2]
        tiles.append(cv2.resize(img, (480, int(480 * h / w))))
    if not tiles:
        raise SystemExit(f'{a.video}: none of the fitted frames could be read')
    cv2.imwrite(a.out, sheet(tiles), [cv2.IMWRITE_JPEG_QUALITY, 85])
    print(a.out)


if __name__ == '__main__':
    main()
