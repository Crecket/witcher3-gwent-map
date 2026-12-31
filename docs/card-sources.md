# Where every gwent card comes from

One section per card name in `cards.json`, grouped by faction as in the game, leaders last within each faction. Each section says who gives the card, what has to happen first, when the source goes away, what happens then, and which save facts mark those points. "Wiki" means the witcher.fandom.com page for the card unless another page is named. "Game" means the game's own files in the Steam install: quest graphs (`.w2phase`) in `content0/bundles/startup.bundle` (base game), `ep1.bundle` (Hearts of Stone) and `bob.bundle` (Blood and Wine), shop stocks in `def_loot_shops.xml`, and scripts in `content0/scripts`. Where the wiki and the game disagree, the game wins and the section says so. Anything not confirmed in either is marked "unverified".

## How the common sources work

**Random reward.** Ordinary gwent players (innkeeps, merchants and craftsmen you can challenge) give one card on your first win against each of them. Game: `GiveMerchantRandomGwintCardToPlayerQuest` in `scripts/game/quests/quest_function.ws` picks it at random from a fixed pool of 51 cards you have not yet been given, then sets `merchant_card_<tag>_card_already_given`; after that the player only gives crafting items. The pool: Impenetrable Fog, Biting Frost, Torrential Rain, Clear Weather, Arachas Behemoth, Assire var Anahid, Filavandrel aén Fidháil, Cahir, Celaeno Harpy, Ciaran aep Easnillien, Cockatrice, Crone: Brewess, Dennis Cranmer, two Dwarven Skirmishers, two Dol Blathanna Scouts, two Elven Skirmishers, Emiel Regis, Endrega, Fire Elemental, Forktail, Frightener, Gargoyle, Vampire: Garkain, two Ghouls, Grave Hag, Griffin, Havekar Healer, Havekar Smuggler, Ida Emean aep Sivney, Imlerith, Kayran, Toruviel, Nekker, Philippa Eilhart, Plague Maiden, Renuald aep Matsen, Riordain, Rotten Mangonel, Shilard Fitz-Oesterlen, Siege Tower, Stefan Skellen, Vanhemar, Vattier de Rideaux, Villentretenmerth, Vreemde, Vrihedd Brigade Recruit, Wyvern. There are far more ordinary players than pool cards, so none of these can be missed. The map marks the players a save has beaten; see "Ordinary players" below. Script quirk: the pick uses `RandRange(size - 1)`, so the last entry in the remaining list is never chosen while more than one card is left; it does not stop you finishing the pool.

**Starter decks.** A new game gives the Northern Realms deck (two of each weather card, Ves, Keira Metz, Síle de Tansarville, Sabrina Glevissig, Sheldon Skaggs, Dethmold, Prince Stennis, two Trebuchets, two Poor Fucking Infantry, Redanian Foot Soldier, two Ballistae, three Kaedweni Siege Experts, Siegfried of Denesle, two Blue Stripes Commandos, Dun Banner Medic, leader Foltest: King of Temeria), plus Yarpen Zigrin and a second Redanian Foot Soldier. Game: deck collection `North`, difficulty 1, in `def_gwint_decks.xml`. The other factions' starter leaders (Emhyr: His Imperial Majesty, Francesca: Pureblood Elf, Eredin: Commander of the Red Riders) are the leaders of the empty `Nilf`, `scotial` and `nml` collections; they come when that faction's deck unlocks (the unlock itself is engine code, not checked).

