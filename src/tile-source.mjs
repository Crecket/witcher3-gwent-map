// Map tiles: zoom 0-6 of the witcher3map tile set (CC BY-NC-SA, untamed0 and contributors) as WebP, stored in R2.
// Shared by worker.mjs and the tile tools.
export const TILE_BUCKET = 'witcher3-gwent-tiles';
export const TILE_RE = /^(white_orchard|hos_velen|skellige|toussaint)\/[0-6]\/\d{1,3}\/\d{1,3}\.webp$/;

// Tile grid per map (zoom: [columns, rows]); keys outside a map's grid don't exist.
const GRID = {
  hos_velen: { 1: [2, 3], 2: [4, 5], 3: [8, 9], 4: [16, 18], 5: [32, 36], 6: [64, 72] },
  skellige: { 2: [4, 4], 3: [8, 8], 4: [15, 15], 5: [29, 29], 6: [57, 57] },
  toussaint: { 2: [3, 3], 3: [5, 5], 4: [9, 9], 5: [18, 18], 6: [36, 36] },
  white_orchard: { 2: [3, 2], 3: [5, 4], 4: [10, 8], 5: [20, 16], 6: [40, 32] },
};
// Whether a key is a tile of the grid: no other key is ever asked from R2.
export function isTile(key) {
  if (!TILE_RE.test(key)) return false;
  const [m, z, x, y] = key.slice(0, -5).split('/'), size = GRID[m][z];
  return !!size && x < size[0] && y < size[1] && `${+x}/${+y}` === `${x}/${y}`;
}
export const TILE_KEYS = [];
for (const [m, zooms] of Object.entries(GRID))
  for (const [z, [cols, rows]] of Object.entries(zooms))
    for (let x = 0; x < cols; x++) for (let y = 0; y < rows; y++) TILE_KEYS.push(`${m}/${z}/${x}/${y}.webp`);
