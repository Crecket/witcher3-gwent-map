// Writes data/quests.json: the quests of the base game and both expansions, by the id a save stores their state under. Needs the Steam install.
//   node tools/quest-names.mjs
// Each entry is id: [title, type, world]. A save has only ids, so tools/save-story.mjs needs this to name them.
import fs from 'node:fs';
import path from 'node:path';
import { gameDir, readBundle, readStrings } from './w3lib.mjs';
import { parse } from './cr2w.mjs';

const content = path.join(gameDir(), 'content');
const tables = fs.readdirSync(content, { recursive: true }).filter((f) => /(^|[\\/])en\.w3strings$/.test(f)).map((f) => readStrings(path.join(content, f)));
const text = (id) => { for (const t of tables) { const s = t.byId(id); if (s) return s; } return null; };
const ENDINGS = { 'Q503 NEW Ciri Dead': 'Ciri lost', 'Q504 Ciri Empress': 'Ciri empress', 'Q505 Ciri Free': 'Ciri witcher' };  // three quests with one title

const out = {};
for (const b of ['startup', 'ep1', 'bob', 'dlc0']) for (const [, raw] of readBundle(path.join(content, `content0/bundles/${b}.bundle`), (n) => n.endsWith('.journal'))) {
  for (const { cls, p } of parse(raw)?.ch ?? []) {
    const title = cls === 'CJournalQuest' && text(p.title);
    if (title) out[p.guid] = [title.trim() + (ENDINGS[p.baseName] ? ` (${ENDINGS[p.baseName]})` : ''), p.type ?? 'Story', p.world ?? 0];
  }
}
const ids = Object.keys(out).sort();
fs.writeFileSync(new URL('../data/quests.json', import.meta.url), `{\n${ids.map((id) => ` "${id}": ${JSON.stringify(out[id])}`).join(',\n')}\n}\n`);
console.log(`${ids.length} quests`);
