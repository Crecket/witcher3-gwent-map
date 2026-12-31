// Builds public/index.html (one self-contained page) from src/template.html, the data/ files, src/gwent-save.js,
// src/game-coords.js, src/icons.js and vendor/leaflet, then public/sw.js from src/sw-template.js, and the guide pages and sitemap (build-guides.mjs).
import { createRequire } from 'node:module';
import { existsSync, readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cardFile } from './card-files.mjs';
import { buildGuides } from './build-guides.mjs';
import { buildPages, deckData, menu } from './build-pages.mjs';
import { cardText } from './card-abilities.mjs';
import { loadPlayers, loadSpots } from './spot-needs.mjs';
import { statistics } from './statistics.mjs';
import { speculation } from './speculation.mjs';

const here = join(dirname(fileURLToPath(import.meta.url)), '..');  // project root
const pub = join(here, 'public');  // everything the site serves
// read as text with \n line endings
const rd = (n) => readFileSync(join(here, n), 'utf8').replace(/\r\n?/g, '\n');
const rj = (n) => JSON.parse(rd(n));

const { metres } = createRequire(import.meta.url)('../src/game-coords.js');
const SAME = 25;  // metres: witcher3map's markers are up to about 21 m from where the game places the same player
// --- generic gwent player markers from witcher3map, minus the ones a spot already covers ---
const spots = loadSpots();
const mapkey = { hos_velen: 'v', skellige: 's', white_orchard: 'w', toussaint: 't' };
const { opp } = deckData(() => '');
const deckOf = (t) => [opp.players[t.join(',')]].filter(Boolean);
for (const s of spots) { const k = opp.spots[s.id] ?? (s.player ? deckOf(s.player.t) : []); if (k.length) s.dk = k; }  // the decks of whoever plays there
const generic = Object.fromEntries(Object.values(mapkey).map((k) => [k, []]));
for (const x of rj('data/witcher3map-markers.json')) {
  if (x.cat !== 'gwent' || !Object.hasOwn(mapkey, x.map)) continue;
  const k = mapkey[x.map];
  const who = x.keys.length > 1 ? x.keys[1].split('.').at(-1) : 'player';
  for (const c of x.coords) {
    const near = spots.some((s) => s.m === k && metres(k, s.c, c) < SAME);
    if (!near) generic[k].push({ c, who });
  }
}
// --- players the save can tell apart (data/players.json): on a witcher3map marker, or a marker of their own ---
for (const { m, c, n, t, icon, facts, shared, note, at, away, leaves, unsure, absent } of loadPlayers().filter((p) => !p.spot)) {
  let g = generic[m].find((x) => x.c[0] === c[0] && x.c[1] === c[1]);
  if (!g) generic[m].push(g = { c });
  (g.p ??= []).push({ n, t, icon, facts, shared, note, at, away, leaves, unsure, absent, dk: deckOf(t)[0] });
}
// a witcher3map marker right next to a named player is that same player, a few metres off
for (const m in generic) generic[m] = generic[m].filter((g) => g.p || !generic[m].some((x) => x.p && metres(m, x.c, g.c) < SAME));

// --- one entry per card type: name, faction (or Leader), expansion, art, and the collection indices that count ---
// card pictures, from tools/fetch-card-art.mjs. The hash gives a changed picture a new address, so browsers can keep each one forever (_headers, sw.js)
const art = (name) => {
  const file = cardFile(name);
  if (!existsSync(join(pub, file))) return '';
  return `${file}?v=${createHash('sha1').update(readFileSync(join(pub, file))).digest('hex').slice(0, 8)}`;
};
const starter = rj('data/starter-cards.json'); // cards that come with a deck: name -> where from
const { pool, poolItems } = rj('data/guide.json');
const copies = rj('data/copies.json');  // how many of a card there are, when more than one
const MOD_COPIES = { 'Blue Stripes Commando': [161, 162] };  // Brothers In Arms splits the starter deck's copies: extra indices of the same card, so its saves count right
const types = new Map();
for (const c of rj('data/cards.json')) {
  if (c.dlc === 'bonus') continue;
  if (!types.has(c.name)) types.set(c.name, { n: c.name, f: c.leader ? 'Leader' : c.faction, d: c.dlc, a: art(c.name), s: starter[c.name], t: cardText(c), x: copies[c.name], i: [...(MOD_COPIES[c.name] ?? [])], k: [] });
  types.get(c.name).i.push(c.index);
  types.get(c.name).k.push(c.item ?? c.key);  // its items (gwint_card_<k>)
  if (c.collect) { types.get(c.name).q = 1; (types.get(c.name).m ??= []).push(c.item ?? c.key); }  // Collect 'Em All counts it, by these items (gwint_card_<m>)
  if (pool[c.name]) types.get(c.name).r = pool[c.name];  // ordinary players can give this many of it
}

