// Cloudflare Worker: static assets, plus map tiles at /tiles/<map>/<z>/<x>/<y>.webp from the R2 bucket bound as TILES,
// kept in Cloudflare's cache near the visitor after the first request. /api/* is the shared stats (stats-api.mjs).
import { TILE_RE } from './tile-source.mjs';
import { api } from './stats-api.mjs';

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) return api(request, env);
    if (!url.pathname.startsWith('/tiles/')) return env.ASSETS.fetch(request);
    const key = url.pathname.slice('/tiles/'.length);
    if (!TILE_RE.test(key)) return new Response('Not found', { status: 404 });
    if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method not allowed', { status: 405, headers: { Allow: 'GET, HEAD' } });
    const address = url.origin + url.pathname, cache = caches.default;  // without the query, so it can't be used to skip the cache
    if (request.method === 'GET') {
      const hit = await cache.match(new Request(address, { headers: request.headers }));  // the headers let it answer 304
      if (hit) return hit;
    }
    const obj = request.method === 'HEAD' ? await env.TILES.head(key) : await env.TILES.get(key);
    if (!obj) return new Response('Not found', { status: 404 });
    const headers = { 'Content-Type': 'image/webp', 'Cache-Control': 'public, max-age=31536000, immutable', ETag: obj.httpEtag, 'X-Content-Type-Options': 'nosniff' };
    const res = new Response(request.method === 'HEAD' ? null : obj.body, { headers });
    if (request.method === 'GET') ctx.waitUntil(cache.put(address, res.clone()));
    return res;
  },
};
