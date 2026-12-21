// Show which gwent cards a Witcher 3 save is still missing, and where to get them.
//
//     node tools/check-save.mjs              # newest save in Documents/The Witcher 3/gamesaves
//     node tools/check-save.mjs path/to.sav  # a specific save
//     node tools/check-save.mjs --dlc        # also list Hearts of Stone / Blood and Wine cards
//
// Also writes missing.js next to index.html, so the map greys out spots where you already have every card.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { newestSave } from './w3lib.mjs';

const require = createRequire(import.meta.url);
const { readCollection, readFacts, readPlayerPosition } = require('../gwent-save.js');
const { toMap } = require('../game-coords.js');
const HERE = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

const norm = s => (s.toLowerCase().startsWith('(buy) ') ? s.toLowerCase().slice(6) : s.toLowerCase()).trim();
const pad = n => String(n).padStart(2, '0');
// Same output as Python's json.dumps defaults (", " and ": " separators, ensure_ascii=False).
const pyJson = v => Array.isArray(v) ? '[' + v.map(pyJson).join(', ') + ']'
  : v && typeof v === 'object' ? '{' + Object.entries(v).map(([k, x]) => JSON.stringify(k) + ': ' + pyJson(x)).join(', ') + '}'
    : JSON.stringify(v);

const argv = process.argv.slice(2);
const args = argv.filter(a => !a.startsWith('--'));
const showDlc = argv.includes('--dlc');
const file = args[0] ?? newestSave();
const rules = JSON.parse(fs.readFileSync(path.join(HERE, 'missables.json'), 'utf8'));
const ruleFacts = [...new Set(Object.values(rules).flatMap(r => [...(r.lost || []), ...(r.moved || [])]))];
let owned, facts, pos = null;
try {
  const buf = fs.readFileSync(file);
  owned = readCollection(buf);
  facts = readFacts(buf, ruleFacts);
  const p = readPlayerPosition(buf);
  pos = p && toMap(p.world, p.x, p.y);
} catch (e) {
  console.error(e.message);
  process.exit(1);
}

const cards = JSON.parse(fs.readFileSync(path.join(HERE, 'cards.json'), 'utf8'));
const spots = JSON.parse(fs.readFileSync(path.join(HERE, 'spots.json'), 'utf8'));
// lost: that opponent can no longer be played in this save; moved: gone, but the card is elsewhere
const spotState = s => { const r = rules[s.id]; if (!r) return null; if ((r.lost || []).some(x => facts[x])) return 'lost'; if ((r.moved || []).some(x => facts[x])) return 'moved'; return null; };
const srcStates = new Map();
const where = new Map();
const addWhere = (k, v) => { if (!where.has(k)) where.set(k, []); where.get(k).push(v); };
for (const s of spots) {
  for (const c of s.cards) {
    const how = c.startsWith('(buy)') || s.kind === 'shop' ? 'buy' : 'win';
    const st = spotState(s);
    if (!srcStates.has(norm(c))) srcStates.set(norm(c), []);
    srcStates.get(norm(c)).push(st);
    const missTag = st === 'lost' ? ' (MISSED)' : st === 'moved' ? ` (MOVED: ${rules[s.id].note})` : s.missable ? ' (MISSABLE)' : '';
    addWhere(norm(c), `${how}: ${s.t.replaceAll(' (buy)', '')}, ${s.place}${missTag}`);
  }
}
addWhere(norm('Foltest: The Siegemaster'), 'win: Nilfgaardian nobleman, Vizima palace garden (prologue only)');

const types = new Map();
for (const c of cards) {
  if (c.dlc === 'bonus' || (c.dlc && !showDlc)) continue;
  if (!types.has(c.name)) types.set(c.name, { name: c.name, faction: c.leader ? 'Leader' : c.faction, dlc: c.dlc, have: false });
  if (owned[c.index]) types.get(c.name).have = true;
}

const all = [...types.values()];
const isMissed = t => { const st = srcStates.get(norm(t.name)); return !t.have && !!st && st.length > 0 && st.every(x => x === 'lost'); };
const have = all.filter(t => t.have), miss = all.filter(t => !t.have && !isMissed(t)), missed = all.filter(isMissed);
const save = path.basename(file);
const d = new Date(fs.statSync(file).mtimeMs);
const when = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
const byName = (a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
console.log(`Save: ${save} (${when})`);
console.log(`Have ${have.length} of ${types.size} ${showDlc ? 'card types' : 'base-game card types'}; missing ${miss.length}${missed.length ? `, missed for good ${missed.length}` : ''}.\n`);
for (const f of ['Leader', 'Neutral', 'Northern Realms', 'Nilfgaard', "Scoia'tael", 'Monsters', 'Skellige']) {
  const group = miss.filter(t => t.faction === f).sort(byName);
  if (!group.length) continue;
  console.log(`${f} (${group.length} missing)`);
  for (const t of group) {
    const src = [...new Set(where.get(norm(t.name)) ?? [])];
    const tag = t.dlc ? ` [${t.dlc}]` : '';
    console.log(`  - ${t.name}${tag}: ${src.length ? src.join('; ') : 'random reward from gwent players or merchant stock'}`);
  }
  console.log();
}

if (missed.length) {
  console.log(`Missed (can no longer be won in this save) (${missed.length})`);
  for (const t of missed.sort(byName)) console.log(`  - ${t.name}: ${[...new Set(where.get(norm(t.name)) ?? [])].join('; ')}`);
  console.log();
}

const js = path.join(HERE, 'missing.js');
const names = list => list.map(t => t.name).sort();
fs.writeFileSync(js, 'window.GWENT_SAVE = ' + pyJson({ save, date: when, missing: names([...miss, ...missed]), have: names(have), facts, pos }) + ';\n');
console.log(`Map data updated: ${js}`);
