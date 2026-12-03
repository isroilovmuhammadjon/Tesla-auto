// The detailed Malibu (the user's textured model, scripts/cars/import_malibu_hq.py -> models/malibu-hq.glb):
// used for the player's sedan and the Malibus in traffic when it loads; the older built-in bodies stay as
// the fallback. Paint takes the game's paint material (so colours and the colour picker still work), the
// tail-lamp faces get their own glowing material per car (brake lights), the wheel is one mesh copied to
// all four corners (mirrored on the right) and spun / steered by the game.
import * as THREE from 'three';
import { loadGLBFull } from './glb.js?v=ac29bd27';

// Loaded in the background (it used to be a top-level await: the whole game waited for this 2.6 MB file before
// starting, and a stalled download kept the loading screen up for ever). Until it arrives, Malibus use the
// built-in body; MALIBU_HQ is a live binding, so cars made after it loaded get the detailed model.
export let MALIBU_HQ = null;
export const malibuReady = (async () => {
  const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = setTimeout(() => ctl && ctl.abort(), 20000);
  try {
    const parts = await loadGLBFull('models/malibu-hq.glb?v=20261202a', ctl ? ctl.signal : undefined);
    if (parts && parts.body && parts.paint && parts.wheel) MALIBU_HQ = parts;
  } catch (e) { console.warn('malibu-hq', e); }
  clearTimeout(timer);
  return MALIBU_HQ;
})();
// measured on the model: wheel centres (game z), half track, tyre radius
export const HQ_WHEEL = { front: -1.477, rear: 1.319, track: 0.7856, R: 0.331 };

// a car body: Group with the textured parts; paintMat replaces the model's paint
export function hqBody(paintMat) {
  const P = MALIBU_HQ, g = new THREE.Group();
  const tail = P.lamps.materials[P.lamps.names.indexOf('tail')].clone();
  tail.emissive = new THREE.Color(0.55, 0.02, 0.03); tail.emissiveMap = tail.map; tail.emissiveIntensity = 0.5;
  const head = P.lamps.materials[P.lamps.names.indexOf('head')];
  if (!head.userData.lit) { head.userData.lit = true; head.emissive = new THREE.Color(0.35, 0.36, 0.38); head.emissiveMap = head.map; head.emissiveIntensity = 1; }
  const mk = (part, mats) => { const o = new THREE.Mesh(part.geometry, mats); o.castShadow = true; g.add(o); return o; };
  const paint = mk(P.paint, paintMat);
  mk(P.body, P.body.materials);
  mk(P.lamps, P.lamps.materials.map((m, i) => (P.lamps.names[i] === 'tail' ? tail : m))).castShadow = false;
  const glass = mk(P.lamps2, P.lamps2.materials); glass.castShadow = false;
  return { group: g, paint, tail, glass };
}

export function hqWheel(side) {
  const o = new THREE.Mesh(MALIBU_HQ.wheel.geometry, MALIBU_HQ.wheel.materials);
  o.castShadow = true;
  if (side > 0) o.scale.x = -1;      // the model's wheel is the left one
  return o;
}
