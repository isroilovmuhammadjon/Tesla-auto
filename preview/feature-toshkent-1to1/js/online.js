// Online rooms over the internet (works on the website, any network, any device).
// The host's game runs the room (LocalRoom); players connect peer-to-peer with WebRTC.
// PeerJS's free public broker only introduces the devices — game data goes directly between them.
import { LocalRoom } from './lanroom.js?v=55ad0c8d';

const PREFIX = 'sr3d-tsh-';            // namespace on the public broker
let peerLib = null;

function loadPeerJs() {
  if (window.Peer) return Promise.resolve(window.Peer);
  if (peerLib) return peerLib;
  peerLib = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'lib/peerjs.min.js';
    s.onload = () => (window.Peer ? resolve(window.Peer) : reject(new Error('PeerJS missing')));
    s.onerror = () => { peerLib = null; reject(new Error('Could not load PeerJS')); };
    document.head.appendChild(s);
  });
  return peerLib;
}

// Room codes: 8 characters from 31 letters and digits that cannot be confused (no 0/O, 1/I/L), shown as
// ABCD-EFGH: about 8.5e11 codes, so a room cannot be found by trying codes on the public broker (the old
// 5-digit codes had 90 000). A room can also have a password, checked by the host's game.
const ALPHA = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const randomCode = () => { const a = new Uint32Array(8); crypto.getRandomValues(a); return [...a].map((n) => ALPHA[n % ALPHA.length]).join(''); };
const PING = '~', SILENT_MS = 12000, MAX_MSG = 4096;
export const CODE_LEN = 8;
export const cleanCode = (v) => String(v || '').toUpperCase().replace(/[^23456789ABCDEFGHJKMNPQRSTUVWXYZ]/g, '').slice(0, CODE_LEN);
export const showCode = (c) => (c && c.length === 8 ? c.slice(0, 4) + '-' + c.slice(4) : c || '');
// the password never travels as text: SHA-256 of room code + password (the host compares hashes)
export async function passHash(code, pw) {
  pw = String(pw || '');
  if (!pw) return '';
  const data = new TextEncoder().encode('uzdrive-room:' + code + ':' + pw);
  if (crypto.subtle) { const h = await crypto.subtle.digest('SHA-256', data); return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join(''); }
  let h = 0x811c9dc5; for (const b of data) { h ^= b; h = Math.imul(h, 0x01000193) >>> 0; } return 'f' + h.toString(16);
}
// "Hide my IP": only relayed (TURN) connections, so other players never see this device's IP address
// (the relay server of the PeerJS service sees it instead). Same servers as PeerJS's own defaults.
const ICE = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: ['turn:eu-0.turn.peerjs.com:3478', 'turn:us-0.turn.peerjs.com:3478'], username: 'peerjs', credential: 'peerjsp' }], sdpSemantics: 'unified-plan' };
const peerOpts = (relay) => ({ debug: 0, config: relay ? { ...ICE, iceTransportPolicy: 'relay' } : ICE });

function openPeer(Peer, id, relay = false) {
  return new Promise((resolve, reject) => {
    const peer = id ? new Peer(id, peerOpts(relay)) : new Peer(peerOpts(relay));
    const timer = setTimeout(() => { peer.destroy(); reject(new Error('timeout')); }, 12000);
    peer.on('open', () => { clearTimeout(timer); resolve(peer); });
    peer.on('error', (e) => { clearTimeout(timer); peer.destroy(); reject(e); });
  });
}

