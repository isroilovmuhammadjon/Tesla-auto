"""Pass 3: real heights for bridges, overpasses, tunnels and underpasses (grade separation).

  python grade.py raw2.pkl ../../www/map            # writes the offsets into map/cells/*.json
  python grade.py raw2.pkl ../../www/map --dry      # report only

The game draws every road on the real ground (map/terrain.bin). Where OSM says roads cross at different
levels (bridge / tunnel / layer tags), this pass lifts or lowers the road above or below that ground:

  bridge over a road     deck 6.5 m above the ground (+5.5 m per extra layer: stacked interchanges)
  bridge over a railway  deck 7.0 m
  bridge over a canal / river, or a short bridge over nothing mapped: stays level with the ground
  tunnel under a road or railway (layer -1)     6.5 m below the ground, -2: 12 m
  long tunnel with nothing mapped above it        6.5 m below

A whole bridge (all of its connected bridge pieces) stays at its deck height; the roads leading to it
ramp up and down at most 6 % (Dijkstra over the road network from the deck, so the approach roads, slip
roads and anything joined to them stay continuous). The road passing under a bridge is held at ground
level near the crossing, the road over a tunnel likewise, so the clearance is never eaten by a ramp.

Each road piece in a cell gets a 10th field: the offset above (+) or below (-) the ground at each of
its points, in decimetres (omitted when the whole piece is at ground level).
Data (c) OpenStreetMap contributors, ODbL 1.0.
"""
import sys, json, glob, os, math, pickle, heapq
from collections import defaultdict
from shapely.geometry import LineString, Point
from shapely.strtree import STRtree

RAW, MAP = sys.argv[1], sys.argv[2]
DRY = '--dry' in sys.argv
GRADE = 0.06
CLEAR_ROAD, CLEAR_RAIL, STACK = 6.5, 7.0, 5.5
DEPTH, DEPTH2 = -6.5, -12.0

def P(lon, lat): return (83688.15960 * lon - 21.21882 * lat - 5797037.69, -1.1002137 * lon - 111050.703 * lat + 4587580.68)

# ------------------------------------------------------------ road pieces from the cells
files = sorted(glob.glob(os.path.join(MAP, 'cells', '*.json')))
cells = {}
runs = []              # (file, index, kind, width, bridge, tunnel, layer, pts)
for f in files:
    d = json.load(open(f))
    cells[f] = d
    if not isinstance(d, dict): continue
    for i, r in enumerate(d.get('r', [])):
        kind, width, flags, layer, name, flat = r[:6]
        pts = list(zip(flat[0::2], flat[1::2]))
        if len(pts) < 2: continue
        runs.append({'f': f, 'i': i, 'kind': kind, 'w': width, 'bridge': bool(flags & 2), 'tunnel': bool(flags & 4), 'layer': layer, 'pts': pts})
print('road pieces', len(runs))

# railways (not drawn by the game, but bridges go over them)
raw = pickle.load(open(RAW, 'rb'))
rails = []
for wid, pts, t in raw['ways']:
    rw = t.get('railway')
    if rw not in ('rail', 'tram', 'light_rail', 'narrow_gauge'): continue
    if t.get('tunnel') not in (None, 'no') or t.get('bridge') not in (None, 'no'): continue
    xy = [P(lon, lat) for _, lon, lat in pts]
    if len(xy) >= 2: rails.append(LineString(xy))
del raw
print('railway lines', len(rails))

# ------------------------------------------------------------ network
def vk(p): return (round(p[0] * 2), round(p[1] * 2))          # 0.5 m: pieces of one way meet at the cell edge
adj = defaultdict(list)
for r in runs:
    r['keys'] = [vk(p) for p in r['pts']]
    for a, b, pa, pb in zip(r['keys'], r['keys'][1:], r['pts'], r['pts'][1:]):
        L = math.dist(pa, pb)
        adj[a].append((b, L)); adj[b].append((a, L))

lines = [LineString(r['pts']) for r in runs]
tree = STRtree(lines)
rail_tree = STRtree(rails) if rails else None

# ------------------------------------------------------------ bridge structures: connected bridge pieces of one layer
owner = {}
for ri, r in enumerate(runs):
    if r['bridge'] and r['layer'] >= 1:
        for k in r['keys']: owner.setdefault((k, r['layer']), []).append(ri)
parent = list(range(len(runs)))
def find(a):
    while parent[a] != a: parent[a] = parent[parent[a]]; a = parent[a]
    return a
for lst in owner.values():
    for a in lst[1:]: parent[find(a)] = find(lst[0])
groups = defaultdict(list)
for ri, r in enumerate(runs):
    if r['bridge'] and r['layer'] >= 1: groups[find(ri)].append(ri)

pos_seed = {}          # vertex key -> target height
neg_seed = {}
hold_low = set()       # keys that must stay at ground level (under a bridge)
hold_high = set()      # keys over a tunnel
report = defaultdict(int)

def crossings(ri, j):
    """points where piece j passes over / under piece ri (not where they meet at a junction)"""
    a, b = runs[ri], runs[j]
    if set(a['keys']) & set(b['keys']): return []
    x = lines[ri].intersection(lines[j])
    if x.is_empty: return []
    out = []
    for p in ([x] if x.geom_type == 'Point' else list(getattr(x, 'geoms', [x]))):
        if p.geom_type != 'Point': p = p.centroid
        if min(math.dist((p.x, p.y), q) for q in (a['pts'][0], a['pts'][-1], b['pts'][0], b['pts'][-1])) < 1.0: continue
        out.append((p.x, p.y))
    return out

