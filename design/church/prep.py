"""Church painting for the invitation: its cream paper becomes transparent, so
the painting sits on the page's own paper, and its edges dissolve naturally.

The edges don't fade along one line: the foliage (trees, bushes) carries on a
little past the painting's edge, some sprays further than others, while the
water, the steps and the sky fade out in an uneven, ragged wash, like a
watercolour that was never squared off.

Usage: python3 -I prep.py IN.png OUT_PREFIX
Writes OUT_PREFIX-900.webp and OUT_PREFIX-600.webp.
"""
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
P = int(0.075 * W)                                   # room past each edge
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
big = noise(HP, WP, 110, 11)
mid = noise(HP, WP, 36, 12)
fine = noise(HP, WP, 7, 13)
reach_foliage = -P * (0.15 + 0.85 * big ** 1.4)        # foliage: up to the whole margin beyond the edge
reach_other = 18 + 95 * (1 - big) * (0.6 + 0.4 * mid)    # everything else: fades 18-110 px inside

rag = (fine - 0.5) * 22 + (mid - 0.5) * 30                # ragged, brushy edge
keep_foliage = smooth(reach_foliage - 6, reach_foliage + 26, d + rag)
keep_other = smooth(reach_other - 40, reach_other + 18, d + rag)
keep = np.maximum(foliage * keep_foliage, keep_other)
# outside the painting only foliage may show
keep *= np.where(d < 0, foliage, 1.0)

aOut = aP * keep
# the reflected margin must not mirror whole shapes back: thin it further out
aOut *= np.where(d < 0, smooth(-P, -P * 0.1, d + rag * 1.5) * (0.55 + 0.45 * mid), 1.0)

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
