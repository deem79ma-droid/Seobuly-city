import pickle, numpy as np
from shapely import contains_xy
from seoul_geo import *
B = pickle.load(open(D1 + 'base.pkl', 'rb'))
dem = dem_sampler()
R = 40
W, H = int((X1 - X0) / R) + 1, int((Z1 - Z0) / R) + 1
xs = X0 + np.arange(W) * R; zs = Z0 + np.arange(H) * R
XX, ZZ = np.meshgrid(xs, zs)
E = np.zeros((H, W), np.float32)
for j in range(H):
    for i in range(W):
        lon, lat = INV(xs[i], zs[j]); E[j, i] = dem(lon, lat)
GUI = np.zeros((H, W), np.uint8)
for k, q in enumerate(B['GU']):
    GUI[contains_xy(q['g'], XX, ZZ)] = k + 1
WAT = contains_xy(B['water'], XX, ZZ)
print('grid', W, H, 'elev max', E.max(), 'water cells', WAT.sum(), 'seoul cells', (GUI > 0).sum())
np.savez(D1 + 'rast.npz', E=E, GUI=GUI, WAT=WAT, R=R, W=W, H=H)
from PIL import Image
img = np.zeros((H, W, 3), np.uint8)
img[..., 1] = np.clip(E / 3.5, 0, 255).astype(np.uint8)
img[..., 0] = (GUI * 9) % 255
img[WAT] = [30, 90, 220]
Image.fromarray(img).save(D1 + 'dbg_base.png')
