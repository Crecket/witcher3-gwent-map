import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { readData, loadPlayers, loadSpots } from '../tools/spot-needs.mjs';
import { cardTexts } from '../tools/card-abilities.mjs';
import share from '../src/share.js';
import mine from '../src/my-save.js';
import { body } from './fake-save.mjs';

const read = (f) => readFileSync(new URL('../public/' + f, import.meta.url), 'utf8');
const opp = readData('opponents.json'), cards = share.catalog(readData('cards.json')).cards, spots = loadSpots();

test('every opponent deck has a leader and cards that fit, on each difficulty', () => {
  for (const [name, d] of Object.entries(opp.decks)) for (const i of [1, 2, 3]) {
    const { l, c } = d.lv[i];
    assert.ok(cards[l].leader && c.length >= 10, `${name} ${i}`);
    for (const k of [...c, ...d.more]) assert.ok(cards[k] && !cards[k].leader, `${name}: ${k}`);
  }
});

test('every ordinary player has a deck, except one the game files do not name', () => {
  const ids = new Set(spots.map((s) => s.id));
  for (const [id, d] of Object.entries(opp.spots)) assert.ok(ids.has(id) && d.every((k) => opp.decks[k]), id);
  const none = loadPlayers().filter((p) => !opp.spots[p.spot] && !opp.decks[opp.players[p.t.join(',')]]).map((p) => p.t.join(','));
  assert.deepEqual(none, ['mq1051_nilfgaard_officer']);
});

test('the pages hold no save data, no unfilled part and only pictures that exist', () => {
  for (const f of ['collection.html', 'stats.html', 'players.html']) {
    const html = read(f);
    assert.doesNotMatch(html, /playthroughId":|"hours":|\.sav"[:,]\d|data:image|made-up|\/\*[A-Z]+\*\/|localhost/, f);
    for (const [, a] of html.matchAll(/"a":"([^"?]*)/g)) assert.ok(a && existsSync(new URL('../public/' + a, import.meta.url)), `${f}: ${a || 'a card without a picture'}`);
  }
  assert.match(read('collection.html'), /let save=null/);
});

test('My collection dates random cards and wins, and gives a save without decks no deck', () => {
  const html = read('collection.html'), D = JSON.parse(html.match(/const D=(\{.*\}),\$=/)[1]);
  const [item, index] = Object.entries(D.items)[0], [win, player] = Object.entries(D.who).find(([, w]) => w.o && w.n.length === 1);
  const s = mine.reader(D)(body({ cards: [{ index }], facts: { [`merchant_card_gwint_card_${item}_already_given`]: 1, [win]: 1 } }));
  assert.deepEqual(s.own, { [index]: 1 });
  assert.deepEqual([s.won.length, s.won[0].i, s.won[0].by], [1, index, player.n[0]]);
  assert.deepEqual([s.beaten, s.wins.length, s.decks.length], [1, 1, 0]);
});

test('the example on My collection is never shared', () => {
  const html = read('collection.html');
  assert.match(html, /return\{demo:true,/);
  assert.match(html, /const mine=save\?\.demo\?null:save,/);
  assert.match(html, /showExample=\(\)=>\{[^}]*begin\(\)\}/);  // not start(), which sends
});

test('every opponent opens on the opponents page and on the map, with every deck and difficulty', () => {
  const el = () => ({ innerHTML: '', dataset: {}, style: { setProperty() {} }, setAttribute() {}, addEventListener() {}, append() {}, showModal() { this.open = true; }, querySelector: () => null });
  const code = readFileSync(new URL('../src/pages/deck.js', import.meta.url), 'utf8'), part = (html, re) => JSON.parse(html.match(re)[1]);
  const page = read('players.html'), map = part(read('index.html'), /const DECK = (\{.*\});\n/);
  const people = part(page, /,P=(\[.*?\]),D=\{/), sets = [{ cards: part(page, /const C=(\{.*?\}),P=\[/), decks: part(page, /,D=(\{.*?\}),\{FAC/) }, map];
  assert.ok(people.length > 100);
  for (const { cards: C, decks } of sets) for (const p of people) for (let i = 0; i < p.d.length; i++) for (const level of [1, 2, 3]) {
    const d = el(), body = el(), stub = { ...d, querySelector: (q) => q === '.close' ? {} : null };
    const open = new Function('document', `${code};return GwentDeck`)({ createElement: () => stub }).popup({ root: body, cards: C, decks, has: () => null, my: () => 0, level: () => level });
    open({ ...p, d: [p.d[i]] });
    assert.doesNotMatch(stub.innerHTML, /undefined|NaN/, p.n);
    assert.equal(stub.innerHTML.includes('Extra cards'), decks[p.d[i]].more.length > 0, p.n);
  }
});

test('every card has a text that says what it does', () => {
  const texts = cardTexts();
  for (const [name, { k, a }] of Object.entries(texts)) {
    assert.ok(k && !/undefined|NaN/.test(k + a.flat()), name);
    for (const [n, x] of a) assert.ok(n && /\.$/.test(x), `${name}: ${x}`);
  }
  assert.deepEqual(texts['Biting Frost'], { k: 'Special card', a: [['Weather', 'Sets the strength of all close combat units to 1, for both players.']] });
  assert.match(texts.Cerys.a[1][1], /Clan Drummond Shield Maiden/);
});

test('My collection leaves out times that no game can have', () => {
  const D = JSON.parse(read('collection.html').match(/const D=(\{.*\}),\$=/)[1]), b = body({ cards: [{ index: 7 }], facts: { Gwint_Card_Looted: [1, 1, 1, 1] } });
  const at = b.indexOf('Gwint_Card_Looted') + 'Gwint_Card_Looted'.length + 4;
  [1e38, Infinity, NaN].forEach((t, i) => b.writeFloatLE(t, at + i * 10 + 2));
  assert.deepEqual(mine.reader(D)(b).log, [100]);
});
