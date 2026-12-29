// Makes a local page out of every save in the saves folder: a timeline of what changed from save to save, and a recap of each playthrough.
//   node tools/save-story.mjs [folder]   writes .claude/preview/save-story/index.html (ignored by git: it holds your saves' data)
// An experiment, not part of the site. It only reads saves. What it rests on:
// - every quest fact holds the play time in seconds at which it was set, so one save already holds a dated history;
// - quest states are SJournalEntryStatus records: a chain of [id][file][last?], then the status. The id's title is in data/quests.json;
// - a save grew out of an earlier one when it still holds that one's latest facts. Otherwise the player had reloaded in between.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { newestSave } from './w3lib.mjs';

const Save = createRequire(import.meta.url)('../src/gwent-save.js');
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const VERSION = 1;  // raise when readSave returns something else, so saves are read again

export function readSave(buf) {
  const b = Save.decompress(buf), { list, table } = Save.names(b), v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const u16 = (i) => v.getUint16(i, true), ix = (n) => list.indexOf(n), is = (i, s) => { for (let k = 0; k < s.length; k++) if (b[i + k] !== s.charCodeAt(k)) return false; return true; };
  // facts: [length][name][u16 0][u16 count] then [i16 value][f32 play time][f32 expiry], all in the block after BS facts
  const facts = [], iFacts = ix('facts');
  let i = 0;
  while (i < table && !(is(i, 'BS') && u16(i + 2) === iFacts)) i++;
  for (const end = Math.min(table - 8, i + 3e6); i < end; i++) {
    const head = b[i] & 0xc0;
    if (head !== 0x80 && head !== 0xc0) continue;
    const h = head === 0x80 ? 1 : 2, len = (b[i] & 63) | (h === 2 ? b[i + 1] << 6 : 0), q = i + h + len;
    if (len < 2 || len > 200 || q + 4 > table || u16(q) !== 0) continue;
    const n = u16(q + 2);
    if (!n || n > 1000 || q + 4 + n * 10 > table) continue;
    let ok = true;
    for (let k = i + h; k < q && ok; k++) ok = b[k] > 32 && b[k] < 127;
    const found = [];
    for (let e = q + 4; ok && e < q + 4 + n * 10; e += 10) {
      const expiry = v.getFloat32(e + 6, true);
      ok = expiry === -1 || expiry === -2 || expiry > 0;
      found.push([Math.round(v.getFloat32(e + 2, true)), v.getInt16(e, true)]);
    }
    if (!ok) continue;
    const name = Buffer.from(b.subarray(i + h, q)).toString('latin1');
    for (const [t, val] of found) if (t > 0) facts.push([t, name, val]);
    i = q + 3 + n * 10;
  }
  // quest states, level and money
  const iEntry = ix('SJournalEntryStatus'), iStatus = ix('status'), iLevels = ix('levelManager');
  const quests = {};
  let levels = 0;
  for (i = 0; i + 40 < table; i++) {
    if (is(i, 'BS')) {
      const n = u16(i + 2);
      if (n !== iEntry) continue;
      let id = null;
      for (let q = i + 4; q < i + 1500 && q + 24 < table; q++) {
        if (is(q, 'VL') && u16(q + 2) === iStatus) { if (id) quests[id] = list[u16(q + 6)]; break; }
        if (is(q, 'VL') && list[u16(q + 4)] === 'CGUID') { id = Buffer.from(b.subarray(q + 6, q + 22)).toString('hex'); q += 21; }
      }
    } else if (!levels && is(i, 'PORP') && u16(i + 4) === iLevels) levels = i;
  }
  const iPoints = ix('points'), iLevel = ix('level'), iCrowns = ix('Crowns');
  let level = null, crowns = null;
  for (i = levels; levels && i < levels + 8000 && level === null; i++) if (u16(i) === iPoints) for (let q = i; q > i - 60; q--) if (u16(q) === iLevel) { level = v.getInt32(q + 8, true); break; }
  for (i = levels; levels && i + 23 < table; i++) if (u16(i) === iCrowns && b[i + 19] === 0 && b[i + 20] === 0 && b[i + 21] === 0x80 && b[i + 22] === 0xbf) { crowns = u16(i + 17); break; }
  let cards = {};
  try { cards = Save.readCollection(b); } catch {}
  return { facts, quests, level, crowns, cards, world: Save.readPlayerPosition(b)?.world ?? null, played: facts.reduce((m, f) => Math.max(m, f[0]), 0) };
}

if (!isMainThread && workerData?.saveStory) {
  parentPort.on('message', (f) => { try { parentPort.postMessage({ f, r: readSave(new Uint8Array(fs.readFileSync(f))) }); } catch (e) { parentPort.postMessage({ f, error: e.message }); } });
} else if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) await main();

