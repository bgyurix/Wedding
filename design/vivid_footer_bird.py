"""Brighten the little sunbird on the footer quince (static/img/wc/quince-low).

The bird in that painting is pale and greyish next to the quince blossoms.
This gives only the bird (inside a hand-drawn outline, minus the pink bud and
the brown twig that cross its tail) livelier colours: a jewel-like emerald-teal on
the head and back, a warmer orange breast, a little more contrast and fuller
washes, and a touch of crispness. Leaves, blossoms and branch stay as painted.

The spray is split into a branch image and bloom images (design/split_blooms.py);
the first bloom's box overlaps the bird's tail, so the same mask is applied
there too, shifted into that image's pixels, so the tail matches when the bud
opens.

Usage (from the repository root), after design/cut.py and split_blooms.py:
    python3 -I design/vivid_footer_bird.py
Edits static/img/wc/quince-low.webp and quince-low-bloom1.webp in place;
run it once (running cut.py + split_blooms.py again restores the originals).
"""
import cv2
import numpy as np

SPRAY = 'static/img/wc/quince-low.webp'
BLOOM1 = 'static/img/wc/quince-low-bloom1.webp'
BLOOM1_AT = (64, 229)            # bloom 1's top-left in the spray (watercolor.js box x 0.1123, y 0.3817)

# the bird with its tail, in quince-low.webp pixels
BIRD = [(296, 209), (312, 204), (322, 203), (336, 206), (327, 214), (321, 222), (319, 238),
        (318, 258), (313, 280), (304, 297), (298, 306), (284, 310), (270, 306), (266, 318),
        (258, 336), (246, 340), (238, 336), (242, 318), (250, 296), (252, 280), (262, 262),
        (276, 244), (286, 226)]

SAT = 0.62       # +62% saturation
GREEN_HUE = 10   # greens turned this many degrees towards emerald-teal
DEEPEN = 0.10    # mid-tones up to 10% deeper
ALPHA_POW = 1.6  # thin washes a little fuller
SHARP = 0.35     # gentle unsharp mask


def hue_sat_val(bgr):
    hsv = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV_FULL).astype(np.float32)
    return hsv[..., 0] * 360 / 256, hsv[..., 1], hsv[..., 2]


def bird_mask(img, offset=(0, 0)):
    h, w = img.shape[:2]
    m = np.zeros((h, w), np.uint8)
    pts = np.array([(x - offset[0], y - offset[1]) for x, y in BIRD], np.int32)
    cv2.fillPoly(m, [pts], 255)
    m = m.astype(np.float32) / 255
    hue, sat, val = hue_sat_val(img[..., :3])
    yy = np.arange(h)[:, None] + offset[1]
    low = yy > 296                                        # where the twig and the bud cross the tail
    bud = ((hue < 12) | (hue > 330)) & (sat > 40) & low   # the pink quince bud
    twig = (hue > 12) & (hue < 45) & (sat > 30) & (val < 170) & low
    m *= 1 - (bud | twig).astype(np.float32)
    return cv2.GaussianBlur(m, (0, 0), 1.2)


def brighten(img, m):
    out = img.copy()
    hsv = cv2.cvtColor(img[..., :3], cv2.COLOR_BGR2HSV_FULL).astype(np.float32)
    hue = hsv[..., 0] * 360 / 256
    green = np.clip(1 - np.abs(hue - 110) / 60, 0, 1)
    hsv[..., 0] = np.round(((hue + GREEN_HUE * m * green) % 360) * 256 / 360) % 256
    hsv[..., 1] = np.clip(hsv[..., 1] * (1 + SAT * m), 0, 255)
    v = hsv[..., 2] / 255
    v *= 1 - DEEPEN * m * 4 * v * (1 - v)
    hsv[..., 2] = np.clip(v * 255, 0, 255)
    rgb = cv2.cvtColor(np.round(hsv).astype(np.uint8), cv2.COLOR_HSV2BGR_FULL).astype(np.float32)
    blur = cv2.GaussianBlur(rgb, (0, 0), 1.0)
    rgb = np.clip(rgb + SHARP * m[..., None] * (rgb - blur), 0, 255)
    a = img[..., 3].astype(np.float32) / 255
    a2 = 1 - (1 - a) ** (1 + (ALPHA_POW - 1) * m)
    a2 = np.where(a > 0.02, a2, a)
    k = m[..., None] > 1e-3
    out[..., :3] = np.where(k, np.round(rgb), img[..., :3]).astype(np.uint8)
    out[..., 3] = np.where(m > 1e-3, np.round(a2 * 255), img[..., 3]).astype(np.uint8)
    return out


def main():
    for path, off in ((SPRAY, (0, 0)), (BLOOM1, BLOOM1_AT)):
        img = cv2.imread(path, cv2.IMREAD_UNCHANGED)
        if img is None:          # the blooms are now merged into the spray (see watercolor.js)
            continue
        m = bird_mask(img, off)
        cv2.imwrite(path, brighten(img, m), [cv2.IMWRITE_WEBP_QUALITY, 92])
        print('brightened', path, int((m > 0.5).sum()), 'px')


if __name__ == '__main__':
    main()
