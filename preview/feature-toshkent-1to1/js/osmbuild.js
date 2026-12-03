// Builds one 500 m cell of the real Tashkent map (format v2, see scripts/tashkent-map/build.py):
// buildings by type (mahalla houses with tin roofs, panel blocks, shops with storefronts, schools,
// mosques with domes, glass towers, canopies), roads at their mapped width with lane markings and
// kerbs, sidewalks, street trees, bus shelters, metro entrances, traffic lights and shop signs.
//
// Data (c) OpenStreetMap contributors, ODbL 1.0.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { groundY, drapeGeometry } from './terrain.js?v=ac310ceb';
import { treeModels } from './trees.js?v=ac310ceb';
import { surfaceShader } from './surfaces.js?v=ac310ceb';
import { facadeTexture, storefrontAtlas, STOREFRONTS, dayGlassTexture, busStopParts, crossingSignTexture } from './cityday.js?v=ac310ceb';

export const WALK = 3.2;
const BUCKET = 25;
const UP = new THREE.Vector3(0, 1, 0);
export const hashStr = (x, z) => { const h = Math.imul((x * 73856093) ^ (z * 19349663), 2654435761) >>> 0; return h / 4294967296; };

// ------------------------------------------------------------------ shared materials (made once)
function canvas(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
// asphalt: fine aggregate, darker tyre tracks, a few sealed cracks and patches; tiles every 7 m in world space
function asphalt(base, worn) {
  return canvas(256, 256, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    let r = 7; const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 9000; i++) { const v = 50 + rnd() * 70; g.fillStyle = `rgba(${v},${v},${v + 4},${0.18 + rnd() * 0.25})`; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 1.4, 1 + rnd() * 1.4); }
    for (let i = 0; i < 6; i++) { g.fillStyle = `rgba(0,0,0,${0.05 + rnd() * 0.05})`; g.fillRect(rnd() * w, rnd() * h, 30 + rnd() * 60, 20 + rnd() * 50); }
    if (worn) for (let i = 0; i < 5; i++) { g.fillStyle = `rgba(150,148,140,${0.08 + rnd() * 0.08})`; g.fillRect(rnd() * w, rnd() * h, 20 + rnd() * 40, 14 + rnd() * 30); }
    g.strokeStyle = 'rgba(18,18,20,0.55)'; g.lineWidth = 1.4;
    for (let i = 0; i < 4; i++) { let x = rnd() * w, y = rnd() * h; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (rnd() - 0.5) * 30; y += rnd() * 22; g.lineTo(x, y); } g.stroke(); }
  });
}
function paving() {
  return canvas(128, 128, (g, w, h) => {
    g.fillStyle = '#b9b3a6'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 16) for (let x = (y / 16) % 2 ? 8 : 0; x < w; x += 16) {
      const v = 170 + Math.random() * 30; g.fillStyle = `rgb(${v},${v - 5},${v - 14})`; g.fillRect(x + 1, y + 1, 14, 14);
    }
  });
}
// ground cover textures, 8 m per tile
function groundTex(base, spots, stripes) {
  return canvas(128, 128, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    let r = 11; const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 700; i++) { const [c, a] = spots[Math.floor(rnd() * spots.length)]; g.fillStyle = c; g.globalAlpha = a; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 3, 1 + rnd() * 3); }
    g.globalAlpha = 1;
    if (stripes) { g.fillStyle = 'rgba(255,255,255,0.12)'; for (let y = 0; y < h; y += 32) g.fillRect(0, y, w, 16); }
  });
}
// cast concrete for bridges, ramp and tunnel walls: grey with formwork joints every 3 m and some staining
function concreteTex() {
  return canvas(256, 256, (g, w, h) => {
    g.fillStyle = '#b8b4aa'; g.fillRect(0, 0, w, h);
    let r = 5; const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 5000; i++) { const v = 150 + rnd() * 60; g.fillStyle = `rgba(${v},${v - 3},${v - 8},0.25)`; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2); }
    for (let i = 0; i < 8; i++) { const x = rnd() * w; const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(70,66,60,0)'); gr.addColorStop(1, 'rgba(70,66,60,0.07)'); g.fillStyle = gr; g.fillRect(x, 0, 6 + rnd() * 20, h); }
    g.fillStyle = 'rgba(60,58,54,0.55)'; g.fillRect(0, 0, 2, h); g.fillRect(w / 2, 0, 1, h); g.fillRect(0, 0, w, 2);
  });
}
// the painted bicycle for cycle lanes (white on transparent), front wheel towards +v
function bikeTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'); g.strokeStyle = '#eceae2'; g.lineWidth = 4;
  g.beginPath(); g.arc(32, 16, 11, 0, 7); g.stroke(); g.beginPath(); g.arc(32, 48, 11, 0, 7); g.stroke();
  g.beginPath(); g.moveTo(32, 48); g.lineTo(32, 30); g.lineTo(32, 16); g.moveTo(24, 30); g.lineTo(40, 30); g.moveTo(32, 38); g.lineTo(26, 40); g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function fenceTex() {
  const c = document.createElement('canvas'); c.width = 32; c.height = 64;
  const g = c.getContext('2d'); g.clearRect(0, 0, 32, 64);
  g.fillStyle = '#3d444b'; g.fillRect(0, 0, 32, 4); g.fillRect(0, 56, 32, 4); g.fillRect(0, 30, 32, 3);
  for (let x = 2; x < 32; x += 8) g.fillRect(x, 0, 3, 64);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
// Road signs in the Uzbek (Vienna convention) style, one 128 px cell each in a shared atlas
export const SIGN_CELLS = ['speed5', 'speed10', 'speed20', 'speed30', 'speed40', 'speed50', 'speed60', 'speed70', 'speed80', 'speed90', 'speed100',
  'stop', 'give_way', 'no_entry', 'oneway', 'no_left', 'no_right', 'no_u', 'no_straight', 'only_straight', 'only_left', 'only_right', 'camera', 'children'];
let signAtlasTex = null;
export function roadSignAtlas() {
  if (signAtlasTex) return signAtlasTex;
  const N = 8, C = 128, rows = Math.ceil(SIGN_CELLS.length / N);
  const cv = document.createElement('canvas'); cv.width = N * C; cv.height = rows * C;
  const g = cv.getContext('2d');
  const arrow = (cx, cy, ang, len, col) => {
    g.save(); g.translate(cx, cy); g.rotate(ang); g.fillStyle = col;
    g.fillRect(-7, -len / 2 + 14, 14, len - 14); g.beginPath(); g.moveTo(0, -len / 2 - 4); g.lineTo(18, -len / 2 + 18); g.lineTo(-18, -len / 2 + 18); g.closePath(); g.fill(); g.restore();
  };
  const turnArrow = (dir, col) => {      // up then bend left (-1) / right (+1)
    g.fillStyle = col; g.fillRect(57, 58, 14, 40); g.fillRect(dir > 0 ? 57 : 37, 44, 34, 14);
    g.beginPath(); const x = dir > 0 ? 92 : 36; g.moveTo(x, 51); g.lineTo(x - dir * 16, 33); g.lineTo(x - dir * 16, 69); g.closePath(); g.fill();
  };
  SIGN_CELLS.forEach((k, i) => {
    g.save(); g.translate((i % N) * C, Math.floor(i / N) * C);
    const ring = (fill = '#fff') => { g.fillStyle = '#d32f2f'; g.beginPath(); g.arc(64, 64, 60, 0, 7); g.fill(); g.fillStyle = fill; g.beginPath(); g.arc(64, 64, 47, 0, 7); g.fill(); };
    const blue = () => { g.fillStyle = '#1565c0'; g.beginPath(); g.arc(64, 64, 60, 0, 7); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 4; g.stroke(); };
    const slash = () => { g.strokeStyle = '#d32f2f'; g.lineWidth = 12; g.beginPath(); g.moveTo(31, 31); g.lineTo(97, 97); g.stroke(); };
    if (k.startsWith('speed')) {
      ring(); g.fillStyle = '#111'; g.textAlign = 'center'; g.textBaseline = 'middle';
      const n = k.slice(5); g.font = `bold ${n.length > 2 ? 40 : 52}px Arial, sans-serif`; g.fillText(n, 64, 68);
    } else if (k === 'stop') {
      g.fillStyle = '#fff'; g.beginPath(); for (let a = 0; a < 8; a++) { const t = Math.PI / 8 + a * Math.PI / 4; g.lineTo(64 + Math.cos(t) * 62, 64 + Math.sin(t) * 62); } g.closePath(); g.fill();
      g.fillStyle = '#c62828'; g.beginPath(); for (let a = 0; a < 8; a++) { const t = Math.PI / 8 + a * Math.PI / 4; g.lineTo(64 + Math.cos(t) * 57, 64 + Math.sin(t) * 57); } g.closePath(); g.fill();
      g.fillStyle = '#fff'; g.font = 'bold 36px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('STOP', 64, 66);
    } else if (k === 'give_way') {
      g.fillStyle = '#d32f2f'; g.beginPath(); g.moveTo(4, 12); g.lineTo(124, 12); g.lineTo(64, 120); g.closePath(); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.moveTo(24, 24); g.lineTo(104, 24); g.lineTo(64, 96); g.closePath(); g.fill();
    } else if (k === 'no_entry') {
      g.fillStyle = '#d32f2f'; g.beginPath(); g.arc(64, 64, 60, 0, 7); g.fill(); g.fillStyle = '#fff'; g.fillRect(22, 54, 84, 20);
    } else if (k === 'oneway') {
      g.fillStyle = '#1565c0'; g.fillRect(6, 6, 116, 116); g.strokeStyle = '#fff'; g.lineWidth = 4; g.strokeRect(8, 8, 112, 112); arrow(64, 64, 0, 84, '#fff');
    } else if (k === 'no_left' || k === 'no_right') {
      ring(); turnArrow(k === 'no_left' ? -1 : 1, '#111'); slash();
    } else if (k === 'no_u') {
      ring(); g.strokeStyle = '#111'; g.lineWidth = 12; g.beginPath(); g.arc(58, 56, 16, Math.PI, 0); g.stroke(); g.fillStyle = '#111'; g.fillRect(36, 56, 12, 36); g.beginPath(); g.moveTo(62, 66); g.lineTo(90, 66); g.lineTo(76, 84); g.closePath(); g.fill(); slash();
    } else if (k === 'no_straight') {
      ring(); arrow(64, 66, 0, 70, '#111'); slash();
    } else if (k === 'only_straight') { blue(); arrow(64, 66, 0, 76, '#fff'); }
    else if (k === 'only_left' || k === 'only_right') { blue(); turnArrow(k === 'only_left' ? -1 : 1, '#fff'); }
    else if (k === 'children') {        // 1.23 "Bolalar": red triangle, two children walking
      g.fillStyle = '#d32f2f'; g.beginPath(); g.moveTo(64, 4); g.lineTo(124, 116); g.lineTo(4, 116); g.closePath(); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.moveTo(64, 26); g.lineTo(106, 104); g.lineTo(22, 104); g.closePath(); g.fill();
      g.fillStyle = '#111';
      for (const [cx, s] of [[54, 1], [76, 0.8]]) {
        g.beginPath(); g.arc(cx, 58 + (1 - s) * 14, 6 * s, 0, 7); g.fill();
        g.fillRect(cx - 5 * s, 66 + (1 - s) * 14, 10 * s, 18 * s);
        g.fillRect(cx - 5 * s, 84 + (1 - s) * 14, 4 * s, 14 * s); g.fillRect(cx + 2 * s, 84 + (1 - s) * 14, 4 * s, 14 * s);
      }
    } else if (k === 'camera') {
      g.fillStyle = '#1565c0'; g.fillRect(6, 6, 116, 116); g.strokeStyle = '#fff'; g.lineWidth = 4; g.strokeRect(8, 8, 112, 112);
      g.fillStyle = '#fff'; g.fillRect(30, 46, 54, 34); g.beginPath(); g.moveTo(84, 54); g.lineTo(102, 44); g.lineTo(102, 82); g.lineTo(84, 72); g.closePath(); g.fill();
      g.fillStyle = '#1565c0'; g.beginPath(); g.arc(52, 63, 10, 0, 7); g.fill(); g.fillStyle = '#fff'; g.font = 'bold 15px Arial, sans-serif'; g.textAlign = 'center'; g.fillText('RADAR', 64, 104);
    }
    g.restore();
  });
  signAtlasTex = new THREE.CanvasTexture(cv); signAtlasTex.colorSpace = THREE.SRGBColorSpace; signAtlasTex.anisotropy = 8;
  return signAtlasTex;
}
function signCell(kind, value) {
  if (kind === 'speed') { const v = [5, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100].reduce((a, b) => (Math.abs(b - value) < Math.abs(a - value) ? b : a)); return SIGN_CELLS.indexOf('speed' + v); }
  if (kind === 'camera') return SIGN_CELLS.indexOf('camera');
  if (kind === 'children') return SIGN_CELLS.indexOf('children');
  return SIGN_CELLS.indexOf(kind);
}

function metalFacade() {
  return canvas(128, 256, (g, w, h) => {
    g.fillStyle = '#b9bcbf'; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 6) { g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(x, 0, 2, h); }
    g.fillStyle = 'rgba(60,70,80,0.55)'; for (let x = 10; x < w; x += 42) g.fillRect(x, h * 0.86, 26, h * 0.14);
  });
}
function letterTex(text, bg, fg = '#ffffff', w = 128, h = 128, font = 'bold 96px Arial, sans-serif') {
  return canvas(w, h, (g) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = font; g.fillText(text, w / 2, h / 2 + 6);
  });
}

// look slots: [style, wall colour, uv metres per texture width]
const LOOKS = [
  ['brick', '#e0c08c'], ['brick', '#c98a5f'], ['arch', '#eee3cc'], ['arch', '#e6dccb'],     // 0-3 houses
  ['panel', '#e6e0d2'], ['panel', '#d5dadf'], ['panel', '#e9dfcf'], ['band', '#eceae4'],    // 4-7 blocks
  ['band', '#efe7d6'], ['metal', ''], ['glass', ''], ['arch', '#f1ece2'],                  // 8-11 public / industry / glass / religious
  ['brick', '#d9c9a8'], ['arch', '#d8cbb3'], ['panel', '#ddd3c2'], ['panel', '#cfd6d9'],    // 12-15 more houses and blocks
  ['brick', '#b9875e'], ['band', '#e2dccf'], ['panel', '#e4d8c6'], ['arch', '#efe2c4'],     // 16-19
  ['arch', '#d2b178'], ['arch', '#c08a5c'],                                                  // 20-21 old yellow / red brick with arched windows
];
const LOOK_FOR = [[0, 1, 2, 3, 12, 13, 16, 19], [4, 5, 6, 14, 15, 18, 7], [7, 8, 5, 17], [8, 2, 7, 17], [9], [11, 19], [10, 7], [9]];

