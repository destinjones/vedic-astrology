"""Make the small copies: medallions for lists, tables and timelines, and the wide pictures for cards and phones.

Run after the painters, with any Python that has Pillow: python small.py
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

os.makedirs(os.path.join(ART, "scenes", "small"), exist_ok=True)
files = [f for f in sorted(glob.glob(os.path.join(ART, "scenes", "*.webp"))) if os.path.basename(f) not in ("cover.webp", "paper.webp", "plate.webp", "birth.webp", "birth-tall.webp")]
for path in files:
    im = Image.open(path).convert("RGB")
    im.resize((800, round(im.height * 800 / im.width)), Image.LANCZOS).save(os.path.join(ART, "scenes", "small", os.path.basename(path)), quality=78, method=6)
print("scenes", len(files), "small copies")
