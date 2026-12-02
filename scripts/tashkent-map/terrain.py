"""Real ground heights for the game map: www/map/terrain.bin + terrain.json.

  python terrain.py N41E069.hgt.gz ../../www/map

Source: SRTM 1 arc-second (about 30 m) elevation tile N41E069 (AWS elevation tiles, public domain),
the same tile the Toshkent-FINAL.blend city asset was draped on.

SRTM measures the top of whatever is there (roofs, tree crowns), so the raw tile is bumpy inside the
city. Bare ground is estimated with a 5 x 5 median (removes single blocks and tree rows), then
smoothed with a Gaussian (sigma 75 m) so roads have no false bumps. Real slopes (the rise from the
Chirchiq valley in the south-west to Yunusobod / Qibray in the north-east, about 200 m) are kept.

Output: Int16 little-endian, decimetres relative to the height at the map origin (41.31 N 69.28 E),
rows north to south (z increasing), columns west to east (x increasing), 50 m apart.
Game coordinates as in build.py: 1 unit = 1 m, x east, z south.
"""
import sys, gzip, json, math, os
import numpy as np
from scipy.ndimage import median_filter, gaussian_filter, map_coordinates

SRC, OUT = sys.argv[1], sys.argv[2]
raw = np.frombuffer(gzip.open(SRC).read(), dtype='>i2')
n = math.isqrt(raw.size)
dem = raw.reshape(n, n).astype(np.float64)
dem[dem < -100] = np.nan
if np.isnan(dem).any():                       # SRTM voids: fill from the neighbourhood mean
    m = np.isnan(dem); dem[m] = np.nanmean(dem)

# build.py's projection (lon, lat) -> (x, z) and its inverse
A = np.array([[83688.15960, -21.21882], [-1.1002137, -111050.703]])
B = np.array([-5797037.69, 4587580.68])
Ai = np.linalg.inv(A)

def dem_at(x, z, order=1):
    pts = np.stack([x.ravel() - B[0], z.ravel() - B[1]])
    lon, lat = Ai @ pts
    col = (lon - 69.0) * (n - 1)               # tile N41E069: west edge 69 E, north edge 42 N
    row = (42.0 - lat) * (n - 1)
    return map_coordinates(dem, [row, col], order=order, mode='nearest').reshape(x.shape)

X0, X1, Z0, Z1 = -15000, 22500, -14500, 20500   # cells -28..42 / -27..38 plus a margin
FINE = 25.0
xs = np.arange(X0, X1 + FINE, FINE); zs = np.arange(Z0, Z1 + FINE, FINE)
XX, ZZ = np.meshgrid(xs, zs)
fine = dem_at(XX, ZZ)
ground = median_filter(fine, size=5)
ground = gaussian_filter(ground, sigma=75 / FINE)
datum = float(dem_at(np.array([[0.0]]), np.array([[0.0]]))[0, 0])
datum = float(ground[np.argmin(np.abs(zs)), np.argmin(np.abs(xs))])     # the smoothed height at the origin

STEP = 50.0
k = int(STEP / FINE)
out = ground[::k, ::k] - datum
h, w = out.shape
q = np.clip(np.round(out * 10), -32000, 32000).astype('<i2')
os.makedirs(OUT, exist_ok=True)
q.tofile(os.path.join(OUT, 'terrain.bin'))
meta = {'x0': X0, 'z0': Z0, 'step': STEP, 'w': w, 'h': h, 'scale': 0.1, 'datum': round(datum, 2),
        'source': 'SRTM 1 arc-second N41E069 (AWS elevation tiles); median 125 m + Gaussian 75 m smoothing',
        'note': 'heights in decimetres relative to the ground at the map origin; rows north to south'}
json.dump(meta, open(os.path.join(OUT, 'terrain.json'), 'w'), indent=1)

gz, gx = np.gradient(out, STEP)
grade = np.hypot(gx, gz)
print('grid', w, 'x', h, 'datum', round(datum, 1), 'm  range', round(float(out.min()), 1), '..', round(float(out.max()), 1), 'm')
print('grade: median %.2f %%  99th %.2f %%  max %.2f %%' % (np.median(grade) * 100, np.percentile(grade, 99) * 100, grade.max() * 100))
print('raw vs ground: mean |diff| %.2f m' % float(np.mean(np.abs(fine - ground))))
