"""Make the two quetzals on the opening-page paintings a little less faded.

Writes a copy of a tree painting in which only the bird pixels are slightly
richer: a bit more colour (saturation), slightly deeper mid-tones and more
solid thin washes (the semi-transparent tail feathers). Blossoms, leaves,
bark and the birds' own tan twig stay as they are.

The birds are found exactly: the original cut-out (static/img/wc/birds.webp)
is matched onto the painting with SIFT features (design/compose_tree.py placed
it there with a scale and offset), and its alpha, minus the tan twig, becomes
the mask.

Usage (from the repository root):
    python3 -I design/vivid_birds.py static/img/wc/birds.webp \
        static/img/wc/tree-wide.webp static/img/wc/tree-wide-vivid.webp
    python3 -I design/vivid_birds.py static/img/wc/birds.webp \
        static/img/wc/tree-tall.webp static/img/wc/tree-tall-vivid.webp
Optional 4th argument: strength (default 1.0; 0 = unchanged, 1.5 = stronger).
Optional 5th argument: female strength (default FEMALE, see below); the female
(the left, smaller bird) gets her own softer, lighter, warmer colouring so she
reads apart from the male (see the F_* settings). 0 gives her the same mild
boost as the male.

After this, run design/fix_female_perch.py on the *-vivid.webp files (it
mends the female where she sits on the branch).

The pages use the *-vivid.webp files; to undo, point the <picture> in
prototype/opening.html and prototype/savethedate.html back to tree-wide.webp
and tree-tall.webp (those files are kept untouched).
"""
import sys

import cv2
import numpy as np

SAT = 0.20        # +20% saturation on the birds
DEEPEN = 0.07     # mid-tones up to 7% darker (strongest at mid grey)
ALPHA_POW = 1.7   # thin washes: a -> 1 - (1 - a) ** ALPHA_POW
MALE = 0.3        # the male (long tail) gets only this share of the boost above:
                  # his colours stay close to the original painting

# the female, on top of the shared boost above, scaled by the female strength:
# a softer, lighter and warmer bird than the male, so the two read apart but
# belong together. Her greens lean a little to bronze-olive (real female
# quetzals are bronzier), her belly is a soft coral-rose instead of deep red,
# and she is a touch lighter; her washes are still more solid than the
# original painting's, so she doesn't look faded.
FEMALE = 1.0
F_SAT = -0.10     # a little less saturated than the shared boost gives
F_DEEPEN = -0.09  # negative: mid-tones a little lighter
F_ALPHA_POW = 0.25 # washes a little more solid
F_GREEN_HUE = -9  # greens turned this many degrees towards bronze-olive
F_RED_SAT = 0.24  # the red belly this much less saturated (coral-rose)
F_RED_LIFT = 0.10 # ...and this much lighter
# the female in birds.webp coordinates (left bird with her tail); the male's
# long tail sweeps to the left further down, so this is a polygon, not x < 225
FEMALE_POLY = [(0, 40), (208, 40), (220, 200), (208, 265), (125, 300),
               (110, 440), (100, 545), (35, 545), (0, 420)]


def flat(im):
    a = im[..., 3:].astype(np.float32) / 255
    return (im[..., :3] * a + 255 * (1 - a)).astype(np.uint8)


def hue_sat(bgr):
    hsv = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV_FULL).astype(np.float32)
    return hsv[..., 0] * 360 / 256, hsv[..., 1], hsv[..., 2]


def tan_mask(bgr, alpha):
    """Tan twig / gold tendril / dry leaf colours (not the birds' plumage)."""
    h, s, v = hue_sat(bgr)
    return ((h > 18) & (h < 64) & (s > 25) & (v > 80) & (alpha > 10)).astype(np.float32)


