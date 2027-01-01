"""Give the female quetzal's folded wing a natural tip (tall opening tree).

In tree-tall-vivid.webp the grey-brown primaries of her folded wing stop on
a straight diagonal line (about (673, 1060) to (691, 1073)): the cut-out of
the bird sliced the wing tip off, leaving a blunt end, a see-through gap
between the wing and her belly, and a thin stray green line hanging from the
cut down to the branch. This paints the missing tip back: two staggered
pointed primary tips, the longer one reaching just above the thin branch,
filled with her own wing paint cloned from higher up the wing along the
feather direction, opaque with a soft 1-2 px edge. It covers the stray line
and the gap; the belly mend from fix_female_perch.py, the branch, the twig
and the tail are left as they are.

Usage (from the repository root), after design/vivid_birds.py and
design/fix_female_perch.py:
    python3 -I design/fix_female_wing_tall.py static/img/wc/tree-tall-vivid.webp
The file is edited in place (WebP quality 92). It is idempotent: if the tip
is already there (the pixels below the old cut are opaque) it does nothing.
To undo, run vivid_birds.py and fix_female_perch.py again.
"""
import sys

import cv2
import numpy as np

# the missing tip, below the old cut line; the top edge sits 1-2 px inside
# the old wing so the seam is blended away
TIP = [(673.5, 1055), (691, 1070), (696, 1068), (700, 1063), (699, 1068),
       (696, 1075), (692.5, 1081), (688.5, 1085.5), (687, 1083),
       (685.5, 1079.5), (683.5, 1085), (681, 1089), (679.5, 1086),
       (677.5, 1080), (675.5, 1073), (674, 1065), (673.3, 1059)]
# each pixel of the tip takes the paint from (x + DX, y + DY): up the wing,
# along its long axis (the primaries run from the shoulder down-left)
DX, DY = 10, -19
# below the old cut: transparent before the fix, opaque after
PROBE = (684, 1079)


def fix(img):
    H, W = img.shape[:2]
    if img[PROBE[1], PROBE[0], 3] > 200:
        return None
    mask = np.zeros((H, W), np.uint8)
    cv2.fillPoly(mask, [np.round(np.float32(TIP) * 4).astype(np.int32)], 255,
                 lineType=cv2.LINE_AA, shift=2)
    k = cv2.GaussianBlur(mask.astype(np.float32) / 255, (0, 0), 0.8)
    shift = np.float32([[1, 0, -DX], [0, 1, -DY]])
    src = cv2.warpAffine(img, shift, (W, H), flags=cv2.INTER_LINEAR,
                         borderMode=cv2.BORDER_REPLICATE).astype(np.float32)
    # the tips darken a little, as the painted primaries do towards their ends
    yy = np.arange(H, dtype=np.float32)[:, None]
    shade = 1 - 0.12 * np.clip((yy - 1066) / 22, 0, 1)
    src[..., :3] *= shade[..., None]
    # and a slightly darker rim along the new outline, like the painted edge
    # of the wing above
    inner = cv2.erode(mask, np.ones((3, 3), np.uint8), iterations=2)
    rim = cv2.GaussianBlur((mask > 127).astype(np.float32) - (inner > 127), (0, 0), 0.7)
    rim *= (yy > 1060)
    src[..., :3] *= (1 - 0.15 * np.clip(rim, 0, 1))[..., None]
    # paint the tip over what is there (over the belly, over the paper)
    out = img.astype(np.float32)
    a0 = out[..., 3] / 255
    ak = k  # the new paint is opaque
    a = ak + a0 * (1 - ak)
    rgb = (src[..., :3] * ak[..., None] + out[..., :3] * (a0 * (1 - ak))[..., None]) \
        / np.maximum(a, 1e-6)[..., None]
    out[..., :3] = np.where(a[..., None] > 0, rgb, out[..., :3])
    out[..., 3] = a * 255
    return out.round().clip(0, 255).astype(np.uint8)


def main():
    for f in sys.argv[1:]:
        img = cv2.imread(f, cv2.IMREAD_UNCHANGED)
        out = fix(img)
        if out is None:
            print('already fixed', f)
            continue
        cv2.imwrite(f, out, [cv2.IMWRITE_WEBP_QUALITY, 92])
        print('fixed', f)


if __name__ == '__main__':
    main()
