"""Height maps for the medallions: what is raised, what is enamel, where the gems sit."""
import math

import numpy as np
from scipy import ndimage

from shapes import Canvas, bevel, draw, place, polylines

SPAN = 7.1          # the picture is this many units wide; the medallion's radius is 3.5
R = 3.5

# colour of the enamel, from its edge to its middle
ELEMENT = {"fire": ("#3a0008", "#f0301a"), "earth": ("#001f14", "#0fb468"), "air": ("#0d0a52", "#5c7dff"), "water": ("#001a38", "#0aa6d6")}
LORD = [("#241003", "#c9782a"), ("#3a0426", "#ee5a9f"), ("#4a1000", "#ff8412"), ("#101a3c", "#94b0f2"), ("#3a0008", "#ee2c28"),
        ("#120a28", "#7d63d2"), ("#3a2400", "#f5b51c"), ("#03093a", "#2f61ff"), ("#002417", "#10b775")]


def ring(rr, a, b, px, soft=None):
    """A rounded hoop between two radii."""
    w = (b - a) / 2
    t = np.clip(1 - np.abs(rr - (a + b) / 2) / w, 0, 1)
    return np.sqrt(1 - (1 - t) ** 2)


def petals(canvas, count, r0, r1, turn=0.0):
    """A ring of lotus petals: outlines and veins."""
    solid = np.zeros((canvas.n, canvas.n), np.uint8)
    inner = np.zeros_like(solid)
    half = math.pi / count
    for i in range(count):
        a = turn + 2 * math.pi * i / count
        for k, m in ((1.0, solid), (0.70, inner)):
            pts = []
            for side in (-1, 1):
                seq = np.linspace(0, 1, 26) if side < 0 else np.linspace(1, 0, 26)
                for t in seq:
                    # wide shoulders low down, drawn to a point
                    w = half * 0.96 * k * (math.sin(math.pi * min(1.0, 0.18 + 0.82 * t) ** 0.72) ** 0.8 if t < 1 else 0)
                    rad = r0 + (r1 - r0) * (t if k == 1 else 0.06 + 0.80 * t)
                    pts.append((rad * math.cos(a + side * w), rad * math.sin(a + side * w)))
            np.maximum(m, canvas.fill([pts]), out=m)
    return solid, inner


def blank(n):
    """Everything the medallions share. Returns the canvas, height, gold mask and radius map."""
    c = Canvas(n, SPAN)
    x, y = c.grid()
    rr = np.hypot(x, y)
    px = n / SPAN
    h = np.full((n, n), -0.35, np.float32)
    h[rr <= R] = 0.0
    gold = np.zeros((n, n), np.float32)

    def raise_(shape, height, base=0.0):
        nonlocal h
        on = shape > 0
        h[on] = np.maximum(h[on], base + height * shape[on])
        gold[on] = 1.0

    raise_(ring(rr, 3.20, 3.50, px), 0.30, 0.10)
    # beads in their channel
    band = (rr > 2.98) & (rr < 3.22)
    gold[band] = 1.0
    h[band] = np.maximum(h[band], 0.05)
    beads = 66
    ang = np.arctan2(y, x)
    step = 2 * math.pi / beads
    da = (ang / step - np.round(ang / step)) * step
    d = np.hypot(rr - 3.10, da * 3.10) / 0.128
    raise_(np.sqrt(np.clip(1 - d * d, 0, 1)), 0.17, 0.08)
    raise_(ring(rr, 2.90, 3.00, px), 0.13, 0.12)
    solid, inner = petals(c, 24, 2.36, 2.92, math.pi / 24)
    b = bevel(solid, 0.055, px)
    i = bevel(inner, 0.05, px)
    m = b * (1 - 0.85 * i)
    on = b > 0
    h[on] = np.maximum(h[on], 0.03 + 0.12 * m[on])
    gold[on & (inner < 128)] = 1.0
    raise_(ring(rr, 2.26, 2.40, px), 0.17, 0.10)
    return c, h, gold, rr, px


def emboss(c, h, gold, px, steps, cx, cy, size, height, weight=0.0):
    """Raise a drawing out of the plate. Engraved lines split it into facets, each softly domed.

    `weight` thickens the drawing by that many units all round.
    """
    body, lines = draw(c, steps, cx, cy, size)
    if weight:
        grow = ndimage.distance_transform_edt(body < 128)
        body = np.maximum(body, (np.clip(weight * px + 0.5 - grow, 0, 1) * 255).astype(np.uint8))
    facets = np.minimum(body, 255 - lines)
    form = 0.58 * bevel(facets, 0.10, px) + 0.42 * bevel(facets, 0.42, px)
    z = 0.06 + height * form
    on = body > 0
    h[on] = np.maximum(h[on], z[on])
    gold[on] = np.maximum(gold[on], np.minimum(1, body[on] / 255.0))
    return body


def guilloche(rr, ang, seed):
    """Engine-turned rays under the enamel, as on old watch cases."""
    waves = 30 + 6 * (seed % 3)
    k = 5.2 + 1.3 * (seed % 3)
    swing = 0.42 * np.sin(rr * k) * np.clip(rr / 1.6, 0.05, 1)
    a = np.abs(np.sin((ang + swing / np.maximum(rr, 0.35)) * waves / 2))
    b = np.abs(np.sin((ang - swing / np.maximum(rr, 0.35)) * waves / 2))
    return np.minimum(a, b).astype(np.float32)


def soften(h, sigma):
    return ndimage.gaussian_filter(h, sigma)


def constellation(lines, stars, size):
    """Fit real star positions (degrees, east to the left as seen in the sky) into a disc `size` across."""
    pts = [p for seg in lines for p in seg]
    lon0 = pts[0][0]
    wrap = lambda v: (v - lon0 + 180) % 360 - 180
    xs, ys = [-wrap(p[0]) for p in pts], [p[1] for p in pts]
    cx, cy = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2
    r = max(math.hypot(x - cx, y - cy) for x, y in zip(xs, ys))
    k = size / 2 / r
    to = lambda p: ((-wrap(p[0]) - cx) * k, (p[1] - cy) * k)
    return [[to(p) for p in seg] for seg in lines], [(to(s), s[2]) for s in stars]
