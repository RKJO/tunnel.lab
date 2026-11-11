"""Visor outline of the G35 in helmet angular coordinates (az, el in degrees; az 0 = front).
Shared by the overlay check (system python) and helmet_build.py (Blender python) — numpy only."""
import numpy as np

AZ = 73.0        # half-width: the visor ends just before the hinge plate
TOP = 28.6       # brow edge
TOP_DROP = 1.2   # the brow edge sinks this much toward the hinges
BOT_C = -36.0    # bottom edge at the chin (centre)
BOT_S = -16.5    # bottom edge where it meets the hinge side
BOT_P = 1.75     # how late the bottom edge starts to rise
ROUND = 3.2      # corner rounding (gaussian sigma, degrees of arc length)


def outline(n=480):
    """Closed, smooth, left-right symmetric polyline (n, 2) of (az, el), counter-clockwise."""
    u = np.linspace(-1, 1, 400)
    top = np.c_[u[::-1] * AZ, TOP - TOP_DROP * u[::-1] ** 2]
    bot = np.c_[u * AZ, BOT_C + (BOT_S - BOT_C) * np.abs(u) ** BOT_P]
    pts = np.r_[bot, top]                      # bottom left→right, then top right→left
    # resample by arc length, then round the corners with a periodic gaussian
    closed = np.r_[pts, pts[:1]]
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(closed, axis=0), axis=1))]
    t = np.linspace(0, s[-1], 4 * n, endpoint=False)
    dense = np.c_[np.interp(t, s, closed[:, 0]), np.interp(t, s, closed[:, 1])]
    step = s[-1] / len(dense)
    half = int(4 * ROUND / step)
    k = np.exp(-0.5 * (np.arange(-half, half + 1) * step / ROUND) ** 2)
    k /= k.sum()
    sm = np.c_[[np.convolve(np.r_[dense[-half:, i], dense[:, i], dense[:half, i]], k, "valid") for i in (0, 1)]].T
    return sm[::4]


def inside(az, el, poly=None, margin=0.0):
    """Vectorised point-in-outline test; margin > 0 shrinks the outline by that many degrees (approx.)."""
    poly = outline() if poly is None else poly
    if margin:
        c = poly.mean(0)
        d = poly - c
        r = np.linalg.norm(d, axis=1, keepdims=True)
        assert margin < r.min(), 'margin would fold the outline over its centre'     # scaling, not a true inset
        poly = c + d * (1 - margin / r)
    az = np.asarray(az, float); el = np.asarray(el, float)
    x0, y0 = poly[:, 0], poly[:, 1]
    x1, y1 = np.roll(x0, -1), np.roll(y0, -1)
    res = np.zeros(az.shape, bool)
    for a0, b0, a1, b1 in zip(x0, y0, x1, y1):
        if b0 == b1:
            continue
        cond = (b0 > el) != (b1 > el)
        xi = a0 + (el - b0) * (a1 - a0) / (b1 - b0)
        res ^= cond & (az < xi)
    return res


if __name__ == "__main__":
    p = outline()
    assert len(p) == 480 and abs(p[:, 0].max() + p[:, 0].min()) < 1e-6      # symmetric
    assert inside(0, 0, p) and not inside(80, 0, p) and not inside(0, 40, p) and not inside(0, -40, p)
    assert inside(60, 0, p) and not inside(60, 0, p, margin=20)
    print("visor_outline ok", p.min(0).round(2), p.max(0).round(2))
