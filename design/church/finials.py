"""Replace the three crosses on the church painting with slender finials
(a small ball and a tapering spike), like on the real Reformed church on
Szilágyi Dezső tér, which has no crosses on its roofs.

Usage: python3 -I finials.py IN.png OUT.png
Then run prep.py on OUT.png to make static/img/church-900/600.webp:
    python3 -I finials.py church-painting.png church-painting-finials.png
    python3 -I prep.py church-painting-finials.png ../../static/img/church
"""
import sys
import cv2
import numpy as np

src, out = sys.argv[1:3]
im = cv2.imread(src).astype(np.float32)
H, W = im.shape[:2]

# each cross: rod centre x, top of the cross, top of the ring below it, half width
CROSSES = [
    (865, 44, 96, 15),   # tower spire
    (598, 222, 275, 17), # main dome
    (431, 434, 469, 13), # left dome
]

# 1. remove each cross above its ring: cover it with the sky right beside it
#    (the same paper and wash), blended in with a soft edge
clean = im.copy()
for cx, top, ring, hw in CROSSES:
    x0, x1, y0, y1 = cx - hw - 3, cx + hw + 4, top - 6, ring - 2
    w = x1 - x0
    side = -1 if cx - 2 * w - 4 > 0 else 1
    sx0 = x0 + side * (w + 4)
    patch = im[y0:y1, sx0:sx0 + w].copy()
    m = np.zeros((y1 - y0, w), np.float32)
    m[3:-1, 3:-3] = 1
    m = cv2.GaussianBlur(m, (0, 0), 1.6)[..., None]
    clean[y0:y1, x0:x1] = patch * m + clean[y0:y1, x0:x1] * (1 - m)

# 2. paint a finial on each: a spike rising from the ring with a small ball,
#    metal grey like the rods, lit from the left
def finial(canvas, cx, top, ring, hw):
    S = 4                                          # draw at 4x, then shrink: smooth edges
    h = ring - top
    x0, y0 = cx - hw - 4, top - 6
    w_, h_ = 2 * hw + 8, h + 10
    c = (cx - x0) * S
    base_y = (ring - y0 + 1) * S
    tip_y = (top + 4 - y0) * S
    ball_y = int(base_y - h * 0.34 * S)
    ball_r = hw * 0.30 * S                          # a clear little orb
    bw = hw * 0.16 * S                              # spike half width at its foot
    shape = np.zeros((h_ * S, w_ * S), np.float32)
    # neck from the ring to the orb, the orb, a collar, then the spike
    cv2.fillPoly(shape, [np.array([(c - bw, base_y), (c + bw, base_y), (c + bw * 0.7, ball_y), (c - bw * 0.7, ball_y)], np.int32)], 1.0, cv2.LINE_AA)
    cv2.circle(shape, (int(c), ball_y), int(ball_r), 1.0, -1, cv2.LINE_AA)
    coll_y = int(ball_y - ball_r * 1.05)
    cv2.ellipse(shape, (int(c), coll_y), (int(bw * 1.3), int(bw * 0.5)), 0, 0, 360, 1.0, -1, cv2.LINE_AA)
    cv2.fillPoly(shape, [np.array([(c - bw * 0.75, coll_y), (c + bw * 0.75, coll_y), (c, tip_y)], np.int32)], 1.0, cv2.LINE_AA)
    a = cv2.resize(shape, (w_, h_), interpolation=cv2.INTER_AREA)
    a = cv2.GaussianBlur(a, (0, 0), 0.5)
    # colour: taken from the ornate ring just below, lit from the upper left
    ring_px = canvas[ring + 2:ring + 14, cx - hw // 2:cx + hw // 2].reshape(-1, 3)
    lum = ring_px.mean(1)
    base = np.median(ring_px[lum < np.percentile(lum, 60)], axis=0)
    hi = np.minimum(base * 1.45 + 30, 250)
    lo = base * 0.62
    yy, xx = np.mgrid[0:h_, 0:w_].astype(np.float32)
    t = np.clip(0.5 + ((xx - (cx - x0)) / max(hw * 0.32, 1)) * 0.5, 0, 1)
    # the orb gets a round highlight
    bx, by, br = cx - x0, ball_y / S, ball_r / S
    d = np.hypot(xx - (bx - br * 0.35), yy - (by - br * 0.35)) / max(br, 1)
    t = np.where(np.hypot(xx - bx, yy - by) <= br * 1.05, np.clip(d * 0.85, 0, 1), t)
    col = hi * (1 - t[..., None]) + lo * t[..., None]
    # a fine darker outline, like the painter's pen line
    edge = np.clip(a - cv2.erode(a, np.ones((2, 2), np.uint8)), 0, 1)
    col = col * (1 - 0.35 * edge[..., None])
    region = canvas[y0:y0 + h_, x0:x0 + w_]
    canvas[y0:y0 + h_, x0:x0 + w_] = region * (1 - a[..., None] * 0.95) + col * (a[..., None] * 0.95)


for cr in CROSSES:
    finial(clean, *cr)

cv2.imwrite(out, np.clip(clean, 0, 255).astype(np.uint8))
print('saved', out)
