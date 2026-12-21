# Witcher 3 Gwent card map

Local map of where to get every gwent card for the Collect 'Em All quest, plus a save checker that lists the cards a save is still missing.

## Check a save (the common request)

```bash
node tools/check-save.mjs
```

Reads the newest `.sav` in `C:\Users\creck\Documents\The Witcher 3\gamesaves` (WSL: `/mnt/c/Users/creck/Documents/The Witcher 3/gamesaves`), prints the missing base-game cards by faction with where to get each one, and rewrites `missing.js` so the map crosses out owned cards. Pass a path to check another save, `--dlc` to include Hearts of Stone and Blood and Wine cards. It only reads saves; never write to the save folder.

When reporting to the user: give the count, then the missing cards that have a specific source (quest opponent, tournament, shop), grouped by region, flagging missable ones from `spots.json`. Cards marked "random reward" come from beating ordinary players for the first time, so summarise those instead of listing each.

## The page

`index.html` is one self-contained file (Leaflet is inlined; map tiles up to zoom 4 come from R2 through `worker.mjs`, card pictures from the wiki CDN). It is an installable PWA: `sw.js` caches the page and every card picture, and "Save all maps" stores every map tile for offline use. Views: one per region plus "All cards", every card ticked from the save (card pictures or a compact list, with manual overrides). "Load my save file" reads a .sav in the browser with `gwent-save.js` (the same reader the Node tools use; nothing is uploaded) and stores the result in localStorage. Without an uploaded save it falls back to `missing.js` from `tools/check-save.mjs`. Marker icons are inline SVG in `icons.js`. Card pictures are wiki card-face thumbnails (`card-art.json`, from each card's wiki page image), loaded straight from the wiki CDN. They need the page served over http (the CDN refuses requests without a Referer, which a file opened from disk sends none of): `npm run serve`, then http://localhost:8000.

After changing the template, data, `gwent-save.js` or `icons.js`, run `npm run build` (writes `index.html` and `sw.js`). The project is Node only, no Python and no npm dependencies.

## Files

- `index.html`: the map, built from `template.html` + `spots.json` + witcher3map's player markers by `build.mjs`. Edit the template or the data, never `index.html` directly.
- `spots.json`: card sources (quest opponents, tournaments, shops) with map coordinates. Card names must match `cards.json` exactly; `(buy) ` prefixes are allowed.
- `cards.json`: every card index the save's collection can hold, with English names. Regenerate after a game patch with `node tools/build-card-catalog.mjs` (reads the Steam install).
- `wiki.json`: verified witcher.fandom.com page titles for card, quest, person and place links (Fandom wiki, never Fextralife). Regenerate with `node tools/build-wiki-links.mjs` after adding spots; names without a page link to a wiki search.
- `missables.json`: when missable opponents stop being available (see Missed cards).
- `tools/w3lib.mjs`: xml.bundle and w3strings readers. The save reader is `gwent-save.js`, shared by the page and the tools.
- `witcher3map-markers.json`: marker data from witcher3map.com (CC BY-NC-SA). Map tiles are zoom 0-4 of the witcher3map tile set (CC BY-NC-SA), stored only in the R2 bucket `witcher3-gwent-tiles`; `worker.mjs` serves `/tiles/*` from it and nothing depends on GitHub at runtime. They are not in git: `npm run fetch-tiles` downloads them from R2 into `tiles/` for `npm run serve`, and `npm run sync-tiles` uploads that folder to R2.

## Missed cards

`missables.json` maps each missable spot id to save facts: `lost` (any set = that opponent can no longer be played) or `moved` (gone, but the card is elsewhere; `note` says where). The facts come from the game's own gwent quest graphs (`cg100_no_mans_land`, `cg200_skellige`, `cg300_novigrad`, `cg_card_minigame_meta`, `sq306_maverick` .w2phase in `content0/bundles/startup.bundle`; run `strings` on them for the `fact >= 1` conditions). `gwent-save.js` `readFacts` reads them; a card is Missed when every source spot is lost. Vegelbud and Claywich have no rule yet.

## How the save is read

`.sav` = `SNFHFZLC` header + LZ4 block chunks. The decompressed body ends with a `MANU` name table; variables are `BS`/`VL` records that refer to names by u16 index. The card collection is `CR4GwintManager` → `SBCollectionCard` / `SBLeaderCollectionCard` entries of `cardIndex` + `numCopies`. Indices match `def_gwint_cards_final.xml` and `def_gwint_battle_king_cards.xml` in `content0/bundles/xml.bundle`. Geralt's position: `BS universe` → `BS Player` → `VL position Vector` (x/y/z floats, game metres) and the world path in `BS worldInfo` → `VL world String`; `gwent-save.js` `readPlayerPosition`, converted to map coordinates by `game-coords.js` (scales from the game's minimap_settings.csv, offsets fitted to saved shopkeeper positions). Quest facts are records of `[0x80|len][name][u16 0][u16 count]` then per entry `[i16 value][f32 time][f32 expiry]`. Names come from `en.w3strings` (v164, per-byte XOR, key hash = `h*31+c`).

Collect 'Em All counts the base game only. The catalog has 143 base card types against the wiki's 120; the difference is cards added in later patches (Emiel, Villentretenmerth, Cockatrice and others), which are still worth collecting.

## Deploying

The site deploys as a Cloudflare Worker from `wrangler.jsonc` (static assets, plus `worker.mjs` for `/tiles/*` with the R2 binding `TILES`); only `index.html`, `sw.js`, the manifest and `icons/` are served as assets (see `.assetsignore`). Deploys run `npm run build` themselves; still commit the built `index.html` so the repo stays usable.
