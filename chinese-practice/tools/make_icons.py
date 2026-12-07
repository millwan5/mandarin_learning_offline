#!/usr/bin/env python3
"""Generate icons/icon-192.png and icons/icon-512.png with the standard library only.
Design: full-bleed red square (maskable-safe) with a white speech bubble and three dots.
Run from the chinese-practice folder:  python3 tools/make_icons.py"""
import os, struct, zlib

RED = (179, 38, 30)
WHITE = (255, 255, 255)

def make(size):
    ss = 4  # supersampling for smooth edges
    S = size * ss
    cx, cy, r = S * 0.5, S * 0.46, S * 0.27       # bubble (inside 80% maskable safe zone)
    tail = [(S * 0.36, S * 0.64), (S * 0.30, S * 0.80), (S * 0.50, S * 0.70)]
    dots = [(S * (0.5 + dx), S * 0.46) for dx in (-0.11, 0, 0.11)]
    dr = S * 0.035

    def in_tri(px, py, a, b, c):
        def s(p1, p2, p3):
            return (p1[0] - p3[0]) * (p2[1] - p3[1]) - (p2[0] - p3[0]) * (p1[1] - p3[1])
        d1, d2, d3 = s((px, py), a, b), s((px, py), b, c), s((px, py), c, a)
        return not ((d1 < 0 or d2 < 0 or d3 < 0) and (d1 > 0 or d2 > 0 or d3 > 0))

    rows = []
    for y in range(size):
        row = bytearray([0])
        for x in range(size):
            white = 0
            for sy in range(ss):
                for sx in range(ss):
                    px, py = x * ss + sx + 0.5, y * ss + sy + 0.5
                    inside = ((px - cx) ** 2 + (py - cy) ** 2 <= r * r) or in_tri(px, py, *tail)
                    if inside and any((px - dx) ** 2 + (py - dy) ** 2 <= dr * dr for dx, dy in dots):
                        inside = False
                    white += inside
            t = white / (ss * ss)
            row += bytes(round(RED[i] * (1 - t) + WHITE[i] * t) for i in range(3))
        rows.append(bytes(row))
    raw = b"".join(rows)

    def chunk(tag, data):
        c = struct.pack(">I", len(data)) + tag + data
        return c + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 2, 0, 0, 0))
    png += chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b"")
    return png

here = os.path.dirname(os.path.abspath(__file__))
out = os.path.join(here, "..", "icons")
os.makedirs(out, exist_ok=True)
for s in (192, 512):
    with open(os.path.join(out, f"icon-{s}.png"), "wb") as f:
        f.write(make(s))
    print("wrote", f"icons/icon-{s}.png")
