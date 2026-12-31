// Show which gwent cards a Witcher 3 save is still missing, and where to get them.
//
//     node tools/check-save.mjs              # newest save in Documents/The Witcher 3/gamesaves
//     node tools/check-save.mjs path/to.sav  # a specific save
//     node tools/check-save.mjs --dlc        # also list Hearts of Stone / Blood and Wine cards
//
// Also writes public/missing.js, next to index.html, so the map greys out spots where you already have every card.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { newestSave } from './w3lib.mjs';
import { loadPlayers, loadSpots, readData } from './spot-needs.mjs';

const require = createRequire(import.meta.url);
const { cardItems } = require('../src/save-fix.js');
const { keepsCard, dueWarning, ruleFacts: factsOf, decompress, readCollection, readGiven, readFacts, readPlayerPosition, readShopkeepers, readClock, awayNow, hasLeft, awayFacts, needFacts, talkOff } = require('../src/gwent-save.js');
const { toMap } = require('../src/game-coords.js');
const HERE = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

const norm = s => (s.toLowerCase().startsWith('(buy) ') ? s.toLowerCase().slice(6) : s.toLowerCase()).trim();
const pad = n => String(n).padStart(2, '0');

const argv = process.argv.slice(2);
const args = argv.filter(a => !a.startsWith('--'));
const showDlc = argv.includes('--dlc');
const rules = readData('missables.json');
const spots = loadSpots(), players = loadPlayers();
const starter = readData('starter-cards.json'), { pool, poolItems } = readData('guide.json');
const poolFacts = poolItems.map(k => `merchant_card_gwint_card_${k}_already_given`);
const ruleFacts = [...new Set(['gwint_all_cards_collected', ...poolFacts, ...Object.entries(rules).flatMap(([id, r]) => id === '_about' ? [] : factsOf(r)), ...spots.flatMap(s => (s.needs || []).flatMap(needFacts)), ...players.flatMap(p => p.facts), ...players.flatMap(awayFacts)])];
let file, owned, items, facts, given, pos = null, clock = null, seen = {};
try {
  file = args[0] ?? newestSave();
  const body = decompress(fs.readFileSync(file));
  owned = readCollection(body);
  items = cardItems(body);
  facts = readFacts(body, ruleFacts);
  given = readGiven(body, readData('cards.json').filter(c => pool[c.name]).map(c => c.item ?? c.key), players.flatMap(p => p.facts));
  const p = readPlayerPosition(body);
  pos = p && toMap(p.world, p.x, p.y);
  clock = readClock(body);
  seen = readShopkeepers(body, players.flatMap(p => p.t));
} catch (e) {
  console.error(e.message);
  process.exit(1);
}

