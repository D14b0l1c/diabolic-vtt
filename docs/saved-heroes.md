# Saved heroes

Every hero and its token picture is saved by the server itself, so that any game on it can load them. Nobody has to remember to save.

## Using it

- **Player:** on **My hero**, next to **Make a new hero**, tap **Load a saved hero**. The list shows every saved hero, with its picture, whatever name you typed. Tap yours and your screen plays it.
- **DM:** under **Characters**, **Load a saved hero** lists all of them. Choose the player, then tap the hero. **Remove** takes a hero out of the list.

To move a hero to another server, save it as a [hero file](hero-files.md). The [Character Builder](character-builder.md) page makes and changes saved heroes with no game running. **From the Character Builder** lists the heroes it keeps in this browser only. **Ready-made heroes of this campaign** are those the campaign brings: each time one is tapped, a new hero is made from it.

## When a hero is saved

After each save of a game, every hero in it (not NPCs or monsters) whose sheet or picture changed in that game is written to the library. The heroes of a game saved before this existed enter it when that game is next run.

A game never writes over a saved hero just by being opened: only a change made there does. Restoring a [saved-game backup](game-backups.md) is no such change: the game gets the heroes of the backup, and the saved heroes stay as they are. When the same hero is changed in two games, the later change is the one kept.

A hero changed on the Character Builder page is changed in its games only when the person says so. For a game that is not open the change, or a hero added to it, waits with the saved hero until that game is opened.

A removed hero stays removed until it is changed again in a game.

## What travels and what does not

The sheet travels: name, class and level, abilities, skills, attacks, spells known, the build, the player's own equipment and notes, experience points and the token picture.

A loaded hero starts rested: full hit points, no damage, death saves, conditions or inspiration, every spell slot and feature. What it took from the party stays behind: coins, and things from the party's list. (Things a hero of the guided builder took before saved heroes existed are not marked and do travel.) Handouts and items the DM gave by hand belong to the game.

Nothing in the game is replaced. A hero already in the game is not loaded again: a player who taps it simply plays it.

## The DM and groups

In the Run panel, **Groups and lairs** lists every map with heroes on it. A group's button opens that map for the DM with everything the DM has for it; nobody is moved, and **Back to my view** returns. **New window** opens a second DM screen on that group's map, which follows the group when it is sent elsewhere. **Send a group** ends with **Send everyone**.

## The screen is its hero

At a trusted table the typed name picks nothing. A screen plays a hero only once it is chosen: in **Who is your hero?**, made new, or loaded. It keeps that choice through a reload or a reconnect, under any name; **Play a different hero** changes it. The chosen hero moves its token, is asked its rolls, gets its private lines, sees what it carries, and follows the DM's sends. When two screens choose the same hero, the one that chose or acted last has its token. A screen that hears nothing from the server for a minute (a tablet that slept) connects again by itself. Protected mode is different: players sign in, and each hero stays its signed-in player's.

## Where it is, and privacy

`<DATA_DIR>/saved-heroes/` (in the container, `/data/saved-heroes/`): one JSON file per hero and a `pictures/` folder. It is the server's data and is never part of a campaign, Save to library, a campaign ZIP or the repository (`.gitignore` leaves out `saved-heroes/` and `vtt-data/`).

When the server is started with [`BUILDERS=1`](builder-library.md) (`DVTT_BUILDERS=1` in `.env`), the one switch of all builders, every saved hero is in the server's SQLite database as well: those that were there already, at the start, and each change right after its file is written. The files stay, so that nothing is lost when the switch is taken away and when the games move into the database. Where both have a hero, the file counts; a hero whose file is lost or damaged comes back from the database. When the database cannot be used, heroes are saved in their files as before, and the database gets what it missed later. Pictures are files either way. With the games [played from the database](engineering/switching-to-the-database.md) the heroes are kept only there.

**The saved-game backups do not include it**: a backup is one game. To keep the library, [back up everything](backup-and-restore.md).

A player is sent a list only: name, class, level, the name it was last played under, game and picture. No sheet or inventory. In protected mode a player is sent only their own.

The library holds 500 heroes at most.