def bird_mask(src, tree):
    """Where the cut-out's birds land on the painting (0..1), and the female
    part of it (0..1, soft edge)."""
    sift = cv2.SIFT_create()
    k1, d1 = sift.detectAndCompute(cv2.cvtColor(flat(src), cv2.COLOR_BGR2GRAY),
                                   (src[..., 3] > 128).astype(np.uint8))
    k2, d2 = sift.detectAndCompute(cv2.cvtColor(flat(tree), cv2.COLOR_BGR2GRAY), None)
    good = [a for a, b in cv2.BFMatcher().knnMatch(d1, d2, k=2) if a.distance < 0.75 * b.distance]
    p1 = np.float32([k1[m.queryIdx].pt for m in good])
    p2 = np.float32([k2[m.trainIdx].pt for m in good])
    M, inl = cv2.estimateAffinePartial2D(p1, p2, ransacReprojThreshold=2.0)
    print('  birds placed at scale %.3f, offset (%.1f, %.1f), %d matches'
          % (np.hypot(M[0, 0], M[1, 0]), M[0, 2], M[1, 2], int(inl.sum())))

    # plumage only: the cut-out's alpha without its tan twig and tendrils
    a = src[..., 3].astype(np.float32) / 255
    # keep the orange beaks and the yellow-green crests: they sit on the bodies
    body = np.zeros(a.shape, np.uint8)
    cv2.fillPoly(body, [np.array([(70, 60), (215, 45), (214, 200), (200, 244), (150, 252),
                                  (110, 262), (80, 240)], np.int32)], 1)
    cv2.fillPoly(body, [np.array([(180, 50), (240, 5), (360, 5), (395, 210), (330, 215),
                                  (262, 170)], np.int32)], 1)
    tan = tan_mask(src[..., :3], src[..., 3]) * (body == 0)
    tan = cv2.dilate(tan, np.ones((5, 5), np.uint8))
    a *= 1 - tan
    # the solid plumage, grown by a pixel so the soft edges are included too
    a = cv2.dilate(a, np.ones((3, 3), np.uint8))
    a = cv2.GaussianBlur(a, (0, 0), 0.8)
    H, W = tree.shape[:2]
    m = cv2.warpAffine(a, M, (W, H), flags=cv2.INTER_LINEAR,
                       borderMode=cv2.BORDER_CONSTANT, borderValue=0)
    # never touch the painting's own tan/brown bark or twigs under the birds
    m *= 1 - tan_mask(tree[..., :3], tree[..., 3]) * (m < 0.98)
    fem = np.zeros(a.shape, np.float32)
    cv2.fillPoly(fem, [np.array(FEMALE_POLY, np.int32)], 1)
    fem = cv2.GaussianBlur(fem, (0, 0), 5)          # soft transition
    f = cv2.warpAffine(fem, M, (W, H), flags=cv2.INTER_LINEAR,
                       borderMode=cv2.BORDER_CONSTANT, borderValue=0)
    return np.clip(m, 0, 1), np.clip(f, 0, 1)


def main():
    src_p, tree_p, out_p = sys.argv[1:4]
    k = float(sys.argv[4]) if len(sys.argv) > 4 else 1.0
    kf = float(sys.argv[5]) if len(sys.argv) > 5 else FEMALE
    src = cv2.imread(src_p, cv2.IMREAD_UNCHANGED)
    tree = cv2.imread(tree_p, cv2.IMREAD_UNCHANGED)
    print(tree_p)
    m, fem = bird_mask(src, tree)
    w = m * k * (fem + (1 - fem) * MALE)            # the male only gently
    wf = m * fem * kf                               # female extra, 0 on the male

    hsv = cv2.cvtColor(tree[..., :3], cv2.COLOR_BGR2HSV_FULL).astype(np.float32)
    hue = hsv[..., 0] * 360 / 256
    red = np.clip(1 - np.minimum(hue, 360 - hue) / 25, 0, 1)   # 1 at red, 0 past 25 deg
    green = np.clip(1 - np.abs(hue - 130) / 55, 0, 1)          # 1 at green, 0 past 75/185 deg
    wf1 = np.clip(wf, 0, 1.5)
    hue = (hue + F_GREEN_HUE * wf1 * green) % 360
    hsv[..., 0] = np.round(hue * 256 / 360) % 256
    sat = hsv[..., 1] * (1 + SAT * w + F_SAT * wf)
    sat *= 1 - F_RED_SAT * wf1 * red
    hsv[..., 1] = np.clip(sat, 0, 255)
    v = hsv[..., 2] / 255
    v *= 1 - (DEEPEN * w + F_DEEPEN * wf) * 4 * v * (1 - v)   # deepen mid-tones, keep highlights
    v += (1 - v) * F_RED_LIFT * wf1 * red                      # lighter, softer belly
    hsv[..., 2] = np.clip(v * 255, 0, 255)
    rgb = cv2.cvtColor(np.round(hsv).astype(np.uint8), cv2.COLOR_HSV2BGR_FULL)

    a = tree[..., 3].astype(np.float32) / 255
    a2 = 1 - (1 - a) ** (1 + (ALPHA_POW - 1) * np.clip(w, 0, 1.5)
                         + F_ALPHA_POW * np.clip(wf, 0, 2))
    a2 = np.where(a > 0.02, a2, a)                  # empty paper stays empty

    sel = (w + wf) > 1e-3
    out = tree.copy()
    out[..., :3][sel] = rgb[sel]
    out[..., 3][sel] = np.clip(np.round(a2 * 255), 0, 255).astype(np.uint8)[sel]
    # lossy like the originals (lossless doubles the size); re-encoding moves
    # the untouched pixels by about one level on average, which is invisible
    cv2.imwrite(out_p, out, [cv2.IMWRITE_WEBP_QUALITY, 92])
    print('  changed %d px -> %s' % (int(sel.sum()), out_p))


if __name__ == '__main__':
    main()
