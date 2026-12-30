# The Map Builder on its own page

Make maps without a game: draw them, change them, copy them, save them as files and add them to a campaign or a game when you want. The page is `/maps.html`, linked from the first screen (**Map Builder: make a map without a game**).

It is there when the server is started with `BUILDERS=1` (`DVTT_BUILDERS=1` in `.env` with Docker Compose), the one switch for all the builders, or with `MAP_BUILDER=1`, which switches on only the [map builder](map-builder-draw.md) and keeps its maps as files. It is for whoever may use the DM's dashboard: with a `DM_PASSPHRASE` on the server the page asks for it, and without one anybody who can reach the server can open it. A player's screen cannot.

## Your maps

A map holds one room or several, their [templates](map-builder-draw.md#roofs-templates-layers-and-your-own-pictures), your own pictures, and a [region map](region-maps.md) that joins the rooms.

- **Make a new map:** give it a name. The [drawing page](map-builder-draw.md) opens, with every tool it has in a game.
- **Open** goes on where you were. Every change is saved at once.
- **Rename**, **Copy** and **Delete** are beside each map. Deleting asks first and cannot be undone. Copies you added to a campaign or a game stay.
- On the drawing page, **Rename, copy or delete** does the same for one room, and **Save as a picture** saves the room as it is drawn, without the walls and lights of the game. A room on the region map is deleted only after you take it off there.

A server keeps up to 500 maps this way.

## Bring in a file

**Bring in a file** makes a new map of:

- a **map file** saved here or on another server (below). You see what is in it before anything is kept. It never replaces a map: one with the same name is added beside it;
- a **picture**, or a **PDF** with a map in it: it becomes a room with your picture as its floor. The squares are shown on it and can be corrected first;
- a **Universal VTT file** (`.dd2vtt`, `.uvtt`, `.df2vtt`): its walls, doors, windows and lights come in as things you can move and change. [What is read from it](map-import.md).

**Take one from a game or campaign** copies a map that was drawn there, so that you can work on it here. The game or campaign is not changed.

## Add to a campaign or game

**Add to a campaign or game** puts a copy there. A change you make to your map afterwards does not go there by itself. **Add it to the same game again** while that game is open, and the page asks whether to update the copy or add a second one. An update gives the rooms in the game your drawing as it is now; heroes, doors and what was explored stay ([what stays and what is asked](map-publishing.md#bringing-a-change-into-the-game)). New rooms come in beside them; a room that got another size comes in as a new map. A game that got your map in an earlier version of Diabolic VTT gets a second copy, as does a campaign.

- **The game that is running:** each room becomes a map of the game, and the drawing is there too. A room with a name the game has already gets a number behind it. Players hear nothing of it until you play the room.
- **A game that is not running:** the map waits for it. When the game is opened, its rooms are on the Map tab.
- **A campaign of your own:** each room becomes one of its maps, and new games of the campaign have it. Games started before keep the campaign they have. A campaign that came with the server cannot be changed; copy it first. While a Create session of the campaign is open, add the map in that session instead.

The Campaign Creator takes a map from here too, in a Create session and in a running game: **Add from your library** in its Maps step ([Campaign Creator](campaign-creator.md)).

Each room is checked first, as with **Can it be played?**. When one cannot be played, nothing is added and the page says why.

## The file

**Save as file** downloads one map as `<name>.dvttmap.json`: all of its rooms, templates, region map and own pictures. Another server with the map builder reads it. It has no undo history and nothing of any game.

It is JSON:

```json
{ "format": "diabolic-vtt-map", "schemaVersion": 1, "name": "Old harbor",
  "files": { "atlas.json": {}, "boards/<map>-<room>.json": {}, "pictures/<digest>.png": "<base64>" } }
```

`files` holds what a campaign's `content/atlas` folder holds for one map ([map publishing](map-publishing.md)), and is checked in the same way: every room, every picture by its bytes, and nothing in it that no room uses. A file is at most 150 MB. What you said about who may have a picture goes with it. Saving a file is not held back by that: before you pass one on, look whether you may.

## Where the maps are kept

On the server, with the drawings of the games, in `atlas/` of the data folder. They belong to no game: deleting a game leaves them, and the backup of one game does not hold them. The [backup of the whole installation](backup-and-restore.md) does.

### In the database

With `BUILDERS=1` every map, of the Map Builder and of the games, is kept in the server's [database](engineering/sqlite-foundation.md) instead: the projects, each room with its undo, and what was put in a game. Pictures stay files, in the store of the database, named by their contents. Nothing looks different on the page.

- **What you have comes along.** At the first start the server copies every map from `atlas/` into the database, reads it back and compares it. The files are only read, and stay where they are. The log says how many maps came over. One that cannot be read is named there and left out.
- **Once.** A map that came over is not copied again, also when you delete it here. When you switch back, draw on the files and switch on again, a map you changed there comes in beside yours, as “... (from the files)”. It never takes the place of anything.
- **Switching back.** With `MAP_BUILDER=1` alone the server uses the files as they were left. What was drawn in the meantime stays in the database and is there again with `BUILDERS=1`.
- **An answer means saved.** The page is told that a change is done when the database has it. When it cannot be saved, the change is taken back and the page says so.
- **When the database cannot be used,** no map is shown and none can be drawn (503); nothing is written to the files instead. Games are played as ever, and a backup of a game says that its drawings are not in it.

Keep a [backup of the whole installation](backup-and-restore.md) before you switch it on.

The addresses are in [the API](api.md#the-map-builders-own-maps-off-unless-map_builder1-or-builders1).
