"""Lift the two sunbirds off the countdown sprays, so they can fly in.

Painting 4 (design/paintings/4-two-sunbirds.webp) has a sunbird on each of the
two sprays the countdown section uses: a green-and-red one perched on the
'quince' branch (it looks up to the right) and a long-tailed blue-green one on
the 'quince-top' branch (it looks down to the left). static/js/watercolor.js
used to reveal them half-painted by the branch's growing mask; now each bird is
its own layer that flies in once its branch has grown and lands on the perch.

For each bird this:
  1. adds the spray's layers back together (branch + bloom images, as the page
     shows them fully grown);
  2. takes the bird out: everything inside a hand-drawn outline, except the
     visible branch between its feet;
  3. mends the branch where the bird covered it, by cloning the bark along the
     branch's own line from the part next to it (the branch is straight or only
     gently curved there, so the copy lines up), and leaves the paper clear
     everywhere else; the feet stay with the bird and grip the mended branch;
  4. writes the spray back. Where the outline reaches into a bloom's box (the
     red bird's feet and tail lie in the box of quince-bloom2), the mended
     pixels go into the bloom image and the branch image is cleared there, so
     nothing is doubled or missing once the flower is open (the bird only lands
     then). Outside the outline both images are left exactly as they were;
  5. splits the bird into three layers of the same size that stack exactly:
     tail (bottom), body with head and feet, and the folded wing (top), so the
     wing can beat in flight and fold on landing and the tail can flick. The
     body layer keeps the folded wing too: under the lifted near wing it
     reads as the far wing, so a beating wing never shows a hole.

Run it after design/cut.py and design/split_blooms.py (it works on their
output: the current static/img/wc/quince*.webp). Running it twice would find no
bird to lift, so run it on fresh copies from those two scripts.

Usage: python3 -I design/cut_sunbirds.py [IMG_DIR] [OUT_DIR]
  defaults: static/img/wc static/img/wc
  writes OUT_DIR/quince.webp, quince-bloom2.webp, quince-top.webp and
         sunbird-{left,right}-{tail,body,wing}.webp, and prints the visitor
         boxes and pivots for SPRAYS in static/js/watercolor.js
"""
import os
import sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

IMG = sys.argv[1] if len(sys.argv) > 1 else 'static/img/wc'
OUT = sys.argv[2] if len(sys.argv) > 2 else 'static/img/wc'

# Bloom boxes as in SPRAYS (watercolor.js), as fractions of the spray.
BLOOMS = {
    'quince': [(0.0033, 0.2754, 0.3672, 0.2723), (0.3426, 0.6754, 0.3066, 0.2723)],
    'quince-top': [(0.7446, 0.3541, 0.2554, 0.2527)],
}

