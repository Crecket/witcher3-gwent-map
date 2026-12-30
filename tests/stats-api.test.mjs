import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { api, clean, counter } from '../src/stats-api.mjs';

// D1's calls on top of Node's own SQLite
function database() {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../src/stats.sql', import.meta.url), 'utf8'));
  const run = (sql, args) => { const s = db.prepare(sql); return { all: async () => ({ results: s.all(...args) }), first: async () => s.get(...args) ?? null, run: async () => ({ meta: { changes: Number(s.run(...args).changes) } }) }; };
  return { db, prepare: (sql) => ({ ...run.call(null, sql, []), bind: (...args) => run(sql, args) }) };
}
const env = (more) => ({ STATS: database(), STATS_KEY: 'test', STATS_AGE: '0', ...more });
const ID = 'a'.repeat(64), row = (more) => ({ hours: 10, own: { 0: 3, 1: 1, 1001: 1 }, decks: [null, null, { l: 1001, c: [0, 0, 1] }, null, null], main: 2, beaten: 1, random: 1, best: 2, quests: { velen: 5 }, ...more });
const send = (e, body, method = 'PUT', headers = { 'Content-Type': 'application/json' }) => api(new Request('https://gwentm.app/api/share', { method, headers, body: typeof body === 'string' ? body : JSON.stringify(body) }), e);
const rows = (e) => e.STATS.db.prepare('SELECT * FROM shares').all();

test('one playthrough keeps one row: newer saves replace it, older ones and equal ones do not', async () => {
  const e = env();
  assert.deepEqual(await (await send(e, { id: ID, row: row() })).json(), { ok: true, changed: true });
  assert.equal((await (await send(e, { id: ID, row: row() })).json()).changed, false);
  assert.equal((await (await send(e, { id: ID, row: row({ hours: 9 }) })).json()).changed, false);
  assert.equal((await (await send(e, { id: ID, row: row({ hours: 11 }) })).json()).changed, true);
  assert.equal(rows(e).length, 1);
  assert.equal(rows(e)[0].hours, 11);
  await send(e, { id: ID }, 'DELETE');
  assert.equal(rows(e).length, 0);
});

test('the ID is stored only as a keyed hash, and nothing unknown is stored', async () => {
  const e = env();
  await send(e, { id: ID, row: row({ name: 'Gregory', file: 'ManualSave.sav' }) });
  const [r] = rows(e);
  assert.match(r.id, /^[0-9a-f]{32}$/);
  assert.doesNotMatch(JSON.stringify(r), /aaaaaaaa|Gregory|ManualSave/);
  assert.deepEqual(Object.keys(JSON.parse(r.data)).sort(), ['beaten', 'best', 'cards', 'collected', 'decks', 'different', 'hours', 'main', 'own', 'quests', 'random']);
});

test('rows that no save could give are refused', () => {
  assert.ok(clean(row()));
  const bad = { 'unknown card': { own: { 99999: 1 } }, 'inherited name': { own: { constructor: 1 } }, 'more copies than owned': { decks: [null, null, { l: 1001, c: [1, 1] }, null, null] }, 'leader of another faction': { decks: [{ l: 1001, c: [0] }, null, null, null, null] },
    'leader in the deck': { decks: [null, null, { l: 1001, c: [1001] }, null, null] }, 'no cards': { own: {}, decks: [null, null, null, null, null] }, 'negative hours': { hours: -1 }, 'text for hours': { hours: '10' }, 'unknown quest': { quests: { x: 1 } }, 'too few decks': { decks: [] } };
  for (const [why, more] of Object.entries(bad)) assert.equal(clean(row(more)), null, why);
  for (const x of [null, 1, 'x', [], {}]) assert.equal(clean(x), null);
});

test('bad requests are refused', async () => {
  const e = env();
  assert.equal((await send(e, '{')).status, 400);
  assert.equal((await send(e, 'null')).status, 400);
  assert.equal((await send(e, { id: 'x', row: row() })).status, 400);
  assert.equal((await send(e, { id: ID, row: row() }, 'PUT', { 'Content-Type': 'text/plain' })).status, 415);
  assert.equal((await send(e, 'x'.repeat(13000))).status, 413);
  assert.equal((await send(e, { id: ID, row: row() }, 'POST')).status, 405);
  assert.equal((await send(env({ UPLOADS: { limit: async () => ({ success: false }) } }), { id: ID, row: row() })).status, 429);
  assert.equal((await send({}, { id: ID, row: row() })).status, 503);
  assert.equal(rows(e).length, 0);
});

test('statistics stay hidden until enough people share, and are counted once per period', async () => {
  const e = env({ STATS_AGE: '3600' }), get = async () => (await api(new Request('https://gwentm.app/api/stats'), e)).json();
  assert.deepEqual(await get(), { n: 0, need: 20 });
  await send(e, { id: ID, row: row() });
  assert.equal((await get()).n, 0);  // still the first count
  e.STATS_AGE = '0';
  for (let i = 0; i < 60; i++) await send(e, { id: i.toString(16).padStart(64, '0'), row: row() });
  const s = await get();
  assert.equal(s.n, 61);
  assert.equal(s.own[1001], 61);
  assert.equal(s.factions[2].cards[0], 61);  // decks with the card, not copies
  assert.equal(s.factions[2].size, 3);
  assert.equal(s.factions[0].n, 0);
  assert.equal(s.quests.velen.h, 5);
});

test('a card counts as left out only by players with a deck that could hold it', () => {
  const c = counter();
  for (let i = 0; i < 20; i++) c.add(clean(row({ own: { 0: 3, 1: 1, 1001: 1, 400: 1 } })));  // 400 is a monster, and there is no monster deck
  const s = c.result();
  assert.equal(s.own[400], 20);
  assert.equal(s.chance[400], undefined);
  assert.equal(s.chance[0], 20);
});
