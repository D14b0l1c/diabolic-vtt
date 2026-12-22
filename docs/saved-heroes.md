# Saved heroes

Every hero and its token picture is saved by the server itself, so that any game on it can load them. Nobody has to remember to save.

## Using it

- **Player:** on **My hero**, next to **Make a new hero**, tap **Load a saved hero**. The list shows the heroes saved under your player name, with their pictures. **Show all on this table** adds the other players' (not in protected mode).
- **DM:** under **Characters**, **Load a saved hero** lists all of them. Choose the player, then tap the hero. **Remove** takes a hero out of the list.

## When a hero is saved

After each save of a game, every hero in it (not NPCs or monsters) whose sheet or picture changed in that game is written to the library. The heroes of a game saved before this existed enter it when that game is next run.

A game never writes over a saved hero just by being opened: only a change made there does. When the same hero is changed in two games, the later change is the one kept.

A removed hero stays removed until it is changed again in a game.

## What travels and what does not

The sheet travels: name, class and level, abilities, skills, attacks, spells known, the build, the player's own equipment and notes, experience points and the token picture.

A loaded hero starts rested: full hit points, no damage, death saves, conditions or inspiration, every spell slot and feature. What it took from the party stays behind: coins, and things from the party's list. (Things a hero of the guided builder took before saved heroes existed are not marked and do travel.) Handouts and items the DM gave by hand belong to the game.

Nothing in the game is replaced. A hero already in the game is not loaded again. Another player's saved hero is loaded as a copy, and the one saved stays its player's.

## Where it is, and privacy

`<DATA_DIR>/saved-heroes/` (in the container, `/data/saved-heroes/`): one JSON file per hero and a `pictures/` folder. It is the server's data and is never part of a campaign, Save to library, a campaign ZIP or the repository (`.gitignore` leaves out `saved-heroes/` and `vtt-data/`).

**The saved-game backups do not include it**: a backup is one game. To keep the library, copy the data folder (the whole Docker volume holds it).

A player is sent a list only: name, class, level, player name, game and picture. No sheet or inventory. Outside protected mode a player's name is what they type, as everywhere else at a trusted table.

The library holds 500 heroes at most.
