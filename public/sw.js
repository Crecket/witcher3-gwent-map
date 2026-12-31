// Service worker: keeps the app usable offline. build.mjs writes sw.js from this file with a fresh VERSION and the list of pages.
const VERSION = '0eb6ac85ad';
const APP = 'gwent-app-' + VERSION;       // the page itself, replaced on every build
const PAGES = 'gwent-pages-5a9e4866f1'; // every other page, replaced when one of them changes
const ART = 'gwent-art-4';                // card pictures (kept across versions; the page removes replaced ones)
const TILES = 'gwent-tiles';              // witcher3map tiles (kept across versions)
// './' and never 'index.html': Cloudflare redirects /index.html to /, and a cached redirect can't answer a page load.
const SHELL = ['./', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/favicon.svg'];
const PATHS = ["collection","stats","players","card/geralt-of-rivia","card/yennefer-of-vengerberg","card/cirilla-fiona-elen-riannon","card/triss-merigold","card/mysterious-elf","card/vernon-roche","card/john-natalis","card/esterad-thyssen","card/philippa-eilhart","card/letho-of-gulet","card/menno-coehoorn","card/morvran-voorhis","card/tibor-eggebracht","card/eithne","card/saesenthessis","card/isengrim-faoiltiarna","card/iorveth","card/draug","card/kayran","card/imlerith","card/leshen","card/foltest-lord-commander-of-the-north","card/foltest-the-siegemaster","card/foltest-the-steel-forged","card/emhyr-var-emreis-emperor-of-nilfgaard","card/emhyr-var-emreis-the-white-flame","card/emhyr-var-emreis-the-relentless","card/francesca-findabair-daisy-of-the-valley","card/francesca-findabair-the-beautiful","card/francesca-findabair-queen-of-dol-blathanna","card/eredin-king-of-the-wild-hunt","card/eredin-destroyer-of-worlds","card/eredin-bringer-of-death","gwent-cards","missable-gwent-cards","collect-em-all","gwent-players"];
const at = p => new URL(p, self.registration.scope).href;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(APP).then(c => c.addAll(SHELL))
    .then(() => caches.open(PAGES)).then(async c => { if ((await c.keys()).length < PATHS.length) await c.addAll(PATHS.map(at)); })  // unchanged pages are still there
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => (k.startsWith('gwent-app-') && k !== APP) || (k.startsWith('gwent-pages-') && k !== PAGES) || (k.startsWith('gwent-art') && k !== ART))
      .map(k => caches.delete(k))))
    .then(() => self.registration.navigationPreload?.enable())  // the page request doesn't wait for this worker to start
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

// Offline, a tile of the deepest zoom is drawn from its quarter of the tile one level up, which "Save map for offline use" stores.
async function tileFromParent(url) {
  const [, path, z, x, y] = url.pathname.match(/^(.*\/)(\d+)\/(\d+)\/(\d+)\.webp$/) || [];
  const hit = z && await (await caches.open(TILES)).match(url.origin + `${path}${z - 1}/${x >> 1}/${y >> 1}.webp`, { ignoreVary: true });
  if (!hit) throw Error('not saved');
  const img = await createImageBitmap(await hit.blob()), w = img.width / 2, h = img.height / 2, canvas = new OffscreenCanvas(img.width, img.height);
  canvas.getContext('2d').drawImage(img, x % 2 * w, (y % 2 ? 0 : 1) * h, w, h, 0, 0, img.width, img.height);  // y counts upwards
  return new Response(await canvas.convertToBlob());
}

// Network first for pages, so updates show at once; the saved copy when offline. An address that isn't a page then leads to the map.
async function openPage(e) {
  const address = e.request.url.split(/[?#]/)[0], map = address === self.registration.scope, known = map || PATHS.some(p => at(p) === address);
  try {
    const r = await e.preloadResponse || await fetch(e.request);
    if (known && r.ok && !r.redirected) {
      const copy = r.clone();  // before the browser reads r
      e.waitUntil(caches.open(map ? APP : PAGES).then(c => c.put(address, copy)).catch(() => {}));  // storage full: just not kept
    }
    return r;
  } catch {
    return known && await (await caches.open(map ? APP : PAGES)).match(address, { ignoreVary: true }) || Response.redirect(self.registration.scope);
  }
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === location.origin) {
    if (url.pathname.includes('/tiles/'))
      return e.respondWith(cacheFirst(TILES, req).catch(() => tileFromParent(url)).catch(() => new Response('', { status: 504 })));
    if (url.pathname.includes('/cards/'))
      return e.respondWith(cacheFirst(ART, req).catch(() => new Response('', { status: 504 })));
    if (url.pathname.endsWith('/version.json')) return;  // the page asks for the live version
    if (url.pathname.endsWith('/missing.js'))  // local save summary from tools/check-save.mjs; optional
      return e.respondWith(fetch(req).catch(() => new Response('', { headers: { 'Content-Type': 'text/javascript' } })));
    if (req.mode === 'navigate') return e.respondWith(openPage(e));
    return e.respondWith(caches.match(req, { ignoreSearch: true }).then(r => r || fetch(req)));
  }
});
