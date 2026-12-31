// Makes the map tiles: downloads witcher3map's PNG tiles (CC BY-NC-SA, untamed0 and contributors) and writes them as WebP to public/tiles/.
// Needs ffmpeg with libwebp. Upload the result with sync-tiles. Files that are already there are skipped; delete them to make them again.
// Usage: node tools/make-tiles.mjs <folder for the PNG files> [--quality 85] [--download-only]
import { access, mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { availableParallelism } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TILE_KEYS } from '../src/tile-source.mjs';

const COMMIT = 'df7fa74609df7587afc324e569d2574cf5b4f1ec';
const run = promisify(execFile), out = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'tiles');
const src = process.argv[2], qi = process.argv.indexOf('--quality'), quality = qi > 0 ? process.argv[qi + 1] : '85';
if (!src || src.startsWith('--')) { console.error('give a folder for the PNG files'); process.exit(1); }
const there = (f) => access(f).then(() => true, () => false);
let failed = 0;
async function each(n, what, work) {
  let i = 0, made = 0;
  await Promise.all(Array.from({ length: n }, async () => {
    while (i < TILE_KEYS.length) {
      const key = TILE_KEYS[i++];
      try { if (await work(key)) made++; } catch (e) { failed++; console.error('failed', key, e.message.split('\n')[0]); }
    }
  }));
  console.log(`${made} ${what}`);
}
// written next to its place and renamed when complete, so an interrupted run is picked up again
await each(24, 'downloaded', async (key) => {
  const png = key.replace('.webp', '.png'), file = join(src, png);
  if (await there(file)) return false;
  const res = await fetch(`https://raw.githubusercontent.com/witcher3map/witcher3map-maps/${COMMIT}/${png}`);
  if (!res.ok) throw Error(`HTTP ${res.status}`);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file + '.part', Buffer.from(await res.arrayBuffer()));
  await rename(file + '.part', file);
  return true;
});
if (!process.argv.includes('--download-only')) await each(Math.max(1, availableParallelism() >> 1), 'converted', async (key) => {
  const file = join(out, key);
  if (await there(file)) return false;
  await mkdir(dirname(file), { recursive: true });
  const part = file + '.part';
  try {
    await run('ffmpeg', ['-v', 'error', '-y', '-threads', '1', '-i', join(src, key.replace('.webp', '.png')), '-c:v', 'libwebp', '-quality', quality, '-compression_level', '6', '-threads', '1', '-f', 'webp', part]);
    await rename(part, file);
  } catch (e) { await rm(part, { force: true }); throw e; }
  return true;
});
process.exit(failed ? 1 : 0);
