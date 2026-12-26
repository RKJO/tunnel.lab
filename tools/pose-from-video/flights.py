"""A film from a fixed camera -> the empty chamber, the flyer's silhouette frame by frame, and the flights.

The camera stands still and one person flies, so whatever differs from the film's own background is that person.
He goes back to the door after every figure, and there the film is cut: a flight runs from the door to the door.

    python flights.py film.mp4 --regions work/<id>/regions.json --rate 12.5 --out work/<id>/flights.json

`--regions` says where the picture shows the chamber and its doorway (fixed-camera.mjs works it out of the measured
camera): `{ width, height, chamber: [[x, y], ...], door: [[x, y], ...], metre }`, points whose convex hulls are those
two places and a metre's length at the chamber's axis, in the pixels of a `width` x `height` picture; the film may be
larger or smaller, not of another shape. Without it only the background is made, which is what a camera is measured
on (calibrate.mjs).

Beside `--out` go `background.png` (the empty chamber, full size) and `flights.jpg`: for every flight one picture
with the flyer every 0.4 s, to see at a glance whether the film was cut where it should be. In the JSON: `flights`
(`from` and `to`, seconds), `frames` with the silhouette's box, middle (pixels) and area (square metres at the axis),
and `up`, the vertical as the background's own lines show it (see camera.py): a camera moved since it was measured
does not agree with it. Progress goes to stderr as `done/todo`.
"""
import argparse
import json
import os
import sys

import cv2
import numpy as np

from camera import segments, up_direction, vanishing

WIDTH = 960  # silhouettes are looked for at this width
SAMPLES = 51  # frames, evenly spread over the film, whose median is the background

# A pixel is surely the flyer's when it parts from the background by this much (0-255, the channel that parts most),
# and by this many times what it moves by itself (the net, a wavering light). A dark leg against a dark hall parts by
# half as much: that counts where it hangs on something sure. Without it half of the test film's silhouettes lost a
# tenth of the body or more.
DIFFERS = 26
RESTLESS = 5
FAINT = 0.45

# Square metres at the chamber's axis. A flyer shows 0.4-0.9 of them; less than SPECK is noise, and a PART this near
# (metres) to the largest piece belongs to it: a post or a dark sleeve cuts a silhouette in two.
SPECK = 0.02
PART = 0.25
# He is in the chamber when this much of him is outside the doorway: square metres, and as a part of the silhouette.
OUTSIDE = 0.12
OUTSIDE_SHARE = 0.35

REST = 1.2  # seconds at the door (or out of the picture) that end a flight; a flyer who only crosses in front of it is quicker
SHORTEST = 2.5  # seconds: anything shorter is somebody leaning in
TRAVELS = 1.0  # metres across or up the picture that a flight covers at least
# From the side the doorway hides a part of the chamber in front of it, and figures start there, by the Start
# Sideline, often flying straight at the camera: in the picture he hardly moves for a second. So a flight takes this
# many seconds more at each end, as long as he is seen. (Waiting for him to stand still clipped four of eight Snakes
# of the test film by a tenth of a second or more.)
LEAD = 2.0

SHOWN = 0.4  # seconds between the flyer's pictures on the sheet


def background(frames):
    """The median of the frames (uint8, H x W x 3), and how much each pixel moves by itself (one sigma, the channel
    that moves most). Both hold as long as the flyer covers a pixel in fewer than half of them."""
    stack = np.stack(frames)
    middle = len(stack) // 2
    out = np.empty(stack.shape[1:], np.uint8)
    restless = np.empty(stack.shape[1:3], np.float32)
    for y in range(0, stack.shape[1], 64):  # in bands: a copy of all frames of a 4K film would not fit
        band = stack[:, y:y + 64]
        out[y:y + 64] = np.partition(band, middle, axis=0)[middle]
        off = np.abs(band.astype(np.int16) - out[y:y + 64].astype(np.int16)).astype(np.uint8)
        restless[y:y + 64] = 1.4826 * np.partition(off, middle, axis=0)[middle].max(axis=-1)
    return out, restless


def hull(points, scale, shape):
    """The convex hull of `points` (pixels of the film) as a mask of the small picture."""
    mask = np.zeros(shape, np.uint8)
    corners = cv2.convexHull(np.float32(points) * scale).reshape(-1, 2)
    # Points of the chamber lie far outside the picture too; past this the drawing's integers would overflow.
    cv2.fillPoly(mask, [np.clip(corners, -8000, 8000).round().astype(np.int32)], 255)
    return mask


