// Other players' cars in the Tashkent city room (multiplayer mode 'city'). Each player drives their own
// car from their own saved profile; only the car's place, heading, speed, model, paint, brake, turn
// signal and headlights are sent (about 15 times a second). Nothing about money, cars owned or homes
// leaves the device.
import * as THREE from 'three';
import { createUzCar } from './uzcars.js?v=30bb9d6c';
import { groundY } from './terrain.js?v=30bb9d6c';

export const MODELS = ['cobalt', 'gentra', 'nexia', 'spark', 'damas', 'malibu'];

function label(text) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(12,15,20,.72)'; g.beginPath(); g.roundRect(4, 8, 248, 48, 14); g.fill();
  g.font = '600 28px Inter, system-ui, sans-serif'; g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(String(text).slice(0, 16), 128, 33);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  // drawn over everything (no depth test) and kept readable far away: update() grows it with distance
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false }));
  s.scale.set(2.8, 0.7, 1); s.renderOrder = 20;
  return s;
}

export class CityRemotes {
  constructor(root, nameOf) { this.root = root; this.nameOf = nameOf; this.cars = new Map(); this.time = 0; }

  onState(m) {
    const model = MODELS.includes(m.model) ? m.model : 'cobalt';
    let r = this.cars.get(m.id);
    if (r && (r.model !== model || r.color !== m.color)) { this.remove(m.id); r = null; }
    if (!r) r = this.make(m.id, model, m.color);
    const first = !r.last;
    r.last = { x: +m.x || 0, y: +m.y || 0, z: +m.z || 0, yaw: +m.yaw || 0, v: +m.v || 0, brake: !!m.brake, sig: m.sig | 0, lights: !!m.lights, recv: performance.now() };
    if (first) { r.x = r.last.x; r.y = r.last.y; r.z = r.last.z; r.yaw = r.last.yaw; }
  }

  make(id, model, color) {
    const car = createUzCar(model);
    if (typeof color === 'number') {
      const mat = car.bodyMeshes[0].material.clone(); mat.color.setHex(color);
      for (const o of car.bodyMeshes) o.material = mat;
      if (car.cabinPaint) car.cabinPaint(mat);
    } else car.setColor();
    const tag = label(this.nameOf(id)); tag.position.set(0, car.height + 0.9, 0); car.mesh.add(tag);
    // headlights: two lamp glows at the front corners, shown when that player has the lights on
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xfff4d6 });
    const lamps = new THREE.Group();
    for (const sx of [-1, 1]) { const l = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), lampMat); l.position.set(sx * (car.halfW - 0.3), 0.6, -car.halfL - 0.02); lamps.add(l); }
    lamps.visible = false; car.mesh.add(lamps);
    car.mesh.visible = false;
    this.root.add(car.mesh);
    const r = { id, model, color, car, tag, lamps, last: null, x: 0, y: 0, z: 0, yaw: 0 };
    this.cars.set(id, r);
    return r;
  }

  update(dt, cam = null) {
    this.time += dt;
    const now = performance.now(), k = 1 - Math.exp(-dt * 10);
    for (const r of this.cars.values()) {
      const s = r.last; if (!s) continue;
      const age = (now - s.recv) / 1000;
      if (age > 3) { r.car.mesh.visible = false; continue; }          // paused or dropped
      const a = Math.min(age, 0.4), tx = s.x - Math.sin(s.yaw) * s.v * a, tz = s.z - Math.cos(s.yaw) * s.v * a;
      r.x += (tx - r.x) * k; r.z += (tz - r.z) * k; r.y += (s.y - r.y) * k;
      let dy = s.yaw - r.yaw; while (dy > Math.PI) dy -= 2 * Math.PI; while (dy < -Math.PI) dy += 2 * Math.PI; r.yaw += dy * k;
      const m = r.car.mesh; m.visible = true;
      m.position.set(r.x, (Number.isFinite(r.y) ? r.y : groundY(r.x, r.z)) + 0.02, r.z);   // the sender's road height (bridges, underpasses)
      m.rotation.set(0, r.yaw, 0);
      r.car.setBrake(s.brake);
      r.car.setBlink(s.sig !== 0 && Math.floor(this.time * 2.6) % 2 === 0);
      r.lamps.visible = s.lights;
      // name tag: about the same size on screen from 10 m to 150 m, hidden beyond 400 m
      if (cam) { const d = cam.position.distanceTo(m.position), k = Math.max(1, Math.min(6, d / 14)); r.tag.scale.set(2.8 * k, 0.7 * k, 1); r.tag.visible = d < 400; }
    }
  }

  // other players' cars as solid obstacles for the local car and the AI (osmcity.extraCars)
  obstacles(out = []) {
    for (const r of this.cars.values()) {
      if (!r.car.mesh.visible || !r.last) continue;
      const lev = r.y - groundY(r.x, r.z);
      out.push({ x: r.x, z: r.z, yaw: r.yaw, halfW: r.car.halfW, halfL: r.car.halfL, height: r.car.height, lev, speed: Math.abs(r.last.v), dirX: -Math.sin(r.yaw), dirZ: -Math.cos(r.yaw), remote: true });
    }
    return out;
  }
  get(id) { return this.cars.get(id); }

  remove(id) {
    const r = this.cars.get(id); if (!r) return;
    this.root.remove(r.car.mesh); r.tag.material.map.dispose(); r.tag.material.dispose();
    this.cars.delete(id);
  }

  clear() { for (const id of [...this.cars.keys()]) this.remove(id); }
  get count() { let n = 0; for (const r of this.cars.values()) if (r.car.mesh.visible) n++; return n; }
}

