// Street trees of Tashkent, built procedurally once and shared by every map cell (instanced per cell).
// Each tree is two meshes: WOOD (trunk and a real branch structure, with the white-washed lower trunk seen on
// Tashkent streets) and CROWN (irregular leaf clusters at the branch ends, with a leaf texture and darker
// insides). In winter the deciduous crowns are hidden and the bare branches remain; evergreens keep theirs.
// Types (as in the map data): 0 plane tree (chinar), 1 fruit tree (apricot / mulberry), 2 elm (qayrag'och),
// 3 poplar (terak), 4 juniper / conifer (archa). Two variants of each, so neighbours are not copies.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const UP = new THREE.Vector3(0, 1, 0);

function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9 >>> 0) / 4294967296); }

// a tapered branch from a to b (open cylinder), coloured per vertex (bark, or white wash below `wash` m)
function limb(a, b, r0, r1, seg, bark, wash) {
  const d = new THREE.Vector3().subVectors(b, a), len = d.length();
  const g = new THREE.CylinderGeometry(r1, r0, len, seg, 1, true);
  g.translate(0, len / 2, 0);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()));
  g.translate(a.x, a.y, a.z);
  g.deleteAttribute('uv');
  const p = g.attributes.position, c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), w = wash && y < wash;
    const k = w ? 0.93 : bark[0] * (0.92 + ((i * 7) % 5) * 0.03);
    c.set(w ? [k, k, k * 0.98] : [k, bark[1] * (0.92 + ((i * 3) % 4) * 0.03), bark[2]], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}

