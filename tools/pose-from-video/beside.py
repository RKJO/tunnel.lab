"""The films beside the drafts beside.mjs drew, in one mp4: `python beside.py plan.json` (beside.mjs writes the plan and calls it)."""
import json
import os
import shutil
import subprocess
import sys

import cv2
import numpy as np

BAR, GAP = 52, 4
RADIUS = 2.1336  # metres: the chamber on the plan from above
IN, OUT, SIDE, WHITE = (92, 214, 124), (255, 146, 48), (170, 170, 170), (255, 255, 255)  # RGB, like every picture here
TRAIL = 45  # moments of his way kept on the plan
FONT = cv2.FontFace('sans')


class Film:
    """Frames of one film in their order, asked for by the main film's seconds."""

    def __init__(self, video, sync=None):
        self.cap, self.sync = cv2.VideoCapture(video), sync
        self.fps, self.at, self.last = self.cap.get(cv2.CAP_PROP_FPS), -1, None
        if not self.fps:
            raise SystemExit(f'ERROR: {video}: nie da się odczytać filmu.')

    def frame(self, t):
        wanted = max(0, round((self.sync['at'] + self.sync['rate'] * t if self.sync else t) * self.fps))
        while self.at < wanted and self.cap.grab():
            self.at += 1
            if self.at >= wanted - 1:  # the film may end a frame early
                ok, picture = self.cap.retrieve()
                self.last = picture if ok else self.last
        return self.last


def light(picture):
    """The film a little brighter, in RGB: a dark suit before a dark wall."""
    return cv2.cvtColor(cv2.convertScaleAbs(picture, alpha=1.3, beta=8), cv2.COLOR_BGR2RGB)


def write(picture, text, x, y, colour=WHITE, size=19, weight=600, box=False, right=False):
    x0, y0, w, h = cv2.getTextSize((picture.shape[1], picture.shape[0]), text, (0, 0), FONT, size, weight)
    if right:
        x -= w
    if box:
        cv2.rectangle(picture, (x - 5, y + y0 - 4), (x + w + 6, y + y0 + h + 5), (0, 0, 0), -1)
    cv2.putText(picture, text, (x, y), colour, FONT, size, weight)


def face(row):
    return IN if row['inface'] >= 0.4 else OUT if row['inface'] <= -0.4 else SIDE


