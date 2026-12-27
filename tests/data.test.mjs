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
    assert.ok(n.t && (n.off ? n.off.length : n.facts?.length || n.cards?.length), `${s.id}: ${JSON.stringify(n)}`);
    for (const c of n.cards ?? []) assert.ok(names.has(c), `${s.id}: needs ${c}`);
  }
});

test('an opponent who can be switched off, or has to be switched on first, says so', () => {
  for (const [id, talks] of Object.entries(readData('gwent-dialogs.json').spots)) {
    const needs = spots.find((s) => s.id === id).needs ?? [];
    for (const { open, start, stop } of talks) {
      if (start && !open) assert.ok(needs.some((n) => n.facts?.includes(start)), `${id}: needs ${start}`);
      else if (stop) assert.ok(needs.some((n) => n.off?.includes(stop)), `${id}: off ${stop}`);
    }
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
    assert.doesNotMatch(JSON.stringify([p.at, p.away, p.note, p.unsure]), /bia_|Brothers In Arms/, who);  // places and hours: the unmodded game only
    if (p.leaves) assert.ok(p.leaves.facts.length && p.leaves.until && p.leaves.gone, who);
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

test('ordinary players have the hours the unmodded game gives them', () => {
  const { players: found, wins, points } = readData('player-schedules.json');
  for (const p of readData('players.json')) {
    const actors = [...p.t.map((t) => t.trim()), ...wins.filter((w) => p.t.includes(w.fact)).flatMap((w) => w.actor.split(' '))];
    const hours = new Set(actors.flatMap((a) => found[a] || []).map((e) => e.hours));
    const text = ([a, b]) => `${String(a).padStart(2, '0')}:00-${String(b).padStart(2, '0')}:00`;
    for (const x of p.at || []) if (x.h) assert.ok(hours.has(text(x.h)), `${p.n || p.spot}: ${text(x.h)} is not in player-schedules.json`);
    if (p.unsure) assert.ok(!p.t.some((t) => (found[t] || []).some((e) => e.points.some((q) => points[q].length))), `${p.n}: the game does place this player`);
  }
});

test('evidence names only known players and spots, and open checks say what would settle them', () => {
  const known = new Set([...Object.keys(readData('player-schedules.json').players), ...readData('spots.json').map((s) => s.id)]);
  for (const c of readData('checks.json').checks) {
    for (const k of ['date', 'question', 'answer', 'source']) assert.ok(c[k], `${c.question}: no ${k}`);
    assert.ok(['confirmed', 'open', 'no'].includes(c.status), c.question);
    assert.equal(c.status === 'open', !!c.todo, c.question);
    for (const a of c.about) assert.ok(known.has(a), `${c.question}: ${a}`);
  }
  for (const m of readData('mod-changes.json').mods) for (const c of m.changes) {
    assert.ok(c.who && c.game && c.mod && c.status, c.who);
    for (const a of c.tags) assert.ok(known.has(a), `${c.who}: ${a}`);
  }
  const checked = new Set(readData('checks.json').checks.flatMap((c) => c.about));
  for (const p of readData('players.json')) if (p.unsure || p.away || p.shared) assert.ok(p.t.some((t) => checked.has(t)), `${p.n || p.spot}: no entry in checks.json`);
});
