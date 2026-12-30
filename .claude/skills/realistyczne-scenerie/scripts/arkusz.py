"""Kilka obrazów na jednym arkuszu:  arkusz.py wynik.jpg obraz1.png obraz2.png … [--kolumny 2] [--szerokosc 900]"""
import argparse

from PIL import Image

p = argparse.ArgumentParser()
p.add_argument('wynik')
p.add_argument('obrazy', nargs='+')
p.add_argument('--kolumny', type=int, default=2)
p.add_argument('--szerokosc', type=int, default=900)
a = p.parse_args()
ims = [Image.open(f).convert('RGB') for f in a.obrazy]
w = min(a.szerokosc, ims[0].width)
h = round(ims[0].height * w / ims[0].width)
sheet = Image.new('RGB', (w * a.kolumny, h * -(-len(ims) // a.kolumny)))
for i, im in enumerate(ims):
    sheet.paste(im.resize((w, h), Image.LANCZOS), (w * (i % a.kolumny), h * (i // a.kolumny)))
sheet.save(a.wynik, quality=90)
