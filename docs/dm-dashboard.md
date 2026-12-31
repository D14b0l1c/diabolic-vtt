# DM dashboard: Start, Create and Join

The DM dashboard is the DM's first screen. It keeps **campaign templates** (what a campaign is) apart from **game instances** (one group's run of a campaign), so one campaign can be played by several groups and a template can change without touching a game already running.

| Option | What it does |
| --- | --- |
| **Start** | A new game of a campaign picked from the library. The list is read from the library folders, never written into the code. The game gets its own id, player join code and DM key, fresh state loaded from the campaign, autosave, and a pinned copy of the campaign. The template is not changed. |
| **Create** | The campaign builder. A new custom campaign opens in the tabletop's own builders: map upload, the Map Builder (grid, walls, vision, fog, doors, lights), tokens, monster and NPC sheets, encounters (monsters placed on a map) and the table's items and rules. **Save to library** writes it to the custom library, and it then appears under Start. |
| **Join** | Resume a saved game, picked from the list or typed by its id. All of its state comes back. Resuming as the DM needs DM authority over that game, not the players' join code. |

Players don't see the dashboard. They type their name and choose **Join as Player**, then **Join a game**, where they type the join code. When no game is being played by anybody else, a player can also choose **Start a campaign**, which starts a new game that plays with no DM, or type the code of a saved game to open it (see [The screens](#the-screens)).

The Halloween Haunted Mansion is the first prebuilt campaign, not the VTT itself. It keeps every mechanic it has, and nothing in the dashboard, the library or the game instances is specific to it.

## Storage

Everything lives in the data volume (`DATA_DIR`, `/data` in the container), which is a persistent Docker volume:

```
data/
  campaigns/
    prebuilt/<campaign-id>/     packs installed into the volume (read as templates)
    custom/<campaign-id>/       packs made with Create
  games/
    active.json                 { "id": "<game-id>" }: the game the server runs
    main/game.json              the root game's record (see Migration)
    <game-id>/
      game.json                 the game's record
      campaign/                 the pinned copy of the campaign
      state.json                the saved game (autosaved)
      backups/                  the DM's saved-game backups
      uploads/  map-uploads/  map-configs/  map-names.json
  state.json  backups/  uploads/  map-uploads/  map-configs/  map-names.json
                                the root game, where it always was
```

This is the layout with the games in files. A server that [keeps its games in the database](engineering/switching-to-the-database.md) has their records, saved games, room setups and map names in `data/db/` instead of `active.json`, `game.json`, `state.json`, `map-configs/` and `map-names.json`; campaign copies, backups and uploads stay where they are.

The deployment's own pack (`CONTENT_DIR`, `/content`, mounted read-only) is listed as a prebuilt campaign too. Its id is its `campaign.json` id, or the slug of `GAME_TITLE` when the pack has no `campaign.json`.

Every campaign is named by a source-qualified reference, so the same id in two places gives two entries, each shown with its source:

- `mounted/<id>` is a pack the deployment mounts: `CONTENT_DIR` (one pack) or every folder of `CONTENT_PACKS_DIR` (several; each subfolder is one campaign, its title from its `campaign.json`, or from the folder's name). The Compose file mounts Halloween Haunted Mansion, Winter Wonderland and the Starter Campaign under `/packs`, so one container offers all of them.
- `prebuilt/<id>` is a pack in `data/campaigns/prebuilt/`.
- `custom/<id>` is a pack in `data/campaigns/custom/`.

Mounted and prebuilt campaigns are read-only to the builder; only a custom campaign can be opened in Create. A pack that can't be read (a broken `campaign.json`, an id that doesn't match its folder, or a `schemaVersion` newer than the server reads) is left out of the list and logged once. It never stops the server or the other campaigns.

### Choosing the campaigns

A server may offer any of the shipped campaigns, or none. In `docker-compose.yml`, delete (or put a `#` before) the line under `volumes:` that mounts a campaign you don't want, then run `docker compose up -d`. To have none, take out all three. The server starts and is healthy without a campaign; **Start** then shows the ways to get one: **Import a campaign**, **Create a campaign**, and **Resume a saved game** when there is one.

- **Your own campaigns** (made, imported or duplicated) are in the data volume and are not touched.
- **Games already started** stay under **Join** and play on, with their maps, pictures, notes and creatures: each has its own copy of the campaign. The same goes for a campaign folder that changes: only new games have the change.
- **The first game of a single-campaign server** (`CONTENT_DIR`) has no copy: it reads the mounted folder. Without that folder it stays in the list when it has heroes, and the saved game is kept, but its maps and pictures are missing until the folder is mounted again. Duplicate it while the folder is mounted to get a game with a copy of its own.
- An empty folder under `CONTENT_PACKS_DIR` is not listed. Docker makes one when a mounted folder does not exist.

