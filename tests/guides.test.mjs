import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { readData, loadSpots } from '../tools/spot-needs.mjs';

const pub = new URL('../public/', import.meta.url), read = (f) => readFileSync(new URL(f, pub), 'utf8');
const files = [...readdirSync(pub).filter((f) => f.endsWith('.html') && !['index.html', '404.html'].includes(f)), ...readdirSync(new URL('card/', pub)).map((f) => 'card/' + f)];
const pages = files.map((f) => ({ path: f.replace(/\.html$/, ''), html: read(f) }));
const APPS = ['collection', 'stats', 'players'];  // pages with scripts, from tools/build-pages.mjs
const text = (h) => h.replace(/<(style|script)[\s\S]*?<\/\1>/g, '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ');
const guide = readData('guide.json'), cards = readData('cards.json'), spots = loadSpots();

test('every base-game hero and leader that has to be found has a page', () => {
  const want = new Set(cards.filter((c) => !c.dlc && c.collect && (c.hero || c.leader)).map((c) => c.name));
  assert.deepEqual(Object.keys(guide.cards).sort(), [...want].sort());
});

test('guide.json names only places and cards that exist, and the random cards are complete', () => {
  const ids = new Set(spots.map((s) => s.id)), names = new Set(cards.filter((c) => !c.dlc).map((c) => c.name));
  const used = [...Object.values(guide.cards).flatMap((c) => c.spots ?? []), ...Object.keys(guide.how).map((k) => k.split('|')[0]), ...guide.chains.flatMap((c) => c.spots), ...guide.order];
  for (const id of used) assert.ok(ids.has(id), id);
  for (const n of [...Object.keys(guide.pool), ...Object.keys(guide.how).map((k) => k.split('|')[1]).filter(Boolean)]) assert.ok(names.has(n), n);
  assert.equal(Object.values(guide.pool).reduce((a, b) => a + b), 51);
  const missable = spots.filter((s) => s.missable && !s.dlc).map((s) => s.id);
  assert.deepEqual([...guide.order].sort(), missable.sort());
  const found = new Set(spots.filter((s) => !s.dlc).flatMap((s) => s.cards.map((c) => c.replace(/^\(buy\) /, ''))));
  for (const c of cards) if (!c.dlc && c.collect) assert.ok(found.has(c.name) || guide.pool[c.name], `${c.name}: no source`);
});

test('the guide pages have their own title, description, heading and address', () => {
  for (const k of [/<title>([^<]+)/, /name="description" content="([^"]+)/, /<h1>([^<]+)/, /rel="canonical" href="([^"]+)/]) {
    const all = pages.map((p) => p.html.match(k)?.[1]);
    assert.ok(all.every(Boolean), String(k));
    if (!String(k).includes('description')) assert.equal(new Set(all).size, pages.length, String(k));
    else assert.equal(new Set(all).size, pages.length, 'two pages share a description');
  }
  for (const p of pages) assert.equal(p.html.replace(/<script[\s\S]*?<\/script>/g, '').match(/<h1>/g).length, 1, p.path);
});

test('every link inside the site leads somewhere', () => {
  const byPath = new Map(pages.map((p) => [p.path, p.html])), ids = new Set(spots.filter((s) => s.m).map((s) => s.id));
  for (const { path, html } of [...pages, { path: 'index', html: read('index.html').split('<script>/*').at(0) }]) for (const [, to] of html.matchAll(/(?:href|src)="\/([^"]*)"/g)) {
    if (to.includes('${')) continue;  // filled in by a page's script
    if (to.startsWith('tiles/') || to === '' || to === '?fix' || to.startsWith('?player=')) continue;
    if (to.startsWith('?place=')) { assert.ok(ids.has(to.slice(7)), `${path}: ${to}`); continue; }
    const [file, hash] = to.split(/[?#]/);
    if (byPath.has(file)) { if (to.includes('#')) assert.ok(byPath.get(file).includes(`id="${hash}"`), `${path}: ${to}`); } else assert.ok(existsSync(new URL(file, pub)), `${path}: ${to}`);
  }
});

test('the guides are about the unmodded base game, and leave nothing unfilled', () => {
  for (const { path, html } of pages.filter((p) => !APPS.includes(p.path))) {
    const t = text(html);
    assert.doesNotMatch(t, /\bmods?\b|nexus|Brothers In Arms|Hearts of Stone|Blood and Wine|Toussaint|circus/i, path);
    assert.doesNotMatch(t, /undefined|\bnull\b|NaN|\[object/, path);
  }
});

test('a wrong address gets a page that leads back and stays out of search engines', () => {
  const html = read('404.html');
  assert.match(html, /<meta name="robots" content="noindex">/);
  assert.doesNotMatch(html, /rel="canonical"/);
  for (const [, to] of html.matchAll(/class="go" href="\/([^"]*)"/g)) assert.ok(to === '' || pages.some((p) => p.path === to), to);
  assert.match(readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8'), /"not_found_handling": "404-page"/);
});

test('the sitemap lists the map and every guide page', () => {
  const urls = [...read('sitemap.xml').matchAll(/<loc>https:\/\/gwentm\.app\/([^<]*)/g)].map((m) => m[1]);
  assert.deepEqual(urls.sort(), ['', ...pages.map((p) => p.path)].sort());
});
