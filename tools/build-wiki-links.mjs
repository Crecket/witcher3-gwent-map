// Builds wiki.json: term -> witcher.fandom.com page title, for card, quest, person and place links on the page.
// Only titles that exist on the wiki are kept (checked with the MediaWiki API). Usage: node tools/build-wiki-links.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const rd = f => JSON.parse(readFileSync(join(root, f), 'utf8'));
const spots = rd('data/spots.json'), cards = rd('data/cards.json');
const QUESTS = ['Cabaret', 'Whatsoever a Man Soweth...', 'Gwent: Velen Players', 'Family Matters', 'Return to Crookback Bog', 'Gwent: Playing Innkeeps', 'Now or Never', 'Gwent: Big City Players',
  'Gwent: Old Pals', 'A Dangerous Game', 'Following the Thread', 'Contract: Monster in the Bits', 'Ugly Baby', 'Imperial Audience', 'No Place Like Home',
  'A Deadly Plot', 'Reason of State', 'A Matter of Life and Death', 'A Matter of Life or Death', 'Gwent: Skellige Style', 'Echoes of the Past',
  'Shock Therapy', 'Practicum in Advanced Alchemy', 'On Thin Ice', 'Battle Preparations', 'Gwent: To Everything - Turn, Turn, Tournament!',
  "Gwent: Never Fear, Skellige's Here", "Collect 'Em All", 'High Stakes', 'Ladies of the Wood', 'Hearts of Stone', 'Blood and Wine',
  'Gwent: Playing Thaler', 'The Great Escape', 'Pyres of Novigrad', 'Blindingly Obvious', 'The Battle of Kaer Morhen', "Dead Man's Party",
  'Till Death Do You Part', "In Wolf's Clothing", "Count Reuven's Treasure", 'Broken Flowers', 'A Poet Under Pressure', "Evil's Soft First Touches",
  'Destination: Skellige', 'Envoys, Wineboys', 'Final Preparations', 'Get Junior', 'An Eye for an Eye', "King's Gambit", 'The Lord of Undvik', 'Coronation',
  'The Sunstone', 'Stranger in a Strange Land', "The Play's the Thing", 'Races: Swift as the Western Winds'];

const terms = new Map(); // term -> candidate titles in order
const add = (term, ...cands) => { term = term.trim(); if (term && !terms.has(term)) terms.set(term, cands.length ? cands : [term]); };
add('Following the Thread', 'Following the Thread (The Witcher 3)', 'Following the Thread');
add('A Matter of Life and Death', 'A Matter of Life and Death (The Witcher 3)', 'A Matter of Life and Death');
add('The Isle of Mists', 'The Isle of Mists (quest)');
add('Possession', 'Possession (quest)');
for (const q of QUESTS) add(q);
add('Open Sesame!', 'Open Sesame! (Hearts of Stone)', 'Open Sesame!');
add('Robert Hilbert (HoS)', 'Robert Hilbert');
add('Shani (HoS)', 'Shani');
add('Olgierd von Everec (HoS)', 'Olgierd von Everec');
add("Dulla kh'Amanni (HoS)", "Dulla kh'Amanni");
add('Circus troupe merchant (HoS)', 'Merchant (circus troupe)');
add("Aldert Geert's body", 'Aldert Geert');
add('Bloody Baron', 'Phillip Strenger', 'Philip Strenger');
add('Ermion (Mousesack)', 'Ermion');
for (const who of ['Ermion', 'Thaler', 'Triss Merigold']) add(who);  // named in steps (`needs`)
for (const s of spots) {
  const who = s.t.replace(/ \(buy\)$/, '').trim();
  add(who, who, who.replace(/^(Innkeep|Merchant|Armorer|Herbalist|Blacksmith|Tailor|Butcher|Barber|Madame) /, ''));
  for (const p of s.place.replace(/\(.*?\)/g, '').split(/,| then | or /)) add(p.trim());
}
for (const c of cards) if (c.dlc !== 'bonus') add('card:' + c.name, `${c.name} (gwent card)`, c.name);
add('card:Filavandrel', 'Filavandrel aen Fidhail (gwent card)');

const all = [...new Set([...terms.values()].flat())];
const exists = new Map();
for (let i = 0; i < all.length; i += 50) {
  const batch = all.slice(i, i + 50);
  const url = 'https://witcher.fandom.com/api.php?action=query&format=json&redirects=1&titles=' + encodeURIComponent(batch.join('|'));
  const j = (await (await fetch(url, { headers: { 'User-Agent': 'gwent-card-map/1.0' } })).json()).query;
  const norm = new Map([...(j.normalized || []), ...(j.redirects || [])].map(r => [r.from, r.to]));
  const ok = new Set(Object.values(j.pages).filter(p => p.missing === undefined && p.invalid === undefined).map(p => p.title));
  for (const t of batch) { let x = t; while (norm.has(x)) x = norm.get(x); if (ok.has(x)) exists.set(t, x); }
}
const out = {};
for (const [term, cands] of terms) { const hit = cands.find(c => exists.has(c)); if (hit) out[term] = exists.get(hit); }
writeFileSync(join(root, 'data', 'wiki.json'), JSON.stringify(out, null, 1) + '\n');
const missing = [...terms.keys()].filter(t => !out[t]);
console.log(`${Object.keys(out).length} of ${terms.size} terms have a wiki page. Without: ${missing.filter(t => !t.startsWith('card:')).join(' | ')}; cards without: ${missing.filter(t => t.startsWith('card:')).length}`);
