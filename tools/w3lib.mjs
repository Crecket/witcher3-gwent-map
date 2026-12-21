// Readers for Witcher 3 files: bundles (xml.bundle) and string tables (.w3strings, v164).
// Save games are read by ../src/gwent-save.js. Formats were worked out against the current next-gen PC build (w3strings version 164).
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

export const WIN_HOME = '/mnt/c/Users/creck';
export const SAVE_DIR = `${WIN_HOME}/Documents/The Witcher 3/gamesaves`;
export const GAME_DIRS = [
  '/mnt/c/Program Files (x86)/Steam/steamapps/common/The Witcher 3',
  '/mnt/d/SteamLibrary/steamapps/common/The Witcher 3',
];

function fail(msg) {
  console.error(msg);
  process.exit(1);
}

export function gameDir() {
  for (const g of GAME_DIRS) if (fs.statSync(g, { throwIfNoEntry: false })?.isDirectory()) return g;
  fail('Witcher 3 install not found; add its path to GAME_DIRS in tools/w3lib.mjs');
}

export function newestSave(folder = SAVE_DIR) {
  const saves = fs.readdirSync(folder).filter(f => f.endsWith('.sav')).map(f => path.join(folder, f));
  if (!saves.length) fail(`no saves in ${folder}`);
  let best = saves[0], bestT = fs.statSync(best).mtimeMs;
  for (const s of saves.slice(1)) {
    const t = fs.statSync(s).mtimeMs;
    if (t > bestT) { best = s; bestT = t; }
  }
  return best;
}

// ---------- bundles ----------

// Yield [name, Buffer] for entries of a POTATO70 bundle whose name passes want(name).
export function* readBundle(file, want) {
  const d = fs.readFileSync(file);
  if (d.toString('latin1', 0, 8) !== 'POTATO70') throw new Error('not a bundle');
  const toc = d.readUInt32LE(16);
  for (let i = 0; i < Math.floor(toc / 0x130); i++) {
    const e = 0x20 + i * 0x130;
    let end = d.indexOf(0, e);
    if (end < 0 || end > e + 0x100) end = e + 0x100;
    const name = d.toString('latin1', e, end);
    if (!want(name)) continue;
    const off = d.readUInt32LE(e + 0x110), zsize = d.readUInt32LE(e + 0x11c), comp = d.readUInt32LE(e + 0x124);
    let raw = d.subarray(off, off + zsize);
    if (comp === 1) raw = zlib.inflateSync(raw);
    else if (comp !== 0) throw new Error(`unsupported compression ${comp} for ${name}`);
    yield [name, raw];
  }
}

// ---------- string tables ----------

const W3S_MAGIC = new Map([[0x43975139, 0x79321793]]); // en

function bit6(b, p) {
  const v = b[p++];
  let val = v & 0x3f;
  if (v & 0x40) {
    let sh = 6;
    for (;;) {
      const n = b[p++];
      val = (val | ((n & 0x7f) << sh)) >>> 0; sh += 7;
      if (!(n & 0x80) || sh >= 27) break;
    }
  }
  return [val, p];
}

export function keyHash(key) {
  let h = 0;
  for (const c of Buffer.from(key, 'utf8')) h = (Math.imul(h, 31) + c) >>> 0;
  return h;
}

// Return a function that looks up a localisation key (e.g. 'gwint_name_zerri') in a v164 .w3strings file.
export function readStrings(file) {
  const b = fs.readFileSync(file);
  if (b.toString('latin1', 0, 4) !== 'RTSW') throw new Error('not a w3strings file');
  const k1 = b.readUInt16LE(8), k2 = b.readUInt16LE(b.length - 2);
  const magic = W3S_MAGIC.get(((k1 << 16) | k2) >>> 0);
  if (magic === undefined) throw new Error('unknown w3strings language key');
  let p = 10, n1, n2;
  [n1, p] = bit6(b, p);
  const loc = new Map();
  for (let i = 0; i < n1; i++) {
    const q = p + 12 * i;
    loc.set((b.readUInt32LE(q) ^ magic) >>> 0, [b.readUInt32LE(q + 4), b.readUInt32LE(q + 8)]);
  }
  p += 12 * n1;
  [n2, p] = bit6(b, p);
  const keys = new Map();
  for (let i = 0; i < n2; i++) {
    const q = p + 8 * i;
    keys.set(b.readUInt32LE(q), (b.readUInt32LE(q + 4) ^ magic) >>> 0);
  }
  p += 8 * n2;
  [, p] = bit6(b, p);
  const base = p;
  const dec = new TextDecoder('utf-8');

  function text(sid) {
    const [off, ln] = loc.get(sid);
    const raw = b.subarray(base + off, base + off + ln);
    let sk = (magic >>> 8) & 0xffff;
    const out = new Uint8Array(ln);
    for (let i = 0; i < raw.length; i++) {
      out[i] = raw[i] ^ (Math.imul(ln + 1, sk) & 0xff);
      sk = ((sk << 1) | (sk >>> 15)) & 0xffff;
    }
    return dec.decode(out.subarray(0, raw.length));
  }

  return key => {
    const sid = keys.get(keyHash(key));
    return sid !== undefined ? text(sid) : null;
  };
}
