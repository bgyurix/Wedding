"""Sprays with a bird, each as one picture of its original layers.

Each watercolor spray was cut (design/cut.py + design/split_blooms.py) into a
branch layer and flower layers, as they stood at commit 103b8b3 (the cut the
couple liked: nothing fades into nothing). On the page watercolor.js turns the
flower layers from a small bud into the flower. Where a flower's box takes in
part of a bird, or twigs and leaves that the branch layer lacks, those parts
turned and shrank with the bud: the bird's feet and tail showed twice, or a
block next to the bird looked cut out until the flower had opened.

So for these sprays the layers are simply stacked back into one picture: the
flowers laid over the branch at their boxes, exactly as split_blooms.py made
them add up to the painting. Nothing is cut, painted over or recoloured; each
bird is the one painted on it. On the page these sprays have `blooms: []` in
static/js/watercolor.js (the branch still grows in with its mask sweep).

  quince       the hero's left spray (its red sunbird's feet and tail were in bloom 2)
  quince-top   the hero's right spray (twigs beside the bird were in bloom 1)
  quince-low   the footer spray (its bloom edges doubled with leftovers on the branch)

Usage (from the repository root):
    python3 -I design/merge_blooms.py [name ...]
Writes static/img/wc/<name>.webp for each (all three if none given).
"""
import io
import subprocess
import sys

import numpy as np
from PIL import Image

REV = '103b8b3'
# the bloom boxes at REV, as fractions of the spray (x, y, w, h)
SPRAYS = {
    'quince':     [(0.0033, 0.2754, 0.3672, 0.2723), (0.3426, 0.6754, 0.3066, 0.2723)],
    'quince-top': [(0.7446, 0.3541, 0.2554, 0.2527)],
    'quince-low': [(0.1123, 0.3817, 0.3281, 0.3367), (0.5333, 0.59, 0.3105, 0.245)],
}


def layer(name):
    data = subprocess.run(['git', 'show', f'{REV}:static/img/wc/{name}.webp'],
                          check=True, capture_output=True).stdout
    return np.asarray(Image.open(io.BytesIO(data)).convert('RGBA'), np.float64) / 255


def merge(name):
    base = layer(name)
    H, W = base.shape[:2]
    # premultiplied colour, so "over" is exact
    out = np.dstack([base[..., :3] * base[..., 3:], base[..., 3:]])
    for k, (x, y, w, h) in enumerate(SPRAYS[name]):
        b = layer(f'{name}-bloom{k + 1}')
        bh, bw = b.shape[:2]
        X, Y = round(x * W), round(y * H)
        assert (bw, bh) == (round(w * W), round(h * H)), (name, k, bw, bh)
        src = np.dstack([b[..., :3] * b[..., 3:], b[..., 3:]])
        out[Y:Y + bh, X:X + bw] = src + out[Y:Y + bh, X:X + bw] * (1 - b[..., 3:])
    A = out[..., 3:]
    rgb = np.where(A > 0, out[..., :3] / np.maximum(A, 1e-9), 0)
    path = f'static/img/wc/{name}.webp'
    Image.fromarray(np.rint(np.dstack([rgb, A]) * 255).clip(0, 255).astype(np.uint8), 'RGBA').save(
        path, 'WEBP', quality=90, method=6, alpha_quality=95)
    print('wrote', path, f'{W}x{H}')


for name in sys.argv[1:] or SPRAYS:
    merge(name)
