# Storage inventory

What the server writes to the disk today, operation by operation: 99 operations, and 209 functions in the source that write. It is the list to work from before the game's data moves into a database: an operation that is not here has not been thought about, and must not be moved. A test keeps it complete ([The guard](#the-guard)).

The game is one object in memory. An action changes it, the sender is answered and every screen is told, and up to a second later the whole game is written as one file. `<game>` below is the game's own folder: the data folder itself for the first ("root") game, `games/<id>/` for the others. "Server" in the column Scope means data that belongs to no single game.

## Operations

### Start, shutdown and maintenance

| Id | Entry point | Function and file | Reads and writes | Scope | Answered, relative to the write | Told to others | Checks before | How written | In a game backup | Test |
|---|---|---|---|---|---|---|---|---|---|---|
| `boot-folders` | Start, game switch, Creator change | `bindGame` in server.js; `prepare` in storage/legacy/room-setups.js | makes the folders for pictures, maps, room setups and backups | running game | never | none | none | makes folders | no | game-instances |
| `boot-leftovers` | Start | `create`, `discard` in engine/game-library.js | removes half-made and half-deleted folders of games and campaigns | server | never | none | the name marks a leftover | removes | no | library-manage |
| `state-load` | Start, game switch | `loadState` in server.js; `load`, `setAside` in storage/legacy/game-state.js; `settle` in engine/backup-parts.js | reads state.json; one that cannot be read is kept as `state.corrupt-<time>.json` and the game starts empty | running game | never (a log line only) | none | is it JSON | renamed, else copied; when both fail the server stops | no | server-robustness, game-state-storage, storage-fixture |
| `setups-renumber` | Start, game switch, restore | `renumberMapConfigs` in server.js; `list`, `move` in storage/legacy/room-setups.js | reads the campaign's room list; moves room setups to the new numbers of renumbered rooms | running game | after (switch and restore) | none | the campaign says the room was renumbered | replaced through a temporary file and a rename, not flushed, then the old file is removed | no | upgrade-compatibility, die-numbered-lairs, room-setups-storage |
| `state-repair` | Start, game switch, restore | `reconcileRoomStates`, `renumberSavedRooms`, `adoptGame` in server.js | repairs the game in memory: room names, pictures, door and light states | running game | before (switch and restore) | none | each part is cleaned or left out | the delayed save, only when something changed | yes | upgrade-compatibility |
| `autosave` | Every change of the game | `save`, `writeState` in server.js; `save` in storage/legacy/game-state.js; `replaceFile` in engine/safe-write.js | state.json: the game, what was explored, the movement ledger | running game | before, as the views are | none; a failure shows in the log and in GET /api/health | none | replaced through a temporary file and a rename, flushed; waits for 300 ms of quiet, 1 s at most; tried again every second after a failure | yes (it is the backup's content) | performance/save-reliability, game-state-storage, storage-fixture |
| `shutdown` | SIGTERM, SIGINT | `flushSave` in server.js | writes a waiting state.json | running game | never | none | a save is waiting | replaced through a temporary file and a rename, flushed; not on SIGHUP, a crash or a kill | yes | server-robustness |
| `hero-sync` | After each save, at the start, after a switch | `keepHeroes` in server.js; `sync`, `one`, `keep`, `sweep` in engine/saved-heroes.js | reads the heroes of the running game and their pictures; writes one file for each changed hero, its picture, and removes a picture no longer used; with `BUILDERS=1` and games in files each hero goes to the database right after its file, and one whose file is gone comes back from there (storage/heroes-beside.js, `bringBack`) | server | before | none; a failure is only logged | the game has been seen with this hero before, and the hero differs from then | replaced through a temporary file and a rename, flushed; separate from the save of the game | no | saved-heroes, storage-fixture |

### Actions (POST /api/action) and what the table does by itself

| Id | Entry point | Function and file | Reads and writes | Scope | Answered, relative to the write | Told to others | Checks before | How written | In a game backup | Test |
|---|---|---|---|---|---|---|---|---|---|---|
| `action-table` | The ordinary action (all of them are in storage-writes.json) | `act` in server.js | changes the game in memory | running game | before | every screen: its own view | who may do it, and the rules of each action | the delayed save | yes | security/action-sweep, storage-fixture |
| `action-own-save` | thingTake, npcDo, pinRead | `thingTake`, `npcDo`, `pinRead` in server.js | as an ordinary action, with its own save and views | running game | before | every screen: its own view | the hero stands there and may do it | the delayed save | yes | map-things, family-play-table |
| `action-chat` | chat | `act`, `chat` in server.js | adds a line to the chat | running game | before | the screens the line is meant for, the line only | not empty | the delayed save | yes | storage-fixture |
| `action-roll` | roll | `act` in server.js | rolls; adds a line; may mark the turn or spend something | running game | before | the line; the views only when the game changed | the dice can be read | the delayed save | yes | family-play-fight |
| `action-playing` | playing, and the first action of a screen that has a hero | `act`, `claimHero` in server.js | which hero a screen plays (memory); the hero's owner (game) | running game | before | every screen: its own view | the screen is connected under that name; the hero is free | the delayed save, only when an owner changed | the owner only | saved-heroes |
| `action-read` | playerDoorMarkers, npcCard, fightCard, thingLook | `act` in server.js | reads only (an owner may change, see action-playing) | running game | no write | none | what the hero can see | none | - | player-doors, map-things |
| `action-player-door` | playerDoor | `playerDoorAction`, `setDoor` in server.js | an ordinary door: the room setup file; a darkness door: the game | running game | after | an ordinary door: every screen: the catalog; DM screens: "mapConfiguration"; every screen its view where vision is or was on; a darkness door: every screen: its own view | the door is visible, in reach, unlocked and free | ordinary: replaced through a temporary file and a rename, not flushed; darkness: saved at once, taken back when that fails | ordinary door: no; darkness door: yes | player-doors, darkness-doors-play, storage-fixture |
| `action-player-light` | playerLight | `playerLightAction` in server.js | the light in the game | running game | after | every screen: its own view | the light is in reach | saved at once, taken back when that fails | yes | player-light-interaction |
| `action-hero-load` | heroLoad | `loadHero`, `heroPictureIn` in server.js | reads a saved hero; writes its picture to the uploads and the hero to the game | server to running game | after the picture, before the game | every screen: its own view | the hero is the player's own (protected mode); room for the picture | picture: written straight to its final name, not flushed; game: the delayed save | the hero yes, its picture no | saved-heroes |
| `hero-file-import` | POST /api/saved-heroes/import: check and apply | `route`, `heroFileIn` in server.js; `add`, `keep`, `sweep` in engine/saved-heroes.js | check: nothing; apply: a new saved hero and its picture, never over another one | server | after | none | joined; the file, its size and its picture; room for another hero | picture, then hero: each replaced through a temporary file and a rename, flushed; the picture is removed again when the hero fails | no | hero-file |
| `hero-edit` | PUT /api/saved-heroes/{id}, from the Character Builder page | `heroEdited`, `heroChangedHere`, `heroTokenOf` in server.js; `change`, `wait`, `forget`, `keep`, `sweep` in engine/saved-heroes.js | the saved hero and its picture; in the open game its sheet and token; for a closed game the change waits in the saved hero | server and running game | after | every screen of the open game | joined, or the passphrase; the file and its size; not changed since it was opened; asked whether the games with it change too | each hero replaced through a temporary file and a rename, flushed; the game by the delayed save | no; the open game yes | saved-heroes, character-builder-server |
| `hero-place` | POST /api/saved-heroes/{id}/add: into a game or a campaign; DELETE /api/saved-heroes/{id} removes the hero as `action-hero-remove` does | `route`, `heroIntoGame` in server.js; `wait` in engine/saved-heroes.js; `add` in engine/campaign-heroes.js | open game: as `action-hero-load`; closed game: a note in the saved hero; campaign made here: heroes/<name>.hero.json in its folder, never over another file | server and running game | after | every screen of the open game | joined, or the passphrase; the join code of the game; the DM for a campaign; room for another hero | replaced through a temporary file and a rename, flushed | no; the open game yes | character-builder-server, saved-heroes |
| `hero-waited` | A game is opened (start, switch) that saved heroes wait for | `heroesThatWaited`, `heroChangedHere` in server.js; `settle`, `forget` in engine/saved-heroes.js | the heroes in the game, their token pictures, and the notes in the saved heroes, which are taken away | running game and server | before (switch) | none; one that cannot go in is said in the chat | as `action-hero-load` | the game at once (`save(true)`); each saved hero replaced through a temporary file and a rename, flushed | yes (the game) | saved-heroes, character-builder-server |
| `action-hero-remove` | heroRemove | `act` in server.js; `remove` in engine/saved-heroes.js | empties the saved hero's file, removes its picture | server | after | every screen: its own view | DM; the hero exists | replaced through a temporary file and a rename, flushed | no | saved-heroes |
| `action-reset` | campaignReset | `act`, `backupBeforeReset` in server.js | copies the game to `state-before-reset-<time>.json` (newest 10 kept), then empties the parts chosen | running game | after the copy, before the emptied game | every screen: its own view | DM | copy: written straight to its final name, not flushed, never over another file; game: the delayed save | the game yes, the copy no | server-robustness |
| `action-kick` | kick | `act`, `saveAuth` in server.js | the hero steps out (game); in protected mode the player's sessions end (sign-in records) | running game and server | sign-in: after; game: before | the person sent away: the entrance; every screen: its own view | DM; not oneself | sign-in: replaced through a temporary file and a rename, not flushed; game: the delayed save | the game yes, the sign-in no | family-play-fight (the sign-in part: none) |
| `story-door` | A step of the story opens a door | `storyDoors`, `openMapDoor` in server.js | the room setup file, a chat line | running game | before the answer of the action that caused it | every screen: the catalog; DM screens: "mapConfiguration"; every screen its view where vision is or was on | the door is shut | replaced through a temporary file and a rename, not flushed; a failure is only logged | the line yes, the door no | encounter-play |
| `timer-table` | Timer (up to 500 ms): the table with no DM | `autoTick` in server.js | turns, answers and rescues in the game | running game | no request | every screen: its own view | somebody is connected, no DM at work, not paused | the delayed save; the marks "quiet" and "calm" of a fight change without one | yes | never-out-no-dm, night-run |
| `timer-follow` | Timer (6 s): monsters that follow | `followWatch` in server.js | moves tokens; may start a fight | running game | no request | every screen: its own view | as timer-table | the delayed save; a monster that gives up following changes without one | yes | family-play-fight |
| `timer-away` | Timer (1 s): players who left | `awayWatch` in server.js | a hero steps out or comes back | running game | no request | every screen: its own view | how long the screen has been gone | the delayed save | yes | family-play-fight |
| `timer-notice` | Timer (500 ms): rolls to notice | `sneakWatch` in server.js | asks for and closes rolls to notice | running game | no request | every screen: its own view | not paused; something is asked or hidden | the delayed save | yes | none |

### Rooms and maps

| Id | Entry point | Function and file | Reads and writes | Scope | Answered, relative to the write | Told to others | Checks before | How written | In a game backup | Test |
|---|---|---|---|---|---|---|---|---|---|---|
| `atlas-travel` | atlasTravel | `atlasTravel`, `atlasSail` in server.js | moves a hero, and those who go along, to the room the region map leads to; at a helm, the harbor the ship lies at and the time it takes | running game | after | every screen: its own view | the hero is the player's own, stands at the way, and no fight holds it; a request answered before is answered the same | saved at once, taken back when that fails | yes | region-maps |
| `door-darkness` | POST /api/darkness-door | `route` in server.js | a darkness door in the game | running game | after | every screen: its own view | DM; the door is one of that kind | saved at once, taken back when that fails | yes | darkness-doors-play |
| `exit-seal` | POST /api/exit-seal | `route` in server.js | the seal of an exit in the game | running game | after | every screen: its own view | DM; the room has a marked exit | saved at once, taken back when that fails | yes | lair-exit-seal-play |
| `room-light` | POST /api/room-light-state | `route` in server.js | the lights put out in the game | running game | after | every screen: its own view | DM; the setup is valid | saved at once, taken back when that fails | yes | room-light-controls |
| `setup-save` | POST /api/map-configuration: save, regions, reset the grid, switch vision | `mapConfigAction`, `writeMapConfiguration` in server.js; `save`, `remove` in storage/legacy/room-setups.js | the room setup file; grid and vision switches in the game | running game | after the file; the game at once or delayed | every screen: the catalog; DM screens: "mapConfiguration"; every screen its view where vision is or was on | DM; the setup is valid; the revision is the one the editor read (409 otherwise) | replaced through a temporary file and a rename, not flushed; the game apart from it | the switches yes, the setup no | map-configuration-routes, setup-save-revision, room-setups-storage |
| `setup-clear` | POST /api/map-configuration: clear | `mapConfigAction` in server.js; `remove` in storage/legacy/room-setups.js | removes the room setup file, then the switches in the game | running game | after | every screen: the catalog; DM screens: "mapConfiguration"; every screen its view where vision is or was on | DM; the revision | file removed first, then the game saved at once: a failure between the two leaves the switch | the switches yes, the setup no | map-configuration-routes |
| `setups-import` | POST /api/map-setups/import, step apply | `mapSetupsApply` in server.js; `together` in storage/legacy/room-setups.js | many room setup files | running game | after | every screen: the catalog; DM screens: "mapConfiguration"; every screen its view where vision is or was on | DM; the whole file is checked first (step check writes nothing) | replaced through a temporary file and a rename, not flushed, one after another; when one fails those before it are put back | no | map-setups-play, room-setups-storage |
| `map-rename` | POST /api/map-manage: rename | `route` in server.js; `saveNames` in storage/legacy/room-setups.js | map-names.json | running game | after | every screen: the catalog | DM; the name is free | replaced through a temporary file and a rename, not flushed | no | map-review-uploads |
| `map-delete` | POST /api/map-manage: delete | `route`, `retireUploadedMap`, `cleanupMapStage` in server.js; `remove`, `saveNames` in storage/legacy/room-setups.js | moves the heroes away and forgets the room in the game; then removes the picture, the setup and the name | running game | after | every screen: the catalog and its view | DM; there is a start map | the game saved at once, then three separate file steps; only the first is taken back, a failed picture can be tried again, the others are only logged | the game yes, the files no | map-review-uploads, map-upload-routes |
| `map-upload` | POST /api/map-upload | `route`, `writeUploadedMap`, `cleanupMapStage` in server.js | a new map picture | running game | after | every screen: the catalog | DM; a whole picture, its size, how many and how much in all, the name is free | written in a folder of its own, then renamed; not flushed | no | map-upload-routes, map-review-uploads |
| `picture-upload` | POST /api/upload | `route` in server.js | a new token picture | running game | after | every screen: the catalog | a picture, its size, how many and how much in all; anybody at the table | written straight to its final name, not flushed | no | server-robustness, storage-fixture |

### Drawn rooms and region maps (off without MAP_BUILDER=1)

| Id | Entry point | Function and file | Reads and writes | Scope | Answered, relative to the write | Told to others | Checks before | How written | In a game backup | Test |
|---|---|---|---|---|---|---|---|---|---|---|
| `drawing-project` | GET and POST /api/map-projects; POST .../boards; POST .../templates and .../templates/{template}; GET and POST .../atlas; Duplicate | `mapProjectRoute`, `manageRoute` in server.js; `saveProject`, `saveCopy` in engine/map-draft-files.js | a project, a board, a template or the region map being drawn, in `atlas/`; the first look also takes over the drawings the campaign brought | running game | after | none | DM's own open screen; the names, how many there are; the region map's revision | replaced through a temporary file and a rename, flushed | drawings part | map-drafts, map-archives, region-maps |
| `drawing-manage` | POST /api/map-projects/{id}/rename and /copy; POST .../boards/{board}/rename and /copy; DELETE of a project or a room | `mapProjectRoute` in server.js; `rename`, `copyProject`, `copyBoard`, `removeProject`, `removeBoard` in engine/map-drafts.js; `removeProject`, `removeBoard` in engine/map-draft-files.js | a project's or a room's name, a copy of either, or its removal; pictures stay in the folder, as a backup may name them; of a deleted project that the campaign brought a mark stays, so that it does not come back | running game, or the server for the library | after | none | DM's own open screen, or the Map Builder's page; the name; a room of the region map is not deleted | project files replaced through a temporary file and a rename, flushed; a deleted project's folder is renamed first, then removed | drawings part (the library: no) | map-library |
| `map-library-in` | POST /api/builder/map/import; POST /api/builder/map/take | `mapLibraryRoute`, `checkedDrawing` in server.js; `takeIn`, `bring` in engine/map-drafts.js | reads a map file, a game's drawing or a campaign's; writes a new map of the library. With check=1 nothing is written | server | after | none | who may use the dashboard, and not from a player's screen; the whole file and every picture in it; the game's DM key | pictures, then rooms, then the project that makes them a map: each replaced through a temporary file and a rename, flushed | no | map-library |
| `map-library-add` | POST /api/builder/map/{id}/add; opening a game that a map waits for | `mapLibraryRoute`, `addMapTo`, `mapPlace`, `mapsArrive`, `putWaitingMaps`, `useGame` in server.js; `addMap` in engine/campaign-map.js; `takeIn`, `copyToWait`, `arrive` in engine/map-drafts.js | a game: a copy of the map among its drawings, and in the running game each room as a map (as drawing-publish); a game that is not open keeps the pictures of the rooms with the copy, and gets the maps when it is opened; a campaign: a new version of its folder with the rooms, their setups and the drawing | a game, or the server | after | the running game: every screen: the catalog | as map-library-in; every room can be played; a campaign of the DM's own with no Create session open | a game: as drawing-publish; a campaign: staged beside the folder and put in its place by two renames, not flushed; a stop between them is undone when the library is next read | a game: drawings part | map-library |
| `drawing-edit` | POST /api/map-projects/{id}/commands; GET .../draft | `mapProjectRoute` in server.js; `appendEdit`, `saveCopy`, `readEdits` in engine/map-draft-files.js | a line for each edit; now and then a whole copy (newest 2 kept); reading cuts off a line a crash left half written | running game | after | none | DM's own open screen; the revision; who is editing; the request was not answered before | the line appended and flushed, cut off again when that fails; the copy replaced through a temporary file and a rename, flushed | drawings part | map-drafts |
| `drawing-picture` | POST /api/map-projects/{id}/assets and .../assets/{digest} | `mapProjectRoute` in server.js; `saveAsset`, `saveProject` in engine/map-draft-files.js; `saveAsset`, `saveProject` in engine/map-draft-database.js | a picture, once for each content, then the project that names it | server | after | none | DM's own open screen; a whole picture, its size, how many | replaced through a temporary file and a rename, flushed | drawings part | map-drafts |
| `drawing-publish` | POST /api/map-projects/{id}/publish | `mapProjectRoute`, `installDrawnMap`, `writeMapReleases`, `writeUploadedMap` in server.js; `saveRelease`, `saveProject` in engine/map-draft-files.js | the release; the room setup, map-releases.json, vision in the game, and last the map's picture; then the project | running game | after | every screen: the catalog | DM's own open screen; the revision; the checks of the drawing; room for one more map | each replaced through a temporary file and a rename; the picture last, which alone makes it a map; what was written before is taken back when a step fails | vision only; the drawing in the drawings part | map-publishing |
| `atlas-publish` | POST /api/map-projects/{id}/atlas/publish | `mapProjectRoute`, `install` in server.js; `saveRelease`, `saveProject` in engine/map-draft-files.js | the release; map-atlas.json, the region maps the game plays; then the project | running game | after | every screen: its own view | DM's own open screen; the revision; every way leads to a map of the game | replaced through a temporary file and a rename, flushed | region-maps part | region-maps |

### Backups of a game

| Id | Entry point | Function and file | Reads and writes | Scope | Answered, relative to the write | Told to others | Checks before | How written | In a game backup | Test |
|---|---|---|---|---|---|---|---|---|---|---|
| `backup-make` | POST /api/v1/game/backups | `backupRoute`, `writeBackup` in server.js; `write`, `remove` in engine/backup-parts.js | the game as it is in memory, to backups/ (newest 20 kept); beside it, in a folder of the same name, the region maps, the drawings and which collections the game uses | running game | after | none | DM | the parts first, each replaced through a temporary file and a rename; the game last, the same way and flushed, never over another file | - | game-backups |
| `backup-import` | POST /api/v1/game/backups/import | `backupRoute`, `writeBackup` in server.js | the file sent, to backups/ (newest 20 kept) | running game | after | none | DM; tried as a game first, without keeping it | replaced through a temporary file and a rename, flushed, never over another file | - | game-backups |
| `backup-restore` | POST /api/v1/game/backups/{id}/restore | `restoreBackup`, `writeBackup`, `adoptGame` in server.js; `write`, `remove`, `begin`, `end`, `settle` in engine/backup-parts.js | a copy of the present game (newest 10 kept) with its parts, then a note of the restore, the region maps and the chosen game; the drawings after it, and only when asked for; last which collections it uses (`workshop-use`) | running game | after | every screen: everything afresh | DM; the chosen file is tried first | copy: replaced through a temporary file and a rename, flushed; game: saved at once, taken back in memory when that fails; room setups may have been renumbered by then | yes | game-backups, storage-fixture |

### Sign-in (protected mode)

| Id | Entry point | Function and file | Reads and writes | Scope | Answered, relative to the write | Told to others | Checks before | How written | In a game backup | Test |
|---|---|---|---|---|---|---|---|---|---|---|
| `auth-login` | POST /api/auth/login and /logout | `authRoute`, `saveAuth` in server.js | sessions in auth.json | server | after the attempt to write | a logout: that session's screens close | the secret; how often it was tried | replaced through a temporary file and a rename, not flushed; a failure is only logged and the answer is still 200 | no | session-security |
| `auth-players` | POST /api/auth/players: add, reset, remove | `authRoute`, `saveAuth` in server.js | players and their join codes (kept as hashes) in auth.json | server | after the attempt to write | reset and remove: that player's screens close | DM; the name is free or known | replaced through a temporary file and a rename, not flushed; a failure is only logged and the answer is still 200 | no | session-security, storage-fixture |
| `auth-sessions` | POST /api/auth/sessions: revoke | `authRoute`, `saveAuth` in server.js | removes sessions from auth.json | server | after the attempt to write | those sessions' screens close | DM | replaced through a temporary file and a rename, not flushed; a failure is only logged and the answer is still 200 | no | session-security |
| `auth-touch` | Any signed-in request | `onChange`, `saveAuth` in server.js | when a session was last used | server | unrelated | none | none | replaced through a temporary file and a rename, not flushed; 5 s later at most, and lost at a stop | no | session-security |

### The library of campaigns

| Id | Entry point | Function and file | Reads and writes | Scope | Answered, relative to the write | Told to others | Checks before | How written | In a game backup | Test |
|---|---|---|---|---|---|---|---|---|---|---|
| `campaign-create` | POST /api/library/campaigns | `dashboardRoute` in server.js; `createCustomCampaign` in engine/game-library.js; `writeJson` in storage/legacy/json-file.js | a new campaign folder | server | after | none | who may use the dashboard; the fields | made beside its place and renamed; most files not flushed | no | campaign-creator |
| `campaign-rename` | POST /api/library/campaigns/rename | `manageRoute` in server.js; `renameCampaign` in engine/game-library.js; `putSettings` in engine/campaign-creator.js | the title in the campaign's own files | server | after | none | the key of the running game; a custom campaign | replaced through a temporary file and a rename, not flushed, file by file; campaign.json is put back when a later one fails | no | library-manage |
| `campaign-duplicate` | POST /api/library/campaigns/duplicate | `manageRoute` in server.js; `duplicateCampaign`, `pinCopy`, `copyPack`, `moveFolder` in engine/game-library.js | a copy of the campaign folder | server | after | none | the key of the running game; the campaign exists | made beside its place and renamed; most files not flushed | no | library-manage |
| `campaign-delete` | POST /api/library/campaigns/delete | `manageRoute` in server.js; `deleteCampaign`, `moveFolder`, `discard` in engine/game-library.js | removes the campaign folder | server | after | none | the key of the running game; a custom campaign no game uses | renamed, then removed | no | library-manage |
| `campaign-import` | POST /api/library/import: check and apply | `libraryPackageRoute` in server.js; `importZip` in engine/campaign-package.js | check: a scratch folder in the data folder; apply: a new campaign folder | server | after (check: after the scratch folder is removed) | none | who may use the dashboard; the package's names, sizes and contents | unpacked beside its place and renamed; not flushed | no | campaign-creator, api-contract |
| `campaign-export` | GET /api/library/export | `libraryPackageRoute` in server.js; `exportZip`, `writeZip` in engine/campaign-package.js | a temporary ZIP in the data folder | server | after; the file is removed when it has been sent | none | who may use the dashboard | written under another name and renamed | no | campaign-creator |
| `campaign-recover` | Any reading of the library | `campaigns`, `recoverPublish` in engine/game-library.js | puts back or removes what an interrupted publication left | server | after | none | the name marks a leftover | renamed or removed | no | game-instances |

### Games

| Id | Entry point | Function and file | Reads and writes | Scope | Answered, relative to the write | Told to others | Checks before | How written | In a game backup | Test |
|---|---|---|---|---|---|---|---|---|---|---|
| `game-create` | POST /api/games | `dashboardRoute` in server.js; `createGame`, `pinCopy`, `saveRecord` in engine/game-library.js; `save` in storage/legacy/game-records.js; `useGame` in server.js | a new game folder with its record and its copy of the campaign, then a switch to it | server | after | every screen: the game changed | the campaign exists; who may make a game | made beside its place and renamed; the record is flushed, the copy is not; removed again when the switch fails | no | game-instances, game-switch-storage |
| `game-switch` | POST /api/games/{id}/resume, POST /api/join | `useGame`, `writeState` in server.js; `setActive` in engine/game-library.js; `saveActive` in storage/legacy/game-records.js; `playedNow` in server.js | saves the running game, reads the other one, writes which one runs, then the date | server | after | every screen: the game changed, and its connection ends | the key of the game, or a code (join) | replaced through a temporary file and a rename, flushed, in that order; a failure before the last but one leaves the first game running | no | game-switch-storage, storage-fixture |
| `game-played` | After a switch | `playedNow` in server.js; `touch`, `saveRecord` in engine/game-library.js; `save` in storage/legacy/game-records.js | the date in the game's record | server | after | none | none | replaced through a temporary file and a rename, flushed; a failure is only logged | no | game-instances |
| `game-rename` | POST /api/games/{id}/rename | `manageRoute` in server.js; `renameGame`, `saveRecord` in engine/game-library.js; `save` in storage/legacy/game-records.js | the name in the game's record | server | after | none | the key of the game | replaced through a temporary file and a rename, flushed | no | library-manage |
| `game-duplicate` | POST /api/games/{id}/duplicate | `manageRoute` in server.js; `duplicateGame`, `copyPack`, `moveFolder`, `saveRecord` in engine/game-library.js; `copy` in storage/legacy/game-state.js; `save` in storage/legacy/game-records.js | saves the game first when it runs; a new folder with its state, pictures, maps, setups and campaign, not its backups | server | after | none | the key of the game | made beside its place and renamed; the copies are not flushed | no | library-manage |
| `game-delete` | POST /api/games/{id}/delete | `manageRoute` in server.js; `deleteGame`, `moveFolder`, `discard` in engine/game-library.js | removes the game folder, backups included; the running one is left for the root game first | server | after | when it ran: the game changed | the key; not the root game; the running one only when asked for | renamed, then removed | no | library-manage |
| `game-dm-key` | POST /api/games/{id}/dm-key | `dashboardRoute` in server.js; `newDmKey`, `saveRecord` in engine/game-library.js; `save` in storage/legacy/game-records.js | a new key (kept as a hash) in the game's record | server | after | none | the present key | replaced through a temporary file and a rename, flushed | no | game-instances |
| `game-publish` | POST /api/games/{id}/save-to-library | `dashboardRoute` in server.js; `exportCampaign` in engine/campaign-export.js; `write` in engine/map-atlas-pack.js; `copyPack`, `repin`, `saveRecord` in engine/game-library.js; `save` in storage/legacy/game-records.js | reads the running game's campaign, setups, maps and shown things; replaces the library's campaign; then the version in the record | server | after | none | the key; the library's version is the one the game started from | made beside its place, then two renames; not flushed; the record is a step of its own | no | campaign-export-roundtrip, integration-end-to-end |
| `game-root-record` | GET /api/games, GET /api/games/running and others | `runningGame` in server.js; `rootGame`, `saveRecord` in engine/game-library.js; `save` in storage/legacy/game-records.js | makes the record of the first game when there is none | server | after | none | none: anybody may ask | replaced through a temporary file and a rename, flushed | no | game-instances, storage-fixture |

### The campaign creator (into the running game's own copy of the campaign)

| Id | Entry point | Function and file | Reads and writes | Scope | Answered, relative to the write | Told to others | Checks before | How written | In a game backup | Test |
|---|---|---|---|---|---|---|---|---|---|---|
| `creator-settings` | POST /api/creator/settings | `creatorRoute` in server.js; `putSettings`, `writeAtomic`, `writeJson` in engine/campaign-creator.js | campaign.json, theme and start files | running game | after | every screen: the catalog (rules: also that the lists changed) | DM; the game is for authoring; the fields | replaced through a temporary file and a rename, not flushed, file by file | no | campaign-creator |
| `creator-creature` | POST /api/creator/creature and /remove | `creatorRoute` in server.js; `putCreature`, `removeCreature` in engine/campaign-creator.js | a creature's text, numbers and picture files | running game | after | every screen: the catalog (rules: also that the lists changed) | as creator-settings; limits | replaced through a temporary file and a rename, not flushed, file by file; a removal is up to three separate ones | no | campaign-creator |
| `creator-monsters` | POST /api/creator/monsters | `creatorRoute` in server.js; `putMonsters`, `writeAtomic`, `writeJson` in engine/campaign-creator.js | the text and numbers of up to a campaign's worth of creatures | running game | after | every screen: the catalog (rules: also that the lists changed) | as creator-settings; every monster is checked before the first is written | replaced through a temporary file and a rename, not flushed, two files for each monster, one after another; a failure leaves those before it | no | monster-statblock |
| `creator-handout` | POST /api/creator/handout and /remove | `creatorRoute` in server.js; `putHandout`, `removeHandout` in engine/campaign-creator.js | a handout's text and the list of them | running game | after | every screen: the catalog (rules: also that the lists changed) | as creator-settings; limits | replaced through a temporary file and a rename, not flushed, file by file | no | campaign-creator |
| `creator-event` | POST /api/creator/event, /event/remove and /goal | `creatorRoute` in server.js; `putEvent`, `putGoal`, `removeEvent`, `writeEvents` in engine/campaign-creator.js | the list of events and goals | running game | after | every screen: the catalog (rules: also that the lists changed) | as creator-settings | replaced through a temporary file and a rename, not flushed | no | campaign-creator, goal-rules |
| `creator-rule` | POST /api/creator/rule and /remove | `creatorRoute` in server.js; `putRule`, `removeRule`, `writeRules` in engine/campaign-creator.js | the campaign's rules catalog | running game | after | every screen: the catalog (rules: also that the lists changed) | as creator-settings; the rule is valid | replaced through a temporary file and a rename, not flushed | no | campaign-creator |
| `creator-picture` | POST /api/creator/picture and /remove | `creatorRoute` in server.js; `putPicture`, `removePicture` in engine/campaign-creator.js | a picture of the campaign | running game | after | every screen: the catalog (rules: also that the lists changed) | as creator-settings; a picture, its size | replaced through a temporary file and a rename, not flushed | no | campaign-creator |
| `creator-materials` | POST /api/creator/materials | `creatorRoute` in server.js; `save` in engine/room-materials.js | what the DM is shown for a room | running game | after | every screen: the catalog (rules: also that the lists changed) | as creator-settings; the lists are valid | replaced through a temporary file and a rename, not flushed, always the same temporary name | no | room-materials, campaign-creator |

### The Workshop (off without WORKSHOP=1)

| Id | Entry point | Function and file | Reads and writes | Scope | Answered, relative to the write | Told to others | Checks before | How written | In a game backup | Test |
|---|---|---|---|---|---|---|---|---|---|---|
| `workshop-file` | POST /api/v1/workshop/imports; PUT and DELETE of one, its file and its mapping; the check in a worker; at the start and every hour | `workshopRoute` in server.js; `start`, `receive`, `copyIn`, `remap`, `remember`, `cancel`, `installed`, `keep`, `drop`, `open`, `sweep`, `checkOne`, `inWorker` in engine/import-staging.js | a homebrew file that waits for the DM, what was found in it, and how a table's columns were read | server, each for one game | after; the check afterwards | none | DM; sizes, how many wait and are kept; the revision | replaced through a temporary file and a rename, flushed, file by file; swept after a day or a week, also with the Workshop off | no | import-staging |
| `builder-keep` | POST /api/builder/{kind} and .../copy; POST /api/homebrew-builder/bring; PUT and DELETE .../{id} | `builderRoute`, `homebrewBuilderRoute` in server.js; `make`, `save`, `copy`, `remove` in engine/builder-library.js | what is made with the builders, in the database | server | after | none | the dashboard; not a player's screen; the revision; the kind's own check | by SQLite in one transaction | no | builder-library, builder-routes, homebrew-builder |
| `builder-look` | POST /api/homebrew-builder/check, open, table and file | `homebrewBuilderRoute` in server.js | nothing | server | none | none | the dashboard; not a player's screen | nothing to replace | no | homebrew-builder |
| `builder-add` | POST /api/builder/{kind}/{id}/add; the opening of a game a copy waits for | `builderRoute`, `placeInGame`, `placeEntries`, `builderDeliveries` in server.js; `add`, `deliver` in engine/builder-library.js; `toCampaign` in engine/builder-kinds.js | a copy in a campaign and in its Create sessions, or in the saved game; then the note that it was added, or that it waits | one campaign or one game | after | every screen: the catalog | the dashboard; the DM of that game; the name; sent twice it is done once | the campaign's files as creator-monsters; the game as every save; the note by SQLite in one transaction. A stop between the two: sent again, a game does not take it twice and a campaign says that the name is taken | in a game: with the saved game | builder-routes |
| `workshop-install` | POST /api/v1/workshop/imports/{id}/install, a file of entries | `workshopRoute` in server.js; `install` in engine/workshop-library.js | a new version of a collection, in the database | server | after | none | DM; the digest of what was shown; the revision | by SQLite in one transaction | no | workshop-library |
| `workshop-use` | PUT /api/v1/workshop/games/{game}/sources; a copy of a game; a restore | `workshopRoute`, `restoreCollections` in server.js; `use`, `copy`, `putBack` in engine/workshop-library.js | which versions a game uses, in the database | one game | after | every screen: that the rules lists changed; DM screens: the effects | DM; the revision; heroes who would lose something; what the versions need | by SQLite in one transaction | which versions, not what is in them | workshop-library |
| `workshop-creators` | POST /api/v1/workshop/creators, DELETE of one; POST of an answer; POST /api/v1/workshop/inbox, PUT of its file, DELETE; installing something of such a file; the start | `workshopRoute`, `invitedRoute` in server.js; `change`, `receive`, `sweep` in engine/workshop-creators.js | who may send homebrew, what they sent, the DM's answers, the last things that happened | server | after | none | DM; for a creator the key of an open invitation; 10 MB, 5 waiting files and 20 a day for each | replaced through a temporary file and a rename, flushed; a file is removed once it is decided on | no | homebrew-creators |
| `workshop-rooms` | POST /api/v1/workshop/imports/{id}/install, a ZIP of rooms | `installHomebrewRooms` in server.js | finished rooms as `drawing-publish`, drawn ones as `drawing-project` | running game | after | every screen: the catalog | DM; the digest of what was shown; space for all of them | as `drawing-publish` and `drawing-project` | as `drawing-publish` and `drawing-project` | homebrew-rooms |
| `workshop-rooms-out` | POST /api/v1/workshop/rooms/export | `homebrewRoomsZip` in server.js | reads rooms of the game into a ZIP, made in memory | running game | no write | none | DM's own screen | none | - | homebrew-rooms |
| `workshop-out` | POST /api/v1/workshop/export | `homebrewBundle` in server.js; `packed` in engine/workshop-library.js | reads installed collections and rooms into a ZIP, made in memory | server, and the running game for rooms | no write | none | DM's own screen | none | - | homebrew-bundle |

### The database (a game is played from it only with EXPERIMENTAL_DATABASE=1)

| Id | Entry point | Function and file | Reads and writes | Scope | Answered, relative to the write | Told to others | Checks before | How written | In a game backup | Test |
|---|---|---|---|---|---|---|---|---|---|---|
| `database` | the start with `BUILDERS=1`, or with `WORKSHOP=1` and `WORKSHOP_STORE=1` (`start` of storage/beside-files.js; with EXPERIMENTAL_DATABASE=1 the Workshop uses the database the games are played from), which also puts the shipped collections there (`stocked`); else none in the server: tools/import_built_in_content.js and tools/import_saved_games.js, and tools/installation_backup.js, which only copies it, run by hand | `begin`, `activate`, `sweep`, `upgrade` in storage/sqlite/generations.js; `acquire` in storage/sqlite/lock.js; `probe` in storage/sqlite/probe.js; `loadSqlite` in storage/sqlite/connection.js | the `db` folder: which database is in use, its lock and the database itself, and the one from before an upgrade ([SQLite foundation](sqlite-foundation.md)) | server | after | none | the runtime, the lock and the version of the tables | by SQLite in one transaction; the small files are replaced through a temporary file and a rename, flushed | no | storage/built-in |
| `database-import` | none in the server: tools/import_saved_games.js, run by hand | `importFiles` in storage/compat/import.js; `keep`, `sweep` in storage/sqlite/assets.js; `open`, `copy` in storage/sqlite/collections.js | reads a whole data folder and never writes there; a new database and its stored files in another folder, with the collections installed in the folder's own database and which of them each game uses, read from a copy of it in the system's folder for temporary files | server | after | none | the target has nothing but `db`; every row and file is read back; the source did not change meanwhile | into a database that nothing uses until all is verified; stored files through a temporary file and a rename, flushed | no | storage/saved-games, storage/saved-games-command |
| `database-export` | none in the server: tools/import_saved_games.js, run by hand | `exportFiles` in storage/compat/export.js | today's files, from a database, in a folder that is new; with a `db` folder that has the installed collections when there are any | server | after | none | the folder is not there yet or is empty; every digest | into a folder beside it, then one rename | no | storage/saved-games, storage/saved-games-command |
| `database-play` | Only with EXPERIMENTAL_DATABASE=1 ([playing from the database](sqlite-foundation.md#playing-from-the-database)): every request, timer and closing screen that changed something; the first start | `writeTurn`, `inTurn`, `undoTurn` in server.js; `gather`, `commit` in storage/play.js; `putGame`, `putHero` in storage/sqlite/play.js; `place` in storage/kept-in-place.js; `note` in storage/legacy/games-in-database.js | all that a turn changed, instead of `autosave`, `hero-sync` and the files of setups, names, records and the running game; once, the kept files to their places, and the note that stops a server that plays from files | running game and server | after | every screen, after the commit | epoch and revision of each game | one transaction with its receipt; the files through a temporary file and a rename, flushed | no | storage/play, storage/play-server |
| `database-folders` | Only with EXPERIMENTAL_DATABASE=1: `game-create`, `game-duplicate`, `game-delete` and `game-publish`; `drawing-publish`, `atlas-publish`, `workshop-rooms`, `backup-restore`, `map-delete`; the next start after a stop halfway; an export | `note`, `settle`, `noteFiles`, `settleFiles`, `settleAll`, `flushTree` in storage/unsettled.js; `keepFiles` in storage/play.js; `publishTurn`, `withDrawings` in server.js | a note beside the games before a folder is made, copied, removed or replaced together with a commit, or before a file is; afterwards folder and files are brought in line with the database | server | after | none | the database says whether the commit was made | the note through a temporary file and a rename, flushed; a new folder is flushed file by file before the commit | no | storage/play-library, storage/play-workshop |

### The installer (a container of its own, not the server)

| Id | Entry point | Function and file | Reads and writes | Scope | Answered, relative to the write | Told to others | Checks before | How written | In a game backup | Test |
|---|---|---|---|---|---|---|---|---|---|---|
| `installer-change` | `distribution/dvtt`: setup, packs, rollback | `open`, `move`, `remove` in installer/store.js | campaign folders in packs/, install.lock.json and .dvtt/, beside compose.yaml; never the data folder | the installation | after | none; the tabletop is stopped and started by the launcher | the catalog's checksums; what the host changed is not replaced; one disk, room on it | unpacked beside its place, listed in a journal, renamed and flushed; undone or finished by the next run | no | installer |

### No write of the game

| Id | Entry point | Function and file | Reads and writes | Scope | Answered, relative to the write | Told to others | Checks before | How written | In a game backup | Test |
|---|---|---|---|---|---|---|---|---|---|---|
| `ai` | POST /api/local-ai/test and /pull | `route` in server.js | nothing of the app's; the AI service may fetch its own model | server | no write | none | DM | none | - | local-ai-server |
| `drawing-look` | POST /api/map-projects/{id}/validate and /preview | `mapProjectRoute` in server.js | checks a drawing, or draws a preview of it | running game | no write | none | DM's own open screen | none | - | map-drafts |
| `read-changes` | GET /api/events, /api/catalog, /api/v1/game/state, /content/{path} | `route`, `recordDiscoveries`, `contentFacts`, `viewFor` in server.js | may change the game while answering: see "State changed while it is sent" | running game | before | the views, when a screen connects | who may read what | the delayed save, where there is one | yes | exploration-persist |

"Answered before" means that a crash or a loss of power within about a second loses a change the sender was told had been made.

## State changed while it is sent

Making and sending a view should only read. Today `broadcastState` in server.js also changes the game:

| Function | What it changes | Saves it |
|---|---|---|
| `recordVisits` | rooms visited | yes |
| `recordDiscoveries` | rooms and pictures revealed to the players | yes |
| `explore` | what each hero has explored | yes |
| `runGoalRules` | goals reached, party goals, area events, chat lines | yes |
| `storyRun` | the story's steps, things granted, chat lines; may write a room setup (`story-door`) | yes |
| `guidedRun`, `guidedPassive` | clues seen, things found, hidden creatures revealed (tokens and the order of a fight), chat lines | **no**: only the next save of something else keeps it |
| `reconcile` of the movement ledger (engine/combat-movement.js) | movement of fights that ended | no |

Reads that change something: `GET /api/events` (a new screen makes a broadcast), `GET /api/catalog` and `GET /content/{path}` (`contentFacts` calls `recordDiscoveries`), `GET /api/v1/game/state` for a player (`playerView` in engine/campaign-ledger.js adds empty lists the game lacked), `GET /api/games` and `GET /api/games/running` (`game-root-record`), any reading of the library (`campaign-recover`).

Kept in memory only, and lost at a restart: when the DM last did something (`dmActed`, so after a restart players are told that the table runs itself), which screen plays which hero, how long somebody has been waited for, who has been gone since when.

## Risks and unknowns, the most serious first

1. **Answered and shown before it is on the disk.** Every ordinary action. Moving to a transaction for each command changes this order for the whole app at once, `act` in server.js.
2. **Changed without a save.** `guidedRun`, `guidedPassive`, the marks "quiet" and "calm" in `autoTick`, a monster that gives up in `followWatch`. With one row written for each change these would be lost, not merely late.
3. **An action that fails halfway is not undone.** `act` has no way back: what was changed before the error stays in memory and is written by the next save.
4. **Sign-in changes are answered as made when the write failed.** `saveAuth` only logs it. A reset join code or an ended session is valid again after a restart.
5. **A backup holds the game, not what it refers to.** Room setups (so every ordinary door), uploaded pictures and maps and their names are not in it. A restored game shows the doors and pictures of today.
6. **Several files, no common end.** `map-delete`, `setup-clear`, `game-publish` with its record, `creator-creature`, `setups-renumber` before the restore or switch it belongs to has succeeded, and the saved heroes after the game.
7. **A game that cannot be read opens empty.** On a switch the answer says nothing of it; when the file cannot be set aside either, `loadState` stops the server, also in the middle of a switch.
8. **A hero's growth can be missed.** The saved heroes only note a hero the first time they see it in a game. When it is loaded and changed before the first save after that, the change is not kept until the next one.
9. **Files written straight to their name, or not flushed.** `backupBeforeReset`, `POST /api/upload`, `heroPictureIn`: a stop in the middle leaves part of a file under a valid name. Only the game, its backups and their parts, the records of games and the saved heroes are flushed.
10. **Leftovers nobody sweeps.** `.import-check-*`, `.export-*`, `.map-upload-*`, `.map-delete-*` and `*.tmp` after a crash.
11. **References nobody checks.** A token keeps the address of a picture that is gone; pictures no token uses are never removed; saved heroes keep notes of deleted games.
12. **Damaged map names are lost or stop the server.** A map-names.json that cannot be read counts as no names, and the next rename writes over it. One that holds only `null` stops the server at the start when there is an uploaded map.
13. **Unknown.** `timer-notice` has no test of its own. How much one action writes when the game is large has not been measured here. Two servers on one data folder are not prevented.

## What each kind of data becomes

| Kind | What | Where now | What it becomes |
|---|---|---|---|
| `live-state` | The live game | `<game>/state.json` | rows of the database, by game; the first thing behind one interface ([below](#the-interface-to-the-live-game)) |
| `explored` | What was explored, and the movement ledger | inside state.json | rows by game, room and hero; written in the same transaction as the move that made them |
| `game-record` | The record of a game | `games/<id>/game.json` | one row for each game ([below](#the-interface-to-the-records-of-games)) |
| `active-game` | Which game runs | `games/active.json` | one server-wide row, changed in the same transaction as the switch |
| `pinned-campaign` | A game's own copy of its campaign | `games/<id>/campaign/`, or the content folder for the root game | files of an unchanging revision; the game keeps a reference to it. What the creator edits stays a draft until published |
| `library-campaign` | Campaigns of the library | `campaigns/custom/<id>/` | published revisions: files that never change, listed in the database |
| `room-setup` | Room setups | `<game>/map-configs/` | split ([below](#the-interface-to-the-room-setups)): the authored setup belongs to the content revision, what play changes (doors) to rows of the game |
| `map-names` | Names of uploaded maps | `<game>/map-names.json` | a column of the uploaded map's row |
| `token-picture` | Uploaded token pictures | `<game>/uploads/` | files stay, named by their contents; rows say which game uses them |
| `map-picture` | Uploaded maps | `<game>/map-uploads/` | files stay, named by their contents; rows say which game uses them |
| `map-drawing` | Rooms and region maps being drawn, their releases and pictures | `atlas/`; with `BUILDERS=1` rows of the database and its picture files | drafts stay rows or files of one game; releases never change; pictures stay files, named by their contents |
| `map-release` | Which release a map of the game was made from | `<game>/map-releases.json` | a column of the uploaded map's row |
| `region-map` | The region maps a game plays | `<game>/map-atlas.json` | rows of the game, or a reference to a release that does not change |
| `saved-hero` | Saved heroes and their pictures | `saved-heroes/` | server-wide rows with a revision; pictures as the other files |
| `backup` | Backups of a game | `<game>/backups/` | an exported package of the whole game with its files; the old JSON files stay readable |
| `backup-part` | What a backup holds beside the game: drawings, region maps, which collections the game uses | `<game>/backups/<backup>/<part>.json` | stay files, beside their backup |
| `unfinished-restore` | The note of a restore under way, with the region maps from before it | `<game>/restore-unfinished.json` | stays a file: whoever opens the game next puts the region maps back, or finds that the restore was finished |
| `workshop-import` | Homebrew files that wait for the DM | `workshop-imports/` | stay files, for a day or a week |
| `workshop-creators` | Invited creators, what they sent and the answers | `workshop-creators/` | records for tables of their own later, if they are wanted there; files that wait stay files |
| `database` | The database: published collections and which of them a game uses, or a copy of a data folder; a saved game is played from it only with the experimental switch | `db/`, only where the Workshop's store or one of the import commands made it | what the other rows move into |
| `reset-copy` | Copies made before a reset | `<game>/state-before-reset-<time>.json` | a backup like any other |
| `unread-state` | Files that could not be read | `<game>/state.corrupt-<time>.json` | stay files, never imported silently |
| `sign-in` | Sign-in records | `auth.json` | server-wide rows, never in a backup or export of a game; "last used" may stay delayed |
| `installed-packs` | Campaigns of a ready-made server, and the installer's own notes | `packs/`, `install.lock.json`, `.dvtt/`, beside compose.yaml | stay files, outside the data folder; the server only reads `packs/` |
| `temporary` | Temporary files | *.tmp, .new-*, games/.unsettled-*, .import-check-*, .export-*, .map-upload-*, .map-delete-* | stay files, outside the database, and are swept at the start |

Content is not to be copied into the game's rows: a game refers to a revision that does not change, and keeps only what play changed.

## The interface to the live game

The server saves and loads the live game only through the first three of these functions, which `create({ folder })` in `app/storage/legacy/game-state.js` gives. The library (engine/game-library.js) makes them and uses the last three; the server takes the same ones from it. `folder` tells it a game's folder by the game's id; the caller sees no path but the ones it prints.

| Function | What it does |
|---|---|
| `load(gameId)` | `{ found: "none" }`, `{ found: "game", state }`, or `{ found: "unreadable", place, reason, keptAs }` when what was there has been set aside; throws `STATE_NOT_SET_ASIDE` when it could not be |
| `save(gameId, text)` | the whole game, as JSON, takes the place of the last one; when it throws, the last one is still there |
| `exists(gameId)` | whether something is saved for the game |
| `peek(gameId)` | the game only to look at, null when there is none or it cannot be read; nothing is set aside |
| `copy(gameId, newId)` | what is saved, readable or not, is saved for a new game too; false when there is nothing |
| `date(gameId)` | when what is saved was made, or null. With the files that is the last save, not the start of the game |

What stays in server.js: when to save (`save`, `flushSave`), what is in the game (`stateText`), how the last save went (`GET /api/health`), the saved heroes after it, and what is said and done about a game that cannot be read. An ordinary save makes no copy of the last one; the copies there are belong to `action-reset`, `backup-make` and `backup-restore`.

The files are its only implementation. `app/tests/storage/game-state-cases.js` is the table of cases another one has to pass as well, with a kit of its own as in `game-state-storage.test.js`. What the interface does not settle yet, because today's behaviour does not need it:

- It answers at once. A database behind a worker answers later, so every caller that counts on a failed `save(true)` or `writeState` being thrown must first learn to wait, and nothing may change the game or switch to another one meanwhile.
- A failed save always means that nothing was saved. A database can also not know; the caller must then look before it saves again.
- It saves without asking which version is replaced, and the game apart from the saved heroes and room setups. Checking a revision, and keeping what belongs to one action in one transaction, needs more than `save`.

Only `deleteGame` in engine/game-library.js still reaches state.json past it: the file goes with the game's folder. A database is told in the same step that takes the game out of the list (`remove` in storage/working.js).

## The interface to the room setups

The server reads and writes the DM's own room setups and the names of uploaded maps only through what `create({ folder })` in `app/storage/legacy/room-setups.js` gives. A setup is text, found by the game's id and the address of the map.

| Function | What it does |
|---|---|
| `prepare(gameId)` | makes ready what the setups are kept in |
| `load(gameId, map)`, `save(gameId, map, text)`, `remove(gameId, map)`, `exists(gameId, map)` | one setup; null when there is none; `remove` throws ENOENT then |
| `stamp(gameId, map)` | a short text that changes with the setup, so that prepared vision is made again |
| `list(gameId)` | every setup: `[{ name, load(), isOf(map) }]` |
| `move(gameId, from, to, text)` | a renumbered room's setup goes to its new address; false when one is there |
| `together(gameId, maps, fn)` | `fn(save)` saves several; when it throws, all are put back, and the error has `notPutBack` |
| `loadNames(gameId)`, `saveNames(gameId, names)` | the names of uploaded maps |

What stays in server.js: what may be in a setup, its size when it is saved, the revision an editor has to know, and what a change means for the catalog, vision and the screens. Reading the setups a campaign ships stays there too (`readShippedMapConfig`): they belong to the content.

`app/tests/storage/room-setups-cases.js` is the table of cases. What the interface does not settle yet:

- A revision is compared by the server before it saves. Between two servers or two waiting requests that is not enough: the save itself must then take the revision it replaces.
- `setup-clear` and `map-delete` change the game and the setups in separate steps. One transaction needs one call for both.
- `move` writes first and removes afterwards. When the second step fails there are two setups, and no later start finishes the move.

These still reach the files past it: `duplicateGame` in engine/game-library.js copies them, `deleteGame` removes them with the folder, and `exportCampaign` in engine/campaign-export.js reads them, without the limit on their size, and leaves out one it cannot read.

## The interface to the records of games

The library reads and writes the records and the note of which game runs only through what `create({ dir, folder })` in `app/storage/legacy/game-records.js` gives.

| Function | What it does |
|---|---|
| `list()` | the ids there are; the caller takes only what is a game's id |
| `load(gameId)`, `save(gameId, record)` | one record, unchecked; undefined when there is none |
| `loadActive()`, `saveActive({ id, at })` | which game runs |

What stays in engine/game-library.js: what a record may hold (`cleanRecord`), leaving out one that cannot be read, the first game's record, and `setActive`, which looks again when a write reports a failure.

`app/tests/storage/game-records-cases.js` is the table of cases. What the interface does not settle yet:

- A game that is being made has its record and state saved into a folder beside the games, and one rename makes them a game together with its copy of the campaign. A game that is deleted leaves the list by a rename too. A database needs its rows to appear and go in step with those renames: `database-folders` above does that.
- Two changes of one record at the same time are not noticed: the record is read, changed and written whole.

The small JSON files are written by `writeJson` in `app/storage/legacy/json-file.js`, which the library also uses for campaign.json.

## The writers that remain

In the order in which they should follow:

1. The other files of a game: uploaded maps (`writeUploadedMap`, `retireUploadedMap`), token pictures (`POST /api/upload`, `heroPictureIn`), and with them the copying and reading past the interfaces named above.
2. The saved heroes and their pictures (engine/saved-heroes.js).
3. Backups and the copies before a restore (`writeBackup`) and before a reset (`backupBeforeReset`).
4. Sign-in (`saveAuth`).
5. The making, copying, publishing and removing of games and campaigns as folders (engine/game-library.js, campaign-export.js, campaign-package.js).
6. The campaign creator (engine/campaign-creator.js, room-materials.js).

## The guard

`app/tests/storage-inventory.test.js` compares the source with [storage-writes.json](storage-writes.json) and fails when they differ. It sees:

- each call that writes, renames, copies or removes a file or folder, opens one for writing or makes a write stream, and each call of `SafeWrite.replaceFile` and of the app's own functions named under `writers`, by file and enclosing function;
- each action in `act`, and each path in `app/openapi.json` that is not only read.

Line numbers, order, comments and the names of helpers inside a function do not matter. When it fails:

1. Decide what the operation is: whose data, answered when, what happens if the write fails, whether a backup needs it.
2. Add a row above, or use the row of the same operation, and correct it if it is no longer true.
3. Put the entry the message prints into storage-writes.json, with the row's id under `operations` (or beside the action or path) and the kind of data under `data`.
4. A new function that writes for others also goes under `writers`, so that its callers are seen.

It does not see: a plain `save()` (every one of them ends in the one operation `autosave`), a change of the game that nobody saves, a new timer, a write function handed on by name, and writes by other programs. The tools under `tools/` are not part of the server and are left out. `tools/installation_backup.js` knows the kinds of data by their place (`KINDS`) and the names of temporary files (`TEMPORARY`): a new one of either belongs there too.

## The test installation

`app/tests/storage-fixture-kit.js` builds one installation through the app itself: two games of two campaigns that use the same id for different numbers, a hero shared by both, a paused fight, doors open and hidden, effects, rewards, an uploaded picture and a lost one. `build(t)` starts it; `listFiles` and `contents` list its files with digests, as they are and with ids and times made equal; `capture()` gives what the DM and two players in different rooms are sent. A change of the storage has to leave `app/tests/storage-fixture.test.js` passing.

Its tests named "today:" hold behaviour that looks wrong and is only recorded: risks 1, 4, 5, 7, 8 and 11, the restart that forgets the DM is there, and the read that makes a record. Whoever repairs one changes its test on purpose.
