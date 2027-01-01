"""Church painting for the invitation: its cream paper becomes transparent, so
the painting sits on the page's own paper, and its edges dissolve naturally.

The edges don't fade along one line: the foliage (trees, bushes) carries on a
little past the painting's edge, some sprays further than others, while the
water, the steps and the sky fade out in an uneven, ragged wash, like a
watercolour that was never squared off. Close to the edge the foliage is
continued from the painting itself (a mirrored margin, thinned out); the
longer reaches are real sprigs cut from the painting, turned outward and tucked
in behind the edge foliage (SPRIGS / PLACE below).

If doves.js's WINDOWS or the <img> width/height need updating, the printed
painting offset and size give them (belfry windows at about x 837, 874, 911,
y 499 on the painting).

Usage: python3 -I prep.py IN.png OUT_PREFIX
Writes OUT_PREFIX-900.webp and OUT_PREFIX-600.webp.
DEBUG_SPRIGS=out.png also writes where the sprigs go (in red) and their alphas.
"""
import os
import sys
import cv2
import numpy as np

src, out = sys.argv[1:3]
im = cv2.imread(src, cv2.IMREAD_UNCHANGED)[..., :3].astype(np.float32)
H, W = im.shape[:2]
rng = np.random.default_rng(7)


def noise(h, w, cell, seed):
    """Smooth value noise in 0..1."""
    r = np.random.default_rng(seed)
    g = r.random((h // cell + 3, w // cell + 3)).astype(np.float32)
    return np.clip(cv2.resize(g, ((w // cell + 3) * cell, (h // cell + 3) * cell), interpolation=cv2.INTER_CUBIC)[:h, :w], 0, 1)


def smooth(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


# ---- 1. paper -> transparency ------------------------------------------------
patch = np.vstack([im[10:120, W - 160:W - 10].reshape(-1, 3), im[H - 80:H - 10, 10:120].reshape(-1, 3)])
paper = np.median(patch, axis=0)
absorb = 1 - np.min(im / paper[None, None, :], axis=2)
a = np.clip((absorb - 0.045) / 0.955, 0, 1) ** 0.9
lift = np.max((im - paper) / (255 - paper + 1e-3), axis=2)
lift = cv2.GaussianBlur(np.clip((lift - 0.35) / 0.65, 0, 1), (0, 0), 1.2)
a = np.maximum(a, lift)
a = cv2.GaussianBlur(a, (0, 0), 0.7)
safe = np.maximum(a, 1e-3)[..., None]
rgb = np.clip((im - paper * (1 - safe)) / safe, 0, 255)
rgb = np.where(a[..., None] > 1e-3, rgb, 0)

# ---- 2. a margin around it, where the foliage can carry on -------------------
P0 = int(0.075 * W)                                  # how far the reflected wash may reach
P = int(0.15 * W)                                    # room past each edge (painted sprays reach further)
rgbP = cv2.copyMakeBorder(rgb, P, P, P, P, cv2.BORDER_REFLECT)
aP = cv2.copyMakeBorder(a, P, P, P, P, cv2.BORDER_REFLECT)
HP, WP = aP.shape

hsv = cv2.cvtColor(np.clip(rgbP, 0, 255).astype(np.uint8), cv2.COLOR_BGR2HSV_FULL).astype(np.float32)
hue = hsv[..., 0] * 360 / 256
foliage = smooth(38, 52, hue) * (1 - smooth(120, 140, hue)) * smooth(35, 70, hsv[..., 1])
foliage = cv2.GaussianBlur(foliage, (0, 0), 2.0)

# distance inside the painting's edge (negative in the margin), per side
yy, xx = np.mgrid[0:HP, 0:WP].astype(np.float32)
dl, dr = xx - P, (WP - 1 - P) - xx
dt, db = yy - P, (HP - 1 - P) - yy
d = np.minimum.reduce([dl, dr, dt, db])

# how far things reach varies slowly along the edge: here a spray sticks out,
# there the wash stops well inside
# (drawn for a margin of P0 and padded out, so the wash keeps the same shape)
def noiseP(cell, seed):
    n = noise(H + 2 * P0, W + 2 * P0, cell, seed)
    return cv2.copyMakeBorder(n, P - P0, P - P0, P - P0, P - P0, cv2.BORDER_REFLECT)


big = noiseP(110, 11)
mid = noiseP(36, 12)
fine = noiseP(7, 13)
reach_foliage = -P0 * (0.15 + 0.85 * big ** 1.4)        # foliage: up to the whole margin beyond the edge
reach_other = 18 + 95 * (1 - big) * (0.6 + 0.4 * mid)    # everything else: fades 18-110 px inside

rag = (fine - 0.5) * 22 + (mid - 0.5) * 30                # ragged, brushy edge
keep_foliage = smooth(reach_foliage - 6, reach_foliage + 26, d + rag)
keep_other = smooth(reach_other - 40, reach_other + 18, d + rag)
keep = np.maximum(foliage * keep_foliage, keep_other)
# outside the painting only foliage may show
keep *= np.where(d < 0, foliage, 1.0)

aOut = aP * keep
# the reflected margin must not mirror whole shapes back: thin it further out
aOut *= np.where(d < 0, smooth(-P0, -P0 * 0.1, d + rag * 1.5) * (0.55 + 0.45 * mid), 1.0)

# ---- 3. painted sprays past the edge ------------------------------------------
# Mirroring the margin further would show as obvious reflections, so the longer
# reaches are the painter's own sprigs: real branch tips cut from the painting,
# turned to point outward and tucked in *behind* the foliage at the edge, as if
# the brush had carried on past the paper's edge.
notsky = 1 - smooth(150, 175, hue) * (1 - smooth(270, 300, hue))   # the boxes hold only leaves on paper; keep out any blue
notsky = notsky[P:P + H, P:P + W]
SPRIGS = {  # name: (box x0, y0, x1, y1), base point, tip point (painting px)
    'A': ((462, 28, 622, 148), (466, 72), (612, 94)),
    'B': ((408, 1148, 597, 1252), (428, 1176), (590, 1236)),
    'C': ((1068, 955, 1177, 1022), (1072, 998), (1172, 994)),
    'E': ((52, 1093, 178, 1172), (176, 1114), (60, 1140)),
    'F': ((188, 413, 327, 507), (192, 460), (322, 486)),
    'G': ((223, 208, 412, 342), (228, 214), (404, 262)),
}


def sprig(name):
    (x0, y0, x1, y1), b, t = SPRIGS[name]
    al = a[y0:y1, x0:x1] * notsky[y0:y1, x0:x1]
    al = al * smooth(0.10, 0.28, cv2.GaussianBlur(al, (0, 0), 2.0))   # no paper grain, only the paint
    h, w = al.shape
    yy_, xx_ = np.mgrid[0:h, 0:w].astype(np.float32)
    # ragged oval window, so nothing is cut along the box's straight sides
    cx, cy = (x1 - x0) / 2, (y1 - y0) / 2
    r = np.sqrt(((xx_ - cx) / (w / 2)) ** 2 + ((yy_ - cy) / (h / 2)) ** 2)
    r = r + (noise(h, w, 9, 31 + x0) - 0.5) * 0.18
    al = al * (1 - smooth(0.82, 1.0, r))
    # and it grows out of the foliage: transparent at the base, full further out
    bx, by, tx, ty = b[0] - x0, b[1] - y0, t[0] - x0, t[1] - y0
    L = np.hypot(tx - bx, ty - by)
    u = ((xx_ - bx) * (tx - bx) + (yy_ - by) * (ty - by)) / L ** 2
    al = al * smooth(0.02, 0.32, u + (noise(h, w, 11, 41 + y0) - 0.5) * 0.12)
    return rgb[y0:y1, x0:x1], al, (bx, by), np.arctan2(ty - by, tx - bx), L


# where each sprig goes: anchor on the painting (inside the foliage at the
# edge), direction in degrees (0 = right, 90 = down), scale, flip across its axis
PLACE = [
    ('A', (40, 150), 195, 1.00, False),   # top-left tree, out to the left
    ('F', (30, 400), 170, 1.00, True),
    ('G', (160, 34), 245, 0.85, True),    # top-left tree, up over the top
    ('A', (330, 40), 290, 0.75, False),
    ('B', (62, 880), 190, 0.90, True),    # tree on the left
    ('E', (104, 1130), 165, 1.20, False), # bush bottom-left, further left
    ('C', (300, 1215), 122, 0.80, False), # and down
    ('C', (1130, 998), 352, 1.30, False), # bush on the right, out past the edge
    ('A', (1096, 1088), 22, 0.80, True),
]
if os.environ.get('DEBUG_SPRIGS'):
    tiles = []
    for k in SPRIGS:
        _, sal_, *_r = sprig(k); tiles.append(cv2.copyMakeBorder((255 - sal_ * 255), 0, 260 - sal_.shape[0], 0, 8, cv2.BORDER_CONSTANT, value=200))
    cv2.imwrite(os.environ['DEBUG_SPRIGS'].replace('.png', '-al.png'), np.hstack(tiles).astype(np.uint8))
stamp = np.zeros((HP, WP, 4), np.float32)             # premultiplied
for name, (px, py), ang, sc, flip in PLACE:
    srgb, sal, (bx, by), a0, L = sprig(name)
    th = np.deg2rad(ang)
    R0 = np.array([[np.cos(-a0), -np.sin(-a0)], [np.sin(-a0), np.cos(-a0)]])  # sprig axis -> +x
    Fm = np.diag([1, -1]) if flip else np.eye(2)
    R1 = np.array([[np.cos(th), -np.sin(th)], [np.sin(th), np.cos(th)]])
    A2 = sc * R1 @ Fm @ R0
    off = np.array([px + P, py + P]) - A2 @ np.array([bx, by])
    M = np.hstack([A2, off[:, None]]).astype(np.float32)
    pm = np.dstack([srgb * sal[..., None], sal])
    wpd = cv2.warpAffine(pm, M, (WP, HP), flags=cv2.INTER_LINEAR, borderValue=0)
    stamp = wpd + stamp * (1 - wpd[..., 3:])
if os.environ.get('DEBUG_SPRIGS'):
    dbg = np.dstack([rgbP * aOut[..., None], aOut]); bgc = np.array([234, 244, 252.])
    o = dbg[..., :3] + bgc * (1 - dbg[..., 3:]); o = o * (1 - stamp[..., 3:]) + np.array([40, 40, 230.]) * stamp[..., 3:]
    cv2.rectangle(o, (P, P), (P + W, P + H), (255, 0, 0), 1)
    cv2.imwrite(os.environ['DEBUG_SPRIGS'], cv2.resize(o, None, fx=0.6, fy=0.6).astype(np.uint8))
# the painting's own foliage stays in front
front = np.dstack([rgbP * aOut[..., None], aOut])
comp = front + stamp * (1 - aOut[..., None])
aOut = comp[..., 3]
rgbP = np.where(aOut[..., None] > 1e-4, comp[..., :3] / np.maximum(aOut, 1e-4)[..., None], 0)

rgba = np.dstack([rgbP, aOut * 255]).astype(np.uint8)
rgba[aOut < 1 / 255] = 0

# crop the empty margin left over
ys, xs = np.where(aOut > 2 / 255)
y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
rgba = rgba[y0:y1, x0:x1]

for wpx in (900, 600):
    s = wpx / rgba.shape[1]
    r = cv2.resize(rgba, (wpx, round(rgba.shape[0] * s)), interpolation=cv2.INTER_AREA)
    cv2.imwrite(f'{out}-{wpx}.webp', r, [cv2.IMWRITE_WEBP_QUALITY, 72])
print('paper', paper.round(1), 'size', rgba.shape[1], 'x', rgba.shape[0], 'painting offset', x0 - P, y0 - P)
