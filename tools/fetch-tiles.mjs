// Downloads the map tiles (zoom 0-4, about 60 MB) from GitHub into tiles/, for local use and for sync-tiles.
// Skips files that are already there. Usage: node tools/fetch-tiles.mjs
import { mkdir, writeFile, access } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TILE_COMMIT, TILE_RE, githubUrl } from '../tile-source.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'tiles');
const tree = await (await fetch(`https://api.github.com/repos/witcher3map/witcher3map-maps/git/trees/${TILE_COMMIT}?recursive=1`)).json();
const keys = tree.tree.filter(e => e.type === 'blob' && TILE_RE.test(e.path)).map(e => e.path);
let got = 0, skipped = 0, failed = 0, i = 0;
await Promise.all(Array.from({ length: 12 }, async () => {
  while (i < keys.length) {
    const key = keys[i++], file = join(root, key);
    if (await access(file).then(() => true, () => false)) { skipped++; continue; }
    const res = await fetch(githubUrl(key)).catch(() => null);
    if (!res || !res.ok) { failed++; console.error('failed', key); continue; }
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, Buffer.from(await res.arrayBuffer()));
    got++;
  }
}));
console.log(`${keys.length} tiles: ${got} downloaded, ${skipped} already there, ${failed} failed`);
process.exit(failed ? 1 : 0);
