import pickle, numpy as np
from PIL import Image, ImageDraw
from seoul_geo import *
G = pickle.load(open(D + 'graph.pkl', 'rb')); N = G['NODES']
Rz = np.load(D + 'rast.npz')
sc = 0.5
im = Image.new('RGB', (int((X1 - X0) * sc), int((Z1 - Z0) * sc)), (20, 20, 20)); dr = ImageDraw.Draw(im)
WAT = Rz['WAT']
for j, i in zip(*np.nonzero(WAT)): dr.rectangle([i * 10 * sc, j * 10 * sc, (i + 1) * 10 * sc, (j + 1) * 10 * sc], fill=(30, 70, 160))
for e in G['EL']:
    a, b = N[e[0]], N[e[1]]
    col = (255, 80, 80) if e[4] else (240, 200, 60) if e[2] >= 18 else (220, 220, 220) if e[2] >= 14 else (110, 110, 110)
    dr.line([((a[0] - X0) * sc, (a[1] - Z0) * sc), ((b[0] - X0) * sc, (b[1] - Z0) * sc)], fill=col, width=2 if e[2] >= 14 else 1)
import sys
if len(sys.argv) > 1:
    B = pickle.load(open(D + 'blocks.pkl', 'rb'))
    for b in B: dr.rectangle([(b[0] - X0) * sc, (b[1] - Z0) * sc, (b[2] - X0) * sc, (b[3] - Z0) * sc], outline=(80, 200, 120))
im.save(D + 'dbg_graph.png'); print(im.size)