# Everything in px of the spray image.
#   outline:  the bird, with its legs, feet and tail (and keep: what lies
#             inside it but is not the bird);
#   feet:     (x, y, r) discs: the toes that grip the branch (bird layer);
#   branches: the centre line of each branch the bird covers, its half width,
#             where along it the bird hides it ('hidden': x ranges, 'strokes':
#             outlines of thin tail strokes across it, plus the feet), and the
#             clone step along the line (px in x, sign = side; None: the
#             nearest bark on either side, for thin strokes; 'profile': paint
#             the branch in from its cross-section on either side; 'bare': where
#             it showed between the feet, it is painted in too, so it matches);
#   wing:     the folded wing (its own layer), tail: the tail (its own layer);
#   pivots:   feet (the whole bird dips and turns about them), shoulder (the
#             wing turns about it), tail root.
BIRDS = {
    'sunbird-left': dict(
        spray='quince',
        outline=[(353, 287), (351, 296), (328, 318), (323, 330), (323, 352), (322, 381), (312, 409),
                 (297, 426), (279, 437), (270, 452), (278, 465), (282, 474), (280, 486), (263, 486),
                 (257, 473), (262, 463), (255, 453), (253, 463), (246, 468), (234, 465), (231, 455),
                 (227, 460), (216, 482), (206, 502), (198, 522), (196, 548), (187, 550), (175, 558),
                 (150, 563), (145, 540), (155, 508), (186, 490), (193, 470), (195, 459), (210, 432),
                 (226, 408), (239, 383), (256, 356), (273, 332), (288, 316), (304, 303), (318, 299),
                 (331, 295)],
        # not the bird: a bud on the branch just under the wing's tip
        keep=[[(196, 417), (210, 417), (210, 428), (196, 428)]],
        feet=[(244, 457, 7.5), (270, 476, 8.5)],
        branches=[dict(line=[(140, 393.9), (300, 491.8)], hw=4.6, hidden=[(215, 234)], step=-38,
                       strokes=[[(206, 442), (213, 426), (216, 426), (216, 442)]]),
                  # the lower branch, where the tail tips lie across it
                  dict(line=[(120, 490.2), (250, 603.4)], hw=6.5, hidden=[], step=None,
                       strokes=[[(173, 512), (177, 514), (165, 545), (160, 543)],
                                [(173, 532), (190, 530), (195, 537), (191, 545), (175, 542)]])],
        wing=[(289, 338), (296, 352), (296, 372), (286, 392), (268, 410), (248, 428), (228, 446),
              (212, 459), (198, 466), (194, 460), (206, 438), (222, 412), (238, 386), (256, 360),
              (272, 343)],
        tail=[(231, 445), (228, 460), (216, 484), (206, 504), (198, 524), (197, 550), (187, 552),
              (175, 560), (152, 562), (156, 543), (172, 515), (186, 489), (195, 462), (205, 446),
              (218, 438)],
        pivots=dict(feet=(257, 466), shoulder=(284, 350), tail=(215, 452)),
    ),
    'sunbird-right': dict(
        spray='quince-top',
        outline=[(131, 215), (140, 200), (152, 188), (154, 170), (163, 150), (172, 136), (180, 129),
                 (195, 123), (210, 125), (222, 131), (230, 141), (262, 160), (290, 182), (312, 203),
                 (328, 226), (338, 250), (346, 272), (358, 295), (370, 322), (381, 350), (381, 460),
                 (378, 500), (372, 530), (350, 548), (334, 546), (320, 500), (305, 468), (302, 455),
                 (315, 420), (322, 380), (318, 330), (300, 292), (282, 266), (266, 246), (262, 240),
                 (266, 246), (258, 243), (248, 241), (238, 238), (240, 246), (234, 250), (219, 250),
                 (214, 243), (220, 233), (230, 226), (228, 219), (205, 206), (185, 196), (165, 200),
                 (145, 208)],
        # not the bird: the leaf to the right of the tail and its pale stalk
        # (pale: only its pale pixels, as a tail strand crosses the stalk)
        keep=[('pale', [(348, 440), (353, 442), (380, 398), (375, 394)]),
              [(383, 335), (420, 335), (420, 480), (383, 480)]],
        feet=[(227, 241, 8), (257, 233.5, 8)],
        branches=[dict(line=[(185, 262), (200, 251), (220, 241), (240, 235), (270, 229.5),
                             (308, 226.5), (340, 223), (360, 223)],
                       hw=4.4, hidden=[(218, 314)], bare=[(236, 249)], step='profile')],
        wing=[(215, 168), (240, 158), (266, 170), (292, 190), (313, 210), (330, 235), (338, 262),
              (330, 268), (312, 256), (290, 240), (268, 225), (248, 212), (228, 198), (214, 186)],
        tail=[(300, 236), (322, 246), (340, 262), (354, 292), (369, 330), (379, 370), (382, 420),
              (380, 470), (377, 510), (374, 547), (365, 547), (366, 505), (365, 470), (361, 440),
              (346, 421), (335, 456), (322, 472), (316, 466), (328, 438), (334, 400), (329, 360),
              (317, 320), (299, 290), (286, 268), (284, 250)],
        pivots=dict(feet=(242, 240), shoulder=(228, 180), tail=(300, 248)),
    ),
}


def load(path):
    return np.asarray(Image.open(path).convert('RGBA')).astype(np.float32) / 255


def save(rgba, path, q=84):
    a = rgba[..., 3:]
    rgb = np.where(a > 1 / 255, rgba[..., :3], 0)
    arr = np.dstack([rgb, a])
    Image.fromarray(np.round(np.clip(arr, 0, 1) * 255).astype(np.uint8), 'RGBA').save(
        path, 'WEBP', quality=q, method=6, alpha_quality=100)
    print(' ', path, os.path.getsize(path), 'bytes')


def poly_mask(pts, w, h):
    m = Image.new('L', (w, h), 0)
    ImageDraw.Draw(m).polygon([tuple(p) for p in pts], fill=255)
    return np.asarray(m) > 127


