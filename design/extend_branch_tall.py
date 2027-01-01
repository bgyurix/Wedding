"""Lengthen the vertical cherry branch on the phone opening picture.

The couple asked for the upright branch on the left of the save-the-date's
first screen (static/img/wc/tree-tall*.webp) to reach a little lower. This
moves the branch's broken-off lower end down by D pixels and fills the gap
with a piece of the same branch from higher up (stem with its blossoms and
buds), nudged sideways so the stem lines up, with soft seams. The leaf and
the side branch at the junction stay where they are.

Usage (from the repository root), once per file:
    python3 -I design/extend_branch_tall.py static/img/wc/tree-tall.webp static/img/wc/tree-tall-vivid.webp
"""
import sys

import cv2
import numpy as np

CUT = 1150            # the branch is cut here (below the junction and its leaf)
D = 186               # ...and its end moved this far down (the piece ends on an empty row)
STUB_X1 = 72          # the stem below the cut lies within x < 72
SRC_Y = 800           # the stem piece that fills the gap starts here (stem only at both ends)
SRC_DX = 20           # ...and this far right of where it goes (the stem leans)
PIECE_W = 150         # wide enough to hold its blossoms whole
SEAM = 4              # soft seams above and below, px


def over(top, bottom):
    """Straight-alpha 'over' of two float RGBA images."""
    ta, ba = top[..., 3:] / 255, bottom[..., 3:] / 255
    oa = ta + ba * (1 - ta)
    rgb = (top[..., :3] * ta + bottom[..., :3] * ba * (1 - ta)) / np.maximum(oa, 1e-6)
    return np.dstack([rgb, oa * 255])


def extend(img):
    h, w = img.shape[:2]
    f = img.astype(np.float32)
    o = f.copy()
    # 1. the stub below the cut moves down by D (its old place is cleared)
    stub = f[CUT:h - D, 0:STUB_X1].copy()
    o[CUT:h, 0:STUB_X1] = 0
    o[CUT + D:h, 0:STUB_X1] = stub
    # 2. a piece of the branch from higher up goes into the gap, UNDER what is
    #    already there (the junction's leaf and blossoms stay on top)
    piece = f[SRC_Y - SEAM:SRC_Y + D + SEAM, SRC_DX:SRC_DX + PIECE_W].copy()
    ph = piece.shape[0]
    a = np.ones(ph, np.float32)
    a[:2 * SEAM] = np.linspace(0, 1, 2 * SEAM)
    a[-2 * SEAM:] = np.linspace(1, 0, 2 * SEAM)
    piece[..., 3] *= a[:, None]
    y0 = CUT - SEAM
    o[y0:y0 + ph, 0:PIECE_W] = over(o[y0:y0 + ph, 0:PIECE_W], piece)
    return np.clip(o, 0, 255).round().astype(np.uint8)


def main():
    for path in sys.argv[1:]:
        img = cv2.imread(path, cv2.IMREAD_UNCHANGED)
        cv2.imwrite(path, extend(img), [cv2.IMWRITE_WEBP_QUALITY, 92])
        print('extended', path)


if __name__ == '__main__':
    main()
