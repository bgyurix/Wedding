"""Cut the dragonfly out of design/paintings/7-passionflower-dragonfly.webp.

The paper colour is turned into transparency ("colour to alpha"), so the thin
wings stay see-through and the dragonfly can sit on the page's own paper. The
passion flower it perches on is left out: inside the flower only the thin dark
legs are kept, and only where they connect to the body.

Usage: python3 -I design/cut_dragonfly.py OUT.webp
"""
import sys
import numpy as np
from PIL import Image
from scipy import ndimage

SRC = 'design/paintings/7-passionflower-dragonfly.webp'
BOX = (500, 336, 816, 702)                 # x0, y0, x1, y1 in the painting
PAPER = np.array([252, 240, 228], np.float32)

im = np.asarray(Image.open(SRC).convert('RGB')).astype(np.float32)
x0, y0, x1, y1 = BOX
c = im[y0:y1, x0:x1]
h, w = c.shape[:2]

# colour to alpha: the least opaque pigment that, laid over the paper, gives c.
# Watercolour only darkens the paper; specks lighter than it are paper too.
d = np.clip(PAPER - c, 0, None)
a = np.max(d / PAPER, axis=-1)
# paper grain is not pigment; inside the wings' outline the faint wash is
shape = ndimage.binary_fill_holes(ndimage.binary_closing(a > 0.08, iterations=8))
floor = np.where(ndimage.binary_erosion(shape, iterations=2), 0.012, 0.035)
a = np.clip((a - floor) / (1 - floor), 0, 1)
rgb = np.where(a[..., None] > 0, np.clip(PAPER - d / np.maximum(a, 1e-3)[..., None], 0, 255), PAPER)

# the flower: stamens to the lower left, petals below the abdomen
yy, xx = np.mgrid[0:h, 0:w]
X, Y = xx + x0, yy + y0
abdomen = ((X - 595) * (688 - 550) - (Y - 550) * (722 - 595)) / np.hypot(127, 138)  # <0: below
flower = ((X < 512) & (Y > 540)) | ((X < 600) & (Y > 566)) | ((Y > 596) & (abdomen < -13)) | ((Y > 650) & (abdomen < -7))

r, g, b = [c[..., k] / 255 for k in range(3)]
mx, mn = c.max(-1) / 255, c.min(-1) / 255
sat = (mx - mn) / np.maximum(mx, 1e-3)
hue = np.where(mx == r, ((g - b) / np.maximum(mx - mn, 1e-3)) % 6, (b - r) / np.maximum(mx - mn, 1e-3) + 2) * 60
leg = (mx < 0.72) & (sat > 0.35) & ((hue < 33) | (hue > 340))   # brown legs, not yellow stamens
keep = np.where(flower, leg, True).astype(np.float32)

# only what is joined to the dragonfly (drops stray specks of the flower)
solid = (a * keep) > 0.12
lab, n = ndimage.label(solid)
body = set(np.unique(lab[(~flower) & solid])) - {0}
joined = np.isin(lab, list(body))
keep *= ndimage.binary_dilation(joined, iterations=1)
keep = ndimage.gaussian_filter(keep, 0.6)

alpha = a * keep
out = np.dstack([np.clip(rgb, 0, 255), alpha[..., None] * 255])
# trim to the dragonfly
ys, xs = np.where(alpha > 0.02)
out = out[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
print('dragonfly', out.shape[1], 'x', out.shape[0], 'from painting x', x0 + xs.min(), 'y', y0 + ys.min())
Image.fromarray(out.astype(np.uint8)).save(sys.argv[1], 'WEBP', quality=86, method=6, alpha_quality=100)
