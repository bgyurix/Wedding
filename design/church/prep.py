"""Church painting for the invitation: its cream paper becomes transparent, so
the painting sits on the page's own paper, and the edges fade out softly.

Usage: python3 -I prep.py IN.png OUT_PREFIX
Writes OUT_PREFIX-900.webp and OUT_PREFIX-600.webp.
"""
import sys
import cv2
import numpy as np

src, out = sys.argv[1:3]
im = cv2.imread(src, cv2.IMREAD_UNCHANGED)[..., :3].astype(np.float32)
H, W = im.shape[:2]

# paper colour: median of the emptiest areas (top right, lower left corner)
patch = np.vstack([im[10:120, W - 160:W - 10].reshape(-1, 3), im[H - 80:H - 10, 10:120].reshape(-1, 3)])
paper = np.median(patch, axis=0)

# darker than the paper -> pigment (alpha); the paper itself -> clear, so the
# painting sits on the page's own (warmer) paper with no visible rectangle
absorb = 1 - np.min(im / paper[None, None, :], axis=2)
a = np.clip((absorb - 0.045) / 0.955, 0, 1) ** 0.9
# clearly lighter than the paper (the white dress, lit stone) stays opaque;
# the paper's own fine grain is ignored
lift = np.max((im - paper) / (255 - paper + 1e-3), axis=2)
lift = cv2.GaussianBlur(np.clip((lift - 0.35) / 0.65, 0, 1), (0, 0), 1.2)
a = np.maximum(a, lift)
a = cv2.GaussianBlur(a, (0, 0), 0.7)

# soft, slightly irregular fade at the edges (like a wash running out)
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
d = np.minimum.reduce([xx, W - 1 - xx, yy, H - 1 - yy])
rng = np.random.default_rng(3)
n = cv2.resize(rng.random((12, 12)).astype(np.float32), (W, H), interpolation=cv2.INTER_CUBIC)
edge = np.clip((d - 8 - 30 * n) / 70, 0, 1)
edge = edge * edge * (3 - 2 * edge)
a *= edge

safe = np.maximum(a, 1e-3)[..., None]
rgb = np.clip((im - paper * (1 - safe)) / safe, 0, 255)
rgb = np.where(a[..., None] > 1e-3, rgb, 0)
rgba = np.dstack([rgb, a * 255]).astype(np.uint8)

for wpx in (900, 600):
    s = wpx / W
    r = cv2.resize(rgba, (wpx, round(H * s)), interpolation=cv2.INTER_AREA)
    cv2.imwrite(f'{out}-{wpx}.webp', r, [cv2.IMWRITE_WEBP_QUALITY, 72])
print('paper', paper.round(1))
