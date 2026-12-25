"""Pictures for the report's chapters, the app's chapter headers, the covers and the page backgrounds.

    python scenes.py                    # all, to assets/3d/scenes and assets/3d/backgrounds
    python scenes.py dawn,yoga 0.5      # some, at half size
"""
import json
import math
import os
import sys

import cv2
import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import cosmos  # noqa: E402
from cosmos import EMBER, GOLD, JADE, ROSE, ROYAL, TEAL, VIOLET  # noqa: E402
from noise import film, lin, srgb  # noqa: E402
from planets import KEY, graha, norm  # noqa: E402
from shapes import load, place, polylines  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
ART = os.environ.get("ART_OUT") or os.path.join(HERE, "..", "..", "assets", "3d")
STARS = os.path.join(HERE, "..", "..", "packages", "sky", "src", "data", "stars.json")
W, H = 1600, 1000


def night(w, h, seed, palette, exposure=1.0, count=11000, vig=0.55, second=None, flares=2, **k):
    """Gas and stars, developed to display colour. `second` lays another cloud of another colour over it."""
    g = cosmos.gas(w, h, seed=seed, palette=palette, **k)
    if second:
        pal, amount = second
        g += amount * cosmos.gas(w, h, seed=seed + 40, palette=pal, zoom=k.get("zoom", 1.0) * 1.15, centre=(-0.5, 0.3), tilt=k.get("tilt", 30) + 70,
                                 width=0.5, density=1.0, band=0.25, dust=0.8)
    cosmos.stars(g, count, int(seed * 10), 1.0, g.mean(-1), bright=0.8, flares=flares)
    g = cosmos.vignette(cosmos.bloom(g, 0.35), vig)
    return srgb(film(g, exposure)).astype(np.float32)


def over(img, layer):
    """Lay display-colour-times-alpha on a finished picture, in place."""
    img *= 1 - layer[:, :, 3:4]
    img += layer[:, :, :3]
    return img


def screen(img, light):
    return 1 - (1 - np.clip(img, 0, 1)) * (1 - np.clip(light, 0, 1))


def glow(img, x, y, r, colour, strength=1.0, power=2.0):
    """A soft round light, centre and radius in pixels."""
    h, w = img.shape[:2]
    xs, ys = np.arange(w, dtype=np.float32) + 0.5 - x, np.arange(h, dtype=np.float32) + 0.5 - y
    d = np.sqrt(xs[None, :] ** 2 + ys[:, None] ** 2) / r
    g = strength / (1 + d ** power * 6) * np.clip(1.6 - d * 0.55, 0, 1)
    return screen(img, g[..., None] * np.array(colour, np.float32))


