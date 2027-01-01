# Cut sprays (branch + leaves) and their bloom flowers from the paintings.
#
# Usage: python3 -I design/cut.py OUT_DIR > OUT_DIR/manifest.json
# then run design/split_blooms.py on OUT_DIR for every spray (see its docstring;
# the bloom boxes it needs are in the printed manifest), and copy the sprays to
# static/img/wc/. birds.webp is written too, but the one on the site has been
# recoloured since (design/recolor_female.py), so don't copy that one over.
#
# Every plant ends as painted: a crop edge that is not the branch's entry edge
# (the one that runs off the screen) never fades a leaf or stem into nothing.
# Crop boxes are chosen so that leaves and flowers are whole; bits of
# neighbouring plants that a crop edge cuts are removed whole; a thin stem or
# tendril that has to cross such an edge is tapered to a point, like a growing
# tip, just inside it. The script reports anything wider that is still cut.
import json, os, sys, numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage
OUT = sys.argv[1]
HERE = os.path.dirname(os.path.abspath(__file__))
SRC = {1:'1-birds-quince-passionflower.webp',2:'2-wide-quince-honeysuckle.webp',4:'4-two-sunbirds.webp',
       5:'5-birds-sweetpea-iris-tulip.webp',6:'6-full-wreath.webp'}
# name: (image, crop box, side the branch enters from, [bloom boxes in image coords])
# (a crop box may reach past the painting's edge: that part is transparent)
SPRAYS = {
 'quince':     (4, (0, 355, 610, 1005),    'left',  [(8, 540, 220, 705), (215, 800, 390, 965)]),
 'quince-top': (4, (690, 0, 1199, 562),   'right', [(1075, 205, 1199, 335)]),
 'sweetpea':   (5, (0, 40, 840, 470),     'left',  [(262, 215, 420, 365), (478, 98, 665, 250)]),
 'honeysuckle':(2, (1080, 470, 1774, 850),'right', [(1290, 480, 1660, 725)]),
 'passion':    (1, (0, 838, 740, 1478),   'left',  [(55, 980, 312, 1232)]),
 'iris':       (5, (0, 800, 470, 1112),   'left',  [(8, 822, 312, 1096)]),
 'pompom':     (6, (640, 640, 1024, 995), 'right', [(735, 715, 935, 875)]),
 'tulip':      (5, (0, 1076, 490, 1525),  'left',  [(145, 1080, 475, 1352)]),
 'sweetpea2':  (5, (430, 1125, 860, 1465), 'right', [(578, 1242, 722, 1402)]),
 'quince-low': (2, (0, 0, 570, 600),      'left',  [(70, 235, 245, 425), (310, 360, 475, 495)]),
}
BIRDS = (5, (280, 345, 872, 1168))
cache = {}
# areas (image coords) to clear before cutting: neighbours that spill into a crop.
# A box is (x0, y0, x1, y1); a polygon is a list of (x, y) points.
ERASE_ALL = {1: [(212, 826, 335, 928)]}
ERASE_BIRDS = [(280, 1040, 425, 1170), (280, 345, 332, 640), (280, 800, 330, 1170)]
ERASE_NOT_BIRDS = {5: [(380, 372, 690, 480)]}
ERASE_SPRAY = {'iris': [[(140, 1098), (160, 1083), (240, 1081), (276, 1094), (276, 1112), (140, 1112)], (127, 800, 142, 853)], 'sweetpea2': [[(430, 1160), (470, 1160), (482, 1200), (480, 1300), (430, 1300)]],
               'quince-low': [[(150, 0), (216, 0), (206, 25), (178, 45), (160, 57), (150, 60), (146, 52), (148, 30), (155, 0)],
                              [(292, 530), (570, 530), (570, 600), (281, 600), (281, 565), (292, 555)]],
               'tulip': [(0, 1076, 150, 1098), [(262, 1076), (322, 1076), (322, 1106), (286, 1106), (262, 1090)]],
               'pompom': [[(640, 640), (770, 640), (776, 705), (768, 725), (735, 760), (725, 780), (712, 835), (700, 870), (640, 895)],
                          [(640, 942), (700, 940), (745, 932), (778, 918), (800, 915), (838, 935), (850, 1000), (640, 1000)]], 'sweetpea': [(505, 340, 570, 380)],
               'quince': [[(0, 925), (18, 925), (20, 950), (60, 935), (125, 912), (160, 915), (250, 945), (262, 975), (262, 1010), (0, 1010)]],
               'quince-top': [[(690, 146), (705, 141), (735, 150), (760, 180), (785, 230), (785, 285), (690, 285)]]}
