// Reads the gwent card collection from a Witcher 3 .sav file, in the browser or in Node.
// Same format notes as tools/w3lib.py: SNFHFZLC header + LZ4 chunks, MANU name table at the end,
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

  function decompress(buf) {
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
    const v = new DataView(body.buffer, body.byteOffset);
    const n = v.getUint32(p + 4, true);
    const list = [''];
    let q = p + 12;
    for (let k = 0; k < n; k++) {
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
    const BS = 0x5342, VL = 0x4c56; // "BS", "VL" read as little-endian u16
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
    void BS;
    return owned;
  }

  const api = { readCollection, decompress };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GwentSave = api;
})(typeof window !== 'undefined' ? window : globalThis);