**Skellige starter deck (Blood and Wine).** Game: `UnlockSkelligeGwentDeck` in `quest_function.ws` gives Mardroeme, Hjalmar, Holger Blackhand, Madman Lugos, Donar an Hindar, Udalryk, Birna Bran, Blueboy Lugos, Svanrige, Berserker, Young Berserker, three Clan an Craite Warriors, Clan Tordarroch Armorsmith, Clan Heymaey Skald, two Light Longships, two War Longships, two Clan Brokvar Archers and a Clan Drummond Shield Maiden, sets `skel_gwint_base_deck_given` and unlocks the deck (leader Crach an Craite). `cg700_card_game` calls it once you hold the item `cg700_base_deck`, which Count Martin Monnier hands over (scene `cg700_01_meeting_monnier`). Wiki (Gwent: Never Fear, Skellige's Here): also when you first win a Skellige card from a random player.

**Toussaint innkeeps (Blood and Wine).** Every innkeep in Toussaint uses one shop, `_EP2_store__Innkeeper` (game: bob `def_loot_shops.xml`; entities shop_02_crossing, shop_18_cocatrice_inn, shop_19_rafstmen_village, shop_25_tournament_meadows, shop_31_trappers_village, shop_37_city_west, shop_53_foxhollow and Hugo Monnart in mq7021). Its stock is random: 90 entries, each with a weight, that add up to 100 (55 gwent cards of 0.27 each, so about 15%), and 60 to 70 draws, which makes about 8 to 10 gwent cards at a time. Base-game shops use `chance="-1"` instead, which always gives the item. The script also hides cards you already have the maximum of (`ClearGwintCards`). It can stock most base-game shop cards, and the ones it never has (such as Catapult, Decoy and Scorch) are sold by shops that don't go away, so with Blood and Wine installed no base-game shop card can be missed. The one they lack, Foltest: Lord Commander of the North, stays with Bram in White Orchard.

## Collect 'Em All

The quest and the Card Collector achievement count items, not cards: `OnItemAdded` in `inventoryComponent.ws` collects the name keys of every item tagged `GwintCollectorAchievement`. Those are 119 cards (`collect` in `data/cards.json`), all from the base game; the other 24 base cards are the starter decks'. When enough are owned the script gives the achievement and sets `gwint_all_cards_collected`, which the quest (`cg_card_minigame_meta`) waits for.

**It can't finish in version 5.02.** The script starts its list with three times each of `gwint_name_emhyr`, `_foltest`, `_francesca` and `_eredin`, because all leaders of a faction shared one key. The three Eredin items now have keys of their own (`gwint_name_eredin_bronze`, `_silver`, `_gold`), so they are added on top: 122 names wanted, 119 obtainable. The author of the mod [Missing Gwent Cards Tracker And Trader Remaster](https://www.nexusmods.com/witcher3/mods/13133) gives the same numbers and says the mod completes both; [Brothers In Arms](https://www.nexusmods.com/witcher3/mods/11260) works around it too, by giving those three items the old key during the check. Brothers In Arms works: its `bia_gwint_functions.ws` (4.2.0) wraps `OnItemAdded` and gives the three items the key `gwint_name_eredin` while it runs, so 119 names are wanted, and a player's saves of 29 December 2026 go from 118 cards without the fact to 119 with it, without extra leader stacks. It only counts when a counted card is added, so it does nothing for someone who already had all 119. Its three added cards (`witch_hunter`, `ballista_officer`, `siege_tower2`) don't have the quest's tag. The other mod was not tested. `check-save.mjs` says so once a save has all 119 without the fact. The page then shows a box, which opens `bugDlg` with the mods. Remove them when a patch fixes the check.

No card can fill the gap: the three missing names are all `gwint_name_eredin`, which no counted item has any more. Extra stacks could in theory: the script counts the bronze, silver and gold leaders of the four base factions once per inventory stack instead of once per name, so three extra stacks of any of them make 122, and picking up one more counted card would then run the check. Replaying the script on the item definitions gives 119 of 122 for one of every card, and exactly 122 with three extra Eredin stacks; three extra stacks of an ordinary card change nothing. It would also pass with an ordinary card missing, so anything built on this has to check all 119 itself. Normal play doesn't seem to make such stacks. In 33 saves the only items Geralt holds in several stacks are full ones (Viziman Champion, limit 5) and mutagens, probably because one is equipped, so normal saves don't show whether unfilled stacks (cards have `stackable="20"`) stay apart. An edited save does: see below. Editing a save can put them in without shifting its tables of absolute offsets, by overwriting the 30-byte records of junk items with a leader's; the game (5.02, with script mods) loaded such a save with 60 extra leader stacks, and a new save made from it still had all 60 as separate stacks. It works: winning Clear Weather, which has no `GwintCollectorAchievement` tag, did nothing, and buying the cards of the Arinbjorn innkeep, which do have it, finished the quest and unlocked Card Collector in Steam at once (PC, 2026-12-26). That save had far fewer than 119 cards, so the extra stacks did it. Brothers In Arms was installed, which lowers the number wanted from 122 to 119; the save counted 124 before the purchase, so it passes without the mod too (seen later, below). Setting the fact in a save could at most finish the quest, not give the achievement.

**Items, not the collection.** `NewGamePlusInitialize` in `playerWitcher.ws` removes every item tagged `GwintCard` and leaves the collection alone, so in New Game Plus the quest starts at 0 while the deck is full. Extra stacks can't make up for that. `cardItems` in `src/save-fix.js` reads the items, and the page and `check-save.mjs` say when fewer than 119 count. In 192 saves items and collection agree, except in saves of 2017 to 2019 with a full collection and 16 to 35 counted cards (the cause there is not known; the fact `NewGamePlus` was not found in them), and in saves with a few cards at most, where a shop's stock is taken for Geralt's inventory; "Fix my save" refuses those.

Replaying the script on the newest of those saves, on 30 December 2026: 119 of 122 as it is, 122 of 122 after the fix, both by the unmodded rules. So the fix doesn't lean on the mod: all Brothers In Arms does is lower the number wanted from 122 to 119 while the script runs, and the fixed save meets the higher number. Seen in the game without mods on 31 December 2026 (PC, 5.02, `Mods` and `DLC` moved away, the saves record 0 mods): a save with 118 cards and four extra leader stacks (the fourth in place of the missing card), without `fix_for_gwent_achievement_bug_121588`, loaded with the quest still active. After an item was picked up, `gwint_all_cards_collected` was set and the quest was `JS_Success`. The achievement could not be seen, because this player already had it. Not tried: a save with all 119 cards and the page's own three stacks, which reaches the same 122.

The page offers this as "Fix my save" (`src/save-fix.js`). Three extra stacks only make up for the three names without a card, so in the unmodded game a save with fewer than 119 cards stays short until the last one. Best done before the last card, as someone with all of them may have nothing left to buy or win. For a save that has all 119 the copy also renames the fact `fix_for_gwent_achievement_bug_121588`: while that is missing the script counts on every added item, not only on cards, and then sets it again. Seen in the game on 26 December 2026: a copy with the extra stacks and without that fact finished the quest on picking up an ordinary item (reported by the player, no save made afterwards; Brothers In Arms installed, fewer than 119 cards owned). The copy had only the .sav, so the game also loads a save without its .json and .png. With Brothers In Arms only 119 names are wanted, so the page doesn't offer the stacks to its users before they have every card. The game takes a save's date from its file name (`ManualSave_<playthrough>_<date>_<time>.sav`: year<<20 | month-1<<15 | day-1<<10, and hour<<22 | minute<<16 | second<<10 | ms, in hex); it is not in the file.

The PC debug console has `addfact(gwint_all_cards_collected)` for the quest and `achieve(EA_GwintCollector)` for the achievement; player reports on whether they work are mixed. The second calls the same `AddAchievement` as the card check. Steam's part is no obstacle: its schema for the game (`appcache/stats/UserGameStatsSchema_292030.bin`) has no progress rule or write restriction on any of the 78 achievements, so the game alone decides, and another achievement did unlock on 5.02 with script mods installed.

## Copies

`data/copies.json` counts the copies in the starter deck plus the limit of each separate item (`max_card_<n>` in `def_item_gwint.xml`, where shops stop selling). With one for every other card this makes 199 base-game and 55 expansion cards. New Game Plus can give more, so the page never counts above the maximum.

## Neutral

### Decoy
Bought. Game: Elsa (`Innkeeperess_Prologue`, White Orchard, prologue only), the Crow's Perch quartermaster (`Barons_Quartermaster`) and the Seven Cats Inn innkeep (`Seven_Cats_Inn`). Wiki agrees. Not missable: the quartermaster and Seven Cats stay all game.

### Commander's Horn
Bought. Game: Inn at the Crossroads innkeep (`Crossroads_Innkeeper`), Marquise Serenity at the Passiflora, Stjepan at The Alchemy (`Innkeeper_Stjepan`), the Hearts of Stone circus merchant. Also the Lindenvale innkeep (the generic innkeeper in the Lindenvale inn, `nml_midcotts_inn` spawn tree, uses `Crossroads_Innkeeper`). Not missable.

### Scorch
Bought. Game: Cunny of the Goose innkeep (`Gooses_Cunt_Barkeep`), Jonas at The New Port in Kaer Trolde (`Kaer_Trolde_Inn`), Urialla Harbor innkeep (`Tuiseach_Inn`). Wiki agrees. Not missable.

### Biting Frost
Two in the Northern Realms starter deck, one from the random pool. Game: `def_gwint_decks.xml` and the pool. Wiki agrees. Not missable.

### Impenetrable Fog
Two in the starter deck, one from the random pool. Same sources as Biting Frost. Not missable.

### Torrential Rain
Two in the starter deck, one from the random pool. Same sources as Biting Frost. Not missable.

### Clear Weather
Two in the starter deck, one from the random pool. Same sources as Biting Frost. Not missable.

### Geralt of Rivia
Won from Thaler at the Seven Cats Inn, Novigrad. Precondition: A Deadly Plot finished (`sq315_fdb_quest_complete`). If you beat Roche first, the game sets `cg300_talar_omitted` and Thaler becomes his own quest, Gwent: Playing Thaler; otherwise he is part of Gwent: Old Pals after Roche. Game: `cg_card_minigame_meta`, phases "Talar" and "Talar Standalone". When Thaler dies in Reason of State (`mq3035_fdb_roche_talar_dead`), the gwent dialog is cut and layer `cg100_talar_card_locker` shows the card in a locker at the Seven Cats Inn. A Deadly Plot fails when you sail to the Isle of Mists without finishing it (`q402_escort_completed`, checked in `sq315_talar`; guides agree). Both Thaler phases wait for `sq315_fdb_quest_complete`, and Reason of State needs that quest too, so the card is then lost. The waits and the failure were traced through the graph links; no player report was found. Bug: in the Old Pals branch the objective then waits for `gwint_card_barclay` instead of the Geralt card and never completes (game graph; the wiki also reports the objective not resolving). `cg300_talar_omitted` does not make Thaler unavailable. Wiki: Thaler during Gwent: Old Pals or Gwent: Playing Thaler. Two indices (7 and 26) share this name; 26 is a leftover duplicate and the save only needs one.

### Vesemir
Won from Vimme Vivaldi at the Vivaldi bank, Hierarch Square, Novigrad: the first opponent of Gwent: Big City Players (unlocks on `cg_vimme_vivaldi_discovered`). Game: `cg300_novigrad` phase "Vimme Vivaldi". Wiki agrees. Not missable.

### Yennefer of Vengerberg
Won from Stjepan, innkeep of The Alchemy in Oxenfurt, Gwent: Playing Innkeeps. Unlocks once `cg_stjepan_discovered` or `q001_talked_about_stjepan` is set. Game: `cg_card_minigame_meta` phase "Stjepan". Wiki agrees. Not missable.

### Cirilla Fiona Elen Riannon
Won from the Scoia'tael merchant camped in the woods west of Novigrad during Gwent: Big City Players. Game: `cg300_novigrad` phase "Scoia'teal Trader" runs independently of Dijkstra; if the quest is no longer active or the game has ended (`witcher3_game_finished`) the game still hands you Ciri after the win. Wiki agrees. Not missable. Two indices (10 and 27) share this name; one is enough.

### Triss Merigold
Won from Lambert, Gwent: Old Pals (after Roche, and after Thaler when A Deadly Plot was done). Wiki and the spot note: Lambert is in Novigrad only during Following the Thread (Seven Cats Inn until the Vienne scene, then the Nowhere Inn until Ugly Baby), otherwise at Kaer Morhen. Game: `cg_card_minigame_meta` phase "Lambert": a gwent win against him during No Place Like Home (`q401_lambert_defeated_in_gwint`) also gives Triss. When he dies in The Battle of Kaer Morhen (`q403_lambert_dead`), when Keira saved him and the battle is over (`q403_completed` with `q403_keira_saved_lambert`), or when the game ends (`witcher3_game_finished`), layer `cg300_lamberts_card_locker` shows the card in the Kaer Morhen keep: a small chest by the beds in the main hall (gamerguides.com). If he survives, he can be played at the funeral: `q403_burial` ("Companions") starts his ordinary dialogue `lambert_default` after his own scene, and `cg_card_minigame_meta` only ends the gwent when `q403_completed` is set as well as `q403_keira_saved_lambert`. Read from the game files, not tried in the game. Never lost.

### Dandelion
Won at the Vegelbud masquerade in A Matter of Life and Death: the third of three games against the card master (Monsters deck). Game: `sq301_dawn_estate`: NilfNormal then ScoiaNormal then NMLNormal, facts `sq301_cards_won1..3`; a loss allows a retry. Lost for good when you leave the estate (`sq301_tr_left_dawn_for_good`: `sq301_events_after` despawns the card master with the rest of the party), when the party phase ends (`sq301_completed`) or the quest fails (`sq301_failed`), which also happens when you sail to the Isle of Mists first (`q402_escort_completed`; guides agree); no failsafe exists, and `cg_card_minigame_meta` treats it as missed. No other source. Wiki agrees.

### Zoltan Chivay
Won from Aldert Geert at the White Orchard inn, the gwent tutorial; he also gives the Gwent Almanac (game: reward `cg_academic`). He is gone once you collect the griffin reward: `q002_emhyr` then removes `q001_academic.w2comm` and sets `q002_inn_brawl_started`, which stays set in later saves. Game: `bugfixing_phase` "Missing Zoltan Card" puts the card into container `q001_academic_book_container` if you have none. Wiki: found under the Hanged Man's Tree in Velen, with Aldert's body and book. Patch 5.02 (26 November 2026) fixed the card not appearing there. So the card moves, never lost.

### Emiel Regis Rohellec Terzieff
Random pool only (game). Wiki agrees. Added in a patch; counted by Collect 'Em All in version 5.02. Not missable.

### Villentretenmerth
Random pool only (game). Wiki agrees. Patch card, counted by Collect 'Em All in version 5.02. Not missable.

### Mysterious Elf
Won from Gremist north of Gedyneith, Gwent: Skellige Style, after Ermion. Game: `cg200_skellige` phase "Gremista" gives `gwint_card_avallach` and sets `cg200_gremista_gwint_unlocked`; winning him unlocks Madman Lugos. He only plays after Practicum in Advanced Alchemy (`sq205_alchemist`), as the wiki says: his default dialogue (`master_alchemist_gremista_default`), which holds the gwent choice, starts only on the fact `gremista_dd_start` (`skellige_shops_and_craftsmen`), and that quest sets it at its end. Walking up to him before that starts the quest and sets `gremista_dd_stop`. No loss condition in the game graph. Not missable.

### Olgierd von Everec (Hearts of Stone)
Won from Shani in her default dialogue (deck `Shani`), fact `cg600_won_card_from_shani`. Game: `quest_npcs_default_dialogues_ep1`. Failsafe: `ep1_bugfixes` phase "cg600_gwent" waits for the Hearts of Stone finale (q605 journal success) and, if you have no Olgierd card, shows layer `cg600\shani_card` (position from the level: map about [153.4, 163.4], Oxenfurt). Wiki: also found at the top of Shani's Clinic after the main questline. Never lost.

### Gaunter O'Dimm (Hearts of Stone)
Won from Robert Hilbert, the gambler at the Borsodi auction banquet in Open Sesame!. Game: `q603_bank` phase "Gambler" (`deckName=Gambler`), sets `q603_gambler_lost_in_gwent` and gives `gwint_card_mrmirror`. Failsafe: after the auction (`q603_auction_done`) without the card, `ep1_bugfixes` sets `q603_gamblers_card_failsafe_unlocked` and waits for you to obtain it; the fact is used in the circus camp merchant's dialogue scene. He sells it: the circus merchant's shop scene (`shop_circus_camp_merchant_01`) adds `gwint_card_mrmirror` to his stock through a `ShopQuestItemManager` entry gated on the failsafe fact, and `q603_gamblers_card_picked_up` is set once you have it. Wiki: won from Hilbert.

### Gaunter O'Dimm: Darkness (Hearts of Stone)
Bought: one from Dulla kh'Amanni at Upper Mill (`Ofir_merchant`), two from the circus camp merchant (`Circus_camp_merchant`). Game and wiki agree. Dulla's camp stand (`mq6001_ap_merchant_camp`, layer `mq6001\merchant\actionpoints`) is at map about [239.6, 213.5]. Not missable.

### Cow (Hearts of Stone)
Found on a box upstairs in the barn in Brunwich, any time (wiki; easiest during Dead Man's Party). Game: container `q602_gwent_cow_card` (ep1 `def_loot_quests.xml`), level position map about [246.1, 197.2], game position [2244.4, 2528.9, 7.2]. Not missable.

The card itself has no quest condition: no quest graph names its layer, `q602_initialization` (which hides the wedding's layers at the start) does not list it, and a save near Brunwich with no `q602` quest started lists the layer as loaded with `isVisible` 1. The barn's own doors (`q602_barn_door_left` and `_right`) have `initiallyOpened`, and both ladders (game [2250.6, 2527.5] and [2262, 2536.8]) are always there.

The way in: `q602_barn_ladder_2` (game [2250.6, 2527.5]) stands outside and leads up to the attic with the card. It is in the layer of the barn itself, its two interaction points are on by default, it has no `associatedDoorTag`, and `W3LadderInteraction` has no other condition. Only `q602_wedding` switches it, during the wedding. The barn's big doors (game [2274.7, 2528.7]) also start open, and only `q602_wedding` and `q602_romance` change them. Brothers In Arms changes neither the layers nor these door steps. A player who thought the building was shut had probably tried the village house in the same yard (game [2244, 2499.1], 30 m south of the card), which is `lockedByKey` without a tag, so no quest opens it. The yard has a main gate and a side gate, both opened by `mq6001_ofir_merchant` during the race. Not tried in the game.

### Bovine Defense Force (Hearts of Stone)
Not a collectible card: it is summoned when the Cow leaves the battlefield (wiki). It will always show as missing in the save checker.

### Skellige Storm (Blood and Wine)
Won (fixed card via `GiveSpecificGwentCardViaMerchantQuest`) from the Tourney Grounds armorer (shop_12), the Tourney Grounds barber (shop_14) and the Beauclair Port butcher (shop_22). Game: `bob_shops_and_craftsmen`. Also in the loot of container `mq7001_card_container` (bob `def_loot_quest.xml`) and in `sq701_tournament_backup`. Wiki lists the three players. Not missable.

### Roach
Bonus card (`dlc: bonus` in `cards.json`), not part of any collection quest; ignored by the tools.

## Northern Realms

### Vernon Roche
Won from Haddy (Hadko), a boy in Midcopse, Gwent: Velen Players. Game: `cg100_no_mans_land` phase "Prodigy" unlocks (`cg100_prodigy_unlocked`) after you beat the Boatwright or the Old Sage, which in turn unlock after the Baron phase. No loss condition. Wiki agrees.

### John Natalis
Reward from Zoltan in A Dangerous Game (Rosemary and Thyme, Novigrad) if you take the cards (`sq310_fdb_cards_taken`; reward `sq310_gwint_cards` = Fringilla, Natalis, Isengrim) instead of the crowns (`sq310_coins`). It starts after A Poet Under Pressure: `q305_despawn_manin_npcs_after_end` brings Zoltan back for it (`q305_completed`). Game: `sq310_dangerous_game`. Backup: in The Great Escape the Prison Warden (`q310_wh_officer`) is given every one of the three you lack (`q310_pregeels_new`), so you loot them from his body. Wiki agrees. Not missable, since The Great Escape is a required main quest.

### Esterad Thyssen
Won from Dijkstra at his bathhouse, Gwent: Big City Players, after Vivaldi and Serenity and once `dijkstra_met` is set. Game: `cg300_novigrad` phase "Dijkstra". If Dijkstra dies (`mq3035_fdb_dijkstra_dead`), Roche and Thaler die (`mq3035_fdb_roche_talar_dead`), Dijkstra's leg is broken in Blindingly Obvious (`q310_dijkstras_other_leg`) or the game ends (`witcher3_game_finished`), the failsafe gives Esterad Thyssen and Francesca: The Beautiful automatically once the Dijkstra step is reached. Never lost. Guides: he is away from Final Preparations on. Patch 1.04 notes mention the failsafe. Wiki: won from Dijkstra.

### Philippa Eilhart
Random pool only (game). Wiki agrees. Not missable.

### Thaler
Bought from the Arinbjorn innkeep, Skellige. Game: `Arinbjorn` stock (Thaler, Crone: Whispess, Fiend, Arachas). Wiki agrees. Not missable.

### Ves
Northern Realms starter deck (game, wiki).

### Siegfried of Denesle
Starter deck.

### Yarpen Zigrin
Given on a new game together with the starter deck (game: added alongside the starter in the new-game setup; wiki "part of the base deck").

### Sigismund Dijkstra
Won from the Bloody Baron at Crow's Perch, the first opponent of Gwent: Velen Players. Precondition: `cg_baron_discovered`. Game: `cg100_no_mans_land` phase "Baron". He stays until Return to Crookback Bog ends (`q107_complete` or `q107_failed`) or the story moves past it (`q402_escort_completed`, set in the "fail story sidequests" step when you leave for the Isle of Mists). If you promised to help the children (`q105_will_help_children`) the game waits further until the hanging is reported (`q107_baron_hanged`) or the quest fails. Family Matters alone does not end it, but he then leaves Crow's Perch for Downwarren (gamerguides.com); he does not play there: `q107_swamps` starts at `q103_family_found`, and its phase "baron in burrows" sets `baron_dd_stop` before it places him in the village. `baron_dd_start` only comes after `q107_complete`, when the gwent is over too. In 12 sampled saves of one playthrough, `baron_dd_stop` is set together with `q107_burrows_massacre` for as long as he waits there. Then the gwent dialog is cut and layer `cg100_barons_card_locker` shows his notes (`cg100_barons_notes`) with the card in his office; picking them up gives the card and unlocks the other Velen players. Never lost. Wiki agrees (note on patch 1.20).

### Keira Metz
Starter deck.

### Síle de Tansarville
Starter deck.

### Sabrina Glevissig
Starter deck.

### Sheldon Skaggs
Starter deck.

### Dethmold
Starter deck.

### Prince Stennis
Starter deck.

### Trebuchet
Two copies (indices 120, 121), both in the starter deck.

### Poor Fucking Infantry
Starter deck (two in the deck list), plus bought from the Midcopse merchant (`Mouths_Shopkeeper`) and the Lindenvale merchant (`Midcotts_trader`). Game; the wiki agrees on the merchants. Not missable. Note: the game's store names are swapped relative to the villages: `Mouths_Shopkeeper` is Midcopse (its notice board is `mouths_notice_board`) and `Midcotts_trader` is Lindenvale; the wiki's per-village lists match this.

### Crinfrid Reavers Dragon Hunter
Bought from Elsa (prologue only) or Bram in White Orchard, the Midcopse merchant and the Claywich merchant (`Glinsks_Trader`). Game and wiki agree. Not missable.

### Redanian Foot Soldier
Starter deck, plus the extra one given on a new game.

### Catapult
Bought from Elsa (prologue only) or Bram, Marquise Serenity at the Passiflora, the circus merchant (Hearts of Stone). Not missable.

### Ballista
Two copies, both in the starter deck.

### Kaedweni Siege Expert
Three in the starter deck. Sold by nobody: the old spot entry listing it at the Inn at the Crossroads was wrong (the Crossroads sells Siege Engineer).

### Blue Stripes Commando
Two in the starter deck; also sold by Elsa (prologue only) or Bram, the Crow's Perch quartermaster and the Midcopse merchant. Not missable.

### Siege Tower
Random pool only (game). Wiki agrees.

### Dun Banner Medic
Starter deck.

### Foltest: King of Temeria
Leader of the starter deck.

### Foltest: Lord Commander of the North
Bought from Elsa (`Innkeeperess_Prologue`) at the White Orchard inn or from Bram (`Griffon_merchant`) in White Orchard village. No other shop stocks it (not even the Toussaint innkeeps). Elsa is gone once you leave White Orchard (`q002_prologue_point_of_no_return`). Bram stays: his shop phase in `prologue_shops_and_craftsmen` only checks `prologue_griffon_merchant_activate`, and saves show his stock after the prologue: in a 5.02 playthrough his last two gwent cards were bought in White Orchard after leaving it, and a 2017 playthrough still had Lord Commander in the same shop at the end of Blood and Wine. Players (gosunoob.com comments, 2015, added in patch 1.04) and guides report buying the card from him after the prologue. A few 2015 comments saw no cards at him. Not lost.

### Foltest: The Siegemaster
Won from the Nilfgaardian nobleman (`prologue_palace_gwint_player_01`) in the Royal Palace garden at Vizima. Not missable. Game: `persistent_content`, phase `Vizima`, waits until Geralt is in the palace world and `q002_talked_to_yennefer` is set, then switches on his spawn set and his gwent dialogue. The first win sets `prologue_palace_gwint_player_01_defeated` and gives `foltest_silver`; losing leaves the dialogue open. That is the only quest graph in the base game that names him or his spawn set, so nothing removes him, and his spawn set has no hours. When Geralt is sent to Velen, `q002_emhyr` enables and shows the palace's signpost (`Vyzima castle entrance`, block 56), and no graph disables it afterwards. After the main story `q505_reseting_world_state` hides only the epilogue's layers in the palace, not his (`quests\gwint`). Quest Compendium also says you can fast travel back to him at any point, and rpggames.cz that he appears after the talk with Yennefer; gamingpromax.com says he leaves later in the story, without naming a quest, which the game files contradict. The trip was not tested in the game.

### Foltest: The Steel-Forged
Won from Bernard Tulle, the first opponent in High Stakes at the Passiflora (reward `sq306_01`). Preconditions: the burning scene in Pyres of Novigrad, a strong enough card collection and 1000 crowns (see "When opponents and regions open"). The notice is not needed. Game: `sq306_maverick`. Each opponent you beat gives his card; a loss knocks you out (if you did not agree to Sasha's plan, a loss fails the quest). `sq306_completed` is set on every ending, after which no card can be won. The wiki adds that leaving the Passiflora mid-tournament fails it, and that Blindingly Obvious can fail it. Guides say this happens when that quest is active and Triss is met outside the Passiflora; `sq306_maverick` has no such check and no first-hand report was found.

### Foltest: Son of Medell (Hearts of Stone)
Bought from the circus camp merchant near Carsten (`Circus_camp_merchant`). Game and wiki agree. Not missable.

## Nilfgaard

### Letho of Gulet
Won from the Boatwright in Oreton, Gwent: Velen Players, after the Baron phase. Game: `cg100_no_mans_land` "Boat Builder". No loss condition. Wiki agrees.

### Menno Coehoorn
Won from the Inn at the Crossroads innkeep, Gwent: Playing Innkeeps. Game: `cg_card_minigame_meta` "Crossroads Innkeeper". No loss condition. Wiki agrees.

### Morvran Voorhis
Won from Marquise Serenity at the Passiflora, Gwent: Big City Players, after Vivaldi. Game: `cg300_novigrad` "Serenity" (`gwint_card_moorvran`). No loss condition. Wiki agrees.

### Tibor Eggebracht
Won from Olivier, innkeep of the Kingfisher, Gwent: Playing Innkeeps. Game: `cg_card_minigame_meta` "Olivier". Olivier dies in Now or Never if you help the two mages and lives if you don't (gamebanshee.com, almarsguides.com). If Geralt sees it (`q309_saw_olivier_dead`), layer `cg300_oliviers_card_stash` shows the card in the room next to the bar; a replacement innkeep then plays ordinary games (random rewards) and sells no gwent cards (`_store__Kingfisher_replacement`). Players in 2015 reported no box; nothing later was found. Never lost. Wiki agrees.

### Albrich
Bought from the Crow's Perch merchant (`Barons_Village_Trader`); also the Devil's Pit merchant (game: `mq1060_merchant` uses `Barons_Village_Trader`). Also every Toussaint innkeep. Not missable.

### Assire var Anahid
Random pool only.

### Cynthia
Bought from the Crow's Perch quartermaster (`Barons_Quartermaster`); also every Toussaint innkeep. The quartermaster stays after the Baron leaves (not traced in detail; the wiki raises no warning). Not missable as far as known.

### Fringilla Vigo
A Dangerous Game reward, or looted from the Prison Warden in The Great Escape; see John Natalis. Not missable.

### Morteisen
Bought from the Midcopse merchant (`Mouths_Shopkeeper`); also every Toussaint innkeep. Not missable.

### Rainfarn
Bought from the Lindenvale merchant (`Midcotts_trader`); also every Toussaint innkeep. The old spot entry put it at Midcopse, which was wrong. Not missable.

### Renuald aep Matsen
Random pool only.

### Rotten Mangonel
Random pool only.

### Shilard Fitz-Oesterlen
Random pool only.

### Stefan Skellen
Random pool only.

### Sweers
Bought from the Claywich merchant (`Glinsks_Trader`): a trader caged by deserters southeast of Boatmakers' Hut (encounter `lw_cp13_renegade_encampment`). Open the cage (`lw_cp13_cage_door_opened`); he walks to Claywich and his shop opens when he arrives or when `lw_cp13_completed` is set. No story event removes him, so there is no lost fact; the risk is the encounter bugging: the cage key can fail, or he never arrives or won't talk (player reports, 2015 to 2019). Every Toussaint innkeep also sells Sweers.

### Vanhemar
Random pool only.

### Vattier de Rideaux
Random pool only.

### Vreemde
Random pool only.

### Cahir Mawr Dyffryn aep Ceallach
Random pool only.

### Puttkammer
Bought from the Claywich merchant; see Sweers. Also every Toussaint innkeep.

### Etolian Auxiliary Archers
Bought from the Lindenvale merchant and the Claywich merchant; also every Toussaint innkeep. Not missable.

### Black Infantry Archer
Bought from the Lindenvale merchant and the Claywich merchant; also every Toussaint innkeep. Not missable.

### Heavy Zerrikanian Fire Scorpion
Bought from the Lindenvale merchant; also every Toussaint innkeep. Not missable.

### Zerrikanian Fire Scorpion
Bought from the Crow's Perch merchant (or the Devil's Pit merchant, same store); also every Toussaint innkeep. Not missable.

### Impera Brigade Guard
Bought from Cunny of the Goose, the Seven Cats Inn, the Crow's Perch merchant and the Inn at the Crossroads (or the Lindenvale innkeep, same store); also Toussaint innkeeps. Not missable.

### Nausicaa Cavalry Rider
Bought from the Crow's Perch quartermaster, the Crow's Perch merchant and the Inn at the Crossroads; also Toussaint innkeeps. Not missable.

### Siege Engineer
Bought from the Inn at the Crossroads innkeep (or the Lindenvale innkeep, same store); also Toussaint innkeeps. Not missable.

### Young Emissary
Bought from Cunny of the Goose and the Seven Cats Inn; also Toussaint innkeeps. Not missable.

### Siege Technician
Bought from the Golden Sturgeon innkeep and the circus merchant (Hearts of Stone); also Toussaint innkeeps. Not missable.

### Emhyr var Emreis: His Imperial Majesty
Starter leader of the Nilfgaard deck.

### Emhyr var Emreis: Emperor of Nilfgaard
Bought from the Inn at the Crossroads innkeep (or the Lindenvale innkeep, same store); also Toussaint innkeeps. Not missable.

### Emhyr var Emreis: The White Flame
Given on finishing Gwent: Skellige Style. Game: `cg200_skellige` gives `gwint_card_emhyr_silver` once both the Sjusta and the Madman Lugos branches are done (an And block; the Lugos branch also completes when you pick up his card from the locker). Never lost.

### Emhyr var Emreis: The Relentless
Won from Sasha (Carthia van Canten) in High Stakes (reward `sq306_02`). See Foltest: The Steel-Forged for the conditions. Lost with `sq306_completed` if not won.

### Emhyr var Emreis: Invader of the North (Hearts of Stone)
Bought from the circus camp merchant. Not missable.

## Scoia'tael

### Eithné
Won from Zoltan at Rosemary and Thyme, the first opponent of Gwent: Old Pals. Game: `cg_card_minigame_meta` "Zoltan"; no loss condition and no start condition of its own, so he is playable once `q304_dandelion` (Broken Flowers) ends and puts him there for good (`q304_completed`, `zoltan_dd_start`). He is away while `zoltan_dd_stop` is set (during The Play's the Thing and A Poet Under Pressure). Wiki agrees.

### Saesenthessis
Won from Vernon Roche at the Temerian Partisan Hideout, Gwent: Old Pals, after Zoltan. Game: `gwint_card_saskia`. If Roche dies in Reason of State (`mq3035_fdb_roche_talar_dead`), layer `cg300_roches_card_stash` shows his notes (`cg300_roches_list`) with the card at the hideout. Never lost. He is away during parts of An Eye for an Eye and A Deadly Plot (gamebanshee.com).

### Isengrim Faoiltiarna
A Dangerous Game reward, or looted from the Prison Warden in The Great Escape; see John Natalis.

### Iorveth
Reward for the Skellige side quest Shock Therapy. Game: `mq2039_vow_of_silence` (journal `mq2039vowofsilence`, titled Shock Therapy) gives `gwint_card_iorveth` with `AddItemQuest` at the end, next to the `mq2039_01_completed` reward. Not missable as far as known.

### Dennis Cranmer
Random pool only.

### Milva
Won at the Vegelbud masquerade (A Matter of Life and Death), first game, Nilfgaard deck (`sq301_cards_won1`). Lost with `sq301_completed` or `sq301_failed`; see Dandelion.

### Ida Emean aep Sivney
Random pool only.

### Filavandrel aén Fidháil
Random pool only.

### Yaevinn
Won from Sjusta at Kaer Trolde Harbor, Gwent: Skellige Style, after Crach (or after Draug is auto-given). Game: `cg200_skellige` "Sjusta"; no loss condition. With Blood and Wine installed, losing to him sets `cg200_sjusta_active` and the win can be completed later (`cg200_sjusta_defeated`). Not missable.

### Toruviel
Random pool only.

### Riordain
Random pool only.

### Ciaran aep Easnillien
Random pool only.

### Barclay Els
Bought from the Golden Sturgeon innkeep and the circus merchant (Hearts of Stone); also Toussaint innkeeps. Wiki: also a possible reward in Till Death Do You Part (Blood and Wine); game: `mq7001_rest_in_peace` checks for Barclay or Bruxa at that step. Not missable.

### Havekar Smuggler
Bought from the Kingfisher and the Seven Cats Inn, one from the random pool, and the circus merchant; also Toussaint innkeeps. Not missable.

### Vrihedd Brigade Veteran
Bought from Stjepan and the Kingfisher, and the circus merchant; also Toussaint innkeeps. Not missable.

### Dol Blathanna Scout
One bought at the Golden Sturgeon, two from the random pool; also the circus merchant and Toussaint innkeeps. Not missable.

### Dwarven Skirmisher
One bought from Stjepan, two from the random pool; also Toussaint innkeeps. Not missable.

### Mahakaman Defender
Bought from the Kingfisher, Seven Cats Inn, Golden Sturgeon, Marquise Serenity and Stjepan; three from the circus merchant; Toussaint innkeeps carry four. Not missable.

### Elven Skirmisher
One bought at Urialla Harbor, two from the random pool; also Toussaint innkeeps. Not missable.

### Vrihedd Brigade Recruit
Random pool only.

### Dol Blathanna Archer
Bought from Marquise Serenity and the circus merchant; also Toussaint innkeeps. Not missable.

### Havekar Healer
Bought from the Kingfisher and Cunny of the Goose, one from the random pool, and the circus merchant; also Toussaint innkeeps. Not missable.

### Schirrú (Hearts of Stone)
Won from the circus camp merchant northwest of Carsten on your first win (game: ep1 `GiveSpecificGwentCardViaMerchantQuest` with `circus_camp_merchant_01`). Not missable.

### Francesca Findabair: Pureblood Elf
Starter leader of the Scoia'tael deck.

### Francesca Findabair: Daisy of the Valley
Bought from the Cunny of the Goose innkeep; also Toussaint innkeeps. Not missable.

### Francesca Findabair: The Beautiful
Given on finishing Gwent: Big City Players (`gwint_card_francesca_silver`), and also by the Dijkstra failsafe described under Esterad Thyssen. Never lost.

### Francesca Findabair: Queen of Dol Blathanna
Won from Finneas in High Stakes (reward `sq306_03`). Lost with `sq306_completed` if not won.

### Francesca Findabair: Hope of the Aen Seidhe (Hearts of Stone)
Bought from Dulla kh'Amanni at Upper Mill (`Ofir_merchant`). Not missable as far as known.

## Monsters

### Draug
Won from Crach an Craite at Kaer Trolde, Gwent: Skellige Style, after Ermion. Game: `cg200_skellige` "Crach". Crach dies in the battle on Undvik in On Thin Ice. Early in the next quest, Tedd Deireadh, The Final Age (`q502_fdb_patrol_1_start`, set in `q502_avallach`), the game gives Draug automatically and moves the quest on to Sjusta. The phase "Crach" checks that fact when it starts, so Draug also comes at once if Ermion is only beaten after On Thin Ice. Never lost.

Crach can be stuck without any conversation, gwent included. After the feast, `q201_afterparty` sets `crach_dd_stop` while he walks through the trigger `q201_tr_crach_stairs` and `crach_dd_start` once he is off it. Leaving the area in between ends that phase: it moves him to his `default` place and sets the start fact again for five other guests, but not for him. `quest_npcs_default_dialogues` then waits for `crach_dd_start`, and the gwent dialog hangs on that default dialogue. A save shows it as `crach_dd_stop` 1, no `crach_dd_start`, and `q201_afterparty_finished` 1. The next quest step that sets the start fact is in The King's Gambit, after the attack in the great hall (`q206_berserkers_attack`, on all three choices); `q402_ciri` also sets it when Crach is asked for help. He has no hours: every story phase in `crach_an_craite.w2comm` runs day and night. Others report the same: in a PSNProfiles thread from April 2023 (topic 142983) a player got only "yeeeees" from him, and two players could play him after finishing the Skellige ruler quests; the Nexus mod Various Fixes (15413) has an optional fix for Crach being stuck on generic responses after the wake "until the quests with his children are done". Both were read through search results, because the pages block automated reading. The King's Gambit starts only once Possession and The Lord of Undvik are both done (`part_1_sidequests`, an And block).

### Kayran
Random pool only.

### Imlerith
Random pool only.

### Leshen
Won from Ermion (Mousesack) at Gedyneith, the first opponent of Gwent: Skellige Style (started by `cg_mousesack_discovered`, which the notice in Kaer Trolde Harbor also sets, so that fact alone doesn't mean he can be played). He gets his standing place `mousesack_skellige_default` at the end of Echoes of the Past (`q203_cataclysm`, fact `q203_cataclysm_complete`); before that he only appears in story scenes. A save with the first fact and not the second had the objective without a map marker. The marker coming back after Echoes of the Past was not seen in the game. Later main quests move him for a while (story phases in `mousesack.w2comm`). No loss condition.

### Forktail
Random pool only.

### Earth Elemental
Bought from Jonas at The New Port, Kaer Trolde; also Toussaint innkeeps. Not missable.

### Fiend
Bought from the Arinbjorn innkeep; also Toussaint innkeeps. Not missable.

### Plague Maiden
Random pool only.

### Griffin
Random pool only.

### Werewolf
Bought from the Urialla Harbor innkeep; also Toussaint innkeeps. Not missable.

### Botchling
Bought from Jonas at The New Port; also Toussaint innkeeps. Not missable.

### Frightener
Random pool only.

### Ice Giant
Bought from the Svorlag innkeep (`Brokvar_Innkeeper`); also Toussaint innkeeps. Not missable.

### Endrega
Random pool only.

### Harpy
Bought from the Harviken innkeep (`Dimun_Tavern`); also Toussaint innkeeps. Not missable.

### Cockatrice
Random pool only. Patch card.

### Gargoyle
Random pool only.

### Celaeno Harpy
Random pool only.

### Grave Hag
Random pool only.

### Fire Elemental
Random pool, and a 50% chance in the unique chest at Freya's temple in Freya's garden on Hindarsfjall. Game: loot table `_chest_uniq_freyachest` (`def_loot_unique.xml`, `gwint_card_fire_elemental` chance 50), placed by `levels\skellige\hindarsfjall\freyja_temple\loot.w2l`, map about [-18.8, 89.4]. The wiki ties it to In Wolf's Clothing.

### Foglet
Bought from the Svorlag innkeep; also Toussaint innkeeps. Not missable.

### Wyvern
Random pool only.

### Arachas Behemoth
Random pool only.

### Arachas
Three copies: bought at Arinbjorn, Urialla Harbor and Svorlag (game stocks; wiki agrees); Toussaint innkeeps carry three. Not missable.

### Nekker
Three copies: bought at Harviken, one from the random pool, and looted from Hammond's body during Following the Thread. Game: `sq106_hammond.w2ent` carries `gwint_card_nekker`; he stands at `sq106_hammond_praying` in Skellige, map about [-78.5, 79.2] near Trottheim (the wiki's Velen is wrong). Toussaint innkeeps also sell one. Not missable.

### Vampire: Ekimmara
Bought from the Svorlag innkeep; also Toussaint innkeeps. Not missable.

### Vampire: Fleder
Bought from the Harviken innkeep; also Toussaint innkeeps. Not missable.

### Vampire: Garkain
Random pool only.

### Vampire: Bruxa
Won at the Vegelbud masquerade, second game, Scoia'tael deck (`sq301_cards_won2`); lost with `sq301_completed` or `sq301_failed` like Milva and Dandelion. Blood and Wine backup: Margot's stash in Till Death Do You Part, after moving Louis' urn (`mq7001_louis_moved`). Game: `mq7001_margots_stash.w2ent` holds both `gwint_card_bruxa` and `gwint_card_barclay`, and the "Margot reward" phase of `mq7001_rest_in_peace` waits until you have both. Moving Margot's urn (`mq7001_margot_moved`) loses it. That source is spot `x-bruxa-bw` (no map position).

### Vampire: Katakan
Won from Madman Lugos at Kaer Muire, Gwent: Skellige Style, after Gremist. Lugos dies in The Sunstone unless Svanrige is king (`q210_lugos_dead`, set in `q210_precanaris`; gamerguides.com). Layer `cg200_lugos_the_mad_card_locker` then shows the card in a small chest in his bedroom at Kaer Muire. Never lost.

### Ghoul
Three copies: two from the random pool, one bought at Harviken; also Toussaint innkeeps. Not missable.

### Crone: Brewess
Random pool only.

### Crone: Weavess
Won from the Old Sage (hermit) in Benek, Gwent: Velen Players, after the Baron phase. No loss condition.

### Crone: Whispess
Bought from the Arinbjorn innkeep; also Toussaint innkeeps. Not missable.

### Toad (Hearts of Stone)
Won from Olgierd in his default dialogue (deck `Olgierd`, fact `cg600_won_card_from_olgierd`). Failsafe: after the Hearts of Stone finale, if you lack it, `ep1_bugfixes` shows layer `cg600\olgierds_card` on a table at The Alchemy, Oxenfurt (level position map about [155.7, 164.8]; the wiki agrees on The Alchemy). Never lost.

### Eredin: Commander of the Red Riders
Starter leader of the Monsters deck. Game: the `nml` collection's leader is `eredin_copper` = index 4001, Commander of the Red Riders. The wiki swaps this card with King of the Wild Hunt; the game is authoritative for the save's indices.

### Eredin: King of the Wild Hunt
Bought from Jonas at The New Port (game: `Kaer_Trolde_Inn` sells `eredin_bronze` = index 4002, King of the Wild Hunt); also Toussaint innkeeps. The wiki says Jonas sells Commander of the Red Riders; see above. Not missable.

### Eredin: Destroyer of Worlds
Given on finishing Gwent: Velen Players: game `cg100_no_mans_land` gives `gwint_card_eredin_silver` once the Boatwright, the Old Sage and Haddy are all beaten. Never lost. The item `gwint_card_eredin_silver` has the name key `gwint_name_eredin_silver` ("Bringer of Death"), while its card, index 4003, has the title `gwint_name_eredin_gold` ("Destroyer of Worlds"). `eredin_gold` (4004) is the other way round. So the item and the card in the deck have each other's names; the map uses the card's. The message shows the item's name (`AddItemRecivedDuringSceneUpdate` in `hudModuleJournalUpdate.ws` uses `GetItemLocalizedNameByName`), so it says Bringer of Death here, and Destroyer of Worlds after High Stakes.

### Eredin: Bringer of Death
Won from Count Tybalt in High Stakes (reward `sq306_04`). Lost with `sq306_completed` if not won.

### Eredin Bréacc Glas: The Treacherous (Hearts of Stone)
Bought from Dulla kh'Amanni at Upper Mill. Not missable as far as known.

## Skellige (Blood and Wine)

None of these count for Collect 'Em All. Fixed-card players use `GiveSpecificGwentCardViaMerchantQuest` in `cg700_gwent_players` / `bob_shops_and_craftsmen`: the first win gives that card.

### Mardroeme
Starter deck; won from the Beauclair herbalist (shop_46, Herb Store) and the madame of the Belles of Beauclair (shop_47). Game and wiki agree.

### Hemdall
Not collectible: summoned when Kambi leaves the battlefield (wiki).

### Hjalmar
Starter deck.

### Cerys
Won from the Flovive innkeep, The Barrel and Bung (shop_19, "rafstmen village"). Game and wiki agree.

### Ermion
Won from the Francollarts innkeep, The Scarlet Cardinal (shop_31, "trappers village").

### Draig Bon-Dhu
Won from the Pheasantry innkeep (shop_37, "city west"). Game: while the tournament (`cg700_card_game`) runs, the Pheasantry's normal encounter (`enc_com_beauclair_pheasantry`) is switched off and its doors (`cg700_door_01..03`) are locked, so play him first. He plays again afterwards. He is not part of that crowd: he comes from the city's encounter `enc_com_beauclair`, which the tournament switches off at its start and on again after the last game, and his gwent dialogue in `cg700_gwent_players` runs in a loop without a condition on the tournament. The doors are unlocked when the tournament starts, and the normal crowd returns 8 hours after it, once you are away.

### Holger Blackhand
Starter deck.

### Madman Lugos
Starter deck.

### Donar an Hindar
Starter deck.

### Udalryk
Starter deck.

### Birna Bran
Starter deck.

### Blueboy Lugos
Starter deck.

### Svanrige
Starter deck.

### Olaf
Won from the sommelier of The Adder and Jewels winery (shop_43, "city east wine merchant").

### Berserker
Starter deck.

### Transformed Vildkaarl
Not collectible: Berserker transforms into it when Mardroeme is played on its row (wiki).

### Young Berserker
Starter deck; won from the Tourney Grounds blacksmith (shop_13) and Pierre the tailor (`q705_tailor`). Also in container `mq7002_card_container`.

### Transformed Young Vildkaarl
Not collectible: transformed Young Berserker.

### Clan an Craite Warrior
Starter deck (three).

### Clan Tordarroch Armorsmith
Starter deck.

### Clan Heymaey Skald
Starter deck.

### Light Longship
Starter deck (two); won from the Perfumery merchant in Hauteville (shop_41, "city west alchemist").

### War Longship
Starter deck (two); won from the Tourney Grounds innkeep (shop_25).

### Clan Brokvar Archer
Starter deck (two); won from the Castel Ravello herbalist (shop_09).

### Clan Drummond Shield Maiden
Three indices: starter deck (523), the Cockatrice Inn innkeep (shop_18, `clan_drummond_shieldmaiden3`) and the Francollarts armorer (shop_32, `clan_drummond_shieldmaiden2`).

### Clan Dimun Pirate
Won from the Dupont & Sons merchant (shop_45, "city east merchant").

### Kambi
Won from the Hauteville armorer (shop_38, `gwint_card_cock`).

### King Bran
Won from the Ducal Camerlengo (`shop_cammerlengo`) and given for winning Gwent: To Everything - Turn, Turn, Tournament!. Not missable.

### Crach_an_Craite
Leader of the Skellige starter deck (comes with the deck unlock).

## When opponents and regions open

The `needs` in `spots.json` and `region-needs.json` come from the quest graphs and were checked against saves from three playthroughs where those got that far.

- Conversations: a gwent quest hangs its choice on the opponent's ordinary dialogue, so without that dialogue there is no gwent. All base-game opponents were checked for it (`data/gwent-dialogs.json`). Gremist is the only one who has to be switched on by another quest first. Eleven can be switched off by a quest with `<name>_dd_stop`: Gremist, the Baron, Crach, Dijkstra, Ermion, Lambert, Madman Lugos, Olivier, Roche, Thaler and Zoltan. The map reads that fact from the save. In the expansions only Olgierd and Shani can be switched off, by the Hearts of Stone main quests. The dialogues of the Toussaint opponents and the circus merchant have no switch.
- Velen: `chapter1_reached_nml`. Skellige: `q201_landed_on_skellige` (`q201_skellige`). Toussaint: `q701_hook_done` (`q701_nml_hook`; the quest is offered after `q305_completed`).
- High Stakes (`sq306_maverick`): the quest waits only for the burning scene in Pyres of Novigrad, `q301_burn_doppler` (`q301_dreamer`). Then the scribe is placed at the Passiflora, and talking to him starts it (`sq306_start_quest`), with or without the notice. The notice (`sq306_notice_boards`, run from `persistent_content`) has no story condition: it is added to the boards in Gildorf, on Hierarch Square and in the village Toderas as soon as each board is loaded, so it can be read before the burning scene, and `cg_notice_sq306_maverick_discovered` doesn't mean the scribe is there. It comes off the boards once that fact is set, which the quest also does itself. No other quest graph names the quest's start facts, so nothing found there cancels it before you start.
- High Stakes, entry: the scribe's dialogue checks `HasGwentTournamentDeck` and then asks for 1000 crowns. `playerWitcher.ws` sets that fact while the points in `GwentTournament` are 70 or more. Each card copy gained adds 1 to 7 points by its tag (`GT1` to `GT7` in `def_item_gwint.xml`), whichever deck it is in. Being turned away is not final (`sq306_show_return_objectives`). A 2017 save was turned away with 23 points, and a later one with 87 had started the quest.
- Vegelbud party: Triss asks for help after `q303_completed` (`sq301_triss`).
- Claywich trader: `lw_cp13_cage_door_opened` or `lw_cp13_completed`, from the encounter's own files. None of 197 saves has either.
- Lambert: `cg300_lambert_unlocked` only means Old Pals points at him. He is in Novigrad once Following the Thread is started (`sq106_ekimma_contract_taken`, or `sq106_met_lambert` without the notice) and the ekimma is dead (`sq106_killed_ekimma`, `sq106_killbill`); at Kaer Morhen from `q401_reached_kaer_morhen`. The graph removes him from Novigrad at `q401_gotten_uma`, so the map shows him as not available between fetching Uma and `q401_reached_kaer_morhen`.
- Hammond: `sq106_vienne_ended` (`sq106_killbill`), then Skellige.
- Olgierd: `q601_done`, set together with `olgierd_dd_start` (`q601_escape`). Shani: `shani_dd_start` after the wedding (`q602_romance`); `q603_done` is a later fallback. Robert Hilbert: from `q603_auction_start_talked_to` until `q603_auction_done`.
- Toussaint tournament: `cg700_noticeboard_found` and `cg700_active` (`cg700_card_game`) when the notice or poster is found, `skel_gwint_base_deck_given` once Count Monnier has handed over the deck. `cg700_active` and `cg700_qualification_started` are removed again later.
- Till Death Do You Part: `mq7001_quest_started`, seen in a save.
- Circus merchant: a save has his card won before any Hearts of Stone quest fact, so he needs nothing.
- No start condition was found for Shock Therapy, Freya's chest, the shops, Dulla or the Toussaint merchants beyond reaching their region.

## Deadline warnings

The `warn` stages in `missables.json` were checked by replaying the facts of saves from a finished 2017 playthrough and an unfinished 2026 one in time order: each warning comes before the loss and stops after it.

- Story order in the finished playthrough: `q401_started` and `q401_completed` (Ugly Baby), `q402_escort_completed` (Isle of Mists), `q403_completed` (The Battle of Kaer Morhen), `q310_started` to `q310_completed` (Final Preparations), `q210_quest_start` (Battle Preparations), `q210_ruins_done`, then On Thin Ice and `q502_fdb_patrol_1_start`.
- Reason of State: opens at `q310_dijkstra_spared`, set at the end of Blindingly Obvious when Dijkstra is not crippled (`part_1_sidequests`), so during Final Preparations. `mq3035_emhyr` fails it at `q501_naglfar_arrived`. `mq3035_fdb_contact_met` is set after the first meeting, when Geralt has talked to the gatekeeper of Radovid's ship, and cleared at the end. The meeting sets `roche_dd_stop`, `talar_dd_stop` and `dijkstra_dd_stop`, and only the end of the quest (or refusing the plan) starts them again, so nobody can be told to play them during it.
- `sq301_ball_started` is missing from the older playthroughs, so `sq301_started` carries the same warning.
- High Stakes: the finished playthrough never got `sq306_completed`, only `sq306_candlelight_dinner` (dinner with Sasha, after the tournament), so either one ends it.

## Ordinary players

`data/players.json` lists the gwent players a save can tell apart. `t` holds the merchant tags the game passes to `GiveMerchantRandomGwintCardToPlayerQuest` or `GiveSpecificGwentCardViaMerchantQuest` (from `nml_`, `novigrad_` and `skellige_shops_and_craftsmen`, `cg700_gwent_players`, `ep1_additional_game_elements`, `bob_shops_and_craftsmen` .w2phase); the first win sets `merchant_card_<tag>_card_already_given`. Positions come from two places that agree within a few metres: the layer the game has for each shopkeeper (`levels\<world>\gameplay\...\<tag>.w2l` in `world_<world>_startup.bundle`, first entity's `transform`), and the `CachedShopkeeperDataTag` / `CachedShopkeeperDataPosition` pairs in saves. Most witcher3map markers were 2 to 13 m away (the citizens' district smith 17 m, the Larvik innkeep 19 m, from a save only); players without a marker got one from that position.

`shared`: players the game records under one tag, so only the first of them gives a card; the text is shown to players. The wins against the smith in Fyresdal (`skellige_shops_and_craftsmen`) and `barons_keep_armorer_01` (`nml_shops_and_craftsmen`), who despite his name is the rescued armorer at Pete's Landing (action point `barons_keep_armorer_01_ap` in `poppystone_armorer.w2l`, shop `_store__Poppystone_Armorer`), call the reward with the Crow's Perch quartermaster's tag `baron_quartermaster_01`. The smith in Larvik is placed under the Fayrlund blacksmith's tag `ferlund_blacksmith_01` (`hindarsfjall_larvik.spawntree`), so those two share one card; the dialog for `larvik_smith_01` never runs, because nobody carries that tag. `larvik_smith_01` and `barons_keep_armorer_01` are in `t` only to recognise wins in saves with Brothers In Arms.

Everything looked up about them is written down in `data/player-schedules.json` (raw, by `tools/player-schedules.mjs`), `data/checks.json` (questions and answers) and `data/mod-changes.json` (what mods change).

Hours (`at`): from the community `.spawntree` files (`blob.bundle`, `world_*_startup.bundle`) and `.w2comm` spawn sets. A `CSpawnTreeTimetableEntry` has `begin` and `end` in seconds; under it a creature entry names the player's definition (its `entityTemplate` is `<tag>.w2ent`) and the action point tags where he stands, whose positions are in the `.w2l` layers. Most shopkeepers have an entry for 05:00 to 21:00 (Skellige 20:00, Svorlag and Harviken 19:00) and none for the night, so they are nowhere then. A night place within 4 m of the day place counts as the same place. The night entry of `snots_blacksmith_01` names an action point that doesn't exist, so he is listed as daytime only. These are file readings, not checked in the game one by one.

The innkeep of Rosemary and Thyme (`novi_brothel_dist_dandelions_brothel_01`) is in `novigrad_brothel_district_dandelions_postsq303.spawntree`, which the district's encounter only uses once `sq303_completed` (Cabaret) is set. He then stands there day and night. The Nilfgaardian quartermaster on Undvik (`q501_nilfgaard_quartermaster`) is placed when `q501_eredin_starts` is set (On Thin Ice) and removed by `q501_eredin` right after `q501_eredin_died`.

Five players are never placed in the world by the unmodded files: `roches_camp_quartermaster_01`, `kaer_trolde_general_store_01` and `rannvaig_fish_trader_01` are in no spawn tree or spawn set, and the entries of `toderas_village_trader_01` and `dimun_trader_01` name action points that don't exist. Brothers In Arms spawns all five (`data/mod-changes.json`), and the save their positions came from has that mod. Checked again on 31 December 2026 over every bundle: apart from dialogues, templates, action points and the card phases, no other game file names them. The mod adds a spawn set for each (`dlc/dlcbia/data/spawnsets`), started by `bia_characters.w2phase`, and corrects the two spawn trees. Nine saves without mods from December 2022 to February 2023 have positions for 72 shopkeepers and no record of these five, although the last one has the herbalist of Kaer Trolde Harbor and someone 56 m from the Rannvaig spot. They are marked `absent`. The mod's hours are not used.

Held players (`away`): the armorer of Pete's Landing sits in a slavers' cage at a ferry station until `lw_gr13_blacksmith_freed` (`lw_gr13_villagers.spawntree`). The Fayrlund blacksmith is in the village from the start (05:00 to 20:00), in every state of In the Heart of the Woods; the map shows only that. A look-alike captive sits at the pirate camp on the coast (`sk90_pirate_coast_camp.w2phase`, tag `lw_sk90_merchant`) and walks to the village once freed.

The herbalist of Kaer Trolde Harbor (`kaer_trolde_herbalist_01`) comes from `skellige_kaertrolde_village.spawntree`: 05:00 to 20:00 in a scene with two villagers (`kt_village_herbalist`), 20:00 to 05:00 at `kt_village_herbalist_night`, 8 m further east. Neither entry has a condition, and The Nithing (`mq2030`) is about another woman. One player could not find him, but played with Brothers In Arms, which also spawns him and the two villagers from files of its own (`dlcbia/data/spawnsets/kaer_trolde_herbalist*.w2comm`), so that says nothing about the unmodded game.

Kaer Trolde citadel has three smiths (`skellige_kaertrolde_castle.spawntree`): `kaer_trolde_castle_blacksmith_01` and `kaer_trolde_castle_armorer_01`, who both play (seen in a save), and a plain `skellige_armorer.w2ent` in the scene `kt_castle_sc_baa_1`, sharpening a sword, without a shop or gwent. The armorer who plays works at `kt_castle_armorer` (`stand_m_armorer_fixing_table_ap`). The optional `note` of an entry is shown in its popup.

Toussaint has no random players: `GiveMerchantRandomGwintCardToPlayerQuest` is never called in `bob.bundle`. None is known in White Orchard either.

## Open points

- Hearts of Stone and Blood and Wine opponents: none of them has a loss condition that was found.
- Vegelbud, settled: the card master is not despawned at the fireworks, but Geralt can't get back to him. When he catches Triss, `sq301_dawn_estate` starts the fireworks, moves him to `sq301_player_fight` by the maze, and then disables `sq301_maze_door` and `sq301_dawn_estate_1stgate`, the gate to the upper garden where the card master sits. The ambush follows, and after it he is put outside the estate. Guides agree. Not tried in the game.
- High Stakes, settled: no quest graph links it to Blindingly Obvious. The tournament ends when Geralt leaves the trigger `sq306_tr_approaching_passiflora` (game x 646 to 707, y 2048 to 2122). In Blindingly Obvious, Triss waits at [629.7, 1875.7], about 170 m outside it, so a player who meets her has already ended the tournament by leaving.
