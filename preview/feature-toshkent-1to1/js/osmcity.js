// Real Tashkent from OpenStreetMap: streets, buildings, traffic lights, bus stops and metro
// entrances at their real places (data © OpenStreetMap contributors, ODbL; ground imagery
// contains modified Copernicus Sentinel-2 data). The map is split into 500 m cells that load
// around the car; the driving, camera, HUD and daylight come from the TOSHKENT SHAHAR mode.
//
// Coordinates: 1 unit = 1 m, x east, z south (north is -z, like the rest of the game).
import { SkidMarks } from './vehicle.js?v=27df73ea';
import { People, windSway } from './life.js?v=27df73ea';
import { storageGet, storageSet } from './config.js?v=27df73ea';
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { CityMode, SUN_DIR } from './city.js?v=27df73ea';
import { createUzCar, pickUzType, setTrafficNight } from './uzcars.js?v=27df73ea';
import { daySky, facadeTexture } from './cityday.js?v=27df73ea';
import { LANDMARK_BUILDERS, hazratiImam, temurStatue, forumsPalace, chimes } from './tashkent.js?v=27df73ea';
import { buildCell, makeMaterials, WALK as WALK2 } from './osmbuild.js?v=27df73ea';
import { WalkNet } from './walknet.js?v=27df73ea';
import { leafTexture } from './trees.js?v=27df73ea';
import { SURF } from './surfaces.js?v=27df73ea';
import { beltIcon } from './hud.js?v=27df73ea';
import { loadTerrain, groundY, groundSlope } from './terrain.js?v=27df73ea';
import { loadRules, RULES, defaultLimit, signalCycle, fineFor } from './rules.js?v=27df73ea';
import { profile } from './profile.js?v=27df73ea';
import { t, getLang } from './i18n.js?v=27df73ea';

// first start: Chorsu. A public service road on the south-east side of the bazaar (OSM), 110 m from the dome,
// straight, away from junctions, on the right-hand side of the lane, facing west along it.
export const CHORSU_SPAWN = [-3539.3, -1893.4, -0.941, 0.333];
import { busStopParts } from './cityday.js?v=27df73ea';

const CELL = 500;
const BASE = 'map/';
export const MAP_VER = '20261203c';          // bump with every map rebuild: cells are cached by the browser
const ROAD_W = [5, 9, 14];               // small streets, collector roads, main roads (m)
const ROAD_Y = [0.03, 0.04, 0.05];
const WALK = 3.2;                        // sidewalk on each side of collector and main roads
const BUCKET = 25;                       // collision grid inside a cell
const WALLS = ['#e8e1d3', '#d9cfbd', '#efe9dc', '#cfc6b8', '#e3d6c0', '#d6d9dc', '#c9b9a2', '#e9dfcf', '#bfb3a3', '#f1ece2', '#c98f6c', '#dfe5e8'];
const ROOFS = ['#8f8a84', '#9a7b63', '#7d8288', '#a39b90', '#6f747a'];
const LIGHT = { r: new THREE.Color(5, 0.25, 0.15), y: new THREE.Color(5, 3.2, 0.3), g: new THREE.Color(0.3, 4.2, 1.4), off: new THREE.Color(0.07, 0.07, 0.08) };
const LABELS = { bus: 'Bekat', metro: 'Ⓜ Metro', entrance: 'Metro kirishi' };
// real places of two landmarks the OSM footprints don't show well
const TV_TOWER = [401, -3954];          // 41.3456 N, 69.2848 E

// Tashkent local time (UTC+5, no daylight saving) from the device clock
export function tashkentNow() {
  const t = new Date(Date.now() + 5 * 3600e3);
  const y = t.getUTCFullYear(), start = Date.UTC(y, 0, 0);
  return { hour: t.getUTCHours() + t.getUTCMinutes() / 60 + t.getUTCSeconds() / 3600, day: t.getUTCDate(), month: t.getUTCMonth() + 1, year: y, dow: t.getUTCDay(), doy: Math.floor((t - start) / 864e5) };
}
export const seasonOf = (m) => (m === 12 || m <= 2 ? 'winter' : m <= 5 ? 'spring' : m <= 8 ? 'summer' : 'autumn');
// sunrise / sunset (local hours) for Tashkent, 41.31 N 69.28 E, UTC+5 (NOAA approximation, about +-2 min)
export function sunTimes(doy) {
  const lat = 41.31 * Math.PI / 180, lon = 69.28, g = 2 * Math.PI / 365 * (doy - 1);
  const eq = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const dec = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const ha = Math.acos(Math.cos(90.833 * Math.PI / 180) / (Math.cos(lat) * Math.cos(dec)) - Math.tan(lat) * Math.tan(dec)) * 180 / Math.PI;
  const noon = (720 - 4 * lon - eq) / 60 + 5;
  return { rise: noon - ha / 15, set: noon + ha / 15, maxEl: Math.min(1, Math.sin(Math.PI / 2 - lat + dec) * 1.15) };
}
// simulated weather (offline): by date and 3-hour block, with season-typical chances for Tashkent
export function simWeather(T, season) {
  let h = (T.year * 1000 + T.doy) * 8 + Math.floor(T.hour / 3);
  const rnd = () => { h = (h * 16807 + 11) % 2147483647; return h / 2147483647; };
  rnd(); rnd();
  const r = rnd(), base = { winter: 3, spring: 17, summer: 33, autumn: 15 }[season], dayK = Math.sin(Math.PI * Math.max(0, Math.min(1, (T.hour - 6) / 12)));
  const temp = base - 4 + dayK * 8 + (rnd() - 0.5) * 4;
  if (season === 'winter') return { kind: r < 0.12 && temp < 2 ? 'snow' : r < 0.22 ? 'rain' : r < 0.45 ? 'cloudy' : 'clear', temp };
  if (season === 'spring') return { kind: r < 0.22 ? 'rain' : r < 0.4 ? 'cloudy' : 'clear', temp };
  if (season === 'autumn') return { kind: r < 0.15 ? 'rain' : r < 0.35 ? 'cloudy' : 'clear', temp };
  return { kind: r < 0.03 ? 'rain' : 'clear', temp };
}

// amber turn indicators at the four corners of a traffic car (sized from its body); setIndicator(-1 left / 1 right / 0, on)
const IND_GEO = new THREE.BoxGeometry(0.16, 0.08, 0.08);
// a bare winter crown: thin branching twigs on a transparent background (used as alphaMap)
let TWIG = null;
function twigTexture() {
  if (TWIG) return TWIG;
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 256, 256);
  g.strokeStyle = '#fff'; g.lineCap = 'round';
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const branch = (x, y, a, len, w, depth) => {
    const x2 = x + Math.cos(a) * len, y2 = y + Math.sin(a) * len;
    g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(x2, y2); g.stroke();
    if (depth > 0) for (let k = 0; k < 2 + (rnd() < 0.4 ? 1 : 0); k++) branch(x2, y2, a + (rnd() - 0.5) * 1.3, len * (0.62 + rnd() * 0.15), Math.max(0.8, w * 0.68), depth - 1);
  };
  for (let i = 0; i < 9; i++) branch(rnd() * 256, 256, -Math.PI / 2 + (rnd() - 0.5) * 0.9, 50 + rnd() * 30, 3, 5);
  TWIG = new THREE.CanvasTexture(c); TWIG.wrapS = TWIG.wrapT = THREE.RepeatWrapping;
  return TWIG;
}

function addIndicators(c) {
  c.mesh.updateMatrixWorld(true);
  const q = c.mesh.quaternion.clone(), p = c.mesh.position.clone();
  c.mesh.quaternion.identity(); c.mesh.position.set(0, 0, 0); c.mesh.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(c.mesh);
  c.mesh.quaternion.copy(q); c.mesh.position.copy(p);
  if (!isFinite(box.min.x)) return;
  const mats = [-1, 1].map(() => new THREE.MeshBasicMaterial({ color: 0x3a2a10 }));
  const y = box.min.y + (box.max.y - box.min.y) * 0.42;
  for (const [si, sx] of [[0, box.min.x + 0.06], [1, box.max.x - 0.06]]) for (const z of [box.min.z + 0.02, box.max.z - 0.02]) {
    const m = new THREE.Mesh(IND_GEO, mats[si]); m.position.set(sx, y, z); c.mesh.add(m);
  }
  // local -x is the car's left (it drives towards -z)
  c.setIndicator = (side, on) => {
    mats[0].color.setHex(side < 0 && on ? 0xffa21a : 0x3a2a10);
    mats[1].color.setHex(side > 0 && on ? 0xffa21a : 0x3a2a10);
  };
}

const hashStr = (x, z) => { let h = Math.imul((x * 73856093) ^ (z * 19349663), 2654435761) >>> 0; return h / 4294967296; };

function roadTexture(kind) {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = kind === 0 ? '#5a5b58' : '#45474b'; g.fillRect(0, 0, 64, 128);
  for (let i = 0; i < 260; i++) { const v = 60 + Math.random() * 50; g.fillStyle = `rgba(${v},${v},${v + 3},0.45)`; g.fillRect(Math.random() * 64, Math.random() * 128, 1.2, 1.2); }
  g.fillStyle = '#d9dcdf';
  if (kind === 2) { g.fillRect(4, 0, 2, 128); g.fillRect(58, 0, 2, 128); }   // edge lines
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.ClampToEdgeWrapping; t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

// yards and open ground: light concrete with a little grass, tiled every 20 m
function groundTexture() {
  // yards and open ground in Tashkent: dusty packed earth, worn grass, old asphalt patches and gravel,
  // in patches of a few metres (tiled every 40 m; before it was an even sand colour that read as a desert)
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  let r = 11; const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
  g.fillStyle = '#9c9a88'; g.fillRect(0, 0, 512, 512);
  const blob = (x, y, rad, col) => { const gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; for (const ox of [-512, 0, 512]) for (const oy of [-512, 0, 512]) g.fillRect(x - rad + ox, y - rad + oy, rad * 2, rad * 2); };
  for (let i = 0; i < 26; i++) blob(rnd() * 512, rnd() * 512, 30 + rnd() * 70, `rgba(${86 + rnd() * 20},${112 + rnd() * 20},${58 + rnd() * 14},0.55)`);     // worn grass
  for (let i = 0; i < 14; i++) blob(rnd() * 512, rnd() * 512, 25 + rnd() * 60, `rgba(${150 + rnd() * 20},${138 + rnd() * 16},${112 + rnd() * 12},0.45)`); // bare earth
  for (let i = 0; i < 6; i++) blob(rnd() * 512, rnd() * 512, 30 + rnd() * 40, 'rgba(92,94,96,0.4)');                                                       // old asphalt / concrete
  for (let i = 0; i < 16000; i++) {
    const v = rnd();
    g.fillStyle = v < 0.3 ? `rgba(70,${100 + v * 60},50,0.35)` : `rgba(${140 + v * 70},${136 + v * 64},${122 + v * 56},0.3)`;
    g.fillRect(rnd() * 512, rnd() * 512, 1 + rnd() * 3, 1 + rnd() * 3);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

function labelSprite(text, color) {
  const c = document.createElement('canvas');
  const g = c.getContext('2d');
  g.font = 'bold 34px Arial, sans-serif';
  const w = Math.min(1000, Math.ceil(g.measureText(text).width) + 36);
  c.width = w; c.height = 56;
  g.font = 'bold 34px Arial, sans-serif';
  g.fillStyle = color; g.beginPath(); g.roundRect(0, 0, w, 56, 12); g.fill();
  g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.fillText(text, 18, 30);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false }));
  s.scale.set(w / 56 * 0.55, 0.55, 1);
  return s;
}

export class OsmCity extends CityMode {
  constructor(scene, deps) {
    super(scene, deps);
    this.cells = new Map();     // key -> { group, buildings, buckets, roads, objects, signals }
    this.pending = new Map();   // key -> 'loading' | data
    this.blocks = [];
    this.lanes = [];
    this.landmarks = [];
    this.nodes = new Map();     // road graph for traffic: "x,z" -> [{ seg, end }]
    this.signalList = [];
    this.ready = null;
    this.radius = 1;   // 3 x 3 cells (1.5 km) around the car
  }

  // ------------------------------------------------------------ one-time setup
  // map index + street models; retried, because a busy server can refuse a request now and then
  load() {
    if (this.index) return Promise.resolve(true);
    if (this.ready) return this.ready;
    const get = async (url) => {
      for (let i = 0; i < 6; i++) {
        try { const r = await fetch(url, { cache: i ? 'reload' : 'default' }); if (r.ok) return await r.json(); } catch (e) { /* retry */ }
        await new Promise((res) => setTimeout(res, 600 * (i + 1)));
      }
      throw new Error('map unavailable');
    };
    this.ready = Promise.all([get(BASE + 'index.json?v=' + MAP_VER), get(BASE + 'street-models.json?v=' + MAP_VER), loadTerrain(BASE, MAP_VER), loadRules(MAP_VER)])
      .then(([index, models]) => { this.index = index; this.have = new Set(index.cells); this.models = models; return true; })
      .catch(() => { this.ready = null; return false; });
    return this.ready;
  }

