# Map builder baseline: how rooms work today

What a new map builder must keep, recorded on main `7208e0c` (1.1.0-dev) on 2026-12-28. It describes the application as it is; nothing here is new behaviour. The room setup file itself is described in [map configuration](map-configuration.md).

`app/tests/map-legacy-rooms.test.js` holds the parts a test can check, on two rooms kept in `app/tests/fixtures/maps/`:

| Room | What it exercises |
|---|---|
| `campaign-room.json` | Shipped with a campaign, plain grid of 20 squares: a door, a secret door, a low wall, a hung lamp, a 10 ft ledge, a slope down to -15 ft, a region |
| `uploaded-room.json` | On an uploaded picture, 40 px squares offset by 10 and 5 px: an open door and a 5 ft platform |

The map address, door ids, light ids, grid, heights, hero places, explored squares and the vision switch must survive a save, a restart and any new authoring tool.

## What changes a room or who is in it

Everything runs in one Node process, one request at a time. There is no queue or request id: the same action sent twice is done twice.

### Files

| Written by | File | How | Who |
|---|---|---|---|
| `writeMapConfiguration` (save, regions, reset the grid, a setup file loaded, and a door opened by a hero, a spell, a story step or a won fight) | `map-configs/<sha-256 of the map address>.json` | temporary file, then rename; not flushed to the disk | the DM; for a door also a player's hero or the server |
| `mapConfigAction` clear and resetGrid, map deletion | the same file, removed | unlink | the DM |
| `mapSetupsApply` | several of those files, in order | puts the earlier ones back if a write fails; the undo list is in memory, so a crash in between leaves some new and some old | the DM |
| `renumberMapConfigs` | the same files, moved to a renumbered room's address | when a game is loaded | the server |
| `writeUploadedMap`, `retireUploadedMap` | `map-uploads/` | staged in a private folder, then rename | the DM |
| `writeMapNames` | `map-names.json` | temporary file, then rename; not flushed | the DM |
| `writeStateFile` | `state.json` | `SafeWrite.replaceFile`: flushed, then rename. An ordinary action is saved 0.3 to 1 second later; `save(true)` saves before answering | every action |
| `campaign-export.js`, `campaign-package.js`, `game-library.js`, `room-materials.js` | campaign folders and a game's pinned copy | staged folder, then rename (`room-materials.js`: temporary file, then rename) | the DM |

A saved-game backup holds `state.json` only: not the room setups, the uploaded pictures or their names. Duplicating a game copies all of them. Saving a campaign to the library copies each uploaded map under a new address and rewrites the address inside its setup.

### The saved game (`state.json`)

| Kept there | Changed by |
|---|---|
| `tokens[].x`, `y`, `map` and `sheets[].room` | see the next table |
| `grid`, `gridStyle` | actions `grid`, `gridStyle` |
| `visionEnabled` | `/api/map-configuration` toggle and clear; starting a game |
| `exploration` | each time views are sent; forgotten by a changed grid, a cleared setup, a deleted map or hero, `forgetExploration`, a campaign reset |
| `roomLightState` | `/api/room-light-state`, a player's `playerLight`; tidied when the setup changes |
| `darknessDoorState`, `liftedExitSeals` | `/api/darkness-door`, a hero opening such a door; `/api/exit-seal` |
| `things` | the DM's `thing...` actions; a hero takes or finds one; a won fight |
| `revealAreas`, `pins`, `drawings` | the DM's `revealArea...`, `pin...` and `drawing...` actions; story steps add pins |
| `travel`, `discovered` | travel between places; entering a room |

A campaign reset clears live lights, darkness doors, exit seals, exploration and things. It keeps pins, sketches, hand-made areas, the grid, the vision switch and every room setup, with its ordinary doors as they stand.

An ordinary door is the exception: **open or closed is written into the room's setup file**, not into the saved game.

### Moving a token

| Way | Goes through | Checked for walls |
|---|---|---|
| A player's move | action `move` → `playerMoveBlocked` → `walkThrough` (exits) | yes |
| "Go there" and a helped fight turn | `walkThere` and the turn helper, as ordinary moves | yes, step by step |
| The DM's move | action `move` | no |
| Through an exit, or by road | `walkThrough`, `walkTravel`, `travel` → `moveHero` → `putSheetToken` | arrival square only |
| The DM sends the party, a group or one hero | actions `map`, `room` and `group`, lair opening and the expedition → `moveHero` | arrival square only |
| Rejoining, coming back, finale, night run, reset, a deleted map | `moveHero` directly | arrival square only |
| Monsters | their own turns as `move`; pushes, fall-back and night placement set the square directly | depends on the caller |
| New tokens | `add`, `putSheetToken`, `freeSquare`, encounters, a campaign's start | free square |

