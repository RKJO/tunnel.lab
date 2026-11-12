"""Download a flight video for local analysis: id or URL -> work/<id>.mp4 (video only, <=1080p).

Videos stay on this machine (rights of IBA, RealFly etc.); work/ is git-ignored.
"""
import argparse
import os

from yt_dlp import YoutubeDL


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('video', help='YouTube id or any URL yt-dlp understands')
    ap.add_argument('--out', default=os.path.join(os.path.dirname(__file__), 'work'))
    ap.add_argument('--max-mb', type=int, help='refuse a larger file')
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
    if a.max_mb:
        opts['max_filesize'] = a.max_mb * 1024 * 1024
    with YoutubeDL(opts) as ydl:
        info = ydl.extract_info(url, download=True)
    print(f"{info['id']}.mp4  {info.get('width')}x{info.get('height')}  {info.get('fps')} fps  "
          f"{info.get('duration')} s  {info.get('title')}")


if __name__ == '__main__':
    main()
