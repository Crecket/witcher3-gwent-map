// Shared gwent stats, in the D1 database bound as STATS (tables in src/stats.sql):
//   PUT /api/share     { id, row }  adds or updates one playthrough (the row: src/share.js)
//   DELETE /api/share  { id }       removes it
//   GET /api/stats                  the finished statistics, worked out again at most once per STATS_AGE seconds
// STATS_KEY is a secret: IDs are stored only as a hash made with it. The visitor's address is used for the upload limit and never stored.
import catalogList from '../data/cards.json' with { type: 'json' };
import share from './share.js';

const { FACTIONS, QUESTS, catalog } = share, { cards: CARDS } = catalog(catalogList);
const COUNTED = Object.keys(CARDS).filter((k) => CARDS[k].dlc !== 'bonus'), QUEST_CARDS = COUNTED.filter((k) => CARDS[k].collect);
const MAX_BYTES = 12000, PAGE = 500;
const MAX_NEW = 1000, MAX_ROWS = 50000;  // new playthroughs per day from everyone together, and in the whole table: one count reads every row
const V = 2;  // raise it when the shape of the result changes: a stored result of another version is counted again at once
const json = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers } });
const whole = (n, max) => Number.isInteger(n) && n >= 0 && n <= max;
const hours = (n) => typeof n === 'number' && n >= 0 && n <= 5000;

// The checked row with nothing else in it, or null when no save could give it. Totals are counted here, not taken from the visitor.
export function clean(r) {
  if (!r || typeof r !== 'object' || !hours(r.hours) || !r.own || typeof r.own !== 'object' || !Array.isArray(r.decks) || r.decks.length !== FACTIONS.length) return null;
  const own = {};
  for (const [k, n] of Object.entries(r.own)) { if (!Object.hasOwn(CARDS, k) || !whole(n, 20) || !n) return null; own[k] = n; }
  const decks = [];
  for (const [f, d] of r.decks.entries()) {
    if (d === null) { decks.push(null); continue; }
    if (!d || !Number.isInteger(d.l) || !Array.isArray(d.c) || !d.c.length || d.c.length > 150 || !CARDS[d.l]?.leader || CARDS[d.l].faction !== FACTIONS[f] || !own[d.l]) return null;
    const used = {};
    for (const k of d.c) {
      if (!Number.isInteger(k) || !Object.hasOwn(CARDS, k) || CARDS[k].leader || !['Neutral', FACTIONS[f]].includes(CARDS[k].faction)) return null;
      if ((used[k] = (used[k] || 0) + 1) > (own[k] || 0)) return null;  // a deck can't hold more copies than the player has
    }
    decks.push({ l: d.l, c: [...d.c].sort((a, b) => a - b) });
  }
  const total = Object.values(own).reduce((a, b) => a + b, 0), quests = {};
  if (!total || !whole(r.beaten, 200) || !whole(r.random, 200) || !whole(r.best, total * 2 + 50)) return null;
  for (const [q, h] of Object.entries(r.quests ?? {})) { if (!Object.hasOwn(QUESTS, q) || !hours(h)) return null; quests[q] = h; }
  return { hours: Math.round(r.hours * 10) / 10, cards: total, different: COUNTED.filter((k) => own[k]).length, collected: QUEST_CARDS.filter((k) => own[k]).length,
    main: whole(r.main, 4) && decks[r.main] ? r.main : -1, beaten: r.beaten, random: r.random, best: r.best, quests, decks, own };
}

const median = (l) => l.length ? [...l].sort((a, b) => a - b)[l.length >> 1] : null;
const add = (o, k) => { o[k] = (o[k] || 0) + 1; };

