// Where and when the unmodded game places each ordinary gwent player of data/players.json: the evidence behind their `at` and `away`.
//   node tools/player-schedules.mjs             writes data/player-schedules.json
//   node tools/player-schedules.mjs --who <tag> ... prints where the game places anyone else, such as a quest opponent (writes nothing); add --mod <dir> to see it with that mod
//   node tools/player-schedules.mjs --mod <dir> prints which players a mod's bundles place differently (writes nothing)
// Only content/ and the game's two expansions are read, never mods/ or a mod's dlc folder. Needs the Steam install (W3_GAME).
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { gameDir, readBundle } from './w3lib.mjs';
import { parse } from './cr2w.mjs';

const { toMap } = createRequire(import.meta.url)('../src/game-coords.js');
const root = path.join(import.meta.dirname, '..');
const players = JSON.parse(fs.readFileSync(path.join(root, 'data/players.json')));
const OFFICIAL = ['content', 'dlc/bob', 'dlc/ep1'];

const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
const bundles = dirs => dirs.filter(d => fs.existsSync(d)).flatMap(walk).filter(f => f.endsWith('.bundle')).sort();

// Spawn files and layers, by the name the game gives them.
function load(dirs) {
  const files = new Map();
  for (const b of bundles(dirs)) for (const [name, raw] of readBundle(b, n => /\.(spawntree|w2comm|w2l|w2phase)$/.test(n))) files.set(name.replaceAll('\\', '/'), raw);
  return files;
}

const clock = s => `${String(Math.floor(s / 3600)).padStart(2, '0')}:${String(Math.floor(s % 3600 / 60)).padStart(2, '0')}`;
const compare = { EO_Less: '<', CF_Less: '<', EO_GreaterEqual: '>=', CF_GreaterEqual: '>=', EO_Greater: '>', EO_Equal: '=', CF_Equal: '=' };

// Who gets whose win: the quest graphs start the gwent dialog on an actor's tag (`actor`) and hand out the card under a merchant tag (`fact`), usually the same.
function rewards(files) {
  const out = [];
  for (const [f, raw] of files) {
    if (!f.endsWith('.w2phase') || !raw.includes('GiveMerchantRandomGwintCardToPlayerQuest')) continue;
    const r = parse(raw);
    for (const c of r.ch) {
      if (c.p.functionName !== 'GiveMerchantRandomGwintCardToPlayerQuest') continue;
      const v = Buffer.from((c.p.parameters?.[0]?.value || '').split(':').at(-1), 'hex');  // a name: type (2 bytes), size (4), index (2)
      const actors = r.ch.filter(x => x.parent === c.parent && x.p.actorTags).flatMap(x => x.p.actorTags);
      out.push({ actor: [...new Set(actors)].join(' '), fact: r.names[v.readUInt16LE(6)].trim(), file: f });
    }
  }
  return [...new Map(out.map(x => [JSON.stringify(x), x])).values()].sort((a, b) => a.actor < b.actor ? -1 : 1);
}

// Action points by tag: where people stand. A layer's folder says the world.
function points(files) {
  const out = {};
  for (const [f, raw] of files) {
    if (!f.endsWith('.w2l') || !f.includes('levels/')) continue;
    const r = parse(raw);
    for (const c of r?.ch || []) {
      if (!c.p.tags || !c.p.transform?.length || r.ch[c.parent - 1]?.cls !== 'CLayer') continue;
      for (const t of c.p.tags) (out[t] ??= []).push({ world: f.split('levels/')[1].split('/')[0], at: c.p.transform, layer: f });
    }
  }
  return out;
}