def hsv(rgb):
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    mx, mn = rgb.max(-1), rgb.min(-1)
    d = mx - mn + 1e-6
    hh = np.where(mx == r, ((g - b) / d) % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) * 60
    return hh, d / (mx + 1e-6), mx


def centre(line, x):
    xs, ys = zip(*line)
    return np.interp(x, xs, ys)


def spray_layers(name):
    stem = load(f'{IMG}/{name}.webp')
    H, W = stem.shape[:2]
    blooms = []
    for k, (fx, fy, fw, fh) in enumerate(BLOOMS[name], start=1):
        x, y, w, h = round(fx * W), round(fy * H), round(fw * W), round(fh * H)
        b = load(f'{IMG}/{name}-bloom{k}.webp')
        assert b.shape[:2] == (h, w), (name, k, b.shape, (h, w))
        blooms.append(((x, y, w, h), b))
    return stem, blooms


def composite(stem, blooms):
    """Premultiplied colour and alpha of the fully grown spray."""
    A = stem[..., 3].copy()
    P = stem[..., :3] * A[..., None]
    for (x, y, w, h), b in blooms:
        ab = b[..., 3]
        P[y:y + h, x:x + w] = b[..., :3] * ab[..., None] + P[y:y + h, x:x + w] * (1 - ab[..., None])
        A[y:y + h, x:x + w] = ab + A[y:y + h, x:x + w] * (1 - ab)
    return P, A


