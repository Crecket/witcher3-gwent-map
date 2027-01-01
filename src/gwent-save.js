// Reads the gwent card collection from a Witcher 3 .sav file, in the browser or in Node.
// Same format notes as AGENTS.md: SNFHFZLC header + LZ4 chunks, MANU name table at the end,
// collection = CR4GwintManager > SBCollectionCard / SBLeaderCollectionCard { cardIndex, numCopies }.
(function (root) {
  function lz4Block(src, s, e, dst, o) {
    let i = s;
    while (i < e) {
      const tok = src[i++];
      let lit = tok >> 4;
      if (lit === 15) { let b; do { b = src[i++]; lit += b; } while (b === 255); }
      if (o + lit > dst.length) throw new RangeError('more data than the save says');
      dst.set(src.subarray(i, i + lit), o); i += lit; o += lit;
      if (i >= e) break;
      const off = src[i] | (src[i + 1] << 8); i += 2;
      let m = tok & 15;
      if (m === 15) { let b; do { b = src[i++]; m += b; } while (b === 255); }
      m += 4;
      if (o + m > dst.length) throw new RangeError('more data than the save says');
      let st = o - off;
      if (off >= m) { dst.copyWithin(o, st, st + m); o += m; }
      else { for (let k = 0; k < m; k++) dst[o++] = dst[st + k]; }
    }
    return o;
  }

  // damaged files run past the end of the data somewhere in here: say so instead of "offset is out of bounds"
  function decompress(buf) {
    try { return unpack(buf); } catch (e) { throw e instanceof RangeError ? new Error('Save file looks damaged.') : e; }
  }
  const MAX_UNPACKED = 256e6;  // real saves are about 15 MB unpacked
  function unpack(buf) {
    const d = new Uint8Array(buf), v = new DataView(d.buffer, d.byteOffset, d.byteLength);
    if (String.fromCharCode(...d.subarray(0, 8)) !== 'SNFHFZLC') throw new Error('This is not a Witcher 3 save file (.sav).');
    const count = v.getUint32(8, true), header = v.getUint32(12, true);
    let total = 0;
    for (let c = 0; c < count; c++) total += v.getUint32(16 + 12 * c + 4, true);
    if (total > MAX_UNPACKED) throw new RangeError('too large');
    const out = new Uint8Array(total);
    let pos = header, o = 0;
    for (let c = 0; c < count; c++) {
      const cs = v.getUint32(16 + 12 * c, true), ds = v.getUint32(16 + 12 * c + 4, true);
      if (pos + cs > d.length) throw new RangeError('cut off');
      const end = lz4Block(d, pos, pos + cs, out, o);
      if (end !== o + ds) throw new Error('Save file looks damaged (chunk ' + c + ').');
      o = end; pos += cs;
    }
    return out;
  }

  function lastIndexOf(b, pat) {
    outer: for (let i = b.length - pat.length; i >= 0; i--) {
      for (let j = 0; j < pat.length; j++) if (b[i + j] !== pat[j]) continue outer;
      return i;
    }
    return -1;
  }

  function names(body) {
    const p = lastIndexOf(body, [0x4d, 0x41, 0x4e, 0x55]); // MANU
    if (p < 0) throw new Error('Name table not found in save.');
    if (p + 12 > body.length) throw new Error('Save file looks damaged (name table).');
    const v = new DataView(body.buffer, body.byteOffset);
    const n = v.getUint32(p + 4, true);
    const list = [''];
    let q = p + 12;
    for (let k = 0; k < n; k++) {
      if (q >= body.length) throw new Error('Save file looks damaged (name table).');
      const ln = body[q++];
      let s = '';
      for (let j = 0; j < ln; j++) s += String.fromCharCode(body[q + j]);
      list.push(s); q += ln;
    }
    return { list, table: p };
  }

  // The readers below take a .sav file, or its decompress() result to read several things without unpacking it each time.
  const bodyOf = buf => buf instanceof Uint8Array && buf[0] === 0x53 && buf[1] === 0x41 ? buf : decompress(buf);  // decompressed data starts with "SA", a file with "SN"

  // Returns { cardIndex: numCopies } for every card in the save's collection.
  function readCollection(buf) {
    const body = bodyOf(buf);
    const { list, table } = names(body);
    const ix = name => list.indexOf(name);
    const iCard = ix('cardIndex'), iNum = ix('numCopies');
    const blocks = ['SBCollectionCard', 'SBLeaderCollectionCard'].map(ix).filter(i => i > 0);
    if (iCard < 0 || iNum < 0 || !blocks.length) throw new Error('No gwent collection in this save.');
    const v = new DataView(body.buffer, body.byteOffset);
    const owned = {};
    const VL = 0x4c56; // "VL" read as little-endian u16
    for (let i = 0; i + 26 <= table; i++) {
      if (body[i] !== 0x42 || body[i + 1] !== 0x53) continue;
      if (!blocks.includes(v.getUint16(i + 2, true))) continue;
      if (v.getUint16(i + 4, true) !== VL || v.getUint16(i + 6, true) !== iCard) continue;
      if (v.getUint16(i + 14, true) !== VL || v.getUint16(i + 16, true) !== iNum) continue;
      const card = v.getInt32(i + 10, true), num = Math.max(0, Math.min(999, v.getInt32(i + 20, true)));  // no save has more, and a damaged one must not stop the page
      owned[card] = (owned[card] || 0) + num;
      i += 23;
    }
    if (!Object.keys(owned).length) throw new Error('No gwent collection in this save.');
    return owned;
  }

  // Returns { factName: value } for the wanted quest facts that are set in the save (value = sum of its entries).
  // A fact is stored as [0x80 | name length][name] (64 characters or more: [0xC0 | length & 63][length >> 6][name])[u16 0][u16 entry count] then per entry [i16 value][f32 time][f32 expiry].
  const readFacts = (buf, wanted) => scanFacts(buf, wanted, factValue);
  // { factName: play time in seconds at which it was first set }, for the wanted facts that are set
  const readFactTimes = (buf, wanted) => scanFacts(buf, wanted, (body, v, q) => factValue(body, v, q) === null ? null : v.getUint16(q + 2, true) && v.getFloat32(q + 6, true));
  function scanFacts(buf, wanted, read) {
    const body = bodyOf(buf);
    const v = new DataView(body.buffer, body.byteOffset, body.byteLength);
    const byHead = Array(256).fill(null);  // first byte -> the wanted facts that start with it
    for (const name of new Set(wanted)) {
      const n = name.length, head = n < 64 ? [0x80 | n] : [0xc0 | (n & 63), n >> 6];
      (byHead[head[0]] ??= []).push({ name, pat: Uint8Array.from([...head, ...Array.from(name, c => c.charCodeAt(0))]) });
    }
    const out = {};
    for (let i = 0; i < body.length; i++) {
      const facts = byHead[body[i]];
      if (!facts) continue;
      const k = facts.findIndex(f => startsAt(body, f.pat, i));
      if (k < 0) continue;
      const sum = read(body, v, i + facts[k].pat.length);
      if (sum === null) continue;  // the name on its own, not a fact record
      if (sum) out[facts[k].name] = sum;
      facts.splice(k, 1);
    }
    return out;
  }
  // Who gave which card: { card item: the player's fact, or '' when that isn't clear }. The game sets the card's fact and the player's in the same instant
  // (GiveMerchantRandomGwintCardToPlayerQuest in quest_function.ws).
  function readGiven(buf, items, playerFacts) {
    const fact = k => 'merchant_card_gwint_card_' + k + '_already_given', out = {};
    const times = readFactTimes(buf, [...items.map(fact), ...playerFacts]), players = [...new Set(playerFacts)].filter(f => times[f]);
    for (const k of items) if (times[fact(k)]) { const by = players.filter(f => times[f] === times[fact(k)]); out[k] = by.length === 1 ? by[0] : ''; }
    return out;
  }
  // where the record of one fact starts (its length byte), or -1
  function findFact(body, name) {
    const v = new DataView(body.buffer, body.byteOffset, body.byteLength), pat = [0x80 | name.length, ...Array.from(name, c => c.charCodeAt(0))];
    for (let i = 0; i < body.length; i++) if (body[i] === pat[0] && startsAt(body, pat, i) && factValue(body, v, i + pat.length) !== null) return i;
    return -1;
  }
  function startsAt(b, pat, i) {
    for (let j = 1; j < pat.length; j++) if (b[i + j] !== pat[j]) return false;  // the caller matched the first byte
    return true;
  }
  // sum of the entries of the fact record at q, or null when there is no valid record
  function factValue(body, v, q) {
    if (q + 4 > body.length || v.getUint16(q, true) !== 0) return null;
    const n = v.getUint16(q + 2, true);
    if (n > 1000 || q + 4 + n * 10 > body.length) return null;
    let sum = 0;
    for (let e = q + 4; e < q + 4 + n * 10; e += 10) {
      const expiry = v.getFloat32(e + 6, true);
      if (!(expiry === -1 || expiry === -2 || expiry > 0)) return null;
      sum += v.getInt16(e, true);
    }
    return sum;
  }

  // Returns { world, x, y, z } for Geralt (or Ciri) at the moment of saving, or null.
  // world is the level folder name: 'novigrad' (Velen + Novigrad), 'skellige', 'prolog_village' (White Orchard),
  // 'bob' (Toussaint), 'kaer_morhen', 'wyzima_castle', 'island_of_mist', 'spiral', 'prolog_village_winter'...
  // Layout: BS worldInfo > VL world String [0x80|len]path, and later BS universe > BS Player > VL id IdTag ...
  // then VL position Vector [u8 0] + 4 x [u16 name X/Y/Z/W][u16 Float][f32]. Units are game metres.
  function readPlayerPosition(buf) {
    const body = bodyOf(buf);
    const { list, table } = names(body);
    const ix = name => list.indexOf(name);
    const v = new DataView(body.buffer, body.byteOffset, body.byteLength);
    const u16 = i => v.getUint16(i, true);
    const BS = 0x5342, VL = 0x4c56;
    const iWorldInfo = ix('worldInfo'), iWorld = ix('world'), iString = ix('String');
    const iUniverse = ix('universe'), iPlayer = ix('Player'), iPos = ix('position'), iVector = ix('Vector'), iFloat = ix('Float');
    if ([iWorldInfo, iWorld, iUniverse, iPlayer, iPos, iVector, iFloat].some(i => i <= 0)) return null;
    let world = null, pos = null;
    for (let i = 0; i + 40 <= table && !pos; i++) {
      if (body[i] !== 0x42 || body[i + 1] !== 0x53) continue;
      if (!world && u16(i + 2) === iWorldInfo && u16(i + 4) === VL && u16(i + 6) === iWorld && u16(i + 8) === iString) {
        const len = body[i + 10] & 0x3f;
        let s = '';
        for (let j = 0; j < len; j++) s += String.fromCharCode(body[i + 11 + j]);
        world = s;
      } else if (u16(i + 2) === iUniverse && u16(i + 4) === BS && u16(i + 6) === iPlayer) {
        for (let j = i + 8; j < i + 200 && j + 34 <= table; j++) {
          if (u16(j) !== VL || u16(j + 2) !== iPos || u16(j + 4) !== iVector) continue;
          if (u16(j + 9) !== iFloat || u16(j + 17) !== iFloat || u16(j + 25) !== iFloat) break;
          pos = { x: v.getFloat32(j + 11, true), y: v.getFloat32(j + 19, true), z: v.getFloat32(j + 27, true) };
          break;
        }
      }
    }
    if (!world || !pos) return null;
    const m = world.replace(/\//g, '\\').match(/([^\\]+)\\[^\\]+\.w2w$/);
    return { world: m ? m[1] : world, path: world, x: pos.x, y: pos.y, z: pos.z };
  }

  // Returns where the game last recorded each shopkeeper in `tags`: { tag: [{ world, x, y }] }. That is where they were when Geralt was last near,
  // not a live position. Layout, per world: VL CachedWorldDataPath String, then for each shopkeeper VL CachedShopkeeperDataTag CName [u16 name] ...
  // VL CachedShopkeeperDataPosition Vector (as Geralt's). The game writes 0, 0 for one it never placed: left out.
  function readShopkeepers(buf, tags) {
    const body = bodyOf(buf);
    const { list, table } = names(body);
    const iPath = list.indexOf('CachedWorldDataPath'), iTag = list.indexOf('CachedShopkeeperDataTag'), iPos = list.indexOf('CachedShopkeeperDataPosition');
    const out = {};
    if (iPath <= 0 || iTag <= 0 || iPos <= 0) return out;
    const v = new DataView(body.buffer, body.byteOffset, body.byteLength), wanted = new Set(tags);
    let world = null, tag = null;
    for (let i = 0; i + 27 <= table; i++) {
      if (body[i] !== 0x56 || body[i + 1] !== 0x4c) continue;
      const k = v.getUint16(i + 2, true);
      if (k === iPath) {
        const at = i + 6, n = body[at] & 0x3f, long = body[at] & 0x40;  // 64 characters or more: a second length byte
        const from = at + (long ? 2 : 1), len = long ? n + (body[at + 1] << 6) : n;
        const m = String.fromCharCode(...body.subarray(from, from + len)).replace(/\//g, '\\').match(/([^\\]+)\\[^\\]+\.w2w$/);
        world = m ? m[1] : null; tag = null;
      } else if (k === iTag) tag = list[v.getUint16(i + 6, true)];
      else if (k === iPos && tag) {
        const x = v.getFloat32(i + 11, true), y = v.getFloat32(i + 19, true);
        if (world && wanted.has(tag) && (x || y)) (out[tag] ||= []).push({ world, x, y });
        tag = null;
      }
    }
    return out;
  }

  // Returns the game clock at the moment of saving in hours (13.5 = 13:30), or null.
  // Layout: BS timeManger > VL time GameTime [u8 0][u16 name m_seconds][u16 Int32][i32], seconds since the first midnight.
  function readClock(buf) {
    const body = bodyOf(buf);
    const { list, table } = names(body);
    const iTime = list.indexOf('time'), iType = list.indexOf('GameTime'), iSeconds = list.indexOf('m_seconds');
    if (iTime <= 0 || iType <= 0 || iSeconds <= 0) return null;
    const v = new DataView(body.buffer, body.byteOffset, body.byteLength);
    for (let i = 0; i + 15 <= table; i++) {
      if (body[i] !== 0x56 || body[i + 1] !== 0x4c || v.getUint16(i + 2, true) !== iTime || v.getUint16(i + 4, true) !== iType || v.getUint16(i + 7, true) !== iSeconds) continue;
      const s = v.getInt32(i + 11, true);
      return s < 0 ? null : s % 86400 / 3600;
    }
    return null;
  }

  // An ordinary player who is somewhere else for now (data/players.json `away`): that place, or null once a fact in `unless` is set.
  const awayNow = (p, facts) => p.away && !p.away.unless.some(x => facts[x]) ? p.away : null;
  // One who leaves for good (`leaves`): true once a fact in it is set.
  const hasLeft = (p, facts) => !!p.leaves && p.leaves.facts.some(x => facts[x]);
  const awayFacts = p => [...(p.away ? p.away.unless : []), ...(p.leaves ? p.leaves.facts : [])];

  // What data/missables.json says about a place, given the save's facts.
  // ruleFacts: every fact a rule looks at. dueWarning: the first stage on the way to the deadline that this save has reached ({ t, now }), or null.
  const ruleFacts = r => [...(r.lost || []), ...(r.unless || []), ...(r.moved || []), ...(r.warn || []).flatMap(w => [...w.facts, ...(w.unless || [])])];
  const dueWarning = (r, facts) => (r.warn || []).find(w => w.facts.some(x => facts[x]) && !(w.unless || []).some(x => facts[x])) || null;

  // Whether a place's cards stay within reach whatever happens: it never closes, or its card is left somewhere else (`moved`). `r` is its rule.
  const keepsCard = (s, r, facts) => {
    const any = l => (l || []).some(x => facts[x]);
    if (!s.missable && !r) return true;
    r = r || {};
    if (any(r.lost) && !any(r.unless)) return false;
    return !s.missable || any(r.moved) || (!!(r.moved || []).length && (!(r.lost || []).length || any(r.unless)));
  };

  // needs of a place: needFacts is every fact one looks at. talkOff: a quest has switched the opponent's conversation off in this save.
  const needFacts = n => [...(n.facts || []), ...(n.off || []), ...(n.unless || [])];
  const talkOff = (n, facts) => (n.off || []).some(x => facts[x]) && !(n.unless || []).some(x => facts[x]);

  const api = { keepsCard, needFacts, talkOff, ruleFacts, dueWarning, readCollection, readFacts, readGiven, findFact, names, decompress, readPlayerPosition, readShopkeepers, readClock, awayNow, hasLeft, awayFacts };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GwentSave = api;
})(typeof window !== 'undefined' ? window : globalThis);
