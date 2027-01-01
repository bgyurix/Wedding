"""The footer quince's sunbird: swap the weathered bird for a clean one.

The bird painted on the footer quince (design/paintings/2, cut by design/cut.py
into static/img/wc/quince-low*.webp) looked weathered: spiky stray feathers,
blotchy washes, a dark smudge on the back. Colouring or smoothing it didn't
make it lovely, so it is replaced by the clean, finely painted sunbird of
design/paintings/4 (the red-breasted one that sits on the countdown's quince;
its layers were lifted off by design/cut_sunbirds.py, kept in git history).

Steps, all reproducible from git:
  1. the footer quince is rebuilt from the cut-out and its two bloom layers,
     merged into one picture (the page uses it as one, see watercolor.js);
  2. the old bird is taken out; the twig it sat on is kept (by colour, in a
     band along the twig) and its gaps are filled from the twig beside them;
  3. the new sunbird is set on the twig, its feet on the twig where the old
     bird's were.

Usage (from the repository root):
    python3 -I design/footer_bird.py
Writes static/img/wc/quince-low.webp.
"""
import subprocess

import cv2
import numpy as np

OUT = 'static/img/wc/quince-low.webp'
BASE_REV = 'fbdca0e^'            # the cut-out and its blooms as cut, before any colouring
BIRD_REV = '266f536'             # the sunbird layers (tail, body, wing)
BLOOMS = [(0.1123, 0.3817), (0.5333, 0.59)]
# the old bird with its tail, in quince-low.webp pixels
OLD_BIRD = [(296, 209), (312, 204), (322, 203), (336, 206), (327, 214), (321, 222), (319, 238),
            (318, 258), (313, 280), (304, 297), (298, 306), (284, 310), (270, 306), (266, 318),
            (258, 336), (246, 340), (238, 336), (242, 318), (250, 296), (252, 280), (262, 262),
            (276, 244), (286, 226)]
TWIG = ((234.0, 308.0), (336.0, 297.0))   # the twig it sat on, end to end
SCALE = 0.64                     # the new bird's size
FEET = (110, 178)                # its feet in its own layer pixels
PERCH = (288, 302)               # where they go on the twig


def git_img(rev, path):
    data = subprocess.check_output(['git', 'show', f'{rev}:{path}'])
    return cv2.imdecode(np.frombuffer(data, np.uint8), cv2.IMREAD_UNCHANGED)


def over(dst, src, x, y):
    """Straight-alpha 'over' of src onto dst at (x, y), in place (uint8 RGBA)."""
    d = dst[y:y + src.shape[0], x:x + src.shape[1]].astype(np.float32) / 255
    s = src.astype(np.float32) / 255
    sa, da = s[..., 3:], d[..., 3:]
    oa = sa + da * (1 - sa)
    rgb = (s[..., :3] * sa + d[..., :3] * da * (1 - sa)) / np.maximum(oa, 1e-6)
    dst[y:y + src.shape[0], x:x + src.shape[1]] = np.round(np.dstack([rgb, oa]) * 255).astype(np.uint8)


def main():
    img = git_img(BASE_REV, 'static/img/wc/quince-low.webp')
    H, W = img.shape[:2]
    for i, (fx, fy) in enumerate(BLOOMS, 1):
        over(img, git_img(BASE_REV, f'static/img/wc/quince-low-bloom{i}.webp'), round(fx * W), round(fy * H))

    hsv = cv2.cvtColor(img[..., :3], cv2.COLOR_BGR2HSV_FULL).astype(np.float32)
    hue, sat, val = hsv[..., 0] * 360 / 256, hsv[..., 1], hsv[..., 2]

    # the twig: brown/tan or dark paint in a thin band along it (not the
    # bird's orange legs and belly, nor its grey-green tail)
    p0, p1 = np.array(TWIG[0]), np.array(TWIG[1])
    d = p1 - p0
    yy, xx = np.mgrid[0:H, 0:W]
    t = ((xx - p0[0]) * d[0] + (yy - p0[1]) * d[1]) / (d @ d)
    dist = np.hypot(xx - (p0[0] + t * d[0]), yy - (p0[1] + t * d[1]))
    band = (dist < 4.2) & (t >= 0) & (t <= 1)
    twig = band & (img[..., 3] > 60) & (((hue > 22) & (hue < 52) & (sat > 35)) |
                                         ((val < 115) & (sat < 120) & ~((hue > 52) & (hue < 200))))

    # take the old bird out (and the tip of its beak), keep the twig
    m = np.zeros((H, W), np.uint8)
    cv2.fillPoly(m, [np.array(OLD_BIRD, np.int32)], 255)
    m = cv2.dilate(m, np.ones((3, 3), np.uint8))
    m[195:232, 318:342] = 255
    low = yy > 296
    bud = ((hue < 12) | (hue > 330)) & (sat > 40) & low       # the bud under it stays
    out = img.copy()
    out[(m > 0) & ~twig & ~bud, 3] = 0

    # fill the twig's gaps (where the tail crossed it) from the nearest whole column
    cols = {}
    for x in range(int(p0[0]), int(p1[0]) + 1):
        yc = p0[1] + (x - p0[0]) / d[0] * d[1]
        cols[x] = (yc, sum(1 for y in range(int(yc) - 5, int(yc) + 6) if twig[y, x]))
    good = [x for x, (_, n) in cols.items() if n >= 3]
    for x, (yc, n) in cols.items():
        if n >= 3:
            continue
        g = min(good, key=lambda gx: abs(gx - x))
        for dy in range(-4, 5):
            ys, yt = int(round(cols[g][0])) + dy, int(round(yc)) + dy
            if twig[ys, g] or dist[ys, g] < 3.2:
                out[yt, x] = img[ys, g]

    # tidy: specks left around, and tail hatching near the twig's start
    reg = out[190:350, 215:350, 3]
    n, lab, st, _ = cv2.connectedComponentsWithStats((reg > 20).astype(np.uint8), 8)
    for i in range(1, n):
        if st[i, 4] < 25:
            reg[lab == i] = 0
    hue2 = cv2.cvtColor(out[..., :3], cv2.COLOR_BGR2HSV_FULL).astype(np.float32)[..., 0] * 360 / 256
    box = np.zeros((H, W), bool)
    box[290:318, 230:272] = True
    out[box & (hue2 > 52) & (hue2 < 200), 3] = 0

    # the new sunbird: tail, body and wing layers stacked, scaled, feet on the twig
    layers = [git_img(BIRD_REV, f'static/img/wc/sunbird-left-{p}.webp') for p in ('tail', 'body', 'wing')]
    bird = np.zeros_like(layers[0])
    for layer in layers:
        over(bird, layer, 0, 0)
    bird = cv2.resize(bird, None, fx=SCALE, fy=SCALE, interpolation=cv2.INTER_AREA)
    over(out, bird, int(round(PERCH[0] - FEET[0] * SCALE)), int(round(PERCH[1] - FEET[1] * SCALE)))

    cv2.imwrite(OUT, out, [cv2.IMWRITE_WEBP_QUALITY, 92])
    print('wrote', OUT)


if __name__ == '__main__':
    main()
