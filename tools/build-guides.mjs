// The guide pages: plain HTML that works without scripts, so search engines can read all of it. Called by build.mjs.
// Texts come from data/guide.json and the data the map uses. Unmodded base game only: no mods, no expansions.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { menu } from './build-pages.mjs';
import { cardFile } from './card-files.mjs';
import { mapPicture, nearSignpost } from './guide-places.mjs';
import { loadPlayers, loadSpots, readData } from './spot-needs.mjs';

const here = join(dirname(fileURLToPath(import.meta.url)), '..'), pub = join(here, 'public');
export const SITE = 'https://gwentm.app';
const guide = readData('guide.json'), wiki = readData('wiki.json'), starter = readData('starter-cards.json'), rules = readData('missables.json');
const spots = loadSpots().filter((s) => !s.dlc), spotOf = Object.fromEntries(spots.map((s) => [s.id, s]));
const seen = new Map(); for (const c of readData('cards.json')) if (!c.dlc && !seen.has(c.name)) seen.set(c.name, c);
const all = [...seen.values()], cardOf = Object.fromEntries(all.map((c) => [c.name, c]));
const COLOR = { Monsters: '#e8604c', Nilfgaard: '#e6bf4d', 'Northern Realms': '#6db1f5', "Scoia'tael": '#8ed06f', Neutral: '#d8cbb5' };
const FACTIONS = ['Neutral', 'Northern Realms', 'Nilfgaard', "Scoia'tael", 'Monsters'];

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const bare = (c) => c.replace(/^\(buy\) /, '');
const title = (s) => s.t.replace(/ \(buy\)$/, '');
const place = (s) => s.place.replace(/ \((approximate|not on the map)\)/, '');
const has = (s, name) => s.cards.some((c) => bare(c) === name);
// the place with its region, when the place alone doesn't tell
const region = (s) => place(s) + (s.m === 's' && !/Skellig/.test(s.place) ? ', Skellige' : /^(Midcopse|Oreton|Benek|Inn at the Crossroads|Crow's Perch)$/.test(place(s)) ? ', Velen' : '');
const placesOf = (name) => (guide.cards[name]?.spots?.map((id) => spotOf[id])) ?? spots.filter((s) => has(s, name));
const slug = (name) => cardFile(name).slice('cards/'.length, -'.webp'.length);
// sentences about the expansions stay on the map
const base = (t) => (t ?? '').split(/(?<=[.!?]) /).filter((x) => !/Hearts of Stone|Blood and Wine|Toussaint|circus/i.test(x)).join(' ');

// quest names in a text become wiki links, each once
const wikiUrl = (k) => 'https://witcher.fandom.com/wiki/' + encodeURIComponent(wiki[k].replace(/ /g, '_')).replace(/%2F/g, '/');
const TERMS = Object.keys(wiki).filter((k) => !k.startsWith('card:') && k.length > 5).sort((a, b) => b.length - a.length);
export function link(text) {
  let out = esc(text);
  const held = [];
  for (const k of TERMS) {
    const i = out.indexOf(esc(k));
    if (i < 0 || /[\w']/.test(out[i + esc(k).length] ?? '')) continue;
    held.push(`<a href="${wikiUrl(k)}" rel="noopener">${esc(k)}</a>`);
    out = `${out.slice(0, i)}\u0001${held.length - 1}\u0002${out.slice(i + esc(k).length)}`;
  }
  return out.replace(/\u0001(\d+)\u0002/g, (_, i) => held[i]);
}

// the map opens at a place of spots.json, or at an ordinary player's position (openLinked in template.html)
const mapLink = (id, text = 'Show on the map') => `<a href="/?place=${id}">${text}</a>`;
const cardLink = (name) => guide.cards[name] ? `<a href="/card/${slug(name)}">${esc(name)}</a>` : esc(name);
const lost = (id) => !!rules[id]?.lost?.length;
// a card is only gone for good when each of its places can be lost, and it isn't a random card
const canLose = (name) => !guide.pool[name] && !starter[name] && placesOf(name).length > 0 && placesOf(name).every((s) => lost(s.id));
const missable = (name) => !guide.pool[name] && !starter[name] && placesOf(name).length > 0 && placesOf(name).every((s) => s.missable && s.id !== 'wo-elsa');  // Bram keeps selling Elsa's
const tag = (name) => canLose(name) ? ' <span class="tag lost">Can be lost for good</span>' : missable(name) && !placesOf(name).some((s) => rules[s.id]?.moved?.length) ? ' <span class="tag missable">Missable</span>' : '';

function how(s, name) {
  const own = guide.how[`${s.id}|${name}`] ?? guide.how[s.id];
  if (own) return own;
  const buys = s.kind === 'shop' || s.cards.includes(`(buy) ${name}`);
  return `${buys ? 'Buy it from' : 'Beat'} ${/^(Merchant|Innkeep|Quartermaster|Boatwright|Old Sage|Scoia'tael merchant|Bloody Baron|Nilfgaardian nobleman)$/.test(title(s)) ? 'the ' + title(s).replace(/^(Merchant|Innkeep|Quartermaster)$/, (x) => x.toLowerCase()) : title(s)}${buys ? '' : ' at gwent'}`;
}

export function buildGuides(art, others = []) {
  const pages = [];  // [path, html]
  const pic = (name, lazy = true) => `<img src="/${art(name)}" width="200" height="377"${lazy ? ' loading="lazy"' : ''} alt="${esc(name)} gwent card">`;
  const MAIN = [['gwent-cards', 'All cards'], ['missable-gwent-cards', 'Missable cards'], ['collect-em-all', "Collect 'Em All"], ['gwent-players', 'Gwent players']];
  function page(path, t, description, h1, body, { image = '/icons/social-2.jpg', crumbs = [], found = true, color = '', fan = [] } = {}) {
    const url = `${SITE}/${path}`, trail = [['', 'Gwent card map'], ...crumbs, [path, h1]];
    const ld = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: trail.map(([p, name], i) => ({ '@type': 'ListItem', position: i + 1, name, item: `${SITE}/${p}` })) };
    pages.push([path, `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${esc(t)}</title>
<meta name="description" content="${esc(description)}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#16130f">
${found ? `<link rel="canonical" href="${url}">` : '<meta name="robots" content="noindex">'}
<meta property="og:type" content="article">
<meta property="og:site_name" content="gwentm.app">
<meta property="og:url" content="${url}">
<meta property="og:title" content="${esc(t)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:image" content="${SITE}${esc(image)}">
<meta name="twitter:card" content="${image.includes('/icons/') ? 'summary_large_image' : 'summary'}">
<script type="application/ld+json">${JSON.stringify(ld).replaceAll('<', '\\u003c')}</script>
<link rel="icon" href="/icons/favicon.svg" type="image/svg+xml">
<style>${css}</style>
</head>
<body>
<nav class="nav" aria-label="Pages">${menu(null)}</nav>
<nav class="guides" aria-label="Guides">${MAIN.map(([p, n]) => `<a href="/${p}"${p === path ? ' aria-current="page"' : ''}>${esc(n)}</a>`).join('')}</nav>
<main${color ? ` style="--c:${color}"` : ''}>
${crumbs.length ? `<div class="crumbs">${crumbs.map(([p, n]) => `<a href="/${p}">${esc(n)}</a>`).join(' › ')}</div>\n` : ''}${fan.length ? `<div class="hero"><div><h1>${esc(h1)}</h1>
${body.replace('<!--/hero-->', () => `</div><div class="fan" aria-hidden="true">${fan.map((n, i) => `<img src="/${art(n)}" width="200" height="377" alt="" style="--i:${i - (fan.length - 1) / 2}">`).join('')}</div></div>`)}` : `<h1>${esc(h1)}</h1>
${body}`}
</main>
<footer class="foot">Map tiles and markers: <a href="https://witcher3map.com" rel="noopener">witcher3map.com</a>, CC BY-NC-SA. Card pictures: <a href="https://witcher.fandom.com" rel="noopener">The Witcher Wiki</a>. An unofficial fan project, not affiliated with CD PROJEKT RED.</footer>
</body>
</html>
`]);
  }
  const css = ['pages/ui.css', 'guide.css'].map((f) => readFileSync(join(here, 'src', f), 'utf8').replace(/\r\n?/g, '\n').trim()).join('\n');
  const hand = (names) => `<div class="hand">${names.map((n) => pic(n)).join('')}</div>`;
  const won = (id) => spotOf[id].cards.filter((c) => !c.startsWith('(buy) ')).map(bare);
  const collect = all.filter((c) => c.collect), players = randomPlayers();
  const goneCards = all.filter((c) => canLose(c.name));

  // --- one page per hero and leader ---
  const special = Object.keys(guide.cards);
  const needsOf = (s, name) => (s.needs ?? []).filter((n) => !(n.region && s.m === 'v') && !(n.for && !n.for.includes(name))).map((n) => n.for ? n.t.replace(/^[^:]+: /, '') : n.t);
  for (const name of special) {
    const c = cardOf[name], g = guide.cards[name], src = placesOf(name), pool = !src.length;
    const chain = guide.chains.find((x) => x.reward === name) ?? guide.chains.find((x) => src.some((s) => x.spots.includes(s.id)) && !g.lead.includes('A Dangerous Game'));
    const main = src[0], needs = [...new Set(src.flatMap((s) => needsOf(s, name)))], facts = [];
    facts.push(['Deck', c.faction], ['Type', c.leader ? 'Leader' : c.spy ? 'Hero, spy' : 'Hero']);
    if (c.hero) facts.push(['Strength', c.power], ['Row', c.rows.join(' or ')]);
    if (ABILITY[c.effect]) facts.push(['Ability', ABILITY[c.effect]]);
    if (main) facts.push(['Where', region(main)]);
    if (main?.m) facts.push([/approximate/.test(main.place) ? 'Position, roughly' : 'Exact spot', (main.id === 'v-lambert' ? 'The Nowhere Inn: ' : '') + nearSignpost(main)]);
    facts.push(["Collect 'Em All", 'Counts']);
    let b = `<div class="card">${pic(name, false)}<div><p class="lead">${link(g.lead)}${tag(name)}</p><dl>${facts.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl></div></div>`;
    if (main?.m) b += `\n<h2>Location</h2>\n<a class="map" href="/?place=${main.id}" aria-label="Open ${esc(place(main))} on the interactive map">${mapPicture(main)}</a>\n<a class="go" href="/?place=${main.id}">Open on the interactive map</a>`;
    if (pool) b += `\n<h2>How to get a random card</h2>\n<p>Each ordinary player gives one random card the first time you beat them, and nothing but crafting items after that. There are ${POOL} random cards and more players than cards, so keep beating new players until you have it.</p>\n<p><a class="go" href="/gwent-players">See all gwent players</a></p>`;
    if (needs.length) b += `\n<h2>Before you can get it</h2>\n<ul>${needs.map((n) => `<li>${link(n)}</li>`).join('')}</ul>`;
    const tips = g.tips ?? [];
    if (tips.length) b += `\n<h2>Good to know</h2>\n<ul>${tips.map((x) => `<li>${link(x)}</li>`).join('')}</ul>`;
    if (main?.id === 'v-highstakes') b += `\n<h2>How the tournament works</h2>\n<p>${link(base(main.note).replace(/ Update the game.*$/, ''))} ${link(rules[main.id].until)}. You can't win these leaders anywhere else.</p>`;
    const r = main && main.missable && missable(name) && rules[main.id];
    if (r && main.id !== 'v-highstakes') b += `\n<h2>How long you have</h2>\n<p>${link(r.until)}.</p>` + (r.note ? `\n<h3>If you missed him</h3>\n<p>${link(base(r.note))}</p>` : '') + (r.gone ? `\n<h3>When the card is lost</h3>\n<p>${link(r.gone)}</p>` : '');
    for (const s of src) if (s.unsure && !(s.id === 'v-highstakes' && src.length > 1)) b += `\n<p class="unsure">⚠ Unconfirmed: ${link(s.unsure)}</p>`;
    if (chain) b += `\n<h2>All players in ${esc(chain.quest)}</h2>\n<div class="panel chain">${chainList(chain, name)}</div>`;
    const same = special.filter((x) => x !== name && cardOf[x].faction === c.faction);
    b += `\n<h2>More ${esc(c.faction)} heroes and leaders</h2>\n<ul class="grid">${same.map((x) => `<li><a href="/card/${slug(x)}">${pic(x)}${esc(x)}</a></li>`).join('')}</ul>`;
    b += `\n<p><a href="${wikiUrl(wiki['card:' + name] ? 'card:' + name : name)}" rel="noopener">${esc(name)} on the Witcher Wiki</a></p>`;
    page(`card/${slug(name)}`, `${name}: Witcher 3 Gwent card location`, g.lead.includes(name) ? g.lead : `How to get ${name}: ${g.lead[0].toLowerCase()}${g.lead.slice(1)}`, `${name} gwent card location`, b, { image: '/' + art(name), crumbs: [['gwent-cards', 'All cards']], color: COLOR[c.faction] });
  }
  function chainList(x, own) {
    return `<ol>${x.spots.map((id) => { const s = spotOf[id], won = s.cards.filter((c) => !c.startsWith('(buy) ') && bare(c) !== x.reward && !(id === 'v-zoltan' && c !== 'Eithné')); return `<li>${won.length ? pic(won[0]) : ''}<div>${mapLink(id, esc(title(s)))}, ${esc(place(s))} <span class="won">${won.map(cardLink).join(', ')}</span></div></li>`; }).join('')}</ol>` + (x.reward && x.reward !== own ? `\n<p>Finish the quest for ${cardLink(x.reward)}.</p>` : '');
  }

  // --- every card ---
  const rowFor = (c) => {
    const src = placesOf(c.name), out = src.map((s) => `<div>${link(how(s, c.name))}. ${esc(place(s).replace(/^./, (x) => x.toUpperCase()))}. ${s.m ? mapLink(s.id) : ''}</div>`);
    if (!c.collect) out.unshift(`<div>${esc(starter[c.name] ?? 'Comes with your first deck (Northern Realms)')}</div>`);
    if (guide.pool[c.name]) out.push(`<div>${out.length ? 'Also a random card' : 'Random card'} from <a href="/gwent-players">ordinary gwent players</a>${guide.pool[c.name] > 1 ? ` (${guide.pool[c.name]} copies)` : ''}</div>`);
    return `<tr id="${slug(c.name)}"><td class="pic">${pic(c.name)}</td><td>${cardLink(c.name)}${c.leader ? ' <span class="note">Leader</span>' : c.hero ? ' <span class="note">Hero</span>' : ''}${tag(c.name)}</td><td>${out.join('')}</td></tr>`;
  };
  const fid = (f) => f.toLowerCase().replace(/[^a-z]+/g, '-');
  page('gwent-cards', 'Witcher 3 Gwent card database: where to get every card', `Gwent database for The Witcher 3: all ${all.length} base game cards by deck, and where to get each one. With opponents, shops and map links for Collect 'Em All.`, 'All Gwent card locations in The Witcher 3',
    `<p class="lead">This gwent database lists all ${all.length} base game cards by deck, and where to get each one. You start with some of them, and <a href="/collect-em-all">Collect 'Em All</a> asks for the other ${collect.length}.</p>
<p><a class="go" href="/">Open the interactive map</a></p>
<ul class="toc"><li><a href="#ways">Ways to get cards</a></li><li><a href="#heroes">Heroes and leaders</a></li><li><a href="#quests">Gwent quests</a></li>${FACTIONS.map((f) => `<li><a href="#${fid(f)}">${esc(f)}</a></li>`).join('')}</ul><!--/hero-->
<h2 id="ways">Ways to get cards</h2>
<ul class="boxes">
<li><b>Opponents with a card of their own</b> Most of them belong to a <a href="#quests">gwent quest</a>, and give their card the first time you win.</li>
<li><b>Shops</b> Innkeeps and merchants sell fixed cards. Buy everything they have.</li>
<li><b>Ordinary players</b> <a href="/gwent-players">Merchants, smiths and innkeeps</a> give one random card each for your first win.</li>
<li><b>Quest rewards</b> <a href="/card/iorveth">Iorveth</a> and the three cards from A Dangerous Game come from quests.</li>
</ul>
<p>${goneCards.length} cards can be lost for good. See <a href="/missable-gwent-cards">missable gwent cards</a> before you go far in the story.</p>
<h2 id="heroes">Heroes and leaders</h2>
<ul class="grid">${special.map((x) => `<li><a href="/card/${slug(x)}">${pic(x)}${esc(x)}</a></li>`).join('')}</ul>
<h2 id="quests">Gwent quests, in playing order</h2>
${guide.chains.map((x) => `<div class="panel chain"><h3>${link(x.quest)}</h3>\n${chainList(x)}</div>`).join('\n')}
${FACTIONS.map((f) => `<h2 id="${fid(f)}" style="--c:${COLOR[f]}">${esc(f)} cards</h2>\n<div class="list" style="--c:${COLOR[f]}"><table><thead><tr><th scope="col"><span hidden>Picture</span></th><th scope="col">Card</th><th scope="col">Where to get it</th></tr></thead><tbody>\n${all.filter((c) => c.faction === f).sort((a, b) => !!b.leader - !!a.leader || !!b.hero - !!a.hero || a.name.localeCompare(b.name, 'en')).map(rowFor).join('\n')}\n</tbody></table></div>`).join('\n')}`, { fan: ['Vernon Roche', 'Triss Merigold', 'Geralt of Rivia', 'Yennefer of Vengerberg', 'Iorveth'] });

  // --- missable cards ---
  const uniq = (s) => s.cards.map(bare).filter((n) => placesOf(n).every((x) => x.missable) && !guide.pool[n]);
  const item = (id) => {
    const s = spotOf[id], r = rules[id], names = uniq(s).length ? uniq(s) : s.cards.map(bare);
    return `<div class="panel item" id="${id}"${lost(id) ? ' style="--k:#ff5c53"' : ''}>${hand(names.slice(0, 4))}<div><h3>${esc(title(s))}: ${names.map(cardLink).join(', ')}</h3>${id === 'v-claywich' ? '' : `<p><b>${link(r.until)}.</b></p>`}${r.note ? `<p>If you missed him: ${link(base(r.note))}</p>`.replace('him: Elsa', 'her: Elsa') : ''}${r.gone ? `<p>When the cards are lost: ${link(r.gone)}</p>`.replace('cards are', names.length > 1 ? 'cards are' : 'card is') : ''}${id === 'v-claywich' ? `<p>${link(base(s.note))}</p><p><b>${link(r.until)}.</b></p>` : ''}<p class="note">${esc(place(s))}. ${mapLink(id)}</p></div></div>`;
  };
  const order = guide.order, gone = order.filter(lost), moved = order.filter((id) => !lost(id) && id !== 'v-claywich');
  const leaving = players.filter((p) => p.leaves);
  page('missable-gwent-cards', 'Witcher 3 missable Gwent cards: every deadline', `${goneCards.length} Gwent cards in The Witcher 3 can be lost for good: ${goneCards.length - 4} from two quests and 4 leaders from High Stakes. See every deadline, and where a card goes if you are late.`, 'Missable Gwent cards in The Witcher 3',
    `<p class="lead">Only ${goneCards.length} base game cards can be lost for good. Other opponents can die or leave too, but the game then puts their card somewhere else.</p>
<p>The deadline to remember is <b>the main quest ${link('The Isle of Mists')}</b>. Before you sail there, finish ${link('A Deadly Plot')} and win the three card games at the Vegelbud masquerade in ${link('A Matter of Life and Death')}.</p>
<p>Load your save in the <a href="/">interactive map</a> to see which cards you missed and which you can still get.</p><!--/hero-->
<h2>Cards you can lose for good</h2>
<ul class="grid">${goneCards.map((c) => `<li>${guide.cards[c.name] ? `<a href="/card/${slug(c.name)}">${pic(c.name)}${esc(c.name)}</a>` : `<a href="/gwent-cards#${slug(c.name)}">${pic(c.name)}${esc(c.name)}</a>`}</li>`).join('')}</ul>
${gone.map(item).join('\n')}
<h2>Cards that move if you are late</h2>
<p>You can still get these, but it's easier in time. They are in story order.</p>
${moved.map(item).join('\n')}
<h2>A rescue that can go wrong</h2>
<p>No other shop in the base game sells these two cards.</p>
${item('v-claywich')}
<h2>Ordinary players who leave</h2>
<p>You don't lose a card with them, because their cards are random and other players give them too.</p>
<ul>${leaving.map((p) => `<li><b>${esc(p.name)}</b> (${esc(nearSignpost(p).replace(/^A/, 'a'))}): ${link(p.leaves.until)}</li>`).join('')}</ul>`, { fan: ['Milva', 'Vampire: Bruxa', 'Geralt of Rivia', 'Foltest: The Steel-Forged', 'Dandelion'] });

  // --- Collect 'Em All ---
  const n = (f) => collect.filter(f).length, only = (c) => placesOf(c.name).length === 0;
  const buyable = (c) => placesOf(c.name).some((s) => s.kind === 'shop' || s.cards.includes(`(buy) ${c.name}`));
  page('collect-em-all', "Witcher 3 Collect 'Em All guide: 119 cards and the 5.02 bug", `How to finish Collect 'Em All and get Card Collector in The Witcher 3: which ${collect.length} cards count, the best order, and why the quest is stuck in version 5.02.`, "Collect 'Em All guide",
    `<p class="lead">${link("Collect 'Em All")} asks for one copy of ${collect.length} different base game cards. In game version 5.02 it wants 122 because of a bug, so it can't finish by itself.</p>
<p><a class="go" href="/">Check your save for missing cards</a> <a class="go" href="#bug" style="background:none;color:var(--gold);box-shadow:inset 0 0 0 1px var(--gold)">Fix the 5.02 bug</a></p><!--/hero-->
<h2>Which cards count</h2>
<div class="split" aria-hidden="true"><i style="--n:${n(only)};--k:#8ed06f"></i><i style="--n:${n((c) => !only(c) && buyable(c))};--k:#6db1f5"></i><i style="--n:${n((c) => !only(c) && !buyable(c))};--k:#e0b13a"></i></div>
<ul class="boxes">
<li style="--k:#8ed06f"><b class="num">${n(only)}</b> random cards only come from <a href="/gwent-players">ordinary gwent players</a>.</li>
<li style="--k:#6db1f5"><b class="num">${n((c) => !only(c) && buyable(c))}</b> cards are for sale.</li>
<li><b class="num">${n((c) => !only(c) && !buyable(c))}</b> cards come from opponents, tournaments, quests and chests.</li>
</ul>
<p>One copy of each is enough. The ${all.length - collect.length} cards of the starter decks don't count, and neither do cards from the expansions. See the <a href="/gwent-cards">list of all cards</a>.</p>
<div class="panel hot">
<h2 id="bug">Collect 'Em All doesn't finish in version 5.02</h2>
<p>The quest counts Eredin's leader cards under the wrong name. It waits for three cards that don't exist, so it stays at 119 of 122. You don't get the Card Collector achievement either.</p>
<p>On PC you can repair this in a copy of your save. The copy gets three spare leader cards that make up the difference, in place of three stacks of cheap crafting items. Your own save doesn't change. Do it at any time: the quest then finishes when you get your last card.</p>
<p><a class="go" href="/?fix">Fix my save</a></p>
<p>In New Game Plus you keep your deck, but the quest only counts cards you get in that playthrough. Get all ${collect.length} again to finish it.</p>
</div>
<h2>Best order to collect them</h2>
<ol class="steps">
<li><div><b>White Orchard</b> Beat Aldert Geert at the inn, and buy every card from Elsa.</div>${hand([...spotOf['wo-elsa'].cards.map(bare)].slice(0, 3))}</li>
<li><div><b>Vizima</b> Beat the Nilfgaardian nobleman in the palace garden for ${cardLink('Foltest: The Siegemaster')}.</div>${hand(['Foltest: The Siegemaster'])}</li>
<li><div><b>Velen and Novigrad</b> Buy the cards at every inn and merchant, and beat them all once. Work through the <a href="/gwent-cards#quests">gwent quests</a> as you go.</div>${hand(['v-baron', 'v-stjepan', 'v-dijkstra'].flatMap((id) => won(id).slice(0, 1)))}</li>
<li><div><b>Before you sail to the Isle of Mists</b> Finish ${link('A Deadly Plot')} and beat Thaler, and win the three games at the Vegelbud masquerade.</div>${hand([...won('v-thaler').slice(0, 1), ...won('v-vegelbud').slice(0, 2)])}</li>
<li><div><b>High Stakes</b> Enter once your deck is strong, save first, and win all four games. Entry costs 1000 crowns.</div>${hand(won('v-highstakes').slice(0, 3))}</li>
<li><div><b>Skellige</b> Play ${link('Gwent: Skellige Style')}, and visit the inns of Arinbjorn, Urialla Harbor, Harviken, Svorlag and Kaer Trolde Harbor.</div>${hand(['s-ermion', 's-crach', 's-gremist'].flatMap((id) => won(id).slice(0, 1)))}</li>
<li><div><b>Random cards last</b> Beat ordinary players you haven't played yet until you have them all.</div>${hand(Object.keys(guide.pool).slice(0, 3))}</li>
</ol>
<p>Check the <a href="/missable-gwent-cards">deadlines of missable cards</a> before each big main quest.</p>
<h2>Stuck on the last cards?</h2>
<ul class="boxes">
<li><b>Is it a random card?</b> Look for players you haven't beaten. Your save remembers who you beat, and the map shows who is left. If they don't show, click Players above the list.</li>
<li><b>Is it a shop card?</b> Most shops sell several cards, and it's easy to leave one behind. <a href="/gwent-cards">Look up the card</a> to see who sells it.</li>
<li><b>Is it an opponent who won't play?</b> First do the quest you have started until they talk to you again. Then play them.</li>
<li><b>Is someone not where they should be?</b> Fast travel to another signpost and come back.</li>
</ul>`, { fan: ['Philippa Eilhart', 'Letho of Gulet', 'Cirilla Fiona Elen Riannon', 'Draug', 'Saesenthessis'] });

  // --- ordinary players ---
  const hours = (p) => {
    const t = (h) => h.map((x) => String(x).padStart(2, '0') + ':00').join(' to ');
    if (!p.at?.length) return '';
    const [d, night] = p.at;
    return !d.h ? 'Day and night' : night ? `${t(d.h)}. At night: ${night.t}` : t(d.h);
  };
  const table = (m) => `<div class="scroll players"><table><thead><tr><th scope="col">Player</th><th scope="col">Where</th><th scope="col">When</th></tr></thead><tbody>\n${players.filter((p) => p.m === m).map((p) => {
    const more = [p.away?.t, p.note, p.shared, p.leaves?.until].filter(Boolean).map((x) => `<div class="note">${link(x)}</div>`).join('') + (p.unsure ? `<div class="note">⚠ Unconfirmed: ${esc(p.unsure)}</div>` : '');
    return `<tr><td>${esc(p.name)}</td><td>${esc(nearSignpost(p))}. ${p.id ? mapLink(p.id) : `<a href="/?player=${p.pos}">Show on the map</a>`}${more}</td><td>${esc(hours(p))}</td></tr>`;
  }).join('\n')}\n</tbody></table></div>`;
  const poolNames = Object.keys(guide.pool).sort((a, b) => a.localeCompare(b, 'en'));
  page('gwent-players', 'Witcher 3 Gwent players: locations and hours for random cards', `Where to find ${players.length} ordinary Gwent players in Velen, Novigrad and Skellige, at which hours they are there, and all random cards you can win from them.`, 'Gwent players who give random cards',
    `<p class="lead">Merchants, smiths and innkeeps give one random card the first time you beat them. After that they only give crafting items, so always look for someone new.</p>
<p>Once you have won all ${POOL} random cards, new players give nothing.</p>
<p>There are ${POOL} random cards, and you never get the same one more often than the list below says. Most players go home at night, so visit them between 05:00 and 19:00.</p>
<ul class="toc"><li><a href="#cards">Random cards</a></li><li><a href="#velen">Velen and Novigrad</a></li><li><a href="#skellige">Skellige</a></li></ul><!--/hero-->
<h2 id="cards">All random cards</h2>
<ul class="grid">${poolNames.map((x) => `<li>${guide.cards[x] ? `<a href="/card/${slug(x)}">` : `<a href="/gwent-cards#${slug(x)}">`}${pic(x)}${esc(x)}${guide.pool[x] > 1 ? ` (${guide.pool[x]})` : ''}</a></li>`).join('')}</ul>
<h2 id="velen">Players in Velen and Novigrad</h2>
${table('v')}
<h2 id="skellige">Players in Skellige</h2>
${table('s')}
<p>Is someone missing? Fast travel to another signpost and come back. The game sometimes loads people late.</p>`, { fan: poolNames.filter((x) => cardOf[x].faction !== 'Neutral').filter((x, i) => i % 6 === 1).slice(0, 5) });

  // what a wrong address shows (`not_found_handling` in wrangler.jsonc): not in the sitemap, and never in a search engine
  page('404', 'Page not found: Witcher 3 Gwent card map', 'This page does not exist.', 'Page not found',
    `<p class="lead">There is nothing at this address. Find your card on the map or in the list.</p>
<p><a class="go" href="/">Open the map</a> <a class="go" href="/gwent-cards">See all cards</a></p>`, { found: false });

  // --- write them, without leaving pages of an earlier build behind ---
  rmSync(join(pub, 'card'), { recursive: true, force: true });
  mkdirSync(join(pub, 'card'));
  for (const [path, html] of pages) writeFileSync(join(pub, path + '.html'), html, 'utf8');
  const main = pages.filter(([p]) => p !== '404' && !p.startsWith('card/')), rest = pages.filter(([p]) => p.startsWith('card/'));
  writeFileSync(join(pub, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${['', ...others, ...[...main, ...rest].map(([p]) => p)].map((p) => `  <url><loc>${SITE}/${p}</loc></url>`).join('\n')}\n</urlset>\n`, 'utf8');
  return pages.map(([p]) => p).filter((p) => p !== '404');
}

const POOL = Object.values(guide.pool).reduce((a, b) => a + b, 0);
// everyone who gives a random card: the players with a marker of their own, and the places whose opponent also gives one
function randomPlayers() {
  const out = [];
  for (const p of loadPlayers()) {
    if (p.spot) { const s = spotOf[p.spot]; if (s && p.random) out.push({ ...p, id: s.id, m: s.m, c: s.c, name: `${title(s)}, ${place(s)}` }); }
    else if (p.m !== 't') out.push({ ...p, pos: `${p.m},${p.c.join(',')}`, name: p.n });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name, 'en'));
}

const ABILITY = {
  EFFECT_NURSE: 'Medic: play one card from your discard pile (no heroes or special cards)',
  EFFECT_DRAW_X2: "Spy: goes on your opponent's side, and you draw 2 cards",
  EFFECT_IMPROVE_NEIGHBOURS: 'Morale boost: +1 to all other units in the row',
  CP_PICK_FOG_CARD: 'Play an Impenetrable Fog card from your deck',
  CP_CLEAR_WEATHER: 'Clear all weather effects',
  CP_SIEGE_HORN: "Double the strength of your siege units, unless a Commander's Horn is on that row",
  CP_SIEGE_SCORCH: "Destroy your opponent's strongest siege units, if that row has a strength of 10 or more",
  CP_VIEW_3_ENEMY_CARDS: "Look at 3 random cards from your opponent's hand",
  CP_COUNTER_KING_ABLILITY: "Cancel your opponent's leader ability",
  CP_RESURECT_FROM_ENEMY: "Draw a card from your opponent's discard pile",
  CP_11TH_CARD: 'Draw one extra card at the start of the battle',
  CP_RANGE_HORN: "Double the strength of your ranged units, unless a Commander's Horn is on that row",
  CP_MELEE_SCORCH: "Destroy your opponent's strongest close combat units, if that row has a strength of 10 or more",
  CP_PICK_WEATHER_CARD: 'Play any weather card from your deck',
  CP_BIN2_PICK1: 'Discard 2 cards and draw 1 card of your choice from your deck',
  CP_RESURECT_CARD: 'Return a card from your discard pile to your hand',
};