class Eye:
    """What the fixed camera needs to tell the flyer from the chamber, in the small picture's pixels."""

    def __init__(self, back, restless, regions):
        self.back = back
        scale = back.shape[1] / regions['width']
        self.metre = regions['metre'] * scale
        self.chamber = hull(regions['chamber'], scale, back.shape[:2])
        self.door = hull(regions['door'], scale, back.shape[:2])
        self.limit = np.clip(np.maximum(DIFFERS, RESTLESS * restless), 0, 255).astype(np.uint8)
        self.faint = (FAINT * self.limit).astype(np.uint8)
        self.light = float(np.median(back[self.chamber > 0]))
        k = max(3, round(0.05 * self.metre) | 1)
        self.close = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k, k))

    def silhouette(self, small):
        """The flyer in one frame: `{ area, outside, box, middle, mask }` in the small picture's pixels (areas in
        square metres), or None when nobody is seen."""
        # The camera's own exposure drifts: the frame is brought to the background's brightness first.
        light = float(np.median(small[self.chamber > 0]))
        if light > 0 and 0.6 < self.light / light < 1.6:
            small = cv2.convertScaleAbs(small, alpha=self.light / light)
        differs = cv2.absdiff(small, self.back).max(axis=2)

        def beyond(limit):
            mask = cv2.bitwise_and(cv2.compare(differs, limit, cv2.CMP_GT), self.chamber)
            return cv2.morphologyEx(mask, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))

        surely = beyond(self.limit)
        mask = cv2.morphologyEx(cv2.bitwise_or(surely, beyond(self.faint)), cv2.MORPH_CLOSE, self.close)
        count, labels, stats, _ = cv2.connectedComponentsWithStats(mask, connectivity=8)
        square = self.metre ** 2
        sure = np.bincount(labels[surely > 0], minlength=count)
        pieces = [k for k in range(1, count) if sure[k] > SPECK * square]
        if not pieces:
            return None
        outside = np.bincount(labels[(self.door == 0)], minlength=count)
        # Somebody who stood at the door for most of the film is part of the background there, and his place shows as
        # a ghost while he flies: whoever is outside the doorway goes first.
        main = max(pieces, key=lambda k: (outside[k] > OUTSIDE * square, outside[k], stats[k, cv2.CC_STAT_AREA]))
        x, y, w, h = stats[main, :4]
        near = PART * self.metre
        parts = [k for k in pieces if k == main or (
            stats[k, 0] < x + w + near and stats[k, 0] + stats[k, 2] > x - near and
            stats[k, 1] < y + h + near and stats[k, 1] + stats[k, 3] > y - near and outside[k] > 0.5 * stats[k, 4])]
        own = np.isin(labels, parts)
        rows, cols = np.nonzero(own)
        return {'area': len(rows) / square, 'outside': sum(int(outside[k]) for k in parts) / square,
                'box': (int(cols.min()), int(rows.min()), int(cols.max()) + 1, int(rows.max()) + 1),
                'middle': (float(cols.mean()), float(rows.mean())), 'mask': own}


def in_chamber(s):
    return s is not None and s['outside'] >= max(OUTSIDE, OUTSIDE_SHARE * s['area'])


def cut(frames, metre):
    """`[(from, to)]` seconds of the flights: runs of frames with the flyer in the chamber (`inside`), cut where he
    was at the door or gone for REST, and LEAD more at each end. `frames` = [{ t, inside, middle }] (no `middle` where
    nobody is seen), `metre` in the pixels of `middle`."""
    runs = []  # [first, last] indices
    for k, f in enumerate(frames):
        if not f['inside']:
            continue
        if runs and f['t'] - frames[runs[-1][1]]['t'] <= REST:
            runs[-1][1] = k
        else:
            runs.append([k, k])

    def flies(first, last):
        middles = np.array([f['middle'] for f in frames[first:last + 1] if f['inside']])
        return frames[last]['t'] - frames[first]['t'] >= SHORTEST and np.ptp(middles, axis=0).max() >= TRAVELS * metre

    def reach(k, way):
        edge = frames[k]['t']
        while 0 <= k + way < len(frames) and frames[k + way].get('middle') and abs(frames[k + way]['t'] - edge) <= LEAD:
            k += way
        return frames[k]['t']

    runs = [run for run in runs if flies(*run)]
    spans = [[reach(first, -1), reach(last, 1)] for first, last in runs]
    for before, after, (_, last), (first, _) in zip(spans, spans[1:], runs, runs[1:]):
        # A short moment at the door belongs half to the flight before it and half to the one after.
        middle = (frames[last]['t'] + frames[first]['t']) / 2
        before[1], after[0] = min(before[1], middle), max(after[0], middle)
    return [tuple(span) for span in spans]


