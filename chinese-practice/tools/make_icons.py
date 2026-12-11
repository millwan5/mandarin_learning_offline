#!/usr/bin/env python3
"""Generate the app icons in icons/ with the standard library only.
Draws the mascot from the shape list in mascot.js (the same list the app uses) on a
full-bleed cream square, kept inside the maskable safe zone.
Run from the chinese-practice folder:  python3 tools/make_icons.py"""
import json, math, os, re, struct, zlib

BG = (255, 243, 220)
ART_W, ART_H = 1312, 1199   # the drawing space used in mascot.js
SS = 3                      # supersampling for smooth edges

def load_shapes():
    text = open("mascot.js", encoding="utf-8").read()
    shapes = json.loads(text[text.index("= [") + 2:text.rindex("]") + 1])
    return [s for s in shapes if s.get("m", "happy") == "happy"]

def rgb(hex_colour):
    return bytes(int(hex_colour[i:i + 2], 16) for i in (1, 3, 5))

def flatten(d, steps=20):
    """Path data (absolute M, L, C, Q, Z only) -> list of point lists."""
    tok = re.findall(r"[MLCQZ]|-?\d+\.?\d*", d)
    out, cur, i = [], [], 0
    def nums(n):
        nonlocal i
        v = [float(x) for x in tok[i:i + n]]; i += n
        return v
    while i < len(tok):
        c = tok[i]; i += 1
        if c == "M":
            if cur: out.append(cur)
            cur = [tuple(nums(2))]
        elif c == "L":
            cur.append(tuple(nums(2)))
        elif c == "C":
            x0, y0 = cur[-1]; x1, y1, x2, y2, x3, y3 = nums(6)
            for k in range(1, steps + 1):
                t = k / steps; u = 1 - t
                cur.append((u**3 * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t**3 * x3,
                            u**3 * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t**3 * y3))
        elif c == "Q":
            x0, y0 = cur[-1]; x1, y1, x2, y2 = nums(4)
            for k in range(1, steps + 1):
                t = k / steps; u = 1 - t
                cur.append((u * u * x0 + 2 * u * t * x1 + t * t * x2, u * u * y0 + 2 * u * t * y1 + t * t * y2))
    if cur: out.append(cur)
    return out

def ellipse(x, y, rx, ry, rot=0, n=48):
    a = math.radians(rot)
    return [(x + rx * math.cos(t) * math.cos(a) - ry * math.sin(t) * math.sin(a),
             y + rx * math.cos(t) * math.sin(a) + ry * math.sin(t) * math.cos(a))
            for t in (2 * math.pi * k / n for k in range(n))]

def polygons(shape):
    if shape["t"] == "ellipse":
        return [ellipse(shape["x"], shape["y"], shape["rx"], shape["ry"], shape.get("r", 0))]
    if shape["t"] == "path":
        return flatten(shape["d"])
    polys, r = [], shape["w"] / 2          # stroke: a box per segment plus a disc per point
    for pts in flatten(shape["d"]):
        for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
            L = math.hypot(x1 - x0, y1 - y0) or 1
            nx, ny = -(y1 - y0) / L * r, (x1 - x0) / L * r
            polys.append([(x0 + nx, y0 + ny), (x1 + nx, y1 + ny), (x1 - nx, y1 - ny), (x0 - nx, y0 - ny)])
        polys += [ellipse(x, y, r, r, 0, 20) for x, y in pts]
    return polys

def fill(buf, W, pts, colour):
    """Scanline fill of one polygon into an RGB buffer of width and height W."""
    ys = [p[1] for p in pts]
    edges = list(zip(pts, pts[1:] + pts[:1]))
    for y in range(max(0, int(min(ys))), min(W, int(max(ys)) + 1)):
        yc = y + 0.5
        xs = sorted(x0 + (yc - y0) * (x1 - x0) / (y1 - y0)
                    for (x0, y0), (x1, y1) in edges if (y0 <= yc < y1) or (y1 <= yc < y0))
        for a, b in zip(xs[0::2], xs[1::2]):
            xa, xb = max(0, math.ceil(a - 0.5)), min(W - 1, math.floor(b - 0.5))
            if xb >= xa:
                buf[(y * W + xa) * 3:(y * W + xb + 1) * 3] = colour * (xb - xa + 1)

TOP, BOTTOM = (255, 247, 228), (255, 214, 150)       # background: cream fading to apricot
SHADOW = (240, 178, 110)
# the dark icon: the same cat on the app's dark page colour, a little warmer towards the bottom
DARK_TOP, DARK_BOTTOM, DARK_SHADOW = (34, 31, 28), (58, 41, 24), (24, 20, 16)

def make(size, shapes, span=0.84, dark=False):
    TOP, BOTTOM, SHADOW = (DARK_TOP, DARK_BOTTOM, DARK_SHADOW) if dark else (globals()["TOP"], globals()["BOTTOM"], globals()["SHADOW"])
    W = size * SS
    buf = bytearray()
    for y in range(W):                                # vertical gradient
        f = y / (W - 1)
        buf += bytes(round(a + (b - a) * f) for a, b in zip(TOP, BOTTOM)) * W
    k = span * W / ART_W                              # how much of the icon the mascot spans
    ox, oy = (W - ART_W * k) / 2, (W - ART_H * k) / 2
    ground = [(W / 2 + math.cos(a / 24 * math.pi) * W * span * 0.3, oy + ART_H * k * 0.985 + math.sin(a / 24 * math.pi) * W * span * 0.035) for a in range(48)]
    fill(buf, W, ground, SHADOW)                      # soft shadow under the feet
    for s in shapes:
        for poly in polygons(s):
            fill(buf, W, [(ox + x * k, oy + y * k) for x, y in poly], rgb(s["f"]))
    rows = []
    for y in range(size):                             # average each SS x SS block
        row = bytearray([0])
        lines = [buf[(y * SS + j) * W * 3:(y * SS + j + 1) * W * 3] for j in range(SS)]
        for x in range(size):
            for c in range(3):
                row.append(sum(sum(l[x * SS * 3 + c:(x + 1) * SS * 3:3]) for l in lines) // (SS * SS))
        rows.append(bytes(row))
    raw = b"".join(rows)

    def chunk(tag, data):
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)
    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 2, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b""))

if __name__ == "__main__":
    os.makedirs("icons", exist_ok=True)
    art = load_shapes()
    # "any" icons fill the square; the maskable one keeps the cat inside the safe circle
    for name, s, span in (("app-180", 180, 0.84), ("app-192", 192, 0.84), ("app-512", 512, 0.84), ("app-mask-512", 512, 0.62)):
        with open("icons/%s.png" % name, "wb") as f:
            f.write(make(s, art, span))
        print("wrote icons/%s.png" % name)
    # dark versions, used when the app is in dark mode at the moment it is added to the home screen
    for name, s in (("app-180-dark", 180), ("app-192-dark", 192)):
        with open("icons/%s.png" % name, "wb") as f:
            f.write(make(s, art, 0.84, True))
        print("wrote icons/%s.png" % name)
