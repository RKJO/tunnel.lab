"""Sekwencja PNG → MP4 (H.264, yuv420p — gra wszędzie). Zwykły Python, nie Blender.
  python3 encode.py katalog_klatek wynik.mp4 [fps]
ffmpeg: z PATH, a gdy go nie ma — binarka z pakietu `imageio-ffmpeg` (pip install imageio-ffmpeg;
Blender ze snapa nie ma kodeków wideo).
"""
import glob, os, shutil, subprocess, sys

src, out = os.path.abspath(sys.argv[1]), os.path.abspath(sys.argv[2])
fps = sys.argv[3] if len(sys.argv) > 3 else '24'
files = sorted(glob.glob(os.path.join(src, '*.png')))
assert files, f'brak PNG w {src}'
ffmpeg = shutil.which('ffmpeg')
if not ffmpeg:
    import imageio_ffmpeg
    ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
subprocess.run([ffmpeg, '-y', '-loglevel', 'error', '-framerate', fps, '-pattern_type', 'glob', '-i', os.path.join(src, '*.png'),
                '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-movflags', '+faststart', out], check=True)
print('MP4', out, len(files), 'klatek', fps, 'fps', round(os.path.getsize(out) / 1e6, 2), 'MB')
