"""Noise for the painted art, compiled with numba so a full-size picture takes seconds.

Everything works on 3D points, so a planet has no seam or pinched poles and the same function
paints both the portrait and the texture that the 3D sky uses.
"""
import math

import numpy as np
from numba import njit

_rng = np.random.default_rng(108)
_p = _rng.permutation(256)
PERM = np.concatenate([_p, _p, _p]).astype(np.int32)
_g = _rng.normal(size=(256, 3))
GRAD = (_g / np.linalg.norm(_g, axis=1, keepdims=True)).astype(np.float64)
RAND = _rng.random((256, 4))

J = dict(fastmath=True, cache=True)


@njit(**J)
def gnoise(x, y, z):
    """Gradient noise, about -1 to 1."""
    fx, fy, fz = math.floor(x), math.floor(y), math.floor(z)
    ix, iy, iz = int(fx) & 255, int(fy) & 255, int(fz) & 255
    x -= fx
    y -= fy
    z -= fz
    u = x * x * x * (x * (x * 6 - 15) + 10)
    v = y * y * y * (y * (y * 6 - 15) + 10)
    w = z * z * z * (z * (z * 6 - 15) + 10)
    out = 0.0
    for dx in range(2):
        px = PERM[ix + dx]
        wx = u if dx else 1 - u
        for dy in range(2):
            pxy = PERM[px + iy + dy]
            wy = v if dy else 1 - v
            for dz in range(2):
                g = GRAD[PERM[pxy + iz + dz]]
                wz = w if dz else 1 - w
                out += wx * wy * wz * (g[0] * (x - dx) + g[1] * (y - dy) + g[2] * (z - dz))
    return out * 1.6


@njit(**J)
def fbm(x, y, z, octaves=6, gain=0.5, lac=2.03):
    """Layered noise, about -1 to 1."""
    a, s, n = 1.0, 0.0, 0.0
    for i in range(octaves):
        s += a * gnoise(x + 17.3 * i, y - 9.1 * i, z + 4.7 * i)
        n += a
        a *= gain
        x *= lac
        y *= lac
        z *= lac
    return s / n * 1.5


@njit(**J)
def ridged(x, y, z, octaves=6, gain=0.5, lac=2.07):
    """Sharp crests, 0 to 1: canyons, filaments, veins."""
    a, s, n, prev = 1.0, 0.0, 0.0, 1.0
    for i in range(octaves):
        r = 1.0 - abs(gnoise(x + 31.7 * i, y + 11.9 * i, z - 7.3 * i))
        r *= r
        s += a * r * prev
        n += a
        prev = r
        a *= gain
        x *= lac
        y *= lac
        z *= lac
    return s / n


@njit(**J)
def worley(x, y, z):
    """Distances to the nearest and second nearest feature point."""
    fx, fy, fz = math.floor(x), math.floor(y), math.floor(z)
    f1, f2 = 9.0, 9.0
    for i in range(-1, 2):
        for j in range(-1, 2):
            for k in range(-1, 2):
                h = PERM[PERM[PERM[(int(fx) + i) & 255] + ((int(fy) + j) & 255)] + ((int(fz) + k) & 255)]
                r = RAND[h]
                dx = fx + i + r[0] - x
                dy = fy + j + r[1] - y
                dz = fz + k + r[2] - z
                d = dx * dx + dy * dy + dz * dz
                if d < f1:
                    f2 = f1
                    f1 = d
                elif d < f2:
                    f2 = d
    return math.sqrt(f1), math.sqrt(f2)


@njit(**J)
def curl(x, y, z):
    """A swirling, divergence-free direction field: what makes gas look like gas."""
    e = 0.02
    a1 = gnoise(x, y + e, z) - gnoise(x, y - e, z)
    a2 = gnoise(x, y, z + e) - gnoise(x, y, z - e)
    b1 = gnoise(x + 41.3, y, z + e) - gnoise(x + 41.3, y, z - e)
    b2 = gnoise(x + 41.3 + e, y, z) - gnoise(x + 41.3 - e, y, z)
    c1 = gnoise(x + e, y + 73.1, z) - gnoise(x - e, y + 73.1, z)
    c2 = gnoise(x, y + 73.1 + e, z) - gnoise(x, y + 73.1 - e, z)
    k = 0.5 / e
    return (a1 - a2) * k, (b1 - b2) * k, (c1 - c2) * k


