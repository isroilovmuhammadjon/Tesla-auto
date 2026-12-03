// A multiplayer room that runs inside the game itself, so a phone can host without a laptop.
// Same protocol as server/mp_server.py. Remote players reach it through the native LanHost
// plugin (Android WebSocket server); the hosting player is connected through an in-memory socket.

const MAX_PLAYERS = 8;
const MODELS = ['cobalt', 'gentra', 'nexia', 'spark', 'damas', 'malibu'];

// ---------- validation (the host's game is the room's authority): every message from a player is checked
// and rebuilt from known fields before anything is forwarded, so a modified client cannot send other players
// extra data, scripts in names, impossible positions or a flood of messages.
const num = (v, lo, hi, d = 0) => { v = Number(v); return Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d; };
export function cleanName(v) {
  // letters, digits, spaces and simple punctuation only (no control characters, no markup)
  const s = String(v || '').normalize('NFC').replace(/[^\p{L}\p{N} ._'-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16);
  return s || 'Player';
}
const V_MAX = 75;          // m/s (270 km/h): faster than any car in the game
export function cleanState(m, p, now = Date.now()) {
  if (m.city) {
    const o = { t: 'state', city: 1, x: num(m.x, -60000, 60000), y: num(m.y, -60, 400), z: num(m.z, -60000, 60000), yaw: num(m.yaw, -50, 50),
      v: num(m.v, -V_MAX, V_MAX), model: MODELS.includes(m.model) ? m.model : 'cobalt', color: num(m.color, 0, 0xffffff) | 0,
      brake: !!m.brake, sig: Math.sign(num(m.sig, -1, 1)), lights: !!m.lights };
    // impossible jumps (speed hack / teleport) are refused; a jump right after a recovery ("Chorsuga") is allowed
    // with m.respawn, at most once every 10 s
    const last = p.lastState;
    if (last) {
      const dt = Math.max(0.05, (now - last.at) / 1000), d = Math.hypot(o.x - last.x, o.z - last.z);
      if (d > V_MAX * dt + 25) {
        if (!(m.respawn && now - (p.lastRespawn || 0) > 10000)) { p.rejected = (p.rejected || 0) + 1; return null; }
        p.lastRespawn = now;
      }
    }
    p.lastState = { x: o.x, z: o.z, at: now };
    return o;
  }
  // race / free highway: distance along the course, lane offset, height
  return { t: 'state', d: num(m.d, -1000, 60000), v: num(m.v, -V_MAX, V_MAX), x: num(m.x, -30, 30), y: num(m.y, -5, 60), yaw: num(m.yaw, -7, 7),
    rx: num(m.rx, -1.6, 1.6), rz: num(m.rz, -1.6, 1.6), brake: !!m.brake, nitro: !!m.nitro, fly: num(m.fly, 0, 1), car: num(m.car, 0, 63) | 0 };
}
// shared AI traffic from the host: [id, model, colour, taxi, x, z, yaw, speed, lev, signal] per car, at most 60
export function cleanTraffic(m) {
  if (!Array.isArray(m.cars)) return null;
  const cars = [];
  for (const c of m.cars.slice(0, 60)) {
    if (!Array.isArray(c)) continue;
    cars.push([num(c[0], 0, 1e9) | 0, num(c[1], 0, MODELS.length - 1) | 0, num(c[2], 0, 0xffffff) | 0, c[3] ? 1 : 0, num(c[4], -60000, 60000), num(c[5], -60000, 60000), num(c[6], -50, 50), num(c[7], 0, 40), num(c[8], -30, 60), Math.sign(num(c[9], -1, 1))]);
  }
  return { t: 'traffic', at: num(m.at, 0, 1e15), cars };
}

export class LocalRoom {
  // sendTo(id, obj) and broadcastAll(obj, excludeId) deliver to remote (native) clients
  constructor({ sendTo, broadcastAll, onInfo, kick }) {
    this.sendTo = sendTo;
    this.kick = kick || (() => {});
    this.passHash = '';           // set by the host: SHA-256 of code + password ('' = no password)
    this.broadcastAll = broadcastAll;
    this.onInfo = onInfo || (() => {});
    this.players = new Map();     // id -> { id, name, car, joined, local }
    this.localSockets = new Map(); // id -> in-memory socket (the host's own client)
    this.nextId = 1000;           // local ids never clash with native connection ids
    this.hostId = null;
    this.phase = 'lobby';
    this.mode = 'race';
    this.distance = 3000;
    this.traffic = 'normal';      // host's choice, the same for everyone
    this.map = 'tashkent';
    this.seed = 1;
    this.startedAt = 0;
    this.finishers = [];
  }

  // ---------- transport
  send(p, obj) {
    if (p.local) { const s = this.localSockets.get(p.id); if (s) s.deliver(obj); }
    else this.sendTo(p.id, obj);
  }

  broadcast(obj, exclude = null) {
    // local players directly, remote players with one native call
    for (const p of this.players.values()) if (p.joined && p.local && p !== exclude) this.send(p, obj);
    this.broadcastAll(obj, exclude && !exclude.local ? exclude.id : -1);
  }

  // A WebSocket-like object for the hosting player's own Multiplayer client
  createLocalSocket() {
    const id = this.nextId++;
    const room = this;
    const sock = {
      readyState: 1,
      onopen: null, onmessage: null, onclose: null, onerror: null,
      send(text) { let m; try { m = JSON.parse(text); } catch (e) { return; } room.onMessage(id, m); },
      close() { if (sock.readyState !== 1) return; sock.readyState = 3; room.onClose(id); if (sock.onclose) sock.onclose(); },
      // microtask, not setTimeout: timers are throttled when the app is in the background
      deliver(obj) { const data = JSON.stringify(obj); queueMicrotask(() => { if (sock.readyState === 1 && sock.onmessage) sock.onmessage({ data }); }); },
    };
    this.localSockets.set(id, sock);
    this.onOpen(id, true);
    queueMicrotask(() => sock.onopen && sock.onopen());
    return sock;
  }

  // ---------- connection events
  onOpen(id, local = false) {
    this.players.set(id, { id, name: 'Player', car: 0, joined: false, local });
  }

  onClose(id) {
    const p = this.players.get(id);
    this.players.delete(id);
    this.localSockets.delete(id);
    if (!p || !p.joined) return;
    if (this.hostId === id) {
      const next = [...this.players.values()].find((q) => q.joined);
      this.hostId = next ? next.id : null;
    }
    this.broadcast({ t: 'left', id });
    if (![...this.players.values()].some((q) => q.joined)) this.phase = 'lobby';
    this.checkRaceDone();
    this.broadcast(this.lobby());
    this.publishInfo();
  }

  joined() { return [...this.players.values()].filter((p) => p.joined); }

  lobby() {
    return {
      t: 'lobby', hostId: this.hostId, phase: this.phase, mode: this.mode, distance: this.distance, traffic: this.traffic, map: this.map,
      players: this.joined().map((p) => ({ id: p.id, name: p.name, car: p.car })),
    };
  }

  // what Wi-Fi discovery shows for this room
  info() {
    const host = this.players.get(this.hostId);
    return {
      game: 'street-racing-3d', name: host ? `${host.name}'s room` : 'Phone room',
      mode: this.mode, distance: this.distance, phase: this.phase,
      players: this.joined().length, max: MAX_PLAYERS,
    };
  }

  publishInfo() { this.onInfo(this.info()); }

  startMsg() {
    // one seed and start time per session (late joiners get the same): identical traffic for all players
    return { t: 'start', mode: this.mode, distance: this.distance, seed: this.seed, startedAt: this.startedAt, traffic: this.traffic, map: this.map, order: this.joined().map((p) => p.id) };
  }

  checkRaceDone() {
    if (this.phase !== 'racing') return;
    const done = new Set(this.finishers.map((f) => f.id));
    const racers = this.joined();
    if (racers.length && racers.every((p) => done.has(p.id))) this.endRace();
  }

  endRace() {
    this.phase = 'lobby';
    this.broadcast({ t: 'results', mode: this.mode, list: this.finishers });
    this.broadcast(this.lobby());
    this.publishInfo();
  }

  // ---------- protocol (mirrors server/mp_server.py)
  onMessage(id, m) {
    const p = this.players.get(id);
    if (!p || !m || typeof m !== 'object' || Array.isArray(m)) return;
    // flood guard: at most 40 messages a second per player (state is sent 15 times a second)
    const now = Date.now();
    if (!p.local) {
      p.bucket = Math.min(40, (p.bucket ?? 40) + ((now - (p.bucketAt || now)) / 1000) * 40); p.bucketAt = now;
      if (p.bucket < 1) { p.dropped = (p.dropped || 0) + 1; return; }
      p.bucket -= 1;
    }
    const t = m.t;
    if (t === 'hello') {
      // password: compared with the hash the host set; local (the host's own) connection needs none
      if (!p.local && this.passHash && m.pw !== this.passHash) { this.send(p, { t: 'error', message: 'Wrong room password' }); this.kick(id); return; }
      if (!p.joined && this.joined().filter((q) => !m.cid || q.cid !== String(m.cid).slice(0, 40)).length >= MAX_PLAYERS) { this.send(p, { t: 'error', message: 'Room is full' }); return; }
      if (p.joined) return;                       // hello twice on one connection: already in
      const cid = m.cid ? String(m.cid).slice(0, 40) : null;
      if (cid) for (const q of [...this.players.values()]) if (q !== p && q.cid === cid) this.onClose(q.id);
      p.cid = cid;
      p.name = cleanName(m.name);
      p.car = num(m.car, 0, 63) | 0;
      p.joined = true;
      if (this.hostId === null) this.hostId = p.id;
      this.send(p, { t: 'welcome', id: p.id, hostId: this.hostId });
      this.broadcast(this.lobby());
      if (this.phase === 'driving') this.send(p, this.startMsg());
      this.publishInfo();
      return;
    }
    if (!p.joined) return;
    if (t === 'car') { p.car = num(m.car, 0, 63) | 0; this.broadcast(this.lobby()); }
    else if (t === 'config' && id === this.hostId && this.phase === 'lobby') {
      if (m.mode === 'race' || m.mode === 'free' || m.mode === 'city') this.mode = m.mode;
      if (typeof m.distance === 'number') this.distance = Math.max(1000, Math.min(20000, Math.round(m.distance)));
      if (['low', 'normal', 'high'].includes(m.traffic)) this.traffic = m.traffic;
      if (m.map === 'tashkent' || m.map === 'neon') this.map = m.map;
      this.broadcast(this.lobby());
      this.publishInfo();
    } else if (t === 'start' && id === this.hostId && this.phase === 'lobby') {
      this.finishers = [];
      this.seed = 1 + Math.floor(Math.random() * (2 ** 31 - 2));
      this.startedAt = Date.now();
      this.phase = this.mode === 'race' ? 'racing' : 'driving';
      this.broadcast(this.startMsg());
      this.broadcast(this.lobby());
      this.publishInfo();
    } else if (t === 'join' && this.phase === 'driving') {
      this.send(p, this.startMsg());
    } else if (t === 'state') {
      const o = cleanState(m, p, now); if (!o) return;
      o.id = id;
      this.broadcast(o, p);
    } else if (t === 'traffic' && id === this.hostId && this.mode === 'city' && this.phase === 'driving') {
      // only the host's game drives the shared AI traffic
      const o = cleanTraffic(m); if (!o) return;
      this.broadcast(o, p);
    } else if (t === 'finish' && this.phase === 'racing') {
      if (!this.finishers.some((f) => f.id === id)) {
        // a finish time shorter than the course at top speed is impossible
        const time = num(m.time, 0, 36e5), minT = this.distance / V_MAX;
        if (time < minT) return;
        const entry = { id, name: p.name, car: p.car, time, place: this.finishers.length + 1 };
        this.finishers.push(entry);
        this.broadcast({ t: 'finished', ...entry });
        this.checkRaceDone();
      }
    } else if (t === 'end' && id === this.hostId && this.phase !== 'lobby') {
      this.endRace();
    }
  }
}
