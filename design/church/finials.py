"""Replace the three crosses on the church painting with what the real
Reformed church on Szilágyi Dezső tér has: a weathercock on the tower spire
and slender finials (a small ball and a tapering spike) on the two domes.
Also dots a few bushes with tiny white flowers, very lightly.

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


ROOSTER = [  # weathercock facing left, in a unit box (x right, y down): a sturdy
    # bird with a raised head, a three-point comb, a full breast, legs on the rod
    # and a fanned tail whose top edge is scalloped into separate feathers
    (0.00, 0.28), (0.09, 0.25), (0.10, 0.17), (0.13, 0.12), (0.16, 0.16), (0.19, 0.09),
    (0.22, 0.15), (0.26, 0.12), (0.27, 0.21), (0.29, 0.30), (0.34, 0.40), (0.46, 0.42),
    (0.55, 0.40), (0.58, 0.14), (0.66, 0.03), (0.71, 0.12), (0.78, 0.05), (0.84, 0.15),
    (0.92, 0.13), (0.93, 0.26), (1.00, 0.32), (0.95, 0.42), (0.98, 0.52), (0.86, 0.56),
    (0.80, 0.62), (0.70, 0.68), (0.58, 0.72), (0.57, 0.82), (0.62, 0.90), (0.52, 0.90),
    (0.52, 0.82), (0.42, 0.74), (0.28, 0.68), (0.18, 0.58), (0.15, 0.46), (0.11, 0.45),
    (0.10, 0.38), (0.07, 0.33)]
WING = [(0.36, 0.52), (0.48, 0.48), (0.60, 0.50), (0.66, 0.58), (0.54, 0.64), (0.42, 0.62)]
TAIL_LINES = [[(0.60, 0.50), (0.64, 0.22), (0.68, 0.10)], [(0.64, 0.52), (0.74, 0.24), (0.80, 0.12)],
              [(0.68, 0.54), (0.84, 0.32), (0.90, 0.22)], [(0.72, 0.56), (0.90, 0.44), (0.96, 0.40)]]


def rooster(canvas, cx, top, ring, hw):
    """A weathercock on a short rod with an orb, in old bronze with a gilt
    glint. (No vane arrow: with the rod it would read as a cross.)"""
    S = 8
    size = hw * 2.5                                     # the cock's width
    rod_top = top + 10                                  # where its feet stand
    x0, y0 = int(cx - size * 1.05), int(rod_top - size * 0.95)
    w_, h_ = int(size * 2.1), int(ring - y0 + 3)
    sh = np.zeros((h_ * S, w_ * S), np.float32)
    c = (cx - x0) * S
    base_y = (ring - y0 + 1) * S
    rt = (rod_top - y0) * S
    bw = hw * 0.12 * S
    cv2.fillPoly(sh, [np.array([(c - bw, base_y), (c + bw, base_y), (c + bw * 0.6, rt), (c - bw * 0.6, rt)], np.int32)], 1.0, cv2.LINE_AA)
    orb_y = int(base_y - (ring - rod_top) * 0.30 * S)
    cv2.circle(sh, (int(c), orb_y), int(hw * 0.24 * S), 1.0, -1, cv2.LINE_AA)
    # the cock, its feet on the rod top
    bx0 = c - size * 0.57 * S
    by0 = rt - size * 0.90 * S
    P = lambda pts: np.array([(bx0 + px * size * S, by0 + py * size * S) for px, py in pts], np.int32)
    cv2.fillPoly(sh, [P(ROOSTER)], 1.0, cv2.LINE_AA)
    a = cv2.GaussianBlur(cv2.resize(sh, (w_, h_), interpolation=cv2.INTER_AREA), (0, 0), 0.4)
    # fine engraved lines: the wing and the feather partings
    ln = np.zeros_like(sh)
    cv2.polylines(ln, [P(WING)], True, 1.0, int(0.8 * S), cv2.LINE_AA)
    cv2.polylines(ln, [P(l) for l in TAIL_LINES], False, 1.0, int(0.6 * S), cv2.LINE_AA)
    ln = cv2.resize(ln, (w_, h_), interpolation=cv2.INTER_AREA) * a
    # old bronze, lit from the upper left, with a gilt glint
    bronze_hi = np.array([92, 160, 204], np.float32)    # BGR
    bronze_lo = np.array([44, 64, 88], np.float32)
    yy, xx = np.mgrid[0:h_, 0:w_].astype(np.float32)
    t = np.clip(((xx - (cx - x0 - size * 0.6)) / (size * 1.2)) * 0.55 + ((yy - (rod_top - y0 - size * 0.9)) / (size * 1.6)) * 0.45, 0, 1)
    col = bronze_hi * (1 - t[..., None]) + bronze_lo * t[..., None]
    edge = np.clip(a - cv2.erode(a, np.ones((2, 2), np.uint8)), 0, 1)
    col = col * (1 - 0.45 * np.maximum(edge, ln * 0.8)[..., None])
    region = canvas[y0:y0 + h_, x0:x0 + w_]
    canvas[y0:y0 + h_, x0:x0 + w_] = region * (1 - a[..., None] * 0.96) + col * (a[..., None] * 0.96)


# the tower gets the weathercock, the domes the finials
rooster(clean, *CROSSES[0])
for cr in CROSSES[1:]:
    finial(clean, *cr)

# tiny white flowers on a few bushes (x0, y0, x1, y1, how many clusters)
BUSHES = [
    (70, 1000, 330, 1140, 9),     # front left
    (520, 1050, 700, 1120, 4),    # by the church wall
    (975, 930, 1165, 1120, 7),    # right of the steps
    (40, 690, 230, 960, 4),       # a few on the tree on the left
]
rng = np.random.default_rng(15)
hsv = cv2.cvtColor(np.clip(clean, 0, 255).astype(np.uint8), cv2.COLOR_BGR2HSV_FULL).astype(np.float32)
hue, sat = hsv[..., 0] * 360 / 256, hsv[..., 1]
leafy = (hue > 45) & (hue < 130) & (sat > 60)
S = 6
for bx0, by0, bx1, by1, n in BUSHES:
    done = 0
    for _ in range(n * 40):
        if done >= n:
            break
        x, y = int(rng.uniform(bx0, bx1)), int(rng.uniform(by0, by1))
        if not leafy[y - 3:y + 4, x - 3:x + 4].mean() > 0.7:
            continue
        done += 1
        for _k in range(int(rng.integers(3, 7))):       # a small loose cluster
            fx, fy = x + rng.normal(0, 4.5), y + rng.normal(0, 3.5)
            r = rng.uniform(1.6, 2.6)
            box = int(r * 3) + 2
            X0, Y0 = int(fx) - box, int(fy) - box
            m = np.zeros((2 * box * S, 2 * box * S), np.float32)
            ang = rng.uniform(0, 2 * np.pi)
            for p in range(5):                              # five round petals
                th = ang + p * 2 * np.pi / 5
                px = (fx - X0 + np.cos(th) * r * 0.7) * S
                py = (fy - Y0 + np.sin(th) * r * 0.7) * S
                cv2.circle(m, (int(px), int(py)), int(r * 0.62 * S), 1.0, -1, cv2.LINE_AA)
            m = cv2.resize(m, (2 * box, 2 * box), interpolation=cv2.INTER_AREA)
            reg = clean[Y0:Y0 + 2 * box, X0:X0 + 2 * box]
            if reg.shape[:2] != m.shape:
                continue
            shade = cv2.GaussianBlur(m, (0, 0), 0.9)
            reg[:] = reg * (1 - 0.18 * np.roll(shade, (1, 1), (0, 1))[..., None])          # faint shadow
            white = np.array([244, 249, 252], np.float32)
            reg[:] = reg * (1 - m[..., None] * 0.88) + white * (m[..., None] * 0.88)
            cxp, cyp = int(fx - X0), int(fy - Y0)                                          # a warm eye
            if 0 <= cyp < reg.shape[0] and 0 <= cxp < reg.shape[1]:
                reg[cyp, cxp] = reg[cyp, cxp] * 0.5 + np.array([110, 190, 225], np.float32) * 0.5

cv2.imwrite(out, np.clip(clean, 0, 255).astype(np.uint8))
print('saved', out)