// AI traffic shared from the host's game (room mode 'city'). The host sends its AI cars 5 times a second; a
// guest near the host (450 m) turns its own traffic off and draws these instead, so both players see the same
// cars in the same places. Cars are interpolated like the players' cars and are solid for the guest's car.
export class SharedTraffic {
  constructor(root) { this.root = root; this.cars = new Map(); this.pool = {}; this.at = 0; this.active = false; this.time = 0; }

  onTraffic(m) {
    this.at = performance.now();
    const seen = new Set();
    for (const [id, mi, col, taxi, x, z, yaw, v, lev, sig] of m.cars) {
      seen.add(id);
      const model = MODELS[mi] || 'cobalt';
      let r = this.cars.get(id);
      if (r && (r.model !== model || r.col !== col)) { this.drop(id); r = null; }
      if (!r) {
        const car = (this.pool[model] && this.pool[model].pop()) || createUzCar(model);
        if (!car.mesh.parent) this.root.add(car.mesh);
        const mat = car.bodyMeshes[0].material.clone(); mat.color.setHex(col);
        for (const o of car.bodyMeshes) o.material = mat; if (car.cabinPaint) car.cabinPaint(mat);
        if (car.setTaxi) car.setTaxi(!!taxi);
        r = { id, model, col, car, x, z, yaw, lev, last: null };
        this.cars.set(id, r);
      }
      r.last = { x, z, yaw, v, lev, sig, recv: this.at };
    }
    for (const id of [...this.cars.keys()]) if (!seen.has(id)) this.drop(id);
  }

  drop(id) {
    const r = this.cars.get(id); if (!r) return;
    r.car.mesh.visible = false;
    (this.pool[r.model] || (this.pool[r.model] = [])).push(r.car);
    this.cars.delete(id);
  }

  fresh() { return performance.now() - this.at < 2500; }

  update(dt, show) {
    this.time += dt;
    this.active = show && this.fresh();
    const now = performance.now(), k = 1 - Math.exp(-dt * 8);
    for (const r of this.cars.values()) {
      const m = r.car.mesh;
      if (!this.active || !r.last) { m.visible = false; continue; }
      const s = r.last, a = Math.min((now - s.recv) / 1000, 0.5);
      const tx = s.x - Math.sin(s.yaw) * s.v * a, tz = s.z - Math.cos(s.yaw) * s.v * a;
      r.x += (tx - r.x) * k; r.z += (tz - r.z) * k; r.lev += (s.lev - r.lev) * k;
      let dy = s.yaw - r.yaw; while (dy > Math.PI) dy -= 2 * Math.PI; while (dy < -Math.PI) dy += 2 * Math.PI; r.yaw += dy * k;
      m.visible = true;
      m.position.set(r.x, groundY(r.x, r.z) + r.lev + 0.02, r.z);
      m.rotation.set(0, r.yaw, 0);
      r.car.setBrake(s.v < 1);
      r.car.setBlink(s.sig !== 0 && Math.floor(this.time * 2.6) % 2 === 0);
    }
  }

  obstacles(out = []) {
    if (!this.active) return out;
    for (const r of this.cars.values()) if (r.last) out.push({ x: r.x, z: r.z, yaw: r.yaw, halfW: r.car.halfW, halfL: r.car.halfL, height: r.car.height, lev: r.lev, speed: r.last.v, dirX: -Math.sin(r.yaw), dirZ: -Math.cos(r.yaw), shared: true });
    return out;
  }

  clear() { for (const id of [...this.cars.keys()]) this.drop(id); this.at = 0; this.active = false; }
}

// what the host sends: its AI cars as compact rows (see SharedTraffic.onTraffic and lanroom.cleanTraffic)
export function trafficRows(cars) {
  const out = [];
  for (const c of cars) {
    if (!c.nid) continue;
    out.push([c.nid, Math.max(0, MODELS.indexOf(c.type)), c.paintHex | 0, c.isTaxi ? 1 : 0, +c.x.toFixed(2), +c.z.toFixed(2), +c.yaw.toFixed(3), +(c.speed || 0).toFixed(2), +(c.lev || 0).toFixed(2), c.signal || 0]);
  }
  return out;
}