// ---------- host: returns { code, socket (for our own Multiplayer client), stop() }
export async function hostOnline({ password = '', relay = false } = {}) {
  const Peer = await loadPeerJs();
  let peer = null, code = null;
  for (let i = 0; i < 4 && !peer; i++) {
    code = randomCode();
    try { peer = await openPeer(Peer, PREFIX + code, relay); } catch (e) { if (!e || e.type !== 'unavailable-id') throw e; }
  }
  if (!peer) throw new Error('No free room code');

  const conns = new Map();   // id -> DataConnection
  let nextId = 1;
  const room = new LocalRoom({
    sendTo: (id, obj) => { const c = conns.get(id); if (c && c.open) c.send(JSON.stringify(obj)); },
    broadcastAll: (obj, exclude) => {
      const text = JSON.stringify(obj);
      for (const [id, c] of conns) if (id !== exclude && c.open) c.send(text);
    },
    kick: (id) => { const c = conns.get(id); if (c) setTimeout(() => { try { c.close(); } catch (e) { /* ignore */ } }, 300); },
  });
  room.passHash = await passHash(code, password);
  // a player whose tab or app was closed often sends no 'close' (WebRTC only times out much later):
  // both sides ping every 3 s and drop a connection that has been silent for 12 s
  const heard = new Map();
  const beat = setInterval(() => {
    const now = Date.now();
    for (const [id, c] of conns) {
      if (now - (heard.get(id) || now) > SILENT_MS) { try { c.close(); } catch (e) { /* ignore */ } if (conns.delete(id)) room.onClose(id); continue; }
      if (c.open) c.send(PING);
    }
  }, 3000);
  peer.on('connection', (conn) => {
    const id = nextId++;
    conn.on('open', () => { conns.set(id, conn); heard.set(id, Date.now()); room.onOpen(id); });
    conn.on('data', (d) => {
      heard.set(id, Date.now());
      if (d === PING) return;
      if (typeof d !== 'string' || d.length > MAX_MSG) return;       // oversized or binary: ignored
      let m; try { m = JSON.parse(d); } catch (e) { return; }
      room.onMessage(id, m);
    });
    const gone = () => { heard.delete(id); if (conns.delete(id)) room.onClose(id); };
    conn.on('close', gone);
    conn.on('error', gone);
  });
  // the broker connection can drop on mobile networks; players already in keep playing
  peer.on('disconnected', () => { try { peer.reconnect(); } catch (e) { /* ignore */ } });

  return {
    code,
    socket: () => room.createLocalSocket(),   // create it right when connecting (its open event fires on the next microtask)
    stop() { clearInterval(beat); for (const c of conns.values()) { try { c.close(); } catch (e) { /* ignore */ } } peer.destroy(); },
  };
}

// ---------- player: a WebSocket-like object connected to room <code>
export async function joinOnline(code, { relay = false } = {}) {
  const Peer = await loadPeerJs();
  const peer = await openPeer(Peer, null, relay);
  const conn = peer.connect(PREFIX + cleanCode(code), { reliable: true, serialization: 'raw' });
  const sock = {
    readyState: 0,
    onopen: null, onmessage: null, onclose: null, onerror: null,
    send(text) { if (sock.readyState === 1) conn.send(text); },
    close() {
      if (sock.readyState === 3) return;
      sock.readyState = 3;
      clearInterval(beat);
      try { conn.close(); } catch (e) { /* ignore */ }
      peer.destroy();
      if (sock.onclose) sock.onclose();
    },
  };
  let heard = Date.now();
  const beat = setInterval(() => {
    if (sock.readyState !== 1) return;
    if (Date.now() - heard > SILENT_MS) { sock.close(); return; }   // the host's game was closed
    conn.send(PING);
  }, 3000);
  conn.on('open', () => { heard = Date.now(); sock.readyState = 1; if (sock.onopen) sock.onopen(); });
  conn.on('data', (d) => { heard = Date.now(); if (d === PING || typeof d !== 'string' || d.length > 65536) return; if (sock.onmessage) sock.onmessage({ data: d }); });
  conn.on('close', () => sock.close());
  conn.on('error', () => { if (sock.onerror) sock.onerror(); sock.close(); });
  // room code that doesn't exist
  peer.on('error', (e) => { if (sock.readyState === 0) { if (sock.onerror) sock.onerror(e); sock.close(); } });
  return sock;
}
