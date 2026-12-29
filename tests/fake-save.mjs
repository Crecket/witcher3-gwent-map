// Builds a tiny save file with the same layout as the game's, so the tests need no real save. Layout: AGENTS.md, "How the save is read".
const u16 = (n) => { const b = Buffer.alloc(2); b.writeUInt16LE(n & 0xffff); return b; };
const u32 = (n) => { const b = Buffer.alloc(4); b.writeUInt32LE(n >>> 0); return b; };
const f32 = (n) => { const b = Buffer.alloc(4); b.writeFloatLE(n); return b; };
const s = (t) => Buffer.from(t, 'latin1');
const NAMES = ['cardIndex', 'numCopies', 'SBCollectionCard', 'SBLeaderCollectionCard', 'int', 'worldInfo', 'world', 'String', 'universe', 'Player', 'position', 'Vector', 'Float', 'X', 'Y', 'Z', 'W', 'timeManger', 'time', 'GameTime', 'm_seconds', 'Int32', 'CachedWorldDataPath', 'CachedShopkeeperDataTag', 'CName', 'CachedShopkeeperDataPosition', 'facts'];
const ix = (name) => u16(NAMES.indexOf(name) + 1);
const intVar = (name, n) => [s('VL'), ix(name), ix('int'), u32(n)];

const card = ({ index, copies = 1, leader }) => [s('BS'), ix(leader ? 'SBLeaderCollectionCard' : 'SBCollectionCard'), ...intVar('cardIndex', index), ...intVar('numCopies', copies)];
const fact = ([name, values]) => [Buffer.from(name.length < 64 ? [0x80 | name.length] : [0xc0 | (name.length & 63), name.length >> 6]), s(name), u16(0), u16([values].flat().length), ...[values].flat().flatMap((v) => [u16(v), f32(100), f32(-1)])];
const place = ({ world, x, y, z }) => [
  s('BS'), ix('worldInfo'), s('VL'), ix('world'), ix('String'), Buffer.from([0x80 | world.length]), s(world),
  s('BS'), ix('universe'), s('BS'), ix('Player'), s('VL'), ix('position'), ix('Vector'), Buffer.from([0]),
  ...[['X', x], ['Y', y], ['Z', z], ['W', 1]].flatMap(([k, n]) => [ix(k), ix('Float'), f32(n)]), Buffer.alloc(32),
];

const gameTime = (seconds) => [s('BS'), ix('timeManger'), s('VL'), ix('time'), ix('GameTime'), Buffer.from([0]), ix('m_seconds'), ix('Int32'), u32(seconds)];

// shopkeepers the game remembers: [{ world, tag, x, y }]
const keeper = ({ world, tag, x, y }, names) => [
  s('VL'), ix('CachedWorldDataPath'), ix('String'), Buffer.from(world.length < 64 ? [0x80 | world.length] : [0xc0 | (world.length & 63), world.length >> 6]), s(world),
  s('VL'), ix('CachedShopkeeperDataTag'), ix('CName'), u16(names.indexOf(tag) + 1),
  s('VL'), ix('CachedShopkeeperDataPosition'), ix('Vector'), Buffer.from([0]), ...[['X', x], ['Y', y], ['Z', 0], ['W', 1]].flatMap(([k, n]) => [ix(k), ix('Float'), f32(n)]),
];

// Geralt's inventory: [name, quantity] per stack, 30 bytes each
const item = ([name, n], names) => Buffer.concat([u16(names.indexOf(name) + 1), Buffer.from([1, 2, 15, 1, 1]), Buffer.alloc(6), u16(1), u16(2), u16(n), Buffer.from('000080bf', 'hex'), Buffer.alloc(7)]);

export function body({ cards = [], facts = {}, at, clock, items = [], keepers = [] } = {}) {
  const names = [...NAMES, ...new Set([...items.map(([n]) => n), ...keepers.map((k) => k.tag)])];
  return Buffer.concat([s('SAV3'), Buffer.alloc(12), ...cards.flatMap(card), Buffer.alloc(items.length && 2000), ...items.map((x) => item(x, names)), Buffer.alloc(items.length && 2000), s('BS'), ix('facts'), ...Object.entries(facts).flatMap(fact), ...(at ? place(at) : []), ...keepers.flatMap((k) => keeper(k, names)), ...(clock === undefined ? [] : gameTime(clock)), Buffer.alloc(32),
    s('MANU'), u32(names.length), u32(0), ...names.flatMap((n) => [Buffer.from([n.length]), s(n)])]);
}

// one LZ4 block of literals only
const literals = (data) => {
  const extra = [];
  if (data.length >= 15) { let n = data.length - 15; for (; n >= 255; n -= 255) extra.push(255); extra.push(n); }
  return Buffer.concat([Buffer.from([Math.min(15, data.length) << 4, ...extra]), data]);
};

// blocks: [[compressed bytes, unpacked size], ...]
export function file(blocks) {
  const table = blocks.flatMap(([b, size]) => [u32(b.length), u32(size), u32(0)]);
  return Buffer.concat([s('SNFHFZLC'), u32(blocks.length), u32(16 + 12 * blocks.length), ...table, ...blocks.map(([b]) => b)]);
}

export function save(content, blockSize = 200) {
  const b = body(content), blocks = [];
  for (let i = 0; i < b.length; i += blockSize) { const part = b.subarray(i, i + blockSize); blocks.push([literals(part), part.length]); }
  return file(blocks);
}
