// UZDRIVE player profile: one local profile per installation, no registration, no personal data.
// Money (fictional so'm), the UZDRIVE bank card, fines, owned cars and homes, jobs, level and the last
// valid position are kept in one versioned save.
//
// Durability: every save writes the new copy to a temporary slot, checks it reads back, moves the
// previous good copy to a backup slot and only then replaces the main slot. Each copy carries a checksum;
// on load a damaged main copy falls back to the backup (then to the old pre-profile keys). The storage
// backend is localStorage in the browser; the Android build swaps in native storage through
// `setStorageBackend` (same API). Offline saves are not cheat-proof: anyone can edit local files.
const KEY = 'uzdrive_profile', VERSION = 1;
let backend = {
  get: (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } },
};
export function setStorageBackend(b) { backend = b; }

// Android / iOS: a second, native copy of the save in the app's private storage (Capacitor Preferences =
// SharedPreferences / UserDefaults), which survives WebView data being cleared and app updates. Every save is
// written to both; at start the newer valid copy wins (so progress kept only in localStorage is migrated to
// native storage the first time, and a lost WebView store is restored from native).
let nativeStore = null;
const NATIVE_KEYS = [KEY, KEY + '_bak'];
export async function initNativeStorage(getPlugin) {
  try {
    const P = getPlugin ? await getPlugin('Preferences') : null;
    if (!P || typeof P.get !== 'function') return { native: false };
    nativeStore = P;
    const vals = {};
    for (const k of NATIVE_KEYS) { try { vals[k] = (await P.get({ key: k })).value; } catch (e) { vals[k] = null; } }
    const nat = unwrap(vals[KEY]) || unwrap(vals[KEY + '_bak']), loc = unwrap(backend.get(KEY)) || unwrap(backend.get(KEY + '_bak'));
    let action = 'none';
    if (nat && (!loc || nat.seq > loc.seq)) { backend.set(KEY, vals[KEY] || vals[KEY + '_bak']); if (vals[KEY + '_bak']) backend.set(KEY + '_bak', vals[KEY + '_bak']); action = 'restored-from-native'; }
    else if (loc && (!nat || loc.seq > nat.seq)) { await P.set({ key: KEY, value: backend.get(KEY) || backend.get(KEY + '_bak') }); action = 'migrated-to-native'; }
    if (action === 'restored-from-native' && profile.data) profile.load();
    profile.storage = { native: true, action };
    return profile.storage;
  } catch (e) { return { native: false, error: String(e) }; }
}
// ---- optional cloud save (Google Play Games Saved Games, android-template/optional/PlayGamesSavesPlugin.java).
// Only present in builds made with PLAY_GAMES_APP_ID; otherwise every call answers { configured: false }.
// Never overwrites silently: upload refuses when the cloud copy is newer (returns 'cloud-newer'), restore is
// an explicit choice by the player after seeing both copies.
let cloudPlugin = null;
export const cloud = {
  async plugin(getPlugin) { if (!cloudPlugin && getPlugin) cloudPlugin = await getPlugin('PlayGamesSaves'); return cloudPlugin; },
  async status(getPlugin) {
    const P = await this.plugin(getPlugin);
    if (!P) return { configured: false };
    try { return await P.status(); } catch (e) { return { configured: false }; }
  },
  async signIn(getPlugin) { const P = await this.plugin(getPlugin); if (!P) return { signedIn: false }; try { return await P.signIn(); } catch (e) { return { signedIn: false, error: String(e) }; } },
  async peek(getPlugin) {
    const P = await this.plugin(getPlugin); if (!P) return null;
    const r = await P.load({ name: 'uzdrive-profile' }); const c = unwrap(r && r.data);
    return c ? { seq: c.seq, t: c.t, bank: c.data.bank, cash: c.data.cash, level: c.data.level, vehicles: c.data.vehicles.length, raw: r.data } : null;
  },
  async upload(getPlugin, force = false) {
    const P = await this.plugin(getPlugin); if (!P) return 'not-configured';
    profile.save('cloud-upload');
    const remote = await this.peek(getPlugin);
    if (remote && !force && remote.seq > profile.seq && remote.t > Date.now() - 365 * 864e5) return 'cloud-newer';
    const r = await P.save({ name: 'uzdrive-profile', data: backend.get(KEY), description: `UZDRIVE · ${profile.get().level}-daraja` });
    return r && r.saved ? 'saved' : 'failed';
  },
  async restore(getPlugin) {
    const remote = await this.peek(getPlugin); if (!remote) return 'no-cloud-save';
    backend.set(KEY + '_bak', backend.get(KEY) || '');
    backend.set(KEY, remote.raw); mirrorNative(KEY, remote.raw);
    profile.load();
    return 'restored';
  },
};

