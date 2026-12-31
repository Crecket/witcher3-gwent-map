// Where a place is, for the guide pages: distance and direction from the nearest signpost, and a small map picture made of tiles.
import { readData } from './spot-needs.mjs';

const D = Math.PI / 180;
// per map: folder of its tiles, metres per zoom-0 pixel (src/game-coords.js), Web Mercator or flat, and the zoom of the picture
const MAPS = {
  w: { path: 'white_orchard', metres: 2000 / 256, merc: true, zoom: 3 },
  v: { path: 'hos_velen', metres: 8625 / 512, merc: false, zoom: 4 },
  s: { path: 'skellige', metres: 7472 / 256, merc: true, zoom: 5 },
};

// map coordinates [lat, lng] -> zoom-0 pixels, y down
function pixel(m, [lat, lng]) {
  if (!MAPS[m].merc) return [lng, -lat];
  return [(lng + 180) / 360 * 256, 128 - Math.log(Math.tan(Math.PI / 4 + lat * D / 2)) / (2 * Math.PI) * 256];
}

// witcher3map names its signposts in one word; these don't read well when only split at the capitals
const NAMES = {
  crowsPerch: "Crow's Perch", hangedMansTree: "Hanged Man's Tree", boatmakersHut: "Boatmakers' Hut", loggersHut: "Loggers' Hut", luciansWindmill: "Lucian's Windmill", herbalistsHut: "Herbalist's Hut",
  freyasGarden: "Freya's Garden", cunnyOfTheGoose: 'Cunny of the Goose', gedyneith2: 'Gedyneith', kaerTroldeHarbor: 'Kaer Trolde Harbor', druidsCamp: "Druids' Camp", minersCamp: "Miners' Camp", refugeesCamp: "Refugees' Camp",
  devilsPit: "Devil's Pit", stGregorysBridge: "St. Gregory's Bridge", electorsSquare: "Electors' Square", holmsteinsPort: "Holmstein's Port", hangmansAlley: "Hangman's Alley", codgersQuarry: "Codgers' Quarry",
  banditsCamp: "Bandits' Camp", maraudersBridge: "Marauders' Bridge", olenasGrove: "Olena's Grove", stonecuttersSettlement: "Stonecutters' Settlement", clanTordarrochForge: 'Clan Tordarroch Forge',
};
const words = (k) => NAMES[k] ?? k.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, (c) => c.toUpperCase()).replace(/ (Of|The|At|To|Of The)\b/g, (x) => x.toLowerCase());
const KEYS = { white_orchard: 'w', hos_velen: 'v', skellige: 's' };
const posts = readData('witcher3map-markers.json').filter((x) => x.cat === 'signpost' && KEYS[x.map])
  .flatMap((x) => { const k = x.keys[0].split('.').at(-1); return x.coords.map((c) => ({ m: KEYS[x.map], n: words(k[0].toLowerCase() + k.slice(1)), c })); });

const WAYS = ['east', 'southeast', 'south', 'southwest', 'west', 'northwest', 'north', 'northeast'];
// "110 m southeast of the Loggers' Hut signpost"; markers are only right within a few metres, so distances are rounded
export function nearSignpost({ m, c }) {
  if (!MAPS[m]) return '';
  const [x, y] = pixel(m, c);
  let best;
  for (const p of posts) if (p.m === m) {
    const [px, py] = pixel(m, p.c), d = Math.hypot(x - px, y - py) * MAPS[m].metres;
    if (!best || d < best.d) best = { d, n: p.n, a: Math.atan2(y - py, x - px) };
  }
  const at = `the ${best.n} signpost`;
  return best.d < 15 ? `At ${at}` : `About ${Math.round(best.d / 10) * 10} m ${WAYS[Math.round(best.a / (Math.PI / 4) + 8) % 8]} of ${at}`;
}

const W = 1240, H = 300;  // the largest the picture is shown; narrower screens cut off the sides
// the tiles around a place, with the place in the middle
export function mapPicture({ m, c }) {
  if (!MAPS[m]) return '';
  const M = MAPS[m], z = M.zoom, [x, y] = pixel(m, c).map((v) => v * 2 ** z), out = [];
  for (let tx = Math.floor((x - W / 2) / 256); tx * 256 < x + W / 2; tx++) for (let ty = Math.floor((y - H / 2) / 256); ty * 256 < y + H / 2; ty++) {
    const file = M.merc ? 2 ** z - 1 - ty : -ty - 1;  // the tiles count from the bottom
    if (tx < 0 || file < 0 || (M.merc && (tx >= 2 ** z || file >= 2 ** z))) continue;
    out.push(`<img src="/tiles/${M.path}/${z}/${tx}/${file}.webp" width="256" height="256" loading="lazy" alt="" style="left:calc(50% + ${Math.round(tx * 256 - x)}px);top:calc(50% + ${Math.round(ty * 256 - y)}px)">`);
  }
  return out.join('');
}
