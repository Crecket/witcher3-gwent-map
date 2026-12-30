import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

// one stray quote in a text stops the whole page, and the build doesn't notice
test('every script in the built page can be parsed', () => {
  const page = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  const scripts = [...page.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  assert.ok(scripts.length >= 5);
  for (const code of scripts) assert.doesNotThrow(() => new vm.Script(code));
});

test('the page, its service worker and version.json carry the same version', () => {
  const read = (f) => readFileSync(new URL('../public/' + f, import.meta.url), 'utf8');
  const { version } = JSON.parse(read('version.json'));
  assert.match(version, /^[0-9a-f]{10}$/);
  for (const f of ['index.html', 'sw.js']) assert.ok(read(f).includes(`const VERSION = '${version}'`), f);
});

test('the service worker saves every page of the sitemap for offline use', () => {
  const read = (f) => readFileSync(new URL('../public/' + f, import.meta.url), 'utf8');
  const paths = JSON.parse(read('sw.js').match(/const PATHS = (\[.*\]);/)[1]);
  const listed = [...read('sitemap.xml').matchAll(/<loc>https:\/\/gwentm\.app\/(.*?)<\/loc>/g)].map((m) => m[1]).filter(Boolean);
  assert.deepEqual([...paths].sort(), listed.sort());
  assert.doesNotMatch(read('sw.js'), /__[A-Z]+__/);
});