// Reads all files on several threads; one that was read before comes from the cache.
async function readAll(files, cacheDir) {
  fs.mkdirSync(cacheDir, { recursive: true });
  const out = new Map(), todo = [], cached = (f) => { const s = fs.statSync(f); return path.join(cacheDir, `${VERSION}-${path.basename(f)}-${s.size}-${Math.round(s.mtimeMs)}.json`); };
  for (const f of files) { const c = cached(f); if (fs.existsSync(c)) out.set(f, JSON.parse(fs.readFileSync(c))); else todo.push(f); }
  const n = Math.min(6, todo.length, os.availableParallelism());
  await Promise.all(Array.from({ length: n }, () => new Promise((done, fail) => {
    const w = new Worker(fileURLToPath(import.meta.url), { workerData: { saveStory: true } });
    const next = () => { const f = todo.pop(); if (f) w.postMessage(f); else w.terminate().then(done); };
    w.on('message', ({ f, r, error }) => { if (error) console.log(`${path.basename(f)}: ${error}`); else { out.set(f, r); fs.writeFileSync(cached(f), JSON.stringify(r)); } next(); });
    w.on('error', fail);
    next();
  })));
  return out;
}

async function main() {
  const folder = process.argv[2] ?? path.dirname(newestSave()), out = path.join(root, '.claude/preview/save-story');
  const read = (f) => JSON.parse(fs.readFileSync(path.join(root, 'data', f), 'utf8'));
  const titles = read('quests.json'), cardNames = Object.fromEntries(read('cards.json').map((c) => [c.index, c.name]));
  fs.mkdirSync(path.join(out, 'shots'), { recursive: true });
  fs.writeFileSync(path.join(root, '.claude/preview/.gitignore'), '*\n');
  const files = fs.readdirSync(folder).filter((f) => f.endsWith('.sav')).map((f) => path.join(folder, f));
  const data = await readAll(files, path.join(out, 'cache'));
  const saves = [...data].map(([f, r]) => ({ ...r, file: path.basename(f, '.sav'), at: Math.round(fs.statSync(f).mtimeMs), f })).sort((a, b) => a.at - b.at);

  // the first facts of a playthrough are its fingerprint: their times differ every time the game is started anew
  const runs = new Map();
  for (const s of saves) {
    s.keys = new Set(s.facts.map((x) => `${x[1]}@${x[0]}`));
    s.last = s.facts.filter((x) => x[1] !== 'CurrentlySelectedSign').sort((a, b) => b[0] - a[0]).slice(0, 60).map((x) => `${x[1]}@${x[0]}`);
    const start = s.facts.map((x) => x[0]).sort((a, b) => a - b).slice(0, 20).join();
    if (!runs.has(start)) runs.set(start, []);
    runs.get(start).push(s);
  }
  const merged = [];
  for (const list of runs.values()) {
    // the save each one grew out of: the furthest earlier one whose latest facts it still holds
    const id = new Map(list.map((s, k) => [s, k]));
    for (const [k, s] of list.entries()) {
      s.from = list.slice(0, k).filter((o) => o.played <= s.played + 1 && o.last.filter((x) => s.keys.has(x)).length >= o.last.length * .8).sort((a, b) => b.played - a.played || b.at - a.at)[0] ?? null;
    }
    const main = new Set();
    for (let s = list.at(-1); s; s = s.from) main.add(s);
    merged.push(list.map((s) => {
      const p = s.from, quests = {}, cards = [];
      for (const [g, st] of Object.entries(s.quests)) if (titles[g] && st !== 'JS_Inactive' && p?.quests[g] !== st) quests[g] = st.slice(3, 4);  // A(ctive), S(uccess), F(ailed)
      for (const [c, n] of Object.entries(s.cards)) if (n > (p?.cards[c] ?? 0) && cardNames[c]) cards.push([cardNames[c], n - (p?.cards[c] ?? 0), (p?.cards[c] ?? 0) ? 0 : 1]);
      const shot = s.f.replace(/\.sav$/, '.png'), has = fs.existsSync(shot);
      if (has) fs.copyFileSync(shot, path.join(out, 'shots', `${s.file}.png`));
      return { id: id.get(s), from: p ? id.get(p) : null, main: main.has(s), file: s.file, at: s.at, played: s.played, level: s.level, crowns: s.crowns, world: s.world, shot: has, quests, cards,
        facts: s.facts.filter((x) => !p || !p.keys.has(`${x[1]}@${x[0]}`)).sort((a, b) => a[0] - b[0]) };
    }));
  }
  const used = new Set(merged.flat().flatMap((s) => Object.keys(s.quests)));
  const json = JSON.stringify({ runs: merged, quests: Object.fromEntries([...used].map((g) => [g, titles[g]])) }).replace(/</g, '\\u003c');
  fs.writeFileSync(path.join(out, 'index.html'), fs.readFileSync(path.join(root, 'tools/save-story.html'), 'utf8').replace('/*DATA*/null', () => json));
  for (const r of merged) console.log(`${new Date(r[0].at).toISOString().slice(0, 10)}: ${r.length} saves, ${r.filter((s) => s.main).length} on the current line, ${(r.at(-1).played / 3600).toFixed(1)} hours`);
  console.log(`page: ${path.join(out, 'index.html')} (${(json.length / 1e6).toFixed(1)} MB)`);
}
