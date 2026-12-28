// data/spots.json with the region requirement (data/region-needs.json) added in front of each spot's own needs.
// Used by build.mjs and check-save.mjs, so the page and the command line agree. region: true means "only show while not met".
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const data = join(dirname(fileURLToPath(import.meta.url)), '..', 'data');
export const readData = (n) => JSON.parse(readFileSync(join(data, n), 'utf8'));

// the fact the game sets on the first win against an ordinary player (GiveMerchantRandomGwintCardToPlayerQuest)
const wonFact = (tag) => `merchant_card_${tag}_card_already_given`;

// data/players.json with those facts: players that are a spot of their own (`spot`) and the rest (map markers)
export const loadPlayers = () => readData('players.json').map((p) => ({ ...p, facts: p.t.map(wonFact) }));

export function loadSpots() {
  const players = loadPlayers();
  const regions = readData('region-needs.json');
  const all = readData('spots.json');
  for (const p of players) if (p.spot && !all.some((s) => s.id === p.spot)) throw new Error(`players.json: no spot "${p.spot}"`);
  return all.map((spot) => {
    const p = players.find((x) => x.spot === spot.id);
    const s = p ? { ...spot, player: { t: p.t, facts: p.facts, random: !!p.random, shared: p.shared, note: p.note, at: p.at } } : spot;
    const r = regions[s.region ?? s.m];
    for (const n of s.needs ?? []) for (const c of n.for ?? []) if (!s.cards.includes(c)) throw new Error(`${s.id}: needs.for names "${c}", which is not one of its cards`);
    return r ? { ...s, needs: [{ ...r, region: true }, ...(s.needs ?? [])] } : s;
  });
}
