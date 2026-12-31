# Saved-game backups

For the DM. **Saved-game backups** on the DM's page keeps copies of the game being played, to go back to after a mistake. Press **Back up now** before a session.

**Restore** backs up the game as it is, then puts the chosen one in its place on every screen. If anything is wrong with a backup, nothing changes. If the power goes while one is made or put back, see [here](map-builder-release.md#if-the-power-goes).

## What a backup holds

| | In the backup | On Restore |
|---|---|---|
| Heroes, monsters, chat, what was explored, fights | Always | Put back |
| The [region maps](region-maps.md) put in the game | When there are any | Put back |
| Which versions of [homebrew collections](workshop.md) the game uses | While collections can be installed (`WORKSHOP_STORE=1`) | Put back |
| [Drawings](map-drafts.md) of the map builder, and the region maps being drawn | While the map builder is on | Only when **Also put the drawings back as they were then** is ticked |

The drawings are a choice of their own because you may have drawn on since. When you tick the box:

- Each drawing in the backup replaces the one there is now. What you drew since is in the copy made just before the restore.
- Rooms and projects made since the backup stay.
- **Undo** does not reach back past a restore.
- A page that has the drawing open is told that it was changed.

A drawing the server cannot read is left out of a new backup, and the page names it. A backup from before that puts it right.

## What it does not hold

- **Pictures and maps.** They stay in the server's data, and a backup points to them. It is therefore no copy for another computer: copy the data folder for that, or [export the campaign](map-publishing.md#in-a-campaign).
- **Homebrew collections themselves.** They stay installed on the server, and a backup names the versions. One that is not installed any more, or not on this server, is named after the restore and left out; install it and choose it on the Homebrew panel. [The backup of everything](backup-and-restore.md) holds them.
- **Download** gives the game alone, without drawings, region maps or the list of collections, and so does the copy made before a campaign reset.

## Files

In `backups/` of the game, also when the server [keeps its games in the database](engineering/switching-to-the-database.md): the backups stay files, and hold the game as `state.json` would.

| File | What it holds |
|---|---|
| `game-<time>.json`, `before-restore-<time>.json` | The game, as in `state.json`. The newest 20 and 10 are kept |
| `<the same name>/region-maps.json` | The game's `map-atlas.json` |
| `<the same name>/drawings.json` | Its map projects, without undo |
| `<the same name>/collections.json` | The versions of homebrew collections it uses, each with its digest |

Each file in the folder is `{ format: "diabolic-vtt-backup-part", schemaVersion: 1, part, data }` (`app/engine/backup-parts.js`). A backup without a folder is restored as ever, and an older server restores the game and ignores the folder. The folder goes when its backup does. While a restore writes the game and its region maps in files, `restore-unfinished.json` lies beside `state.json`; the next start settles what was cut short and removes it.
