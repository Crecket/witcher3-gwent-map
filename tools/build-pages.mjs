// Builds My collection, the stats page and the opponents' decks (public/collection.html, stats.html, players.html) from src/pages/ and data/.
// Unlike the guide pages these need scripts: My collection reads a save in the browser, the stats page asks the Worker for /api/stats.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readData, loadPlayers, loadSpots } from './spot-needs.mjs';
import { cardText, cardTexts } from './card-abilities.mjs';
import { statistics } from './statistics.mjs';
import { speculation } from './speculation.mjs';
import share from '../src/share.js';

const here = join(dirname(fileURLToPath(import.meta.url)), '..'), SITE = 'https://gwentm.app';
const rd = (f) => readFileSync(join(here, f), 'utf8').replace(/\r\n?/g, '\n');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt()};`);
const json = (x) => JSON.stringify(x).replaceAll('<', '\\u003c'), js = (s) => s.replaceAll('</script', '<\\/script');
const MENU = [
  ['', 'Map', '<path d="M2 4.5L7.3 2.5l5.4 2L18 2.5v13l-5.3 2-5.4-2L2 17.5zM7.3 2.5v13M12.7 4.5v13"/>'],
  ['collection', 'My collection', '<rect x="7.2" y="3" width="8.6" height="13" rx="1.4" transform="rotate(9 11.5 9.5)"/><path d="M6.3 4.9L3.6 5.8a1.3 1.3 0 0 0-.8 1.7l3.1 8.9a1.3 1.3 0 0 0 1.7.8"/>'],
  ['stats', 'Stats', '<path d="M2.5 17.5h15M5 14.5v-4M10 14.5v-11M15 14.5V7.5"/>'],
  ['players', 'Opponents', '<path d="M3 3l10.5 10.5M17 3L6.5 13.5M11 16l5-5M9 16l-5-5M14 14l3 3M6 14l-3 3"/>'],
];
// The menu of the four pages: under the title on the map, on top of the other three, and a bar along the bottom of a phone (class pages).
export const menu = (at) => MENU.map(([p, n, icon]) => `<a href="/${p}"${p === at ? ' aria-current="page"' : ''}><svg viewBox="0 0 20 20" aria-hidden="true">${icon}</svg><span>${n}</span></a>`).join('');
export const PAGES = {
  collection: ['My Gwent collection: Witcher 3 decks and cards from your save', 'Open your Witcher 3 save to see your Gwent decks as a picture, your cards over time, your wins on the map and who gave you each random card.'],
  stats: ['Witcher 3 Gwent stats: rarest and most played cards', 'How many Witcher 3 players have each Gwent card, which cards and leaders they put in their decks, and which faction they play most.'],
  players: ['Witcher 3 Gwent opponents: every deck on easy, normal and hard', "The Gwent deck of every opponent in The Witcher 3 and its expansions, from innkeepers to the Baron, with each card and the deck's strength."],
};

// what the map needs to open an opponent's deck: the decks, their cards, the styles, and what expansion bonus cards do
export function deckData(art) {
  const opp = readData('opponents.json'), used = new Set(Object.values(opp.decks).flatMap((d) => [...d.more, ...Object.values(d.lv).flatMap((x) => [x.l, ...x.c])])), all = share.catalog(readData('cards.json')).cards, card = cardMaker(art);
  return { opp, decks: opp.decks, cards: Object.fromEntries([...used].sort((a, b) => a - b).map((k) => [k, { ...card(all[k]), ...(all[k].dlc === 'bonus' && { t: cardText(all[k]) }) }])),
    css: ':host{all:initial;font:15px/1.5 system-ui,sans-serif;color:var(--text)}' + rd('src/pages/ui.css').replace(':root{', ':host{') + rd('src/pages/deck.css') };
}

// n name, f faction, l leader, b not to be collected, d expansion, p strength, s special, h hero, a picture
function cardMaker(art) {
  const values = readData('card-values.json');
  return (c) => { const [p, s, h] = values[c.index] ?? [0, 0, 0]; return { n: share.cardName(c), f: c.faction, l: c.leader ? 1 : 0, b: c.dlc === 'bonus' ? 1 : 0, d: c.dlc && c.dlc !== 'bonus' ? c.dlc : '', p, s, h, a: art(c.name) }; };
}

export function buildPages(art) {
  const list = readData('cards.json'), { cards: first, byIndex } = share.catalog(list), card = cardMaker(art), spots = loadSpots(), players = loadPlayers();
  const cards = Object.fromEntries(Object.entries(first).map(([k, c]) => [k, card(c)]));
  const spot = (id) => spots.find((s) => s.id === id), nice = (s) => s.t.replace(/ \((buy|HoS)\)/g, ''), place = (s) => s.place.replace(/ \((approximate|not on the map)\)/, '');

  // --- opponents ---
  const opp = readData('opponents.json'), people = [];
  const add = (p) => people.push({ ...p, x: (p.id && spot(p.id)?.dlc) || (p.m === 't' ? 'Blood and Wine' : '') });
  for (const s of spots) if (opp.spots[s.id]) add({ n: nice(s), w: place(s), d: opp.spots[s.id], main: 1, m: s.m ?? '', own: s.cards.map((c) => byIndex[list.find((x) => x.name === c.replace(/^\(buy\) /, ''))?.index]).filter((x) => x != null), id: s.m ? s.id : '' });
  for (const p of players) {
    const d = opp.players[p.t.join(',')], s = p.spot && spot(p.spot), n = p.n ?? nice(s);
    if (d && !p.absent) add({ n, w: s ? place(s) : { v: 'Velen / Novigrad', s: 'Skellige', t: 'Toussaint', w: 'White Orchard' }[p.m] ?? '', d: [d], main: 0, m: p.m ?? s?.m ?? '', f: p.facts, id: s?.m ? s.id : '', r: p.icon ?? n });
  }

  // --- what My collection needs to read a save (src/my-save.js) ---
  const { pool } = readData('guide.json'), all = Object.fromEntries(list.map((c) => [c.index, card(c)])), items = {}, bag = {}, who = {};
  for (const [i, k] of Object.entries(byIndex)) all[i] ??= { ...all[k] };  // extra copies under a number of their own
  for (const c of list) { bag[c.item ?? c.key] = c.index; if (pool[c.name]) items[c.item ?? c.key] = c.index; }
  const px = (m, [a, b]) => (m === 'v' || m === 't' ? [b, -a] : [(b + 180) / 360 * 256, 128 - Math.log(Math.tan(Math.PI / 4 + a * Math.PI / 360)) / (2 * Math.PI) * 256]);
  for (const p of players) {
    const s = spot(p.spot), at = p.c ? p : s, w = who[p.facts[0]] ??= { n: [], o: 0, at: [] };  // n names, o an ordinary player, at places on the map
    w.n.push(p.n ?? `${nice(s)}, ${s.place}`);
    if (at?.c) w.at.push([at.m, ...px(at.m, at.c)]);
    if (!p.spot || p.random) w.o = 1;
  }

  const fill = {
    'UICSS': rd('src/pages/ui.css'), 'DECKCSS': rd('src/pages/deck.css'), 'UIJS': js(rd('src/pages/deck.js') + rd('src/pages/ui.js').replace('/*TEXTS*/{}', () => json(cardTexts()))), 'SHAREUI': js(rd('src/pages/share-ui.js')), 'SHARE': js(rd('src/share.js')),
    'SAVEJS': js(['gwent-save', 'save-fix', 'my-save'].map((n) => rd(`src/${n}.js`)).join('\n;')), 'ICONS': rd('src/icons.js').match(/  var dark = [\s\S]*?\n  \}\n/)[0],
    'CARDS': json(cards), 'PEOPLE': json(people), 'DECKS': json(opp.decks), 'DATA': json({ cards: all, items, who, bag }), 'LIST': json(list.map(({ index, name, faction, leader, dlc }) => ({ index, name, faction, leader, dlc }))),
  };
  for (const [path, [title, description]] of Object.entries(PAGES)) {
    const head = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#14110d">
<link rel="canonical" href="${SITE}/${path}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="gwentm.app">
<meta property="og:url" content="${SITE}/${path}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:image" content="${SITE}/icons/social-2.jpg">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/icons/favicon.svg" type="image/svg+xml">`;
    const nav = `<nav class="nav" aria-label="Pages">${menu(path)}</nav>`;
    const foot = `<footer class="foot">${path === 'collection' ? 'Map tiles: <a href="https://witcher3map.com" rel="noopener">witcher3map.com</a>, CC BY-NC-SA. ' : ''}Card pictures: <a href="https://witcher.fandom.com" rel="noopener">The Witcher Wiki</a>. An unofficial fan project, not affiliated with CD PROJEKT RED.</footer>`;
    const html = rd(`src/pages/${path}.html`).replace('<!--HEAD-->', () => `${head}\n${speculation}${statistics}`.trimEnd()).replace('<!--NAV-->', () => nav).replace('<!--FOOT-->', () => foot)
      .replace(/\/\*([A-Z]+)\*\/(null)?/g, (m, k) => { if (!(k in fill)) throw new Error(`src/pages/${path}.html: nothing for ${m}`); return fill[k]; });
    writeFileSync(join(here, 'public', path + '.html'), html.trimEnd() + '\n', 'utf8');
  }
  return Object.keys(PAGES);
}
