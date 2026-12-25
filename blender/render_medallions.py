"""Render the medallions: struck gold and enamel, one per sign and one per nakshatra.

    python render_medallions.py 640 64                   # size, samples
    python render_medallions.py 640 64 simha,rohini      # only these

A sign carries its glyph over the real stars of its constellation, on enamel in the colour of its
element. A nakshatra carries its traditional symbol, on enamel in the colour of the planet that rules it.
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "paint"))

import numpy as np  # noqa: E402

import coin  # noqa: E402
from common import (NAKSHATRAS, RASHIS, ROOT, add_camera, args, ensure_dir, render_webp, reset_scene, setup_cycles,
                    slug)  # noqa: E402
from gold import gem, gold_and_enamel, height_mesh, star_material, studio  # noqa: E402
from noise import lin  # noqa: E402
from shapes import load  # noqa: E402

GRID = 1000
ZODIAC = ["Ari", "Tau", "Gem", "Cnc", "Leo", "Vir", "Lib", "Sco", "Sgr", "Cap", "Aqr", "Psc"]
ELEMENTS = ["fire", "earth", "air", "water"]


def strike(steps, colours, seed, size, samples, path, stars=None, scale=2.95, weight=0.0):
    scene = reset_scene()
    setup_cycles(scene, size, size, samples=samples, transparent=True)
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "None"
    scene.cycles.max_bounces = 6
    add_camera(scene, (0, 0, 20), (0, 0, 0), ortho_scale=coin.SPAN)
    scene.camera.rotation_euler = (0, 0, 0)
    studio(scene)

    c, h, gold, rr, px = coin.blank(GRID)
    x, y = c.grid()
    studs = []
    if stars:
        segs, points = stars
        lines = np.zeros((GRID, GRID), np.uint8)
        for seg in segs:
            np.maximum(lines, c.stroke([seg], 0.032), out=lines)
        on = lines > 0
        h[on] = np.maximum(h[on], 0.03)
        gold[on] = np.maximum(gold[on], lines[on] / 255.0 * 0.85)
        studs = points
    coin.emboss(c, h, gold, px, steps, 0, 0, scale, 0.34, weight)
    h = coin.soften(h, 0.7)
    tint = np.clip(1 - (rr / 2.45) ** 1.25, 0, 1) ** 1.15
    tint[rr > 2.3] = 0.16
    pattern = coin.guilloche(rr, np.arctan2(y, x), seed)
    pattern[rr > 2.3] = 0
    obj = height_mesh(scene, "coin", h, coin.SPAN)
    edge, middle = (np.array(lin(v), np.float32) for v in colours)
    obj.data.materials.append(gold_and_enamel(np.clip(gold, 0, 1), pattern, edge + (middle - edge) * tint[..., None]))
    if studs:
        mat = star_material()
        for (sx, sy), mag in studs:
            # skip stars the glyph covers
            i, j = int((sx / coin.SPAN + 0.5) * GRID), int((0.5 - sy / coin.SPAN) * GRID)
            if h[j, i] < 0.10:
                gem(scene, sx, sy, 0.05, max(0.030, 0.080 - 0.011 * mag), mat)
    render_webp(scene, path, quality=82, contrast=1.28, saturation=1.12, size=512)


def main():
    argv = args()
    size = int(argv[0]) if argv else 640
    samples = int(argv[1]) if len(argv) > 1 else 64
    only = set(argv[2].split(",")) if len(argv) > 2 else None
    symbols = load()
    with open(os.path.join(ROOT, "packages", "sky", "src", "data", "stars.json"), encoding="utf-8") as fh:
        sky = json.load(fh)
    figures = {f["id"]: f for f in sky["constellations"]}
    r_out, n_out = ensure_dir("rashis"), ensure_dir("nakshatras")
    for i, (key, _name, _western, _glyph) in enumerate(RASHIS):
        if only and key not in only:
            continue
        lines = figures[ZODIAC[i]]["lines"]
        ends = {tuple(p) for seg in lines for p in seg}
        near = [(s[0], s[1], s[2]) for s in sky["stars"] if any(abs(s[0] - e[0]) < 0.25 and abs(s[1] - e[1]) < 0.25 for e in ends)]
        strike(symbols["signs"][i], coin.ELEMENT[ELEMENTS[i % 4]], i, size, samples, os.path.join(r_out, f"{key}.webp"),
               stars=coin.constellation(lines, near, 4.2), scale=3.25, weight=0.05)
    for i, name in enumerate(NAKSHATRAS):
        if only and slug(name) not in only:
            continue
        strike(symbols["nakshatras"][i], coin.LORD[i % 9], i, size, samples, os.path.join(n_out, f"{slug(name)}.webp"), scale=3.45)


main()
