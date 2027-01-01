"""Mend the female quetzal where she sits on the branch (opening-page trees).

In the painting her red belly stops short of the branch, leaving a pale gap,
and the branch right under her is washed out with a faint red smear, so her
body looks broken off at the perch. This closes the gap with her own belly
paint (cloned from just above) and repaints that short piece of branch with
the branch's own bark (cloned from a little further along), so she sits on
a solid branch with her tail hanging behind it.

The two paintings have different branches, so each has its own shapes, in
its own pixels.

Usage (from the repository root), after design/vivid_birds.py:
    python3 -I design/fix_female_perch.py static/img/wc/tree-wide-vivid.webp \
        static/img/wc/tree-tall-vivid.webp
Each file is mended in place. To undo, run vivid_birds.py again.
"""
import sys

import cv2
import numpy as np

# per painting: (polygon, clone offset dx, dy); each pixel inside takes the
# paint from (x + dx, y + dy)
PATCHES = {
    'tree-wide': [
        # the pale gap under her belly: belly paint from 18 px higher (above
        # her feet, so they are not copied)
        ([(760, 510), (782, 510), (800, 508), (809, 508), (809, 511), (797, 515), (780, 518), (766, 519), (759, 517)], 0, -18),
        # the washed-out branch with the red smear under her: bark from 40 px to the left
        ([(751, 517), (766, 519), (780, 518), (792, 516), (793, 523), (786, 528), (772, 531), (757, 532), (750, 528)], -40, 3),
    ],
    'tree-tall': [
        # the pale wedge between her belly and the thin branch, left of her foot
        ([(698, 1089), (703, 1084), (712, 1082), (722, 1081), (723, 1089)], 0, -12),
    ],
}


def mend(tree, patches):
    out = tree.copy()
    H, W = tree.shape[:2]
    for poly, dx, dy in patches:
        mask = np.zeros((H, W), np.uint8)
        cv2.fillPoly(mask, [np.round(np.float32(poly) * 4).astype(np.int32)], 255, lineType=cv2.LINE_AA, shift=2)
        k = cv2.GaussianBlur(mask.astype(np.float32) / 255, (0, 0), 0.9)[..., None]
        shift = np.float32([[1, 0, -dx], [0, 1, -dy]])   # moved(x) = out(x + d)
        moved = cv2.warpAffine(out, shift, (W, H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
        out = (moved.astype(np.float32) * k + out.astype(np.float32) * (1 - k)).round().astype(np.uint8)
    return out


def main():
    for f in sys.argv[1:]:
        key = next(k for k in PATCHES if k in f)
        tree = cv2.imread(f, cv2.IMREAD_UNCHANGED)
        cv2.imwrite(f, mend(tree, PATCHES[key]), [cv2.IMWRITE_WEBP_QUALITY, 92])
        print('mended', f)


if __name__ == '__main__':
    main()
