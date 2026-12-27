// Uploads public/tiles/ to the R2 bucket with wrangler (uses your wrangler login). Run fetch-tiles first.
// Usage: node tools/sync-tiles.mjs [--zoom 5] [--bucket name]   (--zoom uploads only that level)
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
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
if (!keys.length) { console.error('no tiles to upload'); process.exit(1); }

const dir = await mkdtemp(join(tmpdir(), 'gwent-tiles-')), list = join(dir, 'list.json');
await writeFile(list, JSON.stringify(keys.map(key => ({ key, file: join(root, key) }))));
console.log(`uploading ${keys.length} tiles to ${bucket}`);
const code = await new Promise(done => spawn('npx', ['wrangler', 'r2', 'bulk', 'put', bucket, '--filename', list, '--content-type', 'image/png', '--remote'],
  { stdio: 'inherit', env: { ...process.env, WRANGLER_HIDE_BANNER: 'true' } }).on('close', done));
await rm(dir, { recursive: true });
process.exit(code ? 1 : 0);
