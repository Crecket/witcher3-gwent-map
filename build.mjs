// Builds index.html (one self-contained page) from template.html, spots.json, cards.json, card-art.json,
// gwent-save.js, game-coords.js, icons.js, vendor/leaflet and witcher3map's gwent player markers, then sw.js from sw-template.js.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
// read as text with \n line endings
const rd = (n) => readFileSync(join(here, n), 'utf8').replace(/\r\n?/g, '\n');
const rj = (n) => JSON.parse(rd(n));

// --- generic gwent player markers from witcher3map, minus the ones a spot already covers ---
const spots = rj('spots.json');
const mapkey = { hos_velen: 'v', skellige: 's', white_orchard: 'w', toussaint: 't' };
const generic = Object.fromEntries(Object.values(mapkey).map((k) => [k, []]));
for (const x of rj('witcher3map-markers.json')) {
  if (x.cat !== 'gwent' || !Object.hasOwn(mapkey, x.map)) continue;
  const k = mapkey[x.map];
  const who = x.keys.length > 1 ? x.keys[1].split('.').at(-1) : 'player';
  for (const c of x.coords) {
    const near = spots.some((s) => s.m === k && Math.hypot(s.c[0] - c[0], s.c[1] - c[1]) < 1.2);
    if (!near) generic[k].push({ c, who });
  }
}

// --- one entry per card type: name, faction (or Leader), expansion, art, and the collection indices that count ---
const art = rj('card-art.json'); // wiki card-face thumbnails (the in-game card look)
const types = new Map();
for (const c of rj('cards.json')) {
  if (c.dlc === 'bonus') continue;
  if (!types.has(c.name)) types.set(c.name, { n: c.name, f: c.leader ? 'Leader' : c.faction, d: c.dlc, a: art[c.name] || '', i: [] });
  types.get(c.name).i.push(c.index);
}

const js = (s) => s.replaceAll('</script', '<\\/script');
const sub = (t, a, b) => t.replaceAll(a, () => b);
let t = rd('template.html');
t = sub(t, '/*SPOTS*/[]', JSON.stringify(spots));
t = sub(t, '/*GENERIC*/{}', JSON.stringify(generic));
t = sub(t, '/*CARDS*/[]', JSON.stringify([...types.values()]));
t = sub(t, '/*WIKI*/{}', JSON.stringify(rj('wiki.json')));
t = sub(t, '/*RULES*/{}', JSON.stringify(rj('missables.json')));
t = sub(t, '/*SAVEJS*/', js(rd('gwent-save.js')));
t = sub(t, '/*COORDSJS*/', js(rd('game-coords.js')));
t = sub(t, '/*ICONSJS*/', existsSync(join(here, 'icons.js')) ? js(rd('icons.js')) : '');
t = sub(t, '/*LEAFLETCSS*/', rd('vendor/leaflet/leaflet.css'));
t = sub(t, '/*LEAFLETJS*/', js(rd('vendor/leaflet/leaflet.js')));
writeFileSync(join(here, 'index.html'), t, 'utf8');
// service worker: a new version whenever the page changes, so installed apps pick up the update
const ver = createHash('sha1').update(t, 'utf8').digest('hex').slice(0, 10);
writeFileSync(join(here, 'sw.js'), sub(rd('sw-template.js'), '__VERSION__', ver), 'utf8');
const counts = Object.entries(generic).map(([k, v]) => `${k} ${v.length}`).join(', ');
console.log(`cards: ${types.size}, random-player markers: ${counts}`);
