"""Make the small copies of the medallions that lists, tables and timelines show, so a page of them loads quickly.

Run after render_medallions.py, with any Python that has Pillow: python small.py
"""
import glob
import os

from PIL import Image

ART = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "assets", "3d")
SIZE = 160

for kind in ("rashis", "nakshatras"):
    os.makedirs(os.path.join(ART, kind, "small"), exist_ok=True)
    files = sorted(glob.glob(os.path.join(ART, kind, "*.webp")))
    for path in files:
        out = os.path.join(ART, kind, "small", os.path.basename(path))
        Image.open(path).convert("RGBA").resize((SIZE, SIZE), Image.LANCZOS).save(out, quality=86, method=6)
    print(kind, len(files), "small copies")
