// Makes a copy of a save in which Collect 'Em All can finish in game version 5.02, in the browser or in Node.
// Why and how it was tested: docs/card-sources.md, "Collect 'Em All". The game counts bronze, silver and gold leaders once per
// inventory stack, so three extra stacks fill the three names that no card has any more. Nothing in a save may move (it stores
// positions of its own data), so stacks of cheap crafting items are overwritten in place.
(function (root) {
  const Save = typeof module !== 'undefined' && module.exports ? require('./gwent-save.js') : root.GwentSave;
  const EXTRA = 3;  // 122 names wanted, 119 exist
  const LEADERS = ['eredin', 'emhyr', 'foltest', 'francesca'].flatMap(k => ['bronze', 'silver', 'gold'].map(c => `gwint_card_${k}_${c}`));
  const MARKER = 'fix_for_gwent_achievement_bug_121588';  // without it, any item added makes the game count again, not only a card
  // what may be given up, cheapest first: only crafting items, as food can be in a quick slot
  const SPARE = ['Feather', 'Twine', 'Thread', 'String', 'Resin', 'Sap', 'Fiber', 'Timber', 'Wire', 'Rope', 'Wire rope', 'Hardened timber', 'Iron ore', 'Iron ingot', 'Coal', 'Linen',
    'Leather straps', 'Hop umbels', 'Hornwort', 'Longrube', 'Bloodmoss', 'Mistletoe', 'Nostrix', 'Mandrake root', 'Phosphorus'];
  const SIZE = 30, NEAR = 1000;  // bytes of a plain item record; a larger step than NEAR is another inventory

  // item record: [u16 name][u16 id][3 flags][6 zero][u16 name][u16 type][u16 quantity][f32 -1][...]
  const isCard = x => /^gwint_card_/.test(x.name) && x.name !== 'gwint_card_dummy';
  function geraltRun(body) {
    const { list, table } = Save.names(body), v = new DataView(body.buffer, body.byteOffset, body.byteLength), all = [];
    for (let i = 19; i + 11 <= table; i++) {
      if (body[i] || body[i + 1] || body[i + 2] !== 0x80 || body[i + 3] !== 0xbf) continue;
      const at = i - 19, name = list[v.getUint16(at, true)];
      if (name && /^[\w' -]{3,}$/.test(name) && v.getUint16(at + 17, true)) all.push({ at, name, n: v.getUint16(at + 17, true) });
    }
    let best = [], run = [];
    const cards = r => r.filter(isCard).length;
    for (const x of all) {
      if (run.length && x.at - run[run.length - 1].at > NEAR) { if (cards(run) > cards(best)) best = run; run = []; }
      run.push(x);
    }
    if (cards(run) > cards(best)) best = run;
    best.forEach((x, i) => { x.plain = !!best[i + 1] && best[i + 1].at - x.at === SIZE; });
    return best;
  }
  // up to his last card, everything is surely his
  const geraltItems = body => { const run = geraltRun(body); return run.slice(0, run.findLastIndex(isCard) + 1); };

  // The quest counts card items in Geralt's inventory, not his collection. New Game Plus removes the items and keeps the collection.
  // Returns the item names, without gwint_card_. Decoy (gwint_card_dummy) can stand after his last other card
  const cardItems = body => new Set(geraltRun(body).filter(x => /^gwint_card_/.test(x.name)).map(x => x.name.slice(11)));

  // What a fix would do: { items: [{ at, name, n }] that can be given up, need: how many, leader, marker: where it is or -1, mod: Brothers In Arms was used }
  function inspect(buf) {
    const body = Save.decompress(buf), items = geraltItems(body);
    const leaders = items.filter(x => x.plain && LEADERS.includes(x.name)), stacks = items.filter(x => LEADERS.includes(x.name));
    const extra = stacks.length - new Set(stacks.map(x => x.name)).size;
    const spare = items.filter(x => x.plain && SPARE.includes(x.name)).sort((a, b) => SPARE.indexOf(a.name) - SPARE.indexOf(b.name) || a.n - b.n);
    return { body, items: spare, need: Math.max(0, EXTRA - extra), leader: leaders[0] || null, marker: Save.findFact(body, MARKER), mod: Save.names(body).list.some(n => /^bia_/i.test(n)) };
  }

  // Returns the fixed .sav as bytes. give: the `at` of the items to replace. trigger: also remove the marker, for a save that has all cards already.
  function fix(buf, { give, trigger }) {
    const { body, items, need, leader, marker } = inspect(buf);
    const picked = [...new Set(give)].map(at => items.find(x => x.at === at));
    if (picked.length !== need || picked.some(x => !x)) throw new Error('Choose ' + need + ' items to give up.');
    if (need && !leader) throw new Error('This save has no leader card that can be copied.');
    const out = body.slice(), changed = new Set(), set = (i, b) => { out[i] = b; changed.add(i); };
    for (const { at } of picked) {
      for (const k of [0, 1, 4, 5, 6]) set(at + k, body[leader.at + k]);
      set(at + 17, 1); set(at + 18, 0);
    }
    if (trigger && marker >= 0) set(marker + MARKER.length, 0x39);  // last character 8 -> 9: another name of the same length
    const file = pack(new Uint8Array(buf), out, changed);
    // read the result back before anyone loads it
    const back = Save.decompress(file), was = JSON.stringify(Save.readCollection(body));
    if (back.length !== body.length || back.some((b, i) => b !== body[i] && !changed.has(i)) || [...changed].some(i => back[i] !== out[i])) throw new Error('The fixed save did not pass its check.');
    if (JSON.stringify(Save.readCollection(back)) !== was || (picked.length && inspect(file).need)) throw new Error('The fixed save did not pass its check.');
    return file;
  }

  // the file again, with only the blocks that changed compressed anew. Table entry: [u32 packed][u32 unpacked][u32 end in the file, 0 for the last]
  function pack(d, body, changed) {
    const v = new DataView(d.buffer, d.byteOffset, d.byteLength), count = v.getUint32(8, true), header = v.getUint32(12, true), parts = [];
    let pos = header, o = 0;
    for (let c = 0; c < count; c++) {
      const cs = v.getUint32(16 + 12 * c, true), ds = v.getUint32(20 + 12 * c, true);
      parts.push([...changed].some(i => i >= o && i < o + ds) ? lz4(body.subarray(o, o + ds)) : d.subarray(pos, pos + cs));
      pos += cs; o += ds;
    }
    const out = new Uint8Array(header + parts.reduce((n, p) => n + p.length, 0) + d.length - pos), w = new DataView(out.buffer);
    out.set(d.subarray(0, header));
    let q = header;
    parts.forEach((p, c) => { out.set(p, q); q += p.length; w.setUint32(16 + 12 * c, p.length, true); if (w.getUint32(24 + 12 * c, true)) w.setUint32(24 + 12 * c, q, true); });
    out.set(d.subarray(pos), q);
    return out;
  }
  function lz4(s) {
    const out = new Uint8Array(s.length + Math.ceil(s.length / 255) + 16), seen = new Int32Array(65536).fill(-1), v = new DataView(s.buffer, s.byteOffset, s.byteLength);
    let o = 0, from = 0, i = 0;
    const more = n => { for (; n >= 255; n -= 255) out[o++] = 255; out[o++] = n; };
    const emit = (end, off, len) => {  // literals from..end, then a match
      const lit = end - from, m = len - 4;
      out[o++] = Math.min(lit, 15) << 4 | (len ? Math.min(m, 15) : 0);
      if (lit >= 15) more(lit - 15);
      out.set(s.subarray(from, end), o); o += lit;
      if (len) { out[o++] = off & 255; out[o++] = off >> 8; if (m >= 15) more(m - 15); }
    };
    while (i < s.length - 12) {  // the format wants the last match to start 12 bytes before the end, and 5 literals after it
      const x = v.getUint32(i, true), h = Math.imul(x, 2654435761) >>> 16, p = seen[h];
      seen[h] = i;
      if (p < 0 || i - p > 65535 || v.getUint32(p, true) !== x) { i++; continue; }
      let len = 4;
      while (i + len < s.length - 5 && s[p + len] === s[i + len]) len++;
      emit(i, i - p, len); i += len; from = i;
    }
    emit(s.length, 0, 0);
    return out.subarray(0, o);
  }

  // The game lists saves by the date in the file name: Kind_<playthrough>_<date>_<time>.sav, as packed hex numbers.
  function fileName(old, now = new Date()) {
    const id = (/_([0-9a-f]+)_[0-9a-f]+_[0-9a-f]+/i.exec(old) || [])[1] || '1';
    const day = now.getFullYear() * 2 ** 20 + (now.getMonth() << 15) + (now.getDate() - 1 << 10);
    const time = now.getHours() * 2 ** 22 + (now.getMinutes() << 16) + (now.getSeconds() << 10) + now.getMilliseconds();
    return `ManualSave_${id}_${day.toString(16)}_${time.toString(16)}.sav`;
  }

  const api = { cardItems, inspect, fix, fileName };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SaveFix = api;
})(typeof window !== 'undefined' ? window : globalThis);