def lift(cfg, P, A):
    """Returns the bird (premultiplied colour, alpha) and the mended spray."""
    H, W = A.shape
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    # the outline is drawn close; a few px more take the faint edge of the wash
    # along the bird's back, but never a petal
    G = poly_mask(cfg['outline'], W, H)
    hh, s, v = hsv(P / np.maximum(A, 1e-4)[..., None])
    petal = ((hh > 330) | (hh < 14)) & (s > 0.3) & (v > 0.5) & (A > 0.3) & ~G
    G = ndimage.binary_dilation(G, iterations=4) & ~ndimage.binary_dilation(petal, iterations=2)
    for pts in cfg.get('keep', []):
        if pts[0] == 'pale':
            G &= ~(poly_mask(pts[1], W, H) & (v > 0.62) & (hh < 90))
        else:
            G &= ~poly_mask(pts, W, H)
    feet = np.zeros((H, W), bool)
    for fx, fy, r in cfg['feet']:
        feet |= np.hypot(xx - fx, yy - fy) <= r

    bird = G.astype(np.float32)                    # how much of each pixel is bird
    hidden_all = np.zeros((H, W), bool)
    bare_all = np.zeros((H, W), bool)
    fill_P, fill_A = P.copy(), A.copy()

    for br in cfg['branches']:
        yc = centre(br['line'], xx)
        band = np.abs(yy - yc) <= br['hw'] + 0.5
        wide = np.abs(yy - yc) <= br['hw'] + 1.5
        along = np.zeros((H, W), bool)
        for x0, x1 in br['hidden']:
            along |= (xx >= x0) & (xx <= x1)
        for pts in br.get('strokes', []):
            along |= poly_mask(pts, W, H)
        hidden = band & (along | feet) & G
        visible = band & G & ~hidden
        bird[visible] = 0                          # the branch between the feet stays
        if br['step'] == 'profile':
            # paint it in: the branch's cross-section (colour and cover against
            # the distance from its centre line), taken from the bark just
            # before and just after the hidden part and blended along it, with
            # a faint grain; no knot is copied twice
            (x0, x1), = br['hidden']
            off = yy - yc
            bins = np.arange(-br['hw'] - 1, br['hw'] + 1.01, 0.5)

            def profile(xa, xb):
                sel = band & (xx >= xa) & (xx < xb) & ~hidden
                idx = np.digitize(off[sel], bins)
                pa = np.array([A[sel][idx == i].mean() if (idx == i).any() else 0 for i in range(1, len(bins))])
                pc = np.array([P[sel][idx == i].mean(0) if (idx == i).any() else np.zeros(3) for i in range(1, len(bins))])
                return pa, pc
            la, lc = profile(x0 - 14, x0)
            ra, rc = profile(x1, x1 + 14)
            mid = (bins[1:] + bins[:-1]) / 2
            ys, xs = np.nonzero(hidden)
            t = np.clip((xs - x0) / max(1, x1 - x0), 0, 1)
            t = t * t * (3 - 2 * t)
            o = off[ys, xs]
            a_l, a_r = np.interp(o, mid, la), np.interp(o, mid, ra)
            c_l = np.stack([np.interp(o, mid, lc[:, k]) for k in range(3)], -1)
            c_r = np.stack([np.interp(o, mid, rc[:, k]) for k in range(3)], -1)
            rng = np.random.default_rng(4)
            grain = ndimage.gaussian_filter1d(rng.normal(0, 1, W), 2.5)[xs] * 0.05
            a = a_l * (1 - t) + a_r * t
            c = (c_l * (1 - t[:, None]) + c_r * t[:, None]) / np.maximum(a, 1e-4)[:, None]
            a = np.clip((a - 0.12) / 0.72, 0, 1)             # averaging softened the edges
            a = a * a * (3 - 2 * a)
            speck = ndimage.gaussian_filter(rng.normal(0, 1, (H, W)), 0.8)[ys, xs] * 0.035
            fill_A[ys, xs] = a
            fill_P[ys, xs] = np.clip(c * (1 + grain[:, None] + speck[:, None]), 0, 1) * a[:, None]
            todo = np.zeros_like(hidden)
        else:
            # clone along the line: source = the same place on the branch, step px on
            # (or, for thin strokes across it, the nearest bark on either side)
            steps = [br['step']] * 8 if br['step'] else [d * sg for d in range(2, 16) for sg in (1, -1)]
            known = ~hidden
            todo = hidden.copy()
            for step in steps:
                if not todo.any():
                    break
                ys, xs = np.nonzero(todo)
                sx = xs + step
                sy = np.round(ys + centre(br['line'], sx) - centre(br['line'], xs)).astype(int)
                ok = (sx >= 0) & (sx < W) & (sy >= 0) & (sy < H)
                ok[ok] &= known[sy[ok], sx[ok]] & wide[sy[ok], sx[ok]]
                ty, tx, fy_, fx_ = ys[ok], xs[ok], sy[ok], sx[ok]
                fill_P[ty, tx] = fill_P[fy_, fx_]
                fill_A[ty, tx] = fill_A[fy_, fx_]
                known[ty, tx] = True
                todo[ty, tx] = False
        assert not todo.any(), 'clone source missing'
        hidden_all |= hidden
        for x0, x1 in br.get('bare', []):
            bare_all |= hidden & (xx >= x0) & (xx <= x1) & ~feet

    # where the branch was mended, the bird is only what differs from the
    # mended bark: the least cover of paint that, laid over the bark, gives the
    # painting. Feathers and toes differ a lot and stay whole; bark that showed
    # between them differs little and stays on the branch.
    f = np.clip(fill_P, 1e-4, 1)
    bounds = [np.clip(1 - P / f, 0, 1), np.clip((P - fill_P) / np.maximum(1 - fill_P, 1e-4), 0, 1)]
    ab = np.max(np.maximum(*bounds), axis=-1)
    ab = np.maximum(ab, np.clip((A - fill_A) / np.maximum(1 - fill_A, 1e-4), 0, 1))
    w = np.clip((ab - 0.18) / 0.3, 0, 1)
    w = w * w * (3 - 2 * w)
    bird = np.where(hidden_all, np.where(bare_all, 0, w), bird)
    # a petal edge beside a foot belongs to the flower
    bird = np.where(feet & ((hh > 330) | (hh < 14)) & (s > 0.35) & (v > 0.5), 0, bird)

    bird = ndimage.gaussian_filter(bird, 0.5) * G   # no hard seam inside the outline
    bA = A * bird
    bP = P * bird[..., None]
    # the mended spray: paper where the bird was, the cloned branch where it hid it
    mA = np.where(G, A * (1 - bird), A)
    mP = np.where(G[..., None], P * (1 - bird[..., None]), P)
    mA = np.where(hidden_all, fill_A, mA)
    mP = np.where(hidden_all[..., None], fill_P, mP)
    # crumbs of the bird's edge left beside the branch
    lab, n = ndimage.label(mA > 0.02)
    if n:
        size = ndimage.sum(np.ones_like(mA), lab, index=np.arange(1, n + 1))
        crumbs = np.isin(lab, 1 + np.nonzero(size < 40)[0]) & G
        # and dark specks that only touch the branch through a faint wash
        lab2, n2 = ndimage.label(mA > 0.2)
        size2 = ndimage.sum(np.ones_like(mA), lab2, index=np.arange(1, n2 + 1))
        crumbs |= np.isin(lab2, 1 + np.nonzero(size2 < 12)[0]) & G & ~hidden_all
        mA = np.where(crumbs, 0, mA)
        mP = np.where(crumbs[..., None], 0, mP)
        bird = np.where(crumbs, 1, bird)
        bA = A * bird
        bP = P * bird[..., None]
    return bP, bA, mP, mA, G


