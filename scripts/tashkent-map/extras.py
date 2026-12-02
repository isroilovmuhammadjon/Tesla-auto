"""Pass 4: car parks, street parking and cycle paths from OSM into the map cells (for their road markings).

  python extras.py uzbekistan.osm.pbf ../../www/map        (needs pyosmium)

Adds to each map/cells/X_Z.json (by the cell of the feature's middle; re-running replaces them):
  pk  surface car parks (amenity=parking, parking=surface or untagged): [flat outline]
  pl  street parking along a road (parking:lane:* / parking:right|left|both): [flat line, side, kind, road width]
      side 1 right of the way's direction, -1 left, 2 both; kind 0 parallel, 1 diagonal, 2 perpendicular
  cy  cycle paths (highway=cycleway) and painted cycle lanes (cycleway*=lane): [flat line, onRoad, road width]
Data (c) OpenStreetMap contributors, ODbL 1.0.
"""
import sys, os, json, glob, math
import osmium

PBF, MAP = sys.argv[1], sys.argv[2]
BOX = (69.08, 41.15, 69.52, 41.47)
CELL = 500
def P(lon, lat): return (83688.15960 * lon - 21.21882 * lat - 5797037.69, -1.1002137 * lon - 111050.703 * lat + 4587580.68)

KIND = {'parallel': 0, 'diagonal': 1, 'perpendicular': 2, 'lane': 0, 'yes': 0, 'on_street': 0, 'half_on_kerb': 0, 'on_kerb': 0, 'marked': 0}

class H(osmium.SimpleHandler):
    def __init__(s):
        super().__init__(); s.pk = []; s.pl = []; s.cy = []
    def way(s, w):
        t = w.tags
        try: pts = [P(n.lon, n.lat) for n in w.nodes]; lon, lat = w.nodes[0].lon, w.nodes[0].lat
        except Exception: return
        if not (BOX[0] <= lon <= BOX[2] and BOX[1] <= lat <= BOX[3]) or len(pts) < 2: return
        if t.get('amenity') == 'parking' and t.get('parking') in (None, 'surface') and w.is_closed() and len(pts) >= 4:
            s.pk.append(pts[:-1]); return
        hw = t.get('highway')
        if hw == 'cycleway':
            s.cy.append((pts, 0)); return
        if hw is None: return
        if any(t.get(k) == 'lane' for k in ('cycleway', 'cycleway:right', 'cycleway:left', 'cycleway:both')):
            s.cy.append((pts, 1))
        side = None; kind = 0
        for key, sd in (('both', 2), ('right', 1), ('left', -1)):
            v = t.get('parking:lane:' + key) or t.get('parking:' + key)
            if v and v not in ('no', 'no_parking', 'no_stopping', 'separate', 'fire_lane'):
                side = sd if side is None else 2; kind = KIND.get(t.get('parking:' + key + ':orientation', v), 0)
        if side is not None: s.pl.append((pts, side, kind))

h = H(); h.apply_file(PBF, locations=True)
print('car parks', len(h.pk), 'street parking ways', len(h.pl), 'cycle ways', len(h.cy))

# road widths from the cells (nearest piece with a similar direction)
cells = {}
grid = {}
for f in glob.glob(os.path.join(MAP, 'cells', '*.json')):
    d = json.load(open(f)); cells[os.path.basename(f)[:-5]] = (f, d)
    for r in d.get('r', []):
        fl = r[5]
        for i in range(0, len(fl) - 2, 2):
            a = (fl[i], fl[i + 1]); b = (fl[i + 2], fl[i + 3])
            k = (int((a[0] + b[0]) / 2 // 25), int((a[1] + b[1]) / 2 // 25))
            grid.setdefault(k, []).append((a, b, r[1]))
def width_at(pts):
    best, bd = None, 1e18
    for (ax, az), (bx, bz) in zip(pts, pts[1:]):
        mx, mz = (ax + bx) / 2, (az + bz) / 2; L = math.hypot(bx - ax, bz - az) or 1
        for dx in (-1, 0, 1):
            for dz in (-1, 0, 1):
                for a, b, w in grid.get((int(mx // 25) + dx, int(mz // 25) + dz), []):
                    ex, ez = b[0] - a[0], b[1] - a[1]; El = math.hypot(ex, ez) or 1
                    if abs((ex * (bx - ax) + ez * (bz - az)) / El / L) < 0.85: continue
                    d = math.hypot((a[0] + b[0]) / 2 - mx, (a[1] + b[1]) / 2 - mz)
                    if d < bd: bd, best = d, w
    return best if bd < 40 else None

def cell_of(pts):
    mx = sum(p[0] for p in pts) / len(pts); mz = sum(p[1] for p in pts) / len(pts)
    return '%d_%d' % (math.floor(mx / CELL), math.floor(mz / CELL))
flat = lambda pts: [round(c, 1) for p in pts for c in p]
out = {k: {'pk': [], 'pl': [], 'cy': []} for k in cells}
n = {'pk': 0, 'pl': 0, 'cy': 0}
for pts in h.pk:
    k = cell_of(pts)
    if k in out: out[k]['pk'].append(flat(pts)); n['pk'] += 1
for pts, side, kind in h.pl:
    k = cell_of(pts); w = width_at(pts)
    if k in out and w: out[k]['pl'].append([flat(pts), side, kind, w]); n['pl'] += 1
for pts, on in h.cy:
    k = cell_of(pts); w = width_at(pts) if on else 0
    if k in out and (not on or w): out[k]['cy'].append([flat(pts), on, w or 0]); n['cy'] += 1
for k, (f, d) in cells.items():
    for key in ('pk', 'pl', 'cy'):
        if out[k][key]: d[key] = out[k][key]
        else: d.pop(key, None)
    json.dump(d, open(f, 'w'), separators=(',', ':'), ensure_ascii=False)
print('written into cells', n)