// only what the page uses: `why` is for maintainers
const rules = Object.fromEntries(Object.entries(rj('data/missables.json')).filter(([id]) => id !== '_about').map(([id, { why, ...rule }]) => [id, rule]));
for (const id of spots.filter((s) => s.missable).map((s) => s.id)) if (!rules[id]?.until) throw new Error(`missables.json: missable spot "${id}" needs an "until"`);
for (const [id, x] of Object.entries(rules)) for (const w of x.warn ?? []) if (!w.t || !w.facts?.length) throw new Error(`missables.json: a "warn" stage of "${id}" needs "facts" and "t"`);
for (const [id, x] of Object.entries(rules)) if (x.lost?.length && !x.gone) throw new Error(`missables.json: "${id}" can be lost, so it needs a "gone"`);

const json = (x) => JSON.stringify(x).replaceAll('<', '\\u003c');  // no "</script>" from data can end the script early
const js = (s) => s.replaceAll('</script', '<\\/script');
const sub = (t, a, b) => t.replaceAll(a, () => b);
let t = rd('src/template.html');
t = sub(t, '<!--PAGES-->', menu(''));
t = sub(t, '<!--STATISTICS-->', speculation + statistics);
t = sub(t, '/*SPOTS*/[]', json(spots));
t = sub(t, '/*GENERIC*/{}', json(generic));
t = sub(t, '/*POOL*/[]', json(poolItems));
t = sub(t, '/*CARDS*/[]', json([...types.values()]));
const deck = deckData(art);
t = sub(t, '/*DECKJS*/', js(rd('src/pages/deck.js')));
t = sub(t, '/*DECKDATA*/{}', json({ cards: deck.cards, decks: deck.decks, css: deck.css }));
const shown = new Set([...types.values()].map((c) => c.a));  // pictures that only the other pages use, also saved for offline use
t = sub(t, '/*MOREART*/[]', json(rj('data/cards.json').map((c) => art(c.name)).filter((a) => a && !shown.has(a) && shown.add(a))));
t = sub(t, '/*WIKI*/{}', json(rj('data/wiki.json')));
t = sub(t, '/*RULES*/{}', json(rules));
t = sub(t, '/*SAVEJS*/', js(rd('src/gwent-save.js') + rd('src/save-fix.js')));
t = sub(t, '/*COORDSJS*/', js(rd('src/game-coords.js')));
t = sub(t, '/*ICONSJS*/', js(rd('src/icons.js')));
t = sub(t, '/*LEAFLETCSS*/', rd('vendor/leaflet/leaflet.css'));
t = sub(t, '/*LEAFLETJS*/', js(rd('vendor/leaflet/leaflet.js')));
// service worker: a new version whenever the page, manifest or an icon changes, so installed apps pick up the update
const sw = rd('src/sw-template.js'), hash = createHash('sha1').update(t).update(sw).update(rd('public/manifest.webmanifest'));
for (const f of readdirSync(join(pub, 'icons')).sort()) hash.update(readFileSync(join(pub, 'icons', f)));
const ver = hash.digest('hex').slice(0, 10);
// the page knows its own version and looks at version.json for a newer one
writeFileSync(join(pub, 'index.html'), sub(t, '__VERSION__', ver), 'utf8');
writeFileSync(join(pub, 'version.json'), JSON.stringify({ version: ver }) + '\n', 'utf8');
const others = buildPages(art), guides = buildGuides(art, others);
// the service worker saves the other pages too, under a hash of their own: a change there doesn't make an open map reload
const paths = [...others, ...guides], pagesHash = createHash('sha1');
for (const p of paths) pagesHash.update(readFileSync(join(pub, p + '.html')));
writeFileSync(join(pub, 'sw.js'), sub(sub(sub(sw, '__VERSION__', ver), '__PAGESHASH__', pagesHash.digest('hex').slice(0, 10)), '/*PATHS*/[]', json(paths)), 'utf8');
const counts = Object.entries(generic).map(([k, v]) => `${k} ${v.length}`).join(', ');
console.log(`cards: ${types.size}, random-player markers: ${counts}, guide pages: ${guides.length}`);
