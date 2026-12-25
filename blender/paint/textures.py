"""What the 3D sky in the app is dressed in: skins for the nine grahas, the zodiac wheel's
colour, relief and gold, Shani's rings, and the painted night around it all.

    python textures.py            # everything, to assets/3d/textures/*.webp
    python textures.py planets guru,shani
    python textures.py wheel
    python textures.py sky
"""
import math
import os
import sys

import cv2
import numpy as np
from numba import njit, prange
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import cosmos  # noqa: E402
import planets  # noqa: E402
import wheel_map  # noqa: E402
from noise import J, fbm, film, gnoise, lin, ramp, ridged, smooth, srgb  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.environ.get("ART_OUT", os.path.join(HERE, "..", "..", "assets", "3d", "textures"))
SIGNS = ["Mesha", "Vrishabha", "Mithuna", "Karka", "Simha", "Kanya", "Tula", "Vrischika", "Dhanu", "Makara", "Kumbha", "Meena"]


def eight(a):
    return (np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)


def save(a, name, quality, **kw):
    Image.fromarray(a).save(os.path.join(OUT, f"{name}.webp"), quality=quality, method=6, **kw)
    print(name, os.path.getsize(os.path.join(OUT, f"{name}.webp")) // 1024, "KB", flush=True)


def planet(name, width=1536):
    kind = planets.NAMES.index(name)
    bumpy = planets.BUMPY[kind] and name != "shukra"
    col, _ = planets.texture(kind, width, width // 2, 0.0)
    gain = {"surya": 1.5, "rahu": 2.4, "guru": 0.92}.get(name, 1.0)
    save(eight(srgb(np.clip(col * gain, 0, 1))), name, 80)
    if bumpy:
        _, nor = planets.texture(kind, width // 2, width // 4, 1.8)
        save(eight(nor * 0.5 + 0.5), f"{name}-relief", 88)
    if name == "shani":
        rad = np.linspace(1.13, 2.30, 512)
        strip = np.zeros((4, 512, 4))
        for i, r in enumerate(rad):
            bright, solid = planets.ring_at(r)
            strip[:, i, :3] = srgb(np.clip(np.array(ramp((r - 1.13) / 1.17, planets.C_RING)) * bright * 1.1, 0, 1))
            strip[:, i, 3] = solid
        save(eight(strip), "shani-rings", 100, lossless=True, exact=True)


def wheel(n=2048):
    height, gold, enamel, pattern, rr = wheel_map.build(n, SIGNS)
    weave = (0.55 + 0.85 * pattern)[..., None]
    metal = np.array([0.98, 0.60, 0.17])
    col = enamel * 1.25 * weave * (1 - gold[..., None]) + metal * gold[..., None]
    save(eight(srgb(np.clip(col, 0, 1))), "wheel", 84)
    px = n / wheel_map.SPAN
    h = cv2.GaussianBlur((height + 0.012 * pattern * (1 - gold)).astype(np.float32), (0, 0), 0.8)
    gy, gx = np.gradient(h)
    nx, ny = -gx * px * 1.15, gy * px * 1.15
    k = 1 / np.sqrt(nx * nx + ny * ny + 1)
    edge = (rr <= 10.0)[..., None]
    nor = np.where(edge, np.stack([nx * k, ny * k, k], -1), [0, 0, 1])
    save(eight(nor * 0.5 + 0.5), "wheel-relief", 86)
    # red: how open a spot is to the sky; green: roughness; blue: metal. The packing three.js reads.
    low = np.maximum(height, -0.05).astype(np.float32)
    hollow = sum(np.clip(cv2.GaussianBlur(low, (0, 0), s * px) - low, 0, 1) for s in (0.05, 0.14))
    rough = 0.40 - 0.13 * gold + 0.10 * (1 - pattern) * (1 - gold)
    save(eight(np.stack([1 - np.clip(hollow * 6.5, 0, 0.8), rough, gold], -1)), "wheel-metal", 82)


@njit(parallel=True, **J)
def _sky(w, h, a, b, warm):
    """Gas on the inside of a sphere, so it has no seam: two families of colour and a band of light."""
    out = np.zeros((h, w, 3), dtype=np.float32)
    # the band's pole
    px, py, pz = 0.42, 0.34, 0.84
    for j in prange(h):
        lat = math.pi / 2 - (j + 0.5) * math.pi / h
        cl, sl = math.cos(lat), math.sin(lat)
        for i in range(w):
            lon = (i + 0.5) * 2 * math.pi / w
            x, y, z = cl * math.cos(lon), cl * math.sin(lon), sl
            q1 = fbm(x * 1.2 + 3.1, y * 1.2, z * 1.2, 6, 0.55)
            q2 = fbm(x * 1.2, y * 1.2 + 7.7, z * 1.2, 6, 0.55)
            q3 = fbm(x * 1.2, y * 1.2, z * 1.2 + 5.2, 6, 0.55)
            wx, wy, wz = x + 0.55 * q1, y + 0.55 * q2, z + 0.55 * q3
            f = 0.5 + 0.5 * fbm(wx * 2.0 + 1.7, wy * 2.0, wz * 2.0, 9, 0.60)
            puff = (1 - abs(gnoise(wx * 4.2, wy * 4.2, wz * 4.2 + 2))) * (1 - 0.6 * abs(gnoise(wx * 9.5, wy * 9.5, wz * 9.5)))
            fil = ridged(wx * 2.7, wy * 2.7 + 4, wz * 2.7, 8, 0.60)
            d = x * px + y * py + z * pz + 0.16 * q1
            band = math.exp(-(d / 0.26) ** 2)
            body = smooth(0.30, 0.95, f + 0.24 * band)
            hot = smooth(0.52, 1.02, f + 0.34 * band * puff)
            edge = smooth(0.52, 0.90, fil) * smooth(0.25, 0.75, f)
            lane = smooth(0.42, 0.80, fil * 0.65 + 0.5 * (0.5 - 0.5 * q2)) * (0.25 + 0.75 * band)
            shade = 1 - 0.80 * lane * smooth(0.95, 0.35, f)
            mix = smooth(-0.35, 0.35, fbm(x * 0.9 + 9, y * 0.9, z * 0.9 + 1, 3, 0.5) + 0.25 * x)
            for k in range(3):
                c0, c1, c2 = a[0, k] + (b[0, k] - a[0, k]) * mix, a[1, k] + (b[1, k] - a[1, k]) * mix, a[2, k] + (b[2, k] - a[2, k]) * mix
                v = c0 * (0.35 + 0.9 * f) + c1 * (0.85 * body * (0.35 + 0.65 * puff) + 0.16 * band)
                v += c2 * (0.42 * hot * puff + 0.18 * edge) + warm[k] * (0.16 * band * hot * puff + 0.05 * hot * edge)
                out[j, i, k] = v * shade
    return out


def sky(w=3072):
    pal = [np.array([lin(c) for c in p]) for p in (cosmos.VIOLET, cosmos.TEAL)]
    wide = _sky(w, w // 2, pal[0], pal[1], pal[0][3])
    a = srgb(film(wide * 0.62, 1.0)) + np.random.default_rng(5).normal(0, 0.0035, wide.shape[:2])[..., None]
    save(eight(a), "sky", 80)


def main():
    os.makedirs(OUT, exist_ok=True)
    what = sys.argv[1] if len(sys.argv) > 1 else "all"
    if what in ("all", "planets"):
        for name in (sys.argv[2].split(",") if len(sys.argv) > 2 else planets.NAMES):
            planet(name)
    if what in ("all", "wheel"):
        wheel()
    if what in ("all", "sky"):
        sky()


if __name__ == "__main__":
    main()
