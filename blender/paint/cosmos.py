"""Painted night skies: gas, dust, a band of the Milky Way, and stars with real-looking light.

Decorative art, not a star catalogue. Works in linear light; `save` applies the film curve.
"""
import math

import cv2
import numpy as np
from numba import njit, prange
from PIL import Image

from noise import J, fbm, film, gnoise, lin, ridged, smooth, srgb

# gas colours: far haze, two emission colours, the warm heart of the band
VIOLET = ("#0b0a2e", "#3b1f86", "#b0407f", "#ffb36b")
TEAL = ("#041426", "#0d4f78", "#23a0a8", "#ffe0a0")
EMBER = ("#160713", "#6a1838", "#d2552f", "#ffd58a")
ROSE = ("#120a2c", "#5b2a8c", "#e0709c", "#ffe2c4")
JADE = ("#03161c", "#0a4d4a", "#2fa879", "#f2f0b0")
GOLD = ("#120c16", "#5a3420", "#c98a35", "#fff0c0")
ROYAL = ("#060a2a", "#1c2f8f", "#5b6fe0", "#e6dcff")


@njit(parallel=True, **J)
def _gas(w, h, seed, zoom, bx, by, tilt, width, c0, c1, c2, c3, dens, band_gain, dust):
    out = np.zeros((h, w, 3), dtype=np.float32)
    ct, st = math.cos(tilt), math.sin(tilt)
    for j in prange(h):
        for i in range(w):
            x = (i + 0.5 - w / 2) / h * 2 * zoom
            y = (h / 2 - j - 0.5) / h * 2 * zoom
            px, py = x * 0.62 + seed, y * 0.62 - seed * 0.7
            # noise bent by noise, twice: the billows and torn edges of real clouds of gas
            q1 = fbm(px, py, seed, 6, 0.55)
            q2 = fbm(px + 5.2, py + 1.3, seed, 6, 0.55)
            r1 = fbm(px + 0.62 * q1 + 1.7, py + 0.62 * q2 + 9.2, seed + 2.0, 7, 0.56)
            r2 = fbm(px + 0.62 * q1 + 8.3, py + 0.62 * q2 + 2.8, seed + 2.0, 7, 0.56)
            f = 0.5 + 0.5 * fbm((px + 0.55 * r1) * 1.5, (py + 0.55 * r2) * 1.5, seed + 4.0, 9, 0.60)
            puff = 1 - abs(gnoise((px + 0.5 * r1) * 3.1, (py + 0.5 * r2) * 3.1, seed + 7.0))
            puff *= 1 - 0.6 * abs(gnoise((px + 0.4 * r1) * 7.3, (py + 0.4 * r2) * 7.3, seed + 8.0))
            fil = ridged((px + 0.40 * r2) * 2.1, (py + 0.40 * r1) * 2.1, seed + 11.0, 8, 0.60)
            u = (x - bx) * ct + (y - by) * st
            v = -(x - bx) * st + (y - by) * ct + 0.20 * q1
            band = math.exp(-(v / width) ** 2)
            heart = math.exp(-((u / (width * 2.4)) ** 2 + (v / (width * 0.75)) ** 2))
            body = smooth(0.30, 0.95, f + 0.22 * band * band_gain) * dens
            hot = smooth(0.55, 1.05, f + 0.20 * r1 + 0.30 * band * band_gain * puff) * dens
            edge = smooth(0.52, 0.90, fil) * smooth(0.25, 0.75, f) * dens
            lane = smooth(0.40, 0.78, fil * 0.65 + 0.5 * (0.5 - 0.5 * r2)) * (0.30 + 0.70 * band) * dust
            shade = 1 - 0.80 * lane * smooth(0.95, 0.35, f)
            for k in range(3):
                val = c0[k] * (0.30 + 0.9 * f) + c1[k] * (0.85 * body * (0.35 + 0.65 * puff) + 0.12 * band * band_gain)
                val += c2[k] * (0.50 * hot * puff + 0.20 * edge) + c3[k] * (0.42 * heart * band_gain * (0.35 + 0.65 * f * puff) + 0.08 * hot * edge)
                out[j, i, k] = val * shade
    return out


def gas(w, h, seed=1.0, palette=VIOLET, zoom=1.0, centre=(0.0, 0.0), tilt=30, width=0.45, density=1.0, band=1.0, dust=1.0):
    """The coloured gas. Painted at half size, since it has no hard edges, then smoothed up."""
    s = 2
    a = _gas(w // s, h // s, float(seed), float(zoom), *map(float, centre), math.radians(tilt), float(width),
             *(np.array(lin(c)) for c in palette), float(density), float(band), float(dust))
    return cv2.resize(a, (w, h), interpolation=cv2.INTER_CUBIC).clip(0)