export function makeMaterials() {
  const walls = LOOKS.map(([st, c], i) => {
    const map = st === 'metal' ? metalFacade() : st === 'glass' ? dayGlassTexture() : facadeTexture(st, c, i + 3);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    // the facade picture doubles as a bump map: window recesses, panel joints and brick courses catch the light
    return new THREE.MeshLambertMaterial({ map, vertexColors: true, bumpMap: map, bumpScale: 1.6 });
  });
  // HIGH / ULTRA: physically based facades. Glass is smooth and reflects the sky and the street (the live
  // reflection cube), walls stay matt; the same facade picture is the bump map.
  const roughFrom = (map) => {
    const img = map.image; if (!img || !img.width) return null;
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const g = c.getContext('2d'); g.drawImage(img, 0, 0);
    const id = g.getImageData(0, 0, c.width, c.height), a = id.data;
    for (let i = 0; i < a.length; i += 4) { const lum = (a[i] + a[i + 1] + a[i + 2]) / 3, glass = lum < 95 && a[i + 2] >= a[i]; const v = glass ? 30 : 215 + (lum % 20); a[i] = a[i + 1] = a[i + 2] = v; }
    g.putImageData(id, 0, 0);
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  };
  const wallsPBR = walls.map((m) => new THREE.MeshStandardMaterial({ map: m.map, vertexColors: true, bumpMap: m.map, bumpScale: 1.6, roughnessMap: roughFrom(m.map), roughness: 1, metalness: 0, envMapIntensity: 0.55 }));
  const roadMat = (tex, k) => surfaceShader(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.86, metalness: 0, envMapIntensity: 0.25, polygonOffset: true, polygonOffsetFactor: -1 - k, polygonOffsetUnits: -1 - k }), 'asphalt');
  const a0 = asphalt('#4a4f57', true), a1 = asphalt('#464b53', false), a2 = asphalt('#3f444b', false);   // cool grey: warm sun made the old ones look brown
  return {
    walls, wallsPBR,
    store: new THREE.MeshLambertMaterial({ map: storefrontAtlas() }),
    roof: new THREE.MeshLambertMaterial({ vertexColors: true }),
    tin: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.35 }),
    dome: new THREE.MeshStandardMaterial({ color: 0x2fa9c0, roughness: 0.35, metalness: 0.1 }),
    // roads: [kind][level] level 0 ground, 1 bridge (drawn over crossings), 2 tunnel (under)
    road: [a0, a1, a2].map((t, kind) => [roadMat(t, kind), roadMat(t, kind + 4), roadMat(t, -0.5)]),
    // road paint: slightly off-white, a little worn (not a glowing white)
    marking: new THREE.MeshStandardMaterial({ color: 0xdedfd8, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8 }),
    markingYellow: new THREE.MeshStandardMaterial({ color: 0xe2b52a, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8 }),
    kerb: new THREE.MeshLambertMaterial({ color: 0xc9c6bd }),
    concrete: new THREE.MeshLambertMaterial({ map: concreteTex(), color: 0xe8e4da, side: THREE.DoubleSide }),
    balcony: new THREE.MeshLambertMaterial({ color: 0xd8d2c4 }),
    cycleLane: new THREE.MeshStandardMaterial({ color: 0x8e4b3c, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }),
    bikeSign: new THREE.MeshStandardMaterial({ map: bikeTex(), transparent: true, alphaTest: 0.4, roughness: 0.7, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -9, polygonOffsetUnits: -9 }),
    lampPole: new THREE.MeshStandardMaterial({ color: 0x8c949b, roughness: 0.55, metalness: 0.6 }),
    lampHead: new THREE.MeshStandardMaterial({ color: 0xd9dde0, roughness: 0.4, metalness: 0.2, emissive: 0xffc27a, emissiveIntensity: 0 }),
    tunnelLamp: new THREE.MeshBasicMaterial({ color: 0xfff1d0, side: THREE.DoubleSide }),
    walk: surfaceShader(new THREE.MeshStandardMaterial({ map: paving(), roughness: 0.92, envMapIntensity: 0.2, polygonOffset: true, polygonOffsetFactor: -0.5, polygonOffsetUnits: -0.5 }), 'paving'),
    props: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.2 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x9fc4d6, transparent: true, opacity: 0.35, roughness: 0.05, depthWrite: false }),
    metroM: new THREE.MeshBasicMaterial({ map: letterTex('M', '#1557b0') }),
    crossSign: new THREE.MeshLambertMaterial({ map: crossingSignTexture(), side: THREE.DoubleSide }),
    roadSign: new THREE.MeshBasicMaterial({ map: roadSignAtlas(), transparent: true, alphaTest: 0.3 }),
    signBack: new THREE.MeshLambertMaterial({ color: 0x8a9096 }),
    wallPlain: new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }),
    fence: new THREE.MeshLambertMaterial({ map: fenceTex(), transparent: false, alphaTest: 0.5, side: THREE.DoubleSide }),
    // 0 lawn / park, 1 (unused), 2 industrial concrete, 3 market / commercial paving, 4 water, 5 cemetery, 6 wood,
    // 7 fields and orchards, 8 building site, 9 sports pitch
    land: [
      groundTex('#6f8f4a', [['#5d7d3c', 0.6], ['#86a35a', 0.5], ['#9a8f5e', 0.25]]),
      groundTex('#a39d8a', [['#8f8a78', 0.5]]),
      groundTex('#7d7c77', [['#6b6a65', 0.5], ['#8f8d87', 0.4], ['#5c5b57', 0.3]]),
      groundTex('#868076', [['#77716a', 0.5], ['#958f84', 0.4]]),
      groundTex('#4f7c8c', [['#5f8f9e', 0.5], ['#46707f', 0.4]]),
      groundTex('#7a8a58', [['#6a7a48', 0.5], ['#a29a7a', 0.4]]),
      groundTex('#56733d', [['#46632e', 0.6], ['#6a8a4a', 0.4]]),
      groundTex('#8f8a5a', [['#7a7a48', 0.5], ['#a09a6a', 0.4], ['#6f8a48', 0.3]]),
      groundTex('#8f7a5a', [['#7d6a4d', 0.6], ['#a08a68', 0.4]]),
      groundTex('#4f8a46', [['#5f9a52', 0.5]], true),
    ].map((map, i) => new THREE.MeshStandardMaterial({ map, roughness: i === 4 ? 0.15 : 0.95, metalness: 0, envMapIntensity: i === 4 ? 0.9 : 0.15, polygonOffset: true, polygonOffsetFactor: -0.2, polygonOffsetUnits: -0.2 })),
    busSign: null,
  };
}

// ------------------------------------------------------------------ building pieces
const ROOF_TIN = ['#5f7f6a', '#8b4a3c', '#9aa1a8', '#6d7f95', '#a8a39a', '#4f6d7a'];
function hipRoof(xs, zs, h, out, col) {
  // oriented box from the longest edge, then a hip roof over it (1.1 - 1.6 m high, 0.3 m overhang)
  const n = xs.length;
  let bi = 0, bl = 0;
  for (let i = 0; i < n; i++) { const j = (i + 1) % n, l = Math.hypot(xs[j] - xs[i], zs[j] - zs[i]); if (l > bl) { bl = l; bi = i; } }
  const j = (bi + 1) % n;
  const ux = (xs[j] - xs[bi]) / bl, uz = (zs[j] - zs[bi]) / bl, vx = -uz, vz = ux;
  let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
  for (let i = 0; i < n; i++) { const a = xs[i] * ux + zs[i] * uz, b = xs[i] * vx + zs[i] * vz; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); }
  a0 -= 0.3; a1 += 0.3; b0 -= 0.3; b1 += 0.3;
  const L = a1 - a0, W = b1 - b0;
  const rise = Math.min(1.6, Math.max(1.0, W * 0.16));
  const inset = Math.min(L / 2, W / 2);
  const P = (a, b, y) => [ux * a + vx * b, y, uz * a + vz * b];
  const c1 = P(a0, b0, h), c2 = P(a1, b0, h), c3 = P(a1, b1, h), c4 = P(a0, b1, h);
  const bm = (b0 + b1) / 2;
  const r1 = P(a0 + inset, bm, h + rise), r2 = P(a1 - inset, bm, h + rise);
  const tri = (p, q, r) => { out.p.push(...p, ...q, ...r); for (let k = 0; k < 3; k++) out.c.push(col.r, col.g, col.b); };
  // faces (wound so they face outwards/up; normals recomputed later)
  tri(c1, r1, c2); tri(c2, r1, r2);
  tri(c3, r2, c4); tri(c4, r2, r1);
  tri(c2, r2, c3); tri(c4, r1, c1);
}

// ------------------------------------------------------------------ trees of Tashkent streets
// 0 plane tree (chinar), 1 fruit tree (apricot / mulberry), 2 elm (qayrag'och), 3 poplar (terak), 4 juniper (archa)
// leaf colours under the Tashkent summer sun: plane trees and elms a deep, slightly dusty green (before: too yellow)
const TREE_HSL = [[0.27, 0.38, 0.24], [0.28, 0.42, 0.26], [0.29, 0.33, 0.21], [0.3, 0.34, 0.25], [0.36, 0.3, 0.16]];
let TREE_GEOS = null;
function treeGeos(city) {
  if (TREE_GEOS) return TREE_GEOS;
  const clean = (g) => { g.deleteAttribute('uv'); g.deleteAttribute('normal'); return g; };
  // welded vertices: the wind shader moves shared corners together, so the crowns never crack open
  // texture coordinates wrapped around the crown (used only by the bare winter twig pattern)
  const wrapUv = (g) => { const p = g.attributes.position, uv = new Float32Array(p.count * 2); g.computeBoundingBox(); const b = g.boundingBox, cx = (b.min.x + b.max.x) / 2, cz = (b.min.z + b.max.z) / 2, h = b.max.y - b.min.y || 1; for (let i = 0; i < p.count; i++) { uv[i * 2] = (Math.atan2(p.getZ(i) - cz, p.getX(i) - cx) / Math.PI + 1) * 1.5; uv[i * 2 + 1] = (p.getY(i) - b.min.y) / h * 1.5; } g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g; };
  const lumps = (list) => { const g = mergeGeometries(list.map(([r, x, y, z, sx = 1, sy = 1, sz = 1]) => mergeVertices(clean(new THREE.IcosahedronGeometry(r, 1).scale(sx, sy, sz).translate(x, y, z))))); g.computeVertexNormals(); return wrapUv(g); };
  TREE_GEOS = [
    { trunk: city.treeGeo.trunk, crown: city.treeGeo.crown },
    { trunk: new THREE.CylinderGeometry(0.12, 0.18, 1.8, 6).translate(0, 0.9, 0), crown: lumps([[1.7, 0, 2.6, 0, 1.2, 0.75, 1.2], [1.1, 0.9, 2.9, 0.4, 1, 0.8, 1], [1.0, -0.8, 2.8, -0.5, 1, 0.8, 1]]) },
    { trunk: new THREE.CylinderGeometry(0.18, 0.3, 3.4, 6).translate(0, 1.7, 0), crown: lumps([[2.8, 0, 5.4, 0, 1, 0.85, 1], [1.8, 1.6, 5.0, 0.8], [1.7, -1.4, 5.6, -0.9], [1.5, 0.3, 6.6, -1.2]]) },
    { trunk: new THREE.CylinderGeometry(0.15, 0.25, 3, 6).translate(0, 1.5, 0), crown: lumps([[1, 0, 9, 0, 1.45, 6.2, 1.45], [0.8, 0.25, 6.5, 0.2, 1.3, 3.2, 1.3]]) },
    { trunk: new THREE.CylinderGeometry(0.1, 0.15, 1, 6).translate(0, 0.5, 0), crown: (() => { const g = mergeVertices(clean(new THREE.ConeGeometry(1.4, 5.2, 8).translate(0, 3.4, 0))); g.computeVertexNormals(); return g; })() },
  ];
  for (const t of TREE_GEOS) { t.trunk.userData.shared = true; t.crown.userData.shared = true; }
  return TREE_GEOS;
}

function pushQuad(arr, a, b, c, d) { arr.push(...a, ...b, ...c, ...a, ...c, ...d); }

// ------------------------------------------------------------------ the cell
// the average colour of a facade picture (window glass, frames and wall together), for the far LOD mesh
function avgColor(mat) {
  if (mat.userData.avg) return mat.userData.avg;
  const c = new THREE.Color(0.8, 0.78, 0.74), img = mat.map && mat.map.image;
  try {
    if (img && img.width) {
      const cv = document.createElement('canvas'); cv.width = cv.height = 1;
      const g = cv.getContext('2d'); g.drawImage(img, 0, 0, 1, 1);
      const d = g.getImageData(0, 0, 1, 1).data;
      c.setRGB(d[0] / 255, d[1] / 255, d[2] / 255, THREE.SRGBColorSpace);
    }
  } catch (e) { /* keep the neutral wall colour */ }
  return (mat.userData.avg = c);
}

