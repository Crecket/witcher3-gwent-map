// Build cards.json from the installed game: every gwent card index (as the save's collection stores it),
// its English name, faction, whether it belongs to an expansion, whether Collect 'Em All counts it (`collect`), and the stats of heroes and leaders. Only needs re-running after a game patch.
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
    // the flags stand between this tag and the card's end
    const flags = [...xml.slice(m.index, xml.indexOf('</card>', m.index)).matchAll(/<flag\s+name="(\w+)"/g)].map(a => a[1]);
    yield [parseInt(m[1], 10), attrs, flags];
  }
}

// what the pages of the hero and leader cards show: strength, rows and the game's own name for the ability
const ROWS = { TYPE_MELEE: 'Close combat', TYPE_RANGED: 'Ranged combat', TYPE_SIEGE: 'Siege' };
function stats(flags, a) {
  const effect = flags.find(f => /^(EFFECT|CP)_/.test(f) && f !== 'EFFECT_NONE');
  if (flags.includes('TYPE_KING')) return { effect };
  if (!flags.includes('TYPE_HERO')) return {};
  return { hero: true, power: +a.power, rows: flags.filter(f => ROWS[f]).map(f => ROWS[f]), ...(flags.includes('TYPE_SPY') && { spy: true }), effect };
}

const g = gameDir();
const want = new Set(Object.values(FILES));
const xml = {};
for (const [n, b] of readBundle(`${g}/content/content0/bundles/xml.bundle`, n => want.has(n))) {
  xml[n] = new TextDecoder('utf-8').decode(b); // strips a leading BOM, like utf-8-sig
}
// the quest counts items with this tag, not cards; a few items have another internal name than their card, so the shown name counts too
const counted = new Set(), items = new Map();  // items: name without gwint_card_ -> its name key
for (const [, b] of readBundle(`${g}/content/content0/bundles/xml.bundle`, n => /\\def_item_gwint\.xml$/.test(n))) {
  const text = new TextDecoder(b[0] === 0xff ? 'utf-16le' : 'utf-8').decode(b).replace(/<!--[\s\S]*?-->/g, '');
  for (const m of text.matchAll(/<item\s+name="gwint_card_([^"]+)"([\s\S]*?)<\/item>/g)) {
    if (m[2].includes('GwintCollectorAchievement')) {
      const key = m[2].match(/localisation_key_name\s*=\s*"([^"]*)"/)?.[1];
      counted.add(m[1]).add(key); items.set(m[1], key);
    }
  }
}
const loc = readStrings(`${g}/content/content0/en.w3strings`);

// the item of a counted card, when it is not named after the card
const digits = s => s.match(/\d*$/)[0], shorts = new Set(Object.values(FILES).flatMap(f => [...cardsIn(xml[f])].map(([, a]) => a.name)));
const itemOf = (short, key) => items.has(short) ? undefined : [...items].find(([n, k]) => k === key && !shorts.has(n) && digits(n) === digits(short))?.[0];

const out = [];
for (const [kind, file] of Object.entries(FILES)) {
  for (const [idx, a, flags] of cardsIn(xml[file])) {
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
    out.push({ index: idx, key: short, name, faction, leader, dlc, ...((counted.has(short) || counted.has(key)) && { collect: true, item: itemOf(short, key) }), ...stats(flags, a) });
  }
}

const dest = path.join(HERE, 'data', 'cards.json');
fs.writeFileSync(dest, JSON.stringify(out, null, 1));
const baseTypes = new Set(out.filter(c => !c.dlc).map(c => c.name));
console.log(`${out.length} cards, ${baseTypes.size} base-game card types -> ${dest}`);
