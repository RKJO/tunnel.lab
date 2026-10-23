"""Atrapy klatek do hero, dopóki nie ma filmu z Higgsfielda.

    python3 tools/hero/placeholders.py site/hero/frames/desktop 100 1280 720
    python3 tools/hero/placeholders.py site/hero/frames/mobile 100 720 1280

Rysuje świecącą tubę, kropkę lecącą spiralą w górę, numer klatki i pasek
postępu — żeby na podglądzie było widać, czy scroll faktycznie przewija klatki.
"""

import math
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

SHOTS = ["najazd", "drzwi", "banan", "high fly", "lądowanie"]


def font(size):
    try:
        return ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", size)
    except OSError:
        return ImageFont.load_default()


def frame(i, n, w, h):
    t = i / (n - 1)
    img = Image.new("RGB", (w, h), "#0a0908")
    d = ImageDraw.Draw(img)
    # Tuba: pionowy prostokąt, jaśnieje z postępem.
    tw, th = int(w * 0.28), int(h * 0.8)
    x0, y0 = (w - tw) // 2, (h - th) // 2
    glow = int(60 + 160 * t)
    d.rounded_rectangle([x0, y0, x0 + tw, y0 + th], radius=tw // 2, outline=(0, glow, glow + 40), width=6)
    # Kropka: spirala w górę tuby.
    cx = w / 2 + math.sin(t * 6 * math.pi) * tw * 0.3
    cy = y0 + th - t * th
    r = int(min(w, h) * 0.03)
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill="#ef3b24")
    # Numer klatki, nazwa ujęcia, pasek postępu.
    d.text((24, 20), f"{i + 1:03d}/{n}", font=font(int(h * 0.06)), fill="#f3ece3")
    d.text((24, 20 + int(h * 0.07)), SHOTS[min(4, int(t * 5))], font=font(int(h * 0.045)), fill="#9c9490")
    d.rectangle([0, h - 8, int(w * t), h], fill="#ef3b24")
    return img


def main(out, n, w, h):
    out = Path(out)
    out.mkdir(parents=True, exist_ok=True)
    for i in range(n):
        frame(i, n, w, h).save(out / f"{i + 1:04d}.webp", quality=60, method=4)
    size = sum(p.stat().st_size for p in out.glob("*.webp"))
    print(f"{n} klatek {w}x{h}, {size / 1e6:.1f} MB w {out}")


if __name__ == "__main__":
    out, n, w, h = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4])
    main(out, n, w, h)
