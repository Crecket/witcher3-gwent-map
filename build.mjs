// Builds index.html (one self-contained page) from template.html, spots.json, cards.json, card-art.json,
// gwent-save.js, icons.js, vendor/leaflet and witcher3map's gwent player markers, then sw.js from sw-template.js.
// JSON is re-serialized the way Python's json.dumps does it (', ' and ': ' separators, float repr like 75.0),
// so the output matches the old build.py byte for byte.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
// read as text with universal newlines, like Python's open().read()
const rd = (n) => readFileSync(join(here, n), 'utf8').replace(/\r\n?/g, '\n');

// --- JSON with Python semantics: objects as Maps (keeps key order), numbers keep int/float distinction ---
class PyFloat { constructor(v) { this.v = v; } }
function parse(text) {
  let i = 0;
  const ws = () => { while (' \t\n\r'.includes(text[i]) && i < text.length) i++; };
  const fail = (m) => { throw new SyntaxError(`${m} at ${i}`); };
  function value() {
    ws();
    const ch = text[i];
    if (ch === '{') {
      i++; const m = new Map(); ws();
      if (text[i] === '}') { i++; return m; }
      for (;;) {
        ws(); if (text[i] !== '"') fail('expected key');
        const k = str(); ws(); if (text[i++] !== ':') fail('expected :');
        m.set(k, value()); ws();
        if (text[i] === ',') { i++; continue; }
        if (text[i++] === '}') return m;
        fail('expected , or }');
      }
    }
    if (ch === '[') {
      i++; const a = []; ws();
      if (text[i] === ']') { i++; return a; }
      for (;;) {
        a.push(value()); ws();
        if (text[i] === ',') { i++; continue; }
        if (text[i++] === ']') return a;
        fail('expected , or ]');
      }
    }
    if (ch === '"') return str();
    if (text.startsWith('true', i)) { i += 4; return true; }
    if (text.startsWith('false', i)) { i += 5; return false; }
    if (text.startsWith('null', i)) { i += 4; return null; }
    const m = /^-?(?:0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?/.exec(text.slice(i, i + 64));
    if (!m) fail('unexpected token');
    i += m[0].length;
    return m[1] || m[2] ? new PyFloat(Number(m[0])) : BigInt(m[0]);
  }
  function str() {
    const m = /^"(?:[^"\\\x00-\x1f]|\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4}))*"/.exec(text.slice(i));
    if (!m) fail('bad string');
    i += m[0].length;
    return JSON.parse(m[0]);
  }
  const v = value(); ws();
  if (i < text.length) fail('trailing data');
  return v;
}

// Python float repr: shortest round-trip digits, exponent form when exp < -4 or >= 16
function floatRepr(x) {
  if (Number.isNaN(x)) return 'NaN';
  if (!Number.isFinite(x)) return x > 0 ? 'Infinity' : '-Infinity';
  if (x === 0) return Object.is(x, -0) ? '-0.0' : '0.0';
  const [mant, e] = Math.abs(x).toExponential().split('e');
  const exp = Number(e), digits = mant.replace('.', ''), sign = x < 0 ? '-' : '';
  if (exp < -4 || exp >= 16) {
    const m = digits.length > 1 ? digits[0] + '.' + digits.slice(1) : digits;
    return `${sign}${m}e${exp < 0 ? '-' : '+'}${String(Math.abs(exp)).padStart(2, '0')}`;
  }
  if (exp < 0) return `${sign}0.${'0'.repeat(-exp - 1)}${digits}`;
  const int = digits.slice(0, exp + 1).padEnd(exp + 1, '0'), frac = digits.slice(exp + 1);
  return `${sign}${int}.${frac || '0'}`;
}

