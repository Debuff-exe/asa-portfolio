// Service worker: hashed assets (a/*) are immutable -> cache-first. The page -> network-first, cached fallback.
// Videos are passed straight through (range requests).
const V = '14e8d72240';
const CACHE = 'map-' + V;
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== CACHE && k !== 'map-assets') await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', (e) => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.origin !== location.origin) return;
  if (/\/a\/[^/]+\.(webp|svg|woff2)$/.test(u.pathname) || /\/t\/[0-9a-f]+\//.test(u.pathname)) {
    e.respondWith(caches.open('map-assets').then(async (c) => {
      const hit = await c.match(r); if (hit) return hit;
      const res = await fetch(r); if (res.ok) c.put(r, res.clone()); return res;
    }));
  } else if (r.mode === 'navigate') {
    e.respondWith(fetch(r).then((res) => { const cl = res.clone(); caches.open(CACHE).then((c) => c.put(r, cl)); return res; })
      .catch(() => caches.match(r)));
  }
});
