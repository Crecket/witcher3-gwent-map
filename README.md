# Witcher 3 Gwent card map

A map of where to get every gwent card in The Witcher 3 (base game, Hearts of Stone and Blood and Wine), with a save checker that ticks off the cards you own.

Live: https://witcher3-gwent-map.crecketgaming.workers.dev/

## Features

- Maps of White Orchard, Velen/Novigrad, Skellige and Toussaint with every quest opponent, tournament and shop that gives a specific card.
- Load a `.sav` in the browser (nothing is uploaded): owned cards are ticked, cards you can no longer win are marked Missed, and opponents that left are marked Moved with where the card went.
- Geralt's position from the save on the map, with places sorted nearest first.
- Card pictures or a compact list, per region or all cards by faction.
- Links to the Witcher wiki (witcher.fandom.com) for cards, quests, people and places.
- Installable and works offline; "Save map for offline use" stores every map tile.

Saves are in `Documents\The Witcher 3\gamesaves`.

## Develop

Node only, no dependencies.

```bash
npm run build
```

```bash
npm run fetch-tiles
```

```bash
npm run serve
```

Then open http://localhost:8000. `npm run build` writes `index.html` and `sw.js` from `src/` and `data/`; `fetch-tiles` downloads the map tiles from R2 once (needs wrangler logged in).

Check the newest save from the command line:

```bash
npm run check -- --dlc
```

## Layout

- `src/`: page template, save reader (`gwent-save.js`), game-to-map coordinates, service worker template, the Cloudflare Worker.
- `data/`: card sources (`spots.json`), card catalog, card art, missable rules, wiki links, witcher3map markers.
- `tools/`: build, local server, save checker, catalog and wiki-link builders, tile sync.
- `docs/card-sources.md`: how to get every card and when it can be missed, with sources.
- `index.html`, `sw.js`, `manifest.webmanifest`, `icons/`: the built site.

## Deploy

Pushing to `master` deploys the Cloudflare Worker (`wrangler.jsonc`), which runs `npm run build` itself. Map tiles are served from the R2 bucket `witcher3-gwent-tiles`.

## Credits

Map tiles and marker data: [witcher3map.com](https://witcher3map.com/) (CC BY-NC-SA). Card pictures and links: [The Witcher Wiki](https://witcher.fandom.com/). The Witcher 3 is by CD PROJEKT RED; this is a fan project.
