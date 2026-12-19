/*
 * KSAMJG app service worker – makes the site installable and loads fast on repeat visits.
 * - /api/* is never cached (always live data).
 * - Pages: network first; if offline, the last saved page shell is shown.
 * - Hashed build files (main-XXXX.js, styles-XXXX.css, chunk-XXXX.js) never change → cache first.
 */
const CACHE = 'ksamjg-app-v1';
const HASHED = /\/(main|polyfills|styles|chunk)-[A-Za-z0-9_-]{6,}\.(js|css)$/;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const k of await caches.keys()) if (k.startsWith('ksamjg-') && k !== CACHE) await caches.delete(k);
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;

  if (req.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const res = await fetch(req);
          if (res.ok) (await caches.open(CACHE)).put('/__shell', res.clone());
          return res;
        } catch {
          const cached = await caches.match('/__shell');
          return (
            cached ||
            new Response('<h1>You are offline</h1><p>Connect to the internet and try again.</p>', {
              headers: { 'Content-Type': 'text/html; charset=utf-8' },
            })
          );
        }
      })(),
    );
    return;
  }

  if (HASHED.test(url.pathname)) {
    event.respondWith(
      (async () => {
        const hit = await caches.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok) (await caches.open(CACHE)).put(req, res.clone());
        return res;
      })(),
    );
  }
});
