"""Draw the site's icons from the zodiac wheel, with any Python that has Pillow: python icons.py

  apps/web/public/favicon.svg   the wheel redrawn with a few shapes, so it still reads at 16 px
  apps/web/public/icons/*.png   the real wheel (assets/3d/wheel/wheel-top.webp) on a night-blue tile
"""
import math
import os

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUBLIC = os.path.join(ROOT, "apps", "web", "public")


def favicon():
    def at(r, deg):
        a = math.radians(deg)
        return f"{32 + r * math.cos(a):.2f} {32 - r * math.sin(a):.2f}"

    def sector(i):
        # one twelfth of the ring, in the colour of its element: fire, earth, air, water
        a, b = i * 30, i * 30 + 30
        fill = ("#c8281f", "#128a43", "#3b50c4", "#0f8296")[i % 4]
        return f'<path d="M{at(28, a)}A28 28 0 0 0 {at(28, b)}L{at(16, b)}A16 16 0 0 1 {at(16, a)}z" fill="{fill}"/>'

    return f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
<linearGradient id="g" x1=".15" y1="0" x2=".85" y2="1"><stop stop-color="#ffe9ae"/><stop offset=".5" stop-color="#e8b65a"/><stop offset="1" stop-color="#a86f1c"/></linearGradient>
<circle cx="32" cy="32" r="32" fill="url(#g)"/>
{''.join(sector(i) for i in range(12))}
<path stroke="#f0c878" stroke-width="1.4" d="{''.join(f'M{at(16, i * 30)}L{at(28, i * 30)}' for i in range(12))}"/>
<circle cx="32" cy="32" r="16" fill="#120d38" stroke="#f0c878" stroke-width="2"/>
<g fill="#f0562f">{''.join(f'<ellipse cx="32" cy="23" rx="3.4" ry="6.4" transform="rotate({i * 45} 32 32)"/>' for i in range(8))}</g>
<circle cx="32" cy="32" r="5.6" fill="url(#g)"/>
</svg>
"""


def tile(px, share, radius):
    """A night-blue tile with the wheel on it. `share` is the wheel's part of the width."""
    y, x = np.mgrid[0:px, 0:px] / (px - 1)
    d = np.clip(np.hypot(x - 0.5, y - 0.38) / 0.8, 0, 1)
    stops = [(0, (58, 42, 134)), (0.62, (23, 16, 63)), (1, (11, 8, 38))]
    sky = np.stack([np.interp(d, [s for s, _ in stops], [c[k] for _, c in stops]) for k in range(3)], -1)
    im = Image.fromarray(sky.astype(np.uint8)).convert("RGBA")

    size = round(px * share)
    left = (px - size) // 2
    disc = Image.new("L", (px, px))
    ImageDraw.Draw(disc).ellipse((left, left, left + size, left + size), fill=255)
    for colour, blur, drop in (((240, 200, 120), 0.045, 0), ((0, 0, 8), 0.03, 0.02)):  # its glow, then its shadow
        soft = Image.new("L", (px, px))
        soft.paste(disc, (0, round(px * drop)))
        im.paste(colour, mask=soft.filter(ImageFilter.GaussianBlur(px * blur)).point(lambda v: v * 0.7))
    wheel = Image.open(os.path.join(ROOT, "assets", "3d", "wheel", "wheel-top.webp")).convert("RGBA")
    im.alpha_composite(wheel.resize((size, size), Image.LANCZOS), (left, left))

    # a palette is enough, at a fifth of the size; its last eight entries are the tile's edge, fading out round the corners
    fade = 8 if radius else 0
    im = im.convert("RGB").quantize(256 - fade, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.FLOYDSTEINBERG)
    if radius:
        corner = Image.new("L", (px * 4, px * 4))
        ImageDraw.Draw(corner).rounded_rectangle((0, 0, px * 4 - 1, px * 4 - 1), radius * px * 4, fill=255)
        solid = np.rint(np.asarray(corner.resize((px, px), Image.LANCZOS)) / 255 * fade).astype(int)
        index = np.where(solid < fade, 256 - fade + solid, np.asarray(im)).astype(np.uint8)
        palette = im.getpalette()[: 3 * (256 - fade)] + [int(v) for v in sky[px // 5, 0]] * fade
        im = Image.fromarray(index, "P")
        im.putpalette(palette)
        im.info["transparency"] = bytes([255] * (256 - fade) + [round(255 * k / fade) for k in range(fade)])
    return im


with open(os.path.join(PUBLIC, "favicon.svg"), "w") as f:
    f.write(favicon())
# a maskable icon keeps everything that matters inside the middle 80%, because phones cut it to their own shape
for name, px, share, radius in (("icon-192", 192, 0.9, 0.22), ("icon-512", 512, 0.9, 0.22), ("icon-maskable-512", 512, 0.76, 0), ("apple-touch-icon", 180, 0.88, 0)):
    path = os.path.join(PUBLIC, "icons", f"{name}.png")
    tile(px, share, radius).save(path, optimize=True)
    print(name, os.path.getsize(path))
