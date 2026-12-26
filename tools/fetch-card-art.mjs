// Downloads card pictures into public/cards/ from the wiki addresses in data/card-art.json. Existing files are kept; --force replaces them.
// Only needed after adding a card or changing an address: the pictures are in git.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cardFile } from './card-files.mjs';

const here = join(dirname(fileURLToPath(import.meta.url)), '..');  // project root
const pub = join(here, 'public');
const force = process.argv.includes('--force');
const art = Object.entries(JSON.parse(readFileSync(join(here, 'data/card-art.json'), 'utf8')));
if (new Set(art.map(([name]) => cardFile(name))).size !== art.length) throw new Error('Two cards share a file name');
mkdirSync(join(pub, 'cards'), { recursive: true });

let saved = 0;
for (const [name, url] of art) {
  const file = join(pub, cardFile(name));
  if (existsSync(file) && !force) continue;
  try {
    // curl, because the wiki's picture host turns Node's fetch away; it also refuses requests without a Referer
    const body = execFileSync('curl', ['-sSf', '--max-time', '30', '-e', 'http://localhost:8000/', '-H', 'Accept: image/webp', url], { stdio: ['ignore', 'pipe', 'pipe'] });
    if (body.toString('latin1', 0, 4) !== 'RIFF' || body.toString('latin1', 8, 12) !== 'WEBP') throw new Error('not a WebP picture');
    writeFileSync(file, body);
    saved++;
  } catch (e) { throw new Error(`${name}: ${String(e.stderr || e.message).trim()}`); }  // stop: the rest would most likely be refused too
}
console.log(`${saved} downloaded, ${art.length - saved} already there`);
