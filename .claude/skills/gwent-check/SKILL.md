---
name: gwent-check
description: Check the user's latest Witcher 3 save for missing gwent cards and say where to get them. Use when the user asks what gwent cards they're missing, to check their save, or for Collect 'Em All progress.
---

1. From the project root, run `node tools/check-save.mjs` (add `--dlc` if the user asks about expansion cards, or a save path if they name one).
2. Report the save name and time, then "have X of Y, missing Z".
3. List missing cards that have a specific source, grouped by region (White Orchard, Velen/Novigrad, Skellige), naming the person or shop and place. Mark missable ones (see `missable` in `data/spots.json`) and put those first.
4. Summarise the "random reward" cards as a count by faction; they come from beating ordinary players for the first time or from merchant stock.
5. Tell the user the local map (`npm run serve`) crosses out owned cards after a reload, unless a newer save was uploaded there. The live site doesn't get this result; they load the save there themselves.

If the script fails on a new save or after a game patch, see "How the save is read" in AGENTS.md. Rebuild `data/cards.json` with `node tools/build-card-catalog.mjs` first.