export function buildCell(city, k, data) {
  const { mats, d } = city;
  const mobile = !!d.mobile;
  const group = new THREE.Group();
  const cell = { group, buildings: [], buckets: new Map(), roads: [], named: [], objects: [], lampMesh: null, segs: [] };
  const bucket = (bk) => { let l = cell.buckets.get(bk); if (!l) cell.buckets.set(bk, (l = { edges: [], blds: new Set() })); return l; };
  const skip = city.landmarkSkip || [];

  // ---------------- buildings
  const W = mats.walls.map(() => ({ p: [], u: [], c: [] }));
  const S = { p: [], u: [] };            // storefront strips
  const roof = { p: [], c: [] }, tin = { p: [], c: [] };
  const domes = [], balc = [], acs = [];
  const col = new THREE.Color(), rcol = new THREE.Color();
  for (const b of data.b || []) {
    const [h0, typ, wallC, roofC, flat, passage, mat = 0, rshape = 0] = b;
    const n = flat.length / 2;
    if (n < 3) continue;
    const xs = [], zs = [];
    for (let i = 0; i < n; i++) { xs.push(flat[i * 2]); zs.push(flat[i * 2 + 1]); }
    let cx = 0, cz = 0;
    for (let i = 0; i < n; i++) { cx += xs[i]; cz += zs[i]; }
    cx /= n; cz /= n;
    if (skip.some((s) => (s.x - cx) ** 2 + (s.z - cz) ** 2 < s.r2)) continue;   // a modelled landmark stands here
    const hv = hashStr(Math.round(xs[0]), Math.round(zs[0]));
    const h = h0;
    // real ground: the building stands level at the height of the ground under its middle; its walls go
    // down to the lowest ground under the footprint (a plinth on a slope), never hanging in the air
    let gMin = Infinity;
    for (let i = 0; i < n; i++) gMin = Math.min(gMin, groundY(xs[i], zs[i]));
    const yOff = groundY(cx, cz), yFoot = gMin - 0.4;
    // a mapped material wins over the guess from the building type: yellow / red brick, glass, concrete panels
    const opts = mat === 1 ? (typ === 0 ? [0, 12, 16] : typ === 3 || typ === 5 ? [20, 20, 21] : [0, 12, 1]) : mat === 3 ? [10] : mat === 2 && typ !== 0 ? [4, 5, 14, 15] : mat === 4 ? [11, 19] : mat === 5 ? [9] : (LOOK_FOR[typ] || LOOK_FOR[0]);
    const look = opts[Math.floor(hv * opts.length)];
    const sink = W[look];
    const mark = [sink.p.length, S.p.length, roof.p.length, tin.p.length, domes.length];
    // tint: tagged wall colour, else a small random shade so a street isn't one paint tin
    if (wallC) col.set(wallC).lerp(new THREE.Color(1, 1, 1), 0.45);
    else { const t = 0.9 + hv * 0.14; col.setRGB(t, t * (0.98 + hv * 0.03), t * (0.95 + ((hv * 13) % 1) * 0.06)); }
    let side = 0;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; side += -(zs[j] - zs[i]) * ((xs[i] + xs[j]) / 2 - cx) + (xs[j] - xs[i]) * ((zs[i] + zs[j]) / 2 - cz); }
    const flip = side < 0;
    const isShop = typ === 2 && h >= 5;
    const yBase = isShop ? 3.6 : 0;
    let run = 0;
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    const texW = look === 10 ? 24 : 18, texH = look === 10 ? 48 : 36;
    if (typ !== 7) for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const ax = xs[i], az = zs[i], bx = xs[j], bz = zs[j];
      const len = Math.hypot(bx - ax, bz - az);
      const u0 = run / texW, u1 = (run + len) / texW;
      run += len;
      const A = [ax, yBase, az], B = [bx, yBase, bz], B1 = [bx, h, bz], A1 = [ax, h, az];
      const vb = (h - yBase) / texH;
      const quad = flip ? [[A, u0, vb], [B1, u1, 0], [B, u1, vb], [A, u0, vb], [A1, u0, 0], [B1, u1, 0]]
        : [[A, u0, vb], [B, u1, vb], [B1, u1, 0], [A, u0, vb], [B1, u1, 0], [A1, u0, 0]];
      for (const [p, uu, vv] of quad) { sink.p.push(...p); sink.u.push(uu, 1 - vv); sink.c.push(col.r, col.g, col.b); }
      if (isShop) {
        // ground floor: shop windows from the storefront atlas, one row per wall
        const row = Math.floor(hashStr(Math.round(ax), Math.round(bz)) * STOREFRONTS.length);
        const vn = STOREFRONTS.length, v0 = 1 - (row + 1) / vn + 0.003, v1 = 1 - row / vn - 0.003;
        const reps = Math.max(1, Math.round(len / 6));
        const a = [ax, 0, az], bb = [bx, 0, bz], b1 = [bx, 3.6, bz], a1 = [ax, 3.6, az];
        const q = flip ? [[a, 0, v0], [b1, reps, v1], [bb, reps, v0], [a, 0, v0], [a1, 0, v1], [b1, reps, v1]]
          : [[a, 0, v0], [bb, reps, v0], [b1, reps, v1], [a, 0, v0], [b1, reps, v1], [a1, 0, v1]];
        for (const [p, uu, vv] of q) { S.p.push(...p); S.u.push(uu, vv); }
      }
      minX = Math.min(minX, ax); maxX = Math.max(maxX, ax); minZ = Math.min(minZ, az); maxZ = Math.max(maxZ, az);
    } else for (let i = 0; i < n; i++) { minX = Math.min(minX, xs[i]); maxX = Math.max(maxX, xs[i]); minZ = Math.min(minZ, zs[i]); maxZ = Math.max(maxZ, zs[i]); }
    // roof: flat slab (with a tin hip roof on small mahalla houses)
    rcol.set(roofC || (typ === 0 ? '#8d8a84' : '#9a978f')).multiplyScalar(0.88 + hv * 0.1);
    const contour = xs.map((x, i) => new THREE.Vector2(x, zs[i]));
    let tris;
    try { tris = THREE.ShapeUtils.triangulateShape(contour, []); } catch (e) { tris = []; }
    for (const [a, b2, c2] of tris) {
      const P = [contour[a], contour[b2], contour[c2]];
      const ny = (P[1].y - P[0].y) * (P[2].x - P[0].x) - (P[1].x - P[0].x) * (P[2].y - P[0].y);
      const order = ny >= 0 ? [0, 1, 2] : [0, 2, 1];
      for (const o of order) { roof.p.push(P[o].x, h, P[o].y); roof.c.push(rcol.r, rcol.g, rcol.b); }
      if (typ === 7) for (const o of [order[0], order[2], order[1]]) { roof.p.push(P[o].x, h - 0.25, P[o].y); roof.c.push(rcol.r * 0.7, rcol.g * 0.7, rcol.b * 0.7); }
    }
    const area = (maxX - minX) * (maxZ - minZ);
    // pitched roofs: mapped ones (roof:shape) on any building, and the tin roofs of small mahalla houses
    if ((rshape === 1 && n <= 8) || (typ === 0 && n <= 8 && area < 600 && h < 9 && !mobile)) hipRoof(xs, zs, h, tin, new THREE.Color(roofC || ROOF_TIN[Math.floor(hv * ROOF_TIN.length)]));
    if (typ === 5 && area > 100) domes.push([cx, h, cz, Math.min(9, Math.sqrt(area) / 3.2)]);
    for (let i = mark[0] + 1; i < sink.p.length; i += 3) sink.p[i] = sink.p[i] === 0 ? yFoot : sink.p[i] + yOff;
    for (let i = mark[1] + 1; i < S.p.length; i += 3) S.p[i] = S.p[i] === 0 ? yFoot : S.p[i] + yOff;
    for (let i = mark[2] + 1; i < roof.p.length; i += 3) roof.p[i] += yOff;
    for (let i = mark[3] + 1; i < tin.p.length; i += 3) tin.p[i] += yOff;
    for (let i = mark[4]; i < domes.length; i++) domes[i][1] += yOff;
    if (typ === 7 || passage) continue;  // canopies, and buildings a street runs through (arches, covered entries): drive under them
    // balconies on apartment blocks (typ 1, 3+ storeys): a slab and a front panel per flat, on the long walls,
    // one row per storey from the second up (HIGH and ULTRA; MEDIUM every other wall; none on LOW)
    if (typ === 1 && h >= 9 && n <= 14 && (city.treeScale ?? 1) >= 0.7 && balc.length < (mobile ? 150 : 600)) {
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n, ex = xs[j] - xs[i], ez = zs[j] - zs[i], L = Math.hypot(ex, ez);
        if (L < 10 || ((city.treeScale ?? 1) < 1 && i % 2)) continue;
        let nx = ez / L, nz = -ex / L;
        const mx = (xs[i] + xs[j]) / 2, mz = (zs[i] + zs[j]) / 2;
        if ((mx - cx) * nx + (mz - cz) * nz < 0) { nx = -nx; nz = -nz; }
        const rot = Math.atan2(nx, nz), bay = 3.6, nb = Math.floor((L - 2) / bay);
        if (hashStr(Math.round(mx), Math.round(mz)) < 0.35) continue;     // some walls have none (stair side, gable)
        for (let f = 1; f * 3.2 + 1 < h - 1.5; f++) for (let b2 = 0; b2 < nb; b2 += 2) {
          const t = (1 + bay / 2 + b2 * bay) / L;
          balc.push([xs[i] + ex * t, f * 3.2 + yOff, zs[i] + ez * t, rot]);
          // outdoor air-conditioner units beside some windows (between the balconies)
          const ha = hashStr(Math.round(mx * 3 + f * 17), Math.round(mz * 3 + b2 * 29));
          if (ha < 0.32 && b2 + 1 < nb) { const t2 = (1 + bay / 2 + (b2 + 1) * bay + (ha - 0.16) * 3) / L; acs.push([xs[i] + ex * t2 + nx * 0.3, f * 3.2 + yOff + 0.9 + ha * 0.6, zs[i] + ez * t2 + nz * 0.3, rot]); }
        }
      }
    }
    const rec = { h, y0: yOff, xs, zs, minX, maxX, minZ, maxZ };
    cell.buildings.push(rec);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const e = [xs[i], zs[i], xs[j], zs[j], rec];
      const bx0 = Math.floor(Math.min(xs[i], xs[j]) / BUCKET), bx1 = Math.floor(Math.max(xs[i], xs[j]) / BUCKET);
      const bz0 = Math.floor(Math.min(zs[i], zs[j]) / BUCKET), bz1 = Math.floor(Math.max(zs[i], zs[j]) / BUCKET);
      for (let x = bx0; x <= bx1; x++) for (let z = bz0; z <= bz1; z++) { const l = bucket(x * 100003 + z); l.edges.push(e); l.blds.add(rec); }
    }
    for (let x = Math.floor(minX / BUCKET); x <= Math.floor(maxX / BUCKET); x++) for (let z = Math.floor(minZ / BUCKET); z <= Math.floor(maxZ / BUCKET); z++) bucket(x * 100003 + z).blds.add(rec);
  }
  const addMesh = (p, mat, extra = {}, { cast = false } = {}) => {
    if (!p.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    if (extra.u) g.setAttribute('uv', new THREE.Float32BufferAttribute(extra.u, 2));
    if (extra.c) g.setAttribute('color', new THREE.Float32BufferAttribute(extra.c, 3));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat);
    m.receiveShadow = true; m.castShadow = cast;
    if (extra.level) m.userData.level = true;
    group.add(m);
    return m;
  };
  const wallSet = city.pbr && mats.wallsPBR ? mats.wallsPBR : mats.walls;
  const hi = [];
  W.forEach((w, i) => hi.push(addMesh(w.p, wallSet[i], { u: w.u, c: w.c, level: true })));
  hi.push(addMesh(S.p, mats.store, { u: S.u, level: true }));
  hi.push(addMesh(roof.p, mats.roof, { c: roof.c, level: true }));
  hi.push(addMesh(tin.p, mats.tin, { c: tin.c, level: true }));
  for (const m of hi) if (m) m.userData.lod = 'hi';
  // far level of detail: the same walls and roofs (same footprints, heights and colours, so the skyline and the
  // street layout never change) as ONE untextured mesh: about 25 draw calls and the facade / bump / PBR shading
  // of a cell become one plain draw. osmcity.js shows it for cells farther than the preset's LOD distance.
  {
    const lp = [], lc = [];
    W.forEach((w, i) => {
      if (!w.p.length) return;
      const a = avgColor(mats.walls[i]);
      for (let k = 0; k < w.p.length; k++) lp.push(w.p[k]);
      for (let k = 0; k < w.c.length; k += 3) lc.push(w.c[k] * a.r, w.c[k + 1] * a.g, w.c[k + 2] * a.b);
    });
    for (let k = 0; k < S.p.length; k += 3) { lp.push(S.p[k], S.p[k + 1], S.p[k + 2]); lc.push(0.36, 0.38, 0.42); }
    for (const R of [roof, tin]) { for (let k = 0; k < R.p.length; k++) lp.push(R.p[k]); for (let k = 0; k < R.c.length; k++) lc.push(R.c[k]); }
    if (lp.length) {
      if (!mats.lodBuilding) mats.lodBuilding = new THREE.MeshLambertMaterial({ vertexColors: true });
      const lm = addMesh(lp, mats.lodBuilding, { c: lc, level: true });
      lm.userData.lod = 'lo'; lm.visible = false; lm.receiveShadow = false;
      cell.lodMesh = lm;
    }
  }
  if (balc.length) {
    const im = new THREE.InstancedMesh(city.balconyGeo, mats.balcony, balc.length);
    const m5 = new THREE.Matrix4(), q5 = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
    balc.forEach(([x, y, z, rot], i) => { m5.compose(new THREE.Vector3(x, y, z), q5.setFromAxisAngle(UP, rot), one); im.setMatrixAt(i, m5); });
    im.userData.level = true; im.userData.detail = true; im.castShadow = true; im.receiveShadow = true;
    group.add(im);
  }
  if (acs.length) {
    if (!city.acGeo) {
      // a split-system outdoor unit: white box, dark fan grille on the front
      const box = new THREE.BoxGeometry(0.82, 0.56, 0.3), grill = new THREE.CylinderGeometry(0.19, 0.19, 0.02, 12).rotateX(Math.PI / 2).translate(-0.12, 0, 0.16);
      const col = (g, c) => { const a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) a.set(c, i); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g; };
      city.acGeo = mergeGeometries([col(box, [0.86, 0.86, 0.84]), col(grill, [0.2, 0.21, 0.22])]); city.acGeo.userData.shared = true;
    }
    if (!mats.acUnit) mats.acUnit = new THREE.MeshLambertMaterial({ vertexColors: true });
    const im = new THREE.InstancedMesh(city.acGeo, mats.acUnit, acs.length);
    const m5 = new THREE.Matrix4(), q5 = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
    acs.forEach(([x, y, z, rot], i) => { m5.compose(new THREE.Vector3(x, y, z), q5.setFromAxisAngle(UP, rot), one); im.setMatrixAt(i, m5); });
    im.userData.level = true; im.userData.detail = true; im.castShadow = false; im.receiveShadow = true;
    group.add(im);
  }
  if (domes.length) {
    const dg = new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2);
    const im = new THREE.InstancedMesh(dg, mats.dome, domes.length);
    im.userData.level = true;
    const m4 = new THREE.Matrix4();
    domes.forEach(([x, y, z, r], i) => { m4.makeScale(r, r * 1.15, r).setPosition(x, y, z); im.setMatrixAt(i, m4); });
    group.add(im);
  }

  // ---------------- roads
  // junctions: a vertex shared by two road pieces (or used twice by one) — markings and kerbs stop short of it
  const vkey = (x, z) => `${Math.round(x)},${Math.round(z)}`;
  const vcount = new Map(), vwide = new Map();
  const runs = (data.r || []).map(([kind, width, flags, layer, name, flat, lanes = 0, median = 0, limit = 0, yo = null]) => {
    const pts = [];
    for (let i = 0; i < flat.length; i += 2) pts.push([flat[i], flat[i + 1]]);
    // yo: height of each point above (+) or below (-) the ground, decimetres (bridges, ramps, underpasses)
    return { kind, width, oneway: !!(flags & 1), bridge: !!(flags & 2), tunnel: !!(flags & 4), round: !!(flags & 8), median: flags & 16 ? Math.max(1, median) : 0, private: !!(flags & 32), lanes, limit, layer, name, pts, yo };
  });
  // every carriageway in this cell, for keeping trees, signs and walls off the road
  const RG = 20, roadGrid = new Map();
  for (const r of runs) for (let i = 0; i < r.pts.length - 1; i++) {
    const [ax, az] = r.pts[i], [bx, bz] = r.pts[i + 1], hw = r.width / 2;
    const oa = r.yo ? r.yo[i] / 10 : 0, ob = r.yo ? r.yo[i + 1] / 10 : 0;
    for (let x = Math.floor((Math.min(ax, bx) - hw) / RG); x <= Math.floor((Math.max(ax, bx) + hw) / RG); x++)
      for (let z = Math.floor((Math.min(az, bz) - hw) / RG); z <= Math.floor((Math.max(az, bz) + hw) / RG); z++) {
        const k2 = x * 100003 + z; let l = roadGrid.get(k2); if (!l) roadGrid.set(k2, (l = [])); l.push([ax, az, bx, bz, hw, oa, ob, r]);
      }
  }
  const onRoad = (x, z, pad) => {
    for (const [ax, az, bx, bz, hw] of roadGrid.get(Math.floor(x / RG) * 100003 + Math.floor(z / RG)) || []) {
      const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
      if ((ax + dx * t - x) ** 2 + (az + dz * t - z) ** 2 < (hw + pad) ** 2) return true;
    }
    return false;
  };
  cell.onRoad = onRoad;
  // is (x, z) on a carriageway at about height lev over the ground (another road beside this one at its level)?
  const onRoadLevel = (x, z, lev, self, pad = -0.2) => {
    for (const e of roadGrid.get(Math.floor(x / RG) * 100003 + Math.floor(z / RG)) || []) {
      const [ax, az, bx, bz, hw, oa, ob] = e;
      if (e === self || (self && e[7] === self)) continue;
      const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
      if ((ax + dx * t - x) ** 2 + (az + dz * t - z) ** 2 < Math.max(0, hw + pad) ** 2 && Math.abs(oa + (ob - oa) * t - lev) < 1.5) return true;
    }
    return false;
  };
  for (const r of runs) r.pts.forEach(([x, z], i) => {
    const key = vkey(x, z);
    vcount.set(key, (vcount.get(key) || 0) + (i === 0 || i === r.pts.length - 1 ? 1 : 2));
    vwide.set(key, Math.max(vwide.get(key) || 0, r.width));
  });
  const junction = [];
  for (const [key, c] of vcount) if (c >= 3) { const [x, z] = key.split(',').map(Number); junction.push([x, z, vwide.get(key)]); }
  const nearJunction = (x, z, extra) => {
    // markings stop where the crossing carriageway starts (half its width), plus a little
    for (const [jx, jz, w] of junction) { const r = Math.min(w * 0.5, 9) + extra; if ((x - jx) ** 2 + (z - jz) ** 2 < r * r) return true; }
    return false;
  };
  const surf = [0, 1, 2].map(() => [0, 1, 2].map(() => ({ p: [], u: [] })));
  const walkP = [], walkU = [], markP = [], kerbP = [], medP = [];
  const segsByKind = [[], [], []];
  const treePts = [];
  const disc = (out, x, z, rad, y, N = 10) => {
    for (let i = 0; i < N; i++) {
      const a0 = (i / N) * Math.PI * 2, a1 = ((i + 1) / N) * Math.PI * 2;
      out.p.push(x, y, z, x + Math.cos(a1) * rad, y, z + Math.sin(a1) * rad, x + Math.cos(a0) * rad, y, z + Math.sin(a0) * rad);
      out.u.push(x / 7, z / 7, (x + Math.cos(a1) * rad) / 7, (z + Math.sin(a1) * rad) / 7, (x + Math.cos(a0) * rad) / 7, (z + Math.sin(a0) * rad) / 7);
    }
  };
  const YK = [0.03, 0.04, 0.05];
  // bridges, ramps, underpasses and tunnels: deck edges, parapets, piers, retaining walls and tunnel roofs
  const conP = [], lampP = [];
  cell.levelSegs = []; cell.sunk = [];
  const addWallRec = (ax, az, bx, bz, yb, yt) => {
    const rec = { h: yt - yb, yb, yt, xs: [ax, bx], zs: [az, bz], minX: Math.min(ax, bx), maxX: Math.max(ax, bx), minZ: Math.min(az, bz), maxZ: Math.max(az, bz), wall: true, level: true };
    const e = [ax, az, bx, bz, rec];
    for (let x = Math.floor(rec.minX / BUCKET); x <= Math.floor(rec.maxX / BUCKET); x++) for (let z = Math.floor(rec.minZ / BUCKET); z <= Math.floor(rec.maxZ / BUCKET); z++) bucket(x * 100003 + z).edges.push(e);
  };
  const box = (cx, cy, cz, sx, sy, sz, rot) => {        // a pier: 8 corners, 6 faces (y up, rotated about y)
    const c = Math.cos(rot), s2 = Math.sin(rot);
    const P2 = (x, y, z) => [cx + x * c + z * s2, cy + y, cz - x * s2 + z * c];
    const v = [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1], [-1, 1, -1], [1, 1, -1], [1, 1, 1], [-1, 1, 1]].map(([x, y, z]) => P2(x * sx / 2, y * sy / 2, z * sz / 2));
    for (const [a, b, c2, d2] of [[0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7], [4, 5, 6, 7]]) pushQuad(conP, v[a], v[b], v[c2], v[d2]);
  };
  for (const r of runs) {
    const lvl = r.tunnel ? 2 : r.bridge ? 1 : 0;
    const out = surf[r.kind][lvl];
    const w = r.width / 2, y = YK[r.kind] + (lvl === 1 ? 0.02 : lvl === 2 ? -0.01 : 0);
    const P = r.pts;
    for (let i = 0; i < P.length - 1; i++) {
      const [ax, az] = P[i], [bx, bz] = P[i + 1];
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 0.05) continue;
      const dx = (bx - ax) / len, dz = (bz - az) / len, nx = -dz * w, nz = dx * w;
      const oa = r.yo ? r.yo[i] / 10 : 0, ob = r.yo ? r.yo[i + 1] / 10 : 0;
      // offset above the ground at any point beside this piece (by its position along it)
      const offAt = (x, z) => oa + (ob - oa) * Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / len));
      const ya = y + oa, yb = y + ob;
      out.p.push(ax + nx, ya, az + nz, bx + nx, yb, bz + nz, bx - nx, yb, bz - nz, ax + nx, ya, az + nz, bx - nx, yb, bz - nz, ax - nx, ya, az - nz);
      for (const [x, z] of [[ax + nx, az + nz], [bx + nx, bz + nz], [bx - nx, bz - nz], [ax + nx, az + nz], [bx - nx, bz - nz], [ax - nx, az - nz]]) out.u.push(x / 7, z / 7);
      disc(out, ax, az, w, ya); if (i === P.length - 2) disc(out, bx, bz, w, yb);
      const seg = { ax, az, bx, bz, len, oa, ob, round: r.round, kind: r.kind, width: r.width, lanes: r.lanes, median: r.median, limit: r.limit, oneway: r.oneway, name: r.name, tunnel: r.tunnel, bridge: r.bridge, keys: [vkey(ax, az), vkey(bx, bz)] };
      const lifted = Math.max(Math.abs(oa), Math.abs(ob)) > 0.05;
      if (lifted) {
        cell.levelSegs.push({ ax, az, bx, bz, len, dx, dz, oa, ob, hw: w });
        // open trench (not a covered tunnel): the ground over it is cut away (osmcity terrain mask)
        if (Math.min(oa, ob) < -0.3 && !r.tunnel) cell.sunk.push([ax, az, bx, bz, w + 0.6]);
        // structure along both edges, in 4 m pieces so it follows the ramp
        const n4 = Math.max(1, Math.ceil(len / 4));
        for (let q2 = 0; q2 < n4; q2++) {
          const t0 = q2 / n4, t1 = (q2 + 1) / n4;
          const x0 = ax + (bx - ax) * t0, z0 = az + (bz - az) * t0, x1 = ax + (bx - ax) * t1, z1 = az + (bz - az) * t1;
          const o0 = oa + (ob - oa) * t0, o1 = oa + (ob - oa) * t1;
          for (const sd of [-1, 1]) {
            const ex = -dz * (w + 0.15) * sd, ez = dx * (w + 0.15) * sd;
            const A0 = [x0 + ex, 0, z0 + ez], A1 = [x1 + ex, 0, z1 + ez];
            // the other carriageway / a slip road runs alongside at this level: no wall between them
            // (checked at both ends and the middle, with a margin: a slip road's wall must not run on into the
            // carriageway it joins; and no wall right at a junction, where the roads meet at the same level)
            const mxw = (x0 + x1) / 2 + ex, mzw = (z0 + z1) / 2 + ez, mo = (o0 + o1) / 2;
            const near = (px, pz, lev) => onRoadLevel(px, pz, lev, r, 0.6);
            if (near(mxw, mzw, mo) || near(x0 + ex, z0 + ez, o0) || near(x1 + ex, z1 + ez, o1) || nearJunction(mxw, mzw, 2)) continue;
            if (o0 > 0.05 || o1 > 0.05) {
              // raised: parapet 0.9 m over the deck; a 1.1 m deck edge on a bridge, a solid ramp wall down to the ground otherwise
              const lo0 = r.bridge && o0 > 2.5 ? o0 - 1.1 : -0.3, lo1 = r.bridge && o1 > 2.5 ? o1 - 1.1 : -0.3;
              pushQuad(conP, [A0[0], lo0, A0[2]], [A1[0], lo1, A1[2]], [A1[0], o1 + 0.9, A1[2]], [A0[0], o0 + 0.9, A0[2]]);
              pushQuad(conP, [A0[0], o0 + 0.9, A0[2]], [A1[0], o1 + 0.9, A1[2]], [A1[0] - ex * 0.02, o1 + 0.9, A1[2] - ez * 0.02], [A0[0] - ex * 0.02, o0 + 0.9, A0[2] - ez * 0.02]);
              if (Math.max(o0, o1) > 0.35) addWallRec(x0 + ex, z0 + ez, x1 + ex, z1 + ez, Math.min(o0, o1) - 0.2, Math.max(o0, o1) + 0.9);
            } else if (o0 < -0.05 || o1 < -0.05) {
              // sunken: retaining walls from the road up to a 0.9 m parapet over the ground; in a tunnel up to the roof
              // (a covered tunnel: walls up to its roof just under the ground, so no gap shows at the portal)
              const top = r.tunnel ? -0.25 : 0.9;
              pushQuad(conP, [A0[0], o0, A0[2]], [A1[0], o1, A1[2]], [A1[0], top, A1[2]], [A0[0], top, A0[2]]);
              if (Math.min(o0, o1) < -0.35) addWallRec(x0 + ex, z0 + ez, x1 + ex, z1 + ez, Math.min(o0, o1), top);
            }
          }
          if (r.tunnel && Math.min(o0, o1) < -4.5) {     // tunnel roof, just under the ground
            const ex = -dz * (w + 0.15), ez = dx * (w + 0.15);
            pushQuad(conP, [x0 + ex, -0.25, z0 + ez], [x1 + ex, -0.25, z1 + ez], [x1 - ex, -0.25, z1 - ez], [x0 - ex, -0.25, z0 - ez]);
            // a row of lamps along the roof, 5.2 m over the road (or under the roof if that is lower)
            if (q2 % 2 === 0) {
              const ly = Math.min(-0.35, (o0 + o1) / 2 + 5.2), lx = (x0 + x1) / 2, lz = (z0 + z1) / 2, hx = dx * 0.9, hz = dz * 0.9, wx = -dz * 0.18, wz = dx * 0.18;
              pushQuad(lampP, [lx - hx - wx, ly, lz - hz - wz], [lx + hx - wx, ly, lz + hz - wz], [lx + hx + wx, ly, lz + hz + wz], [lx - hx + wx, ly, lz - hz + wz]);
            }
          }
        }
        // bridge deck underside and piers every ~28 m
        if (r.bridge && Math.max(oa, ob) > 2.5) {
          pushQuad(conP, [ax + nx * 1.03, oa - 1.1, az + nz * 1.03], [bx + nx * 1.03, ob - 1.1, bz + nz * 1.03], [bx - nx * 1.03, ob - 1.1, bz - nz * 1.03], [ax - nx * 1.03, oa - 1.1, az - nz * 1.03]);
          for (let t = (i * 11) % 28; t < len; t += 28) {
            const o = oa + (ob - oa) * (t / len); if (o < 3) continue;
            const px = ax + dx * t, pz = az + dz * t, rot = Math.atan2(dx, dz);
            const pw = Math.min(w * 1.4, 9);
            // never a pier on the road that passes under the bridge (or within 1.5 m of its edge)
            let blocked = false;
            for (const q of [-0.5, -0.25, 0, 0.25, 0.5]) for (const e of [-1.2, 0, 1.2]) {
              const qx = px - dz * pw * q + dx * e, qz = pz + dx * pw * q + dz * e;
              if (onRoadLevel(qx, qz, 0) || onRoad(qx, qz, 1.5) && !onRoadLevel(qx, qz, o)) blocked = true;
            }
            if (blocked) continue;
            box(px, (o - 1.1) / 2, pz, pw, o - 1.1, 1.4, rot);
            box(px, o - 1.6, pz, Math.min(w * 1.9, 16), 1.0, 2.0, rot);
            // solid for cars at ground level
            const c1 = [px - dz * pw / 2 - dx * 0.7, pz + dx * pw / 2 - dz * 0.7], c2 = [px + dz * pw / 2 - dx * 0.7, pz - dx * pw / 2 - dz * 0.7];
            const c3 = [px + dz * pw / 2 + dx * 0.7, pz - dx * pw / 2 + dz * 0.7], c4 = [px - dz * pw / 2 + dx * 0.7, pz + dx * pw / 2 + dz * 0.7];
            for (const [p1, p2] of [[c1, c2], [c2, c3], [c3, c4], [c4, c1]]) addWallRec(p1[0], p1[1], p2[0], p2[1], -1, o - 1.1);
          }
        }
      }
      segsByKind[r.kind].push([ax, az, bx, bz]);
      // small streets (mahalla lanes, no pavement): people walk along their edges (walknet.js)
      if (r.kind === 0 && !r.tunnel && !r.private) (cell.minor || (cell.minor = [])).push(seg);
      if (r.name || r.limit) cell.named.push(seg);
      if (r.kind >= 1 && !r.tunnel) {
        cell.roads.push(seg);
        for (const end of [0, 1]) {
          let list = city.nodes.get(seg.keys[end]);
          if (!list) city.nodes.set(seg.keys[end], (list = []));
          list.push({ seg, end });
        }
      }
      // sidewalk (paved, under the carriageway) on collector and main roads
      if (r.kind >= 1 && !r.tunnel && !r.bridge && !lifted) {      // no pavement on a ramp or in a cutting
        const sw = w + WALK, sx = -dz * sw, sz = dx * sw;
        // a divided road: pavement on the right only, a planted median on the left (towards the other carriageway)
        const lsw = r.median ? 0 : sw, lx = dz * lsw, lz = -dx * lsw;
        const q = [[ax + sx, az + sz], [bx + sx, bz + sz], [bx + lx, bz + lz], [ax + sx, az + sz], [bx + lx, bz + lz], [ax + lx, az + lz]];
        for (const [x, z] of q) { walkP.push(x, 0.015 + offAt(x, z), z); walkU.push(x / 2.5, z / 2.5); }
        if (r.median) {
          const mw = w + Math.min(r.median / 2 + 0.3, 9), mx2 = dz * mw, mz2 = -dx * mw;
          pushQuad(medP, [ax, 0.017 + oa, az], [bx, 0.017 + ob, bz], [bx + mx2, 0.017 + ob, bz + mz2], [ax + mx2, 0.017 + oa, az + mz2]);
        }
        if (!r.median) for (const [x, z, oo] of [[ax, az, oa], [bx, bz, ob]]) for (let s = 0; s < 8; s++) {
          const a0 = (s / 8) * Math.PI * 2, a1 = ((s + 1) / 8) * Math.PI * 2;
          for (const [px, pz] of [[x, z], [x + Math.cos(a1) * sw, z + Math.sin(a1) * sw], [x + Math.cos(a0) * sw, z + Math.sin(a0) * sw]]) { walkP.push(px, 0.015 + oo, pz); walkU.push(px / 2.5, pz / 2.5); }
        }
      }
      // markings + kerbs, walked in 1 m steps so they stop short of junctions
      const marks = r.kind >= 1 || r.width >= 7;
      const lines = [];
      if (marks && !r.round) {
        if (r.oneway) {
          const lanes = r.lanes || Math.max(1, Math.round(r.width / 3.3)), lw = r.width / lanes;
          for (let j = 1; j < lanes; j++) lines.push([-w + j * lw, 'dash']);
        } else {
          lines.push([0, r.kind === 2 || r.lanes >= 4 ? 'solid' : 'dash']);
          const per = r.lanes >= 2 ? Math.floor(r.lanes / 2) : Math.max(1, Math.floor(w / 3.0)), lw = w / per;
          for (let j = 1; j < per; j++) { lines.push([j * lw, 'dash']); lines.push([-j * lw, 'dash']); }
        }
        if (r.kind === 2 || (r.kind === 1 && r.width >= 7)) { lines.push([w - 0.35, 'solid']); lines.push([-w + 0.35, 'solid']); }
      }
      const kerb = r.kind >= 1 && !r.tunnel && !r.bridge && !lifted;
      const step = 1;
      if (lines.length || kerb) for (let t = 0; t < len; t += step) {
        const t1 = Math.min(len, t + step);
        const mx = ax + dx * (t + t1) / 2, mz = az + dz * (t + t1) / 2;
        if (nearJunction(mx, mz, 2)) continue;
        const x0 = ax + dx * t, z0 = az + dz * t, x1 = ax + dx * t1, z1 = az + dz * t1;
        for (const [off, kind] of lines) {
          if (kind === 'dash' && ((t + i * 3.7) % 9) > 3) continue;
          const lw2 = 0.07, ox = -dz * off, oz = dx * off, px = -dz * lw2, pz = dx * lw2, y0 = y + 0.006 + oa + (ob - oa) * t / len, y1 = y + 0.006 + oa + (ob - oa) * t1 / len;
          pushQuad(markP, [x0 + ox + px, y0, z0 + oz + pz], [x1 + ox + px, y1, z1 + oz + pz], [x1 + ox - px, y1, z1 + oz - pz], [x0 + ox - px, y0, z0 + oz - pz]);
        }
        if (kerb && !nearJunction(mx, mz, 4)) for (const sd of [-1, 1]) {
          const o1 = (w + 0.02) * sd, o2 = (w + 0.27) * sd, H = 0.14;
          const ax1 = x0 - dz * o1, az1 = z0 + dx * o1, bx1 = x1 - dz * o1, bz1 = z1 + dx * o1;
          const ax2 = x0 - dz * o2, az2 = z0 + dx * o2, bx2 = x1 - dz * o2, bz2 = z1 + dx * o2;
          const k0 = oa + (ob - oa) * t / len, k1 = oa + (ob - oa) * t1 / len;
          pushQuad(kerbP, [ax1, H + k0, az1], [bx1, H + k1, bz1], [bx2, H + k1, bz2], [ax2, H + k0, az2]);       // top
          pushQuad(kerbP, [ax1, k0, az1], [bx1, k1, bz1], [bx1, H + k1, bz1], [ax1, H + k0, az1]);       // face towards the road
        }
      }
      // plane trees along collector and main roads; fruit trees along mahalla lanes
      if (r.kind >= 1 && !r.tunnel && !r.bridge && len > 12 && !lifted) {
        const off = w + WALK - 0.9;
        // avenues: plane trees (chinar), some stretches of poplars (terak); medians get poplars and junipers
        const kind0 = hashStr(Math.round(ax / 60), Math.round(az / 60)) < 0.7 ? 0 : 3;
        for (let t = 6; t < len - 6; t += 12 + hashStr(Math.round(ax + t), Math.round(az)) * 6) {
          for (const sd of (r.median ? [1] : [-1, 1])) {
            // real street rows have gaps (a driveway, a dead tree, a shop front) and are not planted in pairs
            const hj = hashStr(Math.round(ax * 7 + t * sd), Math.round(az * 3 - t));
            if (hj < 0.16) continue;
            const tt = t + (hj - 0.5) * 5, oo = off + (hashStr(Math.round(t * 13), Math.round(sd * 17 + ax)) - 0.5) * 0.7;
            const x = ax + dx * tt - dz * oo * sd, z = az + dz * tt + dx * oo * sd;
            if (!nearJunction(x, z, 6)) treePts.push([x, z, hj > 0.93 ? 2 : kind0]);
          }
          if (r.median >= 3.5) { const mo = -(w + r.median / 2); const x = ax + dx * t - dz * mo, z = az + dz * t + dx * mo; if (!nearJunction(x, z, 6)) treePts.push([x, z, hashStr(Math.round(t), 7) < 0.5 ? 3 : 4]); }
        }
      } else if (r.kind === 0 && len > 12 && !r.tunnel && !lifted) {
        // mahalla lanes and courtyards: mulberries, apricots and elms on both sides, irregular
        for (let t = 6; t < len - 6; t += 10 + hashStr(Math.round(ax), Math.round(az + t)) * 9) {
          for (const sd of [-1, 1]) {
            if (hashStr(Math.round(t * sd), Math.round(ax + az)) < 0.35) continue;
            const off = w + 1.4 + hashStr(Math.round(az), Math.round(t)) * 1.6;
            const x = ax + dx * t - dz * off * sd, z = az + dz * t + dx * off * sd;
            if (!nearJunction(x, z, 4)) { const hv2 = hashStr(Math.round(x), Math.round(z)); treePts.push([x, z, hv2 < 0.45 ? 1 : hv2 < 0.75 ? 2 : 3]); }
          }
        }
      }
    }
  }
  surf.forEach((lv, kind) => lv.forEach((o, l) => {
    if (!o.p.length) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(o.u, 2));
    const a = g.attributes.position.array, uv = g.attributes.uv.array;
    for (let i = 0; i < a.length; i += 9) {        // every triangle faces up
      const ny = (a[i + 5] - a[i + 2]) * (a[i + 6] - a[i]) - (a[i + 3] - a[i]) * (a[i + 8] - a[i + 2]);
      if (ny < 0) {
        for (let q = 0; q < 3; q++) { const t = a[i + 3 + q]; a[i + 3 + q] = a[i + 6 + q]; a[i + 6 + q] = t; }
        const ui = (i / 9) * 6; for (let q = 0; q < 2; q++) { const t = uv[ui + 2 + q]; uv[ui + 2 + q] = uv[ui + 4 + q]; uv[ui + 4 + q] = t; }
      }
    }
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mats.road[kind][l]);
    m.receiveShadow = true;
    group.add(m);
  }));
  const fixUp = (arr, uv) => {
    for (let i = 0; i < arr.length; i += 9) {
      const ny = (arr[i + 5] - arr[i + 2]) * (arr[i + 6] - arr[i]) - (arr[i + 3] - arr[i]) * (arr[i + 8] - arr[i + 2]);
      if (ny < 0) {
        for (let q = 0; q < 3; q++) { const t = arr[i + 3 + q]; arr[i + 3 + q] = arr[i + 6 + q]; arr[i + 6 + q] = t; }
        if (uv) { const ui = (i / 9) * 6; for (let q = 0; q < 2; q++) { const t = uv[ui + 2 + q]; uv[ui + 2 + q] = uv[ui + 4 + q]; uv[ui + 4 + q] = t; } }
      }
    }
  };
  // ---------------- stop lines and lane arrows at junctions (Uzbek road markings 1.12 and 1.18)
  // Signal-controlled junctions get a stop line across the lanes coming in; roads with two or more lanes each way
  // get a direction arrow in every lane before the junction: the turns the junction really offers (from the
  // directions of the other streets there, never against a one-way street), left turns from the left lane,
  // right turns from the right lane.
  const genSigns = [];
  {
    const sigs = (data.o || []).filter((o) => o[0] === 'signal').map((o) => [o[2], o[3]]);
    // speed limit signs (3.24): where a road with a known limit starts (or comes into this cell), on the right
    // kerb for each direction, unless the map already has a sign within 60 m
    const mapped = (data.o || []).filter((o) => o[0] === 'sign').map((o) => [o[2], o[3]]);
    // school zone: a "children" sign (1.23) on the right kerb 40 m before the school, each way, on the road it faces
    for (const p of data.p || []) {
      if (p[0] !== 'maktab') continue;
      const [, , px, pz] = p;
      let best = null, bd = 80 * 80;
      for (const r of runs) {
        if (r.kind < 1 || r.tunnel || r.private) continue;
        for (let i = 0; i < r.pts.length - 1; i++) {
          const [ax, az] = r.pts[i], [bx, bz] = r.pts[i + 1], ddx = bx - ax, ddz = bz - az, l2 = ddx * ddx + ddz * ddz || 1;
          const t = Math.max(0, Math.min(1, ((px - ax) * ddx + (pz - az) * ddz) / l2)), qx = ax + ddx * t, qz = az + ddz * t, d2 = (qx - px) ** 2 + (qz - pz) ** 2;
          if (d2 < bd) { bd = d2; best = { r, qx, qz, tx: ddx / Math.sqrt(l2), tz: ddz / Math.sqrt(l2) }; }
        }
      }
      if (!best) continue;
      const w = best.r.width / 2;
      for (const sd of best.r.oneway ? [1] : [1, -1]) {
        const tx = best.tx * sd, tz = best.tz * sd, sx = best.qx - tx * 40 - tz * (w + 1.0), sz = best.qz - tz * 40 + tx * (w + 1.0);
        if (onRoad(sx, sz, 0.2)) continue;
        genSigns.push(['sign', 'children', sx, sz, Math.atan2(tx, tz), 0]);
      }
    }
    for (const r of runs) {
      if (!r.limit || r.kind < 1 || r.tunnel || r.private || r.pts.length < 2) continue;
      const w = r.width / 2;
      for (const [i0, i1, rev] of r.oneway ? [[0, 1, false]] : [[0, 1, false], [r.pts.length - 1, r.pts.length - 2, true]]) {
        const [x0, z0] = r.pts[i0], [x1, z1] = r.pts[i1], L = Math.hypot(x1 - x0, z1 - z0);
        if (L < 25 || (r.yo && Math.abs(r.yo[i0]) > 2)) continue;
        const tx = (x1 - x0) / L, tz = (z1 - z0) / L, sx = x0 + tx * 12 - tz * (w + 1.0), sz = z0 + tz * 12 + tx * (w + 1.0);
        if (mapped.some(([mx, mz]) => (mx - sx) ** 2 + (mz - sz) ** 2 < 3600) || genSigns.some((g) => g[1] === 'speed' && (g[2] - sx) ** 2 + (g[3] - sz) ** 2 < 3600)) continue;
        if (hashStr(Math.round(sx), Math.round(sz)) < 0.4) continue;     // not at every cell edge
        genSigns.push(['sign', 'speed', sx, sz, Math.atan2(tx, tz), r.limit]);
        void rev;
      }
    }
    const branches = new Map();          // junction key -> [ux, uz, allowed] directions leaving the junction
    const kindAt = new Map();
    const addB = (k, ux, uz, ok, kind) => { let l = branches.get(k); if (!l) branches.set(k, (l = [])); l.push([ux, uz, ok]); kindAt.set(k, Math.max(kindAt.get(k) ?? -1, kind)); };
    for (const r of runs) {
      if (r.private) continue;
      const P2 = r.pts, n2 = P2.length;
      for (let i = 0; i < n2; i++) {
        const k = vkey(P2[i][0], P2[i][1]);
        if ((vcount.get(k) || 0) < 3) continue;
        if (i < n2 - 1) { const L = Math.hypot(P2[i + 1][0] - P2[i][0], P2[i + 1][1] - P2[i][1]) || 1; addB(k, (P2[i + 1][0] - P2[i][0]) / L, (P2[i + 1][1] - P2[i][1]) / L, true, r.kind); }
        if (i > 0) { const L = Math.hypot(P2[i - 1][0] - P2[i][0], P2[i - 1][1] - P2[i][1]) || 1; addB(k, (P2[i - 1][0] - P2[i][0]) / L, (P2[i - 1][1] - P2[i][1]) / L, !r.oneway, r.kind); }
      }
    }
    // arrow glyphs in lane coordinates (u along travel, v to the right), metres; triangles
    const shaft = (u0, u1, v, hw) => [[u0, v - hw], [u1, v - hw], [u1, v + hw], [u0, v - hw], [u1, v + hw], [u0, v + hw]];
    const head = (u, v, du, dv, size) => {     // tip at (u + du*size, v + dv*size), pointing (du, dv)
      const pu = -dv, pv = du;
      return [[u + du * size, v + dv * size], [u + pu * size * 0.55, v + pv * size * 0.55], [u - pu * size * 0.55, v - pv * size * 0.55]];
    };
    const glyph = (kinds) => {
      const t = [];
      t.push(...shaft(0, 3.2, 0, 0.09));
      if (kinds.includes('S')) t.push(...shaft(3.2, 3.9, 0, 0.09), ...head(3.9, 0, 1, 0, 1.1));
      for (const [k2, sd] of [['L', -1], ['R', 1]]) if (kinds.includes(k2)) {
        t.push(...shaft(2.2, 2.4, 0, 0.09));
        const tri = [[2.2, 0], [2.4, 0], [2.4, sd * 0.9], [2.2, 0], [2.4, sd * 0.9], [2.2, sd * 0.9]];
        t.push(...tri, ...head(2.3, sd * 0.9, 0, sd, 0.75));
      }
      return t;
    };
    for (const r of runs) {
      if (r.private || r.tunnel || r.round || (r.kind < 1 && r.width < 5.5)) continue;
      const w = r.width / 2;
      const ends = [];
      const n2 = r.pts.length;
      // approach at the end (travelling a -> b) and, on a two-way road, at the start (travelling b -> a)
      ends.push([n2 - 1, n2 - 2, 1]);
      if (!r.oneway) ends.push([0, 1, -1]);
      for (const [ji, pi, sgn] of ends) {
        const [jx, jz] = r.pts[ji], [px, pz] = r.pts[pi];
        const k = vkey(jx, jz);
        if ((vcount.get(k) || 0) < 3) continue;
        const L = Math.hypot(jx - px, jz - pz); if (L < 20) continue;
        const tx = (jx - px) / L, tz = (jz - pz) / L;            // travel direction, towards the junction
        const rx = -tz, rz = tx;                                    // to the right of travel
        const off = r.yo ? (r.yo[ji] + r.yo[pi]) / 20 : 0;
        if (Math.abs(off) > 0.2) continue;
        // lanes coming in: one-way, the whole width; two-way, the right half
        const lanesIn = r.oneway ? (r.lanes || Math.max(1, Math.round(r.width / 3.3))) : (r.lanes >= 2 ? Math.floor(r.lanes / 2) : Math.max(1, Math.floor(w / 3.0)));
        const vFrom = r.oneway ? -w : 0, lw = (r.oneway ? 2 * w : w) / lanesIn;
        const jw = Math.min((vwide.get(k) || r.width) * 0.5, 9) + 2;
        const dStop = jw + 1.5;
        if (dStop + 8 > L) continue;
        const Y = YK[r.kind] + 0.008;
        const at = (u, v) => [jx - tx * u + rx * v, jz - tz * u + rz * v];
        const signal = sigs.some(([sx, sz]) => (sx - jx) ** 2 + (sz - jz) ** 2 < 45 * 45);
        if (signal) {                         // stop line: 0.4 m solid across the incoming lanes
          const a1 = at(dStop, vFrom + 0.2), a2 = at(dStop, vFrom + lanesIn * lw - 0.2), b1 = at(dStop + 0.4, vFrom + 0.2), b2 = at(dStop + 0.4, vFrom + lanesIn * lw - 0.2);
          pushQuad(markP, [a1[0], Y, a1[1]], [a2[0], Y, a2[1]], [b2[0], Y, b2[1]], [b1[0], Y, b1[1]]);
          // its own signal: a pole on the right kerb at the stop line, heads turned to the drivers in these lanes
          const sp3 = at(dStop - 0.6, vFrom + lanesIn * lw + 0.9);
          if (!onRoad(sp3[0], sp3[1], -0.3)) genSigns.push(['gsignal', '', sp3[0], sp3[1], Math.atan2(tx, tz), jx, jz]);
        }
        else if ((kindAt.get(k) ?? 0) > r.kind) {
          // a minor road meeting a bigger one without lights: give way (1.13, a row of triangles pointing at the driver)
          for (let v = vFrom + 0.4; v < vFrom + lanesIn * lw - 0.5; v += 0.9) {
            const p1 = at(dStop, v), p2 = at(dStop, v + 0.55), p3 = at(dStop + 0.7, v + 0.275);
            markP.push(p1[0], Y, p1[1], p2[0], Y, p2[1], p3[0], Y, p3[1]);
          }
          // and the give-way sign (2.4) on the right kerb at the line
          const sp2 = at(dStop + 0.5, (r.oneway ? w : w) + 1.0);
          genSigns.push(['sign', 'give_way', sp2[0], sp2[1], Math.atan2(tx, tz), 0]);
        }
        if (lanesIn < 2 || r.kind < 1) continue;
        // turns on offer here
        let S = false, Lf = false, Rt = false;
        for (const [ux, uz, ok] of branches.get(k) || []) {
          if (!ok) continue;
          const dot = tx * ux + tz * uz, cr = tx * uz - tz * ux;
          if (dot < -0.7) continue;                               // back the way we came
          if (dot > 0.7) S = true; else if (cr > 0) Rt = true; else Lf = true;
        }
        if (!S && !Lf && !Rt) continue;
        for (let li = 0; li < lanesIn; li++) {
          let kinds = '';
          if (S) kinds += 'S';
          if (li === 0 && Lf) kinds += 'L';
          if (li === lanesIn - 1 && Rt) kinds += 'R';
          if (!kinds.length || (!S && li !== 0 && li !== lanesIn - 1)) continue;
          const vc = vFrom + (li + 0.5) * lw;
          for (const u0 of L > dStop + 45 ? [dStop + 6, dStop + 36] : [dStop + 6]) {
            const tri = glyph(kinds);
            for (let q = 0; q < tri.length; q += 3) for (const [u, v] of [tri[q], tri[q + 1], tri[q + 2]]) {
              const [x, z] = at(u0 + 4 - u, vc + v);              // glyph u grows towards the junction
              markP.push(x, Y, z);
            }
          }
        }
      }
    }
  }
  const inBuilding2 = (x, z) => {
    const b = cell.buckets.get(Math.floor(x / BUCKET) * 100003 + Math.floor(z / BUCKET));
    if (!b) return false;
    for (const r2 of b.blds) {
      if (x < r2.minX - 0.5 || x > r2.maxX + 0.5 || z < r2.minZ - 0.5 || z > r2.maxZ + 0.5) continue;
      let inside = false;
      for (let i = 0, j = r2.xs.length - 1; i < r2.xs.length; j = i++) if ((r2.zs[i] > z) !== (r2.zs[j] > z) && x < ((r2.xs[j] - r2.xs[i]) * (z - r2.zs[i])) / (r2.zs[j] - r2.zs[i]) + r2.xs[i]) inside = !inside;
      if (inside) return true;
    }
    return false;
  };
  // ---------------- car parks, street parking and cycle paths (scripts/tashkent-map/extras.py)
  const cyP = [], bikeP = [], bikeU = [];
  const line = (x0, z0, x1, z1, wdt, y, out = markP) => {
    const L = Math.hypot(x1 - x0, z1 - z0); if (L < 0.05) return;
    const nx = -(z1 - z0) / L * wdt / 2, nz = (x1 - x0) / L * wdt / 2;
    pushQuad(out, [x0 + nx, y, z0 + nz], [x1 + nx, y, z1 + nz], [x1 - nx, y, z1 - nz], [x0 - nx, y, z0 - nz]);
  };
  const ptsOf = (fl) => { const p = []; for (let i = 0; i < fl.length; i += 2) p.push([fl[i], fl[i + 1]]); return p; };
  // car park: rows of 2.5 m x 5 m bays along its longest side (and the opposite side when it is deep enough)
  for (const fl of data.pk || []) {
    const P4 = ptsOf(fl), n4 = P4.length; if (n4 < 3) continue;
    const inside = (x, z) => { let ins = false; for (let i = 0, j = n4 - 1; i < n4; j = i++) { const [xi, zi] = P4[i], [xj, zj] = P4[j]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) ins = !ins; } return ins; };
    let cx = 0, cz = 0; for (const [x, z] of P4) { cx += x / n4; cz += z / n4; }
    let bi = 0, bl = 0;
    for (let i = 0; i < n4; i++) { const [ax, az] = P4[i], [bx, bz] = P4[(i + 1) % n4], L = Math.hypot(bx - ax, bz - az); if (L > bl) { bl = L; bi = i; } }
    if (bl < 8) continue;
    const [ax, az] = P4[bi], [bx, bz] = P4[(bi + 1) % n4], ux = (bx - ax) / bl, uz = (bz - az) / bl;
    let nx = -uz, nz = ux; if ((cx - ax) * nx + (cz - az) * nz < 0) { nx = -nx; nz = -nz; }
    let depth = 0; for (const [x, z] of P4) depth = Math.max(depth, (x - ax) * nx + (z - az) * nz);
    const rows = [[0.6, 5.6]]; if (depth > 17) rows.push([11.6, 16.6]);
    for (const [d0, d1] of rows) for (let u = 1.5; u < bl - 1; u += 2.5) {
      const x0 = ax + ux * u + nx * d0, z0 = az + uz * u + nz * d0, x1 = ax + ux * u + nx * d1, z1 = az + uz * u + nz * d1;
      if (inside(x0, z0) && inside(x1, z1) && !onRoad(x0, z0, WALK + 0.4) && !onRoad(x1, z1, WALK + 0.4) && !inBuilding2(x0, z0) && !inBuilding2(x1, z1)) line(x0, z0, x1, z1, 0.1, 0.03);
    }
  }
  // street parking: bays painted along the kerb inside the carriageway (parallel 6 m, angled / perpendicular 2.6 m)
  for (const [fl, side, kind, width] of data.pl || []) {
    const P4 = ptsOf(fl), hw = width / 2;
    for (const sd of side === 2 ? [1, -1] : [side]) for (let i = 0; i < P4.length - 1; i++) {
      const [ax, az] = P4[i], [bx, bz] = P4[i + 1], L = Math.hypot(bx - ax, bz - az); if (L < 8) continue;
      const ux = (bx - ax) / L, uz = (bz - az) / L, rx = -uz * sd, rz = ux * sd;
      const deep = kind === 0 ? 2.0 : 4.5, step = kind === 0 ? 6 : 2.6, inner = hw - deep;
      line(ax + rx * inner, az + rz * inner, bx + rx * inner, bz + rz * inner, 0.1, 0.07);
      for (let u = 2; u < L - 1; u += step) {
        const x0 = ax + ux * u + rx * inner, z0 = az + uz * u + rz * inner, sk = kind === 1 ? 1.6 : 0;
        if (nearJunction(x0, z0, 4)) continue;
        line(x0, z0, x0 + rx * deep + ux * sk, z0 + rz * deep + uz * sk, 0.1, 0.07);
      }
    }
  }
  // cycle paths: a red-brown painted strip with white edges and the bicycle every 25 m; on a road, a 1.5 m lane
  // along the right kerb with a solid line on its inside
  for (const [fl, on, width] of data.cy || []) {
    const P4 = ptsOf(fl);
    let run = 0;
    for (let i = 0; i < P4.length - 1; i++) {
      let [ax, az] = P4[i], [bx, bz] = P4[i + 1]; const L = Math.hypot(bx - ax, bz - az); if (L < 0.5) continue;
      const ux = (bx - ax) / L, uz = (bz - az) / L, rx = -uz, rz = ux;
      const off = on ? width / 2 - 0.85 : 0, hw2 = on ? 0.75 : 1.0, y = on ? 0.066 : 0.035;
      ax += rx * off; az += rz * off; bx += rx * off; bz += rz * off;
      if (!on && (onRoad((ax + bx) / 2, (az + bz) / 2, -0.5))) { run += L; continue; }    // crossing a road: the zebra does it
      line(ax, az, bx, bz, hw2 * 2, y - 0.002, cyP);
      line(ax - rx * hw2, az - rz * hw2, bx - rx * hw2, bz - rz * hw2, 0.1, y);
      if (!on) line(ax + rx * hw2, az + rz * hw2, bx + rx * hw2, bz + rz * hw2, 0.1, y);
      for (let u = (25 - run % 25) % 25; u < L; u += 25) {
        const cx = ax + ux * u, cz = az + uz * u, s2 = 0.65;
        const q = [[cx - ux * s2 - rx * s2, cz - uz * s2 - rz * s2, 0, 0], [cx + ux * s2 - rx * s2, cz + uz * s2 - rz * s2, 0, 1], [cx + ux * s2 + rx * s2, cz + uz * s2 + rz * s2, 1, 1], [cx - ux * s2 + rx * s2, cz - uz * s2 + rz * s2, 1, 0]];
        for (const ix of [0, 1, 2, 0, 2, 3]) { bikeP.push(q[ix][0], y + 0.002, q[ix][1]); bikeU.push(q[ix][2], q[ix][3]); }
      }
      run += L;
    }
  }
  if (cyP.length) { fixUp(cyP); addMesh(cyP, mats.cycleLane); }
  if (bikeP.length) addMesh(bikeP, mats.bikeSign, { u: bikeU });
  fixUp(walkP, walkU); fixUp(markP); fixUp(medP);
  addMesh(walkP, mats.walk, { u: walkU });
  if (medP.length) { const mu = []; for (let i = 0; i < medP.length; i += 3) mu.push(medP[i] / 4, medP[i + 2] / 4); addMesh(medP, mats.land[0], { u: mu }); }
  addMesh(markP, mats.marking);
  if (kerbP.length) {
    // kerb faces: make each quad face away from the carriageway is hard to know here — draw both sides
    const m = addMesh(kerbP, mats.kerb);
    if (m) m.material.side = THREE.DoubleSide;
  }
  // a street at ground level crossing over an open underpass: a 1 m deck slab under it, across the cutting
  if (cell.sunk.length) for (const r of runs) {
    if (r.tunnel) continue;
    for (let i = 0; i < r.pts.length - 1; i++) {
      const oa = r.yo ? r.yo[i] / 10 : 0, ob = r.yo ? r.yo[i + 1] / 10 : 0;
      if (Math.min(oa, ob) < -0.3) continue;
      const [ax, az] = r.pts[i], [bx, bz] = r.pts[i + 1], len = Math.hypot(bx - ax, bz - az);
      if (len < 0.5) continue;
      const dx = (bx - ax) / len, dz = (bz - az) / len;
      let t0 = -1;
      const hw = r.width / 2 + (r.kind >= 1 ? WALK : 0.5);
      const inCut = (x, z) => cell.sunk.some(([sx, sz, ex, ez, sw]) => { const ux = ex - sx, uz = ez - sz, l2 = ux * ux + uz * uz || 1; const t = Math.max(0, Math.min(1, ((x - sx) * ux + (z - sz) * uz) / l2)); return (sx + ux * t - x) ** 2 + (sz + uz * t - z) ** 2 < (sw + 1.5) ** 2; });
      for (let t = 0; t <= len + 1; t += 1) {
        const tt = Math.min(t, len), inside = inCut(ax + dx * tt, az + dz * tt);
        if (inside && t0 < 0) t0 = Math.max(0, tt - 1);
        if ((!inside || t >= len) && t0 >= 0) {
          const t1 = Math.min(len, tt + 1), L2 = t1 - t0, cx = ax + dx * (t0 + t1) / 2, cz = az + dz * (t0 + t1) / 2;
          if (L2 > 0.5) box(cx, -0.55, cz, hw * 2, 1.0, L2, Math.atan2(dx, dz));
          t0 = -1;
        }
      }
    }
  }
  if (conP.length) {
    // world-space UVs: 6 m per texture across, 6 m up (walls); slabs get the along-road coordinate
    const cu = []; for (let i = 0; i < conP.length; i += 3) cu.push((conP[i] + conP[i + 2]) / 6, conP[i + 1] / 6);
    const m = addMesh(conP, mats.concrete, { u: cu }); if (m) m.castShadow = true;
  }
  if (lampP.length) addMesh(lampP, mats.tunnelLamp);
  cell.segs = segsByKind.map((s, kind) => [kind, s]).filter(([, s]) => s.length);

  // ---------------- street lamps: a pole with an arm over the road every ~32 m on collector and main roads
  // (both kerbs on wide two-way roads, staggered), lit at night (osmcity.updateEnv)
  const lampSpots = [];
  for (const r of runs) {
    if (r.kind < 1 || r.tunnel || r.private) continue;
    const w = r.width / 2;
    for (let i = 0; i < r.pts.length - 1; i++) {
      const [ax, az] = r.pts[i], [bx, bz] = r.pts[i + 1], len = Math.hypot(bx - ax, bz - az);
      if (len < 10) continue;
      const dx = (bx - ax) / len, dz = (bz - az) / len;
      const oa = r.yo ? r.yo[i] / 10 : 0, ob = r.yo ? r.yo[i + 1] / 10 : 0;
      const sides = r.oneway ? [1] : r.width >= 12 ? [1, -1] : [1];
      for (let t = 8 + (hashStr(Math.round(ax), Math.round(az)) * 16); t < len - 4; t += 32) {
        sides.forEach((sd, si) => {
          const tt = t + si * 16; if (tt > len - 4) return;
          const off = w + (Math.abs(oa) > 0.3 || Math.abs(ob) > 0.3 ? 0.35 : 0.7);
          const x = ax + dx * tt - dz * off * sd, z = az + dz * tt + dx * off * sd;
          if (nearJunction(x, z, 3) || onRoad(x, z, 0.2) || inBuilding2(x, z)) return;
          lampSpots.push([x, z, Math.atan2(dx * sd, dz * sd), oa + (ob - oa) * tt / len]);   // the arm (+x) reaches over the road
        });
      }
    }
  }
  if (lampSpots.length) {
    const pole = city.streetLampGeo.pole, head = city.streetLampGeo.head;
    const P1 = new THREE.InstancedMesh(pole, mats.lampPole, lampSpots.length), H1 = new THREE.InstancedMesh(head, mats.lampHead, lampSpots.length);
    const m5 = new THREE.Matrix4(), q5 = new THREE.Quaternion();
    lampSpots.forEach(([x, z, rot, lev], i) => { m5.compose(new THREE.Vector3(x, lev, z), q5.setFromAxisAngle(UP, rot), new THREE.Vector3(1, 1, 1)); P1.setMatrixAt(i, m5); H1.setMatrixAt(i, m5); });
    P1.castShadow = true;
    P1.userData.detail = H1.userData.detail = true;
    group.add(P1, H1);
  }
  // where the lamp heads are (for the night lights) and the poles (solid)
  cell.streetLamps = lampSpots.map(([x, z, rot, lev]) => [x + Math.cos(rot) * 1.75, z - Math.sin(rot) * 1.75, lev]);

  // ---------------- trees
  const inBuilding = (x, z, pad = 2) => {
    const b = cell.buckets.get(Math.floor(x / BUCKET) * 100003 + Math.floor(z / BUCKET));
    if (!b) return false;
    // inside the outline itself (or within pad of a wall), not just its bounding box: big L-shaped blocks
    // would otherwise clear the trees off the whole pavement in front of them
    for (const r2 of b.blds) {
      if (x < r2.minX - pad || x > r2.maxX + pad || z < r2.minZ - pad || z > r2.maxZ + pad) continue;
      let inside = false;
      const n2 = r2.xs.length;
      for (let i = 0, j = n2 - 1; i < n2; j = i++) {
        if ((r2.zs[i] > z) !== (r2.zs[j] > z) && x < ((r2.xs[j] - r2.xs[i]) * (z - r2.zs[i])) / (r2.zs[j] - r2.zs[i]) + r2.xs[i]) inside = !inside;
        const dx = r2.xs[j] - r2.xs[i], dz = r2.zs[j] - r2.zs[i], l2 = dx * dx + dz * dz || 1;
        const t = Math.max(0, Math.min(1, ((x - r2.xs[i]) * dx + (z - r2.zs[i]) * dz) / l2));
        if ((r2.xs[i] + dx * t - x) ** 2 + (r2.zs[i] + dz * t - z) ** 2 < pad * pad) return true;
      }
      if (inside) return true;
    }
    return false;
  };
  // trees mapped in OSM (single trees, tree rows) are used as they are; generated ones fill the streets where
  // nothing is mapped. Nothing may stand on a carriageway (that is where the route line runs) or in a building.
  // parks and gardens (OSM land use 0): a canopy of mature trees, not a bare lawn with a few blobs (Amir Temur
  // square, Alisher Navoiy park, mahalla gardens). Jittered grid ~9 m apart inside the outline.
  let parkLeft = mobile ? 60 : 220;          // candidates per cell (each one is checked against roads and houses)
  for (const g2 of data.g || []) {
    const [cls, ext] = g2;
    if (cls !== 0 || ext.length < 6 || parkLeft <= 0) continue;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, area = 0;
    for (let i = 0; i < ext.length; i += 2) { x0 = Math.min(x0, ext[i]); x1 = Math.max(x1, ext[i]); z0 = Math.min(z0, ext[i + 1]); z1 = Math.max(z1, ext[i + 1]); const j = (i + 2) % ext.length; area += ext[i] * ext[j + 1] - ext[j] * ext[i + 1]; }
    if (Math.abs(area) / 2 < 1200 || ext.length > 1200) continue;
    const inside = (x, z) => { let ins = false; for (let i = 0, j = ext.length - 2; i < ext.length; j = i, i += 2) { const xi = ext[i], zi = ext[i + 1], xj = ext[j], zj = ext[j + 1]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) ins = !ins; } return ins; };
    // ~9 m apart, but never more than ~350 candidates for one outline (big green areas get a sparser grid)
    const step = Math.max(mobile ? 14 : 9, Math.sqrt(Math.abs(area) / 2 / 350));
    for (let x = x0 + step / 2; x < x1; x += step) for (let z = z0 + step / 2; z < z1; z += step) {
      const h1 = hashStr(Math.round(x * 3), Math.round(z * 3)), h2 = hashStr(Math.round(z * 7), Math.round(x * 5));
      const px = x + (h1 - 0.5) * step * 0.8, pz = z + (h2 - 0.5) * step * 0.8;
      if (parkLeft <= 0) break;
      if (h1 < 0.12 || !inside(px, pz)) continue;            // a few clearings
      parkLeft--;
      treePts.push([px, pz, h2 < 0.55 ? 0 : h2 < 0.8 ? 2 : h2 < 0.92 ? 1 : 3, false]);
    }
  }
  for (const [x, z, t] of data.t || []) treePts.push([x, z, t === 1 ? 4 : t === 2 ? (hashStr(Math.round(x / 40), Math.round(z / 40)) < 0.6 ? 0 : 3) : (hashStr(Math.round(x), Math.round(z)) < 0.5 ? 0 : 2), true]);
  // nothing may hide a sign or a camera from the drivers it is for: no tree within 4 m of one
  // (a post whose mapped node is in a lane is moved to the kerb when drawn: no invisible post left in the lane)
  const signSpots = (data.o || []).concat(genSigns).filter((o) => (o[0] === 'sign' || o[0] === 'camera' || o[0] === 'gsignal') && !onRoad(o[2], o[3], -0.3)).map((o) => [o[2], o[3]]);
  const nearSign = (x, z) => signSpots.some(([sx, sz]) => (sx - x) ** 2 + (sz - z) ** 2 < 16);
  const pts = treePts.filter(([x, z, type, mapped]) => !onRoad(x, z, mapped ? 0.2 : 0.9) && !inBuilding(x, z, type === 1 || mapped ? 0.6 : 2) && !nearSign(x, z))
    .filter((p2, i) => p2[3] || !mobile || i % 2 === 0)
    // graphics preset (LOW 35 %, MEDIUM 70 %): an even thinning, mapped trees last to go
    .filter((p2) => (city.treeScale ?? 1) >= 1 || hashStr(Math.round(p2[0] * 7), Math.round(p2[1] * 7)) < (city.treeScale ?? 1) * (p2[3] ? 1.3 : 1))
    .slice(0, Math.round((mobile ? 180 : 700) * Math.max(0.35, Math.min(1, city.treeScale ?? 1))));
  cell.trees = [];
  // trunks are solid: kept for the car's collision checks (osmcity.collide)
  cell.treeSpots = pts.map(([x, z]) => [x, z]);
  cell.poleSpots = signSpots.map(([x, z]) => [x, z]).concat(lampSpots.map(([x, z]) => [x, z]));
  const models = treeModels();
  for (let type = 0; type < models.length; type++) for (let vi = 0; vi < 2; vi++) {
    const list = pts.filter((p2) => p2[2] === type && (hashStr(Math.round(p2[0] * 11), Math.round(p2[1] * 13)) < 0.5 ? 0 : 1) === vi);
    if (!list.length) continue;
    const M = models[type][vi], ever = type === 4;
    const trunk = new THREE.InstancedMesh(M.wood, mats.trunk, list.length);
    const crown = new THREE.InstancedMesh(M.crown, ever && mats.crownEver ? mats.crownEver : mats.crown, list.length);
    const tm = new THREE.Matrix4(), tq = new THREE.Quaternion(), tc = new THREE.Color();
    list.forEach(([x, z], i) => {
      const hv = hashStr(Math.round(x * 3), Math.round(z * 3)), sc = 0.66 + hv * hv * 0.7;   // mostly mature, some young, a few big old ones
      tm.compose(new THREE.Vector3(x, 0, z), tq.setFromAxisAngle(UP, hv * 6.28), new THREE.Vector3(sc, sc * (0.9 + hv * 0.25), sc));
      trunk.setMatrixAt(i, tm); crown.setMatrixAt(i, tm);
      const [h0, s0, l0] = TREE_HSL[type], hv2 = hashStr(Math.round(z * 5), Math.round(x * 5));
      // no two neighbours the same: olive, fresh, dark and the odd yellowing crown
      tc.setHSL(h0 + (hv2 - 0.5) * 0.08 + (hv2 > 0.9 ? -0.08 : 0), s0 + (hv - 0.5) * 0.2, l0 + (hv2 - 0.5) * 0.12);
      crown.setColorAt(i, tc);
    });
    trunk.castShadow = true; crown.castShadow = true;
    crown.userData.deciduous = !ever;
    crown.visible = !(city.bareCrowns && !ever);          // winter: bare branches only
    group.add(trunk, crown);
    cell.trees.push(trunk, crown);
  }

  // ---------------- street objects
  const allSegs = runs.flatMap((r) => r.tunnel ? [] : r.pts.slice(0, -1).map((p, i) => ({ ax: p[0], az: p[1], bx: r.pts[i + 1][0], bz: r.pts[i + 1][1], width: r.width, kind: r.kind })));
  const pp = [], pc = [], lampPos = [], glassG = [], mSigns = [], busSigns = [], groundP = {};
  const c3 = new THREE.Color(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
  const addBox = (x, z, rot, [px, py, pz, sx, sy, sz, color]) => {
    m4.compose(new THREE.Vector3(px, py, pz).applyAxisAngle(UP, rot).add(new THREE.Vector3(x, 0.02, z)), q.setFromAxisAngle(UP, rot), new THREE.Vector3(sx, sy, sz));
    const g = city.unitBox, pos = g.attributes.position, idx = g.index.array;
    c3.set(color);
    for (let i = 0; i < idx.length; i++) { const v = new THREE.Vector3().fromBufferAttribute(pos, idx[i]).applyMatrix4(m4); pp.push(v.x, v.y, v.z); pc.push(c3.r, c3.g, c3.b); }
  };
  // pedestrian crossing: white bars along the traffic, across the carriageway, and the blue sign on the
  // kerb to the right of each approach, facing the drivers coming towards it
  const zebP = [], signG = [];
  cell.zebras = [];
  const zebra = ([, kind, x, z, ang, width, oneway]) => {
    const fx = Math.sin(ang), fz = Math.cos(ang), rx = -fz, rz = fx;   // along the road / across it (to the right)
    cell.zebras.push({ x, z, fx, fz, width, signal: kind === 'signal' });
    const hw = width / 2, y = 0.075;
    for (let o2 = -hw + 0.4; o2 < hw - 0.3; o2 += 1.0) {
      const cx = x + rx * o2, cz = z + rz * o2;
      pushQuad(zebP, [cx - rx * 0.25 - fx * 2, y, cz - rz * 0.25 - fz * 2], [cx + rx * 0.25 - fx * 2, y, cz + rz * 0.25 - fz * 2], [cx + rx * 0.25 + fx * 2, y, cz + rz * 0.25 + fz * 2], [cx - rx * 0.25 + fx * 2, y, cz - rz * 0.25 + fz * 2]);
    }
    if (kind === 'signal') {
      // pedestrian signals on both kerbs, facing the people crossing: red / green figure heads that run on the
      // junction's cycle (green for walkers while the cars on this road have red)
      for (const sd of [1, -1]) {
        const px = x + rx * sd * (hw + 0.9), pz = z + rz * sd * (hw + 0.9), rot = Math.atan2(rx * sd, rz * sd);   // faces the far kerb
        addBox(px, pz, rot, [0, 1.3, 0, 0.08, 2.6, 0.08, '#66727a']);
        addBox(px, pz, rot, [0, 2.45, 0, 0.26, 0.56, 0.18, '#242a30']);
        lampPos.push([px, pz, rot, 0, 2.58, -0.1, '#ed4545', 'ped']);
        lampPos.push([px, pz, rot, 0, 2.32, -0.1, '#31ac74', 'ped']);
      }
      return;
    }
    for (const dir of oneway ? [1] : [1, -1]) {
      // approaching in direction (fx, fz) * dir: the sign stands on the right kerb, 2.5 m before the stripes
      const ax = fx * dir, az = fz * dir, sx = -az, sz = ax;
      const px = x - ax * 2.5 + sx * (hw + 0.9), pz = z - az * 2.5 + sz * (hw + 0.9);
      const rot = Math.atan2(-ax, -az);                  // the sign's face (+z) looks back at the drivers
      addBox(px, pz, rot, [0, 1.3, 0, 0.07, 2.6, 0.07, '#8a9199']);
      m4.compose(new THREE.Vector3(0, 2.75, 0.05).applyAxisAngle(UP, rot).add(new THREE.Vector3(px, 0, pz)), q.setFromAxisAngle(UP, rot), new THREE.Vector3(0.6, 0.6, 1));
      signG.push(new THREE.PlaneGeometry(1, 1).applyMatrix4(m4));
    }
  };
  // courtyard and school gates: painted steel leaves (or a barrier arm), set into the wall opening
  const GATE_COL = ['#2f6b4f', '#2c5a8a', '#6b3b2a', '#4c5560', '#7a6a2a', '#2e7f7a'];
  const gate = ([, , x, z, ang, width, lift, open]) => {
    const rot = ang + Math.PI / 2, c = GATE_COL[Math.floor(hashStr(x, z) * GATE_COL.length)];
    if (open) {             // the gate a street goes through: leaves swung back against the wall, the way clear
      for (const sx of [-1, 1]) { addBox(x, z, rot, [sx * width / 2, 1.25, 0, 0.18, 2.5, 0.18, '#5b5f66']); addBox(x, z, rot, [sx * (width / 2 + 0.1), 1.15, sx * 0.85, 0.06, 2.2, width / 2 - 0.1, c]); }
      return;
    }
    if (lift) { addBox(x, z, rot, [-1.6, 0.5, 0, 0.18, 1, 0.18, '#d8d8d8']); addBox(x, z, rot, [0, 0.95, 0, 3.2, 0.09, 0.09, '#d32f2f']); return; }
    addBox(x, z, rot, [0, 1.15, 0, width - 0.1, 2.3, 0.08, c]);
    addBox(x, z, rot, [0, 2.36, 0, width, 0.1, 0.14, '#3a3d42']);
    for (const sx of [-width / 2, width / 2]) addBox(x, z, rot, [sx, 1.25, 0, 0.18, 2.5, 0.18, '#5b5f66']);
    addBox(x, z, rot, [0, 1.15, 0.05, 0.04, 2.2, 0.02, '#1d1f22']);
  };
  // doors on the building outline (OSM entrance nodes), facing out of the nearest wall
  const door = ([, num, x, z, main]) => {
    let best = null, bd = 3 * 3;
    const bx0 = Math.floor(x / BUCKET), bz0 = Math.floor(z / BUCKET);
    const bk = cell.buckets.get(bx0 * 100003 + bz0);
    if (!bk) return;
    for (const e of bk.edges) {
      const [ax, az, ex, ez, rec] = e;
      const dx = ex - ax, dz = ez - az, l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
      const qx = ax + dx * t, qz = az + dz * t, d2 = (qx - x) ** 2 + (qz - z) ** 2;
      if (d2 < bd) { bd = d2; best = { qx, qz, dx, dz, l: Math.sqrt(l2), rec }; }
    }
    if (!best) return;
    let nx = -best.dz / best.l, nz = best.dx / best.l;
    const ccx = (best.rec.minX + best.rec.maxX) / 2, ccz = (best.rec.minZ + best.rec.maxZ) / 2;
    if ((best.qx - ccx) * nx + (best.qz - ccz) * nz < 0) { nx = -nx; nz = -nz; }
    const rot = Math.atan2(nx, nz);
    addBox(best.qx, best.qz, rot, [0, 1.05, 0.06, 1.15, 2.1, 0.08, main ? '#5a3a22' : '#4a4f57']);
    addBox(best.qx, best.qz, rot, [0, 2.2, 0.06, 1.35, 0.12, 0.1, '#e8e4dc']);
    if (main) addBox(best.qx, best.qz, rot, [0, 2.6, 0.55, 1.8, 0.1, 1.1, '#9aa0a6']);
  };
  // a road sign: grey post, the face (from the atlas) turned to the drivers it is for, a plain back
  const signQuads = [], signBacks = [];
  let signMoved = 0;
  const roadSign = ([, kind, x0, z0, ang, value]) => {
    const cell = signCell(kind, value); if (cell < 0) return;
    // a mapped sign standing in a lane (the node is on the road centre line) moves to the kerb beside it
    let x = x0, z = z0;
    if (onRoad(x, z, -0.3)) { const f = faceRoad(x, z, allSegs, 0.9); if (onRoad(f.x, f.z, -0.3)) return; x = f.x; z = f.z; signMoved++; }
    const tx = Math.sin(ang), tz = Math.cos(ang), rot = Math.atan2(-tx, -tz);
    addBox(x, z, rot, [0, 1.25, 0, 0.07, 2.5, 0.07, '#8a9199']);
    const size = kind === 'oneway' || kind === 'camera' ? 0.7 : 0.75;
    const geo = new THREE.PlaneGeometry(size, size), uv = geo.attributes.uv, N = 8, rows = Math.ceil(SIGN_CELLS.length / N);
    const u0 = (cell % N) / N, v1 = 1 - Math.floor(cell / N) / rows, v0 = v1 - 1 / rows;
    for (let k2 = 0; k2 < uv.count; k2++) uv.setXY(k2, u0 + uv.getX(k2) / N, v0 + uv.getY(k2) / rows);
    m4.compose(new THREE.Vector3(0, 2.45, 0.05).applyAxisAngle(UP, rot).add(new THREE.Vector3(x, 0, z)), q.setFromAxisAngle(UP, rot), new THREE.Vector3(1, 1, 1));
    signQuads.push(geo.applyMatrix4(m4));
    m4.compose(new THREE.Vector3(0, 2.45, 0.035).applyAxisAngle(UP, rot).add(new THREE.Vector3(x, 0, z)), q.setFromAxisAngle(UP, rot + Math.PI), new THREE.Vector3(1, 1, 1));
    signBacks.push(new THREE.PlaneGeometry(size * 0.95, size * 0.95).applyMatrix4(m4));
  };
  // speed camera (OSM highway=speed_camera): a mast with a camera head looking at each monitored approach
  cell.cameras = [];
  const speedCamera = ([, name, x, z, dirs, limit, osmId, width]) => {
    const side = (width || 8) / 2 + 1.4;
    const [d0x, d0z] = dirs[0];
    const mx = x - d0z * side, mz = z + d0x * side;                 // on the right of the first monitored direction
    addBox(mx, mz, 0, [0, 2.6, 0, 0.16, 5.2, 0.16, '#9aa0a6']);
    for (const [tx, tz] of dirs) {
      const rot = Math.atan2(-tx, -tz);                             // the head looks at the oncoming traffic
      addBox(mx, mz, rot, [0, 5.3, 0.1, 0.42, 0.34, 0.62, '#eceff1']);
      addBox(mx, mz, rot, [0, 5.3, 0.43, 0.26, 0.2, 0.05, '#1b1f24']);
      addBox(mx, mz, rot, [0, 5.62, 0.1, 0.5, 0.06, 0.7, '#cfd8dc']);
    }
    cell.cameras.push({ x, z, dirs, limit, id: osmId, name, width: width || 8, mx, mz });
  };
  const place = (x, z, model) => {
    const g = model.clone().applyMatrix4(m4);
    return g;
  };
  void place;
  const plates = [], yelP = [];
  for (const o of (data.o || []).concat(genSigns)) {
    const [type, name, ox, oz, extra, station] = o;
    if (type === 'zebra') { zebra(o); continue; }
    if (type === 'gate') { gate(o); continue; }
    if (type === 'door') { door(o); continue; }
    if (type === 'sign') { roadSign(o); continue; }
    if (type === 'camera') { speedCamera(o); continue; }
    if (type === 'gsignal') {
      // a signal head for one approach (made at the stop line above); travel along (sin rot, cos rot)
      const parts = city.models.signal, rot = extra, x = ox, z = oz;
      for (const part of parts) {
        const [shape, px, py, pz, sx, sy, sz, color] = part;
        if (shape === 'sphere') { lampPos.push([x, z, rot, px, py, pz, color]); continue; }
        addBox(x, z, rot, [px, py, pz, sx, sy, sz, color]);
      }
      const mate = city.signalList.find((q2) => Math.abs(q2.x - x) < 50 && Math.abs(q2.z - z) < 50);
      city.signalList.push({ x, z, cell: k, phase: mate ? mate.phase : hashStr(Math.round(o[5]), Math.round(o[6])) * 32, stopLine: true, tx: Math.sin(rot), tz: Math.cos(rot) });
      continue;
    }
    if (type === 'signal') {
      const parts = city.models.signal;
      const f = faceRoad(ox, oz, allSegs), x = f.x, z = f.z, rot = f.rot + Math.PI;   // the signal model faces -z
      // the light still works (the junction keeps its cycle) but no pole in a lane, and none where the junction
      // already has a signal at each stop line (OSM often maps one node in the middle of the junction)
      const inLane = onRoad(x, z, -0.3) || genSigns.some((g) => g[0] === 'gsignal' && (g[2] - x) ** 2 + (g[3] - z) ** 2 < 40 * 40);
      if (!inLane) for (const part of parts) {
        const [shape, px, py, pz, sx, sy, sz, color] = part;
        if (shape === 'sphere') { lampPos.push([x, z, rot, px, py, pz, color]); continue; }
        addBox(x, z, rot, [px, py, pz, sx, sy, sz, color]);
      }
      // all the signal heads of one junction run on one cycle (OSM maps each head as its own node)
      const mate = city.signalList.find((q2) => Math.abs(q2.x - x) < 50 && Math.abs(q2.z - z) < 50);
      city.signalList.push({ x, z, cell: k, phase: mate ? mate.phase : hashStr(Math.round(x), Math.round(z)) * 32 });
      continue;
    }
    const { x, z, rot } = faceRoad(ox, oz, allSegs, type === 'bus' ? 1.2 : 2.5);
    if (type === 'bus') {
      // shelter set back from the kerb, open side to the road, sign pole at the kerb
      const sp = city.busParts;
      m4.compose(new THREE.Vector3(0, 0, -1.6).applyAxisAngle(UP, rot).add(new THREE.Vector3(x, 0.02, z)), q.setFromAxisAngle(UP, rot), new THREE.Vector3(1, 1, 1));
      for (const g of sp.frame) { const gg = g.clone().applyMatrix4(m4); const a = gg.attributes.position.array, cc = gg.attributes.color.array; const ix = gg.index ? gg.index.array : null; const cnt = ix ? ix.length : a.length / 3; for (let i = 0; i < cnt; i++) { const vi = ix ? ix[i] : i; pp.push(a[vi * 3], a[vi * 3 + 1], a[vi * 3 + 2]); pc.push(cc[vi * 3], cc[vi * 3 + 1], cc[vi * 3 + 2]); } }
      for (const g of sp.glass) glassG.push(g.clone().applyMatrix4(m4));
      busSigns.push(sp.sign.clone().applyMatrix4(m4));
      addBox(x, z, rot, [2.6, 1.4, 0.2, 0.08, 2.8, 0.08, '#6c757d']);
      addBox(x, z, rot, [2.6, 2.75, 0.2, 0.55, 0.55, 0.05, '#1f63b5']);
      // the stop's yellow zig-zag on the carriageway in front of it (marking 1.17), 20 m along the kerb
      const fx = Math.sin(rot), fz = Math.cos(rot), ax2 = Math.cos(rot), az2 = -Math.sin(rot);     // towards the road / along it
      const P3 = (u, v) => [x + ax2 * u + fx * v, 0.062, z + az2 * u + fz * v];
      for (let u = -10; u < 10; u += 2) {
        const v0 = 1.5, v1 = 2.5, a1 = P3(u, v0), a2 = P3(u + 1, v1), a3 = P3(u + 2, v0);
        for (const [p1, p2] of [[a1, a2], [a2, a3]]) {
          const ddx = p2[0] - p1[0], ddz = p2[2] - p1[2], L = Math.hypot(ddx, ddz), nx = -ddz / L * 0.06, nz = ddx / L * 0.06;
          pushQuad(yelP, [p1[0] + nx, p1[1], p1[2] + nz], [p2[0] + nx, p2[1], p2[2] + nz], [p2[0] - nx, p2[1], p2[2] - nz], [p1[0] - nx, p1[1], p1[2] - nz]);
        }
      }
      for (const u of [-10, 10]) { const p1 = P3(u, 1.5), p2 = P3(u, 2.5); const nx = ax2 * 0.06, nz = az2 * 0.06; pushQuad(yelP, [p1[0] - nx, 0.062, p1[2] - nz], [p1[0] + nx, 0.062, p1[2] + nz], [p2[0] + nx, 0.062, p2[2] + nz], [p2[0] - nx, 0.062, p2[2] - nz]); }
    } else if (type === 'entrance') {
      // underground passage: low walls round the stair opening, a canopy and the blue M
      for (const [px, pz, sx, sz] of [[-1.6, 0, 0.25, 4.2], [1.6, 0, 0.25, 4.2], [0, -2.1, 3.4, 0.25]]) addBox(x, z, rot, [px, 0.55, pz - 1.2, sx, 1.1, sz, '#c8c3b8']);
      addBox(x, z, rot, [0, 0.03, -1.2, 3.0, 0.06, 4.0, '#2a2b2e']);
      addBox(x, z, rot, [0, 2.9, -1.2, 3.8, 0.18, 4.6, '#1d4f8f']);
      for (const px of [-1.75, 1.75]) for (const pz of [0.9, -3.3]) addBox(x, z, rot, [px, 1.45, pz, 0.12, 2.9, 0.12, '#8f969e']);
      addBox(x, z, rot, [0, 3.35, 1.0, 0.1, 0.7, 0.1, '#8f969e']);
      m4.compose(new THREE.Vector3(0, 3.45, 1.07).applyAxisAngle(UP, rot).add(new THREE.Vector3(x, 0, z)), q.setFromAxisAngle(UP, rot), new THREE.Vector3(0.9, 0.9, 1));
      mSigns.push(new THREE.PlaneGeometry(1, 1).applyMatrix4(m4));
      m4.compose(new THREE.Vector3(0, 3.45, 0.93).applyAxisAngle(UP, rot).add(new THREE.Vector3(x, 0, z)), q.setFromAxisAngle(UP, rot + Math.PI), new THREE.Vector3(0.9, 0.9, 1));
      mSigns.push(new THREE.PlaneGeometry(1, 1).applyMatrix4(m4));
    } else if (type === 'metro') {
      // the station itself: a tall pylon with the M (its entrances are separate objects)
      addBox(x, z, rot, [0, 2.4, 0, 0.5, 4.8, 0.5, '#d9dde2']);
      m4.compose(new THREE.Vector3(0, 5.2, 0.27).applyAxisAngle(UP, rot).add(new THREE.Vector3(x, 0, z)), q.setFromAxisAngle(UP, rot), new THREE.Vector3(1.4, 1.4, 1));
      mSigns.push(new THREE.PlaneGeometry(1, 1).applyMatrix4(m4));
      m4.compose(new THREE.Vector3(0, 5.2, -0.27).applyAxisAngle(UP, rot).add(new THREE.Vector3(x, 0, z)), q.setFromAxisAngle(UP, rot + Math.PI), new THREE.Vector3(1.4, 1.4, 1));
      mSigns.push(new THREE.PlaneGeometry(1, 1).applyMatrix4(m4));
      addBox(x, z, rot, [0, 5.2, 0, 1.5, 1.5, 0.5, '#1557b0']);
    }
    const label = type === 'bus' ? `Bekat · ${name || 'avtobus'}` : type === 'metro' ? `Ⓜ ${name} metro bekati` : `Ⓜ ${name}${extra ? ` · ${extra}-kirish` : ''}`;
    const s = city.labelSprite(label, type === 'bus' ? '#1f5f9a' : '#1d4f8f');
    s.position.set(x, type === 'metro' ? 6.8 : 4.2, z);
    s.visible = false;
    group.add(s);
    cell.objects.push({ type, name, x, z, rot, sprite: s, station: station || (type === 'metro' ? name : null), ref: type === 'entrance' ? extra : '' });
  }
  if (pp.length) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pp, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(pc, 3));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mats.props);
    m.castShadow = true; m.receiveShadow = true;
    group.add(m);
  }
  if (zebP.length) { fixUp(zebP); addMesh(zebP, mats.marking); }
  if (yelP.length) { fixUp(yelP); addMesh(yelP, mats.markingYellow); }
  if (signQuads.length) { group.add(new THREE.Mesh(mergeGeometries(signQuads), mats.roadSign)); group.add(new THREE.Mesh(mergeGeometries(signBacks), mats.signBack)); }
  if (signG.length) group.add(new THREE.Mesh(mergeGeometries(signG), mats.crossSign));
  // walls and fences (OSM barrier ways), with the openings for gates already cut in the data
  const wallP = [], wallC = [], fenceP = [];
  const wc = new THREE.Color();
  for (const [kind, h, flat] of data.w || []) {
    const hv = hashStr(Math.round(flat[0]), Math.round(flat[1]));
    wc.set(kind ? '#5d646c' : ['#d9cfbd', '#c8a77f', '#e6e1d6', '#bfae96', '#d2b48c'][Math.floor(hv * 5)]);
    // a mapped wall / fence never stands across a carriageway (OSM barrier lines often run over the road at a
    // gate or a yard entrance): cut the line where it crosses a road, keep the rest
    const pieces = [];
    for (let i = 0; i + 3 < flat.length; i += 2) {
      const ax0 = flat[i], az0 = flat[i + 1], bx0 = flat[i + 2], bz0 = flat[i + 3];
      const L0 = Math.hypot(bx0 - ax0, bz0 - az0); if (L0 < 0.2) continue;
      const n = Math.max(1, Math.ceil(L0 / 0.75));
      let start = -1;
      for (let k = 0; k <= n; k++) {
        const t = k / n, x = ax0 + (bx0 - ax0) * t, z = az0 + (bz0 - az0) * t;
        const free = !onRoad(x, z, 0.3);
        if (free && start < 0) start = t;
        if ((!free || k === n) && start >= 0) {
          const t1 = free ? t : Math.max(start, (k - 1) / n);
          if (t1 - start > 0.01) pieces.push([ax0 + (bx0 - ax0) * start, az0 + (bz0 - az0) * start, ax0 + (bx0 - ax0) * t1, az0 + (bz0 - az0) * t1]);
          start = -1;
        }
      }
    }
    for (const [ax, az, bx, bz] of pieces) {
      const len = Math.hypot(bx - ax, bz - az); if (len < 0.2) continue;
      const tx = -(bz - az) / len * 0.13, tz = (bx - ax) / len * 0.13;
      if (kind === 0) {
        for (const sd of [1, -1]) pushQuad(wallP, [ax + tx * sd, 0, az + tz * sd], [bx + tx * sd, 0, bz + tz * sd], [bx + tx * sd, h, bz + tz * sd], [ax + tx * sd, h, az + tz * sd]);
        pushQuad(wallP, [ax + tx, h, az + tz], [bx + tx, h, bz + tz], [bx - tx, h, bz - tz], [ax - tx, h, az - tz]);
        for (let k2 = 0; k2 < 18; k2++) wallC.push(wc.r, wc.g, wc.b);
      } else pushQuad(fenceP, [ax, 0, az], [bx, 0, bz], [bx, h, bz], [ax, h, az]);
      // you can't drive through a wall
      if (kind === 0 || h > 1.2) {
        const rec = { h, xs: [ax, bx], zs: [az, bz], minX: Math.min(ax, bx), maxX: Math.max(ax, bx), minZ: Math.min(az, bz), maxZ: Math.max(az, bz), wall: true };
        const e = [ax, az, bx, bz, rec];
        for (let x = Math.floor(rec.minX / BUCKET); x <= Math.floor(rec.maxX / BUCKET); x++) for (let z = Math.floor(rec.minZ / BUCKET); z <= Math.floor(rec.maxZ / BUCKET); z++) bucket(x * 100003 + z).edges.push(e);
      }
    }
  }
  if (wallP.length) { const m = addMesh(wallP, mats.wallPlain, { c: wallC }); if (m) m.castShadow = true; }
  if (fenceP.length) { const fu = []; for (let i = 0; i < fenceP.length; i += 18) { const L = Math.hypot(fenceP[i + 3] - fenceP[i], fenceP[i + 5] - fenceP[i + 2]); fu.push(0, 0, L / 0.6, 0, L / 0.6, 1, 0, 0, L / 0.6, 1, 0, 1); } addMesh(fenceP, mats.fence, { u: fu }); }
  // ground cover from OSM land use: parks and lawns, water, industry, markets, cemeteries, fields, building sites, pitches
  for (const g2 of data.g || []) {
    const [cls, ext, holes] = g2;
    const contour = []; for (let i = 0; i < ext.length; i += 2) contour.push(new THREE.Vector2(ext[i], ext[i + 1]));
    const hs = (holes || []).map((h) => { const a2 = []; for (let i = 0; i < h.length; i += 2) a2.push(new THREE.Vector2(h[i], h[i + 1])); return a2; });
    let tris; try { tris = THREE.ShapeUtils.triangulateShape(contour, hs); } catch (e) { continue; }
    const all = contour.concat(...hs);
    const gp = groundP[cls] || (groundP[cls] = { p: [], u: [] });
    const y = cls === 4 ? 0.004 : 0.009;
    for (const [a2, b2, c2] of tris) for (const ix of [a2, c2, b2]) { gp.p.push(all[ix].x, y, all[ix].y); gp.u.push(all[ix].x / 8, all[ix].y / 8); }
  }
  for (const cls in groundP) { const gp = groundP[cls]; fixUp(gp.p, gp.u); const m = addMesh(gp.p, mats.land[cls], { u: gp.u }); if (m) m.castShadow = false; }
  if (glassG.length) group.add(new THREE.Mesh(mergeGeometries(glassG.map((g) => g.index ? g.toNonIndexed() : g)), mats.glass));
  if (mSigns.length) group.add(new THREE.Mesh(mergeGeometries(mSigns), mats.metroM));
  if (busSigns.length) group.add(new THREE.Mesh(mergeGeometries(busSigns), mats.busSign));
  if (lampPos.length) {
    const lamps = new THREE.InstancedMesh(city.lampGeo, mats.lamp, lampPos.length);
    lampPos.forEach(([x, z, rot, px, py, pz], i) => {
      m4.compose(new THREE.Vector3(px, py, pz).applyAxisAngle(UP, rot).add(new THREE.Vector3(x, 0.02, z)), q.setFromAxisAngle(UP, rot), new THREE.Vector3(0.19, 0.19, 0.12));
      lamps.setMatrixAt(i, m4);
      lamps.setColorAt(i, city.lightOff);
    });
    cell.lampMesh = lamps;
    // each head shows the light of the drivers it faces: they travel along (sin rot, cos rot), so a head facing
    // east-west traffic runs on the other half of the junction's cycle (before, every head showed the
    // north-south phase, so an east-west driver could see green while the cross traffic had it too)
    cell.poleSpots = (cell.poleSpots || []).concat(lampPos.filter((l, i) => i % 3 === 0).map((l) => [l[0], l[1]]));
    cell.lampInfo = lampPos.map((l) => {
      // the head's own signal; a pedestrian head takes the nearest signal of its junction
      const sg = city.signalList.find((q2) => q2.x === l[0] && q2.z === l[1]) || (l[7] === 'ped' ? city.signalList.reduce((b, q2) => { const d2 = (q2.x - l[0]) ** 2 + (q2.z - l[1]) ** 2; return d2 < (b ? b.d2 : 3600) ? { q2, d2 } : b; }, null)?.q2 : null);
      return { x: l[0], z: l[1], color: l[6], ped: l[7] === 'ped', phase: sg ? sg.phase : 0, axis: Math.abs(Math.sin(l[2])) > Math.abs(Math.cos(l[2])) ? 'ew' : 'ns' };
    });
    group.add(lamps);
  }

  // ---------------- shop signs: the real names of shops, cafés and pharmacies on the nearest wall
  const pois = (data.p || []).filter((p) => p[0] !== 'maktab' && p[0] !== "bog'cha").slice(0, mobile ? 10 : 24);
  if (pois.length) {
    const rows = pois.length, cw = 512, ch = 72;
    const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch * rows;
    const g = cv.getContext('2d');
    const COL = { dokon: ['#1d6fb8', '#1f8a4c', '#c2185b', '#e05a00', '#5d4037'], kafe: ['#8a3b1d', '#b5461b'], restoran: ['#7a1f1f'], fastfud: ['#d84315'], dorixona: ['#1aa38f'], bank: ['#0d4a8a'], bozor: ['#2e7d32'], AYOQSH: ['#00695c'], mehmonxona: ['#37474f'] };
    const geos = [];
    pois.forEach((p, i) => {
      const [kind, name, px, pz] = p;
      const pal = COL[kind] || ['#455a64'];
      const bg = pal[Math.floor(hashStr(px, pz) * pal.length)];
      g.fillStyle = bg; g.fillRect(0, i * ch, cw, ch);
      g.fillStyle = 'rgba(255,255,255,0.2)'; g.fillRect(0, i * ch, cw, 6);
      g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
      const text = name.toUpperCase().slice(0, 26);
      let fs = 44; g.font = `bold ${fs}px Arial, sans-serif`;
      while (g.measureText(text).width > cw - 24 && fs > 20) { fs -= 2; g.font = `bold ${fs}px Arial, sans-serif`; }
      g.fillText(text, cw / 2, i * ch + ch / 2 + 2);
      if (kind === 'dorixona') { g.fillStyle = '#fff'; g.fillRect(14, i * ch + 26, 26, 8); g.fillRect(23, i * ch + 17, 8, 26); }
      // nearest wall within 25 m
      let best = null, bd = 25 * 25;
      const bx = Math.floor(px / BUCKET), bz = Math.floor(pz / BUCKET);
      for (let ix = bx - 1; ix <= bx + 1; ix++) for (let iz = bz - 1; iz <= bz + 1; iz++) {
        const bk = cell.buckets.get(ix * 100003 + iz); if (!bk) continue;
        for (const e of bk.edges) {
          const [ax, az, ex, ez, rec] = e;
          const dx = ex - ax, dz = ez - az, l2 = dx * dx + dz * dz; if (l2 < 9) continue;
          const t = Math.max(0.2, Math.min(0.8, ((px - ax) * dx + (pz - az) * dz) / l2));
          const qx = ax + dx * t, qz = az + dz * t, dd = (qx - px) ** 2 + (qz - pz) ** 2;
          if (dd < bd) { bd = dd; best = { qx, qz, dx, dz, l: Math.sqrt(l2), rec }; }
        }
      }
      if (!best) return;
      // outward normal: away from the building centre
      const { rec } = best;
      let nx = -best.dz / best.l, nz = best.dx / best.l;
      const ccx = (rec.minX + rec.maxX) / 2, ccz = (rec.minZ + rec.maxZ) / 2;
      if ((best.qx - ccx) * nx + (best.qz - ccz) * nz < 0) { nx = -nx; nz = -nz; }
      const sw = Math.min(best.l * 0.8, 5.5), sh = sw * ch / cw * 1.15;
      const y = Math.min(rec.h - sh / 2 - 0.2, 3.9);
      if (y < 1.6) return;
      const geo = new THREE.PlaneGeometry(sw, sh);
      const uv = geo.attributes.uv;
      const v0 = 1 - (i + 1) / rows, v1 = 1 - i / rows;
      for (let kk = 0; kk < uv.count; kk++) uv.setY(kk, uv.getY(kk) > 0.5 ? v1 - 0.004 : v0 + 0.004);
      m4.compose(new THREE.Vector3(best.qx + nx * 0.12, y + (rec.y0 || 0) - groundY(best.qx, best.qz), best.qz + nz * 0.12), q.setFromAxisAngle(UP, Math.atan2(nx, nz)), new THREE.Vector3(1, 1, 1));
      geos.push(geo.applyMatrix4(m4));
    });
    if (geos.length) {
      const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
      const mat = new THREE.MeshLambertMaterial({ map: tex });
      const m = new THREE.Mesh(mergeGeometries(geos), mat);
      group.add(m);
      cell.signMat = mat;
    }
  }
  cell.pois = data.p || [];
  cell.fw = data.fw || [];          // OSM footways for the pedestrian network (walknet.js)
  drapeCell(group);
  return cell;
}

