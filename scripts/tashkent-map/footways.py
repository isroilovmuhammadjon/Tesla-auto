"""Pass 5: OSM footways into the map cells, for the pedestrian network (www/js/walknet.js).

  python3 -I footways.py <raw2.pkl from extract.py> ../../www/map

Adds to each map/cells/X_Z.json (by the cell of the way's middle; re-running replaces them):
  fw  [kind, flat line]  kind 0 footway / sidewalk, 1 pedestrian street or square, 2 path, 4 marked crossing,
      5 crossing with traffic signals
Left out: steps, bridges, tunnels, covered ways and other levels (layer != 0): the walkers follow the ground.
Only the standard library is needed (the pickle holds plain tuples). Data (c) OpenStreetMap contributors, ODbL 1.0.
"""
import sys, os, json, glob, math, pickle

RAW, MAP = sys.argv[1], sys.argv[2]
BOX = (69.08, 41.15, 69.52, 41.47)
CELL = 500
def P(lon, lat): return (83688.15960 * lon - 21.21882 * lat - 5797037.69, -1.1002137 * lon - 111050.703 * lat + 4587580.68)
KIND = {'footway': 0, 'pedestrian': 1, 'path': 2}

raw = pickle.load(open(RAW, 'rb'))
ways = []
for wid, pts, t in raw['ways']:
    hw = t.get('highway')
    if hw not in KIND: continue
    if t.get('bridge') not in (None, 'no') or t.get('tunnel') not in (None, 'no') or t.get('covered') not in (None, 'no'): continue
    if t.get('layer') not in (None, '0'): continue
    if t.get('access') in ('private', 'no'): continue
    if not any(BOX[0] <= lon <= BOX[2] and BOX[1] <= lat <= BOX[3] for _, lon, lat in pts): continue
    kind = KIND[hw]
    c = t.get('crossing')
    if c: kind = 5 if c == 'traffic_signals' else 4
    xy = [P(lon, lat) for _, lon, lat in pts]
    # drop points closer than 1.5 m to the previous one (smaller files, same line)
    line = [xy[0]]
    for p in xy[1:]:
        if math.hypot(p[0] - line[-1][0], p[1] - line[-1][1]) >= 1.5: line.append(p)
    if line[-1] != xy[-1]: line.append(xy[-1])
    if len(line) >= 2: ways.append((kind, line))
print('footways kept', len(ways))

cells = {os.path.basename(f)[:-5]: f for f in glob.glob(os.path.join(MAP, 'cells', '*.json'))}
out = {k: [] for k in cells}
n = 0
for kind, line in ways:
    mx = sum(p[0] for p in line) / len(line); mz = sum(p[1] for p in line) / len(line)
    k = '%d_%d' % (math.floor(mx / CELL), math.floor(mz / CELL))
    if k in out: out[k].append([kind, [round(c, 1) for p in line for c in p]]); n += 1
for k, f in cells.items():
    d = json.load(open(f))
    if out[k]: d['fw'] = out[k]
    else: d.pop('fw', None)
    json.dump(d, open(f, 'w'), separators=(',', ':'), ensure_ascii=False)
print('written into cells', n)
