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
