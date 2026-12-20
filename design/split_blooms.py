"""Move the leaves and stems out of the flower layers and back onto the branch.

Each watercolor spray is two images: the branch (<name>.webp) and its flowers
(<name>-bloom<N>.webp), which watercolor.js grows from a small bud. The flower
images were cut as soft-edged boxes, so they also carried the leaves and twigs
around the flower, and the branch image had a matching soft hole. While a
flower is still a bud, that hole showed as a pale, blurry patch.

This keeps the geometry exactly as it is. It first adds the two layers back
into the whole painting. For each flower it finds the leaf and stem pixels that
continue out of the flower's box (stamens and petal veins inside the flower stay
with it) and keeps them on the branch, so the branch is whole while the flower
is a bud. The flower layer then gets exactly what is needed on top of the
branch to give back the painting, so the open flower shows no seam.

Run it on the original cut (the output of design/cut.py), not on its own output.

Usage: python3 -I design/split_blooms.py IMG_DIR OUT_DIR NAME x,y,w,h [x,y,w,h ...]
  the boxes are the bloom fractions from SPRAYS in static/js/watercolor.js
"""
import ast
import os
import sys
import cv2
import numpy as np
from PIL import Image
from scipy import ndimage

img_dir, out_dir, name = sys.argv[1:4]
boxes = [tuple(map(float, b.split(','))) for b in sys.argv[4:]]


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def hsv(rgb):
    r, g, b = [rgb[..., k] / 255 for k in range(3)]
    mx, mn = np.maximum(np.maximum(r, g), b), np.minimum(np.minimum(r, g), b)
    d = mx - mn + 1e-6
    h = np.where(mx == r, ((g - b) / d) % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) * 60
    return h, d / (mx + 1e-6), mx


def foliage(rgba):
    """0..1: how much a pixel is green leaf or brown stem (by colour). Petals
    (pink, coral, red, violet, white) and bright yellow stamens are not."""
    h, s, v = hsv(rgba[..., :3])
    green = smoothstep(58, 66, h) * (1 - smoothstep(165, 180, h)) * smoothstep(0.12, 0.2, s) * (1 - smoothstep(0.86, 0.94, v))
    green *= 1 - smoothstep(0.7, 0.8, v) * (1 - smoothstep(0.24, 0.34, s))     # pale green-white petals
    olive = smoothstep(44, 50, h) * (1 - smoothstep(58, 66, h)) * smoothstep(0.18, 0.26, s) * (1 - smoothstep(0.62, 0.72, v))
    brown = smoothstep(14, 20, h) * (1 - smoothstep(40, 46, h)) * smoothstep(0.14, 0.22, s) * (1 - smoothstep(0.48, 0.58, s)) * (1 - smoothstep(0.58, 0.66, v))
    tan = smoothstep(28, 34, h) * (1 - smoothstep(52, 58, h)) * smoothstep(0.22, 0.3, s) * (1 - smoothstep(0.55, 0.65, s)) * (1 - smoothstep(0.72, 0.8, v))
    return np.clip(np.maximum(np.maximum(green, olive), np.maximum(brown, tan)), 0, 1)



def load(path, size=None):
    im = Image.open(path).convert('RGBA')
    if size and im.size != size:
        im = im.resize(size, Image.LANCZOS)
    return np.asarray(im).astype(np.float32)


def save(arr, path):
    Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8)).save(
        path, 'WEBP', quality=82, method=6, alpha_quality=100)


stem = load(f'{img_dir}/{name}.webp')
H, W = stem.shape[:2]
rects = []
for fx, fy, fw, fh in boxes:
    rects.append((round(fx * W), round(fy * H), round(fw * W), round(fh * H)))
blooms = [load(f'{img_dir}/{name}-bloom{k}.webp', (w, h)) for k, (x, y, w, h) in enumerate(rects, start=1)]

# 1. the whole painting. design/cut.py faded the branch by (1 - m) under each
# flower's soft box m, but cut the flower layer off at its box edge, where m is
# still high: just outside that edge the painting was only partly there, which
# showed as a pale band across the leaves. Undo the fade there first.
src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'cut.py')).read()
cut = ast.literal_eval(src[src.index('SPRAYS = {') + 9:src.index('\n}', src.index('SPRAYS = {')) + 2])
_, (cx0, cy0, _, _), _, cut_boxes = cut[name]


def soft_box(box):   # the same rounded rectangle as ellipse() in cut.py
    x0, y0, x1, y1 = box
    yy, xx = np.mgrid[0:H, 0:W]
    d = (np.abs((xx - (x0 + x1) / 2) / ((x1 - x0) / 2)) ** 4 + np.abs((yy - (y0 + y1) / 2) / ((y1 - y0) / 2)) ** 4) ** 0.25
    return np.clip((1.18 - d) / 0.18, 0, 1) ** 1.5


