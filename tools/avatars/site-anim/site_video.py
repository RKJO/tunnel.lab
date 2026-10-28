# Film Czarnego na made4.pl z klatek sequence.py: jeden MP4 „kolor u góry, maska u dołu” (składa go kanwa WebGL
# w site.js) + plakat WebP z alfą na „mniej ruchu”. Klatki idą po kolei: całą scenkę (wejście, stoi, pokazuje, stoi,
# macha, stoi) układa w ruchu sequence.py, a site.js po końcu filmu wraca do początku pokazywania — bez szwu.
#   python3 tools/avatars/site-anim/site_video.py klatki/ server/www/static/www
# Wypisuje data-* do `#flyer` w server/www/templates/www/home.html. Potrzebne: pillow, numpy, ffmpeg (z PATH albo
# z pakietu imageio-ffmpeg — jak tools/blender-scenery/encode.py).
import glob, hashlib, json, os, shutil, subprocess, sys
from PIL import Image, ImageDraw, ImageFilter
import numpy as np

SRC, STATIC = sys.argv[1], sys.argv[2]
FPS = 30
SKIP = 20                  # pierwsze klatki wejścia: Czarny jeszcze za prawą krawędzią
BOX = (130, 10, 980, 600)  # kadr w pikselach renderu (kamera z czarny.json): ręka po lewej, droga wejścia po prawej, cień

meta = json.load(open(os.path.join(SRC, 'frames.json')))
frames = sorted(glob.glob(os.path.join(SRC, 'f_*.png')))
# bez kompletu klatek film nie kończy się postawą sprzed pętli (przeskok przy każdym powrocie), a cienie by się rozjechały
assert len(frames) == len(meta['frames']), f'{SRC}: {len(frames)} klatek PNG, a frames.json ma {len(meta["frames"])}'
loop = meta['loop_start'] - SKIP  # klatka filmu, od której site.js zapętla
ox, oy = meta['origin']; ppm = meta['px_per_m']

def sprite(fi):
    """Klatka jako premultiplied RGBA: kombinezon przyciemniony gammą 1,8 (czarny, a nie szary), pod stopami cień."""
    a = np.asarray(Image.open(frames[fi]).convert('RGBA')).astype(np.float32) / 255
    a[..., :3] = a[..., :3] ** 1.8
    pa = a[..., 3:4]; rgb = a[..., :3] * pa
    fm = meta['frames'][fi]
    al = max(0.0, 0.30 * (1 - min(fm['lfz'], fm['rfz']) / 0.25))  # cień słabnie, gdy obie stopy w górze
    if al > 0.01:
        sh = Image.new('L', (a.shape[1], a.shape[0]), 0)
        span = abs(fm['lf'][0] - fm['rf'][0]) + 0.30 * ppm; hh = max(4, span * 0.11)
        fx, fy = fm['feet_floor']
        ImageDraw.Draw(sh).ellipse((fx - span / 2, fy - hh / 2, fx + span / 2, fy + hh / 2), fill=int(255 * al))
        s = np.asarray(sh.filter(ImageFilter.GaussianBlur(7))).astype(np.float32)[..., None] / 255
        rgb = rgb + np.array([40, 28, 20], np.float32) / 255 * s * (1 - pa)
        pa = pa + s * (1 - pa)
    return np.concatenate([rgb, pa], axis=2)

def ffmpeg():
    exe = shutil.which('ffmpeg')
    if exe:
        return exe
    import imageio_ffmpeg
    return imageio_ffmpeg.get_ffmpeg_exe()

x0, y0, x1, y1 = BOX
w, h = x1 - x0, y1 - y0
out = os.path.join(STATIC, 'video', 'czarny.mp4')
# klatka kluczowa na początku pętli: powrót nie dekoduje filmu od poprzedniej (bez zacięcia w telefonie)
enc = subprocess.Popen([ffmpeg(), '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{w}x{2 * h}',
                        '-r', str(FPS), '-i', '-', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '26', '-preset', 'slow',
                        '-force_key_frames', f'expr:eq(n,{loop})', '-movflags', '+faststart', out], stdin=subprocess.PIPE)
for fi in range(SKIP, len(frames)):
    p = sprite(fi)[y0:y1, x0:x1]
    stacked = np.concatenate([p[..., :3], np.repeat(p[..., 3:4], 3, axis=2)], axis=0)
    enc.stdin.write((np.clip(stacked, 0, 1) * 255 + 0.5).astype(np.uint8).tobytes())
enc.stdin.close()
assert enc.wait() == 0, f'ffmpeg nie zapisał {out}'

# plakat: ostatnia klatka (stoi), z powrotem z premultiplied do zwykłej alfy
a = p[..., 3:4]
rgb = np.where(a > 1e-4, p[..., :3] / np.maximum(a, 1e-4), 0)
poster = os.path.join(STATIC, 'img', 'czarny.webp')
Image.fromarray((np.clip(np.concatenate([rgb, a], axis=2), 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA') \
    .save(poster, quality=82, method=6)

print(f'{out}: {os.path.getsize(out) / 1e6:.2f} MB, {(len(frames) - SKIP) / FPS:.1f} s')
# data-loop w środku klatki: przewinięcie na sam jej początek przeglądarka może zaokrąglić do poprzedniej.
# ?v= (skrót filmu i plakatu): nowy film to nowy adres, więc przeglądarka nie zagra starego z pamięci z nowym data-loop
# (Cache-Control się nie da: MyDevil czyta .htaccess tylko na stronach typu PHP, nasze są typu Python).
v = hashlib.sha256(open(out, 'rb').read() + open(poster, 'rb').read()).hexdigest()[:8]
print(f'#flyer w home.html: data-src="{{% static \'www/video/czarny.mp4\' %}}?v={v}" '
      f'data-poster="{{% static \'www/img/czarny.webp\' %}}?v={v}" data-w="{w}" data-h="{h}" '
      f'data-feet="{ox - x0:.1f},{oy - y0:.1f}" data-body="{1.86 * ppm:.1f}" data-loop="{(loop + 0.5) / FPS:.3f}"')