const cards = readData('cards.json');
// lost: that opponent can no longer be played in this save; moved: gone, but the card is elsewhere
const spotState = s => { const r = rules[s.id]; if (!r) return null; if ((r.lost || []).some(x => facts[x]) && !(r.unless || []).some(x => facts[x])) return 'lost'; if ((r.moved || []).some(x => facts[x])) return 'moved'; return null; };
const srcStates = new Map();
const where = new Map();
const addWhere = (k, v) => { if (!where.has(k)) where.set(k, []); where.get(k).push(v); };
const ownedNorm = new Set(cards.filter(c => owned[c.index]).map(c => norm(c.name)));
// what still has to happen before this card can be had here
const unmet = (s, c) => { const left = waits(s, c); return left.length ? left : (s.needs || []).filter(n => n.off && (!n.for || n.for.some(x => norm(x) === norm(c))) && talkOff(n, facts)).map(n => n.for ? n.t.replace(/^.*?: /, '') : n.t); };
const waits = (s, c) => (s.needs || []).filter(n => !n.off && (!n.for || n.for.some(x => norm(x) === norm(c))) && !(n.cards || []).some(x => ownedNorm.has(norm(x))) && !(n.facts || []).some(x => facts[x])).map(n => n.for ? n.t.replace(/^.*?: /, '') : n.t);
// a card that can still be gone for good: no place keeps it within reach
const atRisk = c => !spots.some(s => (showDlc || !s.dlc) && s.cards.some(x => norm(x) === norm(c)) && keepsCard(s, rules[s.id], facts));
for (const s of spots) {
  if (s.dlc && !showDlc) continue;
  for (const c of s.cards) {
    const how = c.startsWith('(buy)') || s.kind === 'shop' ? 'buy' : s.kind === 'loot' ? 'find' : 'win';
    const st = spotState(s);
    if (!srcStates.has(norm(c))) srcStates.set(norm(c), []);
    srcStates.get(norm(c)).push(st);
    const missTag = st === 'lost' ? ' (MISSED)' : st === 'moved' ? ` (MOVED: ${rules[s.id].note})` : s.missable && atRisk(c) ? ' (MISSABLE)' : '';
    addWhere(norm(c), `${how}: ${s.t.replaceAll(' (buy)', '')}, ${s.place}${missTag}${!st && unmet(s, c).length ? ` (${waits(s, c).length ? 'NOT YET, needs' : 'NOT NOW'}: ${unmet(s, c).join('; ')})` : ''}${s.unsure ? ` (UNCONFIRMED: ${s.unsure})` : ''}`);
  }
}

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
console.log(`Have ${have.length} of ${types.size} ${showDlc ? 'card types' : 'base-game card types'}; missing ${miss.length}${missed.length ? `, missed for good ${missed.length}` : ''}.`);
// one per fact: a few players share one in the game
const ordinary = [...new Map(players.filter(p => (!p.spot || p.random) && (!p.absent || p.facts.some(f => facts[f]) || p.t.some(t => seen[t]))).map(p => [p.facts[0], p])).values()];
console.log(`Ordinary players beaten: ${ordinary.filter(p => p.facts.some(f => facts[f])).length} of the ${ordinary.length} the save can tell apart (${poolFacts.every(f => facts[f]) ? 'all 51 random cards are won, so the others give nothing' : 'each gives one random card'}).\n`);
const left = ordinary.filter(p => hasLeft(p, facts) && !p.facts.some(f => facts[f]));
if (left.length) console.log(`Gone for good, never beaten: ${left.map(p => p.n).join(', ')}.\n`);
// players who are held somewhere else for now
const held = players.filter(p => awayNow(p, facts) && !p.facts.some(f => facts[f]));
if (held.length) console.log('Not at their usual place yet\n' + held.map(p => `  ${p.n}: ${p.away.t}`).join('\n') + '\n');
// the quest counts items, and New Game Plus removes those
const questCards = [...new Set(cards.filter(c => c.collect).map(c => c.name))], counted = questCards.filter(n => cards.some(c => c.name === n && c.collect && items.has(c.item ?? c.key))).length;
const allOwned = questCards.every(n => ownedNorm.has(norm(n)));
if (!facts.gwint_all_cards_collected && allOwned && counted < questCards.length) console.log(`Every card for Collect 'Em All is in the collection, but only ${counted} of ${questCards.length} count. The quest only counts cards got in this playthrough, and New Game Plus keeps the deck without them: get the others again.\n`);
// a bug in game version 5.02: docs/card-sources.md, "Collect 'Em All"
if (!facts.gwint_all_cards_collected && allOwned && counted === questCards.length) console.log("Every card for Collect 'Em All is owned. If the quest is still active, that is a bug in game version 5.02, not a missing card; on PC \"Fix my save\" on https://gwentm.app/ repairs a copy of the save, or a mod can fix it (nexusmods.com/witcher3/mods/13133 or nexusmods.com/witcher3/mods/11260).\n");
// missable places whose deadline this save is close to, most urgent first
const due = spots.filter(s => s.missable && (showDlc || !s.dlc) && !spotState(s)).map(s => ({ s, w: dueWarning(rules[s.id], facts), left: s.cards.filter(c => !ownedNorm.has(norm(c)) && atRisk(c)) })).filter(x => x.w && x.left.length).sort((a, b) => !!b.w.now - !!a.w.now);
if (due.length) {
  console.log('Deadlines close by');
  for (const { s, w, left } of due) console.log(`  - ${w.now ? 'NOW' : 'SOON'}: ${w.t} (${s.t.replaceAll(' (buy)', '')}: ${left.map(c => c.replace(/^\(buy\) /, '')).join(', ')})`);
  console.log();
}
for (const f of ['Leader', 'Neutral', 'Northern Realms', 'Nilfgaard', "Scoia'tael", 'Monsters', 'Skellige']) {
  const group = miss.filter(t => t.faction === f).sort(byName);
  if (!group.length) continue;
  console.log(`${f} (${group.length} missing)`);
  for (const t of group) {
    const src = [...new Set(where.get(norm(t.name)) ?? [])];
    const tag = t.dlc ? ` [${t.dlc}]` : '';
    console.log(`  - ${t.name}${tag}: ${src.length ? src.join('; ') : starter[t.name] ?? 'random reward: beat any ordinary gwent player for the first time'}`);
  }
  console.log();
}

if (missed.length) {
  console.log(`Missed (can no longer be won in this save) (${missed.length})`);
  for (const t of missed.sort(byName)) console.log(`  - ${t.name}: ${[...new Set(where.get(norm(t.name)) ?? [])].join('; ')}`);
  console.log();
}

const js = path.join(HERE, 'public', 'missing.js');
// expansion cards too, with or without --dlc: the page has its own filter for them
const ownedNames = [...new Set(cards.filter(c => c.dlc !== 'bonus' && owned[c.index]).map(c => c.name))].sort();
fs.writeFileSync(js, 'window.GWENT_SAVE = ' + JSON.stringify({ save, date: when, time: Math.floor(d.getTime()), have: ownedNames, copies: owned, given, counted, facts, factList: ruleFacts, pos, clock, seen }) + ';\n');
console.log(`Map data updated: ${js}`);