def plan(rows, k, side, camera, scale=2):
    """The tunnel from above with the main camera at the bottom: his way, and an arrow where his chest looks."""
    s = side * scale
    out = np.full((s, s, 3), 18, np.uint8)
    away = np.array([-camera[0], -camera[2]]) / np.hypot(camera[0], camera[2])  # from the camera into the chamber: up on the plan
    q = (s / 2 - 8 * scale) / RADIUS

    def put(x, z):
        return int(s / 2 + (away[0] * z - away[1] * x) * q), int(s / 2 - (away[0] * x + away[1] * z) * q)

    cv2.circle(out, (s // 2, s // 2), int(RADIUS * q), (120, 120, 120), scale, cv2.LINE_AA)
    cv2.drawMarker(out, (s // 2, s // 2), (150, 150, 150), cv2.MARKER_CROSS, 9 * scale, scale, cv2.LINE_AA)
    for j in range(max(1, k - TRAIL), k + 1):
        fade = 0.25 + 0.6 * (1 - (k - j) / TRAIL)
        cv2.line(out, put(rows[j - 1]['x'], rows[j - 1]['z']), put(rows[j]['x'], rows[j]['z']), [v * fade for v in face(rows[j])], 2 * scale, cv2.LINE_AA)
    r = rows[k]
    here = put(r['x'], r['z'])
    cv2.arrowedLine(out, here, put(r['x'] + 0.75 * np.sin(r['way']), r['z'] + 0.75 * np.cos(r['way'])), face(r), 3 * scale, cv2.LINE_AA, tipLength=0.4)
    cv2.circle(out, here, 5 * scale, WHITE, -1, cv2.LINE_AA)
    return cv2.resize(out, (side, side), interpolation=cv2.INTER_AREA)


def main():
    with open(sys.argv[1]) as f:
        job = json.load(f)
    if not shutil.which('ffmpeg'):
        raise SystemExit('ERROR: brak ffmpeg (Ubuntu: sudo apt install ffmpeg, macOS: brew install ffmpeg).')
    w, h = job['width'], job['high']
    films = [Film(f['video'], f.get('sync')) for f in job['films']]
    camera = job['films'][0]['camera']
    two = any(r['take'] for part in job['parts'] for r in part['rows'])
    size = (2 * w + GAP, BAR + h + (GAP + h if two else 0))
    size = tuple(v + v % 2 for v in size)
    ffmpeg = subprocess.Popen(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{size[0]}x{size[1]}', '-r', str(job['rate']), '-i', '-',
                               '-c:v', 'libx264', '-crf', '23', '-preset', 'medium', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', job['out']], stdin=subprocess.PIPE)
    tall = w / h < camera['width'] / camera['height'] - 0.01  # wider than the cell: its middle is shown
    for part in job['parts']:
        rows, start = part['rows'], part['start']
        for k, row in enumerate(rows):
            picture = np.full((size[1], size[0], 3), 14, np.uint8)
            t = row['t']
            film = films[0].frame(t)
            fit = h / film.shape[0] if tall else w / film.shape[1]
            shown = cv2.resize(film, None, fx=fit, fy=fit, interpolation=cv2.INTER_AREA)
            y, x = max(0, (shown.shape[0] - h) // 2), max(0, (shown.shape[1] - w) // 2)
            shown = light(shown[y:y + h, x:x + w])
            picture[BAR:BAR + shown.shape[0], :shown.shape[1]] = shown
            draft = lambda which: cv2.cvtColor(cv2.imread(os.path.join(job['folder'], str(part['n']), f'{k}-{which}.jpg')), cv2.COLOR_BGR2RGB)
            picture[BAR:BAR + h, w + GAP:2 * w + GAP] = draft('a')
            small = plan(rows, k, 132, camera['at'])
            picture[BAR + h - 140:BAR + h - 8, 2 * w + GAP - 140:2 * w + GAP - 8] = small
            write(picture, f"Film, {camera['id']}", 12, BAR + 27, box=True)
            write(picture, 'Szkic', w + GAP + 12, BAR + 27, box=True)
            if row['take']:
                second = job['films'][part['second']]
                close = cv2.warpAffine(films[part['second']].frame(t), np.float64(row['take']), (w, h), flags=cv2.INTER_LINEAR, borderValue=(14, 14, 14))
                top = BAR + h + GAP
                picture[top:top + h, :w] = light(close)
                picture[top:top + h, w + GAP:2 * w + GAP] = draft('b')
                write(picture, f"Film z bliska, {second['camera']['id']}", 12, top + 27, box=True)
                write(picture, 'Szkic z bliska, z tego samego miejsca', w + GAP + 12, top + 27, box=True)
            now = next((p for p in part['pieces'] if t - start <= p['to'] + 1e-6), None)
            write(picture, f"Lot {part['n']}   {part['code'] or ''}  {part['name']}", 14, 35, size=25)
            if now:
                colour = IN if 'inface' in now['text'] else OUT if 'outface' in now['text'] else WHITE
                write(picture, f"{part['pieces'].index(now) + 1}. {now['text']}", 2 * w + GAP - 14, 35, colour, size=25, right=True)
            ffmpeg.stdin.write(picture.tobytes())
        for _ in range(5):
            ffmpeg.stdin.write(picture.tobytes())
    ffmpeg.stdin.close()
    if ffmpeg.wait():
        raise SystemExit('ERROR: ffmpeg nie zapisał filmu.')


if __name__ == '__main__':
    main()
