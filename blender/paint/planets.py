"""The nine grahas, painted: surface, light, air, rings, corona and comet tail.

`surface(kind, x, y, z)` gives colour, height and glow for a point on a unit sphere (Z is north).
Portraits (assets/3d/grahas) and the textures on the 3D models both come from it, so they match.

    python planets.py portraits 1024          # all nine, to assets/3d/grahas/*.webp
    python planets.py portraits 512 guru,ketu
    python planets.py textures 2048 out/      # colour and normal maps, used by export_gltf.py
"""
import math
import os
import sys

import numpy as np
from numba import njit, prange
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from noise import J, clamp, craters, curl, fbm, film, gnoise, lin, ramp, ridged, smooth, srgb, stops, worley  # noqa: E402,F401

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "..", "assets", "3d", "grahas")

NAMES = ["surya", "chandra", "mangala", "budha", "guru", "shukra", "shani", "rahu", "ketu"]
SURYA, CHANDRA, MANGALA, BUDHA, GURU, SHUKRA, SHANI, RAHU, KETU = range(9)

C_SUN = stops((0.0, "#3d0500"), (0.2, "#a81f02"), (0.38, "#f0590a"), (0.55, "#ff9a1c"), (0.72, "#ffcf4d"), (0.88, "#fff1b0"), (1.0, "#ffffff"))
C_MOON = stops((0.0, "#2f3344"), (0.25, "#565b6e"), (0.45, "#8d90a0"), (0.65, "#c3c3c9"), (0.85, "#ebe7e0"), (1.0, "#fffaf0"))
C_MARS = stops((0.0, "#1d0907"), (0.2, "#46140c"), (0.4, "#8a2a12"), (0.58, "#bd471d"), (0.76, "#dd7a3e"), (1.0, "#f6c08a"))
C_BUDHA = stops((0.0, "#021713"), (0.2, "#06382c"), (0.4, "#0d6347"), (0.58, "#229466"), (0.74, "#62c48a"), (0.88, "#b9e6ab"), (1.0, "#f3f7d2"))
C_GURU = stops(
    (0.00, "#59473f"), (0.05, "#6f5a4c"), (0.085, "#a08a70"), (0.11, "#7d6048"), (0.145, "#c2a884"), (0.175, "#8f6a49"),
    (0.21, "#dcc6a0"), (0.24, "#a9794c"), (0.27, "#eddcb8"), (0.315, "#f7ecd2"), (0.345, "#c98d52"), (0.372, "#7c3d1d"),
    (0.40, "#a65a2a"), (0.425, "#8a4722"), (0.45, "#e6c48e"), (0.48, "#faf0d8"), (0.525, "#fff8e8"), (0.555, "#efd6a4"),
    (0.58, "#b0642d"), (0.605, "#74371a"), (0.635, "#9c5528"), (0.66, "#d8ae74"), (0.69, "#f3e4c4"), (0.72, "#c99a62"),
    (0.75, "#e9d3a8"), (0.785, "#a87748"), (0.82, "#d9bd92"), (0.86, "#94704f"), (0.90, "#b39a7c"), (0.94, "#75604f"), (1.0, "#544640"))
C_SHUKRA = stops((0.0, "#8f4a4f"), (0.2, "#c47a6c"), (0.38, "#e6a983"), (0.55, "#f5d0a6"), (0.72, "#fdeccd"), (0.88, "#fff9ec"), (1.0, "#ffffff"))
C_SHANI = stops(
    (0.00, "#141d4a"), (0.08, "#1d2b66"), (0.18, "#2f468f"), (0.27, "#3a57a6"), (0.34, "#5d7dc4"), (0.42, "#4867b3"),
    (0.49, "#8fabdf"), (0.55, "#a9c0ea"), (0.61, "#6a89cd"), (0.69, "#4461ae"), (0.78, "#36509b"), (0.88, "#22336f"), (1.0, "#131b45"))
C_KETU = stops((0.0, "#070a0d"), (0.3, "#141b20"), (0.52, "#2b363a"), (0.7, "#4f5b58"), (0.85, "#8a8b78"), (1.0, "#cfc79f"))
C_RING = stops((0.0, "#39466f"), (0.2, "#6a7aa6"), (0.36, "#b9bfd2"), (0.55, "#e9e2d2"), (0.72, "#d9cfb9"), (0.8, "#8e93ab"), (1.0, "#a7adc4"))


@njit(**J)
def swirl(x, y, z, steps, freq, amp, seed):
    """Carry a point along layered eddies, large to small."""
    for k in range(steps):
        a, b, c = curl(x * freq + seed, y * freq - seed, z * freq + 2 * seed)
        x += amp * a
        y += amp * b
        z += amp * c
        freq *= 1.9
        amp *= 0.52
    return x, y, z


@njit(**J)
def s_surya(x, y, z):
    qx, qy, qz = swirl(x, y, z, 4, 1.7, 0.070, 3.0)
    mx, my, mz = 0.6 * x + 0.4 * qx, 0.6 * y + 0.4 * qy, 0.6 * z + 0.4 * qz
    big = fbm(qx * 1.7, qy * 1.7, qz * 1.7, 5)
    a, b = worley(mx * 20, my * 20, mz * 20)
    cell = smooth(0.0, 0.45, b - a)
    a2, b2 = worley(x * 52 + 5, y * 52, z * 52)
    grain = smooth(0.0, 0.5, b2 - a2)
    flow = fbm(mx * 6, my * 6, mz * 6, 5, 0.62)
    fil = ridged(qx * 2.6 + 9, qy * 2.6, qz * 2.6, 4)
    t = 0.50 + 0.20 * big + 0.13 * (cell - 0.5) + 0.12 * (grain - 0.5) + 0.13 * flow
    t += 0.26 * smooth(0.20, 0.75, big) * smooth(0.45, 0.75, fil)
    t -= 0.34 * smooth(0.62, 0.84, fil) * smooth(0.20, -0.30, big)
    r, g, b_ = ramp(clamp(t), C_SUN)
    return r, g, b_, 0.0, t


