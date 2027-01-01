"""Finish the female quetzal's wing tip in the wide opening-page tree.

In tree-wide-vivid.webp the grey-brown primaries of her folded wing stop in
a straight diagonal cut a little above the branch (about x 750-767,
y 495-503), as if the cut-out had sliced the tip off. Under the cut there
is a thin stray green line, a speck of bare paper and a washed-out smear
down to the branch. This paints the rest of the wing: the primaries go on
along their own direction and taper to a point that slips behind the
branch, filled with the wing's own paint cloned from a little further up
the same feathers (so the streaks, colours and the pale rim against the
belly carry on). The stray line, the paper speck and the smear are covered
by it.

Usage (from the repository root), after design/vivid_birds.py and
design/fix_female_perch.py, exactly once:
    python3 -I design/fix_female_wing_wide.py static/img/wc/tree-wide-vivid.webp
The file is mended in place. The script refuses to run twice (it checks
that the old cut is still there); to redo it, run vivid_birds.py and
fix_female_perch.py again first.
"""
import sys

import cv2
import numpy as np

# (polygon, clone offset dx, dy, mask blur sigma); each pixel inside takes the
# paint of (x + dx, y + dy), applied in order. The offset runs back up the primaries (they
# point down and to the left), so the clone continues each feather.
PATCHES = [
    # the missing tip, lower half: from a little under the cut down to the
    # top of the branch (about y 516 here), narrowing to a point; paint from
    # 20 px up the feathers
    ([(749.5, 503), (750.5, 507), (752.5, 511.5), (755, 515.5), (757, 518.5),
      (758.5, 515.5), (761.5, 511), (765, 506), (767, 503)], 12, -20, 0.8),
    # the upper half, right under the straight cut: paint from only 10 px up
    # the feathers, so no green from higher on the wing comes down with it
    ([(752, 492), (751, 496), (750.5, 502), (750.5, 507), (758, 508), (765, 507),
      (768.5, 500.5), (770.5, 496), (765, 496), (758, 493.5)], 6, -10, 0.8),
]

# below the old cut, at the stray line's gap: fully transparent before the fix
CHECK = (764, 506)


def mend(tree):
    out = tree.copy()
    H, W = tree.shape[:2]
    for poly, dx, dy, sig in PATCHES:
        mask = np.zeros((H, W), np.uint8)
        cv2.fillPoly(mask, [np.round(np.float32(poly) * 4).astype(np.int32)], 255,
                     lineType=cv2.LINE_AA, shift=2)
        k = cv2.GaussianBlur(mask.astype(np.float32) / 255, (0, 0), sig)[..., None]
        shift = np.float32([[1, 0, -dx], [0, 1, -dy]])   # moved(x) = out(x + d)
        moved = cv2.warpAffine(out, shift, (W, H), flags=cv2.INTER_LINEAR,
                               borderMode=cv2.BORDER_REPLICATE)
        out = (moved.astype(np.float32) * k + out.astype(np.float32) * (1 - k)).round().astype(np.uint8)
    return out


def main():
    for f in sys.argv[1:]:
        if 'tree-wide' not in f:
            sys.exit(f'{f}: this fix is only for tree-wide-vivid.webp')
        tree = cv2.imread(f, cv2.IMREAD_UNCHANGED)
        x, y = CHECK
        if tree[y, x, 3] > 60:
            sys.exit(f'{f}: wing tip already mended (run vivid_birds.py and '
                     'fix_female_perch.py again to start over)')
        cv2.imwrite(f, mend(tree), [cv2.IMWRITE_WEBP_QUALITY, 92])
        print('mended', f)


if __name__ == '__main__':
    main()
