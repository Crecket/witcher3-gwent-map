import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { readData, loadPlayers, loadSpots } from '../tools/spot-needs.mjs';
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

test('every opponent opens on the opponents page, with every deck and difficulty', () => {
  const els = {}, el = () => ({ innerHTML: '', value: '', dataset: {}, children: [], style: { setProperty() {} }, setAttribute() {}, addEventListener() {}, remove() {}, append() {}, showModal() { this.open = true; }, querySelector: el });
  const document = { getElementById: (i) => els[i] ??= el(), createElement: el, querySelector: el, body: el() };
  const scripts = [...read('players.html').matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join(';\n');
  const opened = new Function('document', 'window', 'addEventListener', 'localStorage', `const dlcTag=()=>'';${scripts};
    return P.flatMap((p) => p.d.flatMap((k, i) => [1, 2, 3].map((n) => { cur = p; part = i; level = n; show(); return [k, $('one').innerHTML]; })));`)(document, {}, () => {}, { getItem: () => null });
  assert.ok(opened.length > 300);
  for (const [k, html] of opened) {
    assert.doesNotMatch(html, /undefined|NaN/, k);
    assert.equal(html.includes('Extra cards'), opp.decks[k].more.length > 0, k);
  }
});
