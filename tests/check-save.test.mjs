import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readData } from '../tools/spot-needs.mjs';
import { save } from './fake-save.mjs';

// The script writes public/missing.js next to itself, so a copy runs in a temp folder and the real one stays as it is.
let dir;
before(() => {
  dir = mkdtempSync(join(tmpdir(), 'gwent-check-save-'));
  for (const d of ['tools', 'src', 'data']) cpSync(fileURLToPath(new URL(`../${d}`, import.meta.url)), join(dir, d), { recursive: true });
  mkdirSync(join(dir, 'public'));
});
after(() => { if (dir) rmSync(dir, { recursive: true, force: true }); });

const missingJs = () => join(dir, 'public', 'missing.js');
function check(content, ...flags) {
  const file = join(dir, 'test.sav');
  writeFileSync(file, content);
  rmSync(missingJs(), { force: true });
  const { status, stdout, stderr } = spawnSync(process.execPath, [join(dir, 'tools', 'check-save.mjs'), file, ...flags], { encoding: 'utf8' });
  return { status, stdout, stderr };
}
function checked(content, ...flags) {
  const r = check(save(content), ...flags);
  assert.equal(r.status, 0, r.stderr);
  return r.stdout;
}
const counts = (out) => {
  const m = out.match(/^Have (\d+) of (\d+) .*?; missing (\d+)(?:, missed for good (\d+))?\.$/m);
  assert.ok(m, out);
  return { have: +m[1], total: +m[2], missing: +m[3], missed: +(m[4] ?? 0) };
};
const section = (out, title) => out.split('\n\n').find((s) => s.trimStart().startsWith(title)) ?? '';

const cards = readData('cards.json');
const types = (list) => new Set(list.map((c) => c.name)).size;
const index = (name) => cards.find((c) => c.name === name).index;
const decoy = { index: index('Decoy') };

test('counts card types, not copies or versions of one card', () => {
  const geralt = cards.filter((c) => c.name === 'Geralt of Rivia');
  assert.ok(geralt.length > 1);
  const out = checked({ cards: [{ ...decoy, copies: 3 }, ...geralt] });
  const total = types(cards.filter((c) => !c.dlc));
  assert.deepEqual(counts(out), { have: 2, total, missing: total - 2, missed: 0 });
  assert.equal(out.match(/^ {2}- .+: /gm).length, total - 2);
  assert.doesNotMatch(out, /^ {2}- (Decoy|Geralt of Rivia): /m);
  assert.match(out, /^ {2}- Milva: win: Vegelbud masquerade tournament/m);
});

test('--dlc adds the expansion cards', () => {
  assert.equal(counts(checked({ cards: [decoy] }, '--dlc')).total, types(cards.filter((c) => c.dlc !== 'bonus')));
});

test('writes the owned cards and facts for the map', () => {
  checked({ cards: [decoy], facts: { q401_started: 1 } });
  const window = {};
  new Function('window', readFileSync(missingJs(), 'utf8'))(window);
  const { save: name, have, facts, pos } = window.GWENT_SAVE;
  assert.deepEqual({ name, have, facts, pos }, { name: 'test.sav', have: ['Decoy'], facts: { q401_started: 1 }, pos: null });
});

test('says when a quest has switched an opponent off, once nothing else is in the way', () => {
  const leshen = { index: index('Leshen') }, facts = { q201_landed_on_skellige: 1, crach_dd_stop: 1 };
  const draug = (list, f) => checked({ cards: list, facts: f }).match(/^ {2}- Draug: .*$/m)[0];
  assert.match(draug([leshen], facts), /NOT NOW: First do the quest King's Gambit until/);
  assert.doesNotMatch(draug([leshen], { q201_landed_on_skellige: 1 }), /NOT YET|NOT NOW/);
  assert.match(draug([decoy], facts), /NOT YET, needs: Beat Ermion[^;]*\)$/);
});

test('warns about a deadline while the card is missing', () => {
  const facts = { q401_started: 1, q401_completed: 1 };
  const due = (list) => section(checked({ cards: list, facts }), 'Deadlines close by');
  assert.match(due([decoy]), /^ {2}- NOW: .*\(Thaler: Geralt of Rivia\)$/m);
  assert.doesNotMatch(due([decoy, { index: index('Geralt of Rivia') }]), /Thaler/);
});

test("says that Collect 'Em All is broken once every card it counts is owned", () => {
  const all = cards.filter((c) => c.collect), items = (list) => list.map((c) => ['gwint_card_' + (c.item ?? c.key), 1]);
  const says = (list, facts) => /that is a bug in game version 5\.02/.test(checked({ cards: list, facts, items: items(list) }));
  assert.equal(types(all), 119);
  assert.equal(says(all), true);
  assert.equal(says(all.filter((c) => c.name !== 'Eredin: Destroyer of Worlds')), false);
  assert.equal(says(all, { gwint_all_cards_collected: 1 }), false);
  // New Game Plus keeps the collection without the items, which are what the quest counts
  const plus = checked({ cards: all, items: items(all.filter((c) => ['Decoy', 'Griffin'].includes(c.name))) });
  assert.match(plus, /only 2 of 119 count/);
  assert.doesNotMatch(plus, /that is a bug/);
});

test('lists a lost card as missed, not as missing', () => {
  const out = checked({ cards: [decoy], facts: { sq306_completed: 1 } }), { have, total, missing, missed } = counts(out);
  const lost = readData('spots.json').find((s) => s.id === 'v-highstakes').cards;
  assert.equal(missed, lost.length);
  assert.equal(have + missing + missed, total);
  const list = section(out, 'Missed (can no longer be won in this save)');
  for (const name of lost) {
    assert.ok(list.includes(`  - ${name}: win: High Stakes tournament`), name);
    assert.equal(out.split(`  - ${name}: `).length, 2, `${name} is listed once`);
  }
});

test('says so when the file is not a save, and leaves the map data alone', () => {
  const { status, stdout, stderr } = check('this is not a save file');
  assert.equal(status, 1);
  assert.match(stderr, /not a Witcher 3 save/);
  assert.doesNotMatch(stderr, /\n\s+at /);  // no stack trace
  assert.equal(stdout, '');
  assert.equal(existsSync(missingJs()), false);
});
