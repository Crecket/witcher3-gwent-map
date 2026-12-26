// Uploads public/tiles/ to the R2 bucket with wrangler (uses your wrangler login). Run fetch-tiles first.
// Usage: node tools/sync-tiles.mjs [--bucket name]
import { readdir } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TILE_BUCKET, TILE_RE } from '../src/tile-source.mjs';

const run = promisify(execFile);
const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'tiles');
const bi = process.argv.indexOf('--bucket'), bucket = bi > 0 ? process.argv[bi + 1] : TILE_BUCKET;
const files = (await readdir(root, { recursive: true })).map(f => relative(root, join(root, f)).split(sep).join('/')).filter(k => TILE_RE.test(k));
let done = 0, failed = 0, i = 0;
await Promise.all(Array.from({ length: 8 }, async () => {
  while (i < files.length) {
    const key = files[i++];
    for (let attempt = 1; ; attempt++) {  // wrangler occasionally fails on a single put; retry a few times
      try {
        await run('npx', ['wrangler', 'r2', 'object', 'put', `${bucket}/${key}`, '--file', join(root, key), '--content-type', 'image/png', '--remote'], { env: { ...process.env, WRANGLER_HIDE_BANNER: 'true' } });
        if (++done % 100 === 0) console.log(`${done}/${files.length}`);
        break;
      } catch (e) {
        if (attempt < 3) continue;
        failed++; console.error('failed', key, (e.stderr || e.message).split('\n').filter(Boolean).slice(-2).join(' '));
        break;
      }
    }
  }
}));
console.log(`uploaded ${done} of ${files.length} to ${bucket}${failed ? `, ${failed} failed` : ''}`);
process.exit(failed ? 1 : 0);