def sheet(back, flights, shown, cols=2, width=720):
    """One picture per flight: the empty chamber with the flyer as he was every SHOWN seconds."""
    tiles = []
    for n, (a, b) in enumerate(flights):
        tile = back.copy()
        for t, (x0, y0, x1, y1), crop, mask in shown:
            if a <= t <= b:
                tile[y0:y1, x0:x1][mask] = crop[mask]
        tile = cv2.resize(tile, (width, round(tile.shape[0] * width / tile.shape[1])), interpolation=cv2.INTER_AREA)
        text = f'{n + 1}: {a:.1f}-{b:.1f} s'
        for colour, thick in (((0, 0, 0), 5), ((255, 255, 255), 2)):
            cv2.putText(tile, text, (14, 34), cv2.FONT_HERSHEY_SIMPLEX, 0.9, colour, thick, cv2.LINE_AA)
        tiles.append(tile)
    tiles += [np.zeros_like(tiles[0])] * (-len(tiles) % cols)
    return np.vstack([np.hstack(tiles[k:k + cols]) for k in range(0, len(tiles), cols)])


def read(video, wanted):
    """The frames of the film whose numbers are in `wanted` (sorted), as (number, picture)."""
    cap = cv2.VideoCapture(video)
    todo = set(wanted)
    for i in range(wanted[-1] + 1 if wanted else 0):
        if not cap.grab():
            break
        if i in todo:
            ok, bgr = cap.retrieve()
            if not ok:
                break
            yield i, bgr


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('video')
    ap.add_argument('--regions', help='where the chamber and the doorway are; without it only the background is made')
    ap.add_argument('--rate', type=float, default=12.5, help='frames looked at per second of film')
    ap.add_argument('--out', required=True, help='the JSON; background.png and flights.jpg go beside it')
    a = ap.parse_args()

    cap = cv2.VideoCapture(a.video)
    fps, total = cap.get(cv2.CAP_PROP_FPS), int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
    if not fps or total < 1:
        raise SystemExit(f'{a.video}: no frames read (wrong path or unreadable file)')
    regions = None
    if a.regions:
        with open(a.regions) as f:
            regions = json.load(f)
    shape = cap.get(cv2.CAP_PROP_FRAME_WIDTH) / cap.get(cv2.CAP_PROP_FRAME_HEIGHT)
    if regions and abs(shape / (regions['width'] / regions['height']) - 1) > 0.01:
        raise SystemExit(f'{a.video}: the picture is not of the shape the camera was measured in ({regions["width"]}x{regions["height"]})')
    beside = os.path.dirname(os.path.abspath(a.out))
    picked = sorted({int(i) for i in np.linspace(0, total - 1, SAMPLES)})
    back, restless = background([bgr for _, bgr in read(a.video, picked)])
    height, width = back.shape[:2]
    cv2.imwrite(os.path.join(beside, 'background.png'), back)

    small = (WIDTH, round(height * WIDTH / width))

    def shrink(picture):
        return cv2.resize(picture, small, interpolation=cv2.INTER_AREA)

    back_small = shrink(back)
    point, share = vanishing(segments(cv2.cvtColor(back_small, cv2.COLOR_BGR2GRAY)))
    up = None if point is None else [round(float(v), 5) for v in up_direction(point, small[0] / 2, small[1] / 2, small[0])]
    out = {'video': os.path.basename(a.video), 'fps': fps, 'width': width, 'height': height, 'seconds': round(total / fps, 2),
           'up': up, 'share': round(share, 3)}

    if regions:
        eye = Eye(back_small, shrink(restless), regions)
        scale = small[0] / width
        step = max(1, round(fps / a.rate))
        sampled = list(range(0, total, step))
        frames, shown = [], []
        for i, bgr in read(a.video, sampled):
            picture, t = shrink(bgr), i / fps
            s = eye.silhouette(picture)
            frame = {'i': i, 't': round(t, 3), 'inside': bool(in_chamber(s))}
            if s:
                x0, y0, x1, y1 = s['box']
                frame.update(area=round(s['area'], 2), box=[round(v / scale) for v in s['box']],
                             middle=[round(v / scale, 1) for v in s['middle']])
                if frame['inside'] and (not shown or t - shown[-1][0] >= SHOWN):
                    shown.append((t, s['box'], picture[y0:y1, x0:x1].copy(), s['mask'][y0:y1, x0:x1]))
            frames.append(frame)
            if len(frames) % 25 == 0 or i == sampled[-1]:
                print(f'{len(frames)}/{len(sampled)}', file=sys.stderr, flush=True)
        flights = cut(frames, eye.metre / scale)
        out.update(step=step, frames=frames, flights=[{'from': round(p, 2), 'to': round(q, 2)} for p, q in flights])
        if flights:
            cv2.imwrite(os.path.join(beside, 'flights.jpg'), sheet(back_small, flights, shown), [cv2.IMWRITE_JPEG_QUALITY, 88])

    with open(a.out, 'w') as f:
        json.dump(out, f)
    print(f'{a.out}: ' + (f'{len(out["flights"])} flights in {out["seconds"]:.0f} s' if regions else 'background only'))


if __name__ == '__main__':
    main()
