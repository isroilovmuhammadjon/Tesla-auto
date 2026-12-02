// Other players' cars in the Tashkent city room (multiplayer mode 'city'). Each player drives their own
// car from their own saved profile; only the car's place, heading, speed, model, paint, brake, turn
// signal and headlights are sent (about 15 times a second). Nothing about money, cars owned or homes
// leaves the device.
import * as THREE from 'three';
import { createUzCar } from './uzcars.js?v=fe3e8c1e';
import { groundY } from './terrain.js?v=fe3e8c1e';

const MODELS = ['cobalt', 'gentra', 'nexia', 'spark', 'damas', 'malibu'];

function label(text) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(12,15,20,.72)'; g.beginPath(); g.roundRect(4, 8, 248, 48, 14); g.fill();
  g.font = '600 28px Inter, system-ui, sans-serif'; g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(String(text).slice(0, 16), 128, 33);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  s.scale.set(2.8, 0.7, 1);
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
    for (const sx of [-1, 1]) { const l = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), lampMat); l.position.set(sx * (car.halfW - 0.28), 0.72, -car.halfL + 0.02); lamps.add(l); }
    lamps.visible = false; car.mesh.add(lamps);
    car.mesh.visible = false;
    this.root.add(car.mesh);
    const r = { id, model, color, car, tag, lamps, last: null, x: 0, y: 0, z: 0, yaw: 0 };
    this.cars.set(id, r);
    return r;
  }

  update(dt) {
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
    }
  }

  remove(id) {
    const r = this.cars.get(id); if (!r) return;
    this.root.remove(r.car.mesh); r.tag.material.map.dispose(); r.tag.material.dispose();
    this.cars.delete(id);
  }

  clear() { for (const id of [...this.cars.keys()]) this.remove(id); }
  get count() { let n = 0; for (const r of this.cars.values()) if (r.car.mesh.visible) n++; return n; }
}
