import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/worker.mjs';
import { TILE_KEYS, TILE_RE, isTile } from '../src/tile-source.mjs';

const SITE = 'https://gwentm.app', KEY = 'skellige/4/10/7.webp', TILE = `${SITE}/tiles/${KEY}`;

// Runs one request against stand-ins for R2, the static files and Cloudflare's cache, and records what was asked of each.
async function run(t, url, { method = 'GET', tiles = { [KEY]: 'tile' }, cached = {} } = {}) {
  const r2 = [], assets = [], stored = new Map(Object.entries(cached)), waiting = [], before = globalThis.caches;
  globalThis.caches = { default: { match: async (req) => stored.get(req.url)?.clone(), put: async (address, res) => { stored.set(address, res); } } };
  t.after(() => { globalThis.caches = before; });
  const read = (how) => async (key) => { r2.push(`${how} ${key}`); return key in tiles ? { body: how === 'get' ? tiles[key] : undefined, httpEtag: '"tag"' } : null; };
  const env = { TILES: { get: read('get'), head: read('head') }, ASSETS: { fetch: async (req) => { assets.push(req.url); return new Response('asset'); } } };
  const res = await worker.fetch(new Request(url, { method }), env, { waitUntil: (p) => waiting.push(p) });
  await Promise.all(waiting);
  return { res, r2, assets, stored };
}

test('a tile comes from R2, may be kept for a year and goes into the cache', async (t) => {
  const { res, r2, stored } = await run(t, `${TILE}?v=1`);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('Content-Type'), 'image/webp');
  assert.equal(res.headers.get('Cache-Control'), 'public, max-age=31536000, immutable');
  assert.equal(res.headers.get('ETag'), '"tag"');
  assert.equal(await res.text(), 'tile');
  assert.deepEqual(r2, [`get ${KEY}`]);
  assert.deepEqual([...stored.keys()], [TILE]);  // without the query
  assert.equal(await stored.get(TILE).text(), 'tile');
});

test('every tile of the grid has a name the worker accepts', () => {
  assert.ok(TILE_KEYS.length > 10000);
  for (const key of TILE_KEYS) assert.ok(TILE_RE.test(key) && isTile(key), key);
});

test('a cached tile does not touch R2, also with a query added', async (t) => {
  const { res, r2 } = await run(t, `${TILE}?skip=1`, { cached: { [TILE]: new Response('cached') } });
  assert.equal(await res.text(), 'cached');
  assert.deepEqual(r2, []);
});

test('an invalid tile name is a 404 without asking R2', async (t) => {
  for (const key of ['', 'novigrad/1/0/0.webp', 'skellige/7/0/0.webp', 'skellige/6/0/0.png', 'skellige/1/1000/0.webp', 'skellige/1/0/0.jpg', 'skellige/1/0/0.webp/x', 'skellige/1/0/0.webp', 'skellige/4/15/0.webp', 'skellige/4/0/15.webp', 'skellige/4/010/7.webp']) {
    const { res, r2, assets } = await run(t, `${SITE}/tiles/${key}`);
    assert.equal(res.status, 404, key);
    assert.deepEqual([r2, assets], [[], []], key);
  }
});

test('a tile that is not in R2 is a 404 and is not cached', async (t) => {
  for (const method of ['GET', 'HEAD']) {
    const { res, stored } = await run(t, TILE, { method, tiles: {} });
    assert.equal(res.status, 404, method);
    assert.equal(stored.size, 0, method);
  }
});

test('tiles can only be read', async (t) => {
  const { res, r2 } = await run(t, TILE, { method: 'POST' });
  assert.equal(res.status, 405);
  assert.equal(res.headers.get('Allow'), 'GET, HEAD');
  assert.deepEqual(r2, []);
});

test('HEAD of a cached tile does not touch R2', async (t) => {
  const { res, r2 } = await run(t, TILE, { method: 'HEAD', cached: { [TILE]: new Response('cached', { headers: { ETag: '"tag"' } }) } });
  assert.equal(res.headers.get('ETag'), '"tag"');
  assert.equal(res.body, null);
  assert.deepEqual(r2, []);
});

test('HEAD gives the headers without a body, and keeps the tile', async (t) => {
  const { res, r2, stored } = await run(t, TILE, { method: 'HEAD' });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('ETag'), '"tag"');
  assert.equal(res.body, null);
  assert.deepEqual(r2, [`get ${KEY}`]);
  assert.equal(await stored.get(TILE).text(), 'tile');
});

test('every other address goes to the static files', async (t) => {
  for (const path of ['/', '/index.html', '/tiles', '/cards/geralt.png']) {
    const { res, r2, assets } = await run(t, SITE + path);
    assert.equal(await res.text(), 'asset');
    assert.deepEqual(assets, [SITE + path]);
    assert.deepEqual(r2, []);
  }
});

test('the shared stats answer under /api/, and say so when they are not set up', async (t) => {
  const { res, r2, assets } = await run(t, `${SITE}/api/stats`);
  assert.equal(res.status, 503);
  assert.deepEqual([r2, assets], [[], []]);
});
