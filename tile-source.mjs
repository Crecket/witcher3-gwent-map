// Where the map tiles come from: the witcher3map-maps GitHub repo (CC BY-NC-SA, untamed0 and contributors),
// pinned to one commit, zoom 0-4 only. Shared by worker.mjs and the tile tools.
export const TILE_COMMIT = 'df7fa74609df7587afc324e569d2574cf5b4f1ec';
export const TILE_BUCKET = 'witcher3-gwent-tiles';
export const TILE_RE = /^(white_orchard|hos_velen|skellige|toussaint)\/[0-4]\/\d{1,3}\/\d{1,3}\.png$/;
export const githubUrl = key => `https://raw.githubusercontent.com/witcher3map/witcher3map-maps/${TILE_COMMIT}/${key}`;
