// What a visitor who shares their gwent stats sends: one row for a playthrough, made in the browser from the save. No file name, save file or text of any kind.
// The Worker checks every row again (src/stats-api.mjs). Also runs in Node, for the tests and the test data.
(function (root) {
  const Save = typeof module !== 'undefined' && module.exports ? require('./gwent-save.js') : root.GwentSave;
  const FACTIONS = ['Monsters', 'Nilfgaard', 'Northern Realms', "Scoia'tael", 'Skellige'];  // in the save's order
  const QUESTS = { velen: 'Gwent: Velen Players', novigrad: 'Gwent: Big City Players', stakes: 'High Stakes', skellige: 'Gwent: Skellige Style', pals: 'Gwent: Old Pals', all: "Collect 'Em All" };
  // the extra copies the mod Brothers In Arms adds are the same cards under another number
  const SAME = { 161: 'Blue Stripes Commando', 162: 'Blue Stripes Commando', 171: 'Siege Tower' };
  const cardName = (c) => c.name.replace(/_/g, ' ');
  const tenth = (seconds) => Math.round(seconds / 360) / 10;

  // One number for a card that has several in the game: { byIndex: index -> number, cards: number -> card }
  function catalog(list) {
    const first = {}, byIndex = {}, cards = {};
    for (const c of list) { const k = first[cardName(c)] ??= c.index; byIndex[c.index] = k; if (k === c.index) cards[k] = c; }
    for (const [i, n] of Object.entries(SAME)) byIndex[i] ??= first[n];
    return { byIndex, cards };
  }

  // [the game's own ID of this playthrough or null, the play time of an early event in a save without one or null, play time in seconds]
  function identity(body) {
    const { list } = Save.names(body), v = new DataView(body.buffer, body.byteOffset, body.byteLength), k = list.indexOf('playthroughId');
    let id = null;
    for (let q = 0; k > 0 && q < 4000; q++) if (body[q] === 86 && body[q + 1] === 76 && v.getUint16(q + 2, true) === k) { id = text(body, q + 7, body[q + 6] & 63); break; }
    if (!/^[0-9a-f]{16}$/i.test(id ?? '')) id = null;
    // facts: [length][name][u16 0][u16 count] then [i16 value][f32 play time][f32 expiry], all in the block after BS facts
    let i = 0, early = null, played = 0;
    const f = list.indexOf('facts');
    while (i < body.length - 4 && !(body[i] === 66 && body[i + 1] === 83 && v.getUint16(i + 2, true) === f)) i++;
    for (const end = Math.min(body.length - 16, i + 3e6); i < end; i++) {
      const m = body[i] & 192;
      if (m !== 128 && m !== 192) continue;
      const h = m === 128 ? 1 : 2, n = (body[i] & 63) | (h === 2 ? body[i + 1] << 6 : 0), q = i + h + n;
      if (n < 3 || n > 200 || q > end || v.getUint16(q, true) !== 0) continue;
      const count = v.getUint16(q + 2, true);
      if (!count || count > 5000 || q + 4 + count * 10 > end) continue;
      const name = text(body, i + h, n);
      if (!/^[\w .:'-]+$/.test(name)) continue;
      const times = [];
      let ok = true;
      for (let e = q + 4; ok && e < q + 4 + count * 10; e += 10) {
        const t = v.getFloat32(e + 2, true), expiry = v.getFloat32(e + 6, true);
        ok = t >= 0 && t < 3.6e7 && (expiry === -1 || expiry === -2 || expiry > 0);
        times.push(t);
      }
      if (!ok) continue;
      for (const t of times) if (t > played) played = t;
      if (name === 'q001_nightmare_ended') early = times[0];
      i = q + 3 + count * 10;
    }
    return { id, early, played };
  }
  const text = (b, at, n) => { let s = ''; for (let i = 0; i < n; i++) s += String.fromCharCode(b[at + i]); return s; };

  // The ID leaves the browser only as a hash; the Worker hashes it once more with its own secret.
  async function hashedId({ id, early }) {
    const s = id ? `id:${id.toLowerCase()}` : early > 0 ? `early:${early}` : null;
    if (!s) return null;
    return [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`gwentm:${s}`)))].map((x) => x.toString(16).padStart(2, '0')).join('');
  }

  // save: { own, decks: [{ leader, cards }], selected (0-4 or -1), log (seconds), beaten, won, quests: { key: seconds }, played }
  function row(save, { byIndex }) {
    const own = {};
    for (const [i, n] of Object.entries(save.own)) if (i in byIndex) own[byIndex[i]] = Math.min(20, (own[byIndex[i]] || 0) + n);
    const decks = FACTIONS.map((_, k) => {
      const d = save.decks[k];
      return d?.cards.length ? { l: byIndex[d.leader], c: d.cards.filter((i) => i in byIndex).map((i) => byIndex[i]).sort((a, b) => a - b) } : null;
    });
    let best = 0;
    for (let i = 0, j = 0; i < save.log.length; i++) { while (save.log[i] - save.log[j] > 3600) j++; best = Math.max(best, i - j + 1); }
    return { hours: tenth(save.played), own, decks, main: decks[save.selected] ? save.selected : -1, beaten: save.beaten, random: save.won, best,
      quests: Object.fromEntries(Object.keys(QUESTS).filter((q) => save.quests[q] > 0).map((q) => [q, tenth(save.quests[q])])) };
  }

  const api = { FACTIONS, QUESTS, cardName, catalog, identity, hashedId, row };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GwentShare = api;
})(typeof window !== 'undefined' ? window : globalThis);
