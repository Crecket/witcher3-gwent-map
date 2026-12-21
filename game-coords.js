// Converts Witcher 3 world positions (metres, from gwent-save.js readPlayerPosition) to this page's
// witcher3map.com map coordinates, in the browser (window.GameCoords) or in Node (module.exports).
// Scales are the game's own: minimap_settings.csv "world size" spread over the map's zoom-0 width
// (White Orchard 2000 m and Skellige 7472 m over 256 px, Velen 8625 m over 512 units, Toussaint 4000 m over 128 units).
// Offsets were fitted to shopkeeper positions cached in saves against witcher3map's markers (median error 3-9 m).
(function (root) {
  const D = Math.PI / 180;
  // EPSG3857 maps: game metres -> zoom-0 Web Mercator pixels, then to lat/lng.
  function mercator(u, v) {
    return [Math.atan(Math.sinh(Math.PI * (1 - v / 128))) / D, u / 256 * 360 - 180];
  }
  const MAPS = {
    // world folder: [page map key, scale, u offset, v offset, mercator?, map bounds [[s, w], [n, e]] as in template.html]
    prolog_village: ['w', 256 / 2000, 64, 192, true, [[-85, -180], [0, 45]]],
    novigrad: ['v', 512 / 8625, 64, 96, false, [[0, 0], [256, 224]]],
    skellige: ['s', 256 / 7472, 104.28, 151.79, true, [[-85.05, -180], [79.3, 135]]],
    bob: ['t', 0.032, 80, 96, false, [[0, 0], [144, 144]]],
  };

  // Returns { m: 'w'|'v'|'s'|'t', c: [lat, lng] }, or null for worlds this page has no map for
  // (Kaer Morhen, Vizima, Isle of Mists, the Spiral, winter White Orchard) or places off the map's edge
  // (Land of a Thousand Fables sits far outside Toussaint in the same world).
  function toMap(world, x, y) {
    const M = MAPS[world];
    if (!M || !isFinite(x) || !isFinite(y)) return null;
    const [m, k, a, b, merc, [[s, w], [n, e]]] = M;
    const c = merc ? mercator(a + k * x, b - k * y) : [b + k * y, a + k * x];
    if (c[0] < s || c[0] > n || c[1] < w || c[1] > e) return null;
    return { m, c };
  }

  const api = { toMap };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GameCoords = api;
})(typeof window !== 'undefined' ? window : globalThis);