export function counter() {
  const own = {}, copies = {}, played = {}, chance = {}, hoursL = [], cardsL = [], diffL = [], beatenL = [], questL = {}, bins = Array(19).fill(0);
  const factions = FACTIONS.map(() => ({ n: 0, main: 0, leaders: {}, cards: {}, size: 0 }));
  let n = 0, best = 0, complete = 0, full = 0;
  return {
    add(r) {
      n++; hoursL.push(r.hours); cardsL.push(r.cards); diffL.push(r.different); beatenL.push(r.beaten);
      best = Math.max(best, r.best); bins[Math.min(18, Math.floor(r.different / 10))]++;
      if (r.collected === QUEST_CARDS.length) complete++;
      if (r.different === COUNTED.length) full++;
      for (const [k, x] of Object.entries(r.own)) { add(own, k); copies[k] = (copies[k] || 0) + x; }
      const inDeck = new Set(r.decks.flatMap((d) => d ? d.c : []));
      for (const k of inDeck) add(played, k);
      // someone counts as leaving a card out only when they have a deck that could hold it
      for (const k of Object.keys(r.own)) if (r.decks.some((d, f) => d && ['Neutral', FACTIONS[f]].includes(CARDS[k].faction))) add(chance, k);
      r.decks.forEach((d, f) => { if (!d) return; const F = factions[f]; F.n++; F.size += d.c.length; add(F.leaders, d.l); for (const k of new Set(d.c)) add(F.cards, k); });
      if (r.main >= 0) factions[r.main].main++;
      for (const [q, h] of Object.entries(r.quests)) (questL[q] ??= []).push(h);
    },
    result() {
      if (!n) return { v: V, n };
      return { v: V, n, hours: median(hoursL), totalHours: Math.round(hoursL.reduce((a, b) => a + b, 0)), cards: median(cardsL), totalCards: cardsL.reduce((a, b) => a + b, 0), different: median(diffL), of: COUNTED.length, collect: QUEST_CARDS.length,
        beaten: median(beatenL), best, complete, full, bins, own, copies, played, chance,
        quests: Object.fromEntries(Object.entries(questL).map(([q, l]) => [q, { n: l.length, h: median(l) }])),
        factions: factions.map((F) => ({ ...F, size: F.n ? Math.round(F.size / F.n) : 0 })) };
    },
  };
}

async function count(db) {
  const c = counter();
  for (let last = '';;) {
    const { results } = await db.prepare('SELECT id, data FROM shares WHERE id > ? ORDER BY id LIMIT ?').bind(last, PAGE).all();
    for (const r of results) try { c.add(JSON.parse(r.data)); } catch (e) { console.error('row skipped', e); }  // one bad row never stops the statistics
    if (results.length < PAGE) return c.result();
    last = results.at(-1).id;
  }
}

async function stats(env) {
  const age = Number(env.STATS_AGE ?? 3600), now = Math.floor(Date.now() / 1000), db = env.STATS;
  const none = JSON.stringify({ v: V, n: 0 });
  // whoever moves the clock forward does the counting; everyone else gets the last result meanwhile. A result of another version is emptied in
  // the same step, so that it too is counted by one request only
  const { meta } = await db.prepare('UPDATE stats SET at = ?1, data = CASE WHEN data LIKE ?3 THEN data ELSE ?4 END WHERE one = 1 AND (at <= ?2 OR data NOT LIKE ?3)').bind(now, now - age, `{"v":${V},%`, none).run();
  if (meta.changes) try {
    const data = JSON.stringify(await count(db));
    await db.prepare('UPDATE stats SET data = ? WHERE one = 1').bind(data).run();
    return data;
  } catch (e) {  // the last result stays, and the next try is in five minutes
    console.error('count failed', e);
    await db.prepare('UPDATE stats SET at = ? WHERE one = 1').bind(now - age + 300).run();
  }
  return (await db.prepare('SELECT data FROM stats WHERE one = 1').first())?.data || none;
}

