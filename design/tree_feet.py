"""Give the quetzals their feet back on an opening-page tree painting, and make
the file light enough for phones.

compose_tree.py removes the birds' own twig, and with it their feet when the
twig is not kept (the wide painting). This finds where the birds sit in the
composed painting, pastes just their feet from birds.webp onto the tree's
branch, clears leftover bits of the old twig, and saves a lighter WebP: pixels
that are almost transparent (paper grain, invisible on the page) are cleared.

Usage: python3 -I design/tree_feet.py BIRDS.webp TREE.webp OUT.webp [x0,y0,x1,y1 ...]
The optional boxes (in TREE pixels) are where leftover twig bits are cleared;
for tree-wide.webp they were 826,480,850,500 and 918,451,980,466.
"""
import sys
import cv2
import numpy as np
from PIL import Image

birds_p, tree_p, out_p = sys.argv[1:4]
twig_boxes = [tuple(map(int, s.split(','))) for s in sys.argv[4:]]

b = cv2.imread(birds_p, cv2.IMREAD_UNCHANGED).astype(np.float32)
t = cv2.imread(tree_p, cv2.IMREAD_UNCHANGED).astype(np.float32)
H, W = t.shape[:2]
paper = np.array([234, 243, 250], np.float32)  # BGR


def flat(im):
    a = im[..., 3:4] / 255
    return (im[..., :3] * a + paper * (1 - a)).astype(np.uint8)


def hsv(im):
    x = cv2.cvtColor(im[..., :3].astype(np.uint8), cv2.COLOR_BGR2HSV_FULL).astype(np.float32)
    return x[..., 0] * 360 / 256, x[..., 1] / 255, x[..., 2] / 255


# 1. where the birds sit: match their heads and bodies (SIFT + RANSAC)
gb = cv2.cvtColor(flat(b), cv2.COLOR_BGR2GRAY)
gt = cv2.cvtColor(flat(t), cv2.COLOR_BGR2GRAY)
mask = np.zeros_like(gb)
mask[0:230, 60:420] = 255
sift = cv2.SIFT_create()
k1, d1 = sift.detectAndCompute(gb, mask)
k2, d2 = sift.detectAndCompute(gt, None)
good = [m for m, n in cv2.BFMatcher().knnMatch(d1, d2, k=2) if m.distance < 0.7 * n.distance]
p1 = np.float32([k1[g.queryIdx].pt for g in good])
p2 = np.float32([k2[g.trainIdx].pt for g in good])
M, inliers = cv2.estimateAffinePartial2D(p1, p2, ransacReprojThreshold=2.0)
print('matched', int(inliers.sum()), 'points; scale', round(float(np.hypot(M[0, 0], M[1, 0])), 4))

# 2. the feet in birds.webp (two per bird), without the light tan twig
Hh, S, V = hsv(b)
keep = np.zeros(b.shape[:2], np.float32)
for x0, y0, x1, y1 in [(127, 252, 146, 272), (159, 235, 182, 257), (271, 179, 295, 207), (300, 183, 321, 202)]:
    keep[y0:y1, x0:x1] = 1
twig = cv2.GaussianBlur(((Hh > 28) & (Hh < 75) & (S > 0.22) & (V > 0.52)).astype(np.float32), (0, 0), 0.6)
keep = cv2.GaussianBlur(keep, (0, 0), 0.8) * np.clip(1 - twig * 1.3, 0, 1)
feet = b.copy()
feet[..., 3] *= keep
w = cv2.warpAffine(feet, M, (W, H), flags=cv2.INTER_AREA, borderValue=(0, 0, 0, 0))
fa = np.clip(w[..., 3] / 255, 0, 1)
ta = t[..., 3] / 255
oa = fa + ta * (1 - fa)
rgb = (w[..., :3] * fa[..., None] + t[..., :3] * (ta * (1 - fa))[..., None]) / np.maximum(oa, 1e-4)[..., None]
out = np.dstack([np.clip(rgb, 0, 255), oa * 255])

# 3. leftover twig bits in the given boxes
Hh, S, V = hsv(out)
twig = (Hh > 28) & (Hh < 75) & (S > 0.2) & (V > 0.5)
zone = np.zeros(twig.shape, bool)
for x0, y0, x1, y1 in twig_boxes:
    zone[y0:y1, x0:x1] = True
m = (twig & zone).astype(np.float32)
m = np.maximum(cv2.GaussianBlur(m, (0, 0), 0.7), m)
out[..., 3] *= np.clip(1 - m * 1.2, 0, 1)

# 4. lighter file: clear the almost invisible paper grain
rgba = cv2.cvtColor(out.astype(np.uint8), cv2.COLOR_BGRA2RGBA)
rgba[rgba[..., 3] < 12] = 0
Image.fromarray(rgba).save(out_p, 'WEBP', quality=82, method=6)
print('saved', out_p)