const asciiEscape = (s) => s.replace(/[^\x00-\x7f]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
// json.dumps with default separators; ensureAscii=false matches ensure_ascii=False
function dumps(v, ensureAscii) {
  if (v === null) return 'null';
  if (v === true) return 'true';
  if (v === false) return 'false';
  if (typeof v === 'bigint') return v.toString();
  if (typeof v === 'number') return Number.isInteger(v) ? String(v) : floatRepr(v);
  if (v instanceof PyFloat) return floatRepr(v.v);
  if (typeof v === 'string') { const s = JSON.stringify(v); return ensureAscii ? asciiEscape(s) : s; }
  if (Array.isArray(v)) return '[' + v.map((x) => dumps(x, ensureAscii)).join(', ') + ']';
  const m = v instanceof Map ? v : new Map(Object.entries(v));
  return '{' + [...m].map(([k, x]) => dumps(k, ensureAscii) + ': ' + dumps(x, ensureAscii)).join(', ') + '}';
}
const num = (x) => (x instanceof PyFloat ? x.v : Number(x));
const truthy = (x) => !(x === null || x === false || x === '' || x === 0n || (x instanceof PyFloat && x.v === 0) ||
  (Array.isArray(x) && !x.length) || (x instanceof Map && !x.size));

// --- generic gwent player markers from witcher3map, minus the ones a spot already covers ---
const spots = parse(rd('spots.json'));
const mapkey = { hos_velen: 'v', skellige: 's', white_orchard: 'w', toussaint: 't' };
const generic = Object.fromEntries(Object.values(mapkey).map((k) => [k, []]));
for (const x of parse(rd('witcher3map-markers.json'))) {
  if (x.get('cat') !== 'gwent' || !Object.hasOwn(mapkey, x.get('map'))) continue;
  const k = mapkey[x.get('map')], keys = x.get('keys');
  const who = keys.length > 1 ? keys[1].split('.').at(-1) : 'player';
  for (const c of x.get('coords')) {
    const near = spots.some((s) => s.get('m') === k &&
      Math.hypot(...s.get('c').map((v, j) => num(v) - num(c[j]))) < 1.2);
    if (!near) generic[k].push(new Map([['c', c], ['who', who]]));
  }
}
const gen = dumps(generic, true); // build.py got this from a subprocess using json.dump defaults (ensure_ascii=True)

// --- one entry per card type: name, faction (or Leader), expansion, art, and the collection indices that count ---
const art = parse(rd('card-art.json')); // wiki card-face thumbnails (the in-game card look)
const types = new Map();
for (const c of parse(rd('cards.json'))) {
  if (c.get('dlc') === 'bonus') continue;
  const name = c.get('name');
  if (!types.has(name)) types.set(name, new Map([['n', name], ['f', truthy(c.get('leader')) ? 'Leader' : c.get('faction')],
    ['d', c.get('dlc')], ['a', art.has(name) ? art.get(name) : ''], ['i', []]]));
  types.get(name).get('i').push(c.get('index'));
}

const js = (s) => s.replaceAll('</script', '<\\/script');
const sub = (t, a, b) => t.replaceAll(a, () => b);
let t = rd('template.html');
t = sub(t, '/*SPOTS*/[]', dumps(spots, false));
t = sub(t, '/*GENERIC*/{}', gen);
t = sub(t, '/*CARDS*/[]', dumps([...types.values()], false));
t = sub(t, '/*WIKI*/{}', JSON.stringify(JSON.parse(rd('wiki.json'))));
t = sub(t, '/*RULES*/{}', JSON.stringify(JSON.parse(rd('missables.json'))));
t = sub(t, '/*SAVEJS*/', js(rd('gwent-save.js')));
t = sub(t, '/*COORDSJS*/', js(rd('game-coords.js')));
t = sub(t, '/*ICONSJS*/', existsSync(join(here, 'icons.js')) ? js(rd('icons.js')) : '');
t = sub(t, '/*LEAFLETCSS*/', rd('vendor/leaflet/leaflet.css'));
t = sub(t, '/*LEAFLETJS*/', js(rd('vendor/leaflet/leaflet.js')));
writeFileSync(join(here, 'index.html'), t, 'utf8');
// service worker: a new version whenever the page changes, so installed apps pick up the update
const ver = createHash('sha1').update(t, 'utf8').digest('hex').slice(0, 10);
writeFileSync(join(here, 'sw.js'), sub(rd('sw-template.js'), '__VERSION__', ver), 'utf8');
const counts = Object.entries(generic).map(([k, v]) => `'${k}': ${v.length}`).join(', ');
console.log(`cards: ${types.size} generic: {${counts}}`);
