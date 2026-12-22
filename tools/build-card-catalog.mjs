// Build cards.json from the installed game: every gwent card index (as the save's collection stores it),
// its English name, faction, and whether it belongs to an expansion. Only needs re-running after a game patch.
//
//     node tools/build-card-catalog.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gameDir, readBundle, readStrings } from './w3lib.mjs';

const HERE = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const FILES = {
  cards: 'gameplay\\items\\def_gwint_cards_final.xml',
  leaders: 'gameplay\\items\\def_gwint_battle_king_cards.xml',
};
const FACTIONS = {
  F_NEUTRAL: 'Neutral', F_NORTHERN_KINGDOM: 'Northern Realms', F_NILFGAARD: 'Nilfgaard',
  F_SCOIATAEL: "Scoia'tael", F_NO_MANS_LAND: 'Monsters', F_SKELLIGE: 'Skellige',
};
const LEADER_FACTION = { 1: 'Northern Realms', 2: 'Nilfgaard', 3: "Scoia'tael", 4: 'Monsters', 5: 'Skellige' };
// Expansion cards per the wiki categories "Hearts of Stone gwent" and "Blood and Wine gwent".
const HOS = new Set(['olgierd', 'mrmirror', 'mrmirror_foglet', 'cow', 'toad', 'schirru']);
const BAW = new Set(['mushroom', 'skellige_storm']);
// Never in a collection you can complete: Roach is a free bonus card, the others only appear during a game (summoned or transformed).
const SKIP = new Set(['roach', 'cow_czart', 'hemdal', 'berserker_bear', 'young_berserker_bear']);

function* cardsIn(xml) {
  xml = xml.replace(/<!--[\s\S]*?-->/g, '');
  for (const m of xml.matchAll(/<card\s+index="(\d+)"([\s\S]*?)>/g)) {
    const attrs = Object.fromEntries([...m[2].matchAll(/(\w+)="([^"]*)"/g)].map(a => [a[1], a[2]]));
    yield [parseInt(m[1], 10), attrs];
  }
}

const g = gameDir();
const want = new Set(Object.values(FILES));
const xml = {};
for (const [n, b] of readBundle(`${g}/content/content0/bundles/xml.bundle`, n => want.has(n))) {
  xml[n] = new TextDecoder('utf-8').decode(b); // strips a leading BOM, like utf-8-sig
}
const loc = readStrings(`${g}/content/content0/en.w3strings`);

const out = [];
for (const [kind, file] of Object.entries(FILES)) {
  for (const [idx, a] of cardsIn(xml[file])) {
    const key = a.title ?? '', short = a.name ?? '';
    let name = (loc(key) || key).replaceAll('<br>', ': ').trim();
    if (name.toLowerCase() === 'mysterious elf') name = 'Mysterious Elf';
    let faction, leader;
    if (kind === 'leaders') { faction = LEADER_FACTION[Math.floor(idx / 1000)]; leader = true; }
    else { faction = FACTIONS[a.faction_index] ?? 'Neutral'; leader = false; }
    const base = short.replace(/\d+$/, '');
    let dlc;
    if (SKIP.has(base) || name.startsWith('map_location')) dlc = 'bonus';
    else if (faction === 'Skellige' || BAW.has(base)) dlc = 'Blood and Wine';
    else if (HOS.has(base) || short.endsWith('_platinium')) dlc = 'Hearts of Stone';
    else dlc = null;
    out.push({ index: idx, key: short, name, faction, leader, dlc });
  }
}

const dest = path.join(HERE, 'data', 'cards.json');
fs.writeFileSync(dest, JSON.stringify(out, null, 1));
const baseTypes = new Set(out.filter(c => !c.dlc).map(c => c.name));
console.log(`${out.length} cards, ${baseTypes.size} base-game card types -> ${dest}`);
