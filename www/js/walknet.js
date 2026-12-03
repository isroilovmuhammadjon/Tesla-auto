// Pedestrian network: a graph of the pavements of the loaded map cells, separate from the road graph.
// Edges: the middle line of each pavement (both sides of a collector / main road, the right side only of a
// divided road, none on bridges, ramps and underpasses), zebra crossings across the carriageway, and links
// at junctions. Nodes join where pavements meet: along a street (same side, a few metres apart) and round
// the corner of a junction. A link that would cross a carriageway is only made at a zebra, or across a
// small side street at a junction (YHQ: walkers cross a junction along the line of the pavements when no
// crossing is marked), and then the walker waits until no car is close.
const WALK = 3.2;

function segX(a, b, c, d) {          // do segments ab and cd cross?
  const o = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  return o(a, b, c) !== o(a, b, d) && o(c, d, a) !== o(c, d, b);
}

export class WalkNet {
  constructor() { this.nodes = []; this.edges = []; }

  node(x, z) { const n = { id: this.nodes.length, x, z, e: [] }; this.nodes.push(n); return n; }
  edge(a, b, extra = {}) {
    const len = Math.hypot(b.x - a.x, b.z - a.z); if (len < 0.5) return null;
    const e = { id: this.edges.length, a: a.id, b: b.id, ax: a.x, az: a.z, bx: b.x, bz: b.z, len, ...extra };
    this.edges.push(e); a.e.push(e.id); b.e.push(e.id);
    return e;
  }

