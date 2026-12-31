// What has to happen before each gwent opponent can be talked to at all: the evidence behind `off` and part of `needs` in data/spots.json.
//   node tools/gwent-dialogs.mjs   writes data/gwent-dialogs.json (needs the Steam install, W3_GAME)
// A gwent quest hangs its "let's play" choice on the opponent's ordinary dialogue. When that dialogue isn't running there is no gwent, whatever
// the gwent quest itself says. Quests switch it with two facts, <name>_dd_stop and <name>_dd_start. Only the unmodded game is read.
import fs from 'node:fs';
import path from 'node:path';
import { gameDir, readBundle } from './w3lib.mjs';
import { parse } from './cr2w.mjs';

// the dialogue scene each spot's gwent choice hangs on
const SPOTS = {
  baron_default: 'v-baron', crach_default: 's-crach', dijkstra_default: 'v-dijkstra', lambert_default: 'v-lambert', lugos_the_mad_default: 's-lugos',
  master_alchemist_gremista_default: 's-gremist', mousesack_default: 's-ermion', roche_default: 'v-roche', talar_default: 'v-thaler',
  zoltan_chivay_default: 'v-zoltan', shop_novigrad_kingfisher_inn_olivier: 'v-olivier', crossroads_barkeep_default: 'v-crossroads',
  q101_01a_inkeep_int: 'v-crossroads', mq1050_scene: 'v-oldsage', shop_kaer_trolde_sjusta: 's-sjusta', shop_nml_boat_maker: 'v-boatwright',
  shop_novigrad_rich_district_passiflora_serenity: 'v-serenity', shop_novigrad_whitebridge_inn_stjepan: 'v-stjepan',
  shop_scoiatael_camp_novigrad: 'v-elfmerchant', vimme_vivaldi_default: 'v-vimme',
  // the expansions: the game hangs on the opponent's own dialogue in the same graph
  olgierd_default: 'v-olgierd', shani_default: 'v-shani', shop_circus_camp_merchant_01: 'v-circus', shop_tailor: 't-tailor', shop_cammerlengo: 't-camerlengo',
  shop_09_ravello_herbalist: 't-ravello', shop_12_tournament_meadows_armourer: 't-tourney-armorer', shop_13_tournament_meadows_blacksmith: 't-tourney-blacksmith',
  shop_14_tournament_meadows_barber: 't-tourney-barber', shop_18_cocatrice_inn_innkeeper: 't-cockatrice', shop_19_rafstmen_village_innkeeper: 't-barrel-bung',
  shop_22_port_butcher: 't-butcher', shop_25_tournament_meadows_innkeper: 't-tourney-inn', shop_31_trappers_village_innkeeper: 't-scarlet-cardinal',
  shop_32_trappers_village_armourer: 't-francollarts-armorer', shop_37_city_west_innkeeper: 't-pheasantry', shop_38_city_west_armourer: 't-hauteville-armorer',
  shop_41_city_west_alchemist: 't-perfumery', shop_43_city_east_wine_merchant: 't-adder', shop_45_city_east_merchant: 't-dupont',
  shop_46_city_south_herbalist: 't-herbstore', shop_47_brothel_mom: 't-belles',
};
const base = (s) => String(s).split(/[\\/]/).pop().replace(/\.\w+$/, '');
const graphs = new Map(), expansion = new Set();
for (const bundle of ['startup', 'ep1', 'bob']) for (const [name, raw] of readBundle(path.join(gameDir(), `content/content0/bundles/${bundle}.bundle`), (n) => n.endsWith('.w2phase'))) {
  if (graphs.has(base(name)) || !/_dd_st|InteractionDialog|CQuestContextDialogBlock/.test(raw.toString('latin1'))) continue;
  graphs.set(base(name), parse(raw));
  if (bundle !== 'startup') expansion.add(base(name));
}

// scenes that a gwent quest adds its choice to
const targets = new Set();
for (const g of graphs.values()) if (g.ch.some((c) => c.cls === 'CGwintMinigame')) for (const c of g.ch) if (c.cls === 'CQuestContextDialogBlock') targets.add(base(c.p.targetScene));

// who sets a fact, as "graph (part of the quest)"
const setBy = (fact) => [...new Set([...graphs].flatMap(([name, g]) => g.ch.filter((c) => c.p.factID === fact).map((c) => {
  const up = g.ch[(g.ch[c.parent - 1]?.parent ?? 0) - 1]?.p.name;
  return up ? `${name} (${up})` : name;
})))].sort();

const out = {};
for (const [name, g] of graphs) for (const c of g.ch) {
  const scene = base(c.p.scene);
  if (c.cls !== 'CQuestInteractionDialogBlock' || !SPOTS[scene]) continue;
  const near = g.ch.filter((x) => x.parent === c.parent), own = expansion.has(name) && near.some((x) => x.cls === 'CQuestGraphMinigameBlock');
  if (!own && !targets.has(scene)) continue;
  const below = (x) => g.ch.filter((y) => y.parent === x.i).flatMap((y) => [y.p.factId, ...below(y)]).filter(Boolean);
  const leads = (x) => JSON.stringify(x.p.cachedConnections ?? '').includes(`"#${c.i}"`);
  const waits = near.filter((x) => x.cls === 'CQuestPauseConditionBlock').flatMap(below);
  const stop = waits.find((f) => f.endsWith('_dd_stop')), start = waits.find((f) => f.endsWith('_dd_start'));
  // an input of its own that isn't the "Restart" one: the dialogue runs from the beginning of the game
  const open = near.some((x) => x.cls === 'CQuestPhaseInputBlock' && x.p.socketID !== 'Restart' && leads(x)) || (own && !start && !stop);
  (out[SPOTS[scene]] ??= []).push({ scene, graph: name, open, ...(start && { start, startedBy: setBy(start) }), ...(stop && { stop, stoppedBy: setBy(stop) }) });
}
const unknown = [...targets].filter((t) => !SPOTS[t]).sort();
const lines = Object.entries(out).sort(([a], [b]) => (a < b ? -1 : 1)).map(([id, v]) => `  ${JSON.stringify(id)}: [\n${v.map((e) => '   ' + JSON.stringify(e)).join(',\n')}\n  ]`);
fs.writeFileSync(path.join(import.meta.dirname, '..', 'data/gwent-dialogs.json'), `{
 "_about": "Evidence, not used by the page: the dialogues that opponents' gwent choices hang on, written by tools/gwent-dialogs.mjs. open: runs from the start of the game; false with a start fact means it waits for that fact. stop, start: the facts that switch it off and on, and the quests that set them. While stop is set in a save, that opponent can't be talked to. Robert Hilbert is left out: he only exists in his quest scene.",
 "spots": {\n${lines.join(',\n')}\n }
}\n`);
console.log(`${Object.keys(out).length} opponents; gwent quests also use these scenes, which belong to no spot: ${unknown.join(', ') || 'none'}`);
for (const [id, v] of Object.entries(out)) if (!v.some((e) => e.open)) console.log(`  not open from the start: ${id} (${v.map((e) => e.start ?? 'no switch').join(', ')})`);
