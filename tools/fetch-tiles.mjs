// Downloads the map tiles from the site into public/tiles/ for local use (npm run serve). Skips files that are already there.
// Usage: node tools/fetch-tiles.mjs [--site https://gwentm.app]
import { mkdir, access, rename, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TILE_KEYS } from '../src/tile-source.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'tiles');
const si = process.argv.indexOf('--site'), site = si > 0 ? process.argv[si + 1] : 'https://gwentm.app';
let got = 0, skipped = 0, failed = 0, i = 0;
await Promise.all(Array.from({ length: 16 }, async () => {
  while (i < TILE_KEYS.length) {
    const key = TILE_KEYS[i++], file = join(root, key);
    if (await access(file).then(() => true, () => false)) { skipped++; continue; }
    try {
      const res = await fetch(`${site}/tiles/${key}`);
      if (!res.ok) throw Error(`HTTP ${res.status}`);
      await mkdir(dirname(file), { recursive: true });
      await writeFile(file + '.part', Buffer.from(await res.arrayBuffer()));  // renamed when complete, so an interrupted download is fetched again next time
      await rename(file + '.part', file);
      got++;
    } catch (e) { failed++; console.error('failed', key, e.message); }
  }
}));
console.log(`${TILE_KEYS.length} tiles: ${got} downloaded, ${skipped} already there, ${failed} failed`);
process.exit(failed ? 1 : 0);
