# Witcher 3 Gwent card map

Map of where to get every gwent card for the Collect 'Em All quest, plus a save checker that lists the cards a save is still missing.

## Check a save (the common request)

```bash
node tools/check-save.mjs
```

Reads the newest `.sav` in the Windows user's `Documents\The Witcher 3\gamesaves` (also found from WSL and under Proton; set `W3_SAVES` for another folder), prints the missing base-game cards by faction with where to get each one, and rewrites `missing.js` so the map crosses out owned cards. Pass a path to check another save, `--dlc` to include Hearts of Stone and Blood and Wine cards. It only reads saves; never write to the save folder.

When reporting to the user: give the count, then the missing cards that have a specific source (quest opponent, tournament, shop), grouped by region, flagging missable ones from `data/spots.json`. Cards marked "random reward" come from beating ordinary players for the first time, so summarise those instead of listing each.

## The page

`index.html` is one self-contained file (Leaflet is inlined; map tiles up to zoom 4 come from R2 through `src/worker.mjs`, card pictures from `cards/`). It is an installable PWA: `sw.js` caches the page and every card picture, and "Save map for offline use" stores every map tile for offline use. Views: one per region plus "All cards", every card ticked from the save (card pictures or a compact list, with manual overrides). "Load save" reads a .sav in the browser with `src/gwent-save.js` (the same reader the Node tools use; nothing is uploaded) and stores the result in localStorage. With a remembered saves folder (Chrome and Edge) `checkFolder` looks for a newer .sav every minute and on returning to the tab; it compares file times only and reads a save once, when it is newer than the loaded one and than `gwentSeen`. An automatic load keeps manual ticks, and asks first when the new save lacks cards. The timer button turns it off (`gwentAuto` in localStorage). It uses `missing.js` from `tools/check-save.mjs` instead when no save was uploaded or when `missing.js` comes from a newer save. Marker icons are inline SVG in `src/icons.js`. Card pictures are the wiki's card-face thumbnails, stored in git in `cards/`; `data/card-art.json` keeps each one's source address. After adding a card there, run `npm run fetch-cards` (needs `curl`; it only downloads missing files, `-- --force` replaces all). The build puts a hash of each picture in its address (`?v=`), so a changed picture reaches everyone after `npm run build`, and `_headers` lets browsers keep pictures for a year. View the page with `npm run serve`, then http://localhost:8000.

After changing anything in `src/` or `data/`, run `npm run build` (writes `index.html` and `sw.js`). The project is Node only, no Python and no npm dependencies.

## Files

Layout: `src/` holds the page source (`template.html`, `sw-template.js`, `gwent-save.js`, `game-coords.js`, `icons.js`) and the Worker (`worker.mjs`, `tile-source.mjs`); `data/` holds the JSON data; `tools/` holds the Node scripts (`build.mjs`, `serve.mjs`, `check-save.mjs`, ...); `docs/card-sources.md` is the per-card source write-up. The root holds the served files (`index.html` and `sw.js`, both built, plus `manifest.webmanifest`, `cards/` and `icons/`) and the project config (`_headers`, `wrangler.jsonc`, `.assetsignore`, `package.json`).

- `index.html`: the map, built from `src/template.html` + `data/` by `tools/build.mjs`. Edit the template or the data, never `index.html` directly.
- `data/spots.json`: card sources (quest opponents, tournaments, shops) with map coordinates. Card names must match `data/cards.json` exactly; `(buy) ` prefixes are allowed. `needs` lists what has to happen before an opponent plays: each entry is met by any of its `cards` owned or `facts` set in the save (facts from the gwent quest graphs only), and shows as a ✔/✗ line. An optional `for` limits an entry to some of the spot's cards; a card with an unmet entry is tagged Not yet. `unsure` says in one sentence what is unconfirmed about a spot (its source, stock or when it is lost), and shows as a ⚠. Notes are shown to players, so keep them plain: fact, store and file names belong in `docs/card-sources.md`.
- `data/region-needs.json`: what has to happen before Velen, Skellige or Toussaint can be reached. `tools/spot-needs.mjs` adds it to every spot there, for the page and `check-save.mjs`.
- `data/players.json`: ordinary gwent players the save can tell apart, by the game's merchant tag (`t`). The first win sets the fact `merchant_card_<tag>_card_already_given`, so the map shows who is beaten. An entry is either a map marker (`n` name, `m` map, `c` position) or belongs to a spot (`spot`; `random` when the first win gives a random card on top of what the spot lists). `shared` marks players the game records under one tag. How they were matched: `docs/card-sources.md`, "Ordinary players".
- `data/cards.json`: every card index the save's collection can hold, with English names. Regenerate after a game patch with `node tools/build-card-catalog.mjs` (reads the Steam install; set `W3_GAME` if it is not found).
- `data/starter-cards.json`: cards that come with a deck and have no other source, with the text shown for them.
- `data/wiki.json`: verified witcher.fandom.com page titles for card, quest, person and place links (Fandom wiki, never Fextralife). Regenerate with `node tools/build-wiki-links.mjs` after adding spots; names without a page link to a wiki search.
- `data/missables.json`: when missable opponents stop being available (see Missed cards).
- `tools/w3lib.mjs`: xml.bundle and w3strings readers. The save reader is `src/gwent-save.js`, shared by the page and the tools.
- `data/witcher3map-markers.json`: marker data from witcher3map.com (CC BY-NC-SA). Map tiles are zoom 0-4 of the witcher3map tile set (CC BY-NC-SA), stored only in the R2 bucket `witcher3-gwent-tiles`; `src/worker.mjs` serves `/tiles/*` from it and nothing depends on GitHub at runtime. The Worker keeps tiles in Cloudflare's cache and browsers keep them for a year, so changed tiles need a new address. They are not in git: `npm run fetch-tiles` downloads them from R2 into `tiles/` for `npm run serve`, and `npm run sync-tiles` uploads that folder to R2. That upload uses `wrangler` and is the one allowed exception to the no-`wrangler`-uploads rule: run it only when the tiles have changed and R2 needs the new version, never as a routine step.

