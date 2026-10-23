"""hf_dl.py <nazwa> <url> [<nazwa> <url> ...] — pobiera wynik do generated/out/<nazwa>.<ext> i robi podgląd 1000 px w scratchpad/view/."""
import sys, os, urllib.request
from PIL import Image
G = os.path.expanduser('~/Pictures/Made4_web/generated/out'); V = os.path.expanduser('~/Pictures/Made4_web/generated/view')
os.makedirs(G, exist_ok=True); os.makedirs(V, exist_ok=True)
a = sys.argv[1:]
for name, url in zip(a[::2], a[1::2]):
    ext = os.path.splitext(url.split('?')[0])[1] or '.bin'
    p = os.path.join(G, name + ext)
    req = urllib.request.Request(url, headers={'User-Agent': 'curl/8.5.0'})
    with urllib.request.urlopen(req, timeout=300) as r, open(p, 'wb') as f: f.write(r.read())
    info = f'{os.path.getsize(p)//1024} kB'
    if ext.lower() in ('.png', '.jpg', '.jpeg', '.webp'):
        im = Image.open(p); info += f' {im.size}'; im.thumbnail((1000, 1000)); im.convert('RGB').save(os.path.join(V, name + '.jpg'), quality=80)
    print(name, ext, info)