@njit(**J)
def _stamp(img, x, y, r, g, b, core, halo, spikes):
    h, w = img.shape[0], img.shape[1]
    reach = int(min(900, 3 + core * 7 + halo * 60 * math.sqrt(max(r, g, b)) + spikes * 6.5))
    for j in range(max(0, int(y) - reach), min(h, int(y) + reach + 1)):
        for i in range(max(0, int(x) - reach), min(w, int(x) + reach + 1)):
            dx, dy = i + 0.5 - x, j + 0.5 - y
            d2 = dx * dx + dy * dy
            v = math.exp(-d2 / (2 * core * core))
            if halo > 0:
                d = math.sqrt(d2)
                v += halo * 0.05 / (1 + (d / (core * 2.4)) ** 2.4) * smooth(reach, reach * 0.4, d)
                if spikes > 0:
                    ax, ay = abs(dx), abs(dy)
                    v += halo * 0.55 * (math.exp(-ay / (core * 0.45)) * math.exp(-ax / spikes) + math.exp(-ax / (core * 0.45)) * math.exp(-ay / spikes))
            img[j, i, 0] += r * v
            img[j, i, 1] += g * v
            img[j, i, 2] += b * v


@njit(**J)
def _stars(img, xs, ys, mag, tint, core, scale):
    for n in range(len(xs)):
        m = mag[n]
        big = m > 0.9
        _stamp(img, xs[n], ys[n], tint[n, 0] * m, tint[n, 1] * m, tint[n, 2] * m,
               core * (0.60 + 0.50 * min(1.6, m) ** 0.6), 1.0 if big else 0.0, scale * 13 * min(2.2, m) if m > 1.7 else 0.0)


def stars(img, count=11000, seed=1, gain=1.0, density=None, bright=1.0, flares=2):
    """Scatter stars: many faint, few bright, blue-white to amber. `density` thins them out where it is dark; `flares` is how many get the crossed flare of a lens."""
    h, w = img.shape[:2]
    rng = np.random.default_rng(seed)
    k = h / 1080
    n = int(count * w * h / (1920 * 1080) / max(0.35, k * k) ** 0.25)
    xs, ys = rng.random(n) * w, rng.random(n) * h
    if density is not None:
        d = density[np.minimum(h - 1, ys.astype(int)), np.minimum(w - 1, xs.astype(int))]
        keep = rng.random(n) < 0.30 + 0.9 * d / max(1e-6, float(np.quantile(density, 0.98)))
        xs, ys = xs[keep], ys[keep]
        n = len(xs)
    mag = np.minimum(3.0, 0.050 * (rng.random(n) ** -0.52)) * gain
    mag[mag > 0.9] *= bright
    order = np.argsort(-mag)
    mag[order[flares:]] = np.minimum(mag[order[flares:]], 1.65)
    t = rng.random(n)
    cool, warm, white = np.array([0.62, 0.76, 1.0]), np.array([1.0, 0.72, 0.42]), np.array([1.0, 0.97, 0.92])
    tint = np.where(t[:, None] < 0.45, cool + (white - cool) * (t[:, None] / 0.45), white + (warm - white) * ((t[:, None] - 0.45) / 0.55) ** 2)
    _stars(img, xs, ys, mag, tint, 0.85 * max(0.8, k), max(0.7, k))
    return img


def star(img, x, y, power=2.4, tint=(1.0, 0.93, 0.8), core=1.6, spikes=60):
    _stamp(img, float(x), float(y), tint[0] * power, tint[1] * power, tint[2] * power, float(core), 1.0, float(spikes))


def bloom(img, amount=0.35, radius=0.02, threshold=0.6):
    """Bright parts bleed light, as in a lens. Blurred at quarter size."""
    h, w = img.shape[:2]
    hot = np.maximum(img - threshold, 0)
    small = cv2.resize(hot, (w // 4, h // 4), interpolation=cv2.INTER_AREA)
    out = np.zeros_like(small)
    for k, a in ((1, 0.55), (2.6, 0.30), (6, 0.15)):
        out += a * cv2.GaussianBlur(small, (0, 0), max(0.6, radius * w / 4 * k))
    return img + amount * cv2.resize(out, (w, h), interpolation=cv2.INTER_LINEAR)


def vignette(img, strength=0.55, cx=0.5, cy=0.5):
    h, w = img.shape[:2]
    x = (np.arange(w, dtype=np.float32) / w - cx)[None, :]
    y = (np.arange(h, dtype=np.float32) / h - cy)[:, None]
    d = np.sqrt((x * 1.15) ** 2 + (y * 1.15) ** 2)
    return img * (1 - strength * np.clip(d / 0.72, 0, 1) ** 2.2)[..., None]


def to_display(img, exposure=1.0):
    """Film curve, display gamma, and a touch of noise so slow gradients don't band."""
    a = srgb(film(img, exposure))
    rng = np.random.default_rng(5)
    a = a + rng.normal(0, 0.0035, a.shape[:2])[..., None]
    return (np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)


def save(img, path, exposure=1.0, quality=82):
    Image.fromarray(to_display(img, exposure)).save(path, quality=quality, method=6)
