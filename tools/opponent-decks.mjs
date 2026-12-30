// The deck of every gwent opponent on each difficulty, and the strength of every card, read from the game.
//   node tools/opponent-decks.mjs   writes data/opponents.json and data/card-values.json (needs the Steam install, W3_GAME)
// Run it again after a game patch, or after adding an opponent or player. Only the unmodded game is read.
import fs from 'node:fs';
import path from 'node:path';
import { gameDir, readBundle } from './w3lib.mjs';
import { parse } from './cr2w.mjs';
import { readData, loadPlayers, loadSpots } from './spot-needs.mjs';
import share from '../src/share.js';

const bundles = path.join(gameDir(), 'content/content0/bundles'), out = (f) => path.join(import.meta.dirname, '..', 'data', f);
const text = (b) => new TextDecoder(b[0] === 255 ? 'utf-16le' : 'utf-8').decode(b).replace(/<!--[\s\S]*?-->/g, '');
const xml = {};
for (const [n, b] of readBundle(path.join(bundles, 'xml.bundle'), (n) => /items\\def_gwint_(decks|cards_final)\.xml$/.test(n))) xml[/decks/.test(n) ? 'decks' : 'cards'] = text(b);

// --- cards: [strength, 1 for a special card, 1 for a hero, rows, ability, keys of the cards it plays or turns into] ---
const values = {};
function ability(xml) {
  const flags = [...xml.matchAll(/<flag\s+name="(EFFECT|CP)_(\w+)"/g)].map((m) => [m[1], m[2]]).filter(([, f]) => f !== 'NONE');
  if (/TYPE_WEATHER/.test(xml)) return 'WEATHER_' + flags.map(([, f]) => f).join('_');
  if (flags.length > 1) throw new Error('a card with two abilities: ' + xml);
  return flags.length ? flags[0].join('_') : '';
}
for (const m of xml.cards.matchAll(/<card\s+index="(\d+)"[\s\S]*?<\/card>/g)) values[m[1]] = [Number(m[0].match(/power="(\d+)"/)?.[1] ?? 0), /TYPE_CREATURE/.test(m[0]) ? 0 : 1, /TYPE_HERO/.test(m[0]) ? 1 : 0,
  ['MELEE', 'RANGED', 'SIEGE'].filter((r) => m[0].includes(`"TYPE_${r}"`)).map((r) => r[0]).join(''), ability(m[0]), [...(m[0].match(/<summonFlags>([\s\S]*?)<\/summonFlags>/)?.[1] ?? '').matchAll(/name="(\w+)"/g)].map((x) => x[1])];