// Everything in the cell was built on flat ground (y = 0): put it on the real ground. Buildings are already
// levelled (userData.level). Flat meshes are split into <= 18 m pieces first so they follow the slope.
function drapeCell(group) {
  const m4 = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
  for (const o of group.children) {
    if (o.userData.level) continue;
    if (o.isInstancedMesh) {
      for (let i = 0; i < o.count; i++) {
        o.getMatrixAt(i, m4); m4.decompose(p, q, sc);
        p.y += groundY(p.x, p.z); m4.compose(p, q, sc); o.setMatrixAt(i, m4);
      }
      o.instanceMatrix.needsUpdate = true;
      o.computeBoundingSphere(); o.computeBoundingBox && o.computeBoundingBox();
    } else if (o.isSprite) {
      o.position.y += groundY(o.position.x, o.position.z);
    } else if (o.isMesh && o.geometry) {
      const old = o.geometry;
      o.geometry = drapeGeometry(old, 18);
      if (!old.userData.shared) old.dispose();
    }
  }
}

// where a street object stands (moved off the carriageway onto the kerb) and which way it faces (+z towards the road)
export function faceRoad(x, z, segs, kerbGap = 1.2) {
  let best = Infinity, near = null;
  for (const s of segs) {
    const dx = s.bx - s.ax, dz = s.bz - s.az, l2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - s.ax) * dx + (z - s.az) * dz) / l2));
    const px = s.ax + dx * t, pz = s.az + dz * t, d = (px - x) ** 2 + (pz - z) ** 2;
    if (d < best) { best = d; near = { px, pz, dx, dz, l: Math.sqrt(l2), w: s.width }; }
  }
  if (!near || best > 40 * 40) return { x, z, rot: 0 };
  const edge = near.w / 2 + kerbGap;
  let ox = x - near.px, oz = z - near.pz, d = Math.hypot(ox, oz);
  if (d < 0.5) { ox = -near.dz / near.l; oz = near.dx / near.l; d = 1; }
  let nx = ox / d, nz = oz / d;
  if (d >= edge) return { x, z, rot: Math.atan2(-nx, -nz) };
  // pushed out to the kerb: on a divided road that side can be the other carriageway, so try both sides
  // (and a little further out) and keep the first spot that is clear of every carriageway
  const onRoad = (px, pz) => segs.some((s) => {
    const dx = s.bx - s.ax, dz = s.bz - s.az, l2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((px - s.ax) * dx + (pz - s.az) * dz) / l2));
    return Math.hypot(s.ax + dx * t - px, s.az + dz * t - pz) < s.width / 2 + 0.3;
  });
  for (const extra of [0, 2, 4]) for (const sd of [1, -1]) {
    const qx = near.px + nx * sd * (edge + extra), qz = near.pz + nz * sd * (edge + extra);
    if (!onRoad(qx, qz)) return { x: qx, z: qz, rot: Math.atan2(-nx * sd, -nz * sd) };
  }
  return { x: near.px + nx * edge, z: near.pz + nz * edge, rot: Math.atan2(-nx, -nz) };
}
