# Witcher 3 Gwent card map

The easiest way to find and collect every gwent card in The Witcher 3, Hearts of Stone and Blood and Wine. The map shows where to get each card. Load your save and it shows which cards you own, which you can get now and which you have missed.

**Open the map: https://gwentm.app/**

![The Skellige map with a save loaded: 95 of 180 cards owned, gold markers where cards are still missing, and the nearest places listed beside the map](docs/screenshot.webp)

## Features

- **Maps** of White Orchard, Velen and Novigrad, Skellige and Toussaint, with every quest opponent, tournament and shop that gives a specific card.
- **Your save, read in the browser.** The save file stays on your computer. Owned cards are ticked, and Geralt's position sorts places nearest first.
- **What you can get now.** Cards you can't get yet are marked Not yet, with the quests or regions still in the way. Missable cards are flagged, and cards that are gone or have moved say so.
- **My collection.** [Your decks as a picture](https://gwentm.app/collection), your cards over time, your wins on the map and who gave you each random card. Opening a save there adds card numbers, decks and a few totals to the [stats of all players](https://gwentm.app/stats), without a name or the save itself; one switch turns that off and removes them.
- **Opponents' decks.** [Every opponent's deck](https://gwentm.app/players) on easy, normal and hard.
- **Card pictures or a compact list**, per region or for all cards by faction, with links to the [Witcher wiki](https://witcher.fandom.com/).
- **Works offline.** Install it as an app and use "Save map for offline use" to store the map and all card pictures. Every page opens without internet; only the stats of all players need it.

## Load your save

Choose "Load save" and pick a `.sav` file from `Documents\The Witcher 3\gamesaves`.

## Run it locally

You need Node.js; there is nothing to install.

```bash
npm run build
```

```bash
npm run serve
```

Then open http://localhost:8000. The map background stays empty until you have the map tiles; see [CONTRIBUTING.md](.github/CONTRIBUTING.md#map-tiles).

## More

- [CONTRIBUTING.md](.github/CONTRIBUTING.md): how to correct a card or change the page. [Report a wrong card](https://github.com/Crecket/witcher3-gwent-map/issues/new/choose).
- [docs/card-sources.md](docs/card-sources.md): where every card comes from and when it can be missed, with sources.
- [AGENTS.md](AGENTS.md): technical notes on the files, the save format and deploying, also used by coding agents.

## Credits

Map tiles and marker data come from [witcher3map.com](https://witcher3map.com/) (CC BY-NC-SA). The card pictures in `public/cards/` and the links come from [The Witcher Wiki](https://witcher.fandom.com/). The map uses [Leaflet](https://leafletjs.com/). The Witcher 3 is by CD PROJEKT RED; this is an unofficial fan project.

## Licence

The code is under the [MIT License](LICENSE). It does not cover work by others: the map tiles and `data/witcher3map-markers.json` (also built into `public/index.html`) are CC BY-NC-SA, the card pictures in `public/cards/` belong to CD PROJEKT RED, and Leaflet has its own [BSD licence](vendor/leaflet/LICENSE).