@njit(**J)
def s_chandra(x, y, z):
    qx, qy, qz = swirl(x, y, z, 3, 1.4, 0.10, 11.0)
    mare = fbm(qx * 1.25 + 2.2, qy * 1.25, qz * 1.25 + 0.6, 6, 0.55)
    sea = smooth(-0.16, 0.22, mare)
    fine = fbm(x * 9, y * 9, z * 9, 6, 0.6)
    h, br = 0.0, 0.0
    a, b = craters(x, y, z, 2.6, 0.55, 0.055, 0.020, 4.0)
    h += a * (1 - 0.35 * sea)
    br += 0.16 * b
    a, b = craters(x, y, z, 6.5, 0.6, 0.034, 0.013, 9.0)
    h += a * (1 - 0.55 * sea)
    br += 0.12 * b * (1 - 0.5 * sea)
    a, b = craters(x, y, z, 15.0, 0.7, 0.016, 0.006, 17.0)
    h += a * (1 - 0.6 * sea)
    br += 0.10 * b * (1 - 0.6 * sea)
    a, b = craters(x, y, z, 34.0, 0.7, 0.007, 0.0027, 23.0)
    h += a
    br += 0.05 * b
    # one young crater whose bright rays reach half way round, as Tycho's do
    cx, cy, cz = 0.30, -0.62, -0.725
    d = math.sqrt((x - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2)
    ang = math.atan2(z - cz + 0.3 * (y - cy), x - cx)
    ray = smooth(-0.05, 0.7, gnoise(math.cos(ang) * 5.5, math.sin(ang) * 5.5, d * 1.8) + 0.3 * fine)
    rays = ray * math.exp(-d * 1.9) * smooth(0.05, 0.13, d) + math.exp(-((d - 0.085) / 0.06) ** 2) * 0.7
    if d < 0.1:
        h -= 0.012 * (1 - (d / 0.1) ** 2)
    t = 0.72 - 0.42 * sea + 0.09 * fine + br * 0.55 + 0.34 * rays
    r, g, b_ = ramp(clamp(t), C_MOON)
    r *= 1 - 0.06 * sea
    b_ *= 1 + 0.10 * sea
    h += 0.004 * fine * (1 - 0.6 * sea)
    return r, g, b_, h, 0.0


@njit(**J)
def s_mangala(x, y, z):
    qx, qy, qz = swirl(x, y, z, 4, 1.5, 0.11, 21.0)
    land = fbm(qx * 1.5, qy * 1.5, qz * 1.5 + 7, 7, 0.55)
    dust = fbm(qx * 4.2 + 3, qy * 4.2, qz * 6.0, 6, 0.58)
    fine = fbm(x * 15, y * 15, z * 15, 5, 0.6)
    dark = smooth(0.08, 0.42, land)
    t = 0.60 + 0.20 * dust - 0.38 * dark + 0.07 * fine
    h = 0.012 * land + 0.006 * fine
    a, b = craters(x, y, z, 5.0, 0.35, 0.030, 0.010, 31.0)
    h += a
    t += 0.05 * b
    a, b = craters(x, y, z, 13.0, 0.5, 0.014, 0.005, 37.0)
    h += a
    t += 0.04 * b
    # the great canyon: a torn band a little south of the equator
    lat = z + 0.10 + 0.05 * gnoise(x * 2.3, y * 2.3, 5.0) + 0.018 * fbm(x * 9, y * 9, z * 9, 4)
    lon = math.atan2(x, -y)
    along = smooth(-0.95, -0.55, lon) * smooth(0.85, 0.35, lon)
    wide = 0.016 + 0.020 * (0.5 + 0.5 * gnoise(lon * 4.0, 2.0, 7.0)) * along
    canyon = smooth(1.0, 0.35, abs(lat) / wide) * along
    side = ridged(x * 7, y * 7, z * 7 + 3, 5) * math.exp(-(lat / 0.085) ** 2) * along
    h -= 0.030 * canyon + 0.030 * smooth(0.35, 0.8, side)
    t -= 0.20 * canyon + 0.12 * smooth(0.4, 0.8, side)
    r, g, b_ = ramp(clamp(t), C_MARS)
    # polar ice with a ragged edge and swirled layers
    edge = z + 0.055 * fbm(x * 4, y * 4, z * 4, 5)
    ice = smooth(0.875, 0.915, edge) * (0.75 + 0.25 * smooth(-0.2, 0.3, gnoise(x * 11, y * 11, edge * 60)))
    r += (0.93 - r) * ice
    g += (0.88 - g) * ice
    b_ += (0.84 - b_) * ice
    h += 0.012 * ice
    south = smooth(0.93, 0.965, -z + 0.04 * fbm(x * 5, y * 5, z * 5, 4))
    r += (0.9 - r) * south
    g += (0.8 - g) * south
    b_ += (0.72 - b_) * south
    return r, g, b_, h, 0.0


@njit(**J)
def s_budha(x, y, z):
    qx, qy, qz = swirl(x, y, z, 4, 1.7, 0.12, 5.0)
    land = fbm(qx * 1.7 + 4, qy * 1.7, qz * 1.7, 7, 0.55)
    fine = fbm(x * 13, y * 13, z * 13, 5, 0.6)
    vein = ridged(qx * 2.7, qy * 2.7 + 8, qz * 2.7, 6, 0.55)
    h = 0.006 * fine
    t = 0.43 + 0.30 * land + 0.05 * fine
    a, b = craters(x, y, z, 3.2, 0.45, 0.050, 0.018, 41.0)
    h += a
    t += 0.13 * b
    a, b = craters(x, y, z, 8.0, 0.6, 0.026, 0.010, 47.0)
    h += a
    t += 0.10 * b
    a, b = craters(x, y, z, 20.0, 0.65, 0.011, 0.004, 53.0)
    h += a
    t += 0.05 * b
    cx, cy, cz = -0.42, -0.80, 0.43
    d = math.sqrt((x - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2)
    ang = math.atan2(z - cz, x - cx)
    ray = smooth(-0.1, 0.7, gnoise(math.cos(ang) * 5, math.sin(ang) * 5, d * 2.2 + 3) + 0.35 * fine)
    t += 0.26 * ray * math.exp(-d * 2.2) * smooth(0.06, 0.2, d) + 0.16 * math.exp(-((d - 0.09) / 0.06) ** 2)
    r, g, b_ = ramp(clamp(t), C_BUDHA)
    gold = smooth(0.60, 0.86, vein) * smooth(-0.25, 0.2, land)
    r += (0.86 - r) * gold * 0.55
    g += (0.80 - g) * gold * 0.55
    b_ += (0.42 - b_) * gold * 0.55
    return r, g, b_, h, 0.0


@njit(**J)
def s_guru(x, y, z):
    # the great storm turns the cloud tops around it
    sx, sy, sz = -0.02, -0.922, -0.387
    dx, dy, dz = x - sx, y - sy, z - sz
    ex, ez = dx * sy - dy * sx, dz
    ex *= -1.0
    d = math.sqrt((ex / 1.75) ** 2 + (ez / 0.92) ** 2) / 0.135
    storm = smooth(1.25, 0.85, d) if y < 0 else 0.0
    turn = 5.5 * math.exp(-d * d * 0.42) if y < 0 else 0.0
    ca, sa = math.cos(turn), math.sin(turn)
    ox, oz = ex * ca - ez * 1.9 * sa, (ex * sa / 1.9 + ez * ca)
    # shear: eddies are strong where neighbouring belts slide past each other
    lat = z + (oz - ez) * 0.9
    px, py = x, y
    if turn > 0.01:
        px = x + (ox - ex) * -sy
        py = y + (ox - ex) * sx
    q = 0.55 + 0.45 * math.sin(lat * 24.0)
    ax, ay, az = px * 1.0, py * 1.0, lat * 3.1
    ax, ay, az = swirl(ax, ay, az, 5, 1.5, 0.105 * (0.45 + 0.75 * q), 61.0)
    wob = az / 3.1 - lat
    plume = fbm(ax * 5.0, ay * 5.0, az * 4.0, 5, 0.6)
    fine = fbm(ax * 11, ay * 11, az * 16, 5, 0.62)
    l2 = lat + wob * 0.85 + 0.012 * plume + 0.004 * fine
    t = 0.5 + 0.5 * math.sin(clamp(l2, -1.0, 1.0) * math.pi / 2)
    r, g, b_ = ramp(t, C_GURU)
    streak = gnoise(ax * 2.0, ay * 2.0, l2 * 95.0) * 0.5 + gnoise(ax * 4.0, ay * 4.0, l2 * 210.0) * 0.35
    k = 1 + 0.16 * streak + 0.15 * plume + 0.10 * fine
    r *= k
    g *= k * (1 + 0.02 * streak)
    b_ *= k * (1 + 0.05 * streak)
    # blue-grey festoons hang from the edge of the equatorial zone
    fest = math.exp(-((lat - 0.115) / 0.035) ** 2) * smooth(0.12, 0.5, fbm(px * 4.2, py * 4.2, lat * 9 + 4, 4))
    r += (0.24 - r) * fest * 0.6
    g += (0.28 - g) * fest * 0.6
    b_ += (0.36 - b_) * fest * 0.6
    if storm > 0:
        band = 0.5 + 0.5 * math.sin(d * 13.0 + 3 * plume)
        cr = 0.60 + 0.20 * band - 0.12 * d
        cg = 0.125 + 0.13 * band
        cb = 0.050 + 0.07 * band
        core = smooth(1.15, 0.8, d)
        r += (cr - r) * core
        g += (cg - g) * core
        b_ += (cb - b_) * core
        ring = math.exp(-((d - 1.18) / 0.16) ** 2) * 0.75
        r += (0.95 - r) * ring
        g += (0.86 - g) * ring
        b_ += (0.68 - b_) * ring
    # white ovals, a string of pearls in the south
    for i in range(6):
        a = -2.55 + i * 0.42
        c = 0.80
        wx, wy, wz = c * math.cos(a), c * math.sin(a), -0.60
        dd = math.sqrt((x - wx) ** 2 + (y - wy) ** 2 + ((z - wz) * 1.5) ** 2) / (0.030 + 0.012 * (i % 3))
        o = smooth(1.2, 0.5, dd) * 0.8
        r += (0.97 - r) * o
        g += (0.92 - g) * o
        b_ += (0.80 - b_) * o
    return r, g, b_, 0.0, 0.0


@njit(**J)
def s_shukra(x, y, z):
    lon = math.atan2(x, -y)
    # clouds stream west and curve towards the poles, the sideways Y seen in ultraviolet
    bend = 1.15 * z * z
    a = lon + bend * 1.6
    px, py = math.cos(a) * math.sqrt(max(0.0, 1 - z * z)), math.sin(a) * math.sqrt(max(0.0, 1 - z * z))
    qx, qy, qz = swirl(px, py, z * 1.7, 4, 1.35, 0.13, 71.0)
    soft = fbm(qx * 1.5, qy * 1.5, qz * 2.6, 5, 0.5)
    streak = fbm(qx * 2.6, qy * 2.6, qz * 8.5, 6, 0.58)
    fine = fbm(qx * 7, qy * 7, qz * 22, 5, 0.6)
    t = 0.56 + 0.40 * soft + 0.24 * streak + 0.08 * fine
    r, g, b_ = ramp(clamp(t), C_SHUKRA)
    rose = smooth(0.1, 0.6, -soft) * 0.35
    r += (0.93 - r) * rose
    g += (0.52 - g) * rose
    b_ += (0.52 - b_) * rose
    polar = smooth(0.72, 0.98, abs(z)) * 0.35
    r += (1.0 - r) * polar
    g += (0.97 - g) * polar
    b_ += (0.93 - b_) * polar
    return r, g, b_, 0.0014 * streak + 0.003 * soft, 0.0


@njit(**J)
def s_shani(x, y, z):
    qx, qy, qz = swirl(x, y, z * 3.2, 4, 1.2, 0.045, 83.0)
    lat = qz / 3.2
    fine = fbm(qx * 6, qy * 6, lat * 40, 5, 0.6)
    t = 0.5 + 0.5 * lat + 0.004 * fine
    r, g, b_ = ramp(clamp(t), C_SHANI)
    streak = gnoise(qx * 1.4, qy * 1.4, lat * 70.0) * 0.6 + gnoise(qx * 2.4, qy * 2.4, lat * 160.0) * 0.4
    k = 1 + 0.13 * streak + 0.05 * fine
    r *= k
    g *= k
    b_ *= k
    # the six-sided jet at the north pole
    a = math.atan2(y, x)
    rr = math.sqrt(x * x + y * y)
    hexr = 0.24 / math.cos((a % (math.pi / 3)) - math.pi / 6)
    hx = 0.35 * math.exp(-((rr - hexr) / 0.045) ** 2) * (1.0 if z > 0 else 0.0)
    r += (0.22 - r) * hx * 0.35
    g += (0.33 - g) * hx * 0.35
    b_ += (0.62 - b_) * hx * 0.35
    return r, g, b_, 0.0, 0.0


@njit(**J)
def s_rahu(x, y, z):
    # the Moon's night side during an eclipse: obsidian, with smoke moving over it
    qx, qy, qz = swirl(x, y, z, 5, 1.5, 0.13, 91.0)
    smoke = fbm(qx * 1.8, qy * 1.8, qz * 1.8, 6, 0.55)
    vein = ridged(qx * 2.3, qy * 2.3, qz * 2.3, 6, 0.55)
    k = 0.006 + 0.022 * smooth(-0.2, 0.7, smoke) + 0.050 * smooth(0.60, 0.95, vein)
    return 0.60 * k, 0.36 * k, 1.30 * k, 0.010 * smoke, 0.0


@njit(**J)
def s_ketu(x, y, z):
    qx, qy, qz = swirl(x, y, z, 4, 1.8, 0.10, 97.0)
    rock = fbm(qx * 2.4, qy * 2.4, qz * 2.4, 7, 0.58)
    fine = fbm(x * 12, y * 12, z * 12, 5, 0.6)
    h = 0.035 * rock + 0.010 * fine
    a, b = craters(x, y, z, 3.6, 0.55, 0.07, 0.022, 59.0)
    h += a
    c, d = craters(x, y, z, 9.0, 0.6, 0.03, 0.010, 67.0)
    h += c
    r, g, b_ = ramp(clamp(0.45 + 0.35 * rock + 0.1 * fine + 0.1 * b + 0.06 * d), C_KETU)
    f1, f2 = worley(qx * 3.1 + 2, qy * 3.1, qz * 3.1)
    crack = math.exp(-((f2 - f1) / 0.045) ** 2) * smooth(-0.35, 0.25, fbm(x * 1.7, y * 1.7, z * 1.7 + 5, 3))
    h -= 0.02 * crack
    return r, g, b_, h, crack


@njit(**J)
def surface(kind, x, y, z):
    if kind == SURYA:
        return s_surya(x, y, z)
    if kind == CHANDRA:
        return s_chandra(x, y, z)
    if kind == MANGALA:
        return s_mangala(x, y, z)
    if kind == BUDHA:
        return s_budha(x, y, z)
    if kind == GURU:
        return s_guru(x, y, z)
    if kind == SHUKRA:
        return s_shukra(x, y, z)
    if kind == SHANI:
        return s_shani(x, y, z)
    if kind == RAHU:
        return s_rahu(x, y, z)
    return s_ketu(x, y, z)


BUMPY = np.array([0, 1, 1, 1, 0, 1, 0, 0, 1])


@njit(**J)
def ring_at(r):
    """Brightness and opacity of Shani's rings at a distance of r planet radii."""
    if r < 1.13 or r > 2.30:
        return 0.0, 0.0
    n = 0.5 + 0.5 * gnoise(r * 34.0, 3.3, 0.0)
    m = 0.5 + 0.5 * gnoise(r * 120.0, 7.7, 1.0)
    s = 0.5 + 0.5 * gnoise(r * 330.0, 1.1, 5.0)
    fine = 0.45 * n + 0.33 * m + 0.22 * s
    if r < 1.26:
        a = 0.10 * smooth(1.13, 1.26, r)
    elif r < 1.53:
        a = 0.20 + 0.32 * fine * smooth(1.24, 1.5, r)
    elif r < 1.94:
        a = 0.80 + 0.20 * fine
    elif r < 2.035:
        a = 0.05 + 0.06 * fine
    else:
        a = 0.62 + 0.25 * fine
        a *= 1 - 0.9 * math.exp(-((r - 2.205) / 0.008) ** 2)
        a *= smooth(2.30, 2.275, r)
    a *= smooth(0.0, 0.012, abs(r - 1.53)) * 0.25 + 0.75
    return 0.55 + 0.75 * (fine - 0.25), clamp(a)


@njit(parallel=True, **J)
def texture(kind, w, h, bump):
    """Equirectangular colour and tangent-space normal maps."""
    col = np.zeros((h, w, 3), dtype=np.float32)
    nor = np.zeros((h, w, 3), dtype=np.float32)
    e = math.pi / h
    for j in prange(h):
        lat = math.pi / 2 - (j + 0.5) * math.pi / h
        cl, sl = math.cos(lat), math.sin(lat)
        for i in range(w):
            lon = (i + 0.5) * 2 * math.pi / w - math.pi
            co, so = math.cos(lon), math.sin(lon)
            r, g, b, h0, glow = surface(kind, cl * co, cl * so, sl)
            if kind == KETU:
                r += 1.5 * glow
                g += 0.42 * glow
                b += 0.08 * glow
            col[j, i, 0], col[j, i, 1], col[j, i, 2] = r, g, b
            if bump > 0:
                tx, ty = -so, co
                bx, by, bz = -sl * co, -sl * so, cl
                x, y, z = cl * co + e * tx, cl * so + e * ty, sl
                n = math.sqrt(x * x + y * y + z * z)
                hu = surface(kind, x / n, y / n, z / n)[3]
                x, y, z = cl * co + e * bx, cl * so + e * by, sl + e * bz
                n = math.sqrt(x * x + y * y + z * z)
                hv = surface(kind, x / n, y / n, z / n)[3]
                nx, ny = -(hu - h0) / e * bump, -(hv - h0) / e * bump
                n = math.sqrt(nx * nx + ny * ny + 1)
                nor[j, i, 0], nor[j, i, 1], nor[j, i, 2] = nx / n, ny / n, 1 / n
            else:
                nor[j, i, 2] = 1.0
    return col, nor


@njit(**J)
def frame(x, y, a, b):
    """1 in the middle of the picture, 0 at its edge, following a rounded square."""
    d = (x * x * x * x + y * y * y * y) ** 0.25
    return 1 - smooth(a, b, d)


@njit(**J)
def tone(r, g, b, k):
    r, g, b = r * k, g * k, b * k
    r = (r * (2.51 * r + 0.03)) / (r * (2.43 * r + 0.59) + 0.14)
    g = (g * (2.51 * g + 0.03)) / (g * (2.43 * g + 0.59) + 0.14)
    b = (b * (2.51 * b + 0.03)) / (b * (2.43 * b + 0.59) + 0.14)
    return (clamp(r) ** (1 / 2.2), clamp(g) ** (1 / 2.2), clamp(b) ** (1 / 2.2))


@njit(parallel=True, **J)
def paint(kind, w_, h_, ss, radius, cx, cy, rot, light, air, p):
    """A planet as display colour times alpha, in a picture w_ x h_.

    Radius and centre are in half-heights; x runs from -w_/h_ to w_/h_.

    p: exposure, bump, ambient, rim power, rim strength, glow width, glow strength, terminator softness
    """
    img = np.zeros((h_, w_, 4), dtype=np.float32)
    wide = w_ / h_
    lx, ly, lz = light
    expo, bump, amb, rimp, rims, gw, gs, soft = p
    ln = math.sqrt(lx * lx + ly * ly)
    # Shani's ring plane, tipped towards us
    rn = (rot[0, 2], rot[1, 2], rot[2, 2])
    for j in prange(h_):
        for i in range(w_):
            ar, ag, ab, aa = 0.0, 0.0, 0.0, 0.0
            for sj in range(ss):
                for si in range(ss):
                    u = ((i + (si + 0.5) / ss) / h_ * 2 - wide - cx) / radius
                    v = (1 - (j + (sj + 0.5) / ss) / h_ * 2 - cy) / radius
                    rr = math.sqrt(u * u + v * v)
                    r = g = b = a = 0.0
                    if rr < 1:
                        w = math.sqrt(1 - rr * rr)
                        x = rot[0, 0] * u + rot[1, 0] * v + rot[2, 0] * w
                        y = rot[0, 1] * u + rot[1, 1] * v + rot[2, 1] * w
                        z = rot[0, 2] * u + rot[1, 2] * v + rot[2, 2] * w
                        r, g, b, h0, glow = surface(kind, x, y, z)
                        nx, ny, nz = u, v, w
                        if bump > 0:
                            e = 1.4 / (h_ * radius)
                            # two tangents in view space, carried to the surface
                            tx, ty, tz = w, 0.0, -u
                            n = math.sqrt(tx * tx + tz * tz) + 1e-9
                            tx /= n
                            tz /= n
                            bx, by, bz = v * tz - w * ty, w * tx - u * tz, u * ty - v * tx
                            ux, uy, uz = u + e * tx, v + e * ty, w + e * tz
                            hx = surface(kind, rot[0, 0] * ux + rot[1, 0] * uy + rot[2, 0] * uz, rot[0, 1] * ux + rot[1, 1] * uy + rot[2, 1] * uz,
                                         rot[0, 2] * ux + rot[1, 2] * uy + rot[2, 2] * uz)[3]
                            ux, uy, uz = u + e * bx, v + e * by, w + e * bz
                            hy = surface(kind, rot[0, 0] * ux + rot[1, 0] * uy + rot[2, 0] * uz, rot[0, 1] * ux + rot[1, 1] * uy + rot[2, 1] * uz,
                                         rot[0, 2] * ux + rot[1, 2] * uy + rot[2, 2] * uz)[3]
                            gx, gy = (hx - h0) / e * bump, (hy - h0) / e * bump
                            nx, ny, nz = u - gx * tx - gy * bx, v - gx * ty - gy * by, w - gx * tz - gy * bz
                            n = math.sqrt(nx * nx + ny * ny + nz * nz)
                            nx /= n
                            ny /= n
                            nz /= n
                        if kind == SURYA:
                            limb = 0.26 + 0.74 * w ** 0.62
                            r, g, b = r * limb * 2.1, g * limb ** 1.6 * 1.95, b * limb ** 2.3 * 2.0
                            hot = (1 - w) ** 6
                            r += 0.9 * hot
                            g += 0.24 * hot
                        else:
                            flat = u * lx + v * ly + w * lz
                            d = nx * lx + ny * ly + nz * lz
                            d = clamp((d + soft) / (1 + soft)) * smooth(-soft - 0.02, 0.16, flat + 0.35 * (d - flat))
                            if kind == SHANI:
                                # the rings throw their shadow across the globe
                                den = rn[0] * lx + rn[1] * ly + rn[2] * lz
                                t = -(u * rn[0] + v * rn[1] + w * rn[2]) / den
                                if t > 0:
                                    qx, qy, qz = u + t * lx, v + t * ly, w + t * lz
                                    d *= 1 - 0.80 * ring_at(math.sqrt(qx * qx + qy * qy + qz * qz))[1]
                            r *= amb + d * 2.05
                            g *= amb + d * 2.0
                            b *= amb * 1.25 + d * 1.92
                            f = (1 - w) ** rimp * rims
                            side = 0.10 + 0.90 * smooth(-0.55, 0.75, flat)
                            back = smooth(0.1, 0.95, -(u * lx + v * ly) / ln) * 0.40
                            r += air[0] * f * (side + back)
                            g += air[1] * f * (side + back)
                            b += air[2] * f * (side + back)
                            if kind == KETU:
                                hot = 0.55 + 0.45 * (1 - w)
                                r += 4.6 * glow * hot
                                g += 1.35 * glow * hot
                                b += 0.25 * glow * hot
                        r, g, b = tone(r, g, b, expo)
                        a = 1.0
                    elif gs > 0:
                        fall = math.exp(-(rr - 1) / gw) * gs
                        lit = 0.34 + 0.66 * smooth(-0.8, 0.9, (u * lx + v * ly) / (rr * ln))
                        a = clamp(fall * lit) ** 0.8
                        a *= frame((u * radius + cx) / wide, v * radius + cy, 0.84, 1.0) if wide == 1 else 1.0
                        r, g, b = air[0] ** 0.45 * a, air[1] ** 0.45 * a, air[2] ** 0.45 * a
                    if kind == SHANI:
                        zr = -(rn[0] * u + rn[1] * v) / rn[2]
                        rad = math.sqrt(u * u + v * v + zr * zr)
                        br, op = ring_at(rad)
                        if op > 0 and (rr >= 1 or zr > math.sqrt(max(0.0, 1 - rr * rr))):
                            c0, c1, c2 = ramp((rad - 1.13) / 1.17, C_RING)
                            # the globe's shadow falls on the far side of the rings
                            q = u * lx + v * ly + zr * lz
                            sh = 1.0
                            if q < 0:
                                o = math.sqrt((u - q * lx) ** 2 + (v - q * ly) ** 2 + (zr - q * lz) ** 2)
                                sh = 0.05 + 0.95 * smooth(0.965, 1.035, o)
                            k = br * 2.05 * sh
                            c0, c1, c2 = tone(c0 * k, c1 * k, c2 * k, expo)
                            r, g, b = r * (1 - op) + c0 * op, g * (1 - op) + c1 * op, b * (1 - op) + c2 * op
                            a = a * (1 - op) + op
                    ar += r
                    ag += g
                    ab += b
                    aa += a
            n = ss * ss
            img[j, i, 0], img[j, i, 1], img[j, i, 2], img[j, i, 3] = ar / n, ag / n, ab / n, aa / n
    return img


@njit(parallel=True, **J)
def corona(w_, h_, radius, cx, cy, hue, seed, reach, streams, diamond):
    """Light around a covered or blazing disc: streamers, arches at the edge, and a flare for an eclipse."""
    img = np.zeros((h_, w_, 4), dtype=np.float32)
    wide = w_ / h_
    for j in prange(h_):
        for i in range(w_):
            u = ((i + 0.5) / h_ * 2 - wide - cx) / radius
            v = (1 - (j + 0.5) / h_ * 2 - cy) / radius
            rr = math.sqrt(u * u + v * v)
            if rr < (0.0 if diamond > 0 else 0.96):
                continue
            rr = max(rr, 1e-6)
            c, s = u / rr, v / rr
            h = rr - 1.0
            # streamers: noise around the circle that stretches outward and bends a little
            bend = 0.35 * gnoise(c * 1.3 + seed, s * 1.3, h * 0.8)
            c2, s2 = c * math.cos(bend * h) - s * math.sin(bend * h), c * math.sin(bend * h) + s * math.cos(bend * h)
            big = 0.5 + 0.5 * fbm(c2 * 1.7 + seed, s2 * 1.7, h * 0.35, 4, 0.5)
            thin = 0.5 + 0.5 * fbm(c2 * 9.0, s2 * 9.0 + seed, h * 0.55, 5, 0.62)
            hair = 0.5 + 0.5 * fbm(c2 * 30.0, s2 * 30.0 + seed, h * 0.9, 3, 0.6)
            shape = 0.55 + streams * (1.05 * big ** 2.0 + 0.75 * thin ** 2.2 * big + 0.45 * hair ** 2.4 * big)
            fall = 1.35 / (1 + (h / (reach * 0.20)) ** 1.45) * math.exp(-h / (reach * (0.55 + 1.1 * big)))
            lum = shape * fall
            # arches of fire standing on the edge
            arc = ridged(c * 5.5 + seed, s * 5.5, h * 5.0 + 2, 4)
            pro = smooth(0.60, 0.85, arc) * math.exp(-h / 0.055) * smooth(-0.1, 0.4, gnoise(c * 2.6, s * 2.6 + seed, 1.0))
            edge = 1 - smooth(0.55, 1.0, math.sqrt((u * radius + cx) ** 2 + (v * radius + cy) ** 2)) if wide == 1 else 1.0
            lum *= edge
            r = hue[0, 0] * lum + (hue[1, 0] - hue[0, 0]) * lum * smooth(0.0, 0.8 * reach, h)
            g = hue[0, 1] * lum + (hue[1, 1] - hue[0, 1]) * lum * smooth(0.0, 0.8 * reach, h)
            b = hue[0, 2] * lum + (hue[1, 2] - hue[0, 2]) * lum * smooth(0.0, 0.8 * reach, h)
            r += 1.5 * pro
            g += 0.42 * pro
            b += 0.22 * pro
            if diamond > 0:
                # the last bead of sunlight at the Moon's edge
                a0 = 0.80
                dx, dy = u - math.cos(a0) * 1.0, v - math.sin(a0) * 1.0
                d = math.sqrt(dx * dx + dy * dy)
                star = 0.022 / (d * d + 0.0035) * math.exp(-d * 1.6)
                spike = 0.0
                for q in range(4):
                    w = a0 + q * math.pi / 4
                    x1, y1 = abs(dx * math.cos(w) + dy * math.sin(w)), abs(-dx * math.sin(w) + dy * math.cos(w))
                    long_ = 4.2 if q % 2 == 0 else 9.0
                    spike += math.exp(-y1 / (0.014 + 0.012 * math.exp(-x1 * 5))) * math.exp(-x1 * long_) * (1.0 if q % 2 == 0 else 0.6)
                k = diamond * (0.95 * star + 2.6 * spike) * edge
                r += 1.0 * k
                g += 0.95 * k
                b += 0.88 * k
            m = max(r, g, b)
            if m <= 0:
                continue
            a = 1 - math.exp(-1.5 * m)
            in_ = 1.0 if diamond > 0 else smooth(0.965, 0.98, rr)
            a = a ** 0.75 * in_
            r, g, b = (r / m) ** 0.5, (g / m) ** 0.5, (b / m) ** 0.5
            hot = smooth(0.9, 3.0, m)
            r, g, b = r + (1 - r) * hot, g + (1 - g) * hot, b + (1 - b) * hot
            img[j, i, 0], img[j, i, 1], img[j, i, 2], img[j, i, 3] = r * a, g * a, b * a, a
    return img


@njit(parallel=True, **J)
def tail(w_, h_, radius, cx, cy, angle):
    """Ketu's comet: a glowing coma, a straight blue gas tail and a broad curved one of golden dust."""
    img = np.zeros((h_, w_, 4), dtype=np.float32)
    wide = w_ / h_
    ca, sa = math.cos(angle), math.sin(angle)
    for j in prange(h_):
        for i in range(w_):
            px = ((i + 0.5) / h_ * 2 - wide - cx) / radius
            py = (1 - (j + 0.5) / h_ * 2 - cy) / radius
            s, t = px * ca + py * sa, -px * sa + py * ca
            rr = math.sqrt(px * px + py * py)
            r = g = b = 0.0
            h = max(0.0, rr - 1)
            coma = 0.95 * math.exp(-h / 0.11) + 0.42 * math.exp(-h / 0.42) + 0.10 * math.exp(-h / 1.1)
            up = 0.5 + 0.5 * fbm(px * 1.1, py * 1.1, 3.0, 4, 0.55)
            coma *= 0.75 + 0.5 * up
            r += 0.42 * coma
            g += 0.96 * coma
            b += 0.92 * coma
            if s > -1.2:
                k = max(0.0, s + 0.9)
                # gas: narrow, streaked, slightly wavering
                w1 = 0.72 + 0.16 * k
                wv = 0.16 * (k * 0.35) * gnoise(k * 0.55, 2.0, 0.0)
                tt = (t - wv) / w1
                fib = 0.5 + 0.5 * fbm(tt * 4.2 + 0.5 * gnoise(k * 0.8, tt * 1.4, 1.0), k * 0.30, 4.0, 6, 0.64)
                gas = math.exp(-tt * tt * 1.9) * (0.22 + 2.3 * fib ** 2.6) * math.exp(-k / 3.4) * smooth(0.0, 0.9, k)
                r += 0.20 * gas
                g += 0.92 * gas
                b += 1.20 * gas
                # dust: wide, bending away, warm
                off = -0.55 - 0.055 * k * k
                w2 = 0.62 + 0.34 * k
                td = (t - off) / w2
                band = 0.5 + 0.5 * fbm(td * 3.0 + 0.4 * gnoise(k * 0.7, td, 6.0), k * 0.22 + 7, 1.0, 6, 0.6)
                dust = math.exp(-td * td * 1.7) * (0.25 + 1.9 * band ** 2.2) * math.exp(-k / 2.9) * smooth(0.1, 1.4, k)
                r += 1.15 * dust
                g += 0.66 * dust
                b += 0.24 * dust
            m = max(r, g, b)
            if m <= 0.002:
                continue
            edge = frame(px * radius + cx, py * radius + cy, 0.62, 1.0) if wide == 1 else 1.0
            a = max(0.0, (1 - math.exp(-1.25 * m)) - 0.012) ** 0.82 * edge
            r, g, b = (r / m) ** 0.55, (g / m) ** 0.55, (b / m) ** 0.55
            hot = smooth(0.8, 2.2, m) * 0.7
            r, g, b = r + (1 - r) * hot, g + (1 - g) * hot, b + (1 - b) * hot
            img[j, i, 0], img[j, i, 1], img[j, i, 2], img[j, i, 3] = r * a, g * a, b * a, a
    return img


def turn(tilt, roll, spin):
    """Object axes in view space: spin about the pole, tip it towards us, then lean it."""
    a, b, c = (math.radians(v) for v in (spin, tilt, roll))
    rz = np.array([[math.cos(a), -math.sin(a), 0], [math.sin(a), math.cos(a), 0], [0, 0, 1]])
    # Z up in object space becomes Y up on screen
    up = np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0]], dtype=float)
    rx = np.array([[1, 0, 0], [0, math.cos(b), -math.sin(b)], [0, math.sin(b), math.cos(b)]])
    rr = np.array([[math.cos(c), -math.sin(c), 0], [math.sin(c), math.cos(c), 0], [0, 0, 1]])
    return rr @ rx @ up @ rz