## Missed cards

`data/missables.json` maps missable spot ids to save facts: `lost` (any set = that opponent can no longer be played, except when a fact in the optional `unless` is also set) or `moved` (gone, but the card is elsewhere; `note` says where). The facts come from the game's own gwent quest graphs (`cg100_no_mans_land`, `cg200_skellige`, `cg300_novigrad`, `cg_card_minigame_meta`, `sq306_maverick` .w2phase in `content0/bundles/startup.bundle`; run `strings` on them for the `fact >= 1` conditions). `src/gwent-save.js` `readFacts` reads them; a card is Missed when every source spot is lost. Each rule has a `why` for maintainers, and texts for players: `until` (how long there is still time; required for every missable spot) and `gone` (what happened; required when it has `lost` facts). The build checks both. The buttons under the progress bar open one panel (`lossDlg` in the template) with a Missed and a Missable tab, built from these. Missed is always red with a cross and missable orange with a clock, on tags, card frames and map markers; keep other warnings out of those colours. `docs/card-sources.md` explains every card's source and when it goes away.

## How the save is read

`.sav` = `SNFHFZLC` header + LZ4 block chunks. The decompressed body ends with a `MANU` name table; variables are `BS`/`VL` records that refer to names by u16 index. The card collection is `CR4GwintManager` → `SBCollectionCard` / `SBLeaderCollectionCard` entries of `cardIndex` + `numCopies`. Indices match `def_gwint_cards_final.xml` and `def_gwint_battle_king_cards.xml` in `content0/bundles/xml.bundle`. Geralt's position: `BS universe` → `BS Player` → `VL position Vector` (x/y/z floats, game metres) and the world path in `BS worldInfo` → `VL world String`; `src/gwent-save.js` `readPlayerPosition`, converted to map coordinates by `src/game-coords.js` (scales from the game's minimap_settings.csv, offsets fitted to saved shopkeeper positions). Quest facts are records of `[0x80|len][name]` (names of 64 characters or more: `[0xC0|len&63][len>>6][name]`) `[u16 0][u16 count]` then per entry `[i16 value][f32 time][f32 expiry]`. Names come from `en.w3strings` (v164, per-byte XOR, key hash = `h*31+c`).

Collect 'Em All counts the base game only. The catalog has 143 base card types against the wiki's 120; the difference is cards added in later patches (Emiel, Villentretenmerth, Cockatrice and others), which are still worth collecting.

## Deploying

The site is at https://gwentm.app/, set as a custom domain in `wrangler.jsonc`. The old workers.dev address stays on, because saves and offline maps are stored in the browser per address. The address is also in the canonical link, the link preview (`og:`) tags and the JSON-LD in `src/template.html`, and in `robots.txt` and `sitemap.xml`. The preview picture is `icons/social-2.jpg`, a 1200x630 screenshot of `src/social.html`; chat apps cache it, so give a changed picture a new file name.

`_headers` sets the security headers (CSP) for the static files; a new outside host for pictures or requests must be added there. The site deploys as a Cloudflare Worker from `wrangler.jsonc` (static assets, plus `src/worker.mjs` for `/tiles/*` with the R2 binding `TILES`); only `index.html`, `sw.js`, the manifest, `robots.txt`, `sitemap.xml`, `cards/` and `icons/` are served as assets (see `.assetsignore`). Deploys run `npm run build` themselves; still commit the built `index.html` so the repo stays usable.