def write_spray(name, stem, blooms, mP, mA, G):
    """Put the mended composite back into the branch and bloom images."""
    H, W = mA.shape
    s = stem.copy()
    in_bloom = np.zeros((H, W), bool)
    new_blooms = []
    for (x, y, w, h), b in blooms:
        g = G[y:y + h, x:x + w]
        # only a bloom the bird really lay on (not just paper at its box's edge)
        g = g if (b[..., 3] * g).max() > 0.05 else np.zeros_like(g)
        nb = b.copy()
        if g.any():
            in_bloom[y:y + h, x:x + w] |= g
            a = mA[y:y + h, x:x + w]
            nb[..., 3] = np.where(g, a, b[..., 3])
            nb[..., :3] = np.where(g[..., None], mP[y:y + h, x:x + w] / np.maximum(a, 1e-4)[..., None], b[..., :3])
        new_blooms.append(nb if g.any() else None)
    outside = G & ~in_bloom
    s[..., 3] = np.where(outside, mA, np.where(in_bloom, 0, stem[..., 3]))
    s[..., :3] = np.where(outside[..., None], mP / np.maximum(mA, 1e-4)[..., None], stem[..., :3])
    save(s, f'{OUT}/{name}.webp', 82)
    for k, nb in enumerate(new_blooms, start=1):
        if nb is not None:
            save(nb, f'{OUT}/{name}-bloom{k}.webp', 82)


def split(name, cfg, bP, bA, W, H):
    ys, xs = np.nonzero(bA > 0.01)
    x0, y0, x1, y1 = xs.min() - 2, ys.min() - 2, xs.max() + 3, ys.max() + 3
    P, A = bP[y0:y1, x0:x1], bA[y0:y1, x0:x1]
    h, w = A.shape
    off = lambda pts: [(px - x0, py - y0) for px, py in pts]
    # the wing takes the dark stroke along its edge too
    wing_in = ndimage.binary_dilation(poly_mask(off(cfg['wing']), w, h), iterations=3)
    wing = ndimage.gaussian_filter(wing_in.astype(np.float32), 0.7)
    tail = ndimage.gaussian_filter(poly_mask(off(cfg['tail']), w, h).astype(np.float32), 0.7)
    rgb = P / np.maximum(A, 1e-4)[..., None]

    # body: the whole bird as painted, wing included, without the tail beyond
    # its root (the tail lies under the body). When the wing layer on top
    # lifts, the copy of the folded wing beneath reads as the far wing, so a
    # beating wing never uncovers a hole or a smudge.
    body_a = A * (1 - tail * (1 - wing))
    body_rgb = rgb
    wa = A * wing
    wing_rgb = rgb
    layers = {
        'tail': np.dstack([rgb, A * tail * (1 - wing)]),
        'body': np.dstack([body_rgb, body_a]),
        'wing': np.dstack([wing_rgb, wa]),
    }
    for part, arr in layers.items():
        save(arr, f'{OUT}/{name}-{part}.webp', 86)
    box = [round(float(x0) / W, 4), round(float(y0) / H, 4), round(w / W, 4), round(h / H, 4)]
    piv = {k: [round(float(px - x0) / w, 3), round(float(py - y0) / h, 3)] for k, (px, py) in cfg['pivots'].items()}
    print(f"  {name}: {w} x {h} px at {x0},{y0}; box {box}; pivots {piv}")


def main():
    by_spray = {}
    for name, cfg in BIRDS.items():
        by_spray.setdefault(cfg['spray'], []).append((name, cfg))
    for spray, birds in by_spray.items():
        stem, blooms = spray_layers(spray)
        P, A = composite(stem, blooms)
        H, W = A.shape
        Gall = np.zeros((H, W), bool)
        mP, mA = P, A
        for name, cfg in birds:
            bP, bA, mP, mA, G = lift(cfg, mP, mA)
            Gall |= G
            split(name, cfg, bP, bA, W, H)
        write_spray(spray, stem, blooms, mP, mA, Gall)


if __name__ == '__main__':
    main()
