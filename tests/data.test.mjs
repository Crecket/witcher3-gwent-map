import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { cardFile } from '../tools/card-files.mjs';
import { loadPlayers, loadSpots, readData } from '../tools/spot-needs.mjs';

const { toMap } = createRequire(import.meta.url)('../src/game-coords.js');
const { dueWarning } = createRequire(import.meta.url)('../src/gwent-save.js');
const cards = readData('cards.json'), spots = loadSpots(), { _about, ...rules } = readData('missables.json');
const names = new Set(cards.map((c) => c.name));

test('every place has its own id and lists cards that exist', () => {
  assert.equal(new Set(spots.map((s) => s.id)).size, spots.length);
  for (const s of spots) for (const c of s.cards) assert.ok(names.has(c.replace(/^\(buy\) /, '')), `${s.id}: ${c}`);
});

test('every "needs" entry can be met', () => {
  for (const s of spots) for (const n of s.needs ?? []) {
    assert.ok(n.t && (n.facts?.length || n.cards?.length), `${s.id}: ${JSON.stringify(n)}`);
    for (const c of n.cards ?? []) assert.ok(names.has(c), `${s.id}: needs ${c}`);
  }
});

test('every missable rule belongs to a place', () => {
  const ids = new Set(spots.map((s) => s.id));
  for (const id of Object.keys(rules)) assert.ok(ids.has(id), id);
});

test('every card that is not a bonus has a picture', () => {
  for (const c of cards) if (c.dlc !== 'bonus') assert.ok(existsSync(fileURLToPath(new URL(`../public/${cardFile(c.name)}`, import.meta.url))), c.name);
});

test('player tags are used once', () => {
  const tags = loadPlayers().filter((p) => !p.shared).flatMap((p) => p.facts);
  assert.equal(new Set(tags).size, tags.length);
});

test("ordinary players' hours cover the day once, and a night place says where it is", () => {
  for (const p of loadPlayers()) {
    const [day, night, ...rest] = p.at ?? [], who = p.n ?? p.spot;
    assert.equal(rest.length, 0, who);
    if (day?.h) assert.ok(day.h[0] < day.h[1], who);
    if (night) { assert.deepEqual(night.h, [day.h[1], day.h[0]], who); assert.ok(night.t && night.c && day.c, who); }
    if (p.away) assert.ok(p.away.c && p.away.label && p.away.t && p.away.unless.length, who);
  }
});

test('Thaler: warned before the Isle of Mists until A Deadly Plot is done', () => {
  const r = rules['v-thaler'];
  assert.equal(dueWarning(r, { q401_started: 1 }).now, undefined);
  assert.equal(dueWarning(r, { q401_started: 1, q401_completed: 1 }).now, true);
  assert.equal(dueWarning(r, { q401_started: 1, q401_completed: 1, sq315_fdb_quest_complete: 1 }), null);
});

test('game positions land on the right map', () => {
  const cow = toMap('novigrad', 2244.4, 2528.9), spot = spots.find((s) => s.id === 'v-cow');
  assert.equal(cow.m, 'v');
  assert.ok(Math.hypot(cow.c[0] - spot.c[0], cow.c[1] - spot.c[1]) < 0.5);
  for (const [world, m] of [['prolog_village', 'w'], ['skellige', 's'], ['bob', 't']]) assert.equal(toMap(world, 0, 0)?.m, m);
  assert.equal(toMap('kaer_morhen', 0, 0), null);
  assert.equal(toMap('novigrad', 1e6, 0), null);
});