// ---- save transfer code (no account needed): moves progress between installs, e.g. from the old test app
// (com.streetracing3d.game) to the renamed app (uz.uzdrive.game), or from a browser to a phone. The code is
// the checksummed save itself in base64 (no personal data is in a save). Import never overwrites silently:
// the current save is kept in the backup slot first, and a damaged or foreign code is refused.
const CODE_PREFIX = 'UZD1.';
export function exportSaveCode() {
  profile.save('export');
  const raw = backend.get(KEY); if (!raw) return '';
  return CODE_PREFIX + btoa(unescape(encodeURIComponent(raw)));
}
export function peekSaveCode(code) {
  try {
    code = String(code || '').trim().replace(/\s+/g, '');
    if (!code.startsWith(CODE_PREFIX)) return null;
    const raw = decodeURIComponent(escape(atob(code.slice(CODE_PREFIX.length))));
    const c = unwrap(raw); if (!c || !c.data || !Array.isArray(c.data.vehicles)) return null;
    return { raw, seq: c.seq, t: c.t, bank: c.data.bank | 0, cash: c.data.cash | 0, level: c.data.level | 0, vehicles: c.data.vehicles.length, homes: (c.data.homes || []).length };
  } catch (e) { return null; }
}
export function importSaveCode(code) {
  const c = peekSaveCode(code); if (!c) return 'bad-code';
  const cur = backend.get(KEY);
  if (cur) { backend.set(KEY + '_bak', cur); mirrorNative(KEY + '_bak', cur); }
  // keep the sequence ahead of both copies so native storage and cloud treat the imported save as newest
  const o = JSON.parse(c.raw), seq = Math.max(o.seq, profile.seq) + 1;
  const raw = wrap(JSON.parse(o.body), seq);
  backend.set(KEY, raw); mirrorNative(KEY, raw);
  profile.load();
  return 'imported';
}

function mirrorNative(key, raw) { if (nativeStore) nativeStore.set({ key, value: raw }).catch(() => {}); }

function checksum(str) {            // FNV-1a 32 bit: detects truncated / damaged copies
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16);
}
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

function blank() {
  return {
    id: 'local-' + uid(), created: Date.now(),
    cash: 0, bank: 0, earned: 0, spent: 0,
    card: { number: '8600 0000 ' + String(Math.floor(1000 + Math.random() * 8999)) + ' ' + String(Math.floor(1000 + Math.random() * 8999)), holder: 'UZDRIVE', fictional: true },
    tx: [], fines: [], vehicles: [], current: null, homes: [], homeSpawn: false,
    level: 1, xp: 0, jobs: { done: 0, byType: {} }, trips: 0,
    lastPos: null, fuel: {}, seen: {},
  };
}

function wrap(data, seq) { const body = JSON.stringify(data); return JSON.stringify({ v: VERSION, seq, t: Date.now(), sum: checksum(body), body }); }
function unwrap(raw) {
  if (!raw) return null;
  try { const o = JSON.parse(raw); if (!o || typeof o.body !== 'string' || checksum(o.body) !== o.sum) return null; return { ...o, data: JSON.parse(o.body) }; } catch (e) { return null; }
}

// migrate a save from an older version (none yet; the hook is here so updates never reset progress)
function migrate(o) {
  const d = { ...blank(), ...o.data };
  d.card = d.card || blank().card;
  return d;
}

// the pre-profile keys (taxi balance, trips, fines total) become the opening entries of the new profile
function fromLegacy() {
  const d = blank();
  const bal = Number(backend.get('sr3d_taxi_balance')) || 0, trips = Number(backend.get('sr3d_taxi_trips')) || 0, fines = Number(backend.get('sr3d_fines')) || 0;
  if (bal > 0) { d.bank = bal; d.earned = bal; d.tx.push({ id: 'legacy-balance', t: Date.now(), kind: 'migration', acct: 'bank', amount: bal, desc: 'Avvalgi taksi daromadi (eski saqlash)' }); }
  d.trips = trips;
  if (fines > 0) d.fines.push({ id: 'legacy-fines', t: Date.now(), type: 'speed', article: '128-3', amount: fines, where: 'avvalgi o\'yinlar', paid: true, paidT: Date.now(), legacy: true, note: 'avvalgi versiyada taksi daromadidan ushlab qolingan' });
  return d;
}

class Profile {
  constructor() { this.data = null; this.seq = 0; this.listeners = new Set(); this.dirty = false; this.lastSave = 0; this.status = ''; }

  load() {
    const main = unwrap(backend.get(KEY)), bak = unwrap(backend.get(KEY + '_bak')), tmp = unwrap(backend.get(KEY + '_tmp'));
    // the newest copy that checks out wins (an interrupted save leaves a good tmp or backup behind)
    const best = [main, tmp, bak].filter(Boolean).sort((a, b) => b.seq - a.seq)[0];
    if (best) { this.data = migrate(best); this.seq = best.seq; this.status = best === main ? 'ok' : best === tmp ? 'recovered-tmp' : 'recovered-backup'; }
    else { this.data = fromLegacy(); this.status = 'new'; this.save('create'); }
    return this.data;
  }

