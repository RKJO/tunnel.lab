"""Body depth from SAM 3D Body (Meta, SAM License), run on this computer: for the frames of a film detect.py found
a flyer in, how far each point lies towards the camera from the middle of the hips (metres). draft.mjs takes
`<id>.body3d.json` lying beside the keypoints and holds the fit to it (fit.mjs `depth`): the 2D points alone leave
every limb two depths that draw the same picture. On the truth renders the avatar's depth error fell from
6–38 cm to 7–13 cm (research 3.14). It also keeps SAM's spine (MHR joints from the pelvis to the neck), from which
the fit takes how the back bends (fit.mjs `samBend`): our 26 points have none on the spine (research 3.15).

Its own environment (torch, Meta's code, 2.8 GB of weights): ./body3d-setup.sh once. On a laptop CPU a frame
takes about 20 s, hence --every.

    body3d/venv/bin/python body3d.py work/W_gkJxJ_eFM.mp4 --ranges 7-38 --every 3

The output is rewritten after every frame and a second run skips the frames already in it.
"""
import argparse
import json
import os
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
HOME = os.path.join(HERE, 'body3d')
os.environ.setdefault('TORCH_HOME', os.path.join(HOME, 'torch'))  # the pinned DINOv3 code of body3d-setup.sh
sys.path.insert(0, os.path.join(HOME, 'src'))

import cv2  # noqa: E402
import numpy as np  # noqa: E402
import torch  # noqa: E402

# Meta's code moves tensors to "cuda" in a few places; here there is only the CPU.
torch.Tensor.cuda = lambda self, *a, **k: self
import sam_3d_body.utils as su  # noqa: E402
import sam_3d_body.sam_3d_body_estimator as est  # noqa: E402
import sam_3d_body.models.meta_arch.sam3d_body as arch  # noqa: E402
from sam_3d_body import SAM3DBodyEstimator, load_sam_3d_body  # noqa: E402
from sam_3d_body.metadata.mhr70 import mhr_names  # noqa: E402

_to = su.recursive_to
est.recursive_to = arch.recursive_to = lambda x, target: _to(x, 'cpu' if target == 'cuda' else target)

# Halpe26 index (detect.py) -> MHR70 point; head top, neck and mid-hip have no counterpart.
HALPE = {0: 'nose', 1: 'left-eye', 2: 'right-eye', 3: 'left-ear', 4: 'right-ear', 5: 'left-shoulder',
         6: 'right-shoulder', 7: 'left-elbow', 8: 'right-elbow', 9: 'left-wrist', 10: 'right-wrist', 11: 'left-hip',
         12: 'right-hip', 13: 'left-knee', 14: 'right-knee', 15: 'left-ankle', 16: 'right-ankle',
         20: 'left-big-toe-tip', 21: 'right-big-toe-tip', 22: 'left-small-toe-tip', 23: 'right-small-toe-tip',
         24: 'left-heel', 25: 'right-heel'}
SEEN = 0.3  # detect.py score a point needs to count for the person box


def box_of(kps, w, h):
    """The detected points' box, a fifth of its longer side wider each way; None when under four points are seen."""
    pts = np.array([p[:2] for p in kps if p[2] >= SEEN])
    if len(pts) < 4:
        return None
    lo, hi = pts.min(0), pts.max(0)
    pad = 0.2 * (hi - lo).max()
    return np.array([max(0, lo[0] - pad), max(0, lo[1] - pad), min(w, hi[0] + pad), min(h, hi[1] + pad)], float)


MHR_SPINE = [1, 34, 35, 36, 37, 110]  # MHR joints from the pelvis up the four vertebrae to the neck


