# Map drafts: rooms being drawn

A **map project** belongs to one game and holds **boards**; each board has a **draft**, the [drawing](map-scenes.md) as the DM last saved it. A draft is private: players are never told of it, and the game's own rooms do not change. [Putting it in the game](map-publishing.md) makes a map of it.

It is off unless the server is started with `MAP_BUILDER=1` (`DVTT_MAP_BUILDER=1` in `.env` with Docker Compose). The DM uses it through [the drawing page](map-builder-draw.md), which uses the [API](api.md#map-projects-off-unless-map_builder1-or-builders1).

## Who may

Only the DM, from the DM's own open screen, and only for the game being played: a project made in another game answers as if it were not there.

## Editing

Every change is sent with three things that keep work from being lost:

- **`expectedRevision`**, the revision the change was made on. If the board has moved on, nothing is changed and the answer is 409 `STALE_REVISION` with the revision it has now. Two open screens can therefore never overwrite one another. The revision is the board's, so two boards can be edited side by side.
- **`operationId`**, a new id for each change. When an answer is lost on the way, the same request is sent again: it gets the same answer (`repeated`) and is not done twice. The last 256 are remembered; an older one is out of date by its revision.
- **One screen at a time.** The screen that changes a board holds it for a minute after its last change. Another gets 409 `DRAFT_IN_USE` unless it sends `takeOver: true`. A screen that closes lets go at once.

**Undo and redo** are changes like any other, so they have a revision too. The last 100 changes can be undone, also after a restart; a new change after an undo ends what could be redone.

## Files

Under `atlas/` in the data folder, which no address serves. (With `BUILDERS=1` the same things are kept [in the database](map-library.md#in-the-database) instead.)

| File | What it holds |
|---|---|
| `<project>/project.json` | The project's name, its game, its boards, its templates and what is known of its pictures |
| `<project>/drafts/<board>/<revision>.json` | The whole draft at that revision, with what can be undone |
| `<project>/drafts/<board>/<revision>.jsonl` | The changes after it, one line each |
| `assets/<two digits>/<digest>` | A picture of the DM's own ([art kits](map-kits.md)) |

A change is answered only once its line is flushed to the disk. After 64 changes or 1 MB a new whole copy is written, and the newest two are kept with the changes between them. After a crash the server reads the newest copy and does its changes again. A last line that was cut short was never answered for, and is dropped. If the newest copy cannot be read the one before it is used. If changes are missing in between, the draft is refused as `DRAFT_DAMAGED` and its files are left alone, rather than opening an older drawing without saying so.

A copy of a game has its own copy of the drawings. [Saved-game backups](game-backups.md) hold them too, and a restore puts them back when the DM asks for it.

Limits: 100 projects in a game, 100 boards in a project, 1 MB in one request, 100 templates in a project with at most 900 things and 200 KB each, 8 MB for one drawing.

## Not there yet

- Projects stay when their game is deleted, and so do the pictures of a deleted project.
- One server process must own the data folder, as for the games.
