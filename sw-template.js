// Service worker: keeps the app usable offline. build.mjs writes sw.js from this file with a fresh VERSION.
const VERSION = '__VERSION__';
const APP = 'gwent-app-' + VERSION;       // the page itself, replaced on every build
const ART = 'gwent-art';                  // wiki card pictures (kept across versions)
const TILES = 'gwent-tiles';              // witcher3map tiles (kept across versions)
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/favicon.svg'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(APP).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('gwent-app-') && k !== APP).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

async function cacheFirst(cacheName, req) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(req, { ignoreVary: true });
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok || res.type === 'opaque') cache.put(req, res.clone());
  return res;
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === location.origin) {
    if (url.pathname.endsWith('/missing.js'))  // local save summary from tools/check-save.mjs; optional
      return e.respondWith(fetch(req).catch(() => new Response('', { headers: { 'Content-Type': 'text/javascript' } })));
    if (req.mode === 'navigate')
      return e.respondWith(caches.match('index.html').then(r => r || fetch(req)));
    return e.respondWith(caches.match(req, { ignoreSearch: true }).then(r => r || fetch(req)));
  }
  if (url.hostname === 'static.wikia.nocookie.net') return e.respondWith(cacheFirst(ART, req));
  if (url.hostname === 'cdn.jsdelivr.net' && url.pathname.startsWith('/gh/witcher3map/'))
    return e.respondWith(cacheFirst(TILES, req).catch(() => new Response('', { status: 504 })));
});
