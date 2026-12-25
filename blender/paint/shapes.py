"""Turns the drawings in assets/symbols*.json into masks and raised relief.

Each drawing is a list of steps in a 100 x 100 box, y down, like an SVG icon:
  ["f", path]          fill a shape
  ["s", path, width]   draw a line with round ends
  ["x", path]          cut a shape out
  ["c", path, width]   engrave a line
  ["m", steps]         the same steps, and again mirrored left to right
"""
import json
import math
import os
import re

import cv2
import numpy as np
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
SYMBOLS = [os.path.join(HERE, "..", "..", "assets", f) for f in ("symbols.json", "symbols-nakshatras.json")]
TOKEN = re.compile(r"[MmLlHhVvCcSsQqTtAaZz]|-?(?:\d*\.\d+|\d+)(?:e-?\d+)?")


def load():
    out = {}
    for path in SYMBOLS:
        with open(path, encoding="utf-8") as fh:
            out.update(json.load(fh))
    return out


def _arc(x0, y0, rx, ry, phi, large, sweep, x1, y1, n=48):
    if (x0, y0) == (x1, y1):
        return []
    phi = math.radians(phi)
    c, s = math.cos(phi), math.sin(phi)
    dx, dy = (x0 - x1) / 2, (y0 - y1) / 2
    xp, yp = c * dx + s * dy, -s * dx + c * dy
    k = xp * xp / (rx * rx) + yp * yp / (ry * ry)
    if k > 1:
        rx, ry = rx * math.sqrt(k), ry * math.sqrt(k)
    q = max(0.0, (rx * rx * ry * ry - rx * rx * yp * yp - ry * ry * xp * xp) / (rx * rx * yp * yp + ry * ry * xp * xp))
    q = math.sqrt(q) * (-1 if large == sweep else 1)
    cxp, cyp = q * rx * yp / ry, -q * ry * xp / rx
    cx, cy = c * cxp - s * cyp + (x0 + x1) / 2, s * cxp + c * cyp + (y0 + y1) / 2
    a0 = math.atan2((yp - cyp) / ry, (xp - cxp) / rx)
    a1 = math.atan2((-yp - cyp) / ry, (-xp - cxp) / rx)
    d = a1 - a0
    if sweep and d < 0:
        d += 2 * math.pi
    if not sweep and d > 0:
        d -= 2 * math.pi
    out = []
    for i in range(1, n + 1):
        a = a0 + d * i / n
        px, py = rx * math.cos(a), ry * math.sin(a)
        out.append((c * px - s * py + cx, s * px + c * py + cy))
    return out


def polylines(d, n=28):
    """An SVG path as lists of points."""
    t = TOKEN.findall(d)
    i, cmd = 0, "M"
    x = y = sx = sy = 0.0
    last = None
    subs, cur = [], []

    def num():
        nonlocal i
        v = float(t[i])
        i += 1
        return v

    while i < len(t):
        if re.match(r"[A-Za-z]", t[i]):
            cmd = t[i]
            i += 1
        up, rel = cmd.upper(), cmd.islower()
        ox, oy = (x, y) if rel else (0.0, 0.0)
        if up == "Z":
            if cur:
                cur.append((sx, sy))
                subs.append(cur)
            cur, x, y, last = [], sx, sy, None
            continue
        if up == "M":
            if cur:
                subs.append(cur)
            x, y = ox + num(), oy + num()
            sx, sy, cur, last = x, y, [(x, y)], None
            cmd = "l" if rel else "L"
            continue
        if not cur:
            cur = [(x, y)]
        if up == "L":
            x, y, last = ox + num(), oy + num(), None
            cur.append((x, y))
        elif up == "H":
            x, last = ox + num(), None
            cur.append((x, y))
        elif up == "V":
            y, last = oy + num(), None
            cur.append((x, y))
        elif up in "CS":
            if up == "C":
                x1, y1 = ox + num(), oy + num()
            else:
                x1, y1 = (2 * x - last[0], 2 * y - last[1]) if last else (x, y)
            x2, y2, x3, y3 = ox + num(), oy + num(), ox + num(), oy + num()
            for k in range(1, n + 1):
                u = k / n
                v = 1 - u
                cur.append((v ** 3 * x + 3 * v * v * u * x1 + 3 * v * u * u * x2 + u ** 3 * x3,
                            v ** 3 * y + 3 * v * v * u * y1 + 3 * v * u * u * y2 + u ** 3 * y3))
            x, y, last = x3, y3, (x2, y2)
        elif up in "QT":
            if up == "Q":
                x1, y1 = ox + num(), oy + num()
            else:
                x1, y1 = (2 * x - last[0], 2 * y - last[1]) if last else (x, y)
            x2, y2 = ox + num(), oy + num()
            for k in range(1, n + 1):
                u = k / n
                v = 1 - u
                cur.append((v * v * x + 2 * v * u * x1 + u * u * x2, v * v * y + 2 * v * u * y1 + u * u * y2))
            x, y, last = x2, y2, (x1, y1)
        elif up == "A":
            rx, ry, phi, large, sweep = num(), num(), num(), num() != 0, num() != 0
            nx, ny = ox + num(), oy + num()
            cur += _arc(x, y, rx, ry, phi, large, sweep, nx, ny)
            x, y, last = nx, ny, None
    if cur:
        subs.append(cur)
    return subs