def norm(v):
    v = np.array(v, dtype=float)
    return tuple(v / np.linalg.norm(v))


KEY = norm((-0.62, 0.52, 0.60))

#            radius centre        tilt roll spin   air        exposure bump amb  rimp rims glow-w glow-s soft
LOOK = {
    "surya": (0.60, (0, 0), (8, -14, 20), "#ff9a30", (0.86, 0, 0, 1, 0, 0.1, 0, 0.0)),
    "chandra": (0.84, (0, 0), (6, -18, 28), "#b9cbff", (0.66, 0.95, 0.022, 3.4, 0.55, 0.050, 0.62, 0.03)),
    "mangala": (0.84, (0, 0), (18, -20, 4), "#ff8a55", (1.0, 1.1, 0.030, 3.0, 0.80, 0.050, 0.72, 0.04)),
    "budha": (0.84, (0, 0), (12, -14, 10), "#66f0b0", (0.98, 1.0, 0.030, 3.0, 0.62, 0.050, 0.70, 0.03)),
    "guru": (0.86, (0, 0), (3, -12, 4), "#ffd694", (0.60, 0, 0.026, 3.2, 0.50, 0.045, 0.62, 0.08)),
    "shukra": (0.84, (0, 0), (5, -16, 30), "#ffe0cc", (0.52, 0.9, 0.034, 2.4, 0.85, 0.070, 0.85, 0.12)),
    "shani": (0.455, (0, 0), (21, -20, 40), "#8fb0ff", (0.98, 0, 0.030, 3.0, 0.70, 0.060, 0.55, 0.06)),
    "rahu": (0.56, (0, 0), (10, -14, 0), "#c8a2ff", (1.0, 0, 0.70, 4.0, 0.10, 0.1, 0, 0.0)),
    "ketu": (0.40, (-0.36, -0.34), (14, -20, 0), "#7ff0e4", (1.0, 1.2, 0.060, 2.6, 0.80, 0.1, 0, 0.04)),
}