def body_of(person):
    """One frame of the output from SAM's answer (camera frame: x right, y down, z away from the camera).
    `depth`: Halpe26 list of metres towards the camera from the middle of the hips. `spine` (MHR_SPINE) and `side`
    (left hip to right hip): metres from the middle of the hips, x right, y up, z towards the camera."""
    points = person['pred_keypoints_3d']
    left, right = points[mhr_names.index('left-hip')], points[mhr_names.index('right-hip')]
    hips = (left + right) / 2
    ours = lambda v: [round(float(v[0]), 4), round(float(-v[1]), 4), round(float(-v[2]), 4)]  # noqa: E731
    return {'depth': [ours(points[mhr_names.index(HALPE[i])] - hips)[2] if i in HALPE else None for i in range(26)],
            'spine': [ours(person['pred_joint_coords'][j] - hips) for j in MHR_SPINE],
            'side': ours(right - left)}


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('video')
    ap.add_argument('--keypoints', help='detect.py output; default: work/<video name>.keypoints.json')
    ap.add_argument('--camera', help='camera.py output, for its focal length; default: beside the keypoints if there')
    ap.add_argument('--ranges', help='from-to seconds, comma separated; default: the whole film')
    ap.add_argument('--every', type=int, default=1, help='every n-th frame with a flyer found')
    ap.add_argument('--min-score', type=float, default=0.5)
    ap.add_argument('--out', help='default: beside the keypoints, .body3d.json')
    a = ap.parse_args()
    name = os.path.splitext(os.path.basename(a.video))[0]
    kp_path = a.keypoints or os.path.join('work', f'{name}.keypoints.json')
    if not kp_path.endswith('keypoints.json') and not (a.out and a.camera):
        raise SystemExit('a keypoints file not named *keypoints.json needs --out and --camera')
    cam_path = a.camera or kp_path[:-len('keypoints.json')] + 'camera.json'
    out_path = a.out or kp_path[:-len('keypoints.json')] + 'body3d.json'
    kp = json.load(open(kp_path))
    focal = json.load(open(cam_path)).get('focal') if os.path.exists(cam_path) else None
    ranges = [tuple(map(float, r.split('-'))) for r in a.ranges.split(',')] if a.ranges else [(0, float('inf'))]
    chosen = [f for f in kp['frames'] if f.get('kps') and f['score'] >= a.min_score
              and any(lo <= f['t'] <= hi for lo, hi in ranges)][::a.every]
    kept = json.load(open(out_path)) if os.path.exists(out_path) else {'video': kp['video'], 'frames': []}
    done = {f['i'] for f in kept['frames']}
    todo = [f for f in chosen if f['i'] not in done]
    if not todo:  # all measured already: no need to load the model
        print(f'{out_path}: {len(kept["frames"])} frames')
        return

    ckpt = os.path.join(HOME, 'ckpt')
    model, cfg = load_sam_3d_body(os.path.join(ckpt, 'model.ckpt'), device='cpu',
                                  mhr_path=os.path.join(ckpt, 'assets', 'mhr_model.pt'))
    estimator = SAM3DBodyEstimator(sam_3d_body_model=model, model_cfg=cfg)
    cap = cv2.VideoCapture(a.video)
    for n, f in enumerate(todo):
        cap.set(cv2.CAP_PROP_POS_FRAMES, round(f['t'] * kp['fps']))
        ok, bgr = cap.read()
        box = box_of(f['kps'], bgr.shape[1], bgr.shape[0]) if ok else None
        if box is None:
            continue
        h, w = bgr.shape[:2]
        # Without a measured lens the model's own guess (focal = the picture's diagonal).
        cam = torch.tensor([[[focal, 0, w / 2], [0, focal, h / 2], [0, 0, 1]]], dtype=torch.float32) if focal else None
        started = time.time()
        person = estimator.process_one_image(cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB), bboxes=box[None], cam_int=cam,
                                             inference_type='body')[0]
        kept['frames'].append({'i': f['i'], 't': f['t'], **body_of(person)})
        kept['frames'].sort(key=lambda g: g['i'])
        with open(out_path + '.tmp', 'w') as out:  # then renamed: stopped mid-write, the frames so far stay whole
            json.dump(kept, out)
        os.replace(out_path + '.tmp', out_path)
        print(f"{n + 1}/{len(todo)} t={f['t']:.1f} s, {time.time() - started:.0f} s", file=sys.stderr, flush=True)
    print(f'{out_path}: {len(kept["frames"])} frames')


if __name__ == '__main__':
    main()
