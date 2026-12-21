// Cloudflare Worker: static assets, plus map tiles at /tiles/<map>/<z>/<x>/<y>.png from the R2 bucket bound as TILES.
import { TILE_RE } from './tile-source.mjs';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/tiles/')) return env.ASSETS.fetch(request);
    const key = url.pathname.slice('/tiles/'.length);
    if (request.method !== 'GET' || !TILE_RE.test(key)) return new Response('Not found', { status: 404 });
    const obj = await env.TILES.get(key);
    if (!obj) return new Response('Not found', { status: 404 });
    return new Response(obj.body, { headers: { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=31536000, immutable', ETag: obj.httpEtag } });
  },
};
