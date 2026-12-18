/*
 * Kill-switch service worker.
 * This app does NOT use a service worker. A different Angular app previously served on the same
 * address (localhost:4200) registered one at /ngsw-worker.js, and it kept serving that old app.
 * When the browser checks this URL for an update it gets this file, which removes itself,
 * clears the old caches and reloads open tabs so the real site loads.
 */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) await caches.delete(key);
    await self.registration.unregister();
    for (const client of await self.clients.matchAll({ type: 'window' })) client.navigate(client.url);
  })());
});
