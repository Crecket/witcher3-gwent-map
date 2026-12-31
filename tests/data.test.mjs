import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { cardFile } from '../tools/card-files.mjs';
import { loadPlayers, loadSpots, readData } from '../tools/spot-needs.mjs';

const { toMap, metres, movedTo } = createRequire(import.meta.url)('../src/game-coords.js');
const { dueWarning } = createRequire(import.meta.url)('../src/gwent-save.js');
const cards = readData('cards.json'), spots = loadSpots(), { _about, ...rules } = readData('missables.json');
const names = new Set(cards.map((c) => c.name));

test('every place has its own id and lists cards that exist', () => {
  assert.equal(new Set(spots.map((s) => s.id)).size, spots.length);
  for (const s of spots) for (const c of s.cards) assert.ok(names.has(c.replace(/^\(buy\) /, '')), `${s.id}: ${c}`);
});

test('the number of copies is known for cards that exist, and covers the random ones', () => {
  const { _about, ...copies } = readData('copies.json'), { pool } = readData('guide.json');
  for (const [n, x] of Object.entries(copies)) assert.ok(names.has(n) && x > 1, n);
  for (const [n, x] of Object.entries(pool)) assert.ok(x <= (copies[n] ?? 1), n);
});

test('the random card items are the cards of the pool', () => {
  const { pool, poolItems } = readData('guide.json'), all = readData('cards.json'), n = {};
  for (const k of poolItems) { const c = all.find(c => (c.item ?? c.key) === k); assert.ok(c, k); n[c.name] = (n[c.name] || 0) + 1; }
  assert.equal(new Set(poolItems).size, poolItems.length);
  assert.deepEqual(n, pool);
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
      else if (stop && !needs.some((n) => n.facts?.includes(start))) assert.ok(needs.some((n) => n.off?.includes(stop)), `${id}: off ${stop}`);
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

test('a player counts as moved from 10 m away of every known place', () => {
  for (const [world, m] of [['novigrad', 'v'], ['skellige', 's'], ['bob', 't'], ['prolog_village', 'w']]) {
    const home = toMap(world, 100, 100).c, at = (x) => ({ a: [{ world, x, y: 100 }] }), p = { t: ['a'] };
    assert.ok(Math.abs(metres(m, home, toMap(world, 130, 140).c) - 50) < 0.01, world);
    assert.equal(movedTo(p, m, [home], at(109)), null);
    assert.deepEqual(movedTo(p, m, [home], at(111)), toMap(world, 111, 100).c);
    assert.equal(movedTo(p, m, [home, toMap(world, 115, 100).c], at(111)), null);  // the night place
    assert.equal(movedTo({ ...p, shared: 'x' }, m, [home], at(500)), null);
    assert.equal(movedTo(p, m, [home], {}), null);
  }
  assert.equal(movedTo({ t: ['a'] }, 'v', [[0, 0]], { a: [{ world: 'skellige', x: 500, y: 500 }] }), null);  // another map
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
    if (p.absent) assert.ok(!p.t.some((t) => (found[t] || []).some((e) => e.points.some((q) => points[q].length))), `${p.n}: the game does place this player`);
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
  for (const p of readData('players.json')) if (p.unsure || p.absent || p.away || p.shared) assert.ok(p.t.some((t) => checked.has(t)), `${p.n || p.spot}: no entry in checks.json`);
});

test('texts for players are short, only say what is needed, and link the quests they name', () => {
  const wiki = readData('wiki.json'), texts = [];
  const add = (who, ...all) => { for (const t of all) if (t) texts.push([who, t]); };
  for (const s of readData('spots.json')) add(s.id, s.note, s.unsure, ...(s.needs ?? []).map((n) => n.t));
  for (const [id, r] of Object.entries(rules)) add(id, r.until, r.miss, r.gone, r.note, ...(r.warn ?? []).map((w) => w.t));
  for (const p of readData('players.json')) add(p.n ?? p.spot, p.note, p.shared, p.unsure, p.leaves?.until, p.leaves?.gone, p.away?.t);
  for (const [who, t] of texts) {
    assert.doesNotMatch(t, /(don't|do not|won't) need (the|a|an|to|any)\b|not needed|no need to|game files|quest files|in a save\b|we (only )?(found|haven't found)/i, `${who}: leave out what the player doesn't need: ${t}`);
    assert.ok(t.length <= 420, `${who}: ${t.length} characters is too long: ${t}`);
    // names after "quest you have started", "the quest" and "main quest" (only a capital letter starts a name)
    const linked = (x) => Object.keys(wiki).some((k) => x.startsWith(k));
    const lists = [...t.matchAll(/quest you have started \(([^)]+)\)/g)].map((m) => Object.keys(wiki).sort((x, y) => y.length - x.length).reduce((rest, k) => rest.replaceAll(k, ''), m[1]));
    for (const rest of lists) assert.doesNotMatch(rest, /[A-Z]/, `${who}: no link for a quest in: ${rest}`);
    for (const m of t.matchAll(/\b(?:the|main) quest (?=[A-Z])/g)) assert.ok(linked(t.slice(m.index + m[0].length)), `${who}: no link for the quest in: ${t.slice(m.index)}`);
  }
});