### Choosing the tools

A server is the complete application unless it is told otherwise. `DVTT_TOOLS` in `.env` (the server's `SERVER_TOOLS`) names the tools it offers, with commas between them; then run `docker compose up -d`.

| Tool | What it is | Needs |
| --- | --- | --- |
| `play` | The table: joining, heroes, dice, fights, exploring, running with or without a DM, saved games, backups, and importing, checking and exporting a campaign | - |
| `maps` | Room setup and map editing: grids, walls, doors, lights, regions, uploaded maps, room setup files | `play` |
| `characters` | The guided character builder, and entries of your own in its lists | `play` |
| `creator` | The Campaign Creator (**Create**, Save to library) and renaming, duplicating and deleting campaigns of the library | `play`, `maps` |

- Empty or left out: every tool. **`DVTT_TOOLS=play`** is a table to play at and nothing else.
- A name the server does not know, or a tool without the one it needs, stops the server at the start; the log says what to change.
- **Nothing is taken away.** Maps with their walls, doors and lights, saved heroes, built sheets and saved games stay as they are and play on, and are all editable again when the tool is back. A room setup saved for a map still applies.
- **A hero without the guided builder:** a player picks a hero of the game, loads a saved hero, or chooses **Make a new hero**, which goes straight to the quick way (a name and a class; the numbers are filled in). A blank sheet can be filled in by hand. A hero made with the guided builder keeps its choices, plays and levels up; only the choices themselves can't be changed.
- **Doors and vision are play.** The DM still opens, closes, locks and reveals doors and switches vision on or off without `maps`.
- **`play,maps`** has no Create session, so the map tools stand in the game being played.
- **A Create session** can't be started or resumed without `creator`. If one was open when it was switched off, the server opens its first game; the session is kept.
- The server refuses the routes and actions of a tool that is off (409 `TOOL_DISABLED`); the pages also hide its controls. It is not a permission: a tool that is on gives nobody a right they did not have. It is not a campaign's [feature switch](campaign-creator.md#feature-switches) either, which is about what one campaign uses.

`GET /api/capabilities` says what the server offers whoever asks ([API](api.md#health-and-version)).

### One campaign layout

Prebuilt and custom campaigns use one layout: the campaign pack the tabletop already reads ([campaign framework](campaign-framework.md#runtime-paths-and-authoring-folders)). A campaign's parts map to that layout as follows:

| Part | Where in the pack |
| --- | --- |
| Info | `campaign.json` (id, title, description, features, `templateVersion`) and `00 Campaign Home.md` |
| Maps | `Lairs/images/<name> map.<ext>`, with an optional `Lairs/<name>.md` note |
| Map setups (grid, walls, vision, fog, doors, lights) | `content/map-configs/<slug>.json` |
| Monsters | `Monsters/<name>.md` (`type: monster`) and `Monsters/images/<name> token.<ext>` |
| NPCs | `NPCs/<name>.md` and `NPCs/images/<name> token.<ext>` |
| Items and rules | `content/rules-catalog.json` (engine/rules-catalog.js) |
| Encounters and starting sheets | `content/game-start.json` (below) |
| Handouts and assets | `Handouts/` (the cover is the image whose name contains "cover") |

### campaign.json

The manifest of [campaign-manifest.js](../app/engine/campaign-manifest.js), with these extra fields. The manifest loader ignores them, except `extraNotes`, `navigationMaps`, `library`, `creatureForms` and `collections`, whose bad entries it leaves out, and `visionAtStart`:

| Field | Meaning |
| --- | --- |
| `description` | One paragraph for the Start list, 500 characters at most. |
| `schemaVersion` | The version of the pack layout. None means 1. A pack with a higher number than the server reads isn't listed. |
| `templateVersion` | The revision of this campaign's content, as a whole number. Create writes 0, and every Save to library adds 1. A pack without it is versioned by fingerprint alone. |
| `status` | `draft` or `published`. Only a custom campaign can be a draft. Create writes `draft`, and the first Save to library writes `published`. A draft can't be started, only opened in Create. |
| `theme` | The campaign's colours: `{ "version": 1, "name": "...", "colors": { "accent": "#rrggbb", "bg": "#rrggbb", ... } }` ([the names](start-screen-and-themes.md)). The names are the page's CSS variables without `--`. Only those names and hex colours are accepted, so a pack can't add other CSS; a theme with anything else is not used. Without it, `content/theme.json` (the same shape) is read. The running game's theme goes to every screen as `catalog.theme`, and the page applies it once the screen has joined. The join screen and the dashboard keep the default palette. A pack without a theme uses the default palette too. |
| `extraNotes` | Notes kept outside the folders the catalog reads, listed in the DM's reference menu: `[{ "path", "group", "audience", "reveal" }]` (`"reveal": "dm"`: a handout the DM shows to the players). See [campaign authoring](campaign-authoring.md#runtime-paths-and-authoring-folders). |
| `navigationMaps` | Names of maps drawn without a grid (travel or navigation overviews). See [campaign authoring](campaign-authoring.md#runtime-paths-and-authoring-folders). |
| `library` | The DM's Library: book covers to choose the book the players' roll found, each book's notes and rolls in one panel, and a Found books shelf for the players. See [campaign authoring](campaign-authoring.md#runtime-paths-and-authoring-folders). |
| `creatureForms` | Creatures with several forms (`[{ "creature", "forms": [{ "tag", "name", "token", "powers", "entryRoll" }] }]`) that change form when they cross a region the DM tagged in the Map Builder. See [campaign authoring](campaign-authoring.md#creatures-with-forms). |
| `collections` | The content collections the campaign needs or suggests: `[{ "source", "versions", "required" }]`. See [campaign authoring](campaign-authoring.md#collections). |
| `visionAtStart` | `true`: a new game starts with vision switched on for every map whose shipped room setup has a vision setup, and off for the others. Absent or `false`: every map starts with vision off. A game that is already saved is never changed by it. See [campaign authoring](campaign-authoring.md#vision-at-start). |
| `createdAt`, `updatedAt` | ISO times written by Create and Save to library. |

### game.json

| Field | Meaning |
| --- | --- |
| `version` | 1 |
| `id` | `main` for the root game, else `g-` and ten lower-case letters or digits |
| `name` | The DM's name for the game (80 characters) |
| `layout` | `root` (files at the data root, pack read live) or `folder` |
| `mode` | `play`, or `authoring` for Create's working game |
| `campaign` | `{ ref, title, schemaVersion, templateVersion, fingerprint }`: the template and the version that was pinned. The fingerprint is a SHA-256 over the pinned files' names and contents, in a fixed order; file times don't count. Start copies the template, then checks that the copy and the template have the same fingerprint, so a template that changed during the copy is copied again once, or the Start is refused. The root game's fingerprint is `live`. |
| `joinCode` | Six letters and digits without 0, O, 1 or I |
| `dmKeyHash` | SHA-256 of the DM key. The key itself is given once, at Start, and is never stored. |
| `createdAt`, `lastPlayedAt` | ISO times |

### content/game-start.json

This optional file is what a new game of the campaign starts with: `{ "version": 1, "sheets": [...], "tokens": [...], "pins": [...], "customContent": {...} }`. `sheets` holds NPC and monster sheets (role `npc` or `monster`). `tokens` holds encounter tokens placed on the campaign's maps. Monsters start hidden, except those the campaign's own file already starts in view (a guardian standing in its hall) while they are still in view when a Create session saves; an NPC keeps the visibility it was saved with. `pins` holds notes pinned on the campaign's maps (`map`, `x`, `y`, `title`, `note`, `shown`; see [map configuration](map-configuration.md), Map pins): a pin with `shown` false is the DM's alone until the DM shows it, so a campaign can bring a player-facing briefing that the DM reveals at the right moment. `customContent` holds the table's own rules-catalog entries. Each part is checked the way the same part of a saved game is, and anything that doesn't check is left out. A new game also starts with vision switched on for the maps that have a vision setup when `campaign.json` says `"visionAtStart": true` (with or without this file). A pack without the file starts empty, as a campaign reset does, so the Halloween pack starts exactly as it always has.

A hidden monster token and a table nobody runs (no DM screen, or a DM screen whose DM has done nothing for the idle time, a minute unless `AUTO_DM_IDLE_MS` says otherwise): the game brings it out by itself (a hero comes near, a fight on its map calls it in on a later round, or nothing else stands there any more), so nothing unseen is left in a room. A hidden creature that sleeps with a guardian (`map-things.json` `guardians`: its name on its map) comes out once that guardian wakes. Three optional fields on a start token say otherwise:

| Field | Meaning |
| --- | --- |
| `"hidden": "story"` | Kept out of sight until the story shows it; nothing else brings it out. The boss of the ending (`map-things.json` `ending`) and every villain are kept this way without the field. |
| `"heroes": [4, 5]` | The party sizes it is written for (1 to 5; five stands for five or more). For another size it is not in the game. |
| `"fades": "<creature name>"` | It is gone once no creature of that name is standing. |

A DM's action stops this until the DM has sat still for the idle time again. While a DM screen is connected the game never takes a token away (one not written for this party size only stays hidden) and never hides again what the DM showed.

## Lifecycle

| Step | Campaign template | Game instance | Who |
| --- | --- | --- | --- |
| Install a prebuilt pack | Copied into `campaigns/prebuilt/<id>/`, or mounted as `CONTENT_DIR` | none | Deployment |
| Create | `campaigns/custom/<id>/` made with `templateVersion` 0 | An authoring game pinned to it, which is then running | DM (dashboard) |
| Build | Unchanged | The authoring game holds the uploads, setups, sheets and tokens | DM (in the tabletop) |
| Save to library | Rewritten from the authoring game; `templateVersion` + 1 | Unchanged; it can be resumed to edit again | DM |
| Start | Read, never changed | New folder, pinned copy, join code, DM key, fresh state from `game-start.json`, saved at once; this game is now running | DM (dashboard) |
| Play | Unchanged | Autosaved a moment after every change, and on stop | Everyone |
| Template updated (new image, Save to library) | Changes | **Unchanged**: the game keeps its pinned copy | Deployment or DM |
| Leave (Start or Resume another game) | none | Saved first; if that save fails, nothing is switched. Every screen is told and returns to its join screen. | DM of the running game |
| Resume | none | Loaded through the same checks as a restart; this game is now running | DM with authority over that game |
| Restart the server | none | `active.json` names the game that comes back | Deployment |

A game is switched in this order:

1. Check authority over the game being left and over the game being opened.
2. Save the game being left. If the save fails, stop and change nothing.
3. Bind the running game's paths, campaign pack, title, theme and feature switches to the new game, and clear every cache that depends on them.
4. Load the new game through the same checks as a restart. A game that has never been played starts from `game-start.json`. If the load fails, the previous game is bound and loaded again.
5. End every event stream with `gameChanged`.

Node handles one request at a time, so no action can run in the middle of a switch. A screen of the game that was left can't act in the next one. The server remembers the connection ids of every game it has left, so an action from one of them is refused with 409 `STALE_CONNECTION` in every game, and that screen must join again. Any other unknown connection id is still treated as nobody (a player), as before. In a game started from the dashboard, an action without a connection is refused with 403 `JOIN_REQUIRED`.

The server runs **one game at a time**: the game in `active.json`. Running two tables at the same hour means two deployments, each with its own data volume. When the DM starts or resumes another game while one is running, the dashboard says so in plain words: the running game is saved first, its players are sent back to the join screen, and it can be resumed later; it asks for the running game's DM key (409 `GAME_IN_PROGRESS` without it). A game that isn't running keeps everything on disk and comes back whole on Resume.

## Migration

No file is moved. The game that existed before game instances, with `state.json` and its folders at the root of the data volume, becomes the **root game**, with id `main`:

- Its record (`games/main/game.json`, `layout: "root"`) is written the first time the dashboard or the join screen asks for the list of games. The only things written are that record and, once another game has been started, `games/active.json`.
- Its state, backups, uploads, map setups and map names stay exactly where they were, and it keeps reading the deployment's pack (`CONTENT_DIR`) live, as it always has.
- A deployment that never opens the dashboard runs exactly as before: same files, same join screen, players join without a code, and the DM is checked as before (`DM_PASSPHRASE` when it is set, otherwise the honor system).
- The root game's save format isn't changed or converted, and no snapshot is made of its campaign. The id `main` is reserved: every other game id is `g-` and ten characters.
- Rolling back to an older image should be safe: an older server ignores `games/` and `campaigns/` and opens the root game. Prove it before deploying. [Back up everything](backup-and-restore.md), run the new image against a restored copy, then open that copy with the previous image (see [Release check](#release-check)).
- If `active.json` or a game record can't be read, the server opens the root game and logs why.

## API

All of these are JSON, and a refusal is `{"error":{"code","message"}}`. Each one also answers under `/api/v1/`.

| Method and path | Authority | What it does |
| --- | --- | --- |
| `GET /api/games/running` | none | The running game's id, name and title, whether a player needs a code (`needsCode`) and whether the DM is checked (`dmProtected`); in protected mode also `session: true` (the signed-in session is the DM's authority), and whoever is signed in may ask, a player too. No code or key is ever sent here. |
| `GET /api/join?code=` | none | The game a join code belongs to, and whether it is the one running now (404 `NO_GAME` if no game has that code) |
| `POST /api/join` `{code}` | dashboard; leave, or an idle table | A player's code of a saved game: the game is opened when it is not the one running, and the answer is the same with `running: true`. 404 `NO_GAME`; 409 `NOT_RUNNING` (a Create session, or the dashboard is not allowed) or `GAME_IN_PROGRESS` (somebody else is connected to the running game); 507 `SAVE_FAILED` (nothing was switched) |
| `GET /api/library/campaigns` | dashboard | The library: `ref`, `id`, `kind` (prebuilt or custom), `source` (deployment or library), `title`, `description`, `templateVersion`, `features`, and `collections` for a campaign that names content collections |
| `POST /api/library/campaigns` `{title, description}` | dashboard | Create: a new custom campaign (201). The title is required; a title already in use gets `-2`, `-3` and so on. |
| `GET /api/games` | dashboard | `{ running, games: [...] }`, every game with its join code, newest played first. It never includes a key or a key's hash. |
| `POST /api/games` `{campaign, name, mode}` | dashboard + leave (a game to play: or an idle table) | Start: 201 `{ game, dmKey }`. The DM key is shown this one time. In protected mode there is no `dmKey`: the DM's session is the DM of every game. `mode: "authoring"` (custom campaigns only) is Create's working game. 404 `NO_CAMPAIGN`; 409 `GAME_IN_PROGRESS`, `DRAFT_CAMPAIGN` or `READ_ONLY_CAMPAIGN`; 507 `SAVE_FAILED` (the server couldn't write to its disk: nothing was switched and the new game isn't kept) |
| `POST /api/games/{id}/resume` | DM of that game + leave | Join (resume): 200 `{ game }`. Restores the saved game exactly; it never reseeds or resets it. 403 `DM_KEY_REQUIRED`; 404 `NO_GAME`; 409 `GAME_IN_PROGRESS`; 507 `SAVE_FAILED` (the server couldn't write to its disk: the running game goes on for every screen) |
| `POST /api/games/{id}/save-to-library` | DM of that game | Create's Save to library, for the running authoring game (see [Save to library](#save-to-library)): 200 `{ campaign, templateVersion, maps, sheets, tokens }`. 409 `NOT_AUTHORING`, `NOT_RUNNING`, `READ_ONLY_CAMPAIGN` or `TEMPLATE_CHANGED` |
| `GET /api/games/{id}` | DM of that game | What a saved game holds: its heroes' names, and how many uploaded pictures, uploaded maps and backups |
| `POST /api/games/{id}/rename`, `/duplicate`, `/delete` | DM of that game | See [Managing the library](#managing-the-library) |
| `POST /api/library/campaigns/rename`, `/duplicate`, `/delete` | dashboard + DM of the running game | See [Managing the library](#managing-the-library) |
| `POST /api/games/{id}/dm-key` | Deployment passphrase | A new DM key for a game whose key was lost: 200 `{ game, dmKey }`. The old key stops working. |
| `GET /api/events?role=player&code=` | join code | A player's screen. In a game started from the dashboard, a missing or wrong code gets one `refused` message (`JOIN_CODE`), and the stream is closed. |
| `GET /api/events?role=dm&gamekey=` | DM of the running game | The DM's screen. In a game started from the dashboard, missing authority gets `refused` (`DM_KEY`). |

When the server leaves a game, every screen gets `{"type":"gameChanged","game":{id,title}}` and its stream is closed.

## Permissions

| Authority | How it is shown | What it allows |
| --- | --- | --- |
| **Dashboard** | `x-dm-key: <DM_PASSPHRASE>` when the deployment sets a passphrase; otherwise anybody (trusted table) | Read the library and the list of games; Create; Start |
| **DM of a game** | That game's DM key (`x-game-key`, or `gamekey=` on the event stream; a DM with several keys sends them comma-separated, as leaving one game for another needs both), or the deployment's `DM_PASSPHRASE`. The root game has no DM key, so it is on the deployment's rule: the passphrase, or the honor system. | Join that game as its DM; resume it; Save to library from it |
| **Leave the running game** | DM authority over the running game, whether or not anybody is connected (a table that has stepped away keeps its game) | Start or resume another game |
| **An idle table** | Nobody is connected to the running game from another browser (the asking browser's own screens do not count). Never in protected mode, and with a passphrase set only for somebody who has it. | Start a new game to play (not a Create session), or open a saved game with its join code. The running game is saved first, as always. |
| **Manage** | For a saved game, DM authority over it. For a campaign, or the root game (which has no key), DM authority over the running game. A request from a player's screen is always refused. | Rename, duplicate and delete |
| **Player** | The game's join code (the root game also takes a player without one, as before). Players can't join an authoring game. | Join as a player |
| **Deployment administrator** | `DM_PASSPHRASE` | Everything above, for every game. Also replaces a game's lost DM key (`POST /api/games/{id}/dm-key`). |

A wrong DM passphrase is asked for again in the same window, and is not kept. After 20 wrong ones in 15 minutes, that address gets 429 `TOO_MANY` from the dashboard, with how long to wait, even for the right one.

Wrong join codes are counted per address. After 20 in ten minutes, that address is refused (429 `TOO_MANY`, or a `JOIN_CODE` refusal on the event stream) for the rest of the ten minutes.

DM keys are 144 random bits. Only their SHA-256 is stored, and they are compared in constant time. They never appear in a log, a game listing, an address the server writes, or a campaign saved to the library.

Unless the server is set to [one code for everybody](#one-code-for-everybody), the join code is for players only. It never grants DM authority, and the DM key is never sent to a player's screen. A game id or a join code only says which game is meant; neither one grants authority. A player's code for a game that isn't running switches the server only at an idle table (see the table above); while anybody else is connected it never does.

The DM key is kept in the DM's browser (`localStorage`, one per game) so that the DM's screen can reconnect and resume the game. Browser storage is not a reliable place to keep it, so there are two ways back:

- **The deployment has a passphrase:** call `POST /api/games/{id}/dm-key` with it. That gives the game a new key, and the old one stops working at once.
- **It has no passphrase (trusted table):** whoever runs the deployment sets `DM_PASSPHRASE`, restarts the server, and then gets a new key the same way. Nobody on the LAN can recover a protected game without that step.

Deployments reached from outside the home network (a private overlay network or other VPN) should always set `DM_PASSPHRASE`. Running without one is trusted-table mode, and the dashboard says so.

### One code for everybody

For a table that trusts each other, a server can be set so that nobody has to keep a DM key: `DVTT_ONE_CODE=1` in `.env` (the server's `ONE_CODE=1`), then start it again. It is off unless you set it.

- **One code per game.** A player chooses **Join as Player**, then **Join a game**, and types the game's code. **Join as DM** opens the dashboard, as before: **Continue** or **Resume** there takes the game's code in place of a DM key. The dashboard's list already has each game's code, so a small window asks for the code only when the list does not have it. The code is under **Join**, **More**. A DM key given earlier keeps working.
- **One DM at a time.** While somebody is the DM, another browser that tries is told who it is, and can join as a player. It can't start, resume, rename, duplicate or delete a game either. Looking at the join screen or the dashboard does not count as being the DM, and the same browser may have several DM screens.
- **Handing over.** The DM presses **Leave**, then the next person joins as DM with the same code. A DM screen that is closed frees the place at once. One that went to sleep or lost the network frees it after about two and a half minutes.
- **What it costs.** Every player has the code, so any player can become the DM when nobody is, and then see what is hidden or delete the game. Without a passphrase, the dashboard shows the codes to anyone who can reach the server. Use it only on a home network, with people you trust. Wrong codes are still limited as wrong join codes are.

It has no effect in protected mode.

**Protected mode** (`AUTH_MODE=protected`, [security model](security-model.md)) replaces all of this with the signed-in session. Every dashboard route needs a DM session (routes not listed in engine/authorization.js are the DM's). A DM session is the DM of every game, so no DM key is asked for, and none is given to the browser: Start and Duplicate answer without `dmKey`, nothing is kept in `localStorage`, and **More** says the session is the game's DM instead of showing a code or key. The session is an `HttpOnly; SameSite=Strict` cookie that page scripts cannot read. The game still gets a key, of which only the hash is stored, so a deployment that goes back to the trusted table keeps every game protected; the passphrase gives a new key then (`POST /api/games/{id}/dm-key`). A signed-in DM's **Games** button opens the dashboard at Join without signing in again. A signed-in player joins the running game without its game code, except a Create session, which players can't join. The game DM keys and join codes are used only in trusted-table mode.

## Save to library

The authoring game's pinned copy is the base. Save to library writes that base, plus what the authoring game has made, into the campaign folder:

- Uploaded maps become `Lairs/images/<name> map.<ext>`.
- Their setups go to `content/map-configs/<slug>.json`, with the map address rewritten. Setups changed on the base's own maps are written the same way.
- Monster and NPC sheets go to `content/game-start.json`, and each also gets a note in `Monsters/` or `NPCs/` with its picture as its token.
- Tokens placed on a map become that map's encounter in `content/game-start.json`.
- Things put on a map by hand (a book, a handout, a picture, an item) go to `content/map-things.json`, each on the square it lies on; one of the campaign's own that was taken away is left out. The rest of that file is kept as it was.
- The table's own rules-catalog entries (items, rules) go to `customContent` in `content/game-start.json`; the pack's `content/rules-catalog.json` is kept as it was.
- `templateVersion` goes up by one, and `updatedAt` is set.

Only an authoring game can save, and only to a custom campaign. A played game never changes its campaign. What is saved is an explicit export. It never includes DM keys or their hashes, join codes, connections, chat, exploration, initiative, combat progress or the game's backups. Everything in the base that the builder can't edit yet is kept as it was: handouts, notes, room scenes, unknown `campaign.json` fields and the rest.

If the template has been saved from another authoring game since this one started, the save is refused (409 `TEMPLATE_CHANGED`) rather than overwriting that work. A save runs synchronously from that version check to its last rename, so two saves can't interleave.

The new version is staged beside the campaign folder as `<id>.save-<random>`. It is then put in place by two renames: the current folder becomes `<id>.old-<random>`, and the staged one becomes `<id>`. A save that stops between the two is put right the next time the library is read:

- If the campaign's folder is missing, `.old` is renamed back.
- If the campaign's folder is complete, a leftover `.old` is removed.
- Unfinished `.save` and `.new` folders are removed.

The library is never left without the campaign.

## Managing the library

Every saved game under **Join** and every campaign of your own under **Create or import** has a **More** button with these. A campaign that came with the server has **Duplicate**.

| | Rename | Duplicate | Delete |
| --- | --- | --- | --- |
| A saved game | Its name in the list. Its id, join code and DM key stay. | A second, separate game: the same heroes, maps, uploads, map setups, progress and pinned campaign, with its own id, join code and DM key. No file is shared. Its backups stay with the first game. The open game is copied as it is at that moment, and stays open. | The game with its heroes, progress, uploads and backups. The campaign stays. |
| A campaign of your own (made with Create, imported or duplicated) | Its title. Its id and version stay. Games already started keep the old title, as they keep their own copy of the campaign. | A new campaign of your own with its own id. A draft's copy is a draft. | The campaign, when no saved game uses it. |
| A campaign that came with the server | No | Yes: the copy is your own, and can be edited | No |

- **The codes:** under **Join**, **More** shows the game's join code for the players, with a Copy button. **Show DM key** is there only in a browser that holds the key: the server keeps no more than its hash, so it cannot show the key elsewhere.
- **Another person takes over as DM:** copy the DM key and give it to them privately: it is full control of that game, deleting it included. On their own device they choose **Join as DM**, **Join**, then **Continue** (or **Resume**) and type the key. That browser keeps it from then on.
- **Deleting asks first**, in the page, and names what goes: the heroes, the uploads, the backups, or the campaign's maps and creatures. **A delete cannot be undone.** Duplicate a game, or Export a campaign, to keep a copy.
- **The open game** can be deleted too: the question says it is open, and **Delete game** closes it first. The server then goes back to its first game. It is refused while a player is still connected.
- **What is never deleted:** the server's first game (`main`, which the server opens when there is no other) and a campaign that saved games use. The refusal says how many games use it and names them. Create sessions count: they are saved games too.
- **Renaming while a Create session exists:** the next Save to library keeps the new title, unless the session was given a title of its own in the Creator's settings.

A request names only an id or a reference, which is looked up in the list, so it can't reach another folder. Every change is one step that no other request can interrupt. A copy is made beside the library and put in its place by one rename. A delete first takes the folder out of the library by one rename (`games/.deleted-...`, `<id>.deleted-...`), then removes it. A server that stops in between leaves nothing in the list, and the leftover is removed at the next start, or the next time the campaigns are read. A copy of a large campaign takes a few seconds, and the open game waits for it, as it does for Start.

## The screens

- **Join screen.** The first screen has the name box, **Join as Player** and **Join as DM**; the join-code box is never on it. **Join as Player** asks what to do: **Start a campaign** or **Join a game**. **Join a game** shows the code box and a **Join** button; a link may carry the code (`?code=ABC234`), which is then already filled in. **Start a campaign** lists the campaigns of the library (drafts left out); picking one starts a new game that plays with no DM, shows its code for the other players, and **Play** goes in. This browser keeps the new game's DM key, as the dashboard does. Starting, and opening a saved game by its code, work at an idle table only ([Permissions](#permissions)): otherwise the player is told that another game is being played. Where the dashboard needs a passphrase the player is told that the DM starts the games at this table. In protected mode **Join as Player** goes straight to the sign-in. A refused join comes back to this screen with the reason. **Join as DM** opens the dashboard. A `?join=dm` link still goes straight into the game being played.
- **Dashboard** (client/dashboard.js), with the default palette:
  - **Start:** the campaign list from the library, grouped by source, drafts left out; a game name; **Start new game**. With no campaign to start: **Import a campaign**, **Create a campaign** and **Resume a saved game** (when there is one). Both ways to get a campaign are under the list too. The new game's join code and DM key are shown once. This browser keeps the key (`localStorage` `dvtt-game-keys`).
  - **Join:** the saved games, with **Continue** for the running one and **Resume** for the others, and a box for a game id or join code. A key this browser doesn't hold is asked for once. Before another game is closed for it, the DM is asked, with how many players are in that one; **Create a campaign**, **Go on** and **Edit** ask the same. **More** renames, duplicates or deletes a game.
  - **Create or import:** two ways, each in its own steps, ending in a game that is played ([The way through](campaign-creator.md#the-way-through)). **Create a campaign:** name, or a copy of another; rules and look; features; review; then a Create session where the DM's **Creator** goes on step by step. **Import a campaign:** choose a ZIP, check what is in it, add it, play. Below them every campaign of the library is listed, with **Check** and **Export** (a ZIP); custom ones also with **Edit** (**Go on** for one not saved yet), which opens the Create session it was left in, and **More** to rename, duplicate or delete (those that came with the server have **Duplicate**).
  - The passphrase, when the deployment has one, is asked for once per tab.
- **In the game.** The DM's menu header shows the players' join code (`Code ABC234`). In a Create session it shows **Save to library** instead, which reports what was written. When the DM changes game, every open screen returns to the join screen with a note.

## Related work

- **Campaign feature switches.** On main the running game's `campaign.json` is read again whenever the server changes game (`bindGame`), and its `features` go to every screen with the catalog, where the screens hide what is switched off. The server refuses the actions of a feature that is switched off ([Campaign Creator](campaign-creator.md#feature-switches)).
- **Campaign Creator and package lifecycle** builds on Create and Save to library: a guided wizard, package import and export with validation, handouts, events, goals and rules. See [Campaign Creator](campaign-creator.md).
- **Authentication** is on main as protected mode ([security model](security-model.md)): with `AUTH_MODE=protected` the signed-in session replaces the DM key, the passphrase and the game join codes, as described under [Permissions](#permissions). The permission table above is the trusted-table mode.

## Decisions

These are the owner-approved recommendations of 2026-12-10, given in review of this design:

1. **One pack layout** for every campaign: the existing layout, plus `content/game-start.json`, `description`, `schemaVersion` and `templateVersion`. No Haunted Mansion file moves, and the engine has no second reader.
2. **Three discovery sources** (mounted, prebuilt, custom) with source-qualified references. Mounted and prebuilt are read-only. A bad pack is isolated and reported.
3. **One running game per deployment**, with switching done as a transaction: stale screens are refused, caches are cleared, and a failed save leaves the switch undone. Concurrent games in one deployment are future work: reviewed again on 2026-12-18 (owner approved recommendation) and kept out of 1.0. Run two tables at the same hour as two deployments, each with its own published port (`ports:` in `docker-compose.yml`), its own data volume and its own Compose project name (`docker compose -p`); one deployment never reads or writes another's volume. Concurrent games are recorded as work after 1.0, covering sign-in, permissions, API routing, event streams, caches, storage and migration together, with no partial version in 1.0.
4. **Pinned snapshots** with a content-based fingerprint, and a check that the copy is a single version of the template.
5. **The root game `main`** is preserved as it is: no move, no conversion, no snapshot, and the same entry for players and the DM. Rollback is proven by a real upgrade-and-rollback test before deploying.
6. **Permissions** separate the deployment's authority (the passphrase) from a game's (its DM key) and from a player's (the join code). Leaving a game always needs its DM. Wrong codes are rate-limited. A lost key is recovered with the passphrase. HTTP-only sessions come with the authentication work (since done: protected mode).
7. **Join** keeps three steps apart: finding the game (by list, id or code), authenticating, and making it the running game. Join never reseeds a game.
8. **Create** uses an explicit authoring mode with draft and published campaigns. Save to library is a sanitized export with a version-conflict check, a recoverable swap, and nothing lost that the builder can't edit yet.

## Release check

Before this ships to a live deployment:

- [Back up everything](backup-and-restore.md).
- Run the new image against a copy of it. Check that the root game opens with its heroes, tokens, fog and campaign progress, that players join without a code, and that the DM is checked as before.
- Start a second game, resume the root game, and stop the server.
- Open the same copy with the previous image, and check that the root game is unchanged.

The automated part is app/tests/game-instances.test.js and app/tests/library-manage.test.js; saves of 0.4.0, 0.5.0 and 0.6.0 are in app/tests/upgrade-compatibility.test.js. The dashboard was merged to main in `319a248`; the browser checks of its items are tracked in Phase 10 of the [roadmap](roadmap.md#campaign-library-and-game-instances-dm-dashboard).