A = stem[..., 3] / 255
for (bx0, by0, bx1, by1), (x, y, w, h) in zip(cut_boxes, rects):
    m = soft_box((bx0 - cx0, by0 - cy0, bx1 - cx0, by1 - cy0))
    m[y:y + h, x:x + w] = 0                        # inside the box the flower layer has the rest
    A = np.where(m > 0, np.clip(A / np.maximum(1 - m, 0.08), 0, 1), A)
C = stem[..., :3] * A[..., None]
for (x, y, w, h), b in zip(rects, blooms):
    ab = b[..., 3] / 255
    A[y:y + h, x:x + w] += ab
    C[y:y + h, x:x + w] += b[..., :3] * ab[..., None]
C = C / np.maximum(A, 1e-4)[..., None]
A = np.clip(A, 0, 1)

# 2. how much of each pixel is petal (goes with the growing flower)
P = np.zeros((H, W), np.float32)
holes_all = np.zeros((H, W), bool)
fill = C.copy()
for (x, y, w, h), b in zip(rects, blooms):
    a = A[y:y + h, x:x + w]
    m = np.clip(b[..., 3] / 255 / np.maximum(a, 1e-4), 0, 1) * (a > 0.004)   # the original soft box
    full = np.dstack([C[y:y + h, x:x + w], a[..., None] * 255])
    fol = foliage(full) * (m > 0.02)
    lab, n = ndimage.label(ndimage.binary_dilation(fol > 0.35, iterations=1))
    edge = np.zeros((h, w), bool)                  # the outer band of the box
    e = max(3, round(min(w, h) * 0.08))
    edge[:e, :] = edge[-e:, :] = edge[:, :e] = edge[:, -e:] = True
    edge |= (m > 0.02) & (m < 0.95)
    sizes = ndimage.sum(np.ones((h, w)), lab, index=np.arange(1, n + 1))
    big = {i + 1 for i, sz in enumerate(sizes) if sz >= w * h * 0.002}  # no specks
    keep = (set(np.unique(lab[edge & (lab > 0)])) - {0}) & big
    ctx = np.isin(lab, list(keep)).astype(np.float32)
    ctx = np.clip(np.maximum(ctx * np.maximum(fol, 0.6), ndimage.grey_dilation(ctx, size=3) * fol), 0, 1)
    P[y:y + h, x:x + w] = np.maximum(P[y:y + h, x:x + w], m * (1 - ctx))

    # small gaps inside a kept leaf (where filaments crossed it) are painted with
    # the leaf's colour on the branch, so the leaf is whole while the flower is a bud
    solid = ctx > 0.5
    holes = ndimage.binary_fill_holes(solid) & ~solid & (a > 0.3)
    if holes.any():
        src = np.ascontiguousarray(C[y:y + h, x:x + w].astype(np.uint8)[..., ::-1])
        fill[y:y + h, x:x + w] = np.where(holes[..., None],
            cv2.inpaint(src, holes.astype(np.uint8), 3, cv2.INPAINT_TELEA)[..., ::-1], C[y:y + h, x:x + w])
        holes_all[y:y + h, x:x + w] |= holes

# 3. the branch: the painting without the petals
As = A * (1 - P)
Cs = C.copy()
As = np.where(holes_all, A, As)
Cs = np.where(holes_all[..., None], fill, Cs)
save(np.dstack([Cs, As[..., None] * 255]), f'{out_dir}/{name}.webp')

# 4. each flower: whatever, laid over the branch, gives back the painting
for k, (x, y, w, h) in enumerate(rects, start=1):
    a, c = A[y:y + h, x:x + w], C[y:y + h, x:x + w]
    s_a, s_c = As[y:y + h, x:x + w], Cs[y:y + h, x:x + w]
    hole = holes_all[y:y + h, x:x + w]
    ab = np.where(s_a < 0.999, (a - s_a) / np.maximum(1 - s_a, 1e-4), 0)
    ab = np.clip(ab, 0, 1)
    ab = np.where(hole, a * P[y:y + h, x:x + w], ab)
    cb = (c * a[..., None] - s_c * (s_a * (1 - ab))[..., None]) / np.maximum(ab, 1e-4)[..., None]
    cb = np.where((ab[..., None] > 0.02) & ~hole[..., None], cb, c)
    save(np.dstack([cb, ab[..., None] * 255]), f'{out_dir}/{name}-bloom{k}.webp')
    print(f'{name} bloom{k}: {int((ab > 0.3).sum())} flower pixels')
