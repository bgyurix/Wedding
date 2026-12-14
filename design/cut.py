# Cut sprays (branch + leaves) and their bloom flowers from the transparent paintings.
import json, sys, numpy as np
from PIL import Image, ImageFilter
OUT = sys.argv[1]
SRC = {1:'1-birds-quince-passionflower.png',2:'2-wide-quince-honeysuckle.png',4:'4-two-sunbirds.png',
       5:'5-birds-sweetpea-iris-tulip.png',6:'6-full-wreath.png'}
# name: (image, crop box, side the branch enters from, [bloom boxes in image coords])
SPRAYS = {
 'quince':     (4, (0, 355, 610, 950),    'left',  [(8, 540, 220, 705), (215, 800, 390, 965)]),
 'quince-top': (4, (690, 0, 1199, 545),   'right', [(1075, 205, 1199, 335)]),
 'sweetpea':   (5, (0, 40, 840, 470),     'left',  [(262, 215, 420, 365), (478, 98, 665, 250)]),
 'honeysuckle':(2, (1080, 470, 1774, 835),'right', [(1290, 480, 1660, 725)]),
 'passion':    (1, (0, 850, 740, 1465),   'left',  [(55, 980, 312, 1232)]),
 'iris':       (5, (0, 800, 470, 1112),   'left',  [(8, 822, 312, 1096)]),
 'pompom':     (6, (690, 690, 1024, 930), 'right', [(735, 715, 935, 875)]),
 'tulip':      (5, (0, 1076, 490, 1525),  'left',  [(145, 1080, 475, 1352)]),
 'sweetpea2':  (5, (430, 1125, 860, 1465), 'right', [(578, 1242, 722, 1402)]),
 'quince-low': (2, (0, 0, 570, 560),      'left',  [(70, 235, 245, 425), (310, 360, 475, 495)]),
}
BIRDS = (5, (280, 345, 872, 1168))
cache = {}
# boxes (image coords) to clear before cutting: neighbours that spill into a crop
ERASE_ALL = {1: [(212, 846, 335, 928)]}
ERASE_BIRDS = [(280, 1040, 425, 1170), (280, 345, 332, 640), (280, 800, 330, 1170)]
ERASE_NOT_BIRDS = {5: [(380, 372, 690, 480)]}
ERASE_SPRAY = {'iris': [(140, 1098, 300, 1112)], 'tulip': [(0, 1076, 150, 1098)],
               'pompom': [(690, 690, 735, 805)], 'sweetpea': [(505, 340, 570, 380)]}
# painting edge the branch enters from (it bleeds off the screen there); every
# other edge of the crop fades out so no straight cut line shows
ENTRY = {'quince': 'left', 'quince-top': 'right', 'sweetpea': 'left', 'honeysuckle': 'right',
         'passion': 'left', 'iris': 'left', 'pompom': 'right', 'tulip': 'left',
         'sweetpea2': 'left', 'quince-low': 'left'}
def feather(a, entry, frac=0.09):
    h, w = a.shape[:2]; f = max(10, int(min(w, h) * frac))
    ramp = lambda n: np.clip(np.arange(n) / f, 0, 1) ** 1.4
    m = np.ones((h, w))
    if entry != 'left':   m *= ramp(w)[None, :]
    if entry != 'right':  m *= ramp(w)[::-1][None, :]
    m *= ramp(h)[:, None]; m *= ramp(h)[::-1][:, None]
    a[..., 3] *= m
    return a
def img(i):
    if i not in cache: cache[i] = np.asarray(Image.open(SRC[i]).convert('RGBA')).astype(np.float32)
    return cache[i]
def img_for(i, name):
    a = img(i).copy()
    boxes = ERASE_ALL.get(i, []) + (ERASE_BIRDS if name == 'birds' else ERASE_NOT_BIRDS.get(i, []) + ERASE_SPRAY.get(name, []))
    for (x0,y0,x1,y1) in boxes: a[y0:y1, x0:x1, 3] = 0
    return a
def ellipse(w, h, box, feather):
    x0,y0,x1,y1 = box; cx,cy = (x0+x1)/2,(y0+y1)/2; rx,ry = (x1-x0)/2,(y1-y0)/2
    yy,xx = np.mgrid[0:h,0:w]
    d = (np.abs((xx-cx)/rx)**4 + np.abs((yy-cy)/ry)**4) ** 0.25   # rounded rectangle
    return np.clip((1.0 + feather - d) / feather, 0, 1) ** 1.5
def save(arr, path, q=82):
    Image.fromarray(arr.clip(0,255).astype(np.uint8), 'RGBA').save(path, 'WEBP', quality=q, method=6, alpha_quality=90)
manifest = {}
for name,(i,(cx0,cy0,cx1,cy1),side,blooms) in SPRAYS.items():
    a = feather(img_for(i, name)[cy0:cy1, cx0:cx1].copy(), ENTRY[name]); h,w = a.shape[:2]
    keep = np.ones((h,w))
    bl = []
    for k,(bx0,by0,bx1,by1) in enumerate(blooms):
        box = (bx0-cx0, by0-cy0, bx1-cx0, by1-cy0)
        m = ellipse(w, h, box, 0.18)
        keep = np.minimum(keep, 1-m)
        # bloom layer: crop to its box (+margin), alpha * mask
        pad = 6; X0,Y0 = max(0,box[0]-pad), max(0,box[1]-pad); X1,Y1 = min(w,box[2]+pad), min(h,box[3]+pad)
        f = a[Y0:Y1, X0:X1].copy(); f[...,3] *= m[Y0:Y1, X0:X1]
        save(f, f'{OUT}/{name}-bloom{k+1}.webp')
        bl.append([round(X0/w,4), round(Y0/h,4), round((X1-X0)/w,4), round((Y1-Y0)/h,4)])
    s = a.copy(); s[...,3] *= keep
    save(s, f'{OUT}/{name}.webp')
    manifest[name] = {'w': w, 'h': h, 'side': side, 'blooms': bl}
i,(x0,y0,x1,y1) = BIRDS
save(img_for(i,'birds')[y0:y1, x0:x1], f'{OUT}/birds.webp', 85)
manifest['birds'] = {'w': x1-x0, 'h': y1-y0}
print(json.dumps(manifest))