def hold_near(r, pt, rad, into):
    for k, p in zip(r['keys'], r['pts']):
        if math.dist(p, pt) < rad: into.add(k)

for g, members in groups.items():
    target = 0.0; length = 0.0
    for ri in members:
        r = runs[ri]; ln = lines[ri]; length += ln.length
        for j in tree.query(ln):
            o = runs[j]
            if o['bridge'] and o['layer'] >= r['layer']: continue
            if o['layer'] >= r['layer']: continue
            if o['tunnel'] and o['layer'] < 0: continue              # a tunnel passes under it anyway
            for p in crossings(ri, j):
                target = max(target, CLEAR_ROAD + STACK * (r['layer'] - 1 - max(0, o['layer'])))
                hold_near(o, p, o['w'] / 2 + 28, hold_low)
                report['bridge over road'] += 1
        if rail_tree is not None:
            for j in rail_tree.query(ln):
                if ln.intersects(rails[j]): target = max(target, CLEAR_RAIL); report['bridge over railway'] += 1
    if target == 0 and length > 220: target = CLEAR_ROAD; report['long bridge, nothing mapped below'] += 1
    if target <= 0: report['bridges kept level (canal, river, short)'] += 1; continue
    report['raised bridges'] += 1
    for ri in members:
        for k in runs[ri]['keys']: pos_seed[k] = max(pos_seed.get(k, 0), target)

for ri, r in enumerate(runs):
    if r['layer'] >= 0 or not r['tunnel']: continue
    ln = lines[ri]; depth = DEPTH if r['layer'] == -1 else DEPTH2; hit = False
    for j in tree.query(ln):
        o = runs[j]
        if o['layer'] <= r['layer'] or (o['tunnel'] and o['layer'] < 0): continue
        for p in crossings(ri, j):
            hit = True
            hold_near(o, p, o['w'] / 2 + 28, hold_high)
    if rail_tree is not None and any(ln.intersects(rails[j]) for j in rail_tree.query(ln)): hit = True
    if not hit and ln.length < 40: continue
    report['lowered tunnel pieces'] += 1
    for k in r['keys']: neg_seed[k] = min(neg_seed.get(k, 0), depth)

def spread(seeds, blocked, sign):
    """height field: seed value, falling off by GRADE per metre along the roads (sign = +1 up, -1 down)"""
    best = {k: abs(v) for k, v in seeds.items()}
    pq = [(-v, k) for k, v in best.items()]
    heapq.heapify(pq)
    while pq:
        nv, k = heapq.heappop(pq); v = -nv
        if v < best.get(k, 0) - 1e-9: continue
        for n, L in adj[k]:
            w = v - GRADE * L
            if w <= 0.05 or n in blocked: continue
            if w > best.get(n, 0) + 1e-6: best[n] = w; heapq.heappush(pq, (-w, n))
    return {k: sign * v for k, v in best.items()}

def cap(field, held):
    """a held point stays at ground level, and nothing near it may be steeper than GRADE: walk out from the
    held points and keep every value under GRADE x (network distance to the nearest one)"""
    dist = {k: 0.0 for k in held}
    pq = [(0.0, k) for k in held]
    heapq.heapify(pq)
    lim = max([abs(v) for v in field.values()] + [0]) / GRADE
    while pq:
        d, k = heapq.heappop(pq)
        if d > dist.get(k, 1e18) or d > lim: continue
        for n, L in adj[k]:
            nd = d + L
            if nd < dist.get(n, 1e18): dist[n] = nd; heapq.heappush(pq, (nd, n))
    out = {}
    for k, v in field.items():
        m = GRADE * dist.get(k, 1e18)
        v = max(-m, min(m, v))
        if abs(v) > 0.05: out[k] = v
    return out

up = cap(spread(pos_seed, hold_low, 1), hold_low)
down = cap(spread(neg_seed, hold_high, -1), hold_high)
print('raised vertices', len(up), 'lowered', len(down), dict(report))

changed = 0
for r in runs:
    off = []
    for k in r['keys']:
        a, b = up.get(k, 0), down.get(k, 0)
        off.append(a if abs(a) >= abs(b) else b)
    row = cells[r['f']]['r'][r['i']]
    del row[9:]
    while len(row) < 9: row.append(0)
    if any(abs(o) >= 0.05 for o in off):
        row.append([round(o * 10) for o in off]); changed += 1
print('road pieces with a height offset', changed)

# steepest ramp actually produced (sanity check)
worst = 0; bad = []
for r in runs:
    row = cells[r['f']]['r'][r['i']]
    if len(row) < 10: continue
    for (pa, pb), (oa, ob) in zip(zip(r['pts'], r['pts'][1:]), zip(row[9], row[9][1:])):
        L = math.dist(pa, pb)
        if L > 3 and abs(ob - oa) / 10 / L > 0.08: bad.append((round(abs(ob - oa) / 10 / L * 100), r['kind'], r['bridge'], r['tunnel'], r['layer'], [round(v) for v in pa], oa, ob, os.path.basename(r['f'])))
        if L > 3: worst = max(worst, abs(ob - oa) / 10 / L)
print('steepest ramp from the offsets alone: %.1f %%' % (worst * 100), 'segments over 8 %:', len(bad))
for b in sorted(bad, reverse=True)[:12]: print('  ', b)

if not DRY:
    for f, d in cells.items():
        if isinstance(d, dict): json.dump(d, open(f, 'w'), separators=(',', ':'), ensure_ascii=False)
    print('written', len(cells), 'cells')
