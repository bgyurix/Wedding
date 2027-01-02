"""The footer quince as one picture, with its original bird.

The footer quince was cut (design/cut.py + design/split_blooms.py) into a
branch layer and two flower layers, as they stood at commit 103b8b3. On the
page the flower layers were animated from bud to bloom, and their soft edges
doubled up with what the branch layer kept under them (petal bits, half a bud).
The page now shows this spray in full bloom from the start (`still: true`,
`blooms: []` in static/js/watercolor.js), so the layers are simply stacked back
into one picture: the flowers laid over the branch at their boxes, exactly as
split_blooms.py made them add up to the painting. Nothing is cut, painted over
or recoloured; the bird is the one painted on it.

Usage (from the repository root):
    python3 -I design/footer_quince.py
Writes static/img/wc/quince-low.webp.
"""
import io
import subprocess

import numpy as np
from PIL import Image

REV = '103b8b3'                  # the cut as the couple liked it ("nothing fades into nothing")
OUT = 'static/img/wc/quince-low.webp'
# the bloom boxes at REV, as fractions of the spray (x, y, w, h)
BLOOMS = [(0.1123, 0.3817, 0.3281, 0.3367), (0.5333, 0.59, 0.3105, 0.245)]


def layer(name):
    data = subprocess.run(['git', 'show', f'{REV}:static/img/wc/{name}.webp'],
                          check=True, capture_output=True).stdout
    return np.asarray(Image.open(io.BytesIO(data)).convert('RGBA'), np.float64) / 255


base = layer('quince-low')
H, W = base.shape[:2]
# premultiplied colour, so "over" is exact
out = np.dstack([base[..., :3] * base[..., 3:], base[..., 3:]])
for k, (x, y, w, h) in enumerate(BLOOMS):
    b = layer(f'quince-low-bloom{k + 1}')
    bh, bw = b.shape[:2]
    X, Y = round(x * W), round(y * H)
    assert (bw, bh) == (round(w * W), round(h * H)), (k, bw, bh)
    src = np.dstack([b[..., :3] * b[..., 3:], b[..., 3:]])
    dst = out[Y:Y + bh, X:X + bw]
    out[Y:Y + bh, X:X + bw] = src + dst * (1 - b[..., 3:])

A = out[..., 3:]
rgb = np.where(A > 0, out[..., :3] / np.maximum(A, 1e-9), 0)
img = np.dstack([rgb, A]) * 255
Image.fromarray(np.rint(img).clip(0, 255).astype(np.uint8), 'RGBA').save(
    OUT, 'WEBP', quality=90, method=6, alpha_quality=95)
print('wrote', OUT, f'{W}x{H}')