class Canvas:
    """A square picture n pixels wide covering `span` units, centred on (0, 0) with y up."""

    def __init__(self, n, span):
        self.n, self.span = n, span

    def px(self, pts):
        k = self.n / self.span
        return np.array([[self.n / 2 + x * k, self.n / 2 - y * k] for x, y in pts], dtype=np.float64)

    def fill(self, polys):
        m = np.zeros((self.n, self.n), np.uint8)
        cv2.fillPoly(m, [np.round(self.px(p) * 16).astype(np.int32) for p in polys], 255, cv2.LINE_AA, 4)
        return m

    def stroke(self, polys, width):
        """Lines with round joins and ends. `width` may be a pair: it then tapers from one to the other."""
        m = np.zeros((self.n, self.n), np.uint8)
        k = self.n / self.span
        for p in polys:
            q = self.px(p)
            w0, w1 = width if isinstance(width, (list, tuple)) else (width, width)
            for i, a in enumerate(q):
                f = i / max(1, len(q) - 1)
                r = (w0 + (w1 - w0) * f) * k / 2
                cv2.circle(m, tuple(np.round(a * 16).astype(int)), int(round(r * 16)), 255, -1, cv2.LINE_AA, 4)
                if i:
                    d = a - q[i - 1]
                    ln = math.hypot(*d)
                    if ln > 0.5:
                        g = (i - 1) / max(1, len(q) - 1)
                        r0 = (w0 + (w1 - w0) * g) * k / 2
                        nrm = np.array([-d[1], d[0]]) / ln
                        quad = np.array([q[i - 1] + nrm * r0, a + nrm * r, a - nrm * r, q[i - 1] - nrm * r0])
                        cv2.fillPoly(m, [np.round(quad * 16).astype(np.int32)], 255, cv2.LINE_AA, 4)
        return m

    def grid(self):
        c = (np.arange(self.n) + 0.5) / self.n * self.span - self.span / 2
        return np.meshgrid(c, -c)


def place(polys, cx, cy, size, mirror=False, turn=0.0):
    """From the 100-unit box to canvas units: centred on (cx, cy), `size` units across."""
    k = size / 100
    c, s = math.cos(turn), math.sin(turn)
    out = []
    for p in polys:
        q = []
        for x, y in p:
            x, y = ((100 - x if mirror else x) - 50) * k, (50 - y) * k
            q.append((cx + c * x - s * y, cy + s * x + c * y))
        out.append(q)
    return out


def draw(canvas, steps, cx=0.0, cy=0.0, size=1.0, mirror=False, turn=0.0):
    """Mask of the drawing, and a separate mask of its engraved lines."""
    body = np.zeros((canvas.n, canvas.n), np.uint8)
    lines = np.zeros_like(body)
    k = size / 100

    def run(items, flip):
        nonlocal body, lines
        for step in items:
            op = step[0]
            if op == "m":
                run(step[1], flip)
                run(step[1], not flip)
                continue
            polys = place(polylines(step[1]), cx, cy, size, flip, turn)
            if op == "f":
                body = np.maximum(body, canvas.fill(polys))
            elif op == "x":
                body = np.minimum(body, 255 - canvas.fill(polys))
            else:
                w = step[2]
                w = [v * k for v in w] if isinstance(w, list) else w * k
                m = canvas.stroke(polys, w)
                if op == "s":
                    body = np.maximum(body, m)
                else:
                    lines = np.maximum(lines, m)

    run(steps, mirror)
    return body, lines


def bevel(mask, width, px, power=0.5):
    """Raised form of a mask: 0 at its outline, 1 from `width` pixels in. power < 1 is rounded, 1 is a chisel."""
    d = ndimage.distance_transform_edt(mask > 127)
    # half a pixel of softness from the antialiased outline
    d = np.maximum(d - 1 + mask / 255.0, 0) * (mask > 0)
    t = np.clip(d / (width * px), 0, 1)
    if power == 1:
        return t.astype(np.float32)
    return np.sqrt(1 - (1 - t) ** 2).astype(np.float32) if power == 0.5 else (t ** power).astype(np.float32)
