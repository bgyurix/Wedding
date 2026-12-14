# Paper-to-alpha: turn the cream paper transparent, keep the paint.
import sys, numpy as np
from PIL import Image
src, out = sys.argv[1], sys.argv[2]
im = np.asarray(Image.open(src).convert('RGB')).astype(np.float32)
# per-image paper colour = bright median
flat = im.reshape(-1,3); lum = flat.sum(1)
paper = np.median(flat[lum > np.percentile(lum, 70)], 0)
d = np.clip((paper - im) / np.maximum(paper, 1), 0, 1)       # how far below paper
a = d.max(2)
# also count saturation shifts brighter than paper (rare)
a = np.clip((a - 0.035) / 0.42, 0, 1) ** 0.9
a3 = np.maximum(a[..., None], 1e-3)
col = paper - (paper - im) / a3
col = np.clip(col, 0, 255)
rgba = np.dstack([col, a * 255]).astype(np.uint8)
Image.fromarray(rgba, 'RGBA').save(out)
print(out, paper)
