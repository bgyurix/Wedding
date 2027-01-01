"""Split the dragonfly cut-out into a body layer and two wing layers.

The dragonfly (static/img/wc/dragonfly.webp, made by design/cut_dragonfly.py)
is painted from the side: head and thorax on the left, the abdomen running
down to the right, and the two wings of the near side rising up and to the
right from the wing roots at the back of the thorax. The forewing is the
upper, steeper one; the hindwing the lower, wider one. They only overlap
close to their roots.

The page stacks the three layers and gives the wings a quick flick about
their roots (static/js/watercolor.js). So:
  - body:  head, thorax, legs and abdomen, with the whole thorax kept intact
           (the wings are attached on top of it, nothing is cut out of it);
  - fore:  everything above/left of a line between the two wings;
  - hind:  everything below/right of it.
The wing layers also keep a small disc of the thorax around the roots, so a
turned wing never shows a gap at its hinge. The boundaries are feathered by
a pixel or two, and every layer has the same canvas as dragonfly.webp, so
they line up exactly.

Usage: python3 -I design/split_dragonfly.py [SRC.webp] [OUT_DIR]
  defaults: static/img/wc/dragonfly.webp static/img/wc
  writes OUT_DIR/dragonfly-body.webp, dragonfly-wing-fore.webp,
         dragonfly-wing-hind.webp
"""
import os
import sys
import numpy as np
from PIL import Image
from scipy import ndimage

SRC = sys.argv[1] if len(sys.argv) > 1 else 'static/img/wc/dragonfly.webp'
OUT = sys.argv[2] if len(sys.argv) > 2 else 'static/img/wc'

# Coordinates in px of the 299 x 352 cut-out.
THORAX_END = 72                      # the wings start right of this
# below this line (and left of THORAX_END) is body: abdomen and legs
BODY_EDGE = [(72, 192), (86, 198), (100, 204), (140, 206), (300, 207)]
# between the wings: forewing above/left, hindwing below/right
WING_SPLIT = [(66, 194), (118, 152), (170, 110), (205, 86), (255, 35), (290, 0)]
HINGE = (74, 188)                    # wing roots (matches the CSS origin)
HINGE_R = 7                          # thorax disc kept under the wing roots
FEATHER = 1.2                        # px


def line_y(pts, x):
    xs, ys = zip(*pts)
    return np.interp(x, xs, ys)


def line_x(pts, y):
    # WING_SPLIT runs upwards: interpolate x for a given y
    ys, xs = zip(*sorted((p[1], p[0]) for p in pts))
    return np.interp(y, ys, xs)


im = Image.open(SRC).convert('RGBA')
a = np.asarray(im).astype(np.float32)
h, w = a.shape[:2]
yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)

body = (xx < THORAX_END) | (yy > line_y(BODY_EDGE, xx))
fore = ~body & (xx < line_x(WING_SPLIT, yy))
hind = ~body & ~fore


def soft(mask):
    return np.clip(ndimage.gaussian_filter(mask.astype(np.float32), FEATHER), 0, 1)


wb, wf, wh = soft(body), soft(fore), soft(hind)
tot = np.maximum(wb + wf + wh, 1e-6)
wb, wf, wh = wb / tot, wf / tot, wh / tot
# body pixels stay whole in the body layer (the wings lie on top of it)
wb = np.maximum(wb, body.astype(np.float32))
# the wing roots reach a little into the thorax
root = soft(np.hypot(xx - HINGE[0], yy - HINGE[1]) < HINGE_R)
wf = np.maximum(wf, root * (yy < HINGE[1] + 2))
wh = np.maximum(wh, root * (yy >= HINGE[1] - 4))

os.makedirs(OUT, exist_ok=True)
for name, wt in (('body', wb), ('wing-fore', wf), ('wing-hind', wh)):
    layer = a.copy()
    layer[..., 3] *= np.clip(wt, 0, 1)
    layer[layer[..., 3] < 1, :] = 0              # drop colour of empty pixels
    out = Image.fromarray(np.round(layer).astype(np.uint8), 'RGBA')
    path = os.path.join(OUT, f'dragonfly-{name}.webp')
    out.save(path, 'WEBP', quality=86, method=6, alpha_quality=90)
    print(path, os.path.getsize(path), 'bytes')