# painting edge the branch enters from (it runs off the screen there); every
# other edge of the crop must not cut a leaf or stem
ENTRY = {'quince': 'left', 'quince-top': 'right', 'sweetpea': 'left', 'honeysuckle': 'right',
         'passion': 'left', 'iris': 'left', 'pompom': 'right', 'tulip': 'left',
         'sweetpea2': 'left', 'quince-low': 'left'}
# more edges that may be crossed, for sprays whose branch runs off a corner
# (quince-low stands on the bottom of the page, see watercolor.js)
OPEN = {'quince-low': ('bottom',)}
EDGES = ('left', 'right', 'top', 'bottom')


def paper_to_alpha(im):
    """The cream paper becomes transparent, the paint stays (as design/alpha.py)."""
    flat = im.reshape(-1, 3); lum = flat.sum(1)
    paper = np.median(flat[lum > np.percentile(lum, 70)], 0)
    a = np.clip((paper - im) / np.maximum(paper, 1), 0, 1).max(2)
    a = np.clip((a - 0.035) / 0.42, 0, 1) ** 0.9
    col = np.clip(paper - (paper - im) / np.maximum(a[..., None], 1e-3), 0, 255)
    return np.dstack([col, a * 255]).astype(np.uint8)


def img(i):
    if i not in cache:
        im = np.asarray(Image.open(os.path.join(HERE, 'paintings', SRC[i])).convert('RGB')).astype(np.float32)
        cache[i] = paper_to_alpha(im).astype(np.float32)
    return cache[i]


def taper(A, d, region, length=24):
    """Inside region, thin the strokes to a point where d (px to the cut) goes to 0."""
    core = ndimage.distance_transform_edt(A > 0.15)
    local = ndimage.grey_dilation(core, size=9)
    t = np.clip((d - 3) / (length - 3), 0, 1)
    keep = np.clip(core - (1 - t) ** 0.8 * (local + 0.6) + 0.8, 0, 1)
    keep[d < 3] = 0
    return np.where(region, A * keep, A)


def img_for(i, name, length=24):
    a = img(i).copy()
    shapes = ERASE_ALL.get(i, []) + (ERASE_BIRDS if name == 'birds' else ERASE_NOT_BIRDS.get(i, []) + ERASE_SPRAY.get(name, []))
    if shapes:
        m = Image.new('L', (a.shape[1], a.shape[0]), 0); d = ImageDraw.Draw(m)
        for s in shapes:
            if len(s) == 4 and not isinstance(s[0], (tuple, list)):
                d.rectangle((s[0], s[1], s[2] - 1, s[3] - 1), fill=255)
            else:
                d.polygon([tuple(p) for p in s], fill=255)
        M = np.asarray(m) > 0
        A0 = a[..., 3] / 255
        A = np.where(M, 0, A0)
        if name != 'birds':
            # a stem that ran on into an erased area ends in a point, not a cut
            dist = ndimage.distance_transform_edt(~M)
            ran_on = ndimage.binary_dilation(M & (A0 > 0.15), iterations=2) & ~M & (A > 0.15)
            lab, n = ndimage.label((A > 0.15) & (dist < length))
            hit = np.unique(lab[ran_on]); hit = hit[hit > 0]
            if len(hit):
                A = taper(A, dist, np.isin(lab, hit), length)
            A = np.where((dist < 8) & (A < 0.12), 0, A)    # no pale wash cut straight
        a[..., 3] = A * 255
    return a


def crop(a, box):
    x0, y0, x1, y1 = box; H, W = a.shape[:2]
    out = np.zeros((y1 - y0, x1 - x0, 4), np.float32)
    sx0, sy0, sx1, sy1 = max(0, x0), max(0, y0), min(W, x1), min(H, y1)
    out[sy0 - y0:sy1 - y0, sx0 - x0:sx1 - x0] = a[sy0:sy1, sx0:sx1]
    return out


