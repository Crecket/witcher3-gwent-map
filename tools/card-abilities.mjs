// What a card does, in words: its row, strength and ability, for the enlarged cards and the guide pages.
// The effects come from data/card-values.json (written by opponent-decks.mjs) and, for leaders, data/cards.json. The texts follow the game's own descriptions (en.w3strings).
import { readData } from './spot-needs.mjs';
import share from '../src/share.js';

const TEXT = {
  EFFECT_NURSE: ['Medic', 'Play one card from your discard pile right away (no heroes or special cards).'],
  EFFECT_DRAW_X2: ['Spy', "Goes on your opponent's side and counts for them. You draw 2 cards."],
  EFFECT_IMPROVE_NEIGHBOURS: ['Morale boost', '+1 strength to all other units in its row.'],
  EFFECT_SAME_TYPE_MORALE: ['Tight bond', 'Next to a card with the same name, the strength of both is doubled.'],
  EFFECT_HORN: ["Commander's Horn", 'Doubles the strength of all units in its row. Only one per row works.'],
  EFFECT_SCORCH: ['Scorch', 'Destroys the strongest card or cards on the whole battlefield, yours too.'],
  EFFECT_MUSHROOM: ['Mardroeme', 'Turns all Berserkers in its row into bears.'],
  EFFECT_UNSUMMON_DUMMY: ['Decoy', 'Swap it with one of your cards on the battlefield to take that card back into your hand.'],
  WEATHER_MELEE: ['Weather', 'Sets the strength of all close combat units to 1, for both players.'],
  WEATHER_RANGED: ['Weather', 'Sets the strength of all ranged units to 1, for both players.'],
  WEATHER_SIEGE: ['Weather', 'Sets the strength of all siege units to 1, for both players.'],
  WEATHER_RANGED_SIEGE: ['Weather', 'Sets the strength of all ranged and siege units to 1, for both players.'],
  WEATHER_CLEAR_SKY: ['Weather', 'Removes all weather effects.'],
  CP_MELEE_SCORCH: ['Scorch, close combat', "Destroys your opponent's strongest close combat units, if that row has a strength of 10 or more."],
  CP_SIEGE_SCORCH: ['Scorch, siege', "Destroys your opponent's strongest siege units, if that row has a strength of 10 or more."],
  EFFECT_RANGED_SCORCH: ['Scorch, ranged', "Destroys your opponent's strongest ranged units, if that row has a strength of 10 or more."],
};
const LEADER = {
  ...Object.fromEntries(['CP_MELEE_SCORCH', 'CP_SIEGE_SCORCH', 'EFFECT_RANGED_SCORCH'].map((k) => [k, TEXT[k][1].replace('Destroys', 'Destroy')])),
  CP_PICK_FOG_CARD: 'Play an Impenetrable Fog card from your deck.',
  CP_PICK_RAIN_CARD: 'Play a Torrential Rain card from your deck.',
  CP_PICK_FROST_CARD: 'Play a Biting Frost card from your deck.',
  CP_PICK_WEATHER_CARD: 'Play any weather card from your deck.',
  CP_CLEAR_WEATHER: 'Clear all weather effects.',
  CP_MELEE_HORN: "Double the strength of your close combat units, unless a Commander's Horn is on that row.",
  CP_RANGE_HORN: "Double the strength of your ranged units, unless a Commander's Horn is on that row.",
  CP_SIEGE_HORN: "Double the strength of your siege units, unless a Commander's Horn is on that row.",
  CP_VIEW_3_ENEMY_CARDS: "Look at 3 random cards from your opponent's hand.",
  CP_COUNTER_KING_ABLILITY: "Cancel your opponent's leader ability.",
  CP_RESURECT_FROM_ENEMY: "Draw a card from your opponent's discard pile.",
  CP_11TH_CARD: 'Draw one extra card at the start of the battle.',
  CP_BIN2_PICK1: 'Discard 2 cards and draw 1 card of your choice from your deck.',
  CP_RESURECT_CARD: 'Return a card from your discard pile to your hand.',
  EFFECT_RANDOM_RESSURECT: 'Cards that bring a unit back to the battlefield bring back a random one, for both players.',
  EFFECT_AGILE_REPOSITION: 'Move your agile units to the row where they are strongest.',
  EFFECT_DOUBLE_SPY: 'Doubles the strength of all spies, for both players.',
  EFFECT_WEATHER_RESISTANT: 'Your units lose only half their strength in bad weather.',
  EFFECT_GRAVEYARD_SHUFFLE: "Shuffle both players' discard piles back into their decks.",
};
const ROW = { M: 'Close combat', R: 'Ranged', S: 'Siege' };
const list = readData('cards.json'), values = readData('card-values.json'), byKey = Object.fromEntries(list.map((c) => [c.key, c]));
const and = (l) => l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0];

// { k: "Hero · Close combat · strength 10", a: [[name, text], ...] }
export function cardText(c) {
  if (c.leader) {
    if (!LEADER[c.effect]) throw new Error(`no text for the ability of ${c.name}: ${c.effect}`);
    return { k: 'Leader', a: [['Leader ability', LEADER[c.effect]]] };
  }
  const [power, special, hero, rows, effect, calls = []] = values[c.index], a = [], own = share.cardName(c);
  const names = [...new Set(calls.map((k) => share.cardName(byKey[k])))], others = names.filter((n) => n !== own);
  if (hero) a.push(['Hero', 'Special cards and abilities have no effect on it.']);
  if (rows === 'MR' && !special) a.push(['Agile', 'You choose: close combat or ranged. It stays in that row.']);
  if (effect === 'EFFECT_SUMMON_CLONES') a.push(['Muster', `Also plays every ${names.includes(own) && !others.length ? 'other ' + own : and(others)} from your deck.`]);
  else if (effect === 'EFFECT_SUICIDE_SUMMON') a.push(['Summon avenger', `When it leaves the battlefield, ${others[0]} (strength ${values[byKey[calls[0]].index][0]}) takes its place.`]);
  else if (effect === 'EFFECT_MORPH') a.push(['Berserker', `Turns into a bear, ${others[0]} (strength ${values[byKey[calls[0]].index][0]}), when a Mardroeme is in its row.`]);
  else if (effect) { if (!TEXT[effect]) throw new Error(`no text for the ability of ${c.name}: ${effect}`); a.push(TEXT[effect]); }
  const kind = special ? ['Special card'] : [hero && 'Hero', [...rows].map((r) => ROW[r]).join(' or ').replace('or R', 'or r'), `strength ${power}`].filter(Boolean);
  return { k: kind.join(' · '), a };
}

// by name, for every card a page can show
export const cardTexts = () => { const { cards } = share.catalog(list); return Object.fromEntries(Object.values(cards).map((c) => [share.cardName(c), cardText(c)])); };