def gold_lines(img, polys, width, strength=1.0, colour=(1.0, 0.80, 0.46), haze=9, fade=None):
    """Fine glowing gold line work. polys are pixel coordinates."""
    h, w = img.shape[:2]
    s = 2
    m = np.zeros((h * s, w * s), np.uint8)
    for p in polys:
        q = np.round(np.array(p, float) * s * 16).astype(np.int32)
        cv2.polylines(m, [q], False, 255, max(1, int(round(width * s))), cv2.LINE_AA, 4)
    m = cv2.resize(m, (w, h), interpolation=cv2.INTER_AREA).astype(np.float32) / 255
    if fade is not None:
        m *= fade
    small = cv2.resize(m, (w // 4, h // 4), interpolation=cv2.INTER_AREA)
    halo = cv2.resize(cv2.GaussianBlur(small, (0, 0), haze / 4) * 1.6 + cv2.GaussianBlur(small, (0, 0), haze) * 1.8, (w, h), interpolation=cv2.INTER_LINEAR)
    c = np.array(colour, np.float32)
    img = screen(img, np.clip(halo, 0, 1)[..., None] * c * np.array([1.0, 0.72, 0.42], np.float32) * 0.55 * strength)
    a = (m * strength).clip(0, 1)[..., None]
    return img * (1 - a) + a * np.clip(c * 1.12, 0, 1)


def circle(x, y, r, n=240, a0=0.0, a1=2 * math.pi):
    return [(x + r * math.cos(a0 + (a1 - a0) * i / n), y + r * math.sin(a0 + (a1 - a0) * i / n)) for i in range(n + 1)]


def shade(img, side="bottom", strength=0.8, start=0.45):
    """Darken towards one side, where words will go."""
    h, w = img.shape[:2]
    t = np.linspace(0, 1, h if side in ("bottom", "top") else w, dtype=np.float32)
    if side in ("top", "left"):
        t = t[::-1]
    k = 1 - strength * np.clip((t - start) / (1 - start), 0, 1) ** 1.4
    return img * (k[:, None, None] if side in ("bottom", "top") else k[None, :, None])


# ------------------------------------------------------------------ scenes

def dawn(w, h):
    """The Sun coming up over the edge of the Earth: the rising sign."""
    img = night(w, h, 1.9, ROYAL, 0.85, tilt=18, centre=(0.5, 0.75), width=0.40, second=(ROSE, 0.55), vig=0.35)
    k = h / 1000
    cx, r = w * 0.60, 2100 * k
    top = h * 0.70
    ys, xs = np.mgrid[0:h, 0:w].astype(np.float32)
    d = np.hypot(xs - cx, ys - (top + r)) - r            # below 0 on the ground
    away = np.abs(xs - cx) / w
    lit = np.exp(-(away / 0.34) ** 2)
    ground = d < 0
    depth = np.clip(-d / (300 * k), 0, 1)
    soil = np.stack([0.030 + 0.16 * lit * np.exp(-depth * 9), 0.035 + 0.09 * lit * np.exp(-depth * 9), 0.085 + 0.07 * lit * np.exp(-depth * 7)], -1)
    noise = cosmos.gas(w, h, seed=9.0, palette=ROYAL, zoom=2.6, density=1.1, band=0, dust=0).mean(-1)
    soil *= (0.75 + 2.2 * noise * (1 - depth))[..., None]
    edge = np.clip(-d / (1.6 * k) + 0.5, 0, 1)[..., None]
    img = img * (1 - edge) + soil * edge
    # air: gold against the ground, then blue, then night
    up = np.maximum(d, 0) / k
    air = np.stack([np.exp(-up / 26) * 1.15 + 0.20 * np.exp(-up / 120), np.exp(-up / 34) * 0.78 + 0.26 * np.exp(-up / 130), np.exp(-up / 60) * 0.62 + 0.42 * np.exp(-up / 150)], -1)
    img = screen(img, air * (0.10 + 0.95 * lit)[..., None] * (~ground)[..., None])
    rim = np.exp(-np.maximum(-d, 0) / (7 * k)) * ground
    img = screen(img, rim[..., None] * lit[..., None] * np.array([1.0, 0.70, 0.36], np.float32))
    sx, sy = cx, top - 6 * k
    img = glow(img, sx, sy, 520 * k, (1.0, 0.62, 0.30), 0.80)
    img = glow(img, sx, sy, 120 * k, (1.0, 0.90, 0.70), 1.6)
    a = np.arctan2(ys - sy, xs - sx)
    dist = np.hypot(xs - sx, ys - sy) / (900 * k)
    rays = (0.5 + 0.5 * np.sin(a * 23) * np.sin(a * 41 + 1.3)) ** 2 * np.exp(-dist * 3.2) * (~ground)
    img = screen(img, rays[..., None] * np.array([0.42, 0.30, 0.18], np.float32))
    return img


def parade(w, h):
    """The nine grahas in line, the Sun leading."""
    img = night(w, h, 23.3, VIOLET, 0.75, tilt=14, centre=(0.4, 0.3), width=0.45, second=(TEAL, 0.5))
    a = w / h
    img = glow(img, w * 0.02, h * 0.42, h * 1.25, (1.0, 0.55, 0.22), 0.75)
    line = [("rahu", 0.93, 0.36, 0.062), ("ketu", 0.875, -0.20, 0.070), ("shani", 0.76, 0.16, 0.110), ("guru", 0.585, -0.10, 0.225),
            ("mangala", 0.455, 0.30, 0.100), ("chandra", 0.375, -0.20, 0.080), ("shukra", 0.300, 0.28, 0.108), ("budha", 0.225, -0.25, 0.066)]
    orbits = [circle(-0.10 * w, h * 0.5, (0.10 + f + 0.0) * w, 300, -1.1, 1.1) for _, f, _, _ in line]
    fade = np.clip(np.linspace(0.05, 1, w), 0, 1)[None, :] ** 0.8 * 0.35
    img = gold_lines(img, orbits, 1.1 * h / 1000, 0.55, haze=5, fade=fade.astype(np.float32))
    for name, fx, y, r in line:
        img = over(img, graha(name, w, h, r, (fx * 2 - 1) * a, y, light=norm((-0.86, 0.18 - y * 0.5, 0.48))))
    return over(img, graha("surya", w, h, 0.80, -a - 0.16, 0.10))


def houses(w, h):
    """Twelve petals and the diamond chart, drawn in light."""
    img = night(w, h, 31.7, JADE, 0.80, tilt=40, centre=(0, 0), width=0.6, band=0.7, second=(ROYAL, 0.7))
    cx, cy, k = w * 0.5, h * 0.5, h / 1000
    img = glow(img, cx, cy, 430 * k, (0.95, 0.70, 0.35), 0.55)
    rings = [circle(cx, cy, r * k) for r in (150, 158, 292, 300, 432, 440, 452)]
    img = gold_lines(img, rings, 1.6 * k, 0.8)
    petals = []
    for count, r0, r1, wide, off in ((12, 158, 292, 0.94, 0.5), (24, 300, 432, 0.94, 0.0), (48, 454, 520, 0.90, 0.5)):
        for i in range(count):
            a = 2 * math.pi * (i + off) / count
            hw = math.pi / count * wide
            for scale in (1.0, 0.72):
                pts = []
                for side in (-1, 1):
                    for t in (np.linspace(0, 1, 30) if side < 0 else np.linspace(1, 0, 30)):
                        b = hw * scale * math.sin(math.pi * (0.16 + 0.84 * t) ** 0.75) ** 0.85 if t < 1 else 0
                        r = (r0 + (r1 - r0) * (t if scale == 1 else 0.06 + 0.78 * t)) * k
                        pts.append((cx + r * math.cos(a + side * b), cy + r * math.sin(a + side * b)))
                petals.append(pts)
    img = gold_lines(img, petals, 1.7 * k, 0.95)
    s = 104 * k
    box = [(cx - s, cy - s), (cx + s, cy - s), (cx + s, cy + s), (cx - s, cy + s), (cx - s, cy - s)]
    img = gold_lines(img, [box, [box[0], box[2]], [box[1], box[3]], [(cx, cy - s), (cx + s, cy), (cx, cy + s), (cx - s, cy), (cx, cy - s)]], 2.6 * k, 1.0, haze=12)
    pearls = []
    for i in range(108):
        a = 2 * math.pi * i / 108
        pearls.append(circle(cx + 446 * k * math.cos(a), cy + 446 * k * math.sin(a), 2.2 * k, 12))
    return gold_lines(img, pearls, 2.0 * k, 1.0)


def yoga(w, h):
    """The Moon and Jupiter drawing together: Gaja Kesari, the best known yoga."""
    img = night(w, h, 47.9, ROSE, 0.80, tilt=-22, centre=(0, 0), width=0.42, second=(ROYAL, 0.6))
    a = w / h
    img = glow(img, w * 0.52, h * 0.47, 420 * h / 1000, (1.0, 0.72, 0.50), 0.95)
    k = h / 1000
    arcs = [circle(w * 0.52, h * 0.47, r * k, 300, s, e) for r, s, e in ((330, 2.5, 5.9), (346, 2.7, 5.7), (430, -0.6, 2.5), (446, -0.4, 2.3))]
    img = gold_lines(img, arcs, 1.6 * k, 0.75)
    img = over(img, graha("guru", w, h, 0.50, -0.36, -0.10, light=norm((0.55, 0.35, 0.72))))
    img = over(img, graha("chandra", w, h, 0.24, 0.52, 0.26, light=norm((-0.60, -0.15, 0.62))))
    flare = np.zeros((h, w, 3), np.float32)
    cosmos.star(flare, w * 0.541, h * 0.42, 2.2, (1.0, 0.88, 0.68), 3.4 * k, 74 * k)
    return screen(img, srgb(np.clip(flare, 0, 1)).astype(np.float32))


def varga(w, h):
    """Frames within frames, each touching the one outside it: the divisional charts."""
    img = night(w, h, 53.2, GOLD, 0.72, tilt=32, centre=(0.1, 0.0), width=0.5, second=(VIOLET, 0.9))
    cx, cy, k = w * 0.5, h * 0.5, h / 1000
    img = glow(img, cx, cy, 330 * k, (1.0, 0.78, 0.48), 1.0)
    step = math.radians(11)
    size, turn = 1500 * k, math.radians(45)
    n = 26
    for i in range(n):
        t = 1 - i / n
        pts = [(cx + size * math.cos(turn + q * math.pi / 2), cy + size * math.sin(turn + q * math.pi / 2)) for q in range(5)]
        img = gold_lines(img, [pts], (0.7 + 2.1 * t) * k, 0.45 + 0.5 * t, haze=3 + 9 * t)
        turn += step
        size /= math.cos(step) + math.sin(step)
    flare = np.zeros((h, w, 3), np.float32)
    cosmos.star(flare, cx, cy, 2.2, (1.0, 0.90, 0.72), 3.0 * k, 60 * k)
    return screen(img, srgb(np.clip(flare, 0, 1)).astype(np.float32))


def dasha(w, h):
    """A galaxy wound like a clock: the long periods of a life."""
    img = night(w, h, 61.4, ROYAL, 0.55, tilt=-12, centre=(0, 0.2), width=0.4, band=0.35, second=(VIOLET, 0.5))
    ys, xs = np.mgrid[0:h, 0:w].astype(np.float32)
    k = h / 1000
    x, y = (xs - w * 0.52) / (h * 0.62), (ys - h * 0.47) / (h * 0.62)
    c, s = math.cos(-0.32), math.sin(-0.32)
    x, y = c * x - s * y, (s * x + c * y) / 0.40
    r = np.sqrt(x * x + y * y) + 1e-4
    a = np.arctan2(y, x)
    tex = cosmos.gas(w, h, seed=72.0, palette=VIOLET, zoom=2.2, band=0, dust=0.4, density=1.2).mean(-1)
    tex = tex / tex.max()
    wind = a - 3.1 * np.log(r + 0.05)
    arms = (0.5 + 0.5 * np.cos(2 * wind + 2.4 * tex)) ** 2.2
    lanes = (0.5 + 0.5 * np.cos(2 * wind + 0.75 + 3.0 * tex)) ** 7
    disk = np.exp(-r * 1.55) * (r < 3)
    core = np.exp(-(r / 0.20) ** 1.2)
    lum = disk * (0.10 + 1.15 * arms * (0.35 + 1.1 * tex)) * (1 - 0.82 * lanes)
    warm, cool, pink = np.array([1.0, 0.66, 0.34]), np.array([0.24, 0.42, 1.0]), np.array([1.0, 0.26, 0.48])
    mixk = np.clip(r / 0.95, 0, 1)[..., None]
    col = lum[..., None] * (warm * (1 - mixk) + cool * mixk) * 1.25
    knots = np.clip(arms * tex * 2.6 - 1.05, 0, 1) * disk
    col += knots[..., None] * pink * 2.2 + core[..., None] * np.array([1.0, 0.80, 0.52]) * 1.1
    seeds = np.random.default_rng(3).random((h, w)) ** 160 * disk * (0.3 + arms)
    grain = cv2.GaussianBlur(seeds.astype(np.float32), (0, 0), 0.75 * k + 0.2) * 5
    col += grain[..., None] * np.array([0.86, 0.92, 1.0])
    img = screen(img, srgb(film(col, 0.95)).astype(np.float32))
    rings = []
    for q in (0.55, 0.92, 1.34, 1.80):
        t = np.linspace(0, 2 * math.pi, 300)
        px, py = q * np.cos(t), q * np.sin(t) * 0.40
        rings.append(np.stack([(c * px + s * py) * h * 0.62 + w * 0.52, (-s * px + c * py) * h * 0.62 + h * 0.47], -1))
    return gold_lines(img, rings, 1.3 * k, 0.55, haze=6)


def hills(img, seed, layers, haze=(0.10, 0.18, 0.26), soft=0):
    """Ridges one behind another, each nearer and darker. A layer is (how near, height, roughness, colour).
    `soft` evens out the haze under a jagged ridge, over that many thousandths of the height."""
    h, w = img.shape[:2]
    k = h / 1000
    ys = np.mgrid[0:h, 0:w][0].astype(np.float32)
    rng = np.random.default_rng(seed)
    for near, base, rough, tone in layers:
        ridge = np.zeros(w, np.float32)
        for o in range(8):
            f = 2 ** o * 1.7
            ridge += np.interp(np.linspace(0, f, w), np.arange(int(f) + 3), rng.normal(0, 1, int(f) + 3)) * rough / 1.8 ** o
        line = (base + ridge) * h
        m = np.clip((ys - line[None, :]) / (1.6 * k) + 0.5, 0, 1)[..., None]
        top = cv2.GaussianBlur(line[None, :], (0, 0), soft * k)[0] if soft else line
        mist = np.exp(-np.maximum(ys - top[None, :], 0) / (90 * k))[..., None] * np.array(haze, np.float32) * (1 - near)
        img = img * (1 - m) + (np.array(tone, np.float32) + mist) * m
    return img


def moons(w, h):
    """The Moon through one month, over a quiet horizon."""
    img = night(w, h, 83.6, TEAL, 0.72, tilt=10, centre=(0, 0.35), width=0.5, second=(ROYAL, 0.7), vig=0.45)
    a, k, n = w / h, h / 1000, 9
    arc = [(w * 0.5 + (i / 60 * 2 - 1) * w * 0.47, h * (0.60 - 0.30 * math.cos((i / 60 * 2 - 1) * 1.32))) for i in range(61)]
    img = gold_lines(img, [arc], 1.3 * k, 0.55)
    img = glow(img, w * 0.5, h * 0.30, 330 * k, (0.66, 0.78, 1.0), 0.70)
    for i in range(n):
        t = i / (n - 1) * 2 - 1
        phase = t * math.pi                      # new at both ends, full in the middle
        x, y = t * a * 0.94, 1 - 2 * (0.60 - 0.30 * math.cos(t * 1.32))
        r = 0.085 + 0.115 * math.cos(t * math.pi / 2) ** 1.5
        light = norm((-math.sin(phase), 0.10, math.cos(phase) + 0.02))
        img = over(img, graha("chandra", w, h, r, x, y, light=light, glow=1.4 * max(0.05, math.cos(phase / 2)) ** 2))
    return hills(img, 12, ((0.0, 0.775, 0.052, (0.060, 0.155, 0.250)), (0.35, 0.835, 0.046, (0.036, 0.090, 0.160)), (0.7, 0.905, 0.036, (0.014, 0.036, 0.075))))


def moonrise(w, h):
    """A full Moon rising over still water: the mind."""
    img = night(w, h, 41.2, ROYAL, 0.70, tilt=-14, centre=(0.1, 0.4), width=0.42, second=(TEAL, 0.7), vig=0.4)
    k = h / 1000
    img = glow(img, w * 0.5, h * 0.36, 620 * k, (0.60, 0.72, 1.0), 0.85)
    img = over(img, graha("chandra", w, h, 0.50, 0.0, 0.26, ss=3, light=norm((-0.22, 0.24, 1.0)), glow=1.5))
    img = hills(img, 31, ((0.0, 0.655, 0.030, (0.075, 0.120, 0.270)), (0.45, 0.690, 0.022, (0.030, 0.052, 0.135))), (0.16, 0.20, 0.34))
    # the water: the scene above, turned over, rippled and dimmed
    shore = int(h * 0.705)
    ys, xs = np.mgrid[0:h - shore, 0:w].astype(np.float32)
    deep = ys / (h - shore)
    ripple = (np.sin(ys / (2.1 * k) * (1 - 0.72 * deep)) * 0.6 + np.sin(ys / (5.3 * k) * (1 - 0.6 * deep) + xs / (90 * k)) * 0.8) * (2 + 15 * deep) * k
    src = np.clip(shore - 1 - ys * 2.05 - ripple * 0.7, 0, shore - 1)
    water = cv2.remap(img.astype(np.float32), xs + ripple, src.astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
    water = water * (0.66 - 0.34 * deep)[..., None] + np.array([0.006, 0.014, 0.050], np.float32)
    # glints: short level strokes, longer and further apart toward us
    rng = np.random.default_rng(4)
    rows = np.cumsum(np.linspace(1.0, 5.2, 96)) / np.linspace(1.0, 5.2, 96).sum()
    grid = cv2.resize(rng.random((96, 46)).astype(np.float32), (w, 96), interpolation=cv2.INTER_CUBIC)
    at = np.interp(np.arange(h - shore) / (h - shore), rows, np.arange(96)).astype(np.float32)
    glint = cv2.remap(grid, xs, np.repeat(at[:, None], w, 1), cv2.INTER_LINEAR)
    glint = np.clip((glint - 0.62) / 0.30, 0, 1) * np.exp(-((xs - w * 0.5) / ((150 + 150 * deep) * k)) ** 2)
    water = screen(water, glint[..., None] * np.array([0.52, 0.60, 0.74], np.float32) * (0.9 - 0.4 * deep)[..., None])
    img = img.copy()
    img[shore:] = water
    return img


def shrine(cx, base, wide, tall, n=40):
    """The outline of a temple tower: a curved spire on a stepped base, with its disc and finial."""
    side = [(0.62, 0.0), (0.62, 0.05), (0.56, 0.05), (0.56, 0.10), (0.50, 0.10), (0.50, 0.24)]
    side += [(0.50 * (1 - t ** 2.6) ** 0.62 * (1 - 0.18 * t) + 0.075 * t, 0.24 + 0.58 * t) for t in np.linspace(0, 1, n)]
    side += [(0.13, 0.825), (0.155, 0.845), (0.13, 0.868), (0.05, 0.874), (0.045, 0.892), (0.075, 0.915), (0.045, 0.940), (0.016, 0.955), (0.0, 1.0)]
    left = [(cx - x * wide, base - y * tall) for x, y in side]
    return left + [(cx + x * wide, base - y * tall) for x, y in reversed(side)]


def trails(w, h):
    """The stars wheeling round the pole above a sleeping temple: how the sky keeps time."""
    k = h / 1000
    img = night(w, h, 23.4, ROYAL, 0.46, count=1200, tilt=0, centre=(0, 0.35), width=0.55, second=(TEAL, 0.45), vig=0.45)
    px, py = w * 0.5, h * 0.36
    ss = 2
    layer = np.zeros((h * ss, w * ss, 3), np.uint8)
    rng = np.random.default_rng(8)
    far = math.hypot(w, h) * 0.75
    for _ in range(1300):
        r = far * math.sqrt(rng.uniform(0.0004, 1))
        a0, bright, warm = rng.uniform(0, 360), rng.uniform(0.12, 1) ** 2.6, rng.uniform(0, 1)
        tint = np.array([0.78 + 0.22 * warm, 0.84 + 0.02 * warm, 1.0 - 0.38 * warm]) * (0.22 + 0.78 * bright)
        cv2.ellipse(layer, (int(px * ss * 16), int(py * ss * 16)), (int(r * ss * 16), int(r * ss * 16)), 0, a0, a0 + rng.uniform(24, 46),
                    tuple(float(c) * 255 for c in tint), max(1, int(round((0.7 + 1.3 * bright) * ss * k))), cv2.LINE_AA, 4)
    layer = cv2.resize(layer, (w, h), interpolation=cv2.INTER_AREA).astype(np.float32) / 255
    img = screen(img, layer * 0.92)
    img = screen(img, cv2.GaussianBlur(layer, (0, 0), 7 * k) * 0.55)
    img = glow(img, px, h * 0.86, 560 * k, (1.0, 0.60, 0.28), 0.42)
    img = hills(img, 5, ((0.0, 0.800, 0.026, (0.085, 0.080, 0.190)),), (0.30, 0.17, 0.16))
    # the temple, dark against the last light, with a lamp in its doorway
    mask = np.zeros((h * 2, w * 2), np.uint8)
    base = h * 0.885
    towers = [(0.5, 0.098, 0.52), (0.424, 0.058, 0.335), (0.576, 0.058, 0.335), (0.368, 0.044, 0.235), (0.632, 0.044, 0.235), (0.322, 0.033, 0.165), (0.678, 0.033, 0.165), (0.284, 0.022, 0.110), (0.716, 0.022, 0.110)]
    for x, wide, tall in towers:
        cv2.fillPoly(mask, [np.round(np.array(shrine(w * x, base, w * wide, h * tall)) * 2).astype(np.int32)], 255, cv2.LINE_AA)
    cv2.rectangle(mask, (int(w * 0.262 * 2), int((base - 22 * k) * 2)), (int(w * 0.738 * 2), int(h * 2)), 255, -1)
    m = cv2.resize(mask, (w, h), interpolation=cv2.INTER_AREA).astype(np.float32)[..., None] / 255
    img = img * (1 - m) + np.array([0.022, 0.024, 0.070], np.float32) * m
    edge = np.clip(m[..., 0] - cv2.GaussianBlur(np.roll(m[..., 0], int(2 * k), 0), (0, 0), 1.6 * k), 0, 1)
    img = screen(img, edge[..., None] * np.array([0.75, 0.50, 0.30], np.float32) * 0.6)
    img = hills(img, 77, ((0.7, 0.890, 0.012, (0.016, 0.018, 0.050)),), (0, 0, 0))
    img = glow(img, px, base - 34 * k, 70 * k, (1.0, 0.70, 0.34), 1.1)
    return glow(img, px, base - 34 * k, 16 * k, (1.0, 0.90, 0.66), 1.6)


def atlas(w, h):
    """The real sky from Taurus to Leo, with its figures drawn in gold."""
    img = night(w, h, 97.0, ROYAL, 0.42, count=2500, tilt=58, centre=(0.55, 0), width=0.35, band=0.55, second=(TEAL, 0.4))
    with open(STARS, encoding="utf-8") as fh:
        sky = json.load(fh)
    lon0, lat0, k = 98.0, -4.0, h / 76.0

    def to(lon, lat):
        d = (lon - lon0 + 180) % 360 - 180
        return w / 2 - d * k * math.cos(math.radians(lat) * 0.6), h / 2 - (lat - lat0) * k

    lines = []
    for f in sky["constellations"]:
        for seg in f["lines"]:
            pts = [to(*p) for p in seg]
            if all(-300 < x < w + 300 and -300 < y < h + 300 for x, y in pts):
                lines.append(pts)
    grid = [[to(lon, lat) for lat in range(-60, 61, 4)] for lon in range(0, 360, 15) if abs((lon - lon0 + 180) % 360 - 180) < 80]
    grid += [[to(lon0 + d, lat) for d in range(-80, 81, 4)] for lat in range(-45, 46, 15)]
    img = gold_lines(img, grid, 0.8 * h / 1000, 0.16, (0.60, 0.72, 1.0), haze=2)
    img = gold_lines(img, [[to(lon0 + d, 0) for d in range(-80, 81, 4)]], 1.5 * h / 1000, 0.55)
    img = gold_lines(img, lines, 1.7 * h / 1000, 0.85)
    layer = np.zeros((h, w, 3), np.float32)
    for lon, lat, mag, bv, *_ in sky["stars"]:
        x, y = to(lon, lat)
        if -40 < x < w + 40 and -40 < y < h + 40:
            t = min(1.0, max(0.0, (bv + 0.2) / 1.7))
            tint = (0.70 + 0.30 * min(1, t * 2), 0.80 + 0.14 * (1 - abs(t - 0.35) * 2), 1.0 - 0.52 * t)
            p = min(3.2, 2.0 * 10 ** (-0.28 * mag))
            cosmos.star(layer, x, y, p, tint, (0.9 + 1.5 * p ** 0.5) * h / 1000 * 1.1, 11 * p * h / 1000 if mag < 1.4 else 0)
    return screen(img, srgb(np.clip(layer, 0, 1)).astype(np.float32))


def rings(w, h):
    """Close to Shani: patience, long views, the years ahead."""
    img = night(w, h, 71.8, ROYAL, 0.70, tilt=-35, centre=(0.7, 0.2), width=0.4, second=(EMBER, 0.45))
    return over(img, graha("shani", w, h, 0.86, -0.52, 0.02, ss=3, turned=(15, -17, 60), light=norm((-0.55, 0.42, 0.72))))


def lotus(w, h):
    """A lotus of light on still water: remedies and practice."""
    img = night(w, h, 105.5, ROSE, 0.55, tilt=5, centre=(0, 0.4), width=0.55, second=(ROYAL, 0.8), vig=0.5)
    k, cx, cy = h / 1000, w * 0.5, h * 0.66
    ys, xs = np.mgrid[0:h, 0:w].astype(np.float32)
    img = glow(img, cx, cy - 150 * k, 520 * k, (1.0, 0.55, 0.45), 0.70)
    rows = ((9, 1.50, 420, 150, (0.62, 0.16, 0.44)), (8, 1.18, 470, 160, (0.80, 0.24, 0.48)), (7, 0.86, 505, 165, (0.94, 0.38, 0.52)),
            (5, 0.52, 530, 165, (1.0, 0.54, 0.54)), (3, 0.24, 545, 160, (1.0, 0.70, 0.58)))
    for count, spread, length, width, tint in rows:
        for i in range(count):
            t = i / (count - 1) * 2 - 1
            a, ln, wd = t * spread, length * (1 - 0.20 * abs(t) ** 1.6) * k, width * k
            side = []
            for sgn in (-1, 1):
                for q in (np.linspace(0, 1, 40) if sgn < 0 else np.linspace(1, 0, 40)):
                    b = wd * 0.5 * math.sin(math.pi * q ** 0.80) ** 0.85 if 0 < q < 1 else 0
                    bend = a + 0.22 * a * q
                    side.append((cx + ln * q * math.sin(bend) + sgn * b * math.cos(bend), cy - ln * q * math.cos(bend) * 0.84 + sgn * b * math.sin(bend) * 0.84))
            m = np.zeros((h, w), np.uint8)
            cv2.fillPoly(m, [np.round(np.array(side) * 16).astype(np.int32)], 255, cv2.LINE_AA, 4)
            m = m.astype(np.float32) / 255
            up = np.clip(((xs - cx) * math.sin(a) + (cy - ys) * math.cos(a)) / ln, 0, 1)
            across = ((xs - cx) * math.cos(a) + (ys - cy) * math.sin(a)) / (wd * 0.5)
            form = 0.62 + 0.38 * np.clip(1 - across ** 2, 0, 1)
            veins = 0.90 + 0.10 * np.cos(across * 17) * np.clip(1 - up, 0, 1)
            heart = np.exp(-up * 2.6)
            col = np.stack([tint[c] * (0.42 + 0.58 * up) * form * veins + heart * v for c, v in enumerate((0.70, 0.52, 0.26))], -1)
            # petals let light through: each one tints what is behind it
            al = (m * 0.70)[..., None]
            img = img * (1 - al) + (col * 0.80 + 0.22 * img) * al
            img = gold_lines(img, [side + side[:1]], 1.4 * k, 0.70, (1.0, 0.82, 0.62), haze=5)
    img = glow(img, cx, cy - 34 * k, 135 * k, (1.0, 0.90, 0.62), 1.3)
    # still water: the flower again, dimmer and broken by ripples
    line = int(cy + 22 * k)
    depth = h - line
    r_ = np.arange(depth, dtype=np.float32)
    ripple = np.sin(r_ / (4.2 * k) + 2.2 * np.sin(r_ / (29 * k))) * (1.5 + r_ * 0.040)
    my = np.clip(line - 1 - r_ * 1.5, 0, line - 1)
    map_x = np.repeat(np.arange(w, dtype=np.float32)[None, :], depth, 0) + ripple[:, None]
    map_y = np.repeat(my[:, None], w, 1).astype(np.float32)
    water = cv2.remap(img.astype(np.float32), map_x.astype(np.float32), map_y, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
    fade = np.linspace(0.66, 0.16, depth, dtype=np.float32)[:, None, None]
    img[line:] = water * fade * np.array([0.70, 0.80, 1.0], np.float32)
    shore = np.exp(-np.abs(ys - line) / (2.2 * k)) * np.exp(-((xs - cx) / (420 * k)) ** 2)
    return screen(img, shore[..., None] * np.array([0.85, 0.60, 0.42], np.float32) * 0.8)


def wheel(w, h):
    """The zodiac wheel lying in space (needs render_wheel.py's hero plate)."""
    img = night(w, h, 113.0, VIOLET, 0.80, tilt=22, centre=(0, 0.3), width=0.45, second=(TEAL, 0.6))
    hero = Image.open(os.path.join(ART, "wheel", "wheel-hero.webp")).convert("RGBA")
    k = w * 1.10 / hero.width
    hero = hero.resize((int(hero.width * k), int(hero.height * k)), Image.LANCZOS)
    a = np.asarray(hero, np.float32) / 255
    a[:, :, :3] *= a[:, :, 3:]
    x0, y0 = (w - a.shape[1]) // 2, int(h * 0.53 - a.shape[0] / 2)
    layer = np.zeros((h, w, 4), np.float32)
    sx, sy = max(0, -x0), max(0, -y0)
    dx, dy = max(0, x0), max(0, y0)
    ww, hh = min(w - dx, a.shape[1] - sx), min(h - dy, a.shape[0] - sy)
    layer[dy:dy + hh, dx:dx + ww] = a[sy:sy + hh, sx:sx + ww]
    img = glow(img, w * 0.5, h * 0.5, 700 * h / 1000, (0.95, 0.62, 0.34), 0.45)
    img = over(img, layer)
    return glow(img, w * 0.5, h * 0.50, 230 * h / 1000, (1.0, 0.80, 0.50), 0.55)


BANNER = {
    # planet: palette, second palette, tilt, seed
    "surya": (EMBER, GOLD, 20, 3.1), "chandra": (ROYAL, TEAL, -15, 6.4), "mangala": (EMBER, ROSE, 35, 9.2),
    "budha": (JADE, TEAL, -28, 12.8), "guru": (GOLD, EMBER, 18, 16.3), "shukra": (ROSE, VIOLET, -20, 19.9),
    "shani": (ROYAL, VIOLET, 30, 24.5), "rahu": (VIOLET, ROYAL, -35, 28.1), "ketu": (TEAL, EMBER, 26, 33.7),
}


def banner(name):
    """A wide picture of one graha, set to the right so words fit on the left."""
    def make(w, h):
        pal, second, tilt, seed = BANNER[name]
        img = night(w, h, seed, pal, 0.70, tilt=tilt, centre=(0.9, 0.0), width=0.5, second=(second, 0.55), vig=0.5)
        img = shade(img, "left", 0.55, 0.35)
        a = w / h
        r, x, y = {"surya": (0.66, 0.92, 0.0), "shani": (0.52, 0.95, 0.02), "rahu": (0.58, 0.98, 0.0), "ketu": (0.46, 0.60, -0.26)}.get(name, (0.80, 1.05, -0.06))
        if name == "surya":
            img = glow(img, w * 0.5 + x * h / 2, h * 0.5, h * 0.95, (1.0, 0.55, 0.20), 0.75)
        return over(img, graha(name, w, h, r, min(x, a - 0.3), y, ss=2))
    return make


def page_background(w, h):
    """Behind the app: dark and quiet, with colour at the edges."""
    return night(w, h, 128.4, ROYAL, 0.62, tilt=24, centre=(0.9, 0.75), width=0.42, band=0.8, second=(ROSE, 0.55), vig=0.2, count=9000)


def cover(w, h):
    """An upright sky for covers and night pages: brightest behind the wheel, dark at the foot where the words go."""
    img = night(w, h, 141.7, VIOLET, 0.92, tilt=64, centre=(-0.05, 0.42), width=0.62, band=0.75, second=(ROSE, 0.75), vig=0.45, count=9000)
    img = glow(img, w * 0.5, h * 0.36, h * 0.30, (0.95, 0.62, 0.42), 0.30)
    return shade(shade(img, "bottom", 0.78, 0.48), "top", 0.45, 0.80)


def birth(w, h):
    """The night a person was born: the Milky Way over quiet hills. The wheel stands at the right, the words at the left.
    Upright, for phones, it is sky alone, brightest at the top where the wheel is."""
    if h > w:
        img = night(w, h, 141.7, VIOLET, 0.95, tilt=52, centre=(0.02, 0.62), width=0.42, band=0.95, second=(ROSE, 0.6), vig=0.3, count=9000, flares=0)
        img = glow(img, w * 0.5, h * 0.17, h * 0.26, (0.95, 0.60, 0.40), 0.35)
        return shade(img, "bottom", 0.55, 0.30)
    k = h / 1000
    img = night(w, h, 141.7, VIOLET, 0.95, tilt=26, centre=(1.15, 0.12), width=0.46, band=0.95, second=(ROSE, 0.6), vig=0.35, count=14000, flares=0)
    img = glow(img, w * 0.79, h * 0.50, 640 * k, (0.95, 0.60, 0.40), 0.30)
    img = glow(img, w * 0.70, h * 0.93, 1000 * k, (1.0, 0.54, 0.34), 0.55, 1.6)
    img = hills(img, 52, ((0.0, 0.862, 0.056, (0.165, 0.080, 0.205)), (0.35, 0.900, 0.034, (0.095, 0.044, 0.150))), (0.36, 0.17, 0.20), soft=60)
    # a small temple on the near hill, with a lamp in its doorway
    mask = np.zeros((h * 2, w * 2), np.uint8)
    x, base = w * 0.575, h * 0.945
    for dx, wide, tall in ((0, 58, 116), (-42, 34, 70), (42, 34, 70), (-72, 22, 44), (72, 22, 44)):
        cv2.fillPoly(mask, [np.round(np.array(shrine(x + dx * k, base, wide * k, tall * k)) * 2).astype(np.int32)], 255, cv2.LINE_AA)
    cv2.rectangle(mask, (int((x - 92 * k) * 2), int((base - k) * 2)), (int((x + 92 * k) * 2), int((base + 30 * k) * 2)), 255, -1)
    m = cv2.resize(mask, (w, h), interpolation=cv2.INTER_AREA).astype(np.float32)[..., None] / 255
    img = img * (1 - m) + np.array([0.040, 0.020, 0.075], np.float32) * m
    img = hills(img, 19, ((0.8, 0.938, 0.016, (0.030, 0.016, 0.066)),), (0.10, 0.05, 0.08))
    img = glow(img, x, base - 20 * k, 60 * k, (1.0, 0.70, 0.34), 0.9)
    return shade(img, "left", 0.40, 0.45)


def lotus_ring(cx, cy, count, r0, r1, wide=0.94, turn=0.0, scales=(1.0, 0.72)):
    """Outlines of a ring of lotus petals."""
    out = []
    for i in range(count):
        a = 2 * math.pi * i / count + turn
        hw = math.pi / count * wide
        for scale in scales:
            pts = []
            for side in (-1, 1):
                for t in (np.linspace(0, 1, 30) if side < 0 else np.linspace(1, 0, 30)):
                    b = hw * scale * math.sin(math.pi * (0.16 + 0.84 * t) ** 0.75) ** 0.85 if t < 1 else 0
                    r = r0 + (r1 - r0) * (t if scale == 1 else 0.06 + 0.78 * t)
                    pts.append((cx + r * math.cos(a + side * b), cy + r * math.sin(a + side * b)))
            out.append(pts)
    return out


def lines_mask(w, h, polys, width, ss=3):
    m = np.zeros((h * ss, w * ss), np.uint8)
    for p in polys:
        cv2.polylines(m, [np.round(np.array(p, float) * ss * 16).astype(np.int32)], False, 255, max(1, int(round(width * ss))), cv2.LINE_AA, 4)
    return cv2.resize(m, (w, h), interpolation=cv2.INTER_AREA).astype(np.float32) / 255


def paper(w, h):
    """The report's page: warm paper, a fine gold border with lotus corners, a mandala you only just see."""
    k = w / 595.28
    ys, xs = np.mgrid[0:h, 0:w].astype(np.float32)
    rng = np.random.default_rng(8)
    fibre = cv2.GaussianBlur(rng.normal(0, 1, (h, w)).astype(np.float32), (0, 0), 0.8) + 2.2 * cv2.GaussianBlur(rng.normal(0, 1, (h, w)).astype(np.float32), (0, 0), 7)
    edge = np.minimum(np.minimum(xs, w - xs), np.minimum(ys, h - ys)) / (70 * k)
    warm = np.exp(-edge * 1.5) * 0.62
    a, b = np.array([0.992, 0.976, 0.943]), np.array([0.949, 0.905, 0.812])
    img = a * (1 - warm[..., None]) + b * warm[..., None] + fibre[..., None] * 0.0035
    gold = np.array([0.72, 0.53, 0.20])

    def ink(polys, width, strength):
        nonlocal img
        m = lines_mask(w, h, polys, width * k)[..., None] * strength
        img = img * (1 - m) + gold * m

    # a great lotus resting on the lower right corner
    cx, cy = w * 0.98, h * 0.985
    big = lotus_ring(cx, cy, 16, 70 * k, 190 * k) + lotus_ring(cx, cy, 32, 196 * k, 262 * k) + lotus_ring(cx, cy, 8, 20 * k, 66 * k)
    big += [circle(cx, cy, r * k, 400) for r in (68, 193, 266, 270, 300, 303)]
    big += [circle(cx + 285 * k * math.cos(t), cy + 285 * k * math.sin(t), 5 * k, 24) for t in np.linspace(0, 2 * math.pi, 96, endpoint=False)]
    ink(big, 0.7, 0.13)
    # the border: two hairlines that step in at the corners
    for inset, width, strength in ((22, 0.8, 0.62), (26, 0.35, 0.55)):
        i, c = inset * k, 26 * k
        ink([[(i + c, i), (w - i - c, i)], [(i + c, h - i), (w - i - c, h - i)], [(i, i + c), (i, h - i - c)], [(w - i, i + c), (w - i, h - i - c)]], width, strength)
    for sx, sy in ((0, 0), (1, 0), (0, 1), (1, 1)):
        fx, fy = (lambda v, s=sx: w - v if s else v), (lambda v, s=sy: h - v if s else v)
        curls = []
        o = 22 * k
        # a quarter lotus: three petals opening into the page, held by two curls
        for ang, ln, wd in ((45, 23, 9.5), (17, 19, 7.0), (73, 19, 7.0)):
            t = math.radians(ang)
            pts = []
            for side in (-1, 1):
                for q in (np.linspace(0, 1, 20) if side < 0 else np.linspace(1, 0, 20)):
                    b_ = wd * 0.5 * math.sin(math.pi * q ** 0.8) * side
                    pts.append((fx(o + (ln * q * math.cos(t) - b_ * math.sin(t)) * k), fy(o + (ln * q * math.sin(t) + b_ * math.cos(t)) * k)))
            curls.append(pts)
        for flip in (0, 1):
            pts = []
            for q in np.linspace(0, 1, 40):
                a_ = q * math.pi * 1.75
                r = 5.5 * (1 - q * 0.72)
                x_, y_ = 32 + r * math.sin(a_) + 3 * q, r * (1 - math.cos(a_)) * 0.9
                x_, y_ = (y_, x_) if flip else (x_, y_)
                pts.append((fx(o + x_ * k), fy(o + y_ * k)))
            curls.append(pts)
        ink(curls, 0.8, 0.75)
        d = 2.6
        ink([[(fx(o + (3 + d * dx) * k), fy(o + (3 + d * dy) * k)) for dx, dy in ((-1, 0), (0, -1), (1, 0), (0, 1), (-1, 0))]], 1.1, 0.8)
    return img


def plate(w, h):
    """The dark square behind a birth chart: midnight enamel with a lotus engraved in it."""
    ys, xs = np.mgrid[0:h, 0:w].astype(np.float32)
    r = np.hypot(xs - w / 2, ys - h / 2) / (w / 2)
    t = np.clip(r / 1.35, 0, 1)[..., None] ** 1.15
    img = np.array([0.145, 0.165, 0.430]) * (1 - t) + np.array([0.030, 0.038, 0.125]) * t
    g = cosmos.gas(w, h, seed=151.0, palette=VIOLET, zoom=1.5, band=0.5, dust=0.6)
    img = screen(img, srgb(film(g, 0.30)).astype(np.float32) * 0.55)
    c, k = w / 2, w / 700
    lines = lotus_ring(c, c, 12, 78 * k, 190 * k) + lotus_ring(c, c, 24, 194 * k, 290 * k) + lotus_ring(c, c, 48, 296 * k, 345 * k) + [circle(c, c, q * k, 300) for q in (30, 74, 192, 293, 348)]
    m = lines_mask(w, h, lines, 1.1 * k)
    cut = cv2.GaussianBlur(cv2.warpAffine(m, np.float32([[1, 0, 0.9 * k], [0, 1, 1.1 * k]]), (w, h)), (0, 0), 0.7 * k)
    img = img * (1 - 0.34 * np.clip(cut - m, 0, 1))[..., None]          # the shadow side of the cut
    img = screen(img, m[..., None] * np.array([0.34, 0.36, 0.62]) * 0.36)
    dust = np.zeros((h, w, 3), np.float32)
    cosmos.stars(dust, 700, 6, 1.0, np.full((h, w), 0.1), bright=0.4)
    return screen(img, srgb(np.clip(dust, 0, 1)).astype(np.float32) * 0.6)


# How much of each portrait shows in its small round picture: half the side of the crop, in half-heights.
ORB = {"surya": 0.76, "chandra": None, "mangala": None, "budha": None, "guru": None, "shukra": None, "shani": 0.93, "rahu": 0.80, "ketu": 0.72}


def orb(name):
    """A planet in a round window of night: for charts, lists and timelines."""
    def make(w, h):
        from planets import LOOK
        r0, (x0, y0) = LOOK[name][0], LOOK[name][1]
        half = ORB[name] or r0 * 1.09
        shift = {"ketu": (0.16, 0.16)}.get(name, (0, 0))
        big = 3
        n = w * big
        layer = graha(name, n, n, r0 / half, (0 - shift[0]) if name != "shani" else x0 / half, (0 - shift[1]) if name != "shani" else y0 / half, ss=2)
        ys, xs = np.mgrid[0:n, 0:n].astype(np.float32)
        r = np.hypot(xs + 0.5 - n / 2, ys + 0.5 - n / 2) / (n / 2)
        bg = np.array([0.110, 0.125, 0.330]) * (1 - np.clip(r, 0, 1)[..., None] ** 1.6) + np.array([0.026, 0.032, 0.110]) * np.clip(r, 0, 1)[..., None] ** 1.6
        img = over(bg.astype(np.float32), layer)
        a = np.clip((1 - r) * n / 2 + 0.5, 0, 1)
        out = np.dstack([np.clip(img, 0, 1), a]).astype(np.float32)
        return cv2.resize(out, (w, h), interpolation=cv2.INTER_AREA)
    return make


# ------------------------------------------------------------------ the hero: planets over the wheel

CAM, AIM, LENS = np.array([5.0, -25.0, 15.0]), np.array([0.1, -1.15, -0.4]), 44.0   # as in render_wheel.py


def project(p, w, shift, zoom):
    """Where a point in the wheel's space falls in the hero picture, and how many pixels one unit is there."""
    f = AIM - CAM
    f = f / np.linalg.norm(f)
    right = np.cross(f, [0, 0, 1.0])
    right /= np.linalg.norm(right)
    up = np.cross(right, f)
    d = np.asarray(p, float) - CAM
    depth = d @ f
    s = LENS / 36 * w * zoom / depth
    return shift[0] + (d @ right) * s, shift[1] - (d @ up) * s, s, depth


def hero(w, h):
    """The nine grahas over the golden wheel, the Sun at its centre (needs wheel-hero.webp)."""
    wide = w > h
    img = night(w, h, 113.0, VIOLET, 0.95, tilt=20 if wide else 70, centre=(0.45, 0.25), width=0.50, second=(ROSE, 0.7), vig=0.5)
    plate_ = Image.open(os.environ.get("HERO_WHEEL") or os.path.join(ART, "wheel", "wheel-hero.webp")).convert("RGBA")
    zoom = 0.78 if wide else 1.22
    pw = w * zoom
    cx, cy = (w * 0.645, h * 0.62) if wide else (w * 0.50, h * 0.60)
    a = np.asarray(plate_.resize((int(pw), int(pw * plate_.height / plate_.width)), Image.LANCZOS), np.float32) / 255
    a = np.dstack([a[:, :, :3] * a[:, :, 3:], a[:, :, 3]])
    layer = np.zeros((h, w, 4), np.float32)
    x0, y0 = int(cx - a.shape[1] / 2), int(cy - a.shape[0] / 2)
    sx, sy, dx, dy = max(0, -x0), max(0, -y0), max(0, x0), max(0, y0)
    ww, hh = min(w - dx, a.shape[1] - sx), min(h - dy, a.shape[0] - sy)
    layer[dy:dy + hh, dx:dx + ww] = a[sy:sy + hh, sx:sx + ww]
    shift = (cx, cy)
    sun = project((0, 0, 3.9), w, shift, zoom)
    # the Sun lights the sky behind and the gold beneath
    img = glow(img, sun[0], sun[1], sun[2] * 9, (1.0, 0.58, 0.26), 0.80)
    ys, xs = np.mgrid[0:h, 0:w].astype(np.float32)
    base = project((0, 0, 0), w, shift, zoom)
    near = np.exp(-(((xs - base[0]) / (base[2] * 6.4)) ** 2 + ((ys - base[1]) / (base[2] * 3.4)) ** 2))[..., None]
    layer[:, :, :3] = np.clip(layer[:, :, :3] * (0.74 + near * np.array([0.95, 0.62, 0.30], np.float32)), 0, 1)
    spots = [("chandra", 5.6, 158, 1.7, 0.80), ("budha", 5.8, 58, 1.9, 0.62), ("shukra", 6.6, 20, 1.9, 0.92), ("mangala", 9.6, 122, 2.7, 0.92),
             ("guru", 8.3, 199, 2.5, 1.62), ("shani", 8.6, 331, 2.9, 1.10), ("rahu", 7.6, 250, 2.0, 0.78), ("ketu", 7.9, 292, 1.9, 0.66)]
    balls = []
    shadow = np.zeros((h, w), np.float32)
    for name, rad, deg, z, r in spots:
        t = math.radians(deg)
        p = np.array([rad * math.cos(t), rad * math.sin(t), z])
        q = project(p, w, shift, zoom)
        g = project((p[0] * 1.10, p[1] * 1.10, 0.1), w, shift, zoom)
        shadow = np.maximum(shadow, 0.72 * np.exp(-(((xs - g[0]) / (g[2] * r * 1.15)) ** 2 + ((ys - g[1]) / (g[2] * r * 0.62)) ** 2) ** 1.6))
        away = -p / np.linalg.norm(p)
        # light from the Sun, seen in the camera's frame
        f = (AIM - CAM) / np.linalg.norm(AIM - CAM)
        right = np.cross(f, [0, 0, 1.0]); right /= np.linalg.norm(right)
        up = np.cross(right, f)
        toward = np.array([0, 0, 3.9]) - p
        toward /= np.linalg.norm(toward)
        light = np.array([toward @ right, toward @ up, -(toward @ f)])
        light = 0.72 * light + 0.55 * np.array([-0.35, 0.45, 0.82])
        balls.append((q[3], name, q, r, norm(tuple(light))))
    layer[:, :, :3] *= (1 - shadow * 0.85)[..., None]
    img = over(img, layer)
    k2 = 2 / h
    balls.append((sun[3], "surya", sun, 2.05, KEY))
    for _depth, name, q, r, light in sorted(balls, key=lambda b_: -b_[0]):
        img = over(img, graha(name, w, h, q[2] * r * k2, (q[0] - w / 2) * k2, (h / 2 - q[1]) * k2, light=light, glow=1.15))
    img = glow(img, sun[0], sun[1], sun[2] * 4.6, (1.0, 0.66, 0.34), 0.34)
    return img


SCENES = {
    "dawn": dawn, "parade": parade, "houses": houses, "yoga": yoga, "varga": varga, "dasha": dasha, "moons": moons,
    "atlas": atlas, "rings": rings, "lotus": lotus, "wheel": wheel, "moonrise": moonrise, "trails": trails,
}


def main():
    only = sys.argv[1].split(",") if len(sys.argv) > 1 and sys.argv[1] != "all" else None
    scale = float(sys.argv[2]) if len(sys.argv) > 2 else 1.0
    folder = os.path.join(ART, "scenes")
    os.makedirs(folder, exist_ok=True)
    os.makedirs(os.path.join(ART, "backgrounds"), exist_ok=True)
    jobs = [(name, fn, W, H, os.path.join(folder, f"{name}.webp"), 80) for name, fn in SCENES.items()]
    jobs += [(f"graha-{g}", banner(g), 1600, 720, os.path.join(folder, f"graha-{g}.webp"), 80) for g in BANNER]
    bg = os.path.join(ART, "backgrounds")
    jobs += [("cosmos-desktop", page_background, 2560, 1440, os.path.join(bg, "cosmos-desktop.webp"), 74),
             ("cosmos-mobile", page_background, 1080, 1920, os.path.join(bg, "cosmos-mobile.webp"), 74),
             ("hero", hero, 2560, 1440, os.path.join(bg, "navagraha-hero.webp"), 82),
             ("hero-mobile", hero, 1080, 1920, os.path.join(bg, "navagraha-hero-mobile.webp"), 80),
             ("birth", birth, 2200, 1000, os.path.join(folder, "birth.webp"), 78),
             ("birth-tall", birth, 1000, 2200, os.path.join(folder, "birth-tall.webp"), 76),
             ("cover", cover, 1240, 1754, os.path.join(folder, "cover.webp"), 80),
             ("paper", paper, 1240, 1754, os.path.join(folder, "paper.webp"), 72),
             ("plate", plate, 1400, 1400, os.path.join(folder, "plate.webp"), 86)]
    os.makedirs(os.path.join(ART, "orbs"), exist_ok=True)
    orbs = [(f"orb-{g}", orb(g), 192, 192, os.path.join(ART, "orbs", f"{g}.webp"), 84) for g in ORB]
    jobs += orbs
    for name, fn, w, h, path, quality in jobs:
        if only and name not in only:
            continue
        img = fn(int(w * scale), int(h * scale))
        if img.shape[2] == 3:  # a breath of grain keeps the dark gradients from banding
            img = img + np.random.default_rng(5).normal(0, 0.003, img.shape[:2])[..., None]
        Image.fromarray((np.clip(img, 0, 1) * 255 + 0.5).astype(np.uint8)).save(path, quality=quality, method=6)
        print("scene", name, os.path.getsize(path), flush=True)


if __name__ == "__main__":
    main()