  get() { if (!this.data) this.load(); return this.data; }

  save(reason = '') {
    if (!this.data) return false;
    this.seq++;
    const raw = wrap(this.data, this.seq);
    if (!backend.set(KEY + '_tmp', raw) || !unwrap(backend.get(KEY + '_tmp'))) { this.status = 'save-failed'; return false; }
    const prev = backend.get(KEY);
    if (prev && unwrap(prev)) { backend.set(KEY + '_bak', prev); mirrorNative(KEY + '_bak', prev); }
    backend.set(KEY, raw);
    mirrorNative(KEY, raw);
    this.dirty = false; this.lastSave = Date.now(); this.lastReason = reason;
    return true;
  }

  // a save soon (several changes in one moment become one write)
  touch(reason) {
    this.dirty = true;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.save(reason), 400);
    for (const f of this.listeners) try { f(this.data); } catch (e) { /* a broken listener must not stop saving */ }
  }

  onChange(f) { this.listeners.add(f); return () => this.listeners.delete(f); }

  // ---- money: every change is a transaction; a reference makes a reward count once (no double pay)
  credit(acct, amount, kind, desc, ref = null) {
    const d = this.get();
    amount = Math.round(amount);
    if (!(amount > 0)) return false;
    if (ref && d.tx.some((t) => t.ref === ref)) return false;
    d[acct] += amount; d.earned += kind === 'transfer' ? 0 : amount;
    d.tx.push({ id: uid(), ref, t: Date.now(), kind, acct, amount, desc });
    if (d.tx.length > 500) d.tx.splice(0, d.tx.length - 500);
    this.touch(kind);
    return true;
  }

  // pay from an account; never below zero (returns false when there is not enough money)
  debit(acct, amount, kind, desc, ref = null) {
    const d = this.get();
    amount = Math.round(amount);
    if (!(amount > 0) || d[acct] < amount) return false;
    if (ref && d.tx.some((t) => t.ref === ref)) return false;
    d[acct] -= amount; d.spent += kind === 'transfer' ? 0 : amount;
    d.tx.push({ id: uid(), ref, t: Date.now(), kind, acct, amount: -amount, desc });
    if (d.tx.length > 500) d.tx.splice(0, d.tx.length - 500);
    this.touch(kind);
    return true;
  }

  // cash <-> card (ATM): one transaction on each side
  transfer(from, to, amount) {
    if (!this.debit(from, amount, 'transfer', from === 'cash' ? "Kartaga qo'yildi" : 'Kartadan yechildi')) return false;
    this.credit(to, amount, 'transfer', from === 'cash' ? "Kartaga qo'yildi" : 'Kartadan yechildi');
    return true;
  }

  // ---- fines: one record per violation event (the key stops a camera pass being fined twice)
  addFine(f) {
    const d = this.get();
    if (f.key && d.fines.some((x) => x.key === f.key)) return null;
    const rec = { id: uid(), t: Date.now(), paid: false, ...f };
    d.fines.push(rec);
    this.touch('fine');
    return rec;
  }

  payFine(id, acct = 'bank') {
    const d = this.get(), f = d.fines.find((x) => x.id === id);
    if (!f || f.paid) return false;
    if (!this.debit(acct, f.amount, 'fine', `Jarima: ${f.typeName || f.type} (${f.article || ''})`, 'fine-' + f.id)) return false;
    f.paid = true; f.paidT = Date.now();
    this.touch('fine-paid');
    return true;
  }

  outstanding() { return this.get().fines.filter((f) => !f.paid).reduce((a, f) => a + f.amount, 0); }

  addXp(n) {
    const d = this.get();
    d.xp += n;
    while (d.xp >= this.xpFor(d.level)) { d.xp -= this.xpFor(d.level); d.level++; }
    this.touch('xp');
  }
  xpFor(level) { return 200 + level * 150; }

  setPos(x, z, yaw) { const d = this.get(); d.lastPos = { x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10, yaw: Math.round(yaw * 1000) / 1000, t: Date.now() }; this.dirty = true; }
}

export const profile = new Profile();

// regular saves, and when the app goes to the background or closes
if (typeof window !== 'undefined') {
  setInterval(() => { if (profile.dirty) profile.save('interval'); }, 15000);
  const flush = () => { if (profile.data) profile.save('background'); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
  window.addEventListener('pagehide', flush);
}

export const money = (n) => Math.round(n).toLocaleString('ru-RU').replace(/ /g, ' ') + " so'm";
