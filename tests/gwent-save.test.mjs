import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { file, save } from './fake-save.mjs';

const { toMap } = createRequire(import.meta.url)('../src/game-coords.js');
const { keepsCard, awayNow, hasLeft, decompress, dueWarning, readCollection, readFacts, readGiven, readClock, readPlayerPosition, readShopkeepers } = createRequire(import.meta.url)('../src/gwent-save.js');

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

test('reads where the game last had the shopkeepers asked for, per world', () => {
  const world = 'levels\\novigrad\\novigrad.w2w', long = 'levels\\' + 'x'.repeat(60) + '\\skellige\\skellige.w2w';
  const keepers = [{ world, tag: 'a', x: 10.5, y: -20 }, { world, tag: 'never_placed', x: 0, y: 0 }, { world, tag: 'not_asked', x: 1, y: 1 }, { world: long, tag: 'a', x: 3, y: 4 }];
  assert.deepEqual(readShopkeepers(save({ keepers }), ['a', 'never_placed']), { a: [{ world: 'novigrad', x: 10.5, y: -20 }, { world: 'skellige', x: 3, y: 4 }] });
  assert.deepEqual(readShopkeepers(save(), ['a']), {});
});

test('reads the game clock', () => {
  assert.equal(readClock(save({ clock: 42 * 86400 + 13.5 * 3600 })), 13.5);
  assert.equal(readClock(save()), null);
});

test('a player is held elsewhere until the fact that frees them', () => {
  const p = { away: { unless: ['freed'] } };
  assert.equal(awayNow(p, {}), p.away);
  assert.equal(awayNow(p, { freed: 1 }), null);
  assert.equal(awayNow({}, {}), null);
  assert.equal(hasLeft({ leaves: { facts: ['a', 'b'] } }, { b: 1 }), true);
  assert.equal(hasLeft({}, { b: 1 }), false);
});

test('a card is only missable when nothing is left of it', () => {
  const s = { missable: true };
  assert.equal(keepsCard({}, undefined, {}), true);
  assert.equal(keepsCard(s, { moved: ['dead'] }, {}), true);  // Lambert: his card is left in a chest
  assert.equal(keepsCard(s, { moved: ['dead'] }, { dead: 1 }), true);
  assert.equal(keepsCard(s, { lost: ['over'] }, {}), false);  // High Stakes
  assert.equal(keepsCard(s, {}, {}), false);
  const thaler = { lost: ['sailed'], unless: ['plot_done'], moved: ['dead'] };
  assert.equal(keepsCard(s, thaler, {}), false);
  assert.equal(keepsCard(s, thaler, { plot_done: 1 }), true);
  assert.equal(keepsCard(s, thaler, { sailed: 1 }), false);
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

test('a random card names the player whose first win came at the same moment, unless that is more than one', () => {
  const card = 'merchant_card_gwint_card_ghoul_already_given', a = 'merchant_card_smith_card_already_given', b = 'merchant_card_innkeep_card_already_given';
  assert.deepEqual(readGiven(save({ facts: { [card]: 1, [a]: 1 } }), ['ghoul', 'nekker'], [a, b]), { ghoul: a });
  assert.deepEqual(readGiven(save({ facts: { [card]: 1, [a]: 1, [b]: 1 } }), ['ghoul'], [a, b]), { ghoul: '' });
  assert.deepEqual(readGiven(save({ facts: { [a]: 1 } }), ['ghoul'], [a, b]), {});
});

test('a deadline warning is the first stage reached, unless it no longer applies', () => {
  const rule = { warn: [{ facts: ['b'], unless: ['safe'], now: true, t: 'now' }, { facts: ['a'], t: 'soon' }] };
  assert.equal(dueWarning(rule, {}), null);
  assert.equal(dueWarning(rule, { a: 1 }).t, 'soon');
  assert.equal(dueWarning(rule, { a: 1, b: 1 }).t, 'now');
  assert.equal(dueWarning(rule, { b: 1, safe: 1 }), null);
  assert.equal(dueWarning({}, { a: 1 }), null);
});

test('a file that claims or holds far too much is refused before it fills the memory', () => {
  const match = Buffer.from([0x1f, 65, 1, 0, ...Array(2000).fill(255), 0]);  // one byte, repeated half a million times
  assert.throws(() => decompress(file([[match, 4e9]])), /damaged/);
  assert.throws(() => decompress(file([[match, 100]])), /damaged/);
  const cut = file([[Buffer.from([0x10, 65]), 1]]);
  cut.writeUInt32LE(4e9, 16);  // a block that goes on far past the end of the file
  assert.throws(() => decompress(cut), /damaged/);
});

test('impossible numbers of copies are limited', () => {
  assert.deepEqual(readCollection(save({ cards: [{ index: 7, copies: 2e9 }, { index: 8, copies: -5 }] })), { 7: 999, 8: 0 });
});

test('a world named like something every object has is no place on a map', () => {
  for (const world of ['constructor', '__proto__', 'toString', 'kaer_morhen']) assert.equal(toMap(world, 1, 1), null);
  assert.equal(toMap('novigrad', 1, 1).m, 'v');
});
