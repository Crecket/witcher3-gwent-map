# Witcher 3 Gwent card map

Local map of where to get every gwent card for the Collect 'Em All quest, plus a save checker that lists the cards a save is still missing.

## Check a save (the common request)

```bash
python3 tools/check_save.py
```

Reads the newest `.sav` in `C:\Users\creck\Documents\The Witcher 3\gamesaves` (WSL: `/mnt/c/Users/creck/Documents/The Witcher 3/gamesaves`), prints the missing base-game cards by faction with where to get each one, and rewrites `missing.js` so the map crosses out owned cards. Pass a path to check another save, `--dlc` to include Hearts of Stone and Blood and Wine cards. It only reads saves; never write to the save folder.

When reporting to the user: give the count, then the missing cards that have a specific source (quest opponent, tournament, shop), grouped by region, flagging missable ones from `spots.json`. Cards marked "random reward" come from beating ordinary players for the first time, so summarise those instead of listing each.

## The page

`index.html` is one self-contained file (only Leaflet and the map tiles load from the web). Views: one per region plus "All cards", a checklist of every card ticked from the save, with manual overrides. "Load my save file" reads a .sav in the browser with `gwent-save.js` (a port of the Python reader; nothing is uploaded) and stores the result in localStorage. Without an uploaded save it falls back to `missing.js` from `check_save.py`. Marker icons are inline SVG in `icons.js`. Card pictures are wiki card-face thumbnails (`card-art.json`, from each card's wiki page image), loaded straight from the wiki CDN. The CDN refuses requests without a Referer, so they don't show when `index.html` is opened from disk; serve it (`python3 -m http.server`, then http://localhost:8000) or use the deployed site.

After changing the template, data, `gwent-save.js` or `icons.js`, run `python3 build.py`. To check the JS reader still agrees with Python: `node -e "console.log(Object.keys(require('./gwent-save.js').readCollection(require('fs').readFileSync(process.argv[1]))).length)" <save>` should match the card count from `check_save.py`.

## Files

- `index.html`: the map, built from `template.html` + `spots.json` + witcher3map's player markers by `python3 build.py`. Edit the template or the data, never `index.html` directly.
- `spots.json`: card sources (quest opponents, tournaments, shops) with map coordinates. Card names must match `cards.json` exactly; `(buy) ` prefixes are allowed.
- `cards.json`: every card index the save's collection can hold, with English names. Regenerate after a game patch with `python3 tools/build_card_catalog.py` (reads the Steam install).
- `tools/w3lib.py`: save/bundle/w3strings readers.
- `witcher3map-markers.json`: marker data from witcher3map.com (CC BY-NC-SA); tiles are loaded live from witcher3map.com.

## How the save is read

`.sav` = `SNFHFZLC` header + LZ4 block chunks. The decompressed body ends with a `MANU` name table; variables are `BS`/`VL` records that refer to names by u16 index. The card collection is `CR4GwintManager` → `SBCollectionCard` / `SBLeaderCollectionCard` entries of `cardIndex` + `numCopies`. Indices match `def_gwint_cards_final.xml` and `def_gwint_battle_king_cards.xml` in `content0/bundles/xml.bundle`. Names come from `en.w3strings` (v164, per-byte XOR, key hash = `h*31+c`).

Collect 'Em All counts the base game only. The catalog has 143 base card types against the wiki's 120; the difference is cards added in later patches (Emiel, Villentretenmerth, Cockatrice and others), which are still worth collecting.

## Deploying

The site deploys as an assets-only Cloudflare Worker from `wrangler.jsonc`; only `index.html` is served (see `.assetsignore`). There is no build step at deploy time: run `python3 build.py` and commit `index.html` before pushing.
