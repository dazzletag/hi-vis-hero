/* Hi-Vis Hero service worker: keeps the game playable offline once installed.
   Bump CACHE whenever you change any file, so installed copies pick up the update. */
const CACHE = 'hi-vis-hero-v12';
const FILES = ['./', 'index.html', 'style.css', 'data.js', 'game.js', 'patrol.js', 'lake.js', 'zoomies.js', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Serve from cache straight away, and refresh the cached copy in the background (this also keeps the fonts).
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.open(CACHE).then(cache =>
    cache.match(e.request).then(hit => {
      const fresh = fetch(e.request).then(res => {
        if (res.ok || res.type === 'opaque') cache.put(e.request, res.clone());
        return res;
      }).catch(() => hit);
      return hit || fresh;
    })));
});