// Every place a spawn file gives a player: { file, hours, if, points }.
function schedules(files) {
  const out = {};
  for (const [f, raw] of files) {
    if (!/\.(spawntree|w2comm)$/.test(f)) continue;
    const text = raw.toString('latin1');
    if (!tags.some(t => text.includes(t))) continue;
    const r = parse(raw);
    const at = x => x?.[0] === '#' ? r.ch[x.slice(1) - 1] : null;
    if (f.endsWith('.w2comm')) {
      for (const c of r.ch) {
        const s = JSON.stringify(c.p);
        if (c.cls === 'CCommunity') for (const t of tags) if (s.includes(`"${t}"`) || s.includes(`\\\\${t}.w2ent`)) (out[t] ??= []).push({ file: f, hours: 'set by the quest that uses this spawn set', points: [...new Set([...s.matchAll(/"apTags":\["([^"]+)"/g)].map(m => m[1]))] });
      }
      continue;
    }
    const up = {};
    for (const c of r.ch) for (const k of ['childNodes', 'entries', 'subDefinitions', 'initializers', 'rootNode', 'spawnTree']) for (const x of [c.p[k]].flat()) if (at(x)) up[at(x).i] ??= c.i;
    for (const t of tags) {
      const defs = new Set(r.ch.filter(c => c.cls === 'CEncounterCreatureDefinition' && ((c.p.tags || []).includes(t) || c.p.entityTemplate?.endsWith(`\\${t}.w2ent`))).map(c => c.p.definitionName));
      for (const c of r.ch) {
        if (!/CCreatureEntry|SubDefinition/.test(c.cls)) continue;
        const tagged = (c.p.initializers || []).map(at).some(i => i?.cls === 'CSpawnTreeInitializerAddTag' && i.p.tag?.includes(t));
        if (!tagged && !defs.has(c.p.creatureDefinition)) continue;
        const ap = new Set(), seen = new Set();
        const below = (i, depth) => {
          if (seen.has(i) || depth > 6) return;
          seen.add(i);
          const s = JSON.stringify(r.ch[i - 1].p);
          for (const m of s.matchAll(/"apTags?":\[([^\]]*)\]/g)) for (const q of m[1].matchAll(/"([^"]+)"/g)) ap.add(q[1]);
          for (const m of s.matchAll(/"#(\d+)"/g)) below(+m[1], depth + 1);
          for (const x of r.ch) if (x.parent === i) below(x.i, depth + 1);
        };
        below(c.i, 0);
        const hours = [], cond = [];
        for (let k = c.parent || up[c.i], n = 0; k && n < 30; n++) {
          const a = r.ch[k - 1];
          if (a.cls === 'CSpawnTreeTimetableEntry' && (a.p.begin || a.p.end)) hours.push(`${clock(a.p.begin?.m_seconds ?? 0)}-${clock(a.p.end?.m_seconds ?? 0)}`);
          for (const q of (a.p.conditions || []).map(at)) if (q) cond.push(q.p.fact ? [q.p.fact, ...(q.p.operator || q.p.compare ? [compare[q.p.operator || q.p.compare] ?? q.p.operator ?? q.p.compare, q.p.factValue ?? q.p.value ?? 0] : ['=', q.p.factValue ?? q.p.value ?? 0])].join(' ') : q.cls);  // the script's default is EO_Equal and 0 (encounterConditions.ws)
          k = a.parent || up[a.i];
        }
        (out[t] ??= []).push({ file: f, hours: hours.join(' and ') || 'always', ...(cond.length && { if: cond }), points: [...ap] });
      }
    }
  }
  for (const t in out) out[t] = [...new Map(out[t].map(e => [JSON.stringify(e), e])).values()].sort((a, b) => JSON.stringify(a) < JSON.stringify(b) ? -1 : 1);
  return out;
}

const game = gameDir();
const base = load(OFFICIAL.map(d => path.join(game, d)));
if (process.argv.includes('--who') && process.argv.includes('--mod')) for (const [f, raw] of load(process.argv.slice(process.argv.indexOf('--mod') + 1))) base.set(f, raw);  // --who with --mod: as the mod has it
const wins = rewards(base);
const whoAt = process.argv.indexOf('--who'), rest = process.argv.slice(whoAt + 1), who = whoAt > 0 ? (rest.includes('--mod') ? rest.slice(0, rest.indexOf('--mod')) : rest) : null;
const tags = who ?? [...new Set([...players.flatMap(p => p.t.map(t => t.trim())), ...wins.flatMap(w => w.actor.split(' '))])].filter(Boolean).sort();
const found = schedules(base);
const modAt = process.argv.indexOf('--mod');

if (who) {
  const ap = points(base);
  for (const t of who) {
    console.log(`\n${t}${found[t] ? '' : ': not placed by any spawn file'}`);
    for (const e of found[t] || []) {
      console.log(`  ${e.hours}${e.if ? ` if ${e.if.join(', ')}` : ''}  (${e.file.split('/').pop()})`);
      for (const p of e.points) for (const { world, at } of ap[p] || [{}]) console.log(`    ${p}: ${at ? `${at.slice(0, 3).map(Math.round)} map ${JSON.stringify(toMap(world, at[0], at[1])?.c.map(v => +v.toFixed(3)))}` : 'no such point'}`);
    }
  }
} else if (modAt > 0) {
  const dirs = process.argv.slice(modAt + 1);
  const mod = load(dirs), ap = points(base), modAp = points(mod);
  const now = schedules(new Map([...base, ...mod]));
  const line = w => `${w.actor} -> ${w.fact}`, before = new Set(wins.map(line)), after = new Set(rewards(new Map([...base, ...mod])).map(line));
  console.log('Wins recorded differently:');
  for (const l of before) if (!after.has(l)) console.log('  game', l);
  for (const l of after) if (!before.has(l)) console.log('  mod ', l);
  for (const t of tags) {
    const was = JSON.stringify(found[t]), is = JSON.stringify(now[t]);
    if (was !== is) console.log(`\n${t}\n  game ${was}\n  mod  ${is}`);
  }
  console.log('\nAction points moved by more than half a metre, sideways:');
  const used = new Set(Object.values(now).flat().flatMap(e => e.points));
  for (const t of used) for (const m of modAp[t] || []) {
    const old = (ap[t] || []).filter(b => b.layer === m.layer), d = Math.min(...old.map(b => Math.hypot(b.at[0] - m.at[0], b.at[1] - m.at[1])));
    if (d > 0.5) console.log(`  ${t}: ${old.map(b => b.at).join(' | ') || 'not in the game'} -> ${m.at}`);
  }
} else {
  const ap = points(base), used = {};
  for (const t of [...new Set(Object.values(found).flat().flatMap(e => e.points))].sort()) {
    used[t] = (ap[t] || []).map(({ world, at, layer }) => { const m = toMap(world, at[0], at[1]); return { at, ...(m && { map: m.m, c: m.c.map(v => +v.toFixed(3)) }), layer }; });
  }
  const file = path.join(root, 'data/player-schedules.json');
  const lines = o => Object.entries(o).map(([k, v]) => `  ${JSON.stringify(k)}: ${v.length ? `[\n${v.map(e => '   ' + JSON.stringify(e)).join(',\n')}\n  ]` : '[]'}`).join(',\n');
  fs.writeFileSync(file, `{
 "_about": "Evidence, not used by the page: where the unmodded game places each ordinary gwent player, written by tools/player-schedules.mjs. players: by merchant tag, each entry with its spawn file, hours, conditions on save facts and action points; [] = no spawn file places this player. wins: whose gwent win (actor) sets the save fact merchant_card_<fact>_card_already_given, from the quest graphs. points: each action point's position in game metres (at) and on our map (map, c); [] = the point doesn't exist in the game.",
 "players": {\n${lines(Object.fromEntries(tags.map(t => [t, found[t] || []])))}\n },
 "wins": [\n${wins.map(w => '  ' + JSON.stringify(w)).join(',\n')}\n ],
 "points": {\n${lines(used)}\n }
}\n`);
  console.log(`${tags.length} players; not placed by any spawn file: ${tags.filter(t => !found[t]).join(', ') || 'none'}`);
  console.log(`missing action points: ${Object.keys(used).filter(t => !used[t].length).join(', ') || 'none'}`);
}
