// Minimal GLB reader for the cars exported by scripts/cars/build_cars.py (meshes with POSITION / NORMAL and
// indices, one material per primitive, no textures). Returns { name: { geometry, materials: [names] } } where
// a mesh with several primitives becomes one geometry with groups (one per material).
import * as THREE from 'three';

const COMP = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };

export async function loadGLB(url) {
  const buf = await (await fetch(url)).arrayBuffer();
  const dv = new DataView(buf);
  if (dv.getUint32(0, true) !== 0x46546c67) throw new Error('not a GLB: ' + url);
  let off = 12, json = null, bin = null;
  while (off < buf.byteLength) {
    const len = dv.getUint32(off, true), type = dv.getUint32(off + 4, true);
    if (type === 0x4e4f534a) json = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, off + 8, len)));
    else if (type === 0x004e4942) bin = buf.slice(off + 8, off + 8 + len);
    off += 8 + len;
  }
  const acc = (i) => {
    const a = json.accessors[i], bv = json.bufferViews[a.bufferView], T = COMP[a.componentType], n = SIZE[a.type];
    return new T(bin, (bv.byteOffset || 0) + (a.byteOffset || 0), a.count * n);
  };
  const out = {};
  for (const node of json.nodes || []) {
    if (node.mesh === undefined) continue;
    const mesh = json.meshes[node.mesh];
    const pos = [], nor = [], idx = [], groups = [], mats = [];
    let base = 0;
    for (const p of mesh.primitives) {
      const P = acc(p.attributes.POSITION), N = p.attributes.NORMAL !== undefined ? acc(p.attributes.NORMAL) : null;
      const I = p.indices !== undefined ? acc(p.indices) : null;
      const start = idx.length;
      for (let k = 0; k < P.length; k++) pos.push(P[k]);
      if (N) for (let k = 0; k < N.length; k++) nor.push(N[k]);
      if (I) for (let k = 0; k < I.length; k++) idx.push(I[k] + base); else for (let k = 0; k < P.length / 3; k++) idx.push(k + base);
      groups.push([start, idx.length - start, mats.length]);
      mats.push(p.material !== undefined ? json.materials[p.material].name : 'paint');
      base += P.length / 3;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    if (nor.length) g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); else g.computeVertexNormals();
    g.setIndex(idx);
    for (const [s, c, m] of groups) g.addGroup(s, c, m);
    // node transforms are identity in our exports (applied in Blender)
    out[node.name || mesh.name] = { geometry: g, materials: mats };
  }
  return out;
}

// Full reader for textured models (www/models/malibu-hq.glb, exported by scripts/cars/import_malibu_hq.py):
// POSITION / NORMAL / TEXCOORD_0, glTF PBR materials with their embedded JPEG / PNG textures (base colour,
// metal-rough, normal, occlusion), BLEND alpha and the clearcoat extension. Returns { name: { geometry,
// materials: [THREE.Material], names: [material names] } } (node transforms are applied in Blender).
export async function loadGLBFull(url, signal) {
  const buf = await (await fetch(url, signal ? { signal } : undefined)).arrayBuffer();
  const dv = new DataView(buf);
  if (dv.getUint32(0, true) !== 0x46546c67) throw new Error('not a GLB: ' + url);
  let off = 12, json = null, bin = null;
  while (off < buf.byteLength) {
    const len = dv.getUint32(off, true), type = dv.getUint32(off + 4, true);
    if (type === 0x4e4f534a) json = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, off + 8, len)));
    else if (type === 0x004e4942) bin = buf.slice(off + 8, off + 8 + len);
    off += 8 + len;
  }
  const acc = (i) => {
    const a = json.accessors[i], bv = json.bufferViews[a.bufferView], T = COMP[a.componentType], n = SIZE[a.type];
    return new T(bin, (bv.byteOffset || 0) + (a.byteOffset || 0), a.count * n);
  };
  const bitmaps = await Promise.all((json.images || []).map((im) => {
    const bv = json.bufferViews[im.bufferView];
    const blob = new Blob([new Uint8Array(bin, bv.byteOffset || 0, bv.byteLength)], { type: im.mimeType });
    return createImageBitmap(blob, { imageOrientation: 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  }));
  const texCache = new Map();
  const tex = (ref, srgb) => {
    if (!ref) return null;
    const src = json.textures[ref.index].source, key = src + (srgb ? 's' : 'l');
    if (!texCache.has(key)) {
      const t = new THREE.Texture(bitmaps[src]);
      t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; t.needsUpdate = true;
      texCache.set(key, t);
    }
    return texCache.get(key);
  };
  const materials = (json.materials || []).map((m) => {
    const pbr = m.pbrMetallicRoughness || {}, cc = m.extensions && m.extensions.KHR_materials_clearcoat;
    const f = pbr.baseColorFactor || [1, 1, 1, 1];
    const p = {
      name: m.name, color: new THREE.Color(f[0], f[1], f[2]),
      map: tex(pbr.baseColorTexture, true),
      metalness: pbr.metallicFactor ?? 1, roughness: pbr.roughnessFactor ?? 1,
      metalnessMap: tex(pbr.metallicRoughnessTexture, false), roughnessMap: tex(pbr.metallicRoughnessTexture, false),
      normalMap: tex(m.normalTexture, false), aoMap: tex(m.occlusionTexture, false),
    };
    if (m.alphaMode === 'BLEND') Object.assign(p, { transparent: true, depthWrite: false, opacity: f[3] });
    if (m.doubleSided) p.side = THREE.DoubleSide;
    for (const k of Object.keys(p)) if (p[k] === null) delete p[k];
    return cc ? new THREE.MeshPhysicalMaterial({ ...p, clearcoat: cc.clearcoatFactor ?? 0, clearcoatRoughness: cc.clearcoatRoughnessFactor ?? 0 })
      : new THREE.MeshStandardMaterial(p);
  });
  const out = {};
  for (const node of json.nodes || []) {
    if (node.mesh === undefined) continue;
    const mesh = json.meshes[node.mesh];
    const pos = [], nor = [], uv = [], idx = [], groups = [], mats = [], names = [];
    let base = 0;
    for (const p of mesh.primitives) {
      const P = acc(p.attributes.POSITION), N = p.attributes.NORMAL !== undefined ? acc(p.attributes.NORMAL) : null;
      const U = p.attributes.TEXCOORD_0 !== undefined ? acc(p.attributes.TEXCOORD_0) : null;
      const I = p.indices !== undefined ? acc(p.indices) : null;
      const start = idx.length;
      for (let k = 0; k < P.length; k++) pos.push(P[k]);
      if (N) for (let k = 0; k < N.length; k++) nor.push(N[k]);
      if (U) for (let k = 0; k < U.length; k++) uv.push(U[k]); else for (let k = 0; k < P.length / 3 * 2; k++) uv.push(0);
      if (I) for (let k = 0; k < I.length; k++) idx.push(I[k] + base); else for (let k = 0; k < P.length / 3; k++) idx.push(k + base);
      groups.push([start, idx.length - start, mats.length]);
      const mi = p.material;
      mats.push(mi !== undefined ? materials[mi] : new THREE.MeshStandardMaterial());
      names.push(mi !== undefined ? json.materials[mi].name : '');
      base += P.length / 3;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    if (nor.length) g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); else g.computeVertexNormals();
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    for (const [s, c, m] of groups) g.addGroup(s, c, m);
    g.computeBoundingSphere();
    out[node.name || mesh.name] = { geometry: g, materials: mats, names };
  }
  return out;
}
