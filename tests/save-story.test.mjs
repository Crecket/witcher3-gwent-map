import test from 'node:test';
import assert from 'node:assert/strict';
import { readSave } from '../tools/save-story.mjs';
import { save } from './fake-save.mjs';

test('the save story reads facts with the play time they were set at', () => {
  const long = 'q'.repeat(70);
  const r = readSave(save({ cards: [{ index: 1 }], facts: { q105_evil_spirit_released: 1, twice: [1, 2], [long]: 1 } }));
  assert.deepEqual(r.facts, [[100, 'q105_evil_spirit_released', 1], [100, 'twice', 1], [100, 'twice', 2], [100, long, 1]]);
  assert.equal(r.played, 100);
  assert.deepEqual(r.cards, { 1: 1 });
});
