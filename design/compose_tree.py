"""Final opening-page paintings: a generated watercolor cherry tree with the two
quetzals perched on its branch, on a transparent background.

The cream paper of the generated painting is turned into transparency
("un-multiplied" against the paper colour), so the tree sits on the page's own
paper texture. The birds lose their own twig and sit on the tree's branch.

Usage: python3 -I compose.py BIRDS.webp TREE.png OUT.webp scale foot_x foot_y angle
"""
import sys
import cv2
import numpy as np

birds_p, tree_p, out_p = sys.argv[1:4]
s, fx, fy, ang = map(float, sys.argv[4:8])

# ---- tree: paper -> transparency
tree = cv2.imread(tree_p).astype(np.float32)
H, W = tree.shape[:2]
# paper colour: median of the brightest, emptiest part (top right)
patch = tree[: H // 4, W * 3 // 4 :].reshape(-1, 3)
paper = np.median(patch, axis=0)
# how much darker than the paper each pixel is, in its most absorbed channel
absorb = 1 - np.min(tree / paper[None, None, :], axis=2)
a = np.clip((absorb - 0.035) / (1 - 0.035), 0, 1)           # clean paper -> fully clear
# white petals are brighter than the paper: keep them opaque white, not paper-coloured
lift = np.max((tree - paper[None, None, :]) / (255 - paper[None, None, :] + 1e-3), axis=2)
lift = np.clip((lift - 0.18) / (1 - 0.18), 0, 1)
lift = cv2.GaussianBlur(lift, (0, 0), 0.8)
a = np.maximum(a, lift)
a = cv2.GaussianBlur(a, (0, 0), 0.6)
safe = np.maximum(a, 1e-3)[..., None]
rgb = np.clip((tree - paper[None, None, :] * (1 - safe)) / safe, 0, 255)
rgb = np.where(a[..., None] > 1e-3, rgb, 0)

# ---- birds without their own twig
b = cv2.imread(birds_p, cv2.IMREAD_UNCHANGED).astype(np.float32)
hsv = cv2.cvtColor(b[..., :3].astype(np.uint8), cv2.COLOR_BGR2HSV_FULL).astype(np.float32)
Hh = hsv[..., 0] * 360 / 256
S, V, A = hsv[..., 1], hsv[..., 2], b[..., 3]
bh, bw = A.shape
yy, xx = np.mgrid[0:bh, 0:bw]
tan = (Hh > 18) & (Hh < 52) & (S > 30) & (V > 90) & (A > 10) & (yy > 165)
tan |= (Hh >= 52) & (Hh < 64) & (S > 30) & (A > 10) & (xx > 420) & (yy > 165)
body = np.zeros((bh, bw), np.uint8)
cv2.fillPoly(body, [np.array([(70, 60), (210, 60), (214, 200), (200, 244), (150, 252), (110, 262), (80, 240)], np.int32)], 1)
cv2.fillPoly(body, [np.array([(240, 20), (360, 20), (395, 210), (330, 215), (262, 170)], np.int32)], 1)
tan &= body == 0
# optional 9th arg: keep the birds' own twig right of this x (it then forks
# up from the tree's branch at the female's feet and carries the male)
if len(sys.argv) > 8:
    tan &= xx < float(sys.argv[8])
m = cv2.GaussianBlur(cv2.dilate(tan.astype(np.uint8), np.ones((3, 3), np.uint8)).astype(np.float32), (0, 0), 1.0)
b[..., 3] *= np.clip(1 - m * 1.4, 0, 1)

FOOT = (135.0, 266.0)
M = cv2.getRotationMatrix2D(FOOT, ang, s)
M[0, 2] += fx - FOOT[0]
M[1, 2] += fy - FOOT[1]
wb = cv2.warpAffine(b, M, (W, H), flags=cv2.INTER_AREA if s < 1 else cv2.INTER_CUBIC,
                    borderMode=cv2.BORDER_CONSTANT, borderValue=(0, 0, 0, 0))
ba = np.clip(wb[..., 3] / 255, 0, 1)

# ---- birds over tree (both straight alpha)
oa = ba + a * (1 - ba)
orgb = (wb[..., :3] * ba[..., None] + rgb * (a * (1 - ba))[..., None]) / np.maximum(oa, 1e-4)[..., None]
out = np.dstack([np.clip(orgb, 0, 255), oa * 255]).astype(np.uint8)
cv2.imwrite(out_p, out, [cv2.IMWRITE_WEBP_QUALITY, 88])
print('paper', paper.round(1), '->', out_p, out.shape)
