// data/spots.json with the region requirement (data/region-needs.json) added in front of each spot's own needs.
// Used by build.mjs and check-save.mjs, so the page and the command line agree. region: true means "only show while not met".
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const data = join(dirname(fileURLToPath(import.meta.url)), '..', 'data');
const read = (n) => JSON.parse(readFileSync(join(data, n), 'utf8'));

export function loadSpots() {
  const regions = read('region-needs.json');
  return read('spots.json').map((s) => {
    const r = regions[s.region ?? s.m];
    for (const n of s.needs ?? []) for (const c of n.for ?? []) if (!s.cards.includes(c)) throw new Error(`${s.id}: needs.for names "${c}", which is not one of its cards`);
    return r ? { ...s, needs: [{ ...r, region: true }, ...(s.needs ?? [])] } : s;
  });
}
