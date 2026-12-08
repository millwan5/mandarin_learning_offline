#!/usr/bin/env python3
"""Generate icons/icon-192.png and icons/icon-512.png with the standard library only.
Design: the app mascot (a little mandarin orange) on a full-bleed cream square (maskable-safe).
Run from the chinese-practice folder:  python3 tools/make_icons.py"""
import math, os, struct, zlib

BG = (255, 243, 220)
BODY = [(0, (255, 209, 102)), (0.38, (255, 166, 43)), (0.8, (245, 138, 18)), (1, (224, 112, 10))]  # light to dark
LEAF_A, LEAF_B, STEM, INK, WHITE, BLUSH = (139, 224, 143), (47, 163, 90), (138, 90, 43), (58, 31, 12), (255, 255, 255), (255, 90, 77)

def unit(u, v, cx, cy, rx, ry, deg=0):
    """0 at the centre of an ellipse, 1 on its edge."""
    a = math.radians(deg)
    x, y = u - cx, v - cy
    x, y = x * math.cos(a) + y * math.sin(a), -x * math.sin(a) + y * math.cos(a)
    return math.hypot(x / rx, y / ry)

def curve(p0, p1, p2, n=16):  # quadratic bezier as points
    return [((1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * p1[0] + t * t * p2[0],
             (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * p1[1] + t * t * p2[1]) for t in (i / n for i in range(n + 1))]

def near(u, v, pts, r):
    return any((u - x) ** 2 + (v - y) ** 2 <= r * r for x, y in pts)

MOUTH = curve((55, 77.5), (60, 83), (65, 77.5))
STALK = curve((59, 27), (58, 22), (60, 17))
# leaf = the lens where two circles overlap, from the stalk (60, 24) out to (91, 11)
(ax, ay), (bx, by), sag = (60, 24), (91, 11), 9
L = math.hypot(bx - ax, by - ay)
R = (L * L / 4 + sag * sag) / (2 * sag)
mx, my, nx, ny = (ax + bx) / 2, (ay + by) / 2, -(by - ay) / L, (bx - ax) / L
C1, C2 = (mx + nx * (R - sag), my + ny * (R - sag)), (mx - nx * (R - sag), my - ny * (R - sag))

def mix(a, b, t):
    t = max(0, min(1, t))
    return tuple(a[i] + (b[i] - a[i]) * t for i in range(3))

def ramp(stops, t):
    for (t0, c0), (t1, c1) in zip(stops, stops[1:]):
        if t <= t1:
            return mix(c0, c1, (t - t0) / (t1 - t0))
    return stops[-1][1]

def colour(u, v):
    """Colour at a point in the mascot's 120 x 120 drawing space."""
    c = BG
    if near(u, v, STALK, 2.3): c = STEM
    if (u - C1[0]) ** 2 + (v - C1[1]) ** 2 <= R * R and (u - C2[0]) ** 2 + (v - C2[1]) ** 2 <= R * R:
        c = mix(LEAF_A, LEAF_B, (u - 60) / 31 * 0.5 + (v - 5) / 24 * 0.5)
    if unit(u, v, 60, 67, 47, 42) <= 1:
        c = ramp(BODY, math.hypot(u - 47, v - 47) / 72)                              # soft round shading
        c = mix(c, WHITE, 0.75 * (1 - unit(u, v, 38, 43, 17, 10, -28)))              # gloss
        for bx_ in (27, 93): c = mix(c, BLUSH, 0.6 * (1 - unit(u, v, bx_, 81, 10, 7)))  # blush
        for ex in (41, 79):
            if unit(u, v, ex, 69, 7, 8.6) <= 1: c = INK
            if unit(u, v, ex - 2.6, 65.4, 2.9, 2.9) <= 1 or unit(u, v, ex + 2.6, 72.6, 1.3, 1.3) <= 1: c = WHITE
        if near(u, v, MOUTH, 1.5): c = INK
    return c

def make(size):
    ss = 3                       # supersampling for smooth edges
    scale = 120 / (size * 0.66)  # mascot fills the middle two thirds (inside the maskable safe zone)
    off = (size - size * 0.66) / 2
    rows = []
    for y in range(size):
        row = bytearray([0])
        for x in range(size):
            r = g = b = 0
            for sy in range(ss):
                for sx in range(ss):
                    u = (x + (sx + 0.5) / ss - off) * scale
                    v = (y + (sy + 0.5) / ss - off) * scale + 4
                    c = colour(u, v) if 10 < u < 110 and 2 < v < 112 else BG
                    r += c[0]; g += c[1]; b += c[2]
            n = ss * ss
            row += bytes((round(r / n), round(g / n), round(b / n)))
        rows.append(bytes(row))
    raw = b"".join(rows)

    def chunk(tag, data):
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)
    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 2, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b""))

if __name__ == "__main__":
    os.makedirs("icons", exist_ok=True)
    for s in (192, 512):
        with open("icons/icon-%d.png" % s, "wb") as f:
            f.write(make(s))
        print("wrote icons/icon-%d.png" % s)