  build() {
    if (this.built) return;
    this.built = true;
    const facade = new THREE.TextureLoader().load(BASE + 'facade.png');
    facade.colorSpace = THREE.SRGBColorSpace;
    facade.wrapS = facade.wrapT = THREE.RepeatWrapping;
    facade.anisotropy = 8;
    const styleTex = [['panel', '#e6e0d2'], ['panel', '#d5dadf'], ['brick', '#c98a5f'], ['brick', '#e0c08c'], ['band', '#eceae4'], ['arch', '#eee3cc']]
      .map(([st, c], i) => { const t = facadeTexture(st, c, i + 3); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; });
    this.mats0 = {
      wall: new THREE.MeshLambertMaterial({ map: facade, vertexColors: true }),
      walls: styleTex.map((t) => new THREE.MeshLambertMaterial({ map: t, vertexColors: true })),
      roof: new THREE.MeshLambertMaterial({ vertexColors: true }),
      road: [0, 1, 2].map((k) => new THREE.MeshStandardMaterial({ map: roadTexture(k), roughness: 0.75, envMapIntensity: 0.3, polygonOffset: true, polygonOffsetFactor: -1 - k, polygonOffsetUnits: -1 - k })),
      props: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.2 }),
      lamp: new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }),
      ground: new THREE.MeshLambertMaterial({ map: groundTexture(), color: 0xffffff }),
      walk: new THREE.MeshStandardMaterial({ color: 0xbab6ac, roughness: 0.9, envMapIntensity: 0.25, polygonOffset: true, polygonOffsetFactor: -0.5, polygonOffsetUnits: -0.5 }),
      trunk: windSway(new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true }), 0.5),
      crown: windSway(new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true, map: leafTexture() }), 1),
      crownEver: windSway(new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true, map: leafTexture() }), 1),   // juniper (archa): green all year
    };
    // v2 map: materials shared by every cell (osmbuild.js)
    this.busParts = busStopParts();
    this.mats = { ...makeMaterials(), lamp: this.mats0.lamp, ground: this.mats0.ground, trunk: this.mats0.trunk, crown: this.mats0.crown, crownEver: this.mats0.crownEver };
    this.mats.busSign = new THREE.MeshBasicMaterial({ map: this.busParts.signTexture, side: THREE.DoubleSide });
    this.mats.tin.side = THREE.DoubleSide;
    this.mats.kerb.side = THREE.DoubleSide;
    this.unitBox = new THREE.BoxGeometry(1, 1, 1);
    // seat belt (YHQ 9, 12): K buckles / unbuckles; the badge shows the state, it warns while moving unbuckled
    if (typeof document !== 'undefined' && !document.getElementById('beltBadge')) {
      const b = document.createElement('div'); b.id = 'beltBadge';
      b.style.cssText = 'position:fixed;left:12px;bottom:150px;z-index:30;padding:6px 10px;border-radius:10px;font:700 12px system-ui,sans-serif;color:#fff;background:rgba(20,24,32,.72);pointer-events:auto;cursor:pointer;display:none';
      b.title = 'K';
      b.addEventListener('click', () => this.toggleBelt());
      document.body.appendChild(b);
      window.addEventListener('keydown', (e) => { if (e.code === 'KeyK' && !e.repeat && this.root.visible && e.target.tagName !== 'INPUT') this.toggleBelt(); });
    }
    // street lamp: 8.5 m pole, an arm 1.8 m out over the road (local +x), a flat LED head under its end
    {
      const pole = new THREE.CylinderGeometry(0.07, 0.11, 8.5, 6).translate(0, 4.25, 0);
      const arm = new THREE.CylinderGeometry(0.045, 0.045, 1.9, 5).rotateZ(Math.PI / 2 - 0.12).translate(0.9, 8.55, 0);
      const base = new THREE.CylinderGeometry(0.16, 0.18, 0.6, 6).translate(0, 0.3, 0);
      const g = mergeGeometries([pole.toNonIndexed(), arm.toNonIndexed(), base.toNonIndexed()].map((x) => { x.deleteAttribute('uv'); return x; }));
      const head = new THREE.BoxGeometry(0.75, 0.12, 0.32).translate(1.75, 8.62, 0);
      g.userData.shared = true; head.userData.shared = true;
      this.streetLampGeo = { pole: g, head };
    }
    // balcony: floor slab 0.9 m out from the wall and a 1 m front panel (local +z = out of the wall)
    {
      const slab = new THREE.BoxGeometry(2.6, 0.14, 0.95).translate(0, 0, 0.47).toNonIndexed();
      const front = new THREE.BoxGeometry(2.6, 1.0, 0.07).translate(0, 0.55, 0.92).toNonIndexed();
      this.balconyGeo = mergeGeometries([slab, front].map((x) => { x.deleteAttribute('uv'); return x; }));
      this.balconyGeo.userData.shared = true;
    }
    this.lampGeo = new THREE.SphereGeometry(0.5, 10, 6);
    this.lightOff = LIGHT.off;
    this.labelSprite = labelSprite;
    // one light street-tree shape shared by every cell (chinar-like: two lumps on a pale trunk)
    const lump = (r, x, y, z) => new THREE.IcosahedronGeometry(r, 1).translate(x, y, z);
    this.treeGeo = {
      trunk: new THREE.CylinderGeometry(0.16, 0.24, 4.2, 6).translate(0, 2.1, 0),
      crown: mergeGeometries([lump(2.1, 0, 5.4, 0), lump(1.5, 1.1, 5.0, 0.6), lump(1.4, -0.9, 6.0, -0.5)].map((g) => mergeVertices(g.deleteAttribute('normal').deleteAttribute('uv')))),
    };
    this.treeGeo.crown.computeVertexNormals();
    // plain ground everywhere, satellite tiles near the car
    this.mats.ground.map.repeat.set(2000, 2000);
    // the ground: a 3.2 km patch of the real terrain (25 m grid) around the car, re-centred cell by cell
    const N = 128, SZ = 3200;
    const base = new THREE.Mesh(new THREE.PlaneGeometry(SZ, SZ, N, N).rotateX(-Math.PI / 2), this.mats.ground);
    base.userData.size = SZ;
    base.frustumCulled = false;
    base.receiveShadow = true;
    this.root.add(base);
    this.base = base;
    // terrain / lawn materials: discard the fragments over an open underpass trench
    this.trenchU = { segs: { value: Array.from({ length: 48 }, () => new THREE.Vector4()) }, wid: { value: new Array(48).fill(0) }, count: { value: 0 } };
    const U = this.trenchU;
    const cut = (mat) => {
      const prev = mat.onBeforeCompile;
      mat.onBeforeCompile = (sh, r) => {
        if (prev) prev(sh, r);
        sh.uniforms.uTrSeg = U.segs; sh.uniforms.uTrW = U.wid; sh.uniforms.uTrN = U.count;
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTrW;')
          .replace('#include <project_vertex>', '#include <project_vertex>\nvTrW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTrW; uniform vec4 uTrSeg[48]; uniform float uTrW[48]; uniform int uTrN;')
          .replace('void main() {', `void main() {
  for (int i = 0; i < 48; i++) {
    if (i >= uTrN) break;
    vec2 a = uTrSeg[i].xy, b = uTrSeg[i].zw, p = vTrW.xz, ab = b - a;
    float t = clamp(dot(p - a, ab) / max(dot(ab, ab), 1e-4), 0.0, 1.0);
    if (length(p - a - ab * t) < uTrW[i]) discard;
  }`);
      };
      mat.customProgramCacheKey = () => 'trench-cut';
      mat.needsUpdate = true;
    };
    cut(this.mats.ground);
    for (const m of this.mats.land) cut(m);
    this.groundTiles = new Map();
    this.groundLoader = new THREE.TextureLoader();
    this.sky = daySky(SUN_DIR);
    this.root.add(this.sky);
    this.landmarkSkip = [];
    this.maxAlt = 260;
    // the round minimap is drawn live from the loaded streets
    const el = document.getElementById('minimap');
    this.mmCtx = el ? el.getContext('2d') : null;
    if (el) { el.width = 256; el.height = 256; }
  }


  // landmarks at their real places (positions from OSM, see map/index.json); the footprints under
  // them are left out so the model and the map's own building don't overlap
  placeLandmarks() {
    if (this.landmarksPlaced || !this.index || !this.built) return;
    this.landmarksPlaced = true;
    const BUILD = { tv: LANDMARK_BUILDERS[0], minor: LANDMARK_BUILDERS[1], mustaqillik: LANDMARK_BUILDERS[2], kokaldosh: LANDMARK_BUILDERS[3],
      tcity: LANDMARK_BUILDERS[4], chorsu: LANDMARK_BUILDERS[5], museum: LANDMARK_BUILDERS[6], hotel: LANDMARK_BUILDERS[7], humo: LANDMARK_BUILDERS[8],
      hazrati: hazratiImam, temur_statue: temurStatue, forums: forumsPalace, chimes };
    this.landmarkSkip = [];
    for (const l of (this.index && this.index.landmarks) || []) {
      const make = BUILD[l.id];
      if (!make) continue;
      const obj = make();
      obj.position.set(l.x, groundY(l.x, l.z), l.z);
      obj.rotation.y = l.rot || 0;
      obj.userData.blinkers = [];
      obj.traverse((o) => { if (o.userData && o.userData.blink) obj.userData.blinkers.push(o); });
      this.root.add(obj);
      this.landmarks.push({ obj, id: l.id, name: l.name, x: l.x, z: l.z });
      const r = (obj.userData.width || 30) * 0.75;
      this.landmarkSkip.push({ x: l.x, z: l.z, r2: r * r });
    }
  }

  // ------------------------------------------------------------ enter / exit
  enter(def, opts = {}) {
    this.build();
    this.root.visible = true;
    this.d.world.setVisible(false);
    this.setDay(true);
    const player = this.d.getPlayer();
    player.setInterior(false);
    if (player.setDaylight) player.setDaylight(true);
    document.body.classList.remove('cockpit');
    document.body.classList.add('osm-map');
    // a taxi shift starts in O'rikzor by the bazaar. Free driving: a new player starts at Chorsu, a returning
    // one where they last stopped on a road (or at their home if they chose that), opts.chorsu forces Chorsu
    const pd = profile.get();
    let sp = CHORSU_SPAWN;
    if (opts.taxi && this.index) sp = this.index.taxiSpawn || this.index.spawn;
    else if (!opts.chorsu && pd.homeSpawn && pd.homes.length) { const h = pd.homes.find((x) => x.id === pd.homeSpawn) || pd.homes[0]; if (h && h.spawn) sp = h.spawn; }
    else if (!opts.chorsu && pd.lastPos && Number.isFinite(pd.lastPos.x)) sp = [pd.lastPos.x, pd.lastPos.z, -Math.sin(pd.lastPos.yaw), -Math.cos(pd.lastPos.yaw)];
    // multiplayer city room: everyone starts at Chorsu, one car length and a gap apart in the same lane
    // (slot 0 at the spawn point, slot n 9 m behind slot n-1), so no two players start inside each other
    if (opts.slot) sp = [sp[0] - sp[2] * 9 * opts.slot, sp[1] - sp[3] * 9 * opts.slot, sp[2], sp[3]];
    this.state = {
      x: sp[0], z: sp[1], yaw: Math.atan2(-sp[2], -sp[3]), v: 0, steer: 0, nitro: def.nitro ? 1 : 0, nitroOn: false, dist: 0, latV: 0,
      pitch: 0, pitchV: 0, roll: 0, rollV: 0, bumpCd: 0, spin: 0, def, y: 0, vy: 0, altT: 0, fly: 0, belt: false,
    };
    this.beltNag = 4;
    this.camPos = new THREE.Vector3(sp[0], 3, sp[1] + 8);
    this.camOff = null;
    this.camLook = new THREE.Vector3(sp[0], 1, sp[1]);
    this.d.pt.reset();
    player.group.position.set(this.state.x, 0, this.state.z);
    player.group.rotation.set(0, this.state.yaw, 0);
    for (const c of this.cars) c.mesh.visible = false;
    this.cars.length = 0;
    if (this.skids) this.skids.clear(); else this.skids = new SkidMarks(this.root);
    if (this.people) this.people.clear(); else this.people = new People(this.root, { mobile: this.d.mobile });
    this.people.ground = groundY;
    const mm = document.getElementById('minimap');
    mm.classList.remove('hidden'); mm.classList.add('round');
    this.envTick = 0;
    this.camReset = true;
    this.focus = null;
    this.loadingShown = false;
    this.signalTime = 0;
    this.scene.fog.density = this.fogDensity || 0.0021;   // the map ends ~700 m out (1.2 km on ULTRA): fade it
    this.startedAt = performance.now();
  }

  // every 3 s: if the car is on a road at ground level (not in the air, not on a ramp, not in a crash) this is
  // the place a returning player starts from
  rememberPos(dt) {
    this.posTick = (this.posTick || 0) - dt;
    if (this.posTick > 0) return;
    this.posTick = 3;
    const s = this.state; if (!s || s.y > 0.2 || Math.abs(s.lev || 0) > 0.3 || s.bumpCd > 0) return;
    const r = this.roadHere; if (!r) return;
    const dx = r.bx - r.ax, dz = r.bz - r.az, l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((s.x - r.ax) * dx + (s.z - r.az) * dz) / l2));
    if (Math.hypot(r.ax + dx * t - s.x, r.az + dz * t - s.z) > (r.width || 6) / 2) return;
    profile.setPos(s.x, s.z, s.yaw);
  }

  // fuel: the car you drive from your garage (phone > Garaj) burns fuel by distance (about 7.5 l / 100 km); an
  // empty tank cuts the engine (coast, brake, steer still work). A full 45 l tank lasts about 600 km.
  updateFuel(dt) {
    const s = this.state; if (!s || !s.def) return;
    const pd = profile.get(), v = pd.vehicles.find((x) => x.id === pd.current);
    const model = s.def.uz || (s.def.sedan || /sedan|malibu/i.test(s.def.id || '') ? 'malibu' : null);
    s.noFuel = false;
    if (!v || v.model !== model) return;
    const km = Math.abs(s.v) * dt / 1000;
    const per = { spark: 0.065, nexia: 0.075, damas: 0.07, cobalt: 0.075, gentra: 0.08, malibu: 0.09 }[model] || 0.075;
    v.fuel = Math.max(0, v.fuel - km * per * 100 / 100 * 1);
    if (km > 0) profile.dirty = true;
    s.noFuel = v.fuel <= 0;
    this.fuelWarn = (this.fuelWarn || 0) - dt;
    if (v.fuel < 5 && this.fuelWarn <= 0) { this.fuelWarn = 30; this.d.ui.popup(v.fuel <= 0 ? "YOQILG'I TUGADI — telefon > Yoqilg'i" : "YOQILG'I KAM: " + v.fuel.toFixed(1) + ' l', true); }
  }

  // stuck somewhere: back to Chorsu (pause menu, or the phone)
  async recover() {
    const [x, z, dx, dz] = CHORSU_SPAWN;
    if (this.d.teleport) await this.d.teleport(x, z, Math.atan2(-dx, -dz));
    else { Object.assign(this.state, { x, z, yaw: Math.atan2(-dx, -dz), v: 0, latV: 0, r: 0 }); this.focus = null; }
    this.state.gy = undefined; this.state.y = 0; this.state.vy = 0;
    profile.setPos(x, z, Math.atan2(-dx, -dz)); profile.save('recover');
    this.d.ui.popup('CHORSU');
  }

  // turn signals (Z / X or the touch arrows): blink on the car and the HUD with a ticking relay; cancelled by
  // pressing the same side again or by itself once the car has turned more than ~60 degrees and straightened up
  setSignal(side) {
    this.playerSignal = this.playerSignal === side ? 0 : side;
    this.sigYaw0 = this.state ? this.state.yaw : 0; this.sigTurned = false;
    const p = this.d.getPlayer();
    if (p && !p.setIndicator) addIndicators({ mesh: p.group, get setIndicator() { return p.setIndicator; }, set setIndicator(f) { p.setIndicator = f; } });
  }

  updatePlayerSignal(dt) {
    const side = this.playerSignal || 0, s = this.state, p = this.d.getPlayer();
    const on = side !== 0 && Math.floor(this.d.time() * 2.6) % 2 === 0;
    if (side && s) {
      let dy = s.yaw - this.sigYaw0; while (dy > Math.PI) dy -= 2 * Math.PI; while (dy < -Math.PI) dy += 2 * Math.PI;
      if (Math.abs(dy) > 1.05) this.sigTurned = true;
      if (this.sigTurned && Math.abs(s.r || 0) < 0.05) this.playerSignal = 0;
      if (on !== this.sigOnWas && this.d.audio && this.d.audio.ctx) { this.sigOnWas = on; this.tick(); }
    }
    if (p && p.setIndicator) p.setIndicator(this.playerSignal || 0, on);
    if (this.controlsUI) this.controlsUI.showSignal(this.playerSignal || 0, on);
  }

  tick() {
    const ctx = this.d.audio.ctx, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'square'; o.frequency.value = 1900; g.gain.value = 0.03; g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.03);
    o.connect(g); g.connect(this.d.audio.master || ctx.destination); o.start(); o.stop(ctx.currentTime + 0.04);
  }

  toggleLights() {
    this.lightsMode = this.lightsMode === 'auto' || !this.lightsMode ? 'on' : this.lightsMode === 'on' ? 'off' : 'auto';
    this.d.ui.popup(this.lightsMode === 'on' ? 'FARALAR YONIQ' : this.lightsMode === 'off' ? "FARALAR O'CHIQ" : 'FARALAR: AVTO');
    if (this.controlsUI) this.controlsUI.showLights(this.lightsMode);
  }

  toggleBelt() {
    if (!this.state) return;
    this.state.belt = !this.state.belt;
    this.d.ui.popup(this.state.belt ? 'KAMAR TAQILDI' : 'KAMAR YECHILDI', !this.state.belt);
    this.updateBelt(0, true);
  }

  updateBelt(dt, force = false) {
    const b = document.getElementById('beltBadge'), s = this.state; if (!b || !s) return;
    const moving = Math.abs(s.v) > 3;
    b.style.display = this.hudOff ? 'none' : 'block';
    const warn = !s.belt && moving && Math.floor(this.d.time() * 2) % 2 === 0;
    const html = s.belt ? '🔒 ' + t('KAMAR TAQILGAN') : '⚠ ' + t('KAMAR TAQILMAGAN (K)');
    if (force || b.dataset.h !== html + warn) { b.dataset.h = html + warn; b.innerHTML = '<span class="bt">' + html + '</span>' + beltIcon(); b.title = html.replace(/^\S+ /, ''); b.style.background = s.belt ? 'rgba(30,120,70,.8)' : warn ? 'rgba(200,40,40,.9)' : 'rgba(120,40,40,.75)'; }
    // a reminder every 8 s while driving unbuckled (no camera with a verified seat-belt function exists in the data: no fine)
    this.beltNag = (this.beltNag || 0) - dt;
    if (!s.belt && moving && this.beltNag <= 0) { this.beltNag = 8; this.d.ui.popup('XAVFSIZLIK KAMARINI TAQING — K', true); }
  }

  exit() {
    const bb = typeof document !== 'undefined' && document.getElementById('beltBadge'); if (bb) bb.style.display = 'none';
    setTrafficNight(0);
    SUN_DIR.set(-0.5, 0.78, 0.38).normalize();          // the other modes keep their own afternoon sun
    for (const l of this.d.lampLights || []) l.intensity = 0;
    if (this.rainFx) { this.rainFx.visible = false; if (this.splashFx) this.splashFx.visible = false; }
    super.exit();
    document.body.classList.remove('osm-map');
  }

  // graphics preset: view distance (cells round the car) and tree density; cells built from now on use it,
  // a longer view also thins the fog so the extra kilometre shows
  setDetail({ radius = 1, trees = 1, pbr = false, lod = 0 } = {}) {
    const changed = radius !== this.radius;
    // building LOD distance (m from the car to the nearest edge of a cell); phones never draw full facades
    // farther than 260 m. 0 = always full detail.
    this.lodDist = this.d.mobile ? Math.min(lod || 260, 260) : lod;
    const treesChanged = (this.treeScale !== undefined && trees !== this.treeScale) || (this.pbr !== undefined && pbr !== this.pbr);
    this.radius = radius; this.treeScale = trees; this.pbr = pbr;
    // fewer / more trees: the loaded cells are built again (they come from the browser cache)
    if (treesChanged && this.cells) for (const [k, cell] of [...this.cells]) this.unloadCell(k, cell);
    this.fogDensity = radius >= 2 ? 0.0012 : 0.0021;
    if (this.state && this.root.visible) this.scene.fog.density = this.fogDensity;
    if (changed) this.focus = null;
  }

  // ------------------------------------------------------------ streaming
  key(cx, cz) { return `${cx}_${cz}`; }

  updateCells() {
    const s = this.state;
    if (!this.have) { this.load(); return; }
    this.placeLandmarks();
    const cx = Math.floor(s.x / CELL), cz = Math.floor(s.z / CELL);
    const f = `${cx}_${cz}`;
    if (f !== this.focus) {
      this.focus = f;
      const R = this.radius;
      for (const [k, cell] of this.cells) {
        const [x, z] = k.split('_').map(Number);
        if (Math.abs(x - cx) > R + 1 || Math.abs(z - cz) > R + 1) this.unloadCell(k, cell);
      }
      const want = [];
      for (let dx = -R; dx <= R; dx++) for (let dz = -R; dz <= R; dz++) want.push([cx + dx, cz + dz, dx * dx + dz * dz]);
      want.sort((a, b) => a[2] - b[2]);
      for (const [x, z] of want) {
        const k = this.key(x, z);
        if (this.cells.has(k) || this.pending.has(k)) continue;
        if (!this.have || !this.have.has(k)) { this.cells.set(k, null); continue; }
        this.pending.set(k, 'loading');
        const tryLoad = (attempt) => fetch(`${BASE}cells/${k}.json?v=${MAP_VER}`, { cache: attempt ? 'reload' : 'default' })
          .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
          .then((data) => { this.gotData = true; if (this.pending.get(k) === 'loading') this.pending.set(k, data); })
          .catch(() => {
            if (attempt < 5 && this.pending.get(k) === 'loading') setTimeout(() => tryLoad(attempt + 1), 700 * (attempt + 1));
            else { this.pending.delete(k); this.focus = null; }        // try again on the next pass
          });
        tryLoad(0);
      }
      this.updateGround(cx, cz);
      this.updateTerrainPatch(cx, cz);
      this.trenchDirty = true;
      this.detailDirty = true;
    }
    // build at most one finished download per frame (nearest first)
    let best = null, bd = Infinity;
    for (const [k, data] of this.pending) {
      if (data === 'loading') continue;
      const [x, z] = k.split('_').map(Number);
      const d2 = (x - cx) ** 2 + (z - cz) ** 2;
      if (d2 < bd) { bd = d2; best = k; }
    }
    if (best) { const data = this.pending.get(best); this.pending.delete(best); this.buildCell(best, data); this.trenchDirty = true; }
    // at the start (nothing to drive on yet) build every downloaded cell at once instead of one per frame
    if (!this.everLoaded) for (const [k2, data] of [...this.pending]) if (data !== 'loading') { this.pending.delete(k2); this.buildCell(k2, data); this.trenchDirty = true; }
    if (this.trenchDirty) { this.trenchDirty = false; this.updateTrenchMask(); }
    // level of detail: balconies, lamp posts and other small detail only in the cells round the car
    // (on ULTRA the outer ring of cells shows the buildings and streets without them)
    if (this.detailDirty || best) {
      this.detailDirty = false;
      for (const [k2, cell] of this.cells) {
        if (!cell) continue;
        const [x, z] = k2.split('_').map(Number), near = Math.max(Math.abs(x - cx), Math.abs(z - cz)) <= 1;
        if (cell.detailNear === near) continue;
        cell.detailNear = near;
        for (const o of cell.group.children) if (o.userData.detail) o.visible = near;
      }
    }
    this.updateLod();
  }

  // building level of detail: cells whose nearest edge is farther than lodDist from the car show the one-mesh
  // version of their buildings (hysteresis of 25 m so a cell does not flicker on the border)
  updateLod() {
    const s = this.state, D = this.lodDist || 0;
    let n = 0;
    for (const [k, cell] of this.cells) {
      if (!cell || !cell.lodMesh) continue;
      const [x, z] = k.split('_').map(Number);
      const dx = Math.max(x * CELL - s.x, 0, s.x - (x + 1) * CELL), dz = Math.max(z * CELL - s.z, 0, s.z - (z + 1) * CELL);
      const d = Math.hypot(dx, dz);
      const far = D > 0 && (cell.lodFar ? d > D - 25 : d > D + 25);
      if (far) n++;
      if (far === !!cell.lodFar) continue;
      cell.lodFar = far;
      for (const o of cell.group.children) if (o.userData.lod) o.visible = (o.userData.lod === 'lo') === far;
    }
    this.lodCells = n;
  }

  // move the terrain patch under the car and give its vertices the real ground heights
  updateTerrainPatch(cx, cz) {
    const base = this.base; if (!base) return;
    const ox = (cx + 0.5) * CELL, oz = (cz + 0.5) * CELL;
    base.position.set(ox, -0.06, oz);
    const pos = base.geometry.attributes.position, uv = base.geometry.attributes.uv, SZ = base.userData.size;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      pos.setY(i, groundY(ox + x, oz + z));
      uv.setXY(i, (ox + x) / 40, -(oz + z) / 40);     // the yard texture tiles every 40 m in world space
    }
    void SZ;
    pos.needsUpdate = true; uv.needsUpdate = true;
    base.geometry.computeVertexNormals();
    base.geometry.computeBoundingSphere();
  }

  // ground height under a point (real terrain)
  gy(x, z) { return groundY(x, z); }
  gslope(x, z) { return groundSlope(x, z); }

  // The road surface a car at height yRef is on at (x, z): the ground, or a bridge deck / ramp / underpass
  // over or under it (OSM layers, map/cells 'yo'). Of all the surfaces there, the one nearest the car's own
  // height wins (roads slightly preferred over bare ground), so a car under a bridge stays on the road below,
  // one on the deck stays on the deck, and one driving down into an underpass follows the ramp.
  surface(x, z, yRef) {
    const g = groundY(x, z);
    // no height to go by (just placed here): the road piece nearest the ground level, the ground otherwise
    const fresh = yRef === undefined;
    let best = g, bestOff = 0, bd = fresh ? Infinity : Math.abs(g - yRef);
    if (fresh) yRef = g;
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
    for (let ddx = -1; ddx <= 1; ddx++) for (let ddz = -1; ddz <= 1; ddz++) {
      const cell = this.cells.get(this.key(cx + ddx, cz + ddz));
      if (!cell || !cell.levelSegs) continue;
      for (const sg of cell.levelSegs) {
        const t = ((x - sg.ax) * sg.dx + (z - sg.az) * sg.dz);
        if (t < -1 || t > sg.len + 1) continue;
        const lat = Math.abs((x - sg.ax) * -sg.dz + (z - sg.az) * sg.dx);
        if (lat > sg.hw + 0.8) continue;
        const off = sg.oa + (sg.ob - sg.oa) * Math.max(0, Math.min(1, t / sg.len));
        const y = g + off, d = Math.abs(y - yRef) - 0.3;
        if (d < bd) { bd = d; best = y; bestOff = off; }
      }
    }
    if (fresh && bd === Infinity) return { y: g, off: 0 };
    return { y: best, off: bestOff };
  }

  // open underpass trenches near the camera: the terrain and lawns over them are cut away (shader mask)
  updateTrenchMask() {
    const u = this.trenchU; if (!u) return;
    const s = this.state, list = [];
    for (const cell of this.cells.values()) if (cell && cell.sunk) for (const t of cell.sunk) list.push(t);
    list.sort((a, b) => ((a[0] - s.x) ** 2 + (a[1] - s.z) ** 2) - ((b[0] - s.x) ** 2 + (b[1] - s.z) ** 2));
    const n = Math.min(list.length, 48);
    for (let i = 0; i < 48; i++) {
      const t = list[i];
      if (i < n) { u.segs.value[i].set(t[0], t[1], t[2], t[3]); u.wid.value[i] = t[4]; } else { u.segs.value[i].set(0, 0, 0, 0); u.wid.value[i] = 0; }
    }
    u.count.value = n;
  }

  updateGround(cx, cz) {
    const g = this.index && this.index.ground;
    if (!g) return;
    const tx = Math.floor((cx * CELL - g.x0) / g.tile), tz = Math.floor((cz * CELL - g.z0) / g.tile);
    const keep = new Set();
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      const x = tx + dx, z = tz + dz;
      if (x < 0 || z < 0 || x * g.tile >= g.w || z * g.tile >= g.h) continue;
      const k = `${x}_${z}`;
      keep.add(k);
      if (this.groundTiles.has(k)) continue;
      const tex = this.groundLoader.load(`${BASE}ground/${k}.jpg`);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 8;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(g.tile, g.tile).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: tex, color: 0xc4d9a8 }));
      m.position.set(g.x0 + (x + 0.5) * g.tile, -0.05, g.z0 + (z + 0.5) * g.tile);
      m.receiveShadow = true;
      this.root.add(m);
      this.groundTiles.set(k, m);
    }
    for (const [k, m] of this.groundTiles) {
      if (keep.has(k)) continue;
      this.root.remove(m); m.geometry.dispose(); m.material.map.dispose(); m.material.dispose();
      this.groundTiles.delete(k);
    }
  }

  unloadCell(k, cell) {
    this.cells.delete(k);
    this.pending.delete(k);
    if (!cell) return;
    this.root.remove(cell.group);
    cell.group.traverse((o) => {
      if (o.geometry && !o.geometry.userData.shared && o.geometry !== this.treeGeo.trunk && o.geometry !== this.treeGeo.crown && o.geometry !== this.lampGeo) o.geometry.dispose();
      if (o.isSprite) { o.material.map.dispose(); o.material.dispose(); }
    });
    if (cell.lampMesh) cell.lampMesh.dispose();
    if (cell.signMat) { cell.signMat.map.dispose(); cell.signMat.dispose(); }
    for (const r of cell.roads) for (const end of [0, 1]) {
      const list = this.nodes.get(r.keys[end]);
      if (!list) continue;
      const i = list.findIndex((e) => e.seg === r);
      if (i >= 0) list.splice(i, 1);
      if (!list.length) this.nodes.delete(r.keys[end]);
    }
    this.signalList = this.signalList.filter((sg) => sg.cell !== k);
  }

  buildCell(k, data) {
    this.cellsBuilt = (this.cellsBuilt || 0) + 1; // counter for the dev benchmark (spike attribution)
    if (!Array.isArray(data)) {
      const cell = buildCell(this, k, data);
      this.root.add(cell.group);
      // a built cell never moves (only visibility changes: LOD, detail, seasons): compute its matrices once and
      // skip it in the per-render scene matrix update (before: thousands of static objects every render)
      cell.group.updateMatrixWorld(true);
      cell.group.traverse((o) => { o.matrixAutoUpdate = false; o.matrixWorldAutoUpdate = false; });
      cell.group.matrixWorldAutoUpdate = false;
      this.cells.set(k, cell);
      return;
    }
    const [buildings, small, collector, main, objects = []] = data;
    const group = new THREE.Group();
    const cell = { group, buildings: [], buckets: new Map(), roads: [], objects: [], lampMesh: null };
    // ---- buildings: walls in one of several facade looks, flat roofs
    const W = [{ p: [], u: [], c: [] }];
    for (let i = 0; i < this.mats.walls.length; i++) W.push({ p: [], u: [], c: [] });
    const rp = [], rc = [];
    const col = new THREE.Color(), rcol = new THREE.Color();
    for (const b of buildings) {
      const h = Math.max(3, b[0]), c = b[1];
      const n = c.length / 2;
      if (n < 3) continue;
      const xs = [], zs = [];
      for (let i = 0; i < n; i++) { xs.push(c[i * 2]); zs.push(c[i * 2 + 1]); }
      let cxm = 0, czm = 0;
      for (let i = 0; i < n; i++) { cxm += xs[i]; czm += zs[i]; }
      cxm /= n; czm /= n;
      const hv = hashStr(Math.round(xs[0]), Math.round(zs[0]));
      // houses get brick / arched looks, blocks and towers panel or ribbon windows
      const look = h <= 10 ? [3, 4, 6, 0][Math.floor(hv * 4)] : h <= 30 ? [1, 2, 0, 5][Math.floor(hv * 4)] : [2, 5, 1][Math.floor(hv * 3)];
      const sink = W[look];
      const textured = look > 0;
      if (textured) col.setRGB(0.92 + hv * 0.1, 0.92 + hv * 0.1, 0.92 + hv * 0.1);
      else col.set(b[2] || WALLS[Math.floor(hv * WALLS.length)]);
      if (b[2] && textured) col.set(b[2]).lerp(new THREE.Color(1, 1, 1), 0.55);
      rcol.set(b[3] || ROOFS[Math.floor(((hv * 7.3) % 1) * ROOFS.length)]);
      // wall orientation: outward normal must point away from the centre
      let side = 0;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n, dx = xs[j] - xs[i], dz = zs[j] - zs[i];
        side += -dz * ((xs[i] + xs[j]) / 2 - cxm) + dx * ((zs[i] + zs[j]) / 2 - czm);
      }
      const flip = side < 0;
      let run = 0;
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        const ax = xs[i], az = zs[i], bx = xs[j], bz = zs[j];
        const len = Math.hypot(bx - ax, bz - az);
        const u0 = textured ? run / 18 : run / 12, u1 = textured ? (run + len) / 18 : (run + len) / 12, v = textured ? h / 36 : h / 6;
        run += len;
        const A = [ax, 0, az], Bv = [bx, 0, bz], B1 = [bx, h, bz], A1 = [ax, h, az];
        const quad = flip ? [[A, u0, v], [B1, u1, 0], [Bv, u1, v], [A, u0, v], [A1, u0, 0], [B1, u1, 0]]
          : [[A, u0, v], [Bv, u1, v], [B1, u1, 0], [A, u0, v], [B1, u1, 0], [A1, u0, 0]];
        for (const [p, uu, vv] of quad) { sink.p.push(...p); sink.u.push(uu, vv); sink.c.push(col.r, col.g, col.b); }
        minX = Math.min(minX, ax); maxX = Math.max(maxX, ax); minZ = Math.min(minZ, az); maxZ = Math.max(maxZ, az);
      }
      const contour = xs.map((x, i) => new THREE.Vector2(x, zs[i]));
      const tris = THREE.ShapeUtils.triangulateShape(contour, []);
      for (const [a, b2, c2] of tris) {
        const P = [contour[a], contour[b2], contour[c2]];
        // roof faces up: (q - p) x (r - p) must have +y
        const ny = (P[1].y - P[0].y) * (P[2].x - P[0].x) - (P[1].x - P[0].x) * (P[2].y - P[0].y);
        const order = ny >= 0 ? [0, 1, 2] : [0, 2, 1];
        for (const o of order) { rp.push(P[o].x, h, P[o].y); rc.push(rcol.r * 0.9, rcol.g * 0.9, rcol.b * 0.9); }
      }
      const rec = { h, xs, zs, minX, maxX, minZ, maxZ };
      cell.buildings.push(rec);
      // collision buckets (every edge in every bucket its bounding box touches)
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        const e = [xs[i], zs[i], xs[j], zs[j], rec];
        const bx0 = Math.floor(Math.min(xs[i], xs[j]) / BUCKET), bx1 = Math.floor(Math.max(xs[i], xs[j]) / BUCKET);
        const bz0 = Math.floor(Math.min(zs[i], zs[j]) / BUCKET), bz1 = Math.floor(Math.max(zs[i], zs[j]) / BUCKET);
        for (let x = bx0; x <= bx1; x++) for (let z = bz0; z <= bz1; z++) {
          const bk = x * 100003 + z;
          let list = cell.buckets.get(bk);
          if (!list) cell.buckets.set(bk, (list = { edges: [], blds: new Set() }));
          list.edges.push(e); list.blds.add(rec);
        }
      }
      // fill interior buckets for height checks (flying over roofs)
      for (let x = Math.floor(minX / BUCKET); x <= Math.floor(maxX / BUCKET); x++) for (let z = Math.floor(minZ / BUCKET); z <= Math.floor(maxZ / BUCKET); z++) {
        const bk = x * 100003 + z;
        let list = cell.buckets.get(bk);
        if (!list) cell.buckets.set(bk, (list = { edges: [], blds: new Set() }));
        list.blds.add(rec);
      }
    }
    W.forEach((w, i) => {
      if (!w.p.length) return;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(w.p, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(w.u, 2));
      g.setAttribute('color', new THREE.Float32BufferAttribute(w.c, 3));
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, i === 0 ? this.mats.wall : this.mats.walls[i - 1]);
      m.receiveShadow = true;           // (buildings don't cast: far cheaper, trees still do)
      group.add(m);
    });
    if (rp.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(rc, 3));
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, this.mats.roof);
      m.receiveShadow = true;
      group.add(m);
    }
    // ---- roads: one strip per segment + round joints so corners have no gaps
    const walkP = [];
    for (const [kind, segs] of [[1, collector], [2, main]]) {
      const w = ROAD_W[kind] / 2 + WALK;
      for (const [ax, az, bx, bz] of segs) {
        const len = Math.hypot(bx - ax, bz - az);
        if (len < 0.01) continue;
        const nx = -(bz - az) / len * w, nz = (bx - ax) / len * w;
        walkP.push(ax + nx, 0.015, az + nz, bx + nx, 0.015, bz + nz, bx - nx, 0.015, bz - nz, ax + nx, 0.015, az + nz, bx - nx, 0.015, bz - nz, ax - nx, 0.015, az - nz);
        for (const [x, z] of [[ax, az], [bx, bz]]) for (let i = 0; i < 8; i++) {
          const a0 = (i / 8) * Math.PI * 2, a1 = ((i + 1) / 8) * Math.PI * 2;
          walkP.push(x, 0.015, z, x + Math.cos(a0) * w, 0.015, z + Math.sin(a0) * w, x + Math.cos(a1) * w, 0.015, z + Math.sin(a1) * w);
        }
      }
    }
    if (walkP.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(walkP, 3));
      const a = g.attributes.position.array;
      for (let i = 0; i < a.length; i += 9) {
        const ny = (a[i + 5] - a[i + 2]) * (a[i + 6] - a[i]) - (a[i + 3] - a[i]) * (a[i + 8] - a[i + 2]);
        if (ny < 0) for (let k2 = 0; k2 < 3; k2++) { const t = a[i + 3 + k2]; a[i + 3 + k2] = a[i + 6 + k2]; a[i + 6 + k2] = t; }
      }
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, this.mats.walk);
      m.receiveShadow = true;
      group.add(m);
    }
    [small, collector, main].forEach((segs, kind) => {
      if (!segs.length) return;
      const w = ROAD_W[kind] / 2, y = ROAD_Y[kind];
      const p = [], uv = [];
      const disc = (x, z) => {
        const N = 8;
        for (let i = 0; i < N; i++) {
          const a0 = (i / N) * Math.PI * 2, a1 = ((i + 1) / N) * Math.PI * 2;
          p.push(x, y, z, x + Math.cos(a1) * w, y, z + Math.sin(a1) * w, x + Math.cos(a0) * w, y, z + Math.sin(a0) * w);
          uv.push(0.1, 0.5, 0.1, 0.5, 0.1, 0.5);
        }
      };
      for (const [ax, az, bx, bz] of segs) {
        const len = Math.hypot(bx - ax, bz - az);
        if (len < 0.01) continue;
        const nx = -(bz - az) / len * w, nz = (bx - ax) / len * w;
        const v1 = len / 8;
        // two triangles, facing up
        p.push(ax + nx, y, az + nz, bx + nx, y, bz + nz, bx - nx, y, bz - nz, ax + nx, y, az + nz, bx - nx, y, bz - nz, ax - nx, y, az - nz);
        uv.push(1, 0, 1, v1, 0, v1, 1, 0, 0, v1, 0, 0);
        disc(ax, az); disc(bx, bz);
        if (kind >= 1) {
          const seg = { ax, az, bx, bz, len, kind, keys: [`${Math.round(ax)},${Math.round(az)}`, `${Math.round(bx)},${Math.round(bz)}`] };
          cell.roads.push(seg);
          for (const end of [0, 1]) {
            let list = this.nodes.get(seg.keys[end]);
            if (!list) this.nodes.set(seg.keys[end], (list = []));
            list.push({ seg, end });
          }
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      // fix winding so every triangle faces up
      const a = g.attributes.position.array;
      for (let i = 0; i < a.length; i += 9) {
        const ny = (a[i + 5] - a[i + 2]) * (a[i + 6] - a[i]) - (a[i + 3] - a[i]) * (a[i + 8] - a[i + 2]);
        if (ny < 0) for (let k2 = 0; k2 < 3; k2++) { const t = a[i + 3 + k2]; a[i + 3 + k2] = a[i + 6 + k2]; a[i + 6 + k2] = t; }
      }
      const uva = g.attributes.uv.array;
      void uva;
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, this.mats.road[kind]);
      m.receiveShadow = true;
      group.add(m);
      cell.segs = cell.segs || [];
      cell.segs.push([kind, segs]);
    });
    // ---- plane trees along the collector and main roads (Tashkent's streets are lined with them)
    const treePts = [];
    const inBuilding = (x, z) => {
      const b = cell.buckets.get(Math.floor(x / BUCKET) * 100003 + Math.floor(z / BUCKET));
      if (!b) return false;
      for (const r2 of b.blds) {
        if (x < r2.minX - 2 || x > r2.maxX + 2 || z < r2.minZ - 2 || z > r2.maxZ + 2) continue;
        return true;
      }
      return false;
    };
    for (const [kind, segs] of [[1, collector], [2, main]]) {
      const off = ROAD_W[kind] / 2 + WALK - 0.9;
      for (const [ax, az, bx, bz] of segs) {
        const len = Math.hypot(bx - ax, bz - az);
        if (len < 14) continue;
        const dx = (bx - ax) / len, dz = (bz - az) / len;
        for (let t = 7; t < len - 7; t += 12 + hashStr(Math.round(ax + t), Math.round(az)) * 6) {
          for (const sd of [-1, 1]) {
            const x = ax + dx * t - dz * off * sd, z = az + dz * t + dx * off * sd;
            if (!inBuilding(x, z)) treePts.push([x, z]);
          }
        }
      }
    }
    if (treePts.length) {
      const pts = treePts.filter((_, i) => i % 2 === 0 || !this.d.mobile).slice(0, this.d.mobile ? 70 : 150);
      const trunk = new THREE.InstancedMesh(this.treeGeo.trunk, this.mats.trunk, pts.length);
      const crown = new THREE.InstancedMesh(this.treeGeo.crown, this.mats.crown, pts.length);
      const tm = new THREE.Matrix4(), tq = new THREE.Quaternion(), tc = new THREE.Color(), yAxis = new THREE.Vector3(0, 1, 0);
      pts.forEach(([x, z], i) => {
        const hv = hashStr(Math.round(x * 3), Math.round(z * 3)), sc = 0.8 + hv * 0.55;
        tm.compose(new THREE.Vector3(x, 0, z), tq.setFromAxisAngle(yAxis, hv * 6.28), new THREE.Vector3(sc, sc * (0.9 + hv * 0.25), sc));
        trunk.setMatrixAt(i, tm); crown.setMatrixAt(i, tm);
        tc.setHSL(0.22 + hv * 0.08, 0.42, 0.28 + hv * 0.1);
        crown.setColorAt(i, tc);
      });
      trunk.castShadow = crown.castShadow = true;
      group.add(trunk, crown);
      cell.trees = [trunk, crown];
    }

    // ---- street objects: signals, bus stops, metro stations and entrances
    const pp = [], pc = [], lampPos = [];
    const box = new THREE.BoxGeometry(1, 1, 1), sph = new THREE.SphereGeometry(0.5, 10, 6);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), c3 = new THREE.Color();
    for (const o of objects) {
      const [type, name] = o;
      const parts = this.models[type];
      if (!parts) continue;
      // stand on the kerb, facing the nearest road so signs read from the street
      const { x, z, rot } = this.faceRoad(o[2], o[3], [small, collector, main]);
      for (const part of parts) {
        const [shape, px, py, pz, sx, sy, sz, color] = part;
        if (type === 'signal' && shape === 'sphere') { lampPos.push([x, z, rot, px, py, pz, color]); continue; }
        const g = shape === 'sphere' ? sph : box;
        m4.compose(new THREE.Vector3(px, py, pz).applyAxisAngle(up, rot).add(new THREE.Vector3(x, 0.02, z)), q.setFromAxisAngle(up, rot), new THREE.Vector3(sx, sy, sz));
        const pos = g.attributes.position, idx = g.index.array;
        c3.set(color);
        for (let i = 0; i < idx.length; i++) {
          const v = new THREE.Vector3().fromBufferAttribute(pos, idx[i]).applyMatrix4(m4);
          pp.push(v.x, v.y, v.z); pc.push(c3.r, c3.g, c3.b);
        }
      }
      if (type === 'signal') { this.signalList.push({ x, z, cell: k, phase: hashStr(Math.round(x), Math.round(z)) * 32 }); }
      else {
        const s = labelSprite(LABELS[type] + (name ? ` · ${name}` : ''), type === 'bus' ? '#1f5f9a' : '#1d6b5a');
        s.position.set(x, 3.4, z);
        s.visible = false;
        group.add(s);
        cell.objects.push({ type, name, x, z, sprite: s });
      }
    }
    if (pp.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pp, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(pc, 3));
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, this.mats.props);
      m.castShadow = true;
      group.add(m);
    }
    if (lampPos.length) {
      const lamps = new THREE.InstancedMesh(sph, this.mats.lamp, lampPos.length);
      lampPos.forEach(([x, z, rot, px, py, pz], i) => {
        m4.compose(new THREE.Vector3(px, py, pz).applyAxisAngle(up, rot).add(new THREE.Vector3(x, 0.02, z)), q.setFromAxisAngle(up, rot), new THREE.Vector3(0.19, 0.19, 0.12));
        lamps.setMatrixAt(i, m4);
        lamps.setColorAt(i, LIGHT.off);
      });
      cell.lampMesh = lamps;
      cell.lampInfo = lampPos.map((l) => ({ x: l[0], z: l[1], color: l[6] }));
      group.add(lamps);
    }
    box.dispose();
    this.root.add(group);
    this.cells.set(k, cell);
  }

  // direction (yaw) that makes a street object face the closest road
  // where a street object stands (moved off the carriageway onto the kerb) and which way it faces
  faceRoad(x, z, kinds) {
    let best = Infinity, near = null;
    kinds.forEach((segs, kind) => {
      for (const [ax, az, bx, bz] of segs) {
        const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
        const px = ax + dx * t, pz = az + dz * t, d = (px - x) ** 2 + (pz - z) ** 2;
        if (d < best) { best = d; near = { px, pz, kind, dx, dz, l: Math.sqrt(l2) }; }
      }
    });
    if (!near) return { x, z, rot: 0 };
    const edge = ROAD_W[near.kind] / 2 + (near.kind ? WALK * 0.55 : 1.2);
    let ox = x - near.px, oz = z - near.pz, d = Math.hypot(ox, oz);
    if (d < 0.5) { ox = -near.dz / near.l; oz = near.dx / near.l; d = 1; }      // on the centre line: pick the right side
    const nx = ox / d, nz = oz / d;
    const fx = d < edge ? near.px + nx * edge : x, fz = d < edge ? near.pz + nz * edge : z;
    return { x: fx, z: fz, rot: Math.atan2(-nx, -nz) + Math.PI };
  }

  // ------------------------------------------------------------ world queries
  nearbyBuckets(x, z) {
    const out = [];
    const bx = Math.floor(x / BUCKET), bz = Math.floor(z / BUCKET);
    const ck = this.key(Math.floor(x / CELL), Math.floor(z / CELL));
    const cells = [this.cells.get(ck)];
    // buildings are filed under the cell of their centre: look in the neighbours too
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) if (dx || dz) cells.push(this.cells.get(this.key(cx + dx, cz + dz)));
    for (const cell of cells) {
      if (!cell) continue;
      for (let ix = bx - 1; ix <= bx + 1; ix++) for (let iz = bz - 1; iz <= bz + 1; iz++) {
        const b = cell.buckets.get(ix * 100003 + iz);
        if (b) out.push(b);
      }
    }
    return out;
  }

  // height of the building at (x, z) above the ground there (0: none)
  heightAt(x, z) {
    let h = 0;
    const g = groundY(x, z);
    for (const b of this.nearbyBuckets(x, z)) for (const r of b.blds) {
      const rh = r.h + (r.y0 ?? g) - g;
      if (rh <= h || x < r.minX || x > r.maxX || z < r.minZ || z > r.maxZ) continue;
      let inside = false;
      for (let i = 0, j = r.xs.length - 1; i < r.xs.length; j = i++) {
        if ((r.zs[i] > z) !== (r.zs[j] > z) && x < ((r.xs[j] - r.xs[i]) * (z - r.zs[i])) / (r.zs[j] - r.zs[i]) + r.xs[i]) inside = !inside;
      }
      if (inside) h = rh;
    }
    return h;
  }

  cameraBlocked(cp) { const h = this.heightAt(cp.x, cp.z); return h > 0 && h + groundY(cp.x, cp.z) > cp.y; }

  // true when a car could drive straight from (x0, z0) to (x1, z1) without crossing a building or wall
  // (the loaded cells only; used to pick a street the car can actually get to)
  clearLine(x0, z0, x1, z1) {
    const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.ceil(L / 8)), seen = new Set();
    const ddx = x1 - x0, ddz = z1 - z0;
    for (let i = 0; i <= n; i++) {
      for (const b of this.nearbyBuckets(x0 + ddx * i / n, z0 + ddz * i / n)) for (const e of b.edges) {
        if (seen.has(e)) continue; seen.add(e);
        const [ax, az, bx, bz] = e, ex = bx - ax, ez = bz - az;
        const den = ddx * ez - ddz * ex; if (Math.abs(den) < 1e-9) continue;
        const t = ((ax - x0) * ez - (az - z0) * ex) / den, u = ((ax - x0) * ddz - (az - z0) * ddx) / den;
        if (t > 0.02 && t < 0.98 && u >= 0 && u <= 1) return false;
      }
    }
    return true;
  }

  // ------------------------------------------------------------ crash damage (Settings: SHIKASTLANISH)
  // Each hit adds damage to the side of the car it came from (front / rear / left / right) in proportion to the
  // impact speed above a gentle nudge. Front hits damage the engine: less power and top speed, smoke, and at
  // 100 % the car will not drive. A damaged side pulls the steering. The body is dented where it was hit.
  // R (or the repair button) when stopped: the tow / repair service fixes the car (a taxi pays for it).
  takeDamage(x, z, strength, what) {
    const s = this.state, d = this.d;
    if (d.damageOn && !d.damageOn()) return;
    const amt = Math.max(0, strength - 2.2) * (what === 'car' ? 2.2 : 3);
    if (amt <= 0) return;
    const D = s.dmg || (s.dmg = { front: 0, rear: 0, left: 0, right: 0, engine: 0 });
    const fx = -Math.sin(s.yaw), fz = -Math.cos(s.yaw), rx = x - s.x, rz = z - s.z;
    const f = rx * fx + rz * fz, l = rx * -fz + rz * fx;          // + = ahead / + = to the right
    const zone = Math.abs(f) > Math.abs(l) * 1.2 ? (f > 0 ? 'front' : 'rear') : (l > 0 ? 'right' : 'left');
    D[zone] = Math.min(100, D[zone] + amt);
    if (zone === 'front') D.engine = Math.min(100, D.engine + amt * 0.8); else D.engine = Math.min(100, D.engine + amt * 0.15);
    const player = d.getPlayer();
    if (player && player.dent) player.dent(x, z, Math.min(0.14, amt * 0.006));
    const was = s.dmgShown || 0, lvl = D.engine >= 100 ? 3 : D.engine >= 60 ? 2 : D.engine >= 25 ? 1 : 0;
    if (lvl > was) {
      s.dmgShown = lvl;
      d.ui.popup(lvl === 3 ? "MASHINA BUZILDI — R: evakuator / ta'mir" : lvl === 2 ? 'DVIGATEL JIDDIY SHIKASTLANDI' : 'MASHINA SHIKASTLANDI');
    }
  }

  repairCar() {
    const s = this.state, p = this.d.getPlayer();
    s.dmg = null; s.dmgShown = 0;
    if (p && p.undent) p.undent();
    this.d.ui.popup("MASHINA TA'MIRLANDI");
    if (this.d.onRepair) this.d.onRepair();
  }

  collide(dt) {
    const s = this.state, fx = this.d.fx, audio = this.d.audio;
    s.bumpCd = Math.max(0, s.bumpCd - dt);
    const hit = (x, z, strength, what = 'building') => {
      if (s.bumpCd > 0) return;
      const hc = this.hitCount || (this.hitCount = {}); hc[what] = (hc[what] || 0) + 1;     // for test drives
      this.lastHit = { what, x, z };
      s.bumpCd = 0.35;
      const yy = (s.gy ?? groundY(x, z)) + 0.6;
      fx.emitSparks(x, yy, z, Math.min(120, 20 + strength * 6), { spread: 6, up: 3, life: 0.6 });
      if (strength > 12) { fx.emitSmoke(x, yy, z, 6, true); audio.crash(); s.spin = (Math.random() - 0.5) * 3; }
      else audio.bump();
      this.d.shake(Math.min(1.2, strength * 0.06));
      this.takeDamage(x, z, strength, what);
    };
    const flying = s.def.flying && (s.altT > 0.05 || s.y > 0.3);
    const fwdX = -Math.sin(s.yaw), fwdZ = -Math.cos(s.yaw);
    const L = (s.lev || 0) + s.y;               // the car's height over the ground here (on a bridge +, in an underpass -)
    // tree trunks and poles (signals, signs, cameras): small solid circles the car can hit
    if (!flying && Math.abs(L) < 2) {
      const cx0 = Math.floor(s.x / CELL), cz0 = Math.floor(s.z / CELL);
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
        const cell = this.cells.get(this.key(cx0 + dx, cz0 + dz));
        if (!cell) continue;
        for (const [list, r0, what] of [[cell.treeSpots, 0.32, 'tree'], [cell.poleSpots, 0.12, 'pole']]) {
          if (!list) continue;
          for (const [tx, tz] of list) {
            if (Math.abs(tx - s.x) > 4 || Math.abs(tz - s.z) > 4) continue;
            // nearest point on the car's centre line (front to rear) to the trunk
            const rx = tx - s.x, rz = tz - s.z, along = Math.max(-2.1, Math.min(2.1, rx * fwdX + rz * fwdZ));
            const px = s.x + fwdX * along, pz = s.z + fwdZ * along, ox = px - tx, oz = pz - tz, d = Math.hypot(ox, oz), rad = 0.9 + r0;
            if (d >= rad || d < 1e-4) continue;
            const depth = rad - d, nx = ox / d, nz = oz / d;
            s.x += nx * (depth + 0.03); s.z += nz * (depth + 0.03);
            const into = -(fwdX * nx + fwdZ * nz) * Math.sign(s.v || 1);
            const impact = Math.abs(s.v) * Math.max(0.2, into);
            // a trunk stops a car harder than a wall it scrapes; resting against it (pressing the pedal at walking
            // pace) only holds the car, so steering away or reversing gets it free (before: stuck for good)
            if (impact > 1.2) { s.v *= into > 0.7 ? 0.2 : into > 0.25 ? 0.6 : 0.9; hit(tx, tz, impact, what); }
            else if (into > 0.25 && s.v * Math.sign(s.v || 1) > 0) s.v *= 0.5;
          }
        }
      }
    }
    if (!flying) {
      for (const off of [1.5, 0, -1.5]) {
        const px = s.x + fwdX * off, pz = s.z + fwdZ * off, rad = 1.05;
        let pushX = 0, pushZ = 0, worst = 0, hx = 0, hz = 0, hw = false;
        const seen = new Set();
        for (const b of this.nearbyBuckets(px, pz)) for (const e of b.edges) {
          if (seen.has(e)) continue;
          seen.add(e);
          const rec = e[4];
          if (rec.level) { if (L > rec.yt || L + 1.5 < rec.yb) continue; }      // a parapet / ramp wall of another level
          else if (L > rec.h || L < -2) continue;                              // over a wall, or in a tunnel under it
          const [ax, az, bx, bz] = e;
          const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
          const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2));
          const cx = ax + dx * t, cz = az + dz * t;
          const ox = px - cx, oz = pz - cz, d = Math.hypot(ox, oz);
          if (d >= rad || d < 1e-4) continue;
          const depth = rad - d;
          if (depth > worst) { worst = depth; pushX = ox / d; pushZ = oz / d; hx = cx; hz = cz; hw = !!e[4].wall; }
        }
        if (worst > 0) {
          s.x += pushX * worst; s.z += pushZ * worst;
          const into = -(fwdX * pushX + fwdZ * pushZ) * Math.sign(s.v || 1);
          const impact = Math.abs(s.v) * Math.max(0.2, into);
          // head-on: most speed gone; scraping along: some; wedged in a corner the pushes add up and it stops
          s.v *= into > 0.7 ? 0.35 : into > 0.25 ? 0.75 : 0.95;
          hit(hx, hz, impact, hw ? 'wall' : 'building');
        }
      }
    }
    for (const c of this.extraCars && this.extraCars.length ? [...this.cars, ...this.extraCars] : this.cars) {
      if (L > (c.lev || 0) + c.height + 0.3 || L < (c.lev || 0) - 2) continue;
      if (Math.abs(c.x - s.x) > 14 || Math.abs(c.z - s.z) > 14) continue;
      const r = CityMode.obb(s.x, s.z, s.yaw, 0.95, 2.4, c.x, c.z, c.yaw, c.halfW, c.halfL);
      if (!r) continue;
      s.x += r.nx * r.depth * 0.7; s.z += r.nz * r.depth * 0.7;
      const rel = Math.abs(s.v - c.speed * Math.cos(c.yaw - s.yaw));
      if (!c.remote && !c.shared) c.speed = Math.max(0, c.speed * 0.4);
      s.v *= 0.55;
      hit((s.x + c.x) / 2, (s.z + c.z) / 2, rel, c.remote ? 'player' : 'car');
    }
  }

  // ------------------------------------------------------------ traffic lights (OSM nodes)
  // Light shown to the traffic of one axis (YHQ 31 order): green, flashing green, yellow, red; red + yellow just
  // before green. The two axes of a junction are half a cycle apart with an all-red second between, so crossing
  // directions never have green together. Durations: rules.js (game values: no official timing data).
  lightAt(sg, axis) {
    const c = this.sigCycle || (this.sigCycle = signalCycle()), T = 2 * c.half;
    const p0 = (this.signalTime + (sg.phase / 32) * T) % T, p = axis === 'ns' ? p0 : (p0 - c.half + T) % T;
    if (p < c.g) return 'g';
    if (p < c.g + c.fg) return 'fg';
    if (p < c.g + c.fg + c.y) return 'y';
    if (p >= T - c.ry) return 'ry';
    return 'r';
  }

  // seconds left of the light the player sees at the signal ahead (countdown display; game timings)
  signalCountdown() {
    const s = this.state; if (!s) return null;
    const fx = -Math.sin(s.yaw), fz = -Math.cos(s.yaw);
    let best = null, bd = 70;
    for (const sg of this.signalList) {
      if (!sg.stopLine || sg.tx * fx + sg.tz * fz < 0.7) continue;
      const rx = sg.x - s.x, rz = sg.z - s.z, ahead = rx * fx + rz * fz, lat = Math.abs(rx * fz - rz * fx);
      if (ahead > 2 && ahead < bd && lat < 14) { bd = ahead; best = sg; }
    }
    if (!best) return null;
    const axis = Math.abs(best.tx) > Math.abs(best.tz) ? 'ew' : 'ns', st = this.lightAt(best, axis);
    // step forward until the state changes
    let k = 0; const t0 = this.signalTime;
    while (k < 60) { k += 0.25; this.signalTime = t0 + k; if (this.lightAt(best, axis) !== st) break; }
    this.signalTime = t0;
    return { sg: best, state: st, left: Math.ceil(k) };
  }

  updateCountdown() {
    if (!this.cdSprite) {
      const c = document.createElement('canvas'); c.width = 128; c.height = 64;
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
      this.cdSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: true, transparent: true }));
      this.cdSprite.scale.set(0.9, 0.45, 1); this.cdCanvas = c; this.root.add(this.cdSprite);
    }
    const cd = this.signalCountdown(), sp = this.cdSprite;
    sp.visible = !!cd && !this.hudOff;
    if (!cd) return;
    const key = cd.state + cd.left;
    if (this.cdKey !== key) {
      this.cdKey = key;
      const g = this.cdCanvas.getContext('2d');
      g.fillStyle = '#0b0d10'; g.fillRect(0, 0, 128, 64);
      g.fillStyle = cd.state === 'g' || cd.state === 'fg' ? '#34d399' : cd.state === 'y' ? '#fbbf24' : '#f87171';
      g.font = 'bold 46px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(Math.min(99, cd.left)).padStart(2, '0'), 64, 34);
      sp.material.map.needsUpdate = true;
    }
    sp.position.set(cd.sg.x, groundY(cd.sg.x, cd.sg.z) + 3.75, cd.sg.z);
  }

  updateSignals(dt) {
    this.signalTime += dt;
    this.updateCountdown();
    this.sigTick = (this.sigTick || 0) - dt;
    if (this.sigTick > 0) return;
    this.sigTick = 0.2;
    const s = this.state;
    for (const cell of this.cells.values()) {
      if (!cell || !cell.lampMesh) continue;
      // each signal head shows the phase of the street it faces; lamps keep their own colour slot
      cell.lampInfo.forEach((l, i) => {
        const st = this.lightAt({ phase: l.phase ?? hashStr(Math.round(l.x), Math.round(l.z)) * 32 }, l.axis || 'ns');
        const blink = Math.floor(this.signalTime * 2) % 2 === 0;
        const red = l.color === '#ed4545' && (st === 'r' || st === 'ry'), yel = l.color === '#e9aa35' && (st === 'y' || st === 'ry');
        const grn = l.color === '#31ac74' && (st === 'g' || (st === 'fg' && blink));
        cell.lampMesh.setColorAt(i, red ? LIGHT.r : yel ? LIGHT.y : grn ? LIGHT.g : LIGHT.off);
      });
      cell.lampMesh.instanceColor.needsUpdate = true;
    }
    // labels only close up
    for (const cell of this.cells.values()) {
      if (!cell) continue;
      for (const o of cell.objects) { const d1 = Math.abs(o.x - s.x) + Math.abs(o.z - s.z); o.sprite.visible = !this.hudOff && d1 > 9 && d1 < 110; }
    }
  }

  // ------------------------------------------------------------ traffic on the real roads
  spawnTraffic() {}

  roadsNear(x, z, rMin, rMax) {
    const out = [];
    for (const cell of this.cells.values()) {
      if (!cell) continue;
      for (const r of cell.roads) {
        const mx = (r.ax + r.bx) / 2, mz = (r.az + r.bz) / 2, d = Math.hypot(mx - x, mz - z);
        if (d > rMin && d < rMax && r.len > 8) out.push(r);
      }
    }
    return out;
  }

  // right-hand traffic: the outer lane of a one-way carriageway, the middle of the right half of a two-way road
  // each car keeps a lane: lanes from OSM (or the width), counted from the kerb on the right
  laneOffset(seg, lane = 0) {
    if (!seg.width) return seg.kind === 2 ? 3.2 : 2.0;
    const per = seg.oneway ? (seg.lanes || Math.max(1, Math.round(seg.width / 3.3))) : Math.max(1, seg.lanes ? Math.floor(seg.lanes / 2) : Math.floor(seg.width / 2 / 3.0));
    const lw = (seg.oneway ? seg.width : seg.width / 2) / per, k = Math.min(lane, per - 1);
    return seg.oneway ? seg.width / 2 - lw * (k + 0.5) : seg.width / 2 - lw * (k + 0.5);
  }

  lanesFor(seg) { return seg.oneway ? (seg.lanes || Math.max(1, Math.round((seg.width || 6) / 3.3))) : Math.max(1, seg.lanes ? Math.floor(seg.lanes / 2) : Math.floor((seg.width || 6) / 2 / 3.0)); }

  laneChange(c, dt) {
    const per = this.lanesFor(c.seg);
    if (c.laneF === undefined || c.laneF > per - 1) c.laneF = Math.min(c.lane || 0, per - 1);
    if (c.laneTarget !== undefined) {
      c.signalWait = (c.signalWait || 0) - dt;
      if (c.signalWait <= 0) {
        const d = c.laneTarget - c.laneF, step = dt * 0.5;
        c.laneF = Math.abs(d) <= step ? c.laneTarget : c.laneF + Math.sign(d) * step;
        if (c.laneF === c.laneTarget) { c.lane = c.laneTarget; c.laneTarget = undefined; if (!c.next) c.signal = 0; }
      }
      c.slowAhead = undefined;
      return;
    }
    const wants = c.slowAhead !== undefined && c.slowAhead < c.baseSpeed * 0.75;
    c.slowAhead = undefined;
    if (per < 2 || c.seg.len - c.t < 30 || c.signal) return;
    const options = wants ? [c.lane + 1, c.lane - 1] : (c.lane > 0 && Math.random() < dt * 0.05 ? [c.lane - 1] : []);
    for (const L of options) {
      if (L < 0 || L > per - 1) continue;
      const offT = this.laneOffset(c.seg, L);
      const free = !this.cars.some((o) => o !== c && o.seg === c.seg && o.rev === c.rev && Math.abs(o.t - c.t) < 16 && Math.abs(this.laneOffset(o.seg, o.laneF ?? o.lane ?? 0) - offT) < 1.6);
      const px = this.state, playerNear = px && Math.hypot(px.x - c.x, px.z - c.z) < 14;
      if (!free || playerNear) continue;
      c.laneTarget = L; c.signal = L > c.lane ? -1 : 1; c.signalWait = 1.0;
      return;
    }
  }

  placeOnSeg(c, seg, fromEnd, t) {
    if (c.seg && c.seg !== seg) { c.laneTarget = undefined; c.laneF = undefined; }
    c.seg = seg; c.rev = fromEnd === 1; c.t = t;
    this.carPose(c);
  }

  carPose(c) {
    const seg = c.seg;
    const ax = c.rev ? seg.bx : seg.ax, az = c.rev ? seg.bz : seg.az, bx = c.rev ? seg.ax : seg.bx, bz = c.rev ? seg.az : seg.bz;
    const f = c.t / seg.len, dx = (bx - ax) / seg.len, dz = (bz - az) / seg.len;
    // right-hand traffic: offset to the right of the direction of travel
    const off = this.laneOffset(seg, c.laneF ?? c.lane ?? 0);
    c.x = ax + (bx - ax) * f - dz * off;
    c.z = az + (bz - az) * f + dx * off;
    c.dirX = dx; c.dirZ = dz;
    c.yawT = Math.atan2(-dx, -dz);
    // on a bridge / ramp / underpass: the height of the road over the ground, and its own slope
    const oa = c.rev ? (seg.ob || 0) : (seg.oa || 0), ob = c.rev ? (seg.oa || 0) : (seg.ob || 0);
    c.lev = oa + (ob - oa) * f; c.levSlope = (ob - oa) / seg.len;
  }

  updateTraffic(dt) {
    const s = this.state;
    // in a multiplayer city room near the host, the host's AI cars are drawn instead (cityremote.js SharedTraffic)
    if (this.sharedTraffic) { for (let i = this.cars.length - 1; i >= 0; i--) this.removeCar(i); return; }
    const k = { low: 0.45, normal: 1, high: 1.6 }[this.d.trafficDensity ? this.d.trafficDensity() : 'normal'] || 1;
    const want = Math.round((this.d.mobile ? 12 : 22) * k);
    // spawn on roads around the player (not right in front of the camera)
    if (this.cars.length < want && this.cells.size) {
      const roads = this.roadsNear(s.x, s.z, 70, 320);
      for (let tries = 0; tries < 3 && roads.length && this.cars.length < want; tries++) {
        const seg = roads[Math.floor(Math.random() * roads.length)];
        const c = this.pool && this.pool.length ? this.pool.pop() : createUzCar(pickUzType());
        if (!c.mesh.parent) this.root.add(c.mesh);
        c.paintHex = c.setColor();
        c.isTaxi = c.type !== 'damas' && Math.random() < 0.18;   // about one car in six is a taxi
        if (c.setTaxi) c.setTaxi(c.isTaxi);
        c.mesh.visible = true;
        // drivers keep under the limit: the road's posted limit, else 60 km/h in Tashkent (YHQ 78)
        c.baseSpeed = Math.min(seg.kind === 2 ? 10 + Math.random() * 5 : 7 + Math.random() * 4, ((seg.limit || defaultLimit()) / 3.6) * 0.95);
        c.lane = Math.random() < 0.55 ? 0 : Math.random() < 0.7 ? 1 : 2;
        c.speed = c.baseSpeed;
        c.next = null; c.signal = 0; c.signalLeft = undefined;
        if (!c.setIndicator) addIndicators(c);
        this.placeOnSeg(c, seg, seg.oneway || Math.random() < 0.5 ? 0 : 1, Math.random() * seg.len);
        if (this.cars.some((o) => Math.hypot(o.x - c.x, o.z - c.z) < 12)) { (this.pool || (this.pool = [])).push(c); c.mesh.visible = false; continue; }
        c.yaw = c.yawT;
        c.nid = this.nidSeq = (this.nidSeq || 0) + 1;      // id for sharing this car with the other players in a room
        this.cars.push(c);
      }
    }
    for (let i = this.cars.length - 1; i >= 0; i--) {
      const c = this.cars[i];
      let limit = c.baseSpeed;
      // follow cars ahead, brake for the player
      for (const o of [...this.cars, ...(this.extraCars || []), { x: s.x, z: s.z, speed: Math.abs(s.v), player: true, lev: (s.lev || 0) + s.y }]) {
        if (o === c) continue;
        if (Math.abs((o.lev || 0) - (c.lev || 0)) > 2.5) continue;      // on the bridge above / the road below
        const rx = o.x - c.x, rz = o.z - c.z;
        const ahead = rx * c.dirX + rz * c.dirZ, lat = Math.abs(rx * c.dirZ - rz * c.dirX);
        // follow cars going the same way; a car crossing the junction only matters when it is right in front.
        // A driver who has waited a long time edges through (ghost) so junctions never lock up.
        const same = o.player || (o.dirX * c.dirX + o.dirZ * c.dirZ) > 0.5;
        if (!o.player && c.ghost > 0) continue;
        // two cars at exactly the same spot would never see each other: the later one in the list follows
        const behind = ahead > 0 || (!o.player && same && Math.abs(ahead) < 0.5 && lat < 1 && this.cars.indexOf(o) < i);
        if (same ? behind && ahead > -0.5 && ahead < 20 && lat < 2.6 : ahead > 0 && ahead < 6 && lat < 1.8) { limit = Math.min(limit, Math.max(0, (Math.max(0, ahead) - (same ? 7 : 3.5)) * 0.8)); if (same && !o.player && ahead > 2) c.slowAhead = (o.speed || 0); }
        // the player's car crossing in front at a junction: stop dead, don't creep into it
        // (looks as far ahead as it needs to stop from its own speed: at 8 m a car at 50 km/h ran into the side of a
        // player waiting in the junction)
        if (o.player && !(c.goFirst > 0) && ahead > -1 && ahead < Math.max(8, 3 + c.speed * c.speed / 7) && lat < 4.5 && Math.abs(c.dirX * -Math.sin(s.yaw) + c.dirZ * -Math.cos(s.yaw)) < 0.85) limit = Math.min(limit, Math.max(0, (ahead - 4) * 0.8));
      }
      // red lights at the OSM signal nodes just ahead
      const axis = Math.abs(c.dirX) > Math.abs(c.dirZ) ? 'ew' : 'ns';
      for (const sg of this.signalList) {
        const rx = sg.x - c.x, rz = sg.z - c.z;
        if (Math.abs(rx) > 30 || Math.abs(rz) > 30) continue;
        const ahead = rx * c.dirX + rz * c.dirZ, lat = Math.abs(rx * c.dirZ - rz * c.dirX);
        // a signal at a stop line (its own approach only): stop with the front at the line (YHQ 41)
        if (sg.stopLine && (sg.tx * c.dirX + sg.tz * c.dirZ < 0.7 || lat > 12)) continue;
        if (ahead > (sg.stopLine ? 0.5 : 2) && ahead < (sg.stopLine ? 40 : 22) && lat < (sg.stopLine ? 12 : 9)) {
          const st = this.lightAt(sg, axis);
          const gap = sg.stopLine ? 3 : 8;
          if (st === 'r' || st === 'ry' || (st === 'y' && ahead - gap > c.speed * c.speed / 8)) { limit = Math.min(limit, Math.max(0, (ahead - gap) * 0.6)); c.atRed = true; }
        }
      }
      const red = c.atRed; c.atRed = false;
      c.waitT = c.speed < 0.3 && !red ? (c.waitT || 0) + dt : 0;
      if (c.waitT > 8) { c.ghost = 2.5; c.waitT = 0; }
      if (c.ghost > 0) c.ghost -= dt;
      c.stuckT = c.speed < 0.3 ? (c.stuckT || 0) + dt : 0;
      if (c.stuckT > 30) {
        const fx = -Math.sin(s.yaw), fz = -Math.cos(s.yaw), pd2 = Math.hypot(c.x - s.x, c.z - s.z);
        if (pd2 > 40 && ((c.x - s.x) * fx + (c.z - s.z) * fz) / pd2 < 0.3) { this.removeCar(i); continue; }
      }
      // lane change (YHQ 70: only where the lines are broken — the AI keeps to roads with two or more lanes its
      // way and never changes lane in the last 30 m before a junction): stuck behind a slower car, look at the
      // lane to the left (overtaking) or back to the right, signal for a second, then move over in ~2 s
      this.laneChange(c, dt);
      // entering a roundabout: give way to the cars already going round (YHQ: vehicles on the roundabout have
      // priority), stop at the edge if one is within 18 m of the entry
      if (c.next && c.next !== 'none' && c.next.seg.round && !c.seg.round && c.seg.len - c.t < 16) {
        const ex = c.rev ? c.seg.ax : c.seg.bx, ez = c.rev ? c.seg.az : c.seg.bz;
        if (this.cars.some((o) => o !== c && o.seg && o.seg.round && o.speed > 1 && Math.hypot(o.x - ex, o.z - ez) < 18)) { limit = Math.min(limit, Math.max(0, (c.seg.len - c.t - 4) * 0.6)); c.yieldRound = true; }
      }
      // slow down for the corner when turning (about 20 km/h through the junction)
      if (c.signal && c.next && c.seg.len - c.t < 18) limit = Math.min(limit, 5.5 + (c.seg.len - c.t) * 0.25);
      // pedestrians on (or stepping onto) the road ahead, on a crossing or anywhere: slow / stop for them (YHQ 109-111)
      if (this.people) for (const p of this.people.list) {
        if (!p.alive || !(p.cross && p.t > 0.6)) continue;
        const px = p.ax + p.dx * p.t, pz = p.az + p.dz * p.t, rx2 = px - c.x, rz2 = pz - c.z;
        const ahead2 = rx2 * c.dirX + rz2 * c.dirZ, lat2 = Math.abs(rx2 * c.dirZ - rz2 * c.dirX);
        if (ahead2 > 0 && ahead2 < 18 && lat2 < 3) { limit = Math.min(limit, Math.max(0, (ahead2 - 4.5) * 0.6)); c.yielding = true; }
      }
      c.speed += (limit - c.speed) * Math.min(1, dt * (limit < c.speed ? 4 : 1));
      // waiting on the player for a long time (wedged at a junction): the driver goes round, i.e. the car
      // leaves the street, but only when the player isn't looking at it
      const pd = Math.hypot(c.x - s.x, c.z - s.z);
      c.blockedT = c.speed < 0.8 && pd < 9 ? (c.blockedT || 0) + dt : 0;
      // head-on with the player in its lane for a while: that driver backs off out of the street
      const pdot = c.dirX * -Math.sin(s.yaw) + c.dirZ * -Math.cos(s.yaw);
      if (c.blockedT > 3 && pdot < -0.5) { this.removeCar(i); continue; }
      // both waiting for each other at a junction: the other driver goes first
      if (c.blockedT > 3 && Math.abs(s.v) < 0.5) { c.goFirst = 4; c.blockedT = 0; }
      if (c.goFirst > 0) c.goFirst -= dt;
      if (c.blockedT > 4) {
        const fx = -Math.sin(s.yaw), fz = -Math.cos(s.yaw);
        if (((c.x - s.x) * fx + (c.z - s.z) * fz) / (pd || 1) < 0.5) { this.removeCar(i); continue; }
      }
      c.setBrake(limit < c.speed - 0.5);
      c.t += c.speed * dt;
      // end of the segment: carry on along a connected road (mostly straight on)
      // the next street is chosen 30 m before the end of this one, so the driver can signal the turn in time
      if (!c.next && c.seg.len - c.t < 30) {
        const endKey = c.seg.keys[c.rev ? 0 : 1];
        // never into a one-way street against its direction
        const options = (this.nodes.get(endKey) || []).filter((e) => e.seg !== c.seg && !(e.seg.oneway && e.end === 1));
        let best = null, bestScore = -Infinity, bestCross = 0;
        for (const e of options) {
          const s2 = e.seg;
          const ox = e.end === 0 ? s2.bx - s2.ax : s2.ax - s2.bx, oz = e.end === 0 ? s2.bz - s2.az : s2.az - s2.bz;
          const dot = (ox * c.dirX + oz * c.dirZ) / (s2.len || 1);
          // mostly straight on, but about one driver in four turns off (left only where it is allowed)
          const score = dot * 0.55 + Math.random() * 1.0 + (s2.kind === 2 ? 0.2 : 0);
          if (dot > -0.3 && score > bestScore) { bestScore = score; best = e; bestCross = (c.dirX * oz - c.dirZ * ox) / (s2.len || 1); }
        }
        c.next = best || 'none';
        // turn signal: right (+) / left (-) when the new street bends off more than ~25 degrees
        c.signal = best && Math.abs(bestCross) > 0.42 ? Math.sign(bestCross) : 0;
      }
      if (c.t >= c.seg.len) {
        const best = c.next && c.next !== 'none' ? c.next : null;
        c.next = null;
        if (!best) { this.removeCar(i); continue; }
        const over = c.t - c.seg.len;
        this.placeOnSeg(c, best.seg, best.end, Math.min(over, best.seg.len));
        c.signalLeft = 2.5;                                   // keep signalling while going round the corner
      } else this.carPose(c);
      if (c.signalLeft !== undefined) { c.signalLeft -= dt; if (c.signalLeft <= 0 && !c.next) { c.signal = 0; c.signalLeft = undefined; } }
      if (c.setIndicator) c.setIndicator(c.signal || 0, Math.floor(this.d.time() * 2.6) % 2 === 0);
      let dy = c.yawT - c.yaw;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      c.yaw += dy * Math.min(1, dt * 6);
      // on the real ground, nose up or down with the slope of the street
      const [sx2, sz2] = groundSlope(c.x, c.z), fx2 = -Math.sin(c.yaw), fz2 = -Math.cos(c.yaw);
      c.mesh.position.set(c.x, groundY(c.x, c.z) + (c.lev || 0) + 0.02, c.z);
      c.mesh.rotation.set(Math.atan(sx2 * fx2 + sz2 * fz2 + (c.levSlope || 0)), c.yaw, Math.atan(-(sx2 * fz2 - sz2 * fx2)), 'YXZ');
      const far = Math.abs(c.x - s.x) + Math.abs(c.z - s.z);
      if (c.setDetail) c.setDetail(far < 110);
      if (far > 520) this.removeCar(i);
    }
  }

  removeCar(i) {
    const c = this.cars[i];
    c.mesh.visible = false;
    c.next = null; c.signal = 0;
    this.cars.splice(i, 1);
    (this.pool || (this.pool = [])).push(c);
  }

  // ------------------------------------------------------------ time of day and weather (Settings: VAQT, OB-HAVO)
  // VAQT: day (14:00), evening (19:20), night (23:00) or a running clock (one game hour per real minute).
  // The sun moves and changes colour, the sky darkens to stars, the street lamps and windows light up and
  // the car's headlights come on. OB-HAVO: rain falls round the camera, the asphalt turns dark and glossy,
  // the sky goes grey, the fog closes in and the tyres grip about 15 % less.
  updateEnv(dt) {
    const d = this.d, E = this.env || (this.env = { hour: 14, rain: 0, wet: 0, snow: 0, lastKey: '' });
    const tod = d.tod ? d.tod() : 'real', weatherSet = d.weather ? d.weather() : 'auto';
    // the clock: Tashkent time (UTC+5) by default; fixed hours or an accelerated day for sandbox play
    const T = tashkentNow();
    E.date = T;
    if (tod === 'cycle') E.hour = (E.hour + dt / 60) % 24;
    else if (tod === 'real' || !tod) E.hour = T.hour;
    else E.hour = tod === 'night' ? 23 : tod === 'evening' ? 19.3 : 14;
    // season from the Tashkent calendar; weather: chosen, or simulated for the day (offline, same for everyone
    // on that date and hour: winter mostly dry and cold, some rain or snow, never snowy all season)
    E.season = this.seasonOverride || seasonOf(T.month);      // seasonOverride: tests and screenshots only
    const w = weatherSet === 'auto' || !weatherSet ? simWeather(T, E.season) : weatherSet === 'rain' ? { kind: 'rain', temp: 12 } : weatherSet === 'snow' ? { kind: 'snow', temp: -2 } : { kind: 'clear', temp: E.season === 'winter' ? 3 : 25 };
    E.weather = w;
    const wantRain = w.kind === 'rain' ? 1 : 0, wantSnow = w.kind === 'snow' ? 1 : 0;
    E.rain += (wantRain - E.rain) * Math.min(1, dt * 0.6);
    E.snow += (wantSnow - E.snow) * Math.min(1, dt * 0.6);
    E.wet += (Math.max(wantRain, wantSnow * 0.6) - E.wet) * Math.min(1, dt * (wantRain ? 0.25 : 0.05));     // roads dry slowly
    E.snowCover = (E.snowCover || 0) + ((wantSnow ? 1 : 0) - (E.snowCover || 0)) * Math.min(1, dt * (wantSnow ? 0.02 : 0.004));
    E.ice = w.temp <= 0 && (E.wet > 0.3 || E.snowCover > 0.3) ? 1 : 0;
    // sun height from the real sunrise / sunset in Tashkent for this date
    const st = sunTimes(T.doy);
    E.sunrise = st.rise; E.sunset = st.set;
    const el = E.hour >= st.rise && E.hour <= st.set ? Math.sin(Math.PI * (E.hour - st.rise) / (st.set - st.rise)) * st.maxEl
      : -Math.min(1, Math.min(Math.abs(E.hour - st.set), Math.abs(E.hour + 24 - st.set), Math.abs(st.rise - E.hour), Math.abs(st.rise + 24 - E.hour)) / 2) * 0.5;
    const day = Math.min(1, Math.max(0, (el + 0.08) / 0.3));
    const dusk = Math.max(0, 1 - Math.abs(el - 0.06) / 0.22) * (1 - E.rain * 0.7);
    const night = 1 - day, R = Math.max(E.rain, E.snow * 0.7);
    // sun (by day) or moon (by night) direction
    const az = Math.PI * (E.hour - 6) / 12, sel = day > 0.02 ? Math.max(0.1, el) : 0.75;
    if (day > 0.02) SUN_DIR.set(-Math.cos(az) * Math.cos(sel), Math.sin(sel), 0.38).normalize();
    else SUN_DIR.set(0.3, 0.8, 0.45).normalize();
    const sun = d.moon, hemi = d.hemi, sc = this.scene;
    sun.color.setRGB(1, 0.86 - dusk * 0.25, 0.67 - dusk * 0.35).lerp(new THREE.Color(0.55, 0.62, 0.85), night);
    sun.intensity = (4.2 * day * (1 - 0.7 * R)) + 0.45 * night;
    hemi.color.set(0xd6e6ff).lerp(new THREE.Color(0x26324c), night).lerp(new THREE.Color(0x9aa3ae), R * day);
    hemi.groundColor.set(0x7c6a52).lerp(new THREE.Color(0x141218), night);
    hemi.intensity = 1.05 * day + 0.35 * night + 0.25 * R * day;
    d.renderer.toneMappingExposure = 0.92 + 0.35 * night;
    if (sc.fog) {
      sc.fog.color.set(0xc9d6e2).lerp(new THREE.Color(0xe8b48c), dusk * 0.35).lerp(new THREE.Color(0x0a0d14), night).lerp(new THREE.Color(night > 0.5 ? 0x1a1d22 : 0x9aa2aa), R * 0.8);
      sc.fog.density = (this.fogDensity || 0.0021) * (1 + 1.3 * R);
    }
    const u = this.sky.material.uniforms;
    u.sunDir.value.copy(SUN_DIR); u.uNight.value = night; u.uDusk.value = dusk; u.uRain.value = R;
    // headlights: automatic (dark or heavy rain / snow), or the player's choice (L / FARA)
    this.headOn = this.lightsMode === 'on' ? true : this.lightsMode === 'off' ? false : night > 0.4 || R > 0.6;
    d.setHeadlight(this.headOn);
    if (Math.abs((E.nightWas ?? -1) - night) > 0.02) { E.nightWas = night; setTrafficNight(night > 0.3 || R > 0.6 ? Math.max(night, 0.5) : 0); }
    // lamp heads glow, real lights at the lamps nearest the car
    const lamps = night > 0.15;
    this.mats.lampHead.emissiveIntensity = lamps ? 2.4 * night : 0;
    if (this.mats.tunnelLamp) this.mats.tunnelLamp.color.setScalar(lamps ? 1 : 0.95);
    const s = this.state, L = d.lampLights || [];
    if (lamps && s) {
      E.lampTick = (E.lampTick || 0) - dt;
      if (E.lampTick <= 0) {
        E.lampTick = 0.25;
        const near = [];
        for (const cell of this.cells.values()) if (cell && cell.streetLamps) for (const p of cell.streetLamps) {
          const d2 = (p[0] - s.x) ** 2 + (p[1] - s.z) ** 2; if (d2 < 140 * 140) near.push([d2, p]);
        }
        near.sort((a, b) => a[0] - b[0]);
        L.forEach((l, i) => {
          const p = near[i] && near[i][1];
          if (!p || !l.visible) { l.intensity = 0; return; }
          l.position.set(p[0], groundY(p[0], p[1]) + p[2] + 8.2, p[1]); l.color.set(0xffc68a); l.distance = 38;
        });
      }
      L.forEach((l) => { if (l.distance === 38) l.intensity = 220 * night; });
    } else for (const l of L) l.intensity = 0;
    // windows lit at night (an emissive copy of each facade with only the glass, 60 % of rooms on)
    if (!this.nightWalls && night > 0.05) this.nightWalls = this.mats.walls.map((m) => {
      const img = m.map && m.map.image; if (!img || !img.width) return null;
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
      const g = c.getContext('2d'); g.drawImage(img, 0, 0);
      const id = g.getImageData(0, 0, c.width, c.height), a = id.data;
      for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
        const k = (y * c.width + x) * 4, r = a[k], gg = a[k + 1], b = a[k + 2], lum = (r + gg + b) / 3;
        const glass = lum < 95 && b >= r;
        const on = ((Math.sin(Math.floor(x / 10) * 12.9898 + Math.floor(y / 14) * 78.233) * 43758.5453) % 1 + 1) % 1 < 0.6;
        if (glass && on) { a[k] = 255; a[k + 1] = 196; a[k + 2] = 120; } else { a[k] = a[k + 1] = a[k + 2] = 0; }
      }
      g.putImageData(id, 0, 0);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
      m.emissiveMap = t; m.emissive = new THREE.Color(1, 1, 1); m.emissiveIntensity = 0; m.needsUpdate = true;
      return t;
    });
    if (this.nightWalls) this.mats.walls.forEach((m, i) => {
      const p = this.mats.wallsPBR && this.mats.wallsPBR[i], k = Math.max(0, night - 0.1) * 0.9;
      if (m.emissiveMap) m.emissiveIntensity = k;
      if (p && m.emissiveMap && p.emissiveMap !== m.emissiveMap) { p.emissiveMap = m.emissiveMap; p.emissive = new THREE.Color(1, 1, 1); p.needsUpdate = true; }
      if (p) p.emissiveIntensity = k;
    });
    // rain: wet asphalt and the drops
    const wet = E.wet;
    // wet surfaces (surfaces.js): darker, glossier, puddles in the low spots; reflections stronger when wet
    SURF.wet.value = wet;
    // what a wet surface mirrors: the sky / fog colour, at night warmed by the street lamps
    if (sc.fog) SURF.refl.value.copy(sc.fog.color).multiplyScalar(0.8 + 0.5 * night).lerp(new THREE.Color(0.5, 0.38, 0.26), night * 0.22);
    for (const row of this.mats.road) for (const m of row) m.envMapIntensity = 0.22 + 0.6 * wet;
    // (grip: set above from wet / ice)
    // winter: the ground and lawns turn white under snow; ice on the road takes most of the grip
    if (this.mats.ground && this.mats.land) {
      const sc = E.snowCover;
      if (Math.abs((E.scWas ?? -1) - sc) > 0.01) {
        E.scWas = sc;
        this.mats.ground.color.setScalar(1).lerp(new THREE.Color(1.6, 1.62, 1.68), sc * 0.8);
        for (const m of this.mats.land) m.color.setScalar(1).lerp(new THREE.Color(1.7, 1.72, 1.78), sc * 0.75);
      }
    }
    if (this.state) this.state.muScale = E.ice ? 0.45 : 1 - 0.25 * wet;
    this.gripScale = E.ice ? 0.6 : 1 - 0.15 * wet;
    this.applySeason(E.season, E.snowCover);
    if (R > 0.02) {
      // rain: short thin streaks, slanted a little by the wind and fading towards their top (not long white
      // lines over the screen); snow: slow drifting flakes. Splashes ring where drops hit the ground near the car.
      if (!this.rainFx) {
        const N = d.mobile ? 2200 : 6000, pos = new Float32Array(N * 6), col = new Float32Array(N * 8);
        for (let i = 0; i < N; i++) {
          const x = (Math.random() - 0.5) * 60, y = Math.random() * 30, z = (Math.random() - 0.5) * 60, L = 0.28 + Math.random() * 0.3;
          pos.set([x, y, z, x + 0.06 * L, y + L, z + 0.025 * L], i * 6);
          const a = 0.35 + Math.random() * 0.65;
          col.set([0.78, 0.82, 0.88, a, 0.78, 0.82, 0.88, 0], i * 8);
        }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 4));
        this.rainFx = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.35, depthWrite: false }));
        this.rainFx.frustumCulled = false; this.root.add(this.rainFx);
        // splashes: small rings on the ground, each lives ~0.25 s
        const M = d.mobile ? 160 : 420, sp = new Float32Array(M * 3);
        const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
        const c = document.createElement('canvas'); c.width = c.height = 32; const g2 = c.getContext('2d');
        g2.strokeStyle = 'rgba(255,255,255,0.9)'; g2.lineWidth = 2; g2.beginPath(); g2.ellipse(16, 20, 12, 5, 0, 0, Math.PI * 2); g2.stroke();
        g2.fillStyle = 'rgba(255,255,255,0.8)'; g2.fillRect(15, 6, 2, 8);
        this.splashFx = new THREE.Points(sg, new THREE.PointsMaterial({ map: new THREE.CanvasTexture(c), size: 0.16, transparent: true, opacity: 0.3, depthWrite: false, color: 0xcfd8e2 }));
        this.splashFx.frustumCulled = false; this.splashLife = new Float32Array(M); this.root.add(this.splashFx);
      }
      const rf = this.rainFx, p = rf.geometry.attributes.position.array, cam = d.camera.position;
      const snowing = E.snow > E.rain, fall = (snowing ? 1.6 : 11) * dt, drift = snowing ? Math.sin(this.d.time() * 0.7) * 0.6 * dt : -0.7 * fall * 0.06;
      for (let i = 0; i < p.length; i += 6) {
        p[i + 1] -= fall; p[i + 4] -= fall; p[i] += drift; p[i + 3] += drift;
        if (p[i + 1] < -6) { p[i + 1] += 30; p[i + 4] += 30; }
      }
      rf.geometry.attributes.position.needsUpdate = true;
      rf.position.set(cam.x, cam.y - 9, cam.z);
      rf.scale.set(1, snowing ? 0.18 : 1, 1);
      rf.material.opacity = (snowing ? 0.9 : 0.32) * R; rf.visible = true;
      const sf = this.splashFx; sf.visible = !snowing && E.rain > 0.2;
      if (sf.visible) {
        const sp = sf.geometry.attributes.position.array, life = this.splashLife, gy = (this.state && this.state.gy) || groundY(cam.x, cam.z);
        for (let i = 0; i < life.length; i++) {
          life[i] -= dt;
          if (life[i] <= 0) { life[i] = 0.12 + Math.random() * 0.25; const ang = Math.random() * 6.283, r = 2 + Math.random() * 24; sp[i * 3] = cam.x + Math.cos(ang) * r; sp[i * 3 + 2] = cam.z + Math.sin(ang) * r; sp[i * 3 + 1] = groundY(sp[i * 3], sp[i * 3 + 2]) + (this.state && this.state.lev ? 0 : 0) + 0.06 + (gy - groundY(cam.x, cam.z)); }
        }
        sf.geometry.attributes.position.needsUpdate = true;
        sf.material.opacity = 0.28 * E.rain;
      }
    } else if (this.rainFx) { this.rainFx.visible = false; this.splashFx.visible = false; }
  }

  // seasons: deciduous crowns green (spring / summer), yellow-orange (autumn), bare in winter (a thin grey-brown
  // twig mass instead of leaves); evergreen junipers keep their colour
  applySeason(season, snow) {
    const key = season + (snow > 0.5 ? 's' : '');
    if (this.seasonKey === key) return;
    this.seasonKey = key;
    const m = this.mats.crown; if (!m) return;
    // winter: no leaves. Deciduous crowns are hidden and the real branch structure (trees.js) stays
    const bare = season === 'winter';
    this.root.traverse((o) => { if (o.isInstancedMesh && o.material === m && o.userData.deciduous !== false) o.visible = !bare; });
    this.bareCrowns = bare;
    if (bare) m.color.setRGB(1, 1, 1);
    else if (season === 'autumn') m.color.setRGB(1.5, 1.05, 0.45);
    else if (season === 'spring') m.color.setRGB(1.08, 1.12, 1.0);
    else m.color.setRGB(1, 1, 1);
    m.needsUpdate = true;
  }

  // for the phone / HUD: clock, date, season, weather, sunrise and sunset
  envInfo() {
    const E = this.env; if (!E || !E.date) return { clock: '' };
    const h = Math.floor(E.hour), mi = Math.floor((E.hour - h) * 60), T = E.date;
    const L = getLang();
    const DAYS = { uz: ['Yakshanba', 'Dushanba', 'Seshanba', 'Chorshanba', 'Payshanba', 'Juma', 'Shanba'], ru: ['Воскресенье', 'Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота'], en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] }[L];
    const MONTHS = { uz: ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'], ru: ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'], en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'] }[L];
    const fmt = (x) => `${String(Math.floor(x)).padStart(2, '0')}:${String(Math.floor((x % 1) * 60)).padStart(2, '0')}`;
    const W = { clear: 'Ochiq', rain: "Yomg'ir", snow: 'Qor', cloudy: 'Bulutli' }, SEASON = { winter: 'Qish', spring: 'Bahor', summer: 'Yoz', autumn: 'Kuz' };
    const day = L === 'uz' ? `${T.day}-${MONTHS[T.month - 1]}` : L === 'ru' ? `${T.day} ${MONTHS[T.month - 1]}` : `${T.day} ${MONTHS[T.month - 1]}`;
    const wn = t(W[E.weather.kind] || ''), sn = t(SEASON[E.season]);
    return {
      clock: `${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')} · ${DAYS[T.dow]}, ${day} · ${sn} · ${wn} ${Math.round(E.weather.temp)}°`,
      weatherKind: E.weather.kind, night: (E.hour < E.sunrise || E.hour > E.sunset),
      seasonName: sn, weatherName: `${wn}, ${Math.round(E.weather.temp)}°C${E.ice ? ' · ' + t("yo'lda muz") : ''}`,
      sun: `${t('chiqishi')} ${fmt(E.sunrise)} · ${t('botishi')} ${fmt(E.sunset)}`,
    };
  }

  // ------------------------------------------------------------ per frame
  update(dt) {
    this.updateCells();
    this.updateEnv(dt);
    const ck = this.key(Math.floor(this.state.x / CELL), Math.floor(this.state.z / CELL));
    if (!this.cells.has(ck)) {
      // the first cells are still downloading: hold the car, keep the picture alive
      if (!this.loadingShown) { this.loadingShown = true; this.d.ui.popup('TOSHKENT XARITASI YUKLANMOQDA…'); }
      // (only when the map could not be downloaded at all: a slow computer that is still building cells keeps going)
      if (!this.everLoaded && !this.gotData && performance.now() - this.startedAt > 15000 && this.d.fallbackCity) { this.d.fallbackCity(); return; }
      this.updateCamera(dt, -Math.sin(this.state.yaw), -Math.cos(this.state.yaw));
      this.sky.position.copy(this.d.camera.position);
      return;
    }
    this.everLoaded = true;
    super.update(dt);
    this.updateCameras(dt);
    this.updateBelt(dt);
    this.rememberPos(dt);
    this.updateFuel(dt);
    this.updatePlayerSignal(dt);
  }

  // ------------------------------------------------------------ speed cameras
  // A camera checks the cars that cross its line in a monitored direction. Above the limit: one fine for
  // that pass (amounts are game values, not the legal ones). The limit of the road you are on is shown next
  // to the speedometer whenever the map knows it.
  updateCameras(dt) {
    const s = this.state; if (!s) return;
    this.camState = this.camState || new Map();
    const fx = -Math.sin(s.yaw), fz = -Math.cos(s.yaw), kmh = Math.round(Math.abs(s.v) * 3.6);
    // the limit here: a posted limit on the road, else 30 near a school / kindergarten, else 60 (YHQ 77, 78)
    this.schoolTick = (this.schoolTick || 0) - dt;
    if (this.schoolTick <= 0) {
      this.schoolTick = 1;
      this.nearSchool = false;
      for (const cell of this.cells.values()) if (cell && cell.pois) for (const p of cell.pois) if ((p[0] === 'maktab' || p[0] === "bog'cha") && (p[2] - s.x) ** 2 + (p[3] - s.z) ** 2 < 300 * 300) { this.nearSchool = true; break; }
    }
    let lim = this.roadHere && this.roadHere.limit ? this.roadHere.limit : defaultLimit({ nearSchool: this.nearSchool });
    this.limitHere = lim;
    const pass = (cam, key, tx, tz, rx, rz, width, onPass) => {
      const along = rx * tx + rz * tz, lat = Math.abs(rx * tz - rz * tx);
      if (along > -150 && along < 5 && lat < width / 2 + 4 && fx * tx + fz * tz > 0.5 && cam.limit) lim = cam.limit;   // approaching it
      const st = this.camState.get(key) || { prev: along, last: -1e9 };
      const now = this.d.time();
      if (st.prev < 0 && along >= 0 && lat < width / 2 + 4 && fx * tx + fz * tz > 0.5 && s.v > 0.5 && now - st.last > 8) { st.last = now; onPass(); }
      st.prev = along;
      this.camState.set(key, st);
    };
    // OpenStreetMap speed cameras (community data): drawn and logged, never fined
    for (const cell of this.cells.values()) {
      if (!cell || !cell.cameras) continue;
      for (const cam of cell.cameras) {
        const rx = s.x - cam.x, rz = s.z - cam.z;
        if (Math.abs(rx) > 160 || Math.abs(rz) > 160) continue;
        cam.dirs.forEach(([tx, tz], di) => pass(cam, cam.id + ':' + di, tx, tz, rx, rz, cam.width, () => this.camLog && this.camLog.push({ id: cam.id, src: 'osm', kmh, limit: cam.limit, fined: false })));
      }
    }
    // official cameras (MIA dataset 1-008-0027): speed fines only at radar devices
    for (const cam of this.officialCams()) {
      const rx = s.x - cam.x, rz = s.z - cam.z;
      if (Math.abs(rx) > 200 || Math.abs(rz) > 200) continue;
      if (!cam.ready) this.placeOfficialCam(cam);
      if (!cam.ready) continue;
      cam.dirs.forEach(([tx, tz], di) => pass(cam, cam.id + ':' + di, tx, tz, rx, rz, cam.width, () => this.cameraPass(cam, kmh)));
    }
    this.d.ui.setLimit && this.d.ui.setLimit(lim);
  }

  officialCams() {
    if (this.offCams) return this.offCams;
    if (!RULES.cameras) return [];
    this.offCams = RULES.cameras.cameras.map((c) => ({ ...c, id: c.id, ready: false, dirs: [], width: 8, limit: 0 }));
    return this.offCams;
  }

  // put an official camera beside the road nearest its coordinates (the dataset gives a point, no direction):
  // it watches both directions of that road (one on a one-way road); the limit is that road's
  placeOfficialCam(cam) {
    let best = null, bd = 60 * 60;
    for (const cell of this.cells.values()) if (cell) for (const sg of cell.roads) {
      const dx = sg.bx - sg.ax, dz = sg.bz - sg.az, l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((cam.x - sg.ax) * dx + (cam.z - sg.az) * dz) / l2));
      const d2 = (sg.ax + dx * t - cam.x) ** 2 + (sg.az + dz * t - cam.z) ** 2;
      if (d2 < bd) { bd = d2; best = { sg, t, px: sg.ax + dx * t, pz: sg.az + dz * t, tx: dx / Math.sqrt(l2), tz: dz / Math.sqrt(l2) }; }
    }
    if (!best) return;
    const { sg, px, pz, tx, tz } = best;
    cam.ready = true; cam.x = px; cam.z = pz; cam.width = sg.width || 8;
    cam.dirs = sg.oneway ? [[tx, tz]] : [[tx, tz], [-tx, -tz]];
    cam.limit = sg.limit || defaultLimit();
    cam.radar = (cam.enforce || []).includes('speed');
    // the mast on the right kerb of the first direction, the head over the road
    const side = cam.width / 2 + 1.3, mx = px - tz * side, mz = pz + tx * side, g = groundY(mx, mz);
    const grp = new THREE.Group(), ux = (px - mx) / side, uz = (pz - mz) / side;
    const metal = new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.5, metalness: 0.6 }), white = new THREE.MeshStandardMaterial({ color: 0xeceff1, roughness: 0.4 });
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 6.2, 8), metal); pole.position.y = 3.1; grp.add(pole);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, side), metal); arm.position.set(ux * side / 2, 6.1, uz * side / 2); arm.rotation.y = Math.atan2(ux, uz); grp.add(arm);
    for (const [hx, hz] of cam.dirs) {
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.38, 0.75), white);
      head.position.set(ux * (side - 0.4), 5.75, uz * (side - 0.4)); head.rotation.y = Math.atan2(hx, hz); grp.add(head);
    }
    grp.position.set(mx, g, mz);
    this.root.add(grp);
    cam.mesh = grp;
  }

  // a pass over an official camera's line: a fine only for speed, only at a radar device, only over the limit
  cameraPass(cam, kmh) {
    const over = kmh - cam.limit;
    this.camLog = this.camLog || [];
    const fineInfo = cam.radar && over > 0 ? fineFor('speed', over) : null;
    this.camLog.push({ id: cam.id, src: 'official', type: cam.device_type, kmh, limit: cam.limit, fined: !!fineInfo });
    if (!fineInfo) return;
    const fine = fineInfo.amount;
    // a fine record in the player's profile (outstanding until paid from the bank / fines app); the key is one
    // per camera, direction and pass, so the same pass can never be fined twice
    const rec = profile.addFine({ key: `${cam.id}:${Math.floor(this.d.time() / 8)}`, type: 'speed', typeName: 'Tezlikni oshirish', article: fineInfo.article,
      amount: fine, kmh, limit: cam.limit, where: `${cam.location} (${cam.district})`, device: cam.device_type, camId: cam.id, source: 'IIV ochiq ma\'lumotlari 1-008-0027', simulatedAmount: false, bhm: fineInfo.bhm,
      vehicle: this.state && this.state.def ? this.state.def.name : '' });
    if (!rec) return;
    this.d.ui.fine && this.d.ui.fine({ kmh, limit: cam.limit, fine, total: profile.outstanding(), article: fineInfo.article });
  }

  // a sidewalk for a pedestrian: beside a collector or main road 30-130 m away, mid-sidewalk
  sidewalkSpot(x, z) {
    // one in five new pedestrians is someone about to use a zebra crossing near the player (YHQ 109-111)
    const crossing = this.people ? this.people.list.filter((p) => p.alive && p.cross).length : 0;
    if (crossing < 6 && Math.random() < 0.12) {
      const zs = [];
      for (const cell of this.cells.values()) if (cell && cell.zebras) for (const zb of cell.zebras) { const d2 = (zb.x - x) ** 2 + (zb.z - z) ** 2; if (d2 > 400 && d2 < 110 * 110) zs.push(zb); }
      if (zs.length) {
        const zb = zs[Math.floor(Math.random() * zs.length)], hw = zb.width / 2 + 1.6, sd = Math.random() < 0.5 ? 1 : -1;
        const rx = -zb.fz * sd, rz = zb.fx * sd;                     // across the road
        let canGo = null;
        if (zb.signal) {
          // a signal-controlled crossing: walk when the cars on this road have red
          const sg = this.signalList.reduce((b, q) => { const d2 = (q.x - zb.x) ** 2 + (q.z - zb.z) ** 2; return d2 < (b ? b.d2 : 60 * 60) ? { q, d2 } : b; }, null);
          const axis = Math.abs(zb.fx) > Math.abs(zb.fz) ? 'ew' : 'ns';
          if (sg) canGo = () => { const st = this.lightAt(sg.q, axis); return st === 'r'; };
        }
        return { ax: zb.x - rx * hw, az: zb.z - rz * hw, bx: zb.x + rx * hw, bz: zb.z + rz * hw, cross: true, canGo };
      }
    }
    // the pedestrian network (walknet.js): rebuilt when the loaded cells change
    const built = [...this.cells.values()].filter(Boolean);
    if (!this.walkNet || this.walkNetN !== built.length || this.walkNetFocus !== this.focus) {
      this.walkNetN = built.length; this.walkNetFocus = this.focus;
      this.walkNet = new WalkNet().build(built, { zebraGo: (zb) => this.zebraGo(zb), crossGo: (cx, cz, sig) => this.zebraGo({ x: cx, z: cz, signal: sig, fx: 1, fz: 0, width: 0 }, true) });
      if (this.people) this.people.gapClear = (gx, gz) => this.gapClear(gx, gz);
    }
    const e = this.walkNet.spot(x, z);
    if (e) return { edge: e, net: this.walkNet };
    const near = [];
    for (const cell of this.cells.values()) {
      if (!cell) continue;                       // off the map edge: an empty cell
      for (const r of cell.roads) {
        if (r.oa || r.ob) continue;                // no pavement on bridges, ramps, underpasses
        const mx = (r.ax + r.bx) / 2 - x, mz = (r.az + r.bz) / 2 - z, d2 = mx * mx + mz * mz;
        if (d2 > 900 && d2 < 130 * 130 && r.len > 20) near.push(r);
      }
    }
    if (!near.length) return null;
    const r = near[Math.floor(Math.random() * near.length)];
    // on a divided road the pavement is only on the right; the left is the planted median
    const off = ((r.width || ROAD_W[r.kind]) / 2 + WALK * 0.5) * (r.median || Math.random() < 0.5 ? 1 : -1);
    const nx = -(r.bz - r.az) / r.len * off, nz = (r.bx - r.ax) / r.len * off;
    // the pavement stops 7 m short of each end: people don't stroll across the side street at a junction
    const ux = (r.bx - r.ax) / r.len * 7, uz = (r.bz - r.az) / r.len * 7;
    return { ax: r.ax + nx + ux, az: r.az + nz + uz, bx: r.bx + nx - ux, bz: r.bz + nz - uz };
  }

  // a signal-controlled zebra: walkers go when the cars on that road have red; others: when no car is close
  zebraGo(zb, osm = false) {
    if (!zb.signal) return () => this.gapClear(zb.x, zb.z);
    const sg = this.signalList.reduce((b, q) => { const d2 = (q.x - zb.x) ** 2 + (q.z - zb.z) ** 2; return d2 < (b ? b.d2 : 60 * 60) ? { q, d2 } : b; }, null);
    // an OSM crossing way has no road direction here: walk when the nearest signal's axis is red AND no car is close
    if (osm) return sg ? () => this.gapClear(zb.x, zb.z) && (this.lightAt(sg.q, 'ns') === 'r' || this.lightAt(sg.q, 'ew') === 'r') : () => this.gapClear(zb.x, zb.z);
    const axis = Math.abs(zb.fx) > Math.abs(zb.fz) ? 'ew' : 'ns';
    return sg ? () => this.lightAt(sg.q, axis) === 'r' : () => this.gapClear(zb.x, zb.z);
  }

  // no moving car (the player, AI, other players) within 25 m of a crossing point
  gapClear(x, z) {
    const s = this.state;
    if (s && Math.abs(s.v) > 0.5 && (s.x - x) ** 2 + (s.z - z) ** 2 < 625) return false;
    for (const c of [...this.cars, ...(this.extraCars || [])]) if (c.speed > 0.5 && (c.x - x) ** 2 + (c.z - z) ** 2 < 625) return false;
    return true;
  }

  streetName(x, z) {
    // the street the car is on (OSM name), else the nearest named stop
    let road = null, rd = 30 * 30;
    for (const cell of this.cells.values()) {
      if (!cell || !cell.named) continue;
      for (const sg of cell.named) {
        if (Math.abs(sg.ax - x) > sg.len + 40 || Math.abs(sg.az - z) > sg.len + 40) continue;
        const dx = sg.bx - sg.ax, dz = sg.bz - sg.az, l2 = dx * dx + dz * dz || 1;
        const t = Math.max(0, Math.min(1, ((x - sg.ax) * dx + (z - sg.az) * dz) / l2));
        const d2 = (sg.ax + dx * t - x) ** 2 + (sg.az + dz * t - z) ** 2;
        if (d2 < rd) { rd = d2; road = sg; }
      }
    }
    this.roadHere = road;
    if (road && road.name) return road.name;
    let best = null, bd = 150 * 150;
    for (const cell of this.cells.values()) {
      if (!cell) continue;
      for (const o of cell.objects) {
        if (!o.name) continue;
        const d = (o.x - x) ** 2 + (o.z - z) ** 2;
        if (d < bd) { bd = d; best = o; }
      }
    }
    if (!best) return 'Toshkent';
    return (best.type === 'bus' ? '' : 'Metro · ') + best.name;
  }

  drawMinimap() {
    if (!this.mmCtx) return;
    this.mmTick = (this.mmTick || 0) + 1;
    if (this.mmTick % 3) return;
    const g = this.mmCtx, s = this.state, D = g.canvas.width, R = D / 2;
    const view = 260, k = R / view;
    g.clearRect(0, 0, D, D);
    g.save();
    g.beginPath(); g.arc(R, R, R - 2, 0, Math.PI * 2); g.clip();
    g.fillStyle = '#3a3f47'; g.fillRect(0, 0, D, D);
    g.translate(R, R); g.rotate(s.yaw); g.scale(k, k); g.translate(-s.x, -s.z);
    g.lineCap = 'round';
    const lim = view * 1.5;
    for (const cell of this.cells.values()) {
      if (!cell || !cell.segs) continue;
      for (const [kind, segs] of cell.segs) {
        g.strokeStyle = kind === 2 ? '#f3e3a6' : kind === 1 ? '#d9dde3' : '#8e949d';
        g.lineWidth = ROAD_W[kind] * (kind === 0 ? 1 : 1.3);
        g.beginPath();
        for (const [ax, az, bx, bz] of segs) {
          if (Math.abs(ax - s.x) > lim || Math.abs(az - s.z) > lim) continue;
          g.moveTo(ax, az); g.lineTo(bx, bz);
        }
        g.stroke();
      }
      for (const o of cell.objects) {
        if (Math.abs(o.x - s.x) > lim || Math.abs(o.z - s.z) > lim) continue;
        g.fillStyle = o.type === 'bus' ? '#3d9bff' : '#e53935';
        g.beginPath(); g.arc(o.x, o.z, 6, 0, Math.PI * 2); g.fill();
      }
    }
    // the taxi / navigation route ahead of the car
    if (this.taxiRoute) {
      const r = this.taxiRoute, P = r.pts;
      g.strokeStyle = r.color; g.lineWidth = 9; g.lineJoin = 'round';
      g.beginPath();
      for (let j = Math.max(0, r.from); j < P.length; j++) { if (j === Math.max(0, r.from)) g.moveTo(s.x, s.z); g.lineTo(P[j][0], P[j][1]); }
      g.stroke();
    }
    if (this.taxiTarget) {
      const dx = this.taxiTarget.x - s.x, dz = this.taxiTarget.z - s.z;
      const clamp = Math.min(1, (view - 22) / (Math.hypot(dx, dz) || 1));
      g.fillStyle = '#' + (this.taxiTarget.color || 0x39e2ae).toString(16).padStart(6, '0'); g.strokeStyle = '#162c32'; g.lineWidth = 4;
      g.beginPath(); g.arc(s.x + dx * clamp, s.z + dz * clamp, 10, 0, Math.PI * 2); g.fill(); g.stroke();
    }
    g.fillStyle = '#ffffff';
    for (const c of this.cars) g.fillRect(c.x - 3, c.z - 3, 6, 6);
    g.restore();
    g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 4;
    g.beginPath(); g.arc(R, R, R - 3, 0, Math.PI * 2); g.stroke();
    const nx = R + Math.sin(s.yaw) * (R - 18), ny = R - Math.cos(s.yaw) * (R - 18);
    g.fillStyle = '#ffffff'; g.font = 'bold 22px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('N', nx, ny);
    g.fillStyle = '#ffd400'; g.strokeStyle = '#3a2f00'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(R, R - 16); g.lineTo(R + 11, R + 12); g.lineTo(R, R + 6); g.lineTo(R - 11, R + 12); g.closePath(); g.fill(); g.stroke();
  }
}