  // cells: loaded cells (with .roads and .zebras); opts.zebraGo(zebra) -> canGo() for signal crossings
  build(cells, opts = {}) {
    this.nodes = []; this.edges = [];
    const roads = [], zebras = [];
    for (const c of cells) {
      if (!c) continue;
      for (const r of [...(c.roads || []), ...(c.minor || [])]) if (!r.oa && !r.ob && !r.tunnel && !r.bridge && r.len > 4) roads.push(r);
      for (const z of c.zebras || []) zebras.push(z);
    }
    // junction degree of every road vertex: pavements stop short of a real junction (3+ roads), not of a bend
    const deg = new Map();
    for (const r of roads) for (const k of r.keys) deg.set(k, (deg.get(k) || 0) + 1);
    const ends = [];        // pavement ends: { n, key (road vertex), r, x, z }
    for (const r of roads) {
      // pavement middle beside a collector / main road; on a mahalla lane (no pavement) 0.9 m inside its edge
      const ux = (r.bx - r.ax) / r.len, uz = (r.bz - r.az) / r.len, off = r.kind === 0 ? Math.max(1.2, (r.width || 5) / 2 - 0.9) : (r.width || 9) / 2 + WALK * 0.5;
      const ta = deg.get(r.keys[0]) > 2 ? Math.min(7, r.len * 0.3) : 0, tb = deg.get(r.keys[1]) > 2 ? Math.min(7, r.len * 0.3) : 0;
      if (r.len - ta - tb < 3) continue;
      for (const side of r.median ? [1] : [1, -1]) {
        const nx = -uz * off * side, nz = ux * off * side;
        const a = this.node(r.ax + nx + ux * ta, r.az + nz + uz * ta), b = this.node(r.bx + nx - ux * tb, r.bz + nz - uz * tb);
        const e = this.edge(a, b, { side, road: r });
        if (!e) continue;
        ends.push({ n: a, key: r.keys[0], r }, { n: b, key: r.keys[1], r });
      }
    }
    // links between pavement ends at the same road vertex
    const byKey = new Map();
    for (const en of ends) { let l = byKey.get(en.key); if (!l) byKey.set(en.key, (l = [])); l.push(en); }
    const crossesRoad = (p, q, list) => list.filter((r) => segX(p, q, [r.ax, r.az], [r.bx, r.bz]));
    for (const [key, list] of byKey) {
      const incident = [...new Set(list.map((e) => e.r))];
      for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
        const A = list[i], B = list[j]; if (A.r === B.r) continue;
        const d = Math.hypot(A.n.x - B.n.x, A.n.z - B.n.z);
        if (d > (deg.get(key) > 2 ? 26 : 6)) continue;
        const hit = crossesRoad([A.n.x, A.n.z], [B.n.x, B.n.z], incident);
        if (!hit.length) this.edge(A.n, B.n, { link: true });
        // across one small side street at a junction: allowed, the walker waits for a gap in the traffic
        else if (hit.length === 1 && hit[0].kind <= 1 && d < 22) this.edge(A.n, B.n, { link: true, cross: true, gap: true });
      }
    }
    // zebra crossings: an edge across the road, each end joined to the pavement it lands on (the pavement edge
    // is split there)
    // OSM footways, pedestrian streets and paths (map cells 'fw'): their points are joined where they meet
    // (shared OSM nodes land on the same spot), crossings (kind 4, 5) are crossing edges
    const fwNode = new Map(), fwKey = (x, z) => Math.round(x / 0.75) + ',' + Math.round(z / 0.75);
    const fwN = (x, z) => { const k = fwKey(x, z); let n = fwNode.get(k); if (!n) { n = this.node(x, z); n.fw = 0; fwNode.set(k, n); } n.fw++; return n; };
    for (const c of cells) for (const [kind, flat] of (c && c.fw) || []) {
      let prev = fwN(flat[0], flat[1]);
      for (let i = 2; i < flat.length; i += 2) {
        const n = fwN(flat[i], flat[i + 1]);
        const cross = kind >= 4;
        this.edge(prev, n, cross ? { cross: true, osm: kind, canGo: opts.crossGo ? opts.crossGo((prev.x + n.x) / 2, (prev.z + n.z) / 2, kind === 5) : null } : { osm: kind });
        prev = n;
      }
    }
    // spatial index of pavement edges (20 m grid) for joining the crossings
    this.grid = new Map();
    for (const e of this.edges) if (!e.cross && !e.link) this.index(e);
    for (const zb of zebras) {
      const hw = zb.width / 2 + WALK * 0.5, rx = -zb.fz, rz = zb.fx;
      const p = this.node(zb.x - rx * hw, zb.z - rz * hw), q = this.node(zb.x + rx * hw, zb.z + rz * hw);
      const ce = this.edge(p, q, { cross: true, zebra: true, canGo: opts.zebraGo ? opts.zebraGo(zb) : null });
      if (!ce) continue;
      for (const n of [p, q]) this.attach(n, 3.5);
    }
    // loose ends of the footways (a path that stops at a pavement): joined to the pavement within 6 m
    for (const n of fwNode.values()) if (n.fw === 1 && n.e.length === 1) this.attach(n, 6);
    // index for spawning
    this.walkEdges = this.edges.filter((e) => !e.cross && !e.link && e.len > 6);
    return this;
  }

  index(e) {
    const G = 20, x0 = Math.floor(Math.min(e.ax, e.bx) / G), x1 = Math.floor(Math.max(e.ax, e.bx) / G), z0 = Math.floor(Math.min(e.az, e.bz) / G), z1 = Math.floor(Math.max(e.az, e.bz) / G);
    for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) { const k = x * 65536 + z; let l = this.grid.get(k); if (!l) this.grid.set(k, (l = [])); l.push(e); }
  }

  // join node n to the nearest pavement edge within maxD by splitting that edge at the closest point
  attach(n, maxD) {
    let best = null, bd = maxD;
    const cand = new Set(), G = 20, gx = Math.floor(n.x / G), gz = Math.floor(n.z / G);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const e of this.grid.get((gx + i) * 65536 + gz + j) || []) cand.add(e);
    for (const e of cand) {
      if (e.cross || e.link || e.dead || e.osm !== undefined) continue;
      const dx = e.bx - e.ax, dz = e.bz - e.az, t = Math.max(0.05, Math.min(0.95, ((n.x - e.ax) * dx + (n.z - e.az) * dz) / (e.len * e.len)));
      const d = Math.hypot(e.ax + dx * t - n.x, e.az + dz * t - n.z);
      if (d < bd) { bd = d; best = { e, t }; }
    }
    if (!best) return false;
    const { e, t } = best, A = this.nodes[e.a], B = this.nodes[e.b];
    const m = this.node(e.ax + (e.bx - e.ax) * t, e.az + (e.bz - e.az) * t);
    e.dead = true; A.e = A.e.filter((x) => x !== e.id); B.e = B.e.filter((x) => x !== e.id);
    for (const k of [this.edge(A, m, { side: e.side, road: e.road }), this.edge(m, B, { side: e.side, road: e.road })]) if (k) this.index(k);
    this.edge(m, n, { link: true });
    return true;
  }

  // a pavement edge 30-130 m from (x, z) for a new walker
  spot(x, z) {
    const near = (this.walkEdges || []).filter((e) => !e.dead && ((e.ax + e.bx) / 2 - x) ** 2 + ((e.az + e.bz) / 2 - z) ** 2 < 130 * 130 && ((e.ax + e.bx) / 2 - x) ** 2 + ((e.az + e.bz) / 2 - z) ** 2 > 900);
    return near.length ? near[Math.floor(Math.random() * near.length)] : null;
  }

  // where to go on from node `at`, having arrived along edge `from`: mostly straight on, sometimes round the
  // corner or over a crossing, back only at a dead end. Returns { e, rev } (rev: walk the edge from b to a).
  next(at, from) {
    const n = this.nodes[at]; if (!n) return null;
    const opts = [];
    const fx = from ? (at === from.b ? from.bx - from.ax : from.ax - from.bx) / from.len : 0, fz = from ? (at === from.b ? from.bz - from.az : from.az - from.bz) / from.len : 0;
    for (const id of n.e) {
      const e = this.edges[id]; if (e.dead || (from && e.id === from.id)) continue;
      const rev = e.b === at, dx = (rev ? e.ax - e.bx : e.bx - e.ax) / e.len, dz = (rev ? e.az - e.bz : e.bz - e.az) / e.len;
      const straight = dx * fx + dz * fz;
      const w = 0.4 + Math.max(0, straight) * 1.6 + (e.cross ? -0.1 : 0) + Math.random() * 0.8;
      opts.push({ e, rev, w });
    }
    if (!opts.length) return from ? { e: from, rev: at === from.b } : null;
    opts.sort((a, b) => b.w - a.w);
    return opts[0];
  }
}
