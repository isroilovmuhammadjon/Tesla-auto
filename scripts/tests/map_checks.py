"""Map regression checks over www/map/cells (run: python scripts/tests/map_checks.py www/map > report.json).

  elevation_steps   road pieces meeting at a point with different heights over the ground (> 0.3 m): a step
  steep_ramps       ramp segments steeper than 8 %
  trees_in_lanes    mapped trees (OSM) standing on a carriageway (the game does not draw them there)
  signs_in_lanes    mapped sign / camera nodes on a carriageway (moved or not drawn by the game)
  walls_across      mapped walls / fences crossing a carriageway (cut at the road by the game)
Every item lists its position so it can be looked at; counts are the summary.
"""
import sys, json, glob, os, math
from collections import defaultdict
MAP = sys.argv[1]
steps, steep, trees, signs, walls = [], [], [], [], []
for f in sorted(glob.glob(os.path.join(MAP, 'cells', '*.json'))):
    d = json.load(open(f)); k = os.path.basename(f)[:-5]
    segs = []; ends = defaultdict(list)
    for r in d.get('r', []):
        kind, w, flags, layer, name, flat = r[:6]; yo = r[9] if len(r) > 9 else None
        pts = list(zip(flat[0::2], flat[1::2]))
        for i, p in enumerate(pts):
            ends[(round(p[0]), round(p[1]), layer if not (flags & 6) else layer)].append(((yo[i] / 10) if yo else 0, name))
        for i in range(len(pts) - 1):
            (ax, az), (bx, bz) = pts[i], pts[i + 1]; L = math.hypot(bx - ax, bz - az)
            segs.append((ax, az, bx, bz, w / 2, flags))
            if yo and L > 3 and abs(yo[i + 1] - yo[i]) / 10 / L > 0.08: steep.append([k, round(ax), round(az), round(abs(yo[i + 1] - yo[i]) / 10 / L * 100, 1)])
    for key, lst in ends.items():
        hs = [h for h, _ in lst]
        if len(hs) > 1 and max(hs) - min(hs) > 0.3: steps.append([k, key[0], key[1], round(max(hs) - min(hs), 2)])
    def on_road(x, z, pad=0.0):
        for ax, az, bx, bz, hw, fl in segs:
            if fl & 4: continue
            dx, dz = bx - ax, bz - az; l2 = dx * dx + dz * dz or 1
            t = max(0, min(1, ((x - ax) * dx + (z - az) * dz) / l2))
            if (ax + dx * t - x) ** 2 + (az + dz * t - z) ** 2 < (hw + pad) ** 2: return True
        return False
    for t in d.get('t', []):
        if on_road(t[0], t[1], -0.3): trees.append([k, round(t[0], 1), round(t[1], 1)])
    for o in d.get('o', []):
        if o[0] in ('sign', 'camera') and on_road(o[2], o[3], -0.3): signs.append([k, o[0], o[1], round(o[2], 1), round(o[3], 1)])
    for w in d.get('w', []):
        fl = w[2]
        for i in range(0, len(fl) - 3, 2):
            ax, az, bx, bz = fl[i:i + 4]; n = max(1, int(math.hypot(bx - ax, bz - az) / 1.0))
            if any(on_road(ax + (bx - ax) * j / n, az + (bz - az) * j / n, -0.3) for j in range(n + 1)):
                walls.append([k, round(ax), round(az), round(bx), round(bz)]); break
out = {'summary': {'elevation_steps': len(steps), 'steep_ramps': len(steep), 'trees_in_lanes': len(trees), 'signs_in_lanes': len(signs), 'walls_across': len(walls)},
       'elevation_steps': steps, 'steep_ramps': steep, 'trees_in_lanes': trees, 'signs_in_lanes': signs, 'walls_across': walls}
json.dump(out, sys.stdout, indent=0)
print(json.dumps(out['summary']), file=sys.stderr)
