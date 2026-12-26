import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { file, save } from './fake-save.mjs';

const { awayNow, decompress, dueWarning, readCollection, readFacts, readClock, readPlayerPosition } = createRequire(import.meta.url)('../src/gwent-save.js');

test('reads cards and leaders, and adds up copies', () => {
  const got = readCollection(save({ cards: [{ index: 20 }, { index: 7, copies: 2 }, { index: 7 }, { index: 1001, leader: true }] }));
  assert.deepEqual(got, { 7: 3, 20: 1, 1001: 1 });
});

test('reads only the wanted facts that are set', () => {
  const long = 'a_fact_name_that_is_longer_than_sixty_three_characters_to_use_two_length_bytes';
  const s = save({ facts: { q401_started: 1, q401_completed: 0, sq301_started: [1, 1], [long]: 1, other: 1 } });
  assert.deepEqual(readFacts(s, ['q401_started', 'q401_completed', 'sq301_started', long, 'not_there']), { q401_started: 1, sq301_started: 2, [long]: 1 });
});

test("reads Geralt's position", () => {
  const world = 'levels\\novigrad\\novigrad.w2w';
  assert.deepEqual(readPlayerPosition(save({ at: { world, x: 1450.5, y: -2378, z: 27.5 } })), { world: 'novigrad', path: world, x: 1450.5, y: -2378, z: 27.5 });
  assert.equal(readPlayerPosition(save()), null);
});

test('reads the game clock', () => {
  assert.equal(readClock(save({ clock: 42 * 86400 + 13.5 * 3600 })), 13.5);
  assert.equal(readClock(save()), null);
});

test('a player is held elsewhere until the fact that frees them', () => {
  const p = { away: { facts: ['mod'], unless: ['freed'] } };
  assert.equal(awayNow(p, {}), null);
  assert.equal(awayNow(p, { mod: 1 }), p.away);
  assert.equal(awayNow(p, { mod: 1, freed: 1 }), null);
  assert.equal(awayNow({ away: { unless: ['freed'] } }, {}) !== null, true);
  assert.equal(awayNow({}, {}) ?? null, null);
});

test('unpacks LZ4 matches, also when they overlap', () => {
  // "SAab", then 10 bytes from 2 back ("ab" repeated), then "!"
  const block = Buffer.from([0x46, 0x53, 0x41, 0x61, 0x62, 2, 0, 0x10, 0x21]);
  assert.equal(Buffer.from(decompress(file([[block, 15]]))).toString(), 'SA' + 'ab'.repeat(6) + '!');
});

test('says what is wrong with a bad file', () => {
  assert.throws(() => decompress(Buffer.from('not a save at all')), /not a Witcher 3 save/);
  assert.throws(() => decompress(save({ cards: [{ index: 1 }] }).subarray(0, 150)), /damaged/);
  assert.throws(() => readCollection(save()), /No gwent collection/);
});

test('a deadline warning is the first stage reached, unless it no longer applies', () => {
  const rule = { warn: [{ facts: ['b'], unless: ['safe'], now: true, t: 'now' }, { facts: ['a'], t: 'soon' }] };
  assert.equal(dueWarning(rule, {}), null);
  assert.equal(dueWarning(rule, { a: 1 }).t, 'soon');
  assert.equal(dueWarning(rule, { a: 1, b: 1 }).t, 'now');
  assert.equal(dueWarning(rule, { b: 1, safe: 1 }), null);
  assert.equal(dueWarning({}, { a: 1 }), null);
});
