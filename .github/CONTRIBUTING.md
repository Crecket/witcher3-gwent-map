# Contributing

Corrections to card locations and unlock conditions are as welcome as code. [Open an issue](https://github.com/Crecket/witcher3-gwent-map/issues/new/choose) or send a pull request.

## Report a wrong card

Say which card and place it is, what the map shows, and what happened in your game. Mention where you are in the related quest. A `.sav` from that moment helps most, because the map's checks are based on the quest progress stored in it.

## Set up

You need Node.js. The project has no dependencies, so there is no install step.

```bash
npm run build
```

```bash
npm run serve
```

Then open http://localhost:8000. Use the server instead of opening `index.html` from disk, so offline use works too.

### Map tiles

The tiles are not in git. `npm run fetch-tiles` downloads them, but only with a `wrangler` login that can read the project's R2 bucket. Without them everything except the map background works.

## Make a change

1. Edit the files in `src/` or `data/`. Never edit `public/index.html` or `public/sw.js`: they are built.
2. Run `npm run build`.
3. Look at the result in the browser, with and without a save loaded.
4. Run `npm test`. It checks the save reader and the data files, and needs no save of your own.
5. Commit the rebuilt `public/index.html` and `public/sw.js` together with your change.

### Card sources

Places are in `data/spots.json`. When you add or correct one:

- Card names must match `data/cards.json` exactly. Shop cards can start with `(buy) `.
- `needs` lists what has to happen before the card is available. Each entry is met by any one of its save `facts` or owned `cards`; `for` limits an entry to some of the spot's cards.
- Rules for cards that can be lost or that move go in `data/missables.json`.
- If you could not confirm something, say so in one sentence in `unsure`. The page shows it as a ⚠.
- Notes are read by players: keep them plain, without fact or file names.
- Write down the source in `docs/card-sources.md`. The game's own quest files are the best evidence, then a save, then the [Witcher wiki](https://witcher.fandom.com/). Don't use Fextralife.

After adding a place, `node tools/build-wiki-links.mjs` updates the wiki links.

### Check a save from the command line

```bash
node tools/check-save.mjs "path/to/save.sav" --dlc
```

It lists the missing cards and why some are not available yet. It only reads the save, and writes the result to `public/missing.js` for the local page. Without a path it uses the newest save in the usual `gamesaves` folder; set `W3_SAVES` if yours is somewhere else.

## Pull requests

Keep each pull request to one subject, and give commits a short one-line title. Merging to `master` deploys the site.

[AGENTS.md](../AGENTS.md) has the full technical notes: every file, the save format and deployment.