// --- decks ---
const list = readData('cards.json'), { byIndex } = share.catalog(list), byKey = {}, unknown = new Set();
for (const c of list) for (const k of [c.key, c.item]) if (k) byKey[k] = byIndex[c.index];
const card = (n) => {
  n = n.replace(/^(geralt|ciri)gog$/, '$1');  // the GOG cards of these two are the same cards
  const k = byKey[n] ?? byKey['gwint_card_' + n] ?? byKey[n.replace(/^gwint_card_/, '')];
  if (k == null) unknown.add(n);
  return k;
};
const known = (l) => l.filter((x) => (Array.isArray(x) ? x[0] : x) != null), decks = {};
for (const m of xml.decks.matchAll(/<deck_collection name="([^"]+)"[\s\S]*?<\/deck_collection>/g)) {
  const lv = {};
  for (const d of m[0].matchAll(/<deck\s+difficulty="(\d)"\s+leaderCard="([^"]*)"[^>]*>([\s\S]*?)<\/deck>/g)) lv[d[1]] = { l: card(d[2]), c: known([...d[3].matchAll(/name="([^"]+)"/g)].map((x) => card(x[1]))) };
  const more = m[0].match(/<dynamicCards>[\s\S]*?<\/dynamicCards>/)?.[0] ?? '';
  decks[m[1]] = { lv, more: known([...more.matchAll(/<card\s+name="([^"]+)"\s+difficulty="(\d+)"/g)].map((x) => card(x[1]))) };
}

// --- who plays which: the gwent blocks in the quest graphs name the deck, and the blocks around them the opponent ---
const games = [];
for (const b of ['startup', 'bob', 'ep1']) for (const [name, raw] of readBundle(path.join(bundles, b + '.bundle'), (n) => n.endsWith('.w2phase'))) {
  if (!raw.includes('CGwintMinigame')) continue;
  const g = parse(raw);
  for (const c of g.ch) if (c.cls === 'CGwintMinigame') {
    const around = [];
    for (let u = g.ch[c.parent - 1], k = 0; u && k < 8; u = g.ch[u.parent - 1], k++) if (u.p.name) around.push(u.p.name);
    games.push({ quest: name.split(/[\\/]/).pop().replace(/\.\w+$/, ''), around, deck: c.p.deckName });
  }
}
const deckOf = (t) => games.find((g) => g.around.includes(t))?.deck;
// characters, by spot
const SPOTS = {
  'wo-aldert': 'NilfPrologue', 'v-baron': 'Baron', 'v-haddy': 'CardProdigy', 'v-boatwright': 'BoatBuilder', 'v-oldsage': 'Hermit', 'v-crossroads': 'CrossroadsInnkeeper', 'v-stjepan': 'Stjepan', 'v-olivier': 'Olivier', 'v-vimme': 'VimmeVivaldi',
  'v-serenity': 'MarkizaSerenity', 'v-highstakes': ['NKTournament', 'NilfTournament', 'ScoiaTournament', 'NMLTournament'], 'v-dijkstra': 'Dijkstra', 'v-elfmerchant': 'ScoiaTrader', 'v-zoltan': 'Zoltan', 'v-roche': 'Roche', 'v-lambert': 'Lambert',
  'v-thaler': 'Thaler', 'v-vegelbud': ['NilfNormal', 'ScoiaNormal', 'NMLNormal'], 'v-hilbert': 'Gambler', 'v-shani': 'Shani', 'v-olgierd': 'Olgierd', 's-ermion': 'Mousesack', 's-gremist': 'Gremista', 's-crach': 'Crach', 's-sjusta': 'Sjusta',
  's-lugos': 'LugosTheMad', 't-tournament': ['ScoiaTournament2', 'SkelTournament2', 'NilfTournament2', 'NMLTournament2'], 'x-siegemaster': 'NilfNormal',
};
// ordinary players whose block has another name than their merchant tag
const BLOCK = {
  elihal: 'Elihal', fergus_graem: 'fergus graem', sq108_blacksmith_woman: 'sq108 blacksmith woman', novigrad_citizen_district_golden_sturgeon_inkeeper_01: 'novigrad_citizen_district_golden_sturgeon_innkeeper_01', jonas: 'Jonas',
  circus_camp_merchant_01: 'Circus Camp Merchant', shop_cammerlengo: 'shop_camerling', kingfisher_replacement_01: 'Traveling Merchant 01',
};
const NAMED = { "Armorer, Pete's Landing (once rescued)": 'barons_keep_armorer_01', 'Smith, Larvik': 'larvik_smith_01', 'Smith, Fyresdal': 'fyresdal_smith_01', 'Blacksmith, Fayrlund': 'ferlund_blacksmith_01' };
const spots = {}, players = {}, none = [];
for (const s of loadSpots()) if (SPOTS[s.id]) spots[s.id] = [].concat(SPOTS[s.id]);
for (const p of loadPlayers()) {
  if (p.spot && SPOTS[p.spot]) continue;
  const d = NAMED[p.n] ? deckOf(NAMED[p.n]) : p.t.map((t) => deckOf(BLOCK[t] ?? t)).find(Boolean) ?? (p.t.includes('q705_tailor') ? games.find((g) => g.quest === 'bob_shops_and_craftsmen')?.deck : null);
  if (d && decks[d]) players[p.t.join(',')] = d; else none.push(`${p.n ?? p.spot} [${p.t}]`);
}
const used = [...new Set([...Object.values(spots).flat(), ...Object.values(players)])].sort();
for (const k of used) if (!decks[k]) throw new Error(`no deck ${k}`);

const lines = (o) => Object.entries(o).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n');
fs.writeFileSync(out('opponents.json'), `{
 "_about": "Written by tools/opponent-decks.mjs from the unmodded game. spots: the decks of each character, by spot id. players: the deck of each ordinary player, by the merchant tags in players.json. decks: lv = the deck on easy (1), normal (2) and hard (3), l = leader, c = cards, as numbers of data/cards.json; more = cards the game can add.",
 "spots": {\n${lines(spots)}\n },
 "players": {\n${lines(players)}\n },
 "decks": {\n${lines(Object.fromEntries(used.map((k) => [k, decks[k]])))}\n }
}\n`);
fs.writeFileSync(out('card-values.json'), `{\n "_about": "Written by tools/opponent-decks.mjs: card number -> [strength, 1 for a special card, 1 for a hero, rows (M close combat, R ranged, S siege), ability, keys of the cards it plays or turns into]. Leaders are not in it.",\n${lines(values)}\n}\n`);
console.log(`${Object.keys(spots).length} characters, ${Object.keys(players).length} players, ${used.length} decks; without a deck: ${none.join('; ') || 'none'}; unknown cards: ${[...unknown].join(' ') || 'none'}`);