// Takes one of today's places for a new playthrough; false when the day or the table is full.
async function room(db, day) {
  const { meta } = await db.prepare(`INSERT INTO added (day, n) SELECT ?1, 1 FROM stats WHERE one = 1 AND (NOT json_valid(data) OR coalesce(json_extract(data, '$.n'), 0) < ?2)
    ON CONFLICT (day) DO UPDATE SET n = n + 1 WHERE n < ?3`).bind(day, MAX_ROWS, MAX_NEW).run();
  return meta.changes > 0;
}

// Who the upload limit counts as one visitor: an IPv4 address, or the /64 network of an IPv6 address, since one connection has all of its addresses.
export function network(ip) {
  if (!ip.includes(':')) return ip;
  const [head, tail] = ip.split('::').map((x) => x ? x.split(':') : []), zeros = tail ? Array(Math.max(0, 8 - head.length - tail.length)).fill('0') : [];
  return [...head, ...zeros, ...(tail ?? [])].slice(0, 4).map((x) => parseInt(x, 16).toString(16)).join(':') + '::/64';
}

// The body as text, or null as soon as it is larger than MAX_BYTES: Content-Length can be missing.
async function bodyText(request) {
  if (!request.body) return '';
  const reader = request.body.getReader(), decoder = new TextDecoder();
  let text = '', size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    if ((size += value.length) > MAX_BYTES) { reader.cancel().catch(() => {}); return null; }
    text += decoder.decode(value, { stream: true });
  }
}

async function secretId(id, key) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return [...new Uint8Array(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(id)))].slice(0, 16).map((x) => x.toString(16).padStart(2, '0')).join('');
}

export async function api(request, env) {
  const { pathname } = new URL(request.url), method = request.method;
  if (!env.STATS || !env.STATS_KEY) return json({ error: 'off' }, 503);
  if (pathname === '/api/stats') return method === 'GET' ? new Response(await stats(env), { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' } }) : json({ error: 'method' }, 405, { Allow: 'GET' });
  if (pathname !== '/api/share') return json({ error: 'not found' }, 404);
  if (method !== 'PUT' && method !== 'DELETE') return json({ error: 'method' }, 405, { Allow: 'PUT, DELETE' });
  if (!/^application\/json\b/.test(request.headers.get('Content-Type') ?? '')) return json({ error: 'type' }, 415);  // another site can't send this without asking first
  if (Number(request.headers.get('Content-Length') ?? 0) > MAX_BYTES) return json({ error: 'too large' }, 413);
  if (env.UPLOADS && !(await env.UPLOADS.limit({ key: network(request.headers.get('CF-Connecting-IP') ?? 'local') })).success) return json({ error: 'too many' }, 429);
  const body = await bodyText(request);
  if (body === null) return json({ error: 'too large' }, 413);
  let sent;
  try { sent = JSON.parse(body); } catch { return json({ error: 'json' }, 400); }
  if (typeof sent?.id !== 'string' || !/^[0-9a-f]{64}$/.test(sent.id)) return json({ error: 'id' }, 400);
  const id = await secretId(sent.id, env.STATS_KEY);
  if (method === 'DELETE') { await env.STATS.prepare('DELETE FROM shares WHERE id = ?').bind(id).run(); return json({ ok: true }); }
  const row = clean(sent.row);
  if (!row) return json({ error: 'row' }, 400);
  const day = new Date().toISOString().slice(0, 10);
  if (!await env.STATS.prepare('SELECT 1 FROM shares WHERE id = ?').bind(id).first() && !await room(env.STATS, day)) return json({ error: 'full' }, 429);
  // an older save never replaces a newer one, and the same data is not written again
  const { meta } = await env.STATS.prepare(`INSERT INTO shares (id, day, hours, cards, data) VALUES (?1, ?2, ?3, ?4, ?5)
    ON CONFLICT (id) DO UPDATE SET day = ?2, hours = ?3, cards = ?4, data = ?5 WHERE excluded.hours >= shares.hours AND excluded.data <> shares.data`)
    .bind(id, day, row.hours, row.cards, JSON.stringify(row)).run();
  return json({ ok: true, changed: meta.changes > 0 });
}