def over(top, under):
    return top + under * (1 - top[:, :, 3:4])


def graha(name, w, h, radius=None, cx=None, cy=None, spin=0.0, ss=2, light=KEY, glow=1.0, turned=None):
    """One graha with its light, placed in a picture w x h (positions in half-heights). Display colour times alpha."""
    kind = NAMES.index(name)
    r0, (x0, y0), (tilt, roll, spin0), air, p = LOOK[name]
    radius = r0 if radius is None else radius
    cx, cy = x0 if cx is None else cx, y0 if cy is None else cy
    p = (*p[:6], p[6] * glow, p[7])
    rot = turn(*(turned or (tilt, roll, spin0 + spin)))
    img = paint(kind, w, h, ss, radius, cx, cy, rot, light, tuple(lin(air)), p)
    if name == "surya":
        hue = np.array([lin("#ffb545"), lin("#ff5a12")])
        img = over(img, corona(w, h, radius, cx, cy, hue, 2.0, 0.66, 1.0, 0.0))
    elif name == "rahu":
        hue = np.array([lin("#fff0d8"), lin("#a884ff")])
        img = over(img, corona(w, h, radius, cx, cy, hue, 13.0, 0.78, 1.35, 0.0))
        img = over(corona(w, h, radius, cx, cy, hue * 0, 13.0, 0.78, 0.0, 1.0), img)
    elif name == "ketu":
        img = over(img, tail(w, h, radius, cx, cy, math.radians(43)))
    return img


