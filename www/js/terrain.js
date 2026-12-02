// Real ground heights of Tashkent (map/terrain.bin, built by scripts/tashkent-map/terrain.py from SRTM):
// a 50 m grid of smoothed bare-ground heights, relative to the ground at the map origin.
// Sampled with a cubic B-spline-like Catmull-Rom patch so the surface and its slope are smooth
// (no kinks at grid lines that the car would feel as bumps).
let T = null;
let loading = null;

export function loadTerrain(base = 'map/', ver = '') {
  if (T) return Promise.resolve(T);
  if (loading) return loading;
  loading = (async () => {
    try {
      const meta = await (await fetch(`${base}terrain.json?v=${ver}`)).json();
      const buf = await (await fetch(`${base}terrain.bin?v=${ver}`)).arrayBuffer();
      const raw = new Int16Array(buf);
      const h = new Float32Array(raw.length);
      for (let i = 0; i < raw.length; i++) h[i] = raw[i] * meta.scale;
      T = { ...meta, data: h };
      return T;
    } catch (e) { loading = null; return null; }
  })();
  return loading;
}

export const terrainReady = () => !!T;

function cr(p0, p1, p2, p3, t) {
  return p1 + 0.5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)));
}

// ground height (m) at world x, z; 0 until the terrain has loaded or outside the grid
export function groundY(x, z) {
  if (!T) return 0;
  const u = (x - T.x0) / T.step, v = (z - T.z0) / T.step;
  const W = T.w, H = T.h, d = T.data;
  if (!(u >= 1 && v >= 1 && u < W - 2 && v < H - 2)) {
    const i = Math.max(0, Math.min(W - 1, Math.round(u))), j = Math.max(0, Math.min(H - 1, Math.round(v)));
    return d[j * W + i];
  }
  const i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j;
  const row = (jj) => { const o = jj * W + i; return cr(d[o - 1], d[o], d[o + 1], d[o + 2], fu); };
  return cr(row(j - 1), row(j), row(j + 1), row(j + 2), fv);
}

// slope: dy/dx and dy/dz (central difference over 2 m)
export function groundSlope(x, z) {
  return [(groundY(x + 1, z) - groundY(x - 1, z)) / 2, (groundY(x, z + 1) - groundY(x, z - 1)) / 2];
}

// Split long triangle edges (in plan) so a flat-built mesh can follow the ground, then raise every vertex
// by the ground height under it. Works on non-indexed geometry with any float attributes.
export function drapeGeometry(g, maxLen = 18, lift = 0) {
  if (g.index) g = g.toNonIndexed();
  const names = ['position', ...Object.keys(g.attributes).filter((n) => n !== 'normal' && n !== 'position')];
  const src = names.map((n) => g.attributes[n]);
  const sizes = src.map((a) => a.itemSize);
  const outs = names.map(() => []);
  const count = g.attributes.position.count;
  const L2 = maxLen * maxLen;
  const vert = (vi) => src.map((a, k) => Array.from(a.array.subarray(vi * sizes[k], vi * sizes[k] + sizes[k])));
  const mid = (A, B) => A.map((arr, k) => arr.map((v, c) => (v + B[k][c]) / 2));
  const d2 = (A, B) => (A[0][0] - B[0][0]) ** 2 + (A[0][2] - B[0][2]) ** 2;
  const emit = (A, B, C, depth) => {
    const ab = d2(A, B), bc = d2(B, C), ca = d2(C, A), m = Math.max(ab, bc, ca);
    if (m > L2 && depth < 10) {
      if (m === ab) { const M = mid(A, B); emit(A, M, C, depth + 1); emit(M, B, C, depth + 1); }
      else if (m === bc) { const M = mid(B, C); emit(A, B, M, depth + 1); emit(A, M, C, depth + 1); }
      else { const M = mid(C, A); emit(A, B, M, depth + 1); emit(M, B, C, depth + 1); }
      return;
    }
    for (const V of [A, B, C]) V.forEach((arr, k) => outs[k].push(...arr));
  };
  const P = g.attributes.position.array;
  for (let t = 0; t + 2 < count; t += 3) {
    const o = t * 3;
    const m = Math.max((P[o] - P[o + 3]) ** 2 + (P[o + 2] - P[o + 5]) ** 2, (P[o + 3] - P[o + 6]) ** 2 + (P[o + 5] - P[o + 8]) ** 2, (P[o + 6] - P[o]) ** 2 + (P[o + 8] - P[o + 2]) ** 2);
    if (m <= L2) { for (let k = 0; k < src.length; k++) { const sz = sizes[k], a = src[k].array; for (let q = t * sz; q < (t + 3) * sz; q++) outs[k].push(a[q]); } continue; }
    emit(vert(t), vert(t + 1), vert(t + 2), 0);
  }
  const p = outs[0];
  for (let i = 0; i < p.length; i += 3) p[i + 1] += groundY(p[i], p[i + 2]) + lift;
  const ng = new (g.constructor)();
  names.forEach((n, k) => ng.setAttribute(n, new (src[k].constructor)(new Float32Array(outs[k]), sizes[k], src[k].normalized)));
  ng.computeVertexNormals();
  return ng;
}
