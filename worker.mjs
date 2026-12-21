// Cloudflare Worker: static assets, plus map tiles at /tiles/<map>/<z>/<x>/<y>.png from the R2 bucket bound as TILES.
// A tile missing from the bucket is fetched once from GitHub and stored, so the bucket fills itself if it was never synced.
import { TILE_RE, githubUrl } from './tile-source.mjs';

const HEADERS = { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=31536000, immutable' };

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/tiles/')) return env.ASSETS.fetch(request);
    const key = url.pathname.slice('/tiles/'.length);
    if (request.method !== 'GET' || !TILE_RE.test(key)) return new Response('Not found', { status: 404 });
    const obj = await env.TILES.get(key);
    if (obj) return new Response(obj.body, { headers: { ...HEADERS, ETag: obj.httpEtag } });
    const up = await fetch(githubUrl(key));
    if (!up.ok) return new Response('Not found', { status: 404 });
    const body = await up.arrayBuffer();
    ctx.waitUntil(env.TILES.put(key, body, { httpMetadata: { contentType: 'image/png' } }));
    return new Response(body, { headers: HEADERS });
  },
};