def tidy(a, name, open_edges, taper_len=24, report=True):
    """No straight cut or fade where a crop edge crosses the painting (except the open edges)."""
    h, w = a.shape[:2]
    A = a[..., 3] / 255
    yy, xx = np.mgrid[0:h, 0:w]
    dist = {'left': xx, 'right': w - 1 - xx, 'top': yy, 'bottom': h - 1 - yy}
    solid = A > 0.03
    lab, n = ndimage.label(ndimage.binary_dilation(solid, iterations=2))
    if n == 0: return a
    mass = ndimage.sum(A, lab, index=np.arange(1, n + 1))
    big = mass.max()
    core = ndimage.distance_transform_edt(A > 0.15)
    for e in EDGES:
        if e in open_edges: continue
        band = dist[e] < 2
        for l in np.unique(lab[band & solid]):
            if l == 0: continue
            comp = lab == l
            if mass[l - 1] < 0.08 * big:
                # a piece of a neighbour, cut by the edge: take it away whole
                A[ndimage.binary_dilation(comp, iterations=2)] = 0
                continue
        # what is left crossing the edge is the spray itself: each stem or
        # tendril that crosses is tapered to a point just inside the edge; what
        # only comes near the edge stays whole. Anything wider than a stem is
        # reported: fix its crop box or erase it, a taper would look chewed.
        solid = A > 0.03
        d = dist[e].astype(np.float32)
        sub, _ = ndimage.label(solid & (d < taper_len))
        for j in np.unique(sub[band & solid]):
            if j == 0: continue
            piece = sub == j
            at = piece & (d < 4)
            width = 2 * core[at].max() if at.any() else 0
            if width > 16 and report:
                xs = xx[piece & band] if e in ('top', 'bottom') else yy[piece & band]
                print(f'  {name}: {e} edge cuts something {width:.0f}px wide at {xs.min()}..{xs.max()}', file=sys.stderr)
            A = taper(A, d, piece, taper_len)
    # a 2px anti-aliased margin on the closed edges
    for e in EDGES:
        if e not in open_edges: A *= np.clip((dist[e] + 0.5) / 2.5, 0, 1)
    a[..., 3] = A * 255
    return a


def ellipse(w, h, box, feather):
    x0,y0,x1,y1 = box; cx,cy = (x0+x1)/2,(y0+y1)/2; rx,ry = (x1-x0)/2,(y1-y0)/2
    yy,xx = np.mgrid[0:h,0:w]
    d = (np.abs((xx-cx)/rx)**4 + np.abs((yy-cy)/ry)**4) ** 0.25   # rounded rectangle
    return np.clip((1.0 + feather - d) / feather, 0, 1) ** 1.5
def save(arr, path, q=82):
    Image.fromarray(arr.clip(0,255).astype(np.uint8), 'RGBA').save(path, 'WEBP', quality=q, method=6, alpha_quality=90)
if __name__ == '__main__':
    only = sys.argv[2:]
    manifest = {}
    for name,(i,box,side,blooms) in SPRAYS.items():
        if only and name not in only: continue
        cx0, cy0 = box[:2]
        a = tidy(crop(img_for(i, name), box), name, {ENTRY[name], *OPEN.get(name, ())}); h,w = a.shape[:2]
        keep = np.ones((h,w))
        bl = []
        for k,(bx0,by0,bx1,by1) in enumerate(blooms):
            bbox = (bx0-cx0, by0-cy0, bx1-cx0, by1-cy0)
            m = ellipse(w, h, bbox, 0.18)
            keep = np.minimum(keep, 1-m)
            # bloom layer: crop to its box (+margin), alpha * mask
            pad = 6; X0,Y0 = max(0,bbox[0]-pad), max(0,bbox[1]-pad); X1,Y1 = min(w,bbox[2]+pad), min(h,bbox[3]+pad)
            f = a[Y0:Y1, X0:X1].copy(); f[...,3] *= m[Y0:Y1, X0:X1]
            save(f, f'{OUT}/{name}-bloom{k+1}.webp')
            bl.append([round(X0/w,4), round(Y0/h,4), round((X1-X0)/w,4), round((Y1-Y0)/h,4)])
        s = a.copy(); s[...,3] *= keep
        save(s, f'{OUT}/{name}.webp')
        manifest[name] = {'w': w, 'h': h, 'side': side, 'blooms': bl}
    if not only:
        i,(x0,y0,x1,y1) = BIRDS
        save(img_for(i,'birds')[y0:y1, x0:x1], f'{OUT}/birds.webp', 85)
        manifest['birds'] = {'w': x1-x0, 'h': y1-y0}
    print(json.dumps(manifest))
