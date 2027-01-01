import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { api, clean, counter, network } from '../src/stats-api.mjs';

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
    'leader in a list': { decks: [null, null, { l: [1001], c: [0] }, null, null] }, 'leader in the deck': { decks: [null, null, { l: 1001, c: [1001] }, null, null] }, 'no cards': { own: {}, decks: [null, null, null, null, null] }, 'negative hours': { hours: -1 }, 'text for hours': { hours: '10' }, 'unknown quest': { quests: { x: 1 } }, 'too few decks': { decks: [] } };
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

test('statistics show from the first playthrough, and are counted once per period', async () => {
  const e = env({ STATS_AGE: '3600' }), get = async () => (await api(new Request('https://gwentm.app/api/stats'), e)).json();
  assert.deepEqual(await get(), { v: 2, n: 0 });
  await send(e, { id: ID, row: row() });
  assert.equal((await get()).n, 0);  // still the first count
  e.STATS_AGE = '0';
  const one = await get();
  assert.equal(one.n, 1);
  assert.equal(one.own[1001], 1);
  assert.equal(one.quests.velen.h, 5);
  assert.deepEqual([one.factions[2].n, one.factions[2].size, one.factions[0].n, one.factions[0].size], [1, 3, 0, 0]);
  for (let i = 0; i < 60; i++) await send(e, { id: i.toString(16).padStart(64, '0'), row: row() });
  const s = await get();
  assert.equal(s.n, 61);
  assert.equal(s.own[1001], 61);
  assert.equal(s.factions[2].cards[0], 61);  // decks with the card, not copies
  assert.equal(s.factions[2].size, 3);
  assert.equal(s.factions[0].n, 0);
  assert.equal(s.quests.velen.h, 5);
});

test('a stored result from an older release is counted again at once', async () => {
  const e = env({ STATS_AGE: '3600' }), get = async () => (await api(new Request('https://gwentm.app/api/stats'), e)).json();
  await send(e, { id: ID, row: row() });
  e.STATS.db.prepare('UPDATE stats SET at = ?, data = ?').run(Math.floor(Date.now() / 1000), '{"n":2,"need":20}');
  assert.equal((await get()).own[1001], 1);
  await send(e, { id: 'b'.repeat(64), row: row() });
  assert.equal((await get()).n, 1);  // the new result is kept for its hour
});

test('a card counts as left out only by players with a deck that could hold it', () => {
  const c = counter();
  for (let i = 0; i < 20; i++) c.add(clean(row({ own: { 0: 3, 1: 1, 1001: 1, 400: 1 } })));  // 400 is a monster, and there is no monster deck
  const s = c.result();
  assert.equal(s.own[400], 20);
  assert.equal(s.chance[400], undefined);
  assert.equal(s.chance[0], 20);
});

test('a main deck that is no number is not stored', () => {
  assert.equal(clean(row()).main, 2);
  for (const main of ['length', '2', [2], 0, 7]) assert.equal(clean(row({ main })).main, -1);
});

test('a body without a stated size is read no further than the limit', async () => {
  let given = 0;
  const body = new ReadableStream({ pull(c) { given++; c.enqueue(new Uint8Array(5000)); } });
  const res = await api(new Request('https://gwentm.app/api/share', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body, duplex: 'half' }), env());
  assert.equal(res.status, 413);
  assert.ok(given < 6, `${given} parts read`);
});

test('all addresses of one IPv6 network count as one visitor', async () => {
  assert.equal(network('203.0.113.7'), '203.0.113.7');
  assert.equal(network('2001:db8:1:2:3:4:5:6'), '2001:db8:1:2::/64');
  assert.equal(network('2001:0db8:1:2::9'), network('2001:db8:1:2:ffff::'));
  assert.equal(network('2001:db8::1'), '2001:db8:0:0::/64');
  assert.notEqual(network('2001:db8:1:3::1'), network('2001:db8:1:2::1'));
  const keys = [], e = env({ UPLOADS: { limit: async ({ key }) => { keys.push(key); return { success: true }; } } });
  await send(e, { id: ID, row: row() }, 'PUT', { 'Content-Type': 'application/json', 'CF-Connecting-IP': '2001:db8:1:2::9' });
  assert.deepEqual(keys, ['2001:db8:1:2::/64']);
});

test('new playthroughs stop at the limit of a day and of the table, while known ones still update', async () => {
  const e = env(), db = e.STATS.db, other = (c) => ({ id: c.repeat(64), row: row() });
  await send(e, other('a'));
  assert.equal(db.prepare('SELECT n FROM added').get().n, 1);
  db.exec('UPDATE added SET n = 999');
  assert.equal((await send(e, other('b'))).status, 200);
  assert.equal((await send(e, other('c'))).status, 429);
  assert.equal((await (await send(e, { id: ID, row: row({ hours: 20 }) })).json()).changed, true);
  db.exec(`UPDATE added SET n = 1; UPDATE stats SET data = '{"v":2,"n":50000}'`);
  assert.equal((await send(e, other('c'))).status, 429);
  assert.equal(rows(e).length, 2);
});

test('after a release with another version only one request counts', async () => {
  const e = env({ STATS_AGE: '3600' }), get = async () => (await api(new Request('https://gwentm.app/api/stats'), e)).json();
  await send(e, { id: ID, row: row() });
  e.STATS.db.prepare('UPDATE stats SET at = ?, data = ?').run(Math.floor(Date.now() / 1000), '{"v":1,"n":2}');
  let counts = 0;
  const { prepare } = e.STATS;
  e.STATS.prepare = (sql) => { if (sql.startsWith('SELECT id, data')) counts++; return prepare(sql); };
  await Promise.all([get(), get(), get(), get()]);
  assert.equal(counts, 1);
  assert.equal((await get()).n, 1);
});

test('a bad row or a failed count does not stop the statistics', async (t) => {
  t.mock.method(console, 'error', () => {});
  const e = env(), get = async () => (await api(new Request('https://gwentm.app/api/stats'), e)).json();
  await send(e, { id: ID, row: row() });
  e.STATS.db.exec("INSERT INTO shares VALUES ('0', '2027-01-01', 1, 1, 'broken')");
  assert.equal((await get()).n, 1);
  const { prepare } = e.STATS;
  e.STATS.prepare = (sql) => { if (sql.startsWith('SELECT id, data')) throw Error('down'); return prepare(sql); };
  e.STATS_AGE = '3600';
  e.STATS.db.exec('UPDATE stats SET at = 0');
  assert.equal((await get()).n, 1);  // the last result
  assert.ok(e.STATS.db.prepare('SELECT at FROM stats').get().at < Date.now() / 1000 - 3000);  // tried again in five minutes
});
