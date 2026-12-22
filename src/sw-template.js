// Service worker: keeps the app usable offline. build.mjs writes sw.js from this file with a fresh VERSION.
const VERSION = '__VERSION__';
const APP = 'gwent-app-' + VERSION;       // the page itself, replaced on every build
const ART = 'gwent-art-2';                 // wiki card pictures (kept across versions)
const TILES = 'gwent-tiles';              // witcher3map tiles (kept across versions)
// './' and never 'index.html': Cloudflare redirects /index.html to /, and a cached redirect can't answer a page load.
const SHELL = ['./', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/favicon.svg'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(APP).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => (k.startsWith('gwent-app-') && k !== APP) || k === 'gwent-art')  // gwent-art: older versions could store failed pictures in it
      .map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

async function cacheFirst(cacheName, req) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(req, { ignoreVary: true });
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) cache.put(req, res.clone()).catch(() => {});  // storage full: just not kept
  return res;
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === location.origin) {
    if (url.pathname.includes('/tiles/'))
      return e.respondWith(cacheFirst(TILES, req).catch(() => new Response('', { status: 504 })));
    if (url.pathname.endsWith('/missing.js'))  // local save summary from tools/check-save.mjs; optional
      return e.respondWith(fetch(req).catch(() => new Response('', { headers: { 'Content-Type': 'text/javascript' } })));
    if (req.mode === 'navigate')
      return e.respondWith(fetch(req).then(r => {
        if (r.ok && !r.redirected && req.url.split(/[?#]/)[0] === self.registration.scope) {  // only the page itself, not an icon opened in a tab
          const copy = r.clone();  // before the browser reads r
          e.waitUntil(caches.open(APP).then(c => c.put('./', copy)));
        }
        return r;
      }).catch(() => caches.match('./')));  // network first for the page, so updates show at once; cache when offline
    return e.respondWith(caches.match(req, { ignoreSearch: true }).then(r => r || fetch(req)));
  }
  // asked for with CORS, so a failed picture is recognised and not stored, and stored ones count at their real size
  if (url.hostname === 'static.wikia.nocookie.net') return e.respondWith(cacheFirst(ART, new Request(req.url, { mode: 'cors', credentials: 'omit' })));
});