def portrait(name, size, ss=3):
    return graha(name, size, size, ss=ss)


def to_image(img):
    """Straight alpha, 8 bits."""
    a = img[:, :, 3:4]
    rgb = np.where(a > 1e-4, img[:, :, :3] / np.maximum(a, 1e-4), 0)
    return Image.fromarray((np.clip(np.concatenate([rgb, a], 2), 0, 1) * 255 + 0.5).astype(np.uint8), "RGBA")


def save_textures(name, width, folder):
    kind = NAMES.index(name)
    col, nor = texture(kind, width, width // 2, 1.6 if BUMPY[kind] else 0.0)
    k = {"surya": 1.35, "rahu": 2.4}.get(name, 1.0)
    os.makedirs(folder, exist_ok=True)
    Image.fromarray((srgb(np.clip(col * k, 0, 1)) * 255 + 0.5).astype(np.uint8)).save(os.path.join(folder, f"{name}_color.png"))
    if BUMPY[kind]:
        Image.fromarray(((nor * 0.5 + 0.5) * 255 + 0.5).astype(np.uint8)).save(os.path.join(folder, f"{name}_normal.png"))


def main():
    what = sys.argv[1] if len(sys.argv) > 1 else "portraits"
    size = int(sys.argv[2]) if len(sys.argv) > 2 else 1024
    if what == "textures":
        folder = sys.argv[3]
        for name in (sys.argv[4].split(",") if len(sys.argv) > 4 else NAMES):
            save_textures(name, size, folder)
            print("texture", name, flush=True)
        return
    out = os.environ.get("ART_OUT", OUT)
    os.makedirs(out, exist_ok=True)
    for name in (sys.argv[3].split(",") if len(sys.argv) > 3 else NAMES):
        to_image(portrait(name, size)).save(os.path.join(out, f"{name}.webp"), quality=84, method=6, alpha_quality=90)
        print("portrait", name, flush=True)


if __name__ == "__main__":
    main()
