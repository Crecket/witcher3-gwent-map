import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { save } from './fake-save.mjs';

const require = createRequire(import.meta.url);
const Fix = require('../src/save-fix.js'), Save = require('../src/gwent-save.js');
const MARKER = 'fix_for_gwent_achievement_bug_121588';
const LEADER = 'gwint_card_eredin_bronze';
const items = [['Feather', 5], ['Bottled water', 82], ['Twine', 300], [LEADER, 1], ['Iron ore', 7], ['gwint_card_scorch', 2], ['Rope', 3], ['gwint_card_fiend', 1], ['Thread', 9]];
const content = { cards: [{ index: 2, copies: 3 }, { index: 4002, leader: true }], facts: { [MARKER]: 1, other: 4 }, items };
const file = (extra = {}) => save({ ...content, ...extra }, 4096);
const pick = (buf) => { const i = Fix.inspect(buf); return i.items.slice(0, i.need).map((x) => x.at); };

test('offers only crafting items that are surely Geralt\'s', () => {
  const i = Fix.inspect(file());
  assert.deepEqual(i.items.map((x) => [x.name, x.n]), [['Feather', 5], ['Twine', 300], ['Rope', 3], ['Iron ore', 7]]);  // not the water, and nothing after the last card
  assert.equal(i.need, 3);
  assert.equal(i.leader.name, LEADER);
});

test('adds three leader stacks and changes nothing else', () => {
  const before = file(), after = Fix.fix(before, { give: pick(before) });
  const a = Save.decompress(before), b = Save.decompress(after);
  assert.equal(b.length, a.length);
  assert.ok(a.filter((x, i) => x !== b[i]).length <= 3 * 7);
  assert.deepEqual(Save.readCollection(b), Save.readCollection(a));
  assert.deepEqual(Save.readFacts(b, [MARKER, 'other']), { [MARKER]: 1, other: 4 });
  assert.equal(Fix.inspect(after).need, 0);
  assert.deepEqual(Fix.inspect(after).items.map((x) => x.name), ['Iron ore']);
});

test('removes the marker only when asked, so any pickup makes the game count', () => {
  const before = file(), after = Fix.fix(before, { give: pick(before), trigger: true });
  assert.deepEqual(Save.readFacts(after, [MARKER, 'other']), { other: 4 });
});

test('refuses the wrong items and never changes the original', () => {
  const before = file(), copy = Buffer.from(before), give = pick(before);
  assert.throws(() => Fix.fix(before, { give: give.slice(1) }), /Choose 3 items/);
  assert.throws(() => Fix.fix(before, { give: [give[0], give[0], give[1]] }), /Choose 3 items/);
  assert.throws(() => Fix.fix(before, { give: [1, 2, 3] }), /Choose 3 items/);
  Fix.fix(before, { give, trigger: true });
  assert.ok(before.equals(copy));
});

test('finds nothing to swap without an inventory, and sees Brothers In Arms', () => {
  assert.deepEqual(Fix.inspect(file({ items: [] })).items, []);
  assert.equal(Fix.inspect(file()).mod, false);
  assert.equal(Fix.inspect(file({ items: [...items, ['bia_something', 1]] })).mod, true);
});

test('the file name carries the date the game sorts by', () => {
  assert.equal(Fix.fileName('ManualSave_106e1d_7ea5e400_4225954.sav', new Date(2026, 11, 26, 16, 34, 22, 340)), 'ManualSave_106e1d_7ea5e400_4225954.sav');
  assert.equal(Fix.fileName('renamed (1).sav', new Date(2027, 0, 1, 0, 0, 0, 0)), 'ManualSave_1_7eb00000_0.sav');
});

test('counts the card items Geralt has, not his collection', () => {
  const cards = Fix.cardItems(Save.decompress(file()));
  assert.deepEqual([...cards].sort(), ['eredin_bronze', 'fiend', 'scorch']);
  assert.equal(Fix.cardItems(Save.decompress(file({ items: [] }))).size, 0);  // as after New Game Plus: the collection is still there
});
