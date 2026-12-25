"""Height, gold and enamel maps for the zodiac wheel. Geometry is documented in assets/3d/manifest.json.

0 deg sidereal Aries is on +X and longitude runs counterclockwise, so every division is exact:
rashi 30 deg, nakshatra 13 deg 20', pada 3 deg 20'.
"""
import math
import os

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage

import coin
from noise import lin
from shapes import Canvas, bevel, draw, load

SPAN = 20.4
CORE, TRACK_IN, TRACK_OUT = 3.05, 3.19, 4.15
RASHI_IN, RASHI_OUT, NAK_IN, NAK_OUT, PADA_OUT, RIM = 4.25, 6.75, 6.95, 9.35, 9.75, 10.0
FONT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "apps", "web", "src", "report", "fonts", "cormorant-600.ttf")
ELEMENTS = ["fire", "earth", "air", "water"]


def mixed(edge, middle, t):
    a, b = np.array(lin(edge)), np.array(lin(middle))
    return a + (b - a) * t[..., None]


def build(n, names):
    """names: 12 sign names set small under their glyphs. Returns height, gold mask, enamel colour, pattern."""
    c = Canvas(n, SPAN)
    x, y = c.grid()
    rr = np.hypot(x, y).astype(np.float32)
    ang = np.arctan2(y, x).astype(np.float32)
    deg = np.degrees(ang) % 360
    px = n / SPAN
    h = np.full((n, n), -0.6, np.float32)
    h[rr <= RIM] = 0.0
    gold = np.zeros((n, n), np.float32)
    colour = np.zeros((n, n, 3), np.float32)
    colour[:] = lin("#05061c")
    pattern = np.zeros((n, n), np.float32)
    sym = load()

    def raise_(shape, height, base=0.0, where=None):
        on = shape > 0
        if where is not None:
            on &= where
        h[on] = np.maximum(h[on], base + height * shape[on])
        gold[on] = 1.0

    def stamp(steps, cx, cy, size, height, weight=0.0, turn=0.0):
        body, lines = draw(c, steps, cx, cy, size, False, turn)
        if weight:
            k = max(1, int(round(weight * px)))
            body = cv2.dilate(body, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * k + 1, 2 * k + 1)))
        facets = np.minimum(body, 255 - lines)
        form = 0.58 * bevel(facets, 0.075, px) + 0.42 * bevel(facets, 0.30, px)
        on = body > 0
        h[on] = np.maximum(h[on], 0.05 + height * form[on])
        gold[on] = np.maximum(gold[on], body[on] / 255.0)

    # --- enamel fields
    in_rashi = (rr >= RASHI_IN) & (rr <= RASHI_OUT)
    in_nak = (rr >= NAK_IN) & (rr <= NAK_OUT)
    t_r = np.clip((rr - RASHI_IN) / (RASHI_OUT - RASHI_IN), 0, 1)
    for i in range(12):
        m = in_rashi & (deg >= i * 30) & (deg < (i + 1) * 30)
        off = np.abs(deg - (i * 30 + 15)) / 15
        glow = np.clip(1.05 - np.hypot(off * 0.92, (t_r - 0.46) * 1.9), 0, 1) ** 1.2
        colour[m] = mixed(*coin.ELEMENT[ELEMENTS[i % 4]], glow[m])
    t_n = np.clip((rr - NAK_IN) / (NAK_OUT - NAK_IN), 0, 1)
    span = 360 / 27
    for i in range(27):
        m = in_nak & (deg >= i * span) & (deg < (i + 1) * span)
        off = np.abs(deg - (i + 0.5) * span) / (span / 2)
        glow = np.clip(1.05 - np.hypot(off * 0.85, (t_n - 0.5) * 1.8), 0, 1) ** 1.2
        colour[m] = mixed("#07051c", "#3a2a86" if i % 2 else "#5a2a7e", glow[m])
    track = (rr > TRACK_IN) & (rr < TRACK_OUT)
    colour[track] = mixed("#04072a", "#0e1766", np.clip(1 - np.abs(rr[track] - 3.67) / 0.62, 0, 1) ** 1.3)
    colour[rr < CORE] = mixed("#2a0208", "#d8341c", np.clip(1 - rr[rr < CORE] / CORE, 0, 1) ** 0.8)
    # engine-turned rays: long waves for the signs, a finer weave for the stars
    rays = np.abs(np.sin(ang * 90 + np.sin(rr * 5.2) * 1.5))
    weave = np.minimum(np.abs(np.sin(ang * 162 + rr * 7.5)), np.abs(np.sin(ang * 162 - rr * 7.5)))
    pattern[in_rashi] = np.minimum(rays, np.abs(np.sin(ang * 90 - np.sin(rr * 5.2) * 1.5)))[in_rashi]
    pattern[in_nak] = weave[in_nak]
    pattern[rr < CORE] = np.abs(np.sin(ang * 36 + np.sin(rr * 6) * 1.2))[rr < CORE]

    # --- gold hoops
    raise_(coin.ring(rr, PADA_OUT - 0.02, RIM, px), 0.20, 0.12)
    raise_(coin.ring(rr, NAK_OUT - 0.015, NAK_OUT + 0.09, px), 0.13, 0.08)
    raise_(coin.ring(rr, RASHI_OUT - 0.01, NAK_IN + 0.01, px), 0.20, 0.10)
    raise_(coin.ring(rr, TRACK_OUT, RASHI_IN + 0.02, px), 0.15, 0.09)
    raise_(coin.ring(rr, CORE - 0.02, TRACK_IN, px), 0.17, 0.10)

    # --- dividers
    def bars(step, r0, r1, width, height, skip=0):
        a = (deg / step - np.round(deg / step)) * step
        d = np.abs(np.radians(a)) * rr
        t = np.clip(1 - d / (width / 2), 0, 1)
        shape = np.sqrt(1 - (1 - t) ** 2)
        on = (rr > r0) & (rr < r1)
        if skip:
            on &= (np.round(deg / step).astype(int) % skip) != 0
        raise_(shape, height, 0.06, on)

    bars(30.0, RASHI_IN, RASHI_OUT, 0.13, 0.17)
    bars(span, NAK_IN, NAK_OUT, 0.095, 0.14)

    # --- 108 pada beads between two hoops, with a larger one at each nakshatra
    band = (rr > NAK_OUT + 0.09) & (rr < PADA_OUT)
    gold[band] = 1.0
    h[band] = np.maximum(h[band], 0.03)
    step = math.radians(360 / 108)
    a = ang - step / 2
    da = (a / step - np.round(a / step)) * step
    d = np.hypot(rr - 9.595, da * 9.595)
    raise_(np.sqrt(np.clip(1 - (d / 0.095) ** 2, 0, 1)), 0.11, 0.06)
    big = math.radians(span)
    da = (ang / big - np.round(ang / big)) * big
    d = np.hypot(rr - 9.595, da * 9.595)
    raise_(np.sqrt(np.clip(1 - (d / 0.150) ** 2, 0, 1)), 0.18, 0.08)

    # --- degree scale round the graha track
    a = deg - np.round(deg)
    d = np.abs(np.radians(a)) * rr
    five = np.round(deg).astype(int) % 5 == 0
    tick = (d < 0.012) & (rr < TRACK_OUT) & (rr > np.where(five, TRACK_OUT - 0.24, TRACK_OUT - 0.11))
    h[tick] = np.maximum(h[tick], 0.05)
    gold[tick] = 1.0

    # --- signs, set upright towards the rim
    for i in range(12):
        mid = math.radians(i * 30 + 15)
        r = 5.80
        turn = mid - math.pi / 2
        stamp(sym["signs"][i], r * math.cos(mid), r * math.sin(mid), 1.62, 0.25, 0.032, turn)
    # --- nakshatra symbols
    for i in range(27):
        mid = math.radians((i + 0.5) * span)
        r = 8.15
        stamp(sym["nakshatras"][i], r * math.cos(mid), r * math.sin(mid), 1.52, 0.18, 0.006, mid - math.pi / 2)

    # --- names under the glyphs, bending with the ring
    letters = np.zeros((n, n), np.uint8)
    font = ImageFont.truetype(FONT, 160)
    for i, name in enumerate(names):
        mid = math.radians(i * 30 + 15)
        gap = 18
        widths = [font.getlength(ch) for ch in name.upper()]
        total = sum(widths) + gap * (len(name) - 1)
        k = min(0.42 / 160, 2.02 / total)
        r = 4.64
        pos = -total / 2
        for ch, w in zip(name.upper(), widths):
            centre = (pos + w / 2) * k
            a = mid - centre / r
            box = Image.new("L", (int(w) + 60, 240), 0)
            ImageDraw.Draw(box).text((30, 190), ch, font=font, fill=255, anchor="ls")
            g = np.asarray(box)
            s = k * px
            rot = a - math.pi / 2
            co, si = math.cos(rot), math.sin(rot)
            ox, oy = n / 2 + r * math.cos(a) * px, n / 2 - r * math.sin(a) * px
            gx, gy = 30 + w / 2, 190 - 52
            m = np.array([[co * s, si * s, ox - (co * gx + si * gy) * s], [-si * s, co * s, oy - (-si * gx + co * gy) * s]])
            np.maximum(letters, cv2.warpAffine(g, m, (n, n), flags=cv2.INTER_AREA), out=letters)
            pos += w + gap
    on = letters > 0
    h[on] = np.maximum(h[on], 0.05 + 0.05 * bevel(letters, 0.03, px)[on])
    gold[on] = np.maximum(gold[on], letters[on] / 255.0)

    # --- the hub: two rings of lotus petals around a domed sun
    for count, r0, r1, turn, height in ((24, 1.95, 2.98, 0.0, 0.10), (12, 1.05, 2.42, math.pi / 12, 0.17)):
        solid, inner = coin.petals(c, count, r0, r1, turn)
        b, i_ = bevel(solid, 0.07, px), bevel(inner, 0.06, px)
        on = b > 0
        m = b * (1 - 0.8 * i_)
        h[on] = np.maximum(h[on], (0.04 if count == 24 else 0.10) + height * m[on])
        gold[on] = 1.0
        sunk = on & (inner > 127)
        gold[sunk] = 0.0
        colour[sunk] = lin("#7a0a14") if count == 24 else lin("#e8541c")
        pattern[sunk] = 0
    dome = np.sqrt(np.clip(1 - (rr / 1.12) ** 2, 0, 1))
    raise_(dome, 0.42, 0.10)
    a = ang / (2 * math.pi / 32)
    groove = np.abs(a - np.round(a)) * (2 * math.pi / 32) * rr
    cut = (rr > 0.42) & (rr < 1.05) & (groove < 0.028)
    h[cut] -= 0.05
    raise_(coin.ring(rr, 0.98, 1.14, px), 0.12, 0.18)
    h = ndimage.gaussian_filter(h, 0.6)
    return h, np.clip(gold, 0, 1), colour, pattern, rr
