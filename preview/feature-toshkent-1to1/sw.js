// UZDRIVE service worker: makes loading reliable on flaky networks.
// The game is ~60 ES modules plus map cells; one dropped request used to break the whole module graph and leave
// the loading screen up for ever. Every same-origin GET is now fetched with retries (network first), and each
// good response is kept in a cache, used only when the network keeps failing (also gives offline play of
// everything already visited). Versioned files (?v=...) are separate cache entries, so updates still arrive.
const CACHE = 'uzdrive-v1';   // offline fallback only; never served while the network answers
const RETRIES = 4;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

async function fetchRetry(req) {
  let last;
  for (let i = 0; i <= RETRIES; i++) {
    try {
      // 'no-cache' = always ask the server (a cheap 304 when unchanged). Without it the browser's HTTP cache could
      // hand out an old module next to new ones for minutes after an update (mixed versions). Navigation requests
      // cannot be re-created with options, so they are fetched by URL.
      const mode = i ? 'reload' : 'no-cache';
      const r = await (req.mode === 'navigate' ? fetch(req.url, { cache: mode, credentials: 'same-origin' }) : fetch(req, { cache: mode }));
      if (r.ok || r.status === 304 || r.status === 404) return r;
      last = new Error('HTTP ' + r.status);
    } catch (e) { last = e; }
    await new Promise((res) => setTimeout(res, 250 * (i + 1)));
  }
  throw last;
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith((async () => {
    try {
      const r = await fetchRetry(req);
      if (r.ok && r.type === 'basic') { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {}); }
      return r;
    } catch (err) {
      const hit = await caches.match(req);
      if (hit) return hit;
      throw err;
    }
  })());
});
