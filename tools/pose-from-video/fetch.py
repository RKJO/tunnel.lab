"""Download a flight video for local analysis: id or URL -> work/<id>.mp4 (video only, <=1080p).

A section of a long film (--start, --end) and two camera views side by side (--split) need ffmpeg on PATH.

Videos stay on this machine (rights of IBA, RealFly etc.); work/ is git-ignored.
"""
import argparse
import os
import subprocess

from yt_dlp import YoutubeDL
from yt_dlp.utils import download_range_func


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('video', help='YouTube id or any URL yt-dlp understands')
    ap.add_argument('--out', default=os.path.join(os.path.dirname(__file__), 'work'))
    ap.add_argument('--max-mb', type=int, help='refuse a larger file')
    ap.add_argument('--start', type=float, help='download only from this second on (with --end)')
    ap.add_argument('--end', type=float, help='... up to this second')
    ap.add_argument('--split', action='store_true', help='two views side by side: <id>.lewy.mp4 and <id>.prawy.mp4')
    a = ap.parse_args()
    url = a.video if '://' in a.video else f'https://www.youtube.com/watch?v={a.video}'
    opts = {
        'format': 'bestvideo[ext=mp4][height<=1080]/best[ext=mp4][height<=1080]',
        'outtmpl': os.path.join(a.out, '%(id)s.%(ext)s'),
        'quiet': True,
        'noprogress': True,
        # One film per address: the first of a post with several, never a whole list.
        'noplaylist': True,
        'playlist_items': '1',
    }
    if a.start is not None:
        # Only the section comes over the network (ffmpeg reads the stream from its start time).
        opts['download_ranges'] = download_range_func(None, [(a.start, a.end)])
        opts['force_keyframes_at_cuts'] = True
    if a.max_mb:
        opts['max_filesize'] = a.max_mb * 1024 * 1024
    with YoutubeDL(opts) as ydl:
        info = ydl.extract_info(url, download=True)
        film = ydl.prepare_filename(info)
    if a.split:
        split(film)
    print(f"{info['id']}.mp4  {info.get('width')}x{info.get('height')}  {info.get('fps')} fps  "
          f"{info.get('duration')} s  {info.get('title')}")


def split(film):
    """Two camera views side by side -> the left and right halves as films of their own (H.264, the browser plays it)."""
    stem = os.path.splitext(film)[0]
    for side, left in (('lewy', '0'), ('prawy', 'iw/2')):
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', film, '-vf', f'crop=iw/2:ih:{left}:0', '-an',
                        '-c:v', 'libx264', '-crf', '18', '-pix_fmt', 'yuv420p', f'{stem}.{side}.mp4'], check=True)
    os.remove(film)


if __name__ == '__main__':
    main()
