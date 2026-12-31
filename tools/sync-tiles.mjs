// Uploads public/tiles/ to the R2 bucket with wrangler (uses your wrangler login). Make them with make-tiles first.
// Usage: node tools/sync-tiles.mjs [--zoom 5] [--list names.json] [--bucket name]
// --zoom uploads only that level. All tiles take about an hour. --list takes a JSON file with the names to upload.
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TILE_BUCKET, TILE_RE } from '../src/tile-source.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'tiles');
const arg = name => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : null; };
const bucket = arg('--bucket') || TILE_BUCKET, zoom = arg('--zoom');
const keys = (await readdir(root, { recursive: true })).map(f => relative(root, join(root, f)).split(sep).join('/'))
  .filter(k => TILE_RE.test(k) && (zoom === null || k.split('/')[1] === zoom));
if (arg('--list')) { const only = new Set(JSON.parse(await readFile(arg('--list'), 'utf8'))); keys.splice(0, keys.length, ...keys.filter(k => only.has(k))); }
if (!keys.length) { console.error('no tiles to upload'); process.exit(1); }

const dir = await mkdtemp(join(tmpdir(), 'gwent-tiles-')), list = join(dir, 'list.json'), BLOCK = 50;
const put = () => new Promise(done => spawn('npx', ['wrangler', 'r2', 'bulk', 'put', bucket, '--filename', list, '--content-type', 'image/webp', '--concurrency', '4', '--remote'],
  { stdio: 'ignore', env: { ...process.env, WRANGLER_HIDE_BANNER: 'true' } }).on('close', done));
console.log(`uploading ${keys.length} tiles to ${bucket}`);
let failed = 0;
for (let i = 0; i < keys.length; i += BLOCK) {  // wrangler stops at the first error, and Cloudflare has one now and then
  await writeFile(list, JSON.stringify(keys.slice(i, i + BLOCK).map(key => ({ key, file: join(root, key) }))));
  let tries = 0;
  while (await put() && ++tries < 8) await new Promise(r => setTimeout(r, 3000 * tries));
  if (tries === 8) { failed++; console.error(`failed: ${keys[i]} and the ${BLOCK - 1} after it`); } else console.log(`${Math.min(i + BLOCK, keys.length)} of ${keys.length}`);
}
await rm(dir, { recursive: true });
process.exit(failed ? 1 : 0);
