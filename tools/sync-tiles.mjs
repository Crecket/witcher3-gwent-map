// Uploads tiles/ to the R2 bucket with wrangler (uses your wrangler login). Run fetch-tiles first.
// Usage: node tools/sync-tiles.mjs [--bucket name]
import { readdir } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TILE_BUCKET, TILE_RE } from '../tile-source.mjs';

const run = promisify(execFile);
const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'tiles');
const bi = process.argv.indexOf('--bucket'), bucket = bi > 0 ? process.argv[bi + 1] : TILE_BUCKET;
const files = (await readdir(root, { recursive: true })).map(f => relative(root, join(root, f)).split(sep).join('/')).filter(k => TILE_RE.test(k));
let done = 0, failed = 0, i = 0;
await Promise.all(Array.from({ length: 8 }, async () => {
  while (i < files.length) {
    const key = files[i++];
    try {
      await run('npx', ['wrangler', 'r2', 'object', 'put', `${bucket}/${key}`, '--file', join(root, key), '--content-type', 'image/png', '--remote'], { env: { ...process.env, WRANGLER_HIDE_BANNER: 'true' } });
      if (++done % 50 === 0) console.log(`${done}/${files.length}`);
    } catch (e) { failed++; console.error('failed', key, e.stderr || e.message); }
  }
}));
console.log(`uploaded ${done} of ${files.length} to ${bucket}${failed ? `, ${failed} failed` : ''}`);
process.exit(failed ? 1 : 0);
