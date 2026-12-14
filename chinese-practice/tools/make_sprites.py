#!/usr/bin/env python3
"""Cut the hand-supplied pose sheets in ../art into the sprite atlases in sprites/.
  cat.png     6 x 4 frames (throw, claw dash, beam, reactions), from art/cat-poses.png; the win frame is from cat-poses-2.png
  rivals.png  4 x 8 frames (one row per rival: stance, wind-up, heavy attack, hit), from art/rival-poses.png, all turned to face left
  fx.png      the effects sheet with its black background turned into transparency, same layout (6 x 5)
Character frames get a transparent background, are centred on their weight and stand on the bottom edge of their cell.
Prints the cell sizes and effect boxes that app.js needs. Needs: pip install pillow numpy scipy.
Run from the chinese-practice folder:  python3 tools/make_sprites.py"""
import json
import numpy as np
from PIL import Image
from scipy import ndimage as nd

ART, OUT, PAD = "../art/", "sprites/", 6

def cut_white(path, pockets):
    """RGBA array: the white background reached from the border becomes transparent, edges are unmixed from white."""
    a = np.asarray(Image.open(path).convert("RGB")).astype(np.float32)
    white = a.min(axis=2) >= 250
    lab, _ = nd.label(white)
    edge = np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))
    bg = np.isin(lab, edge[edge > 0])
    # pockets of the same pure white closed in by a leaf or an arm are background too
    pure, n = nd.label((a.min(axis=2) >= 253) & ~bg)
    if n and pockets:  # not for the rivals: the rabbit's belly is that white
        size = nd.sum(np.ones_like(pure), pure, range(1, n + 1))
        bg |= np.isin(pure, 1 + np.nonzero(size > 25)[0])
    fg = ~bg
    dist = nd.distance_transform_edt(fg)
    deep = dist >= 3
    far, idx = nd.distance_transform_edt(~deep, return_indices=True)
    F = a[idx[0], idx[1]]                       # the nearest colour well inside the shape
    rim = fg & (dist < 3) & (far <= 6)
    alpha = fg.astype(np.float32)
    den = np.maximum(254 - F.min(axis=2), 4)
    est = np.clip((254 - a.min(axis=2)) / den, 0, 1)
    alpha[rim] = np.maximum(est[rim], (dist[rim] >= 2).astype(np.float32))
    rgb = a.copy()
    rgb[rim] = F[rim]
    return np.dstack([rgb, alpha * 255]).astype(np.uint8), fg

def frames(path, cols, rows, pockets=True, flip=()):
    rgba, fg = cut_white(path, pockets)
    H, W = fg.shape
    lab, n = nd.label(fg)
    out = {}
    for i, sl in enumerate(nd.find_objects(lab), 1):
        m = lab[sl] == i
        if m.sum() < 40:
            continue
        cy, cx = nd.center_of_mass(m)
        key = (min(rows - 1, int((sl[0].start + cy) / (H / rows))), min(cols - 1, int((sl[1].start + cx) / (W / cols))))
        out.setdefault(key, []).append((m.sum(), sl, i))
    cells = {}
    for key, parts in out.items():
        ids = [p[2] for p in parts]
        y0 = min(p[1][0].start for p in parts); y1 = max(p[1][0].stop for p in parts)
        x0 = min(p[1][1].start for p in parts); x1 = max(p[1][1].stop for p in parts)
        m = np.isin(lab[y0:y1, x0:x1], ids)
        px = rgba[y0:y1, x0:x1].copy()
        px[~m, 3] = 0
        big = max(parts)[2]
        ys, xs = np.nonzero(lab[y0:y1, x0:x1] == big)
        cx = xs.mean()
        if key in flip:  # drawn facing the wrong way on the sheet
            px, cx = px[:, ::-1].copy(), px.shape[1] - cx
        cells[key] = (px, cx, ys.max() + 1)   # pixels, centre of weight (x), feet line (y) of the main shape
    return cells

def atlas(cells, cols, rows, name):
    half = max(max(c[1], c[0].shape[1] - c[1]) for c in cells.values())
    cw = int(2 * half) + 2 * PAD
    ch = max(c[2] for c in cells.values()) + 2 * PAD
    below = max(c[0].shape[0] - c[2] for c in cells.values())
    sheet = Image.new("RGBA", (cw * cols, (ch + below) * rows))
    for (r, c), (px, cx, feet) in cells.items():
        im = Image.fromarray(px, "RGBA")
        sheet.paste(im, (int(c * cw + cw / 2 - cx), r * (ch + below) + ch - PAD - feet))
    sheet = sheet.quantize(255, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE)
    sheet.save(OUT + name, optimize=True)
    print(name, "cell", cw, ch + below, "feet", PAD + below, "px above the cell's bottom edge")

def effects():
    a = np.asarray(Image.open(ART + "effects.png").convert("RGB")).astype(np.float32)
    H, W = a.shape[:2]
    lum = a.max(axis=2)
    # solid drawings keep their dark parts; glows fade out with their brightness
    glow = np.zeros((H, W), bool)
    ch, cw = H / 5, W / 6
    for r, c in [(1, 2), (1, 4), (1, 5)] + [(2, k) for k in range(6)] + [(3, k) for k in range(6)] + [(4, 4), (4, 5)]:
        glow[int(r * ch):int((r + 1) * ch), int(c * cw):int((c + 1) * cw)] = True
    T = np.where(glow, 150.0, 44.0)
    dark = lum < T
    lab, _ = nd.label(dark)
    edge = np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))
    bg = np.isin(lab, edge[edge > 0])
    alpha = np.where(bg | glow, np.clip(lum / T, 0, 1), np.clip(lum / 30, 0, 1))  # black closed in by a ring or a swirl goes too
    alpha[lum < 10] = 0
    bg = alpha < 1
    rgb = np.where(bg[..., None], np.clip(a / np.maximum(alpha, 0.05)[..., None], 0, 255), a)
    img = Image.fromarray(np.dstack([rgb, alpha * 255]).astype(np.uint8), "RGBA")
    img.quantize(255, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE).save(OUT + "fx.png", optimize=True)
    boxes = {}
    solid = alpha > 0.25
    for r in range(5):
        for c in range(6):
            m = solid[int(r * ch):int((r + 1) * ch), int(c * cw):int((c + 1) * cw)]
            ys, xs = np.nonzero(m)
            boxes["%d%d" % (r, c)] = [int(c * cw) + int(xs.min()) - 3, int(r * ch) + int(ys.min()) - 3, int(xs.max() - xs.min()) + 7, int(ys.max() - ys.min()) + 7]
    print("fx.png boxes", json.dumps(boxes))

cat = frames(ART + "cat-poses.png", 6, 4)
cat[(3, 5)] = frames(ART + "cat-poses-2.png", 6, 4)[(3, 5)]   # the happier win pose
atlas(cat, 6, 4, "cat.png")
# every rival must face left. On the sheet the horse, tiger, eagle and dragon face right in all four frames,
# the rabbit in its wind-up and kick, the monkey in its stance and wind-up.
RIGHT = {(2, 1), (2, 2), (3, 0), (3, 1)} | {(r, c) for r in (4, 5, 6, 7) for c in range(4)}
atlas(frames(ART + "rival-poses.png", 4, 8, pockets=False, flip=RIGHT), 4, 8, "rivals.png")
effects()
