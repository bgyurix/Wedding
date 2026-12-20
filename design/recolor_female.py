"""Recolour the female quetzal (left bird) in birds.webp: olive -> soft emerald.
Usage: python3 -I recolor.py IN.webp OUT.webp PREVIEW.png
"""
import sys
import cv2
import numpy as np

src, out, preview = sys.argv[1:4]
im = cv2.imread(src, cv2.IMREAD_UNCHANGED)
bgr, alpha = im[:, :, :3], im[:, :, 3]
h_, w_ = alpha.shape

# Region of the female bird (body + tail), clear of the male. Soft edge.
poly = np.array([(0, 250), (55, 215), (88, 120), (112, 70), (150, 58), (196, 60), (214, 82),
                 (216, 200), (202, 242), (150, 262), (122, 300), (112, 400), (108, 545),
                 (55, 545), (0, 420)], np.int32)
mask = np.zeros((h_, w_), np.uint8)
cv2.fillPoly(mask, [poly], 255)
mask = cv2.GaussianBlur(mask, (0, 0), 6).astype(np.float32) / 255

hsv = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV_FULL).astype(np.float32)
H = hsv[:, :, 0] * 360 / 256
S = hsv[:, :, 1]
V = hsv[:, :, 2]


def smooth(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


# Greens: olive/yellow-green (50-110 deg) -> emerald. Tan branch (<50) untouched.
green = smooth(48, 62, H) * (1 - smooth(105, 125, H)) * mask
SHIFT = 74                      # 70 deg olive -> 144 deg emerald
H2 = H + green * SHIFT
S2 = S * (1 + 0.22 * green)
V2 = V * (1 - 0.04 * green)     # a touch deeper, like a richer wash

# Red belly: a little more saturated.
red = (1 - smooth(14, 26, H)) * mask + smooth(335, 345, H) * mask
S2 = S2 * (1 + 0.12 * np.clip(red, 0, 1))

hsv2 = np.dstack([(H2 % 360) * 256 / 360, np.clip(S2, 0, 255), np.clip(V2, 0, 255)])
bgr2 = cv2.cvtColor(np.clip(hsv2, 0, 255).astype(np.uint8), cv2.COLOR_HSV2BGR_FULL)
result = np.dstack([bgr2, alpha])
cv2.imwrite(out, result, [cv2.IMWRITE_WEBP_QUALITY, 92])

# Before / after on the page's cream paper.
paper = np.full((h_, w_, 3), (234, 244, 252), np.uint8)


def on_paper(img):
    a = img[:, :, 3:4].astype(np.float32) / 255
    return (img[:, :, :3] * a + paper * (1 - a)).astype(np.uint8)


crop = slice(0, 560), slice(0, 460)
side = np.hstack([on_paper(im)[crop], np.full((560, 16, 3), 255, np.uint8), on_paper(result)[crop]])
cv2.imwrite(preview, side)
print('saved', out, preview)
