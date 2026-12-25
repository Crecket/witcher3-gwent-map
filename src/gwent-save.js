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
      dst.set(src.subarray(i, i + lit), o); i += lit; o += lit;
      if (i >= e) break;
      const off = src[i] | (src[i + 1] << 8); i += 2;
      let m = tok & 15;
      if (m === 15) { let b; do { b = src[i++]; m += b; } while (b === 255); }
      m += 4;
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
  function unpack(buf) {
    const d = new Uint8Array(buf), v = new DataView(d.buffer, d.byteOffset, d.byteLength);
    if (String.fromCharCode(...d.subarray(0, 8)) !== 'SNFHFZLC') throw new Error('This is not a Witcher 3 save file (.sav).');
    const count = v.getUint32(8, true), header = v.getUint32(12, true);
    let total = 0;
    for (let c = 0; c < count; c++) total += v.getUint32(16 + 12 * c + 4, true);
    const out = new Uint8Array(total);
    let pos = header, o = 0;
    for (let c = 0; c < count; c++) {
      const cs = v.getUint32(16 + 12 * c, true), ds = v.getUint32(16 + 12 * c + 4, true);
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

  // Returns { cardIndex: numCopies } for every card in the save's collection.
  function readCollection(buf) {
    const body = decompress(buf);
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
      const card = v.getInt32(i + 10, true), num = v.getInt32(i + 20, true);
      owned[card] = (owned[card] || 0) + num;
      i += 23;
    }
    if (!Object.keys(owned).length) throw new Error('No gwent collection in this save.');
    return owned;
  }

  // Returns { factName: value } for the wanted quest facts that are set in the save (value = sum of its entries).
  // A fact is stored as [0x80 | name length][name] (64 characters or more: [0xC0 | length & 63][length >> 6][name])[u16 0][u16 entry count] then per entry [i16 value][f32 time][f32 expiry].
  function readFacts(buf, wanted) {
    const body = buf instanceof Uint8Array && buf[0] === 0x53 && buf[1] === 0x41 ? buf : decompress(buf);
    const v = new DataView(body.buffer, body.byteOffset, body.byteLength);
    const out = {};
    for (const name of wanted) {
      const n = name.length, head = n < 64 ? [0x80 | n] : [0xc0 | (n & 63), n >> 6];
      const pat = new Uint8Array([...head, ...Array.from(name, c => c.charCodeAt(0))]);
      for (let at = indexOf(body, pat, 0); at >= 0; at = indexOf(body, pat, at + 1)) {
        const q = at + pat.length;
        if (q + 4 > body.length || v.getUint16(q, true) !== 0) continue;
        const n = v.getUint16(q + 2, true);
        if (n > 1000 || q + 4 + n * 10 > body.length) continue;
        let sum = 0, ok = true;
        for (let e = 0; e < n; e++) {
          const ex = v.getFloat32(q + 4 + e * 10 + 6, true);
          if (!(ex === -1 || ex === -2 || ex > 0)) { ok = false; break; }
          sum += v.getInt16(q + 4 + e * 10, true);
        }
        if (ok) { if (sum) out[name] = sum; break; }
      }
    }
    return out;
  }
  function indexOf(hay, pat, from) {
    const first = pat[0];
    outer: for (let i = hay.indexOf(first, from); i >= 0 && i <= hay.length - pat.length; i = hay.indexOf(first, i + 1)) {
      for (let j = 1; j < pat.length; j++) if (hay[i + j] !== pat[j]) continue outer;
      return i;
    }
    return -1;
  }

  // Returns { world, x, y, z } for Geralt (or Ciri) at the moment of saving, or null.
  // world is the level folder name: 'novigrad' (Velen + Novigrad), 'skellige', 'prolog_village' (White Orchard),
  // 'bob' (Toussaint), 'kaer_morhen', 'wyzima_castle', 'island_of_mist', 'spiral', 'prolog_village_winter'...
  // Layout: BS worldInfo > VL world String [0x80|len]path, and later BS universe > BS Player > VL id IdTag ...
  // then VL position Vector [u8 0] + 4 x [u16 name X/Y/Z/W][u16 Float][f32]. Units are game metres.
  function readPlayerPosition(buf) {
    const body = buf instanceof Uint8Array && buf[0] === 0x53 && buf[1] === 0x41 ? buf : decompress(buf);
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

  const api = { readCollection, readFacts, decompress, readPlayerPosition };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GwentSave = api;
})(typeof window !== 'undefined' ? window : globalThis);