@njit(**J)
def smooth(a, b, x):
    t = (x - a) / (b - a)
    t = 0.0 if t < 0 else 1.0 if t > 1 else t
    return t * t * (3 - 2 * t)


@njit(**J)
def clamp(x, a=0.0, b=1.0):
    return a if x < a else b if x > b else x


@njit(**J)
def craters(x, y, z, scale, density, depth, rim, seed):
    """Height and brightness of one size class of impact craters around a surface point."""
    x = x * scale + seed
    y = y * scale + seed * 1.7
    z = z * scale - seed
    fx, fy, fz = math.floor(x), math.floor(y), math.floor(z)
    h, bright = 0.0, 0.0
    for i in range(-1, 2):
        for j in range(-1, 2):
            for k in range(-1, 2):
                n = PERM[PERM[PERM[(int(fx) + i) & 255] + ((int(fy) + j) & 255)] + ((int(fz) + k) & 255)]
                r = RAND[n]
                if r[3] > density:
                    continue
                dx = fx + i + 0.2 + 0.6 * r[0] - x
                dy = fy + j + 0.2 + 0.6 * r[1] - y
                dz = fz + k + 0.2 + 0.6 * r[2] - z
                d = math.sqrt(dx * dx + dy * dy + dz * dz)
                rad = 0.2 + 0.42 * r[3] / density
                d += 0.03 * gnoise(x * 3.1, y * 3.1, z * 3.1)
                t = d / rad
                if t > 2.4:
                    continue
                if t < 1:
                    bowl = t * t - 1.0
                    floor_ = -0.72
                    h += depth * rad * (bowl if bowl > floor_ else floor_ + 0.12 * (bowl - floor_))
                    if rad > 0.42 and t < 0.22:  # a central peak in the big ones
                        h += depth * rad * 0.5 * (1 - t / 0.22)
                e = (t - 1.0) / (0.13 if t < 1 else 0.34)
                h += rim * rad * math.exp(-e * e)
                bright += (0.5 if t < 1 else math.exp(-(t - 1) * 2.2)) * (0.35 + 0.65 * r[2])
    return h, bright


@njit(**J)
def ramp(t, stops):
    """Colour at t from rows of [position, r, g, b]."""
    n = stops.shape[0]
    if t <= stops[0, 0]:
        return stops[0, 1], stops[0, 2], stops[0, 3]
    for i in range(1, n):
        if t <= stops[i, 0]:
            k = (t - stops[i - 1, 0]) / (stops[i, 0] - stops[i - 1, 0])
            k = k * k * (3 - 2 * k)
            return (stops[i - 1, 1] + (stops[i, 1] - stops[i - 1, 1]) * k,
                    stops[i - 1, 2] + (stops[i, 2] - stops[i - 1, 2]) * k,
                    stops[i - 1, 3] + (stops[i, 3] - stops[i - 1, 3]) * k)
    return stops[n - 1, 1], stops[n - 1, 2], stops[n - 1, 3]


def lin(value):
    """#rrggbb as linear light."""
    value = value.lstrip("#")
    c = [int(value[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return [v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c]


def stops(*pairs):
    """Colour stops as an array for `ramp`: stops((0.1, '#112233'), ...)."""
    return np.array([[p, *lin(c)] for p, c in pairs], dtype=np.float64)


def srgb(a):
    a = np.clip(a, 0, 1)
    return np.where(a <= 0.0031308, a * 12.92, 1.055 * np.power(a, 1 / 2.4) - 0.055)


def film(a, exposure=1.0):
    """A soft film curve: bright parts roll off to white instead of clipping."""
    a = np.maximum(a * exposure, 0)
    return np.clip((a * (2.51 * a + 0.03)) / (a * (2.43 * a + 0.59) + 0.14), 0, 1)
