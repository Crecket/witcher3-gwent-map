// Downloads the map tiles from the R2 bucket into public/tiles/ for local use (npm run serve), with your wrangler login.
// Skips files that are already there. Usage: node tools/fetch-tiles.mjs [--bucket name]
import { mkdir, access, rename, rm } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TILE_BUCKET } from '../src/tile-source.mjs';

const run = promisify(execFile);
const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'tiles');
const bi = process.argv.indexOf('--bucket'), bucket = bi > 0 ? process.argv[bi + 1] : TILE_BUCKET;

// Tile grid per map (zoom: [columns, rows]); keys outside a map's grid don't exist.
const GRID = {
  hos_velen: { 1: [2, 3], 2: [4, 5], 3: [8, 9], 4: [16, 18], 5: [32, 36] },
  skellige: { 2: [4, 4], 3: [8, 8], 4: [15, 15], 5: [29, 29] },
  toussaint: { 2: [3, 3], 3: [5, 5], 4: [9, 9], 5: [18, 18] },
  white_orchard: { 2: [3, 2], 3: [5, 4], 4: [10, 8], 5: [20, 16] },
};
const keys = [];
for (const [m, zooms] of Object.entries(GRID))
  for (const [z, [cols, rows]] of Object.entries(zooms))
    for (let x = 0; x < cols; x++) for (let y = 0; y < rows; y++) keys.push(`${m}/${z}/${x}/${y}.png`);

let got = 0, skipped = 0, failed = 0, i = 0;
await Promise.all(Array.from({ length: 8 }, async () => {
  while (i < keys.length) {
    const key = keys[i++], file = join(root, key);
    if (await access(file).then(() => true, () => false)) { skipped++; continue; }
    const part = file + '.part';  // renamed when complete, so an interrupted download is fetched again next time
    await mkdir(dirname(file), { recursive: true });
    try {
      await run('npx', ['wrangler', 'r2', 'object', 'get', `${bucket}/${key}`, '--file', part, '--remote'], { env: { ...process.env, WRANGLER_HIDE_BANNER: 'true' } });
      await rename(part, file);
      got++;
    } catch (e) { failed++; await rm(part, { force: true }); console.error('failed', key, (e.stderr || e.message).split('\n').filter(Boolean).slice(-2).join(' ')); }
  }
}));
console.log(`${keys.length} tiles: ${got} downloaded, ${skipped} already there, ${failed} failed`);
process.exit(failed ? 1 : 0);