New travel must end in `moveHero`, which also moves companions, leaves the old room's initiative and starts the new room's encounter. `walkThrough` already acts on every player move, so a new trigger over an old exit would fire twice.

## Who may do what

| Request | Trusted table | Protected mode |
|---|---|---|
| Read or change a setup, load or save setup files, upload, rename or delete a map, see a map as a hero | the DM's connected screen, else 403 `DM_REQUIRED` | the DM's session, else 401 or 403 |
| Work a door or a light | a player's own hero, within 5 ft, seen, through an opaque handle | the same |
| Read the picture of a campaign map | revealed maps ([player information](security-model.md#player-information)) | the same, signed in |
| Read an uploaded picture | anybody with its address; every player's map list has it | the same, signed in |

A new `/api/` route is the DM's in protected mode until it is in the authorization table. In trusted mode it must check `mapDM` itself.

## Limits

| Limit | Value |
|---|---|
| One setup, and one save request with its address and revision | 128 KiB, so a setup within about 200 bytes of it can be loaded from a file but not saved from the editor |
| Walls, doors and windows together | 500 |
| Lights | 64 |
| Places where walls cross without ending | 128 |
| Sight work (`rayTests`) | 4,500,000 |
| Terrain areas; points in each; heights | 64; 3 to 32; whole feet from -500 to 500 |
| Regions | 64 |
| Squares across | 5 to 120 |
| Setup file for many rooms | 5 MiB, 200 rooms |
| Uploaded picture | 20 MB, 16,000 px a side, 64 megapixels; 100 maps and 500 MB in a game unless set otherwise |
| One-way walls | 100 |

The counts cannot be reached together. With separate walls that never cross, sight allows 64 lights at 50 walls, 45 at 100, 10 at 200, 3 at 300, 1 at 400 and none at 500. Obscured areas count as walls, and heroes' torches need room too.

## Measurements

One machine: Linux container, 4 cores of an Intel Xeon at 2.30 GHz, Node 22.24, headless Chromium 159 at 1366 x 768 without a graphics card. Use them for comparison on a like machine, not as a promise for a tablet.

| Measured | Result (95th percentile unless said) |
|---|---|
| A move until 5 screens have it, 111 walls and 34 tokens | 27 ms without vision, 59 ms with |
| The same, 80 low walls, 6 ledges and 44 tokens | 31 ms flat, 33 ms with heights |
| State sent to a player | 10.3 KB and 17.3 KB in those two rooms |
| Catalog sent to the DM after every setup save | 510 bytes with one small room, 573 KB with the whole winter campaign |
| Page and engine bundle | 81.7 KB and 224.9 KB |
| DM page until a 3000 x 3000 px picture is set (median of 5) | 190 ms with the campaign fixture, 201 ms with 111 walls |
| Editor, press until the next frame is drawn, 30 walls added | 14.8 ms with the campaign fixture, 22.2 ms with 111 walls |
| Editor, time between frames while drawing | 16.8 ms (60 a second) in both |

The two rows on moves, the state sent and the page sizes come from `app/tests/performance/`; the others were measured once by scripts and have no test.

## What a new builder must not make worse

| Risk | Today | What it means for the builder |
|---|---|---|
| Play and drawing share the door's state | A door worked in play makes a setup being edited out of date (409 with a revision). A save without a revision puts the door back | Keep live door state apart from the drawing, or carry it over by door id when publishing |
| The revision is optional | An older client can overwrite a newer setup, and loading a file, clearing and resetting the grid check none | Always require one for drafts |
| Every setup save is told to every screen | The DM's whole catalog is sent again, and each player gets a catalog and a state even when nothing they may see changed | Saving a draft tells no player anything; publish once, not at each stroke |
| Uploaded pictures are open | `/map-uploads/` serves any file in it | Never put a draft, a secret layer, a thumbnail or source art there; publish only a picture that shows no secrets |
| Several files are not one step | A crash between two setups leaves a mix | Publish one complete release and then switch one pointer |
| Setups are not flushed | A power cut just after a save can lose that file | Write drafts and releases with `SafeWrite.replaceFile` |
| Backups hold no maps | Restoring brings the game back, not its rooms: doors stay as they are now | Name the release in the save and keep that release |
| A setup that cannot be read stops nothing | Sight fails closed (players see only their own tokens), but walls stop no move, on purpose, so nobody is stuck | Check a release before it is used; never rely on the fallback |
| Unknown fields are refused | The whole setup is then ignored | Keep drawings in a file of their own; version 1 stays as it is |
| Regions change creatures' forms | A region with a form's tag acts on tokens | Geographic areas need a separate record |
| Sight and collision need different switches | Walls stop moves as soon as they are saved; sight needs the vision switch | Say which is on before play |

What players are sent holds no wall, setup id, terrain label, region or secret door. The tests check the raw bytes of three players' screens in two rooms.
