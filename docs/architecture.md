# Architecture and developer guide

Diabolic VTT is a self-hosted virtual tabletop for D&D 5E (2014) with independent campaign packs. One Node.js server, with
no third-party packages, serves the browser pages, keeps the game, and decides every rule that matters on the server; the
pages draw what they are sent. This page describes the program as it is on `main`: where things live, how a request flows,
the engine modules, the API, the Campaign Creator's round trip, and how it is tested.

## Repository

| Path | What it holds |
|---|---|
| `app/server.js` | The HTTP server: routes, the live event stream, `POST /api/action`, catalogs, game state, saving, the game library binding |
| `app/engine/` | Pure modules the server (and, for some, the pages) use: rules, maps and sight, terrain and height, campaigns, security ([below](#engine-modules)) |
| `app/storage/` | Where the live game, its room setups and map names, and the records of games are kept, each behind a small interface; today files, in `legacy/` ([storage inventory](engineering/storage-inventory.md#the-interface-to-the-live-game)). The rest is a SQLite database, which a normal start does not load: the Workshop keeps installed homebrew in it, the builders their library, drawn maps and a second copy of the saved heroes (`BUILDERS=1`), and behind an experimental switch whole games are saved there (`GAME_STORAGE`), with [rows of their heroes, monsters, gear and spells](engineering/sqlite-foundation.md#the-game-in-rows) beside them, and with the [shipped collections](engineering/sqlite-foundation.md#in-the-games-of-a-server) and the [campaigns made here](engineering/sqlite-foundation.md#campaigns-made-here) in its tables ([SQLite foundation](engineering/sqlite-foundation.md)) |
| `app/client/` | The browser pages: `index.html`, `style.css`, `app.js` and one script per tool (the DM's modes, map cards, Map Builder, sheets, dashboard, Creator, ...). Six pages stand by themselves: those of the builders, which need no game, `characters.html` ([Character Builder](character-builder.md)), `monsters.html` ([Monster Builder](monster-builder.md#the-monster-builder-page)), `homebrew.html` ([Homebrew Builder](homebrew-builder.md)) and `maps.html` ([map library](map-library.md)); and `send-homebrew.html` (for [invited creators](workshop.md#invited-creators)) and `api-docs.html` |
| `app/monster-profiles/` | The Halloween campaign's level 1 to 20 monster profiles (a pack may bring its own in `content/monster-profiles/`) |
| `app/catalogs/srd-5.1/` | The SRD 5.1 PDF and the JSON catalogs taken from it, served at `/srd/` |
| `app/installer/` | Changes the campaigns of a ready-made server; not part of the running server ([installer](installer.md)) |
| `app/openapi.json` | The OpenAPI 3.1 description of every route and action |
| `app/tests/` | The regression suite (`*.test.js`), the security and performance suites in `security/` and `performance/`, test kits and save fixtures |
| `tools/` | Publication tools (Python), the DM walkthrough and stat block generators, release tools, the imports of the shipped collections and of a data folder into the database, the CI helpers in `tools/ci/`, the [distribution inventory](distribution-inventory.md), [campaign downloads](campaign-downloads.md), [monster downloads](monster-downloads.md) and [release downloads](release-downloads.md) in `tools/distribution/` |
| `distribution/` | The Compose file, settings, installer launchers and packs folder of a server that runs a ready-made image ([selected campaigns](selected-campaigns.md)) |
| `campaigns/` | The shipped campaign packs: Halloween Haunted Mansion and Winter Wonderland |
| `VTT Engine/Starter Campaign/` | A small generic campaign that shows the pack format |
| `docs/` | Guides for players, DMs, authors and developers |
| `docker-compose.yml`, `app/Dockerfile` | The one container and its data volume |

## How it runs

The image (`app/Dockerfile`) is Node 26 LTS on Alpine, pinned by digest; the program also runs on Node 22 and 24 (`engines`
in `app/package.json`) and the continuous integration tests all three. `docker-compose.yml` starts one service,
`diabolic-vtt`, on port 30000 with the data volume `diabolic-vtt-data` mounted at `/data`. Every folder under `/packs`
(`CONTENT_PACKS_DIR`) is a campaign of the library, mounted read only: the two shipped campaigns and the Starter Campaign.
Optional rulebook PDFs are mounted at `/books`. The optional `local-ai` profile adds a model service reachable only inside
the Compose network. Without Docker, `node app/server.js` with `CONTENT_DIR` (one campaign) and `DATA_DIR` runs the same
program ([getting started](getting-started.md#without-docker-run-it-with-nodejs)).

**Games and the library.** The DM dashboard starts, resumes and creates games ([DM dashboard](dm-dashboard.md)). The
server runs one game at a time and binds every path, cache and campaign pack to it (`bindGame` and `useGame` in
`server.js`); each game has its own saves and a pinned copy of its campaign, so a later change to the campaign never changes
a started game. The library and the game records are in `engine/game-library.js`; Save to library is in
`engine/campaign-export.js`.

**One request.** A page joins the live event stream (`GET /api/events`) and is sent a `hello` with its connection id, then
`state` messages cut for that screen (`viewFor()`): a player's screen is sent only its heroes' rooms, what the DM has shown,
and nothing the DM keeps (hidden tokens, monster numbers, area events, victory lines, goal conditions, the terrain heights
and the ground under other heroes). Every change is a request: `POST /api/action` with a `type`, or a route of its own. The server finds
who sent it from the connection (`x-connection`) or, in protected mode, the signed-in session, never from the body; it checks
the request, changes the game, saves it, and sends each screen its new view.

**Two security modes.** Trusted-table mode (the default) is the honor system, with an optional DM passphrase and per-game
join codes and DM keys. Protected mode (`AUTH_MODE=protected`) adds DM and player sessions (HTTP-only cookie, expiry,
revocation), DM-made join codes and hero ownership. A signed-in DM is the DM of every game, and no DM key is handed to the
browser. `engine/authentication.js` signs in; `engine/authorization.js` holds the one table of what every route needs, and
`server.js` applies it in one gate at the top of `route()`. See the [security model](security-model.md).

## Engine modules

Every module in `app/engine/` is pure: no files, no network, no game state of its own unless it says so. The server loads
them; the rules modules are also served to the browser as `/engine/bundle.js`, and a few map and campaign modules as
single files under `/engine/` ([list](engine-modules.md#play-and-map-modules)).

| Group | Modules | Guide |
|---|---|---|
| Rules (2014) | `item-effects.js`, `candy-effects.js`, `rulesets.js` (the rulesets this version plays), `abilities-2014.js`, `races-2014.js`, `classes-2014.js`, `subclasses-2014.js`, `multiclass-2014.js`, `class-options-2014.js`, `spellcasting-2014.js`, `backgrounds-2014.js`, `conditions-2014.js`, `concentration-2014.js`, `effects.js`, `character-build.js`, `build-sheet.js`, `derive-sheet.js`, `legacy-level.js`, `hero-spells.js`, `turn-guide.js`, `rules-catalog.js`, `content-catalog.js`, `content-contract.js` | [Rules engine modules](engine-modules.md) |
| Maps, sight and doors | `vision.js`, `vision-runtime.js`, `vision-check.js`, `sight-shape.js`, `one-way.js`, `map-configuration.js`, `map-grid.js`, `map-setup-bundle.js`, `map-setup-lint.js`, `map-setup-status.js`, `door-interaction.js`, `darkness-doors.js`, `room-light-state.js`, `carried-light.js`, `exploration.js`, `exploration-store.js`, `reveal-areas.js`, `hero-preview.js`, `map-pins.js`, `map-drawings.js`, `map-regions.js`, `lair-exit-seal.js` | [Vision engine](vision-engine.md), [map configuration](map-configuration.md), [map grid](map-grid.md) |
| Terrain, movement and height | `terrain.js` (areas, their flags, `elevation`, `slope`, `underFt`, `levelId`), `terrain-cost.js`, `movement.js`, `combat-movement.js`, `elevation.js` (the ground under a point, stacked levels, walks, falls), `flight.js` (flying, hovering, climbing), `area-3d.js` (spheres, cones, cylinders and lines in three dimensions), `vision-elevation.js` (walls and lights with a height, ledges, level floors, cover with height) | [Engine modules: play](engine-modules.md#play-and-map-modules), [Map Builder: elevation](map-builder-guide.md#elevation-in-five-minutes) |
| Campaigns | `campaign-manifest.js` (paths `campaign.json` may name), `campaign-theme.js`, `area-events.js`, `goal-rules.js` (goals that open or resolve by themselves), `creature-profiles.js`, `monster-statblock.js` (whole stat blocks, built or imported), `creature-forms.js` (creatures with forms, known by their identity), `campaign-ledger.js`, `lair-counterplay.js`, `party-ledger.js` | [Campaign authoring](campaign-authoring.md), [Campaign Creator](campaign-creator.md) |
| Heroes at the table | `level-up.js`, `hero-growth.js`, `hero-add.js`, `hero-options.js`, `hand-spells.js`, `spell-outcomes.js`, `play-powers.js`, `save-rules.js`, `saved-heroes.js`, `hero-file.js`, `content-origins.js` | [Engine modules: heroes](engine-modules.md#heroes-levels-and-spells-in-play), [Hero files](hero-files.md) |
| Playing without a DM | `encounter-play.js`, `encounters.js`, `monster-moves.js`, `guided-exploration.js`, `map-things.js`, `map-exits.js`, `village-travel.js`, `lore-play.js`, `milestone-levels.js`, `night-run.js` | [Engine modules: without a DM](engine-modules.md#fights-and-exploration-without-a-dm) |
| Drawn rooms | `scene-model.js`, `scene-geometry.js`, `scene-commands.js`, `scene-compile.js`, `map-drafts.js`, `map-update.js`, `map-draft-files.js`, `map-draft-database.js`, `map-draft-carry.js`, `map-file.js`, `campaign-map.js`, `map-kits.js`, `map-generators.js`, `atlas.js`, `atlas-travel.js`, `environment.js`, `environment-rules.js`, `vertical-movement.js` | [Drawing a room](map-builder-draw.md), [Region maps](region-maps.md), [The map library](map-library.md) |
| Homebrew | `workshop.js`, `workshop-library.js`, `workshop-creators.js`, `import-staging.js`, `import-check.js`, `import-formats.js`, `homebrew-kinds.js`, `content-effects.js`, `homebrew-class.js`, `homebrew-text.js`, `homebrew-rooms.js`, `homebrew-bundle.js` | [The Workshop](workshop.md), [Engine modules: homebrew](engine-modules.md#homebrew-and-the-workshop) |
| The builders' library | `builder-library.js`, `builder-kinds.js`, `homebrew-builder.js`, `campaign-heroes.js` | [The library of the builders](builder-library.md) |
| Library and Creator | `game-library.js`, `campaign-creator.js`, `campaign-export.js`, `campaign-send.js` (a running game's changes, into the library), `campaign-package.js` (ZIP made and read by our own code) | [DM dashboard](dm-dashboard.md), [Campaign Creator](campaign-creator.md), [Monster builder](monster-builder.md) |
| Security and helpers | `authentication.js`, `authorization.js`, `server-tools.js`, `picture-url.js`, `local-ai.js` | [Security model](security-model.md), [Local AI walkthrough](local-ai-walkthrough.md) |

The table names the main modules of each group; [the module list](engine-modules.md) has every one.

A test fails when an engine file names a shipped campaign: campaign facts belong in the packs.

## The DM's screen

The DM's page has three modes, **Play**, **Build** and **Combat** (`client/dm-modes.js`). A mode only changes what comes
first on the screen and sends nothing to the server. Clicking a door, a light or a terrain area opens its map card
(`client/map-cards.js`), whose buttons use the requests the Map tab already uses. See [the DM's modes and map
cards](dm-ui-modes.md).

On any screen, `client/map-effects.js` can draw [light and surface effects](map-effects.md) over the map picture with WebGL 2. It uses only what that screen was already sent, and the choice is kept in the browser.

## The API

The contract is [docs/api.md](api.md): every route, live message and action type, with who may use it. API v1:

- Every `/api/<path>` also answers as `/api/v1/<path>`; `/api/v1/game/state`, `/api/v1/game/backups` and
  [`/api/v1/workshop/...`](workshop.md) are v1's own.
- Every `/api` answer carries `API-Version: 1`. A deprecated way of asking keeps working for the rest of v1 and is answered
  with `Deprecation: true` and a `Warning` ([versioning](versioning.md#the-http-api-v1-and-its-deprecation-policy)).
- Every refusal is JSON `{"error":{"code","message"}}`, with a fixed upper-case `code` and a status that says the kind of
  refusal (400, 401, 403, 404, 405, 409, 413, 415, 422, 429, 500, 503, 507).
- `app/openapi.json` is served at `/api/openapi.json`, and `/api/docs` draws it. `api-doc.test.js` and `openapi.test.js`
  fail when a route or action of `server.js` is missing from either, and `authorization-matrix.test.js` when a route has no
  row in the authorization table.

## How things are brought in

Everything that is imported is read, checked and shown before it is saved, and nothing on the way changes a running game.

| What | Where | Read by | Kept in |
|---|---|---|---|
| A hero file or a character sheet PDF | **Load a saved hero**, the [Character Builder](character-builder.md) page | the page reads the PDF; `POST /api/saved-heroes/import` checks the hero and works its numbers out again | the server's saved heroes |
| A monster | the Campaign Creator | `monster-statblock.js`, `POST /api/creator/monsters` | the campaign of the Create session |
| A map: picture, PDF or Universal VTT file | **Bring in a map** | the page; then the ordinary map upload and room setup routes | the running game |
| Homebrew: JSON, CSV, text, PDF or ZIP | the **Homebrew** panel | the page makes one [standard format](import-formats.md) of it; `/api/v1/workshop/imports` checks it in a worker | the database, and each game chooses what it uses |
| A campaign | the DM dashboard | `campaign-package.js`, `POST /api/library/import` | the library |

## The Campaign Creator round trip

A campaign is a folder (a pack): notes, pictures and `content/` files ([campaign authoring](campaign-authoring.md)). The
Creator works on that same folder; it has no format of its own.

1. **Create** makes a draft custom campaign (`campaign.json` with `templateVersion` 0) and opens a game on it.
2. The Creator panel (`client/creator.js`, routes under `/api/creator/`, file work in `engine/campaign-creator.js`) writes
   monsters, NPCs, profiles, pictures, handouts, area events, goals, rules and maps into the ordinary files.
3. **Save to library** (`engine/campaign-export.js`) writes the session's maps, sheets, tokens and pins back into the
   folder and raises `templateVersion` by one.
4. **Export** makes a ZIP and **Import** reads one (`engine/campaign-package.js`), refusing hostile archives; every import is
   checked with `validatePack`.

A campaign written by hand opens in the Creator and is saved back as it was: `winter-creator-roundtrip.test.js` opens the
Winter Wonderland pack, saves it, and compares it with the pack file by file (`pack-compare.js`), and the shipped pack was
re-saved through the Creator. Every campaign the library exports imports again (`campaign-export-roundtrip.test.js`).

## Tests and continuous integration

| Suite | Command | What it holds |
|---|---|---|
| Regression | `node --test app/tests/*.test.js` | Engine modules, every route and action, the pages' scripts, both campaigns' content, the docs the tests read (API, walkthrough control names, changelog shape), upgrades from every earlier save |
| Security | `node --test --test-concurrency=1 app/tests/security/*.test.js` | Every `/api` route swept signed out, as a player and as the DM; every action swept by role; malformed requests, uploads, headers, a long session |
| Storage | `node --test --test-concurrency=1 app/tests/storage/*.test.js` | The SQLite database: worker, upgrading an older one, lock, recovery, crashes, a data folder copied in and written out again, playing from it with the Workshop and the map builder, and that a normal start loads none of it. [The ordinary tests can run on it too](engineering/sqlite-foundation.md#the-ordinary-tests-on-the-database) |
| Performance | `node --test --test-concurrency=1 app/tests/performance/*.test.js` | Many requests at once, multiplayer sync, map drawing, rooms with heights, memory, save reliability |
| Publication tools | `python -I -m pytest -q tools/tests/` | Export, validation, packaging, the DM walkthrough generator, release versioning |

Test kits (not test files): `server-test-kit.js` (a server of its own on a temporary data folder; a start is given a
minute), `api-test-kit.js` (screens that keep an event stream open), `auth-kit.js` (protected mode with sessions),
`darkness-kit.js` (rooms in the dark), `seeded-dice.js` (dice a test can know), `net-guard.js` (a machine with no
internet), `pack-compare.js` (two campaign folders compared by meaning), `performance/assurance-kit.js` and
`performance/probe.js` (the security and performance suites' server and memory probe). Saved games of every earlier release
are in `app/tests/fixtures/saves/`. Tests use a free port of their own and a temporary data folder, never the game's.

`.github/workflows/ci.yml` runs, for every pull request, every push to `main` and every night: the regression suite on Node
22, 24 and 26 with the storage suite and a startup smoke test; the publication tools on Python 3.11 to 3.14 (and 3.14 on Windows); the storage
suite and the switch to the database on Windows; the security and performance suites; the assurance gate (`tools/ci/assurance-gate.js`: no skipped test, every todo test names an open
finding of the [system acceptance plan](system-acceptance-plan.md)); the Halloween campaign integrity checks; and a container
build with its health check. The nightly endurance job repeats the long session, the performance suite and the Halloween
play-through. `.github/workflows/release.yml` checks a release (`tools/ci/release-check.js`) and never publishes anything.
`tools/ci/browser-smoke.js` opens the game in installed desktop browsers, headless, at desktop, tablet and phone sizes.

## Development boundary

Campaign packs hold the setting, story, people, encounters, progression and special rules. The engine provides reusable
pieces: maps, sight, terrain and height, sheets, dice, combat, inventory, modifiers, saving and configurable rules. A
campaign switches its special mechanics on or off in `campaign.json`, and the server refuses a switched-off one (409
`FEATURE_OFF`).

Keep campaign content and application changes in separate branches and commits. When a campaign needs something the engine
cannot do, record the gap with the campaign and build the engine part on its own, for every campaign. See the
[contribution workflow](../CONTRIBUTING.md).

## Known limitations

- One game runs at a time in a deployment; a table that plays at the same hour as another needs its own deployment.
- Trusted-table mode is the honor system: anyone who reaches the address can join, and a public repository also exposes
  the DM notes of its campaigns. Use [protected mode](security-model.md) for a game others could reach.
- The local DM and player assistants (roadmap Phases 8 and 9) are not built; the optional Local AI panel only checks a
  model service and runs a test prompt.