// an irregular leaf cluster: a low-poly sphere with every vertex pushed in or out by a little noise
function cluster(r, c, rnd, flat = 1) {
  const g = mergeVertices(new THREE.IcosahedronGeometry(r, 1).deleteAttribute('normal').deleteAttribute('uv'));
  const p = g.attributes.position, col = new Float32Array(p.count * 3), uv = new Float32Array(p.count * 2);
  const ph = rnd() * 10;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = 0.78 + 0.34 * (0.5 + 0.5 * Math.sin(x * 2.3 + ph) * Math.cos(z * 2.1 - ph) * Math.sin(y * 1.7 + ph * 0.5)) + (rnd() - 0.5) * 0.22;
    x *= n; z *= n; y *= n * flat;
    p.setXYZ(i, x + c.x, y + c.y, z + c.z);
    // ambient light: darker underneath and inside the crown
    const ao = 0.62 + 0.38 * Math.max(0, Math.min(1, (y / (r * flat) + 1) / 2));
    col.set([ao, ao, ao], i * 3);
    uv[i * 2] = (Math.atan2(z, x) / Math.PI + 1) * 1.2; uv[i * 2 + 1] = (y / r + 1) * 0.6;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

// branches: from `a` along `dir`, `depth` levels; returns the tips (where leaves grow)
function grow(parts, tips, a, dir, len, rad, depth, rnd, S) {
  const b = a.clone().addScaledVector(dir, len);
  parts.push(limb(a, b, rad, rad * 0.62, depth >= 2 ? 5 : 3, S.bark, 0));
  if (depth <= 0) {
    // two thin twigs at every branch end: what a bare tree shows in winter
    for (let i = 0; i < 2; i++) {
      const tw = dir.clone().add(new THREE.Vector3(rnd() - 0.5, rnd() * 0.6, rnd() - 0.5)).normalize();
      parts.push(limb(b, b.clone().addScaledVector(tw, len * 0.55), rad * 0.5, rad * 0.2, 3, S.bark, 0));
    }
    tips.push(b); return;
  }
  const n = S.split[0] + Math.floor(rnd() * (S.split[1] - S.split[0] + 1));
  for (let i = 0; i < n; i++) {
    const az = (i / n) * Math.PI * 2 + rnd() * 1.2, tilt = S.tilt[0] + rnd() * (S.tilt[1] - S.tilt[0]);
    const nd = dir.clone().applyAxisAngle(new THREE.Vector3(Math.cos(az), 0, Math.sin(az)), tilt);
    nd.lerp(UP, S.up).normalize();
    grow(parts, tips, b, nd, len * (0.62 + rnd() * 0.18), rad * 0.6, depth - 1, rnd, S);
  }
  if (depth === 1 && rnd() < 0.6) tips.push(b);
}

const SPECIES = [
  // plane tree: tall pale trunk, broad high crown of big clusters
  { H: 2.9, r: 0.27, bark: [0.4, 0.38, 0.32], wash: 1.1, len: 2.3, depth: 3, split: [3, 3], tilt: [0.55, 0.95], up: 0.15, leaf: 1.8, flat: 0.78 },
  // fruit tree: short trunk, low wide crown
  { H: 1.6, r: 0.15, bark: [0.4, 0.33, 0.27], wash: 0.9, len: 1.4, depth: 3, split: [2, 3], tilt: [0.6, 1.0], up: 0.1, leaf: 1.0, flat: 0.75 },
  // elm: dense rounded crown
  { H: 2.6, r: 0.24, bark: [0.36, 0.32, 0.28], wash: 1.1, len: 2.2, depth: 3, split: [3, 3], tilt: [0.5, 0.9], up: 0.2, leaf: 1.75, flat: 0.88 },
  // poplar: columnar, branches steep up along the trunk
  { H: 2.4, r: 0.22, bark: [0.55, 0.55, 0.5], wash: 1.1, len: 4.4, depth: 2, split: [3, 4], tilt: [0.12, 0.3], up: 0.55, leaf: 1.05, flat: 1.5, poplar: true },
  // conifer (juniper / pine): narrow layered crown, dark, evergreen
  { H: 1.2, r: 0.16, bark: [0.38, 0.3, 0.24], wash: 0, len: 0, depth: 0, conifer: true, leaf: 1.0 },
];

function makeTree(type, variant) {
  const S = SPECIES[type], rnd = rng(1009 * (type + 1) + 7919 * (variant + 1));
  const parts = [], tips = [], leaves = [];
  const k = 0.88 + rnd() * 0.24;
  if (S.conifer) {
    // a trunk to the top, whorls of short dark clusters getting smaller upwards
    const H = 6.2 * k;
    parts.push(limb(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, H, 0), S.r, 0.04, 6, S.bark, 0));
    const lay = 6;
    for (let i = 0; i < lay; i++) {
      const y = 1.3 + (H - 1.3) * (i / lay), w = (1 - i / lay) * 1.5 + 0.35;
      const n = Math.max(3, Math.round(6 - i * 0.7));
      for (let j = 0; j < n; j++) {
        const az = (j / n) * Math.PI * 2 + rnd() * 0.8 + i;
        leaves.push(cluster(0.55 + w * 0.35, new THREE.Vector3(Math.cos(az) * w * 0.55, y + rnd() * 0.3, Math.sin(az) * w * 0.55), rnd, 0.7));
      }
    }
    leaves.push(cluster(0.4, new THREE.Vector3(0, H + 0.1, 0), rnd, 1.2));
  } else {
    const H = S.H * k, top = new THREE.Vector3((rnd() - 0.5) * 0.3, H, (rnd() - 0.5) * 0.3);
    parts.push(limb(new THREE.Vector3(0, 0, 0), top, S.r, S.r * 0.72, 7, S.bark, S.wash));
    if (S.poplar) {
      // poplar: a leader up the middle and short steep branches all along it
      const lead = top.clone().add(new THREE.Vector3(0, S.len * 2.2, 0));
      parts.push(limb(top, lead, S.r * 0.72, 0.05, 5, S.bark, 0));
      for (let i = 0; i < 9; i++) {
        const y = H + (lead.y - H) * (i / 9), az = i * 2.4 + rnd();
        const a = new THREE.Vector3(top.x * (1 - i / 9), y, top.z * (1 - i / 9));
        const d = new THREE.Vector3(Math.cos(az) * 0.35, 1, Math.sin(az) * 0.35).normalize();
        const b = a.clone().addScaledVector(d, 1.6 * (1 - i / 14));
        parts.push(limb(a, b, 0.07, 0.03, 3, S.bark, 0));
        leaves.push(cluster(S.leaf * (1.05 - i / 18), b.clone().add(new THREE.Vector3(0, 0.3, 0)), rnd, S.flat));
      }
      leaves.push(cluster(0.8, lead, rnd, 1.6));
    } else {
      grow(parts, tips, top, new THREE.Vector3(0, 1, 0), S.len * k, S.r * 0.7, S.depth - 1, rnd, S);
      for (const t of tips) leaves.push(cluster(S.leaf * (0.8 + rnd() * 0.45), t, rnd, S.flat));
      // fill the middle of the crown so it is not see-through in summer
      const c = tips.reduce((a, t) => a.add(t), new THREE.Vector3()).multiplyScalar(1 / tips.length);
      leaves.push(cluster(S.leaf * 1.45, c.multiplyScalar(1).setY(c.y - S.leaf * 0.35), rnd, S.flat));
    }
  }
  const wood = mergeGeometries(parts); wood.computeVertexNormals();
  const crown = mergeGeometries(leaves); crown.computeVertexNormals();
  wood.userData.shared = crown.userData.shared = true;
  return { wood, crown };
}

let MODELS = null;
export function treeModels() {
  if (!MODELS) MODELS = SPECIES.map((_, t) => [0, 1].map((v) => makeTree(t, v)));
  return MODELS;
}

// leaves: speckles of small leaves in several greys (the crown's own colour tints them per tree)
let LEAF_TEX = null;
export function leafTexture() {
  if (LEAF_TEX) return LEAF_TEX;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), r = rng(42);
  g.fillStyle = '#9a9a9a'; g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 900; i++) {
    const v = 110 + Math.floor(r() * 140), x = r() * 128, y = r() * 128, s = 2 + r() * 4, a = r() * Math.PI;
    g.fillStyle = `rgb(${v},${v},${v})`; g.beginPath(); g.ellipse(x, y, s, s * 0.55, a, 0, Math.PI * 2); g.fill();
  }
  for (let i = 0; i < 160; i++) { g.fillStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.arc(r() * 128, r() * 128, 1 + r() * 2.5, 0, Math.PI * 2); g.fill(); }
  LEAF_TEX = new THREE.CanvasTexture(c); LEAF_TEX.wrapS = LEAF_TEX.wrapT = THREE.RepeatWrapping; LEAF_TEX.colorSpace = THREE.SRGBColorSpace;
  return LEAF_TEX;
}
