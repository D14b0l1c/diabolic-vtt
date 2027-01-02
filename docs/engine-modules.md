# Rules engine modules

The rules modules in `app/engine/`; the map, height and campaign modules the server plays with are listed under [Play and map modules](#play-and-map-modules), what they become at the table under [Heroes, levels and spells in play](#heroes-levels-and-spells-in-play) and [Fights and exploration without a DM](#fights-and-exploration-without-a-dm), homebrew under [Homebrew and the Workshop](#homebrew-and-the-workshop), and the [architecture guide](architecture.md#engine-modules) groups every module. The server loads `rules-catalog.js` and `build-sheet.js` (and through it the derived-sheet engine), and serves them all to the browser as `/engine/bundle.js`; the Docker image copies the folder. All data in them is System Reference Document 5.1 material (CC BY 4.0, see `LICENSE-SRD.md`) or original structure; options from the printed books belong in private local content.

| Module | Guide | What it does |
|---|---|---|
| `rulesets.js` | – | The rulesets this version plays: id, label, core content namespace and the database's spelling. The only file that writes a ruleset id; also served to the pages as `/engine/rulesets.js` |
| `abilities-2014.js` | [ability-engine.md](ability-engine.md) | Standard array, point buy, rolled scores, modifiers, layered permanent and temporary scores |
| `races-2014.js` | [race-engine.md](race-engine.md) | Nine races and four subraces with validated choices |
| `classes-2014.js` | [class-engine.md](class-engine.md) | Twelve classes: hit dice, saves, proficiencies, level progression, spell slots |
| `homebrew-class.js` | [workshop.md](workshop.md#classes) | A class made at home: checked, and known to the modules here only while the build that carries it (`custom.classes`) is worked on, with `within(build, fn)` |
| `subclasses-2014.js` | [subclass-engine.md](subclass-engine.md) | One subclass per class, unlock levels, local extensions |
| `multiclass-2014.js` | [multiclass-engine.md](multiclass-engine.md) | Prerequisites and ordered advancement (off by default) |
| `class-options-2014.js` | – | Per-level class resource numbers, option lists with prerequisites (fighting styles, metamagic, invocations, pact boons, lands, hunter options and more), subclass spell lists, choices due per level, starting equipment choices |
| `spellcasting-2014.js` | – | Cantrips and spells known, prepared-spell formulas, single-class and multiclass spell slots, pact magic, save DC and attack bonus, cantrip tiers, ritual rules, class spell lists from the spell catalog |
| `backgrounds-2014.js` | [background-engine.md](background-engine.md) | Acolyte plus custom background definitions |
| `character-build.js` | [character-and-companion-builders.md](character-and-companion-builders.md) | Versioned build records; companion builder proposal |
| `effects.js` | [effects-engine.md](effects-engine.md) | Declarative modifiers with stacking, duration and removal events. The server keeps the game's active effects in it: the DM puts them on tokens, rounds count per room, and they change rolls, AC and speed in play ([active effects in play](effects-engine.md#active-effects-in-play)) |
| `conditions-2014.js` | [effects-engine.md](effects-engine.md#conditions-appengineconditions-2014js) | Server only: the SRD conditions on a token change d20 rolls (advantage, disadvantage, automatic failures, critical hits) and speed. Several sources cancel under the 2014 rules |
| `content-catalog.js` | [content-catalog.md](content-catalog.md) | Registry for core, local and campaign content packs |
| `content-contract.js` | [content-contract.md](engineering/content-contract.md) | The content pack file, content keys, pinned references, licenses and the digest that names a release. Used by the server for the origins in hero files, and by the [database's content part](engineering/sqlite-foundation.md#content), where the Workshop keeps what the DM installs |
| `built-in-packs.js` | [sqlite-foundation.md](engineering/sqlite-foundation.md#the-applications-own-collections) | The SRD 5.1 with its races, classes and backgrounds, and what the two campaigns have of their own (monsters, people, items, feats), as content packs with their version labels and licenses. Used when the Workshop's database opens, and by the import command |
| `npc.js` | [content-contract.md](engineering/content-contract.md#people) | What an entry of the kind `npc` may say: a person with a name, their race, class and role, and where their numbers are |
| `content-origins.js` | [hero-files.md](hero-files.md#where-entries-come-from) | Which collection, campaign or game the entries in a hero's build are from (`build.origins`) |
| `build-sheet.js` | [derive-sheet.md](derive-sheet.md) | The link between a sheet's optional build record and the engine: build checks, catalogs, derive on save, play-state counters |
| `derive-sheet.js` | [derive-sheet.md](derive-sheet.md) | Full sheet from a build record: hit points, AC, saves, skills, attacks, spellcasting, features, warnings; level-up choices; mapping to the current sheet fields |
| `item-effects.js` | [derive-sheet.md](derive-sheet.md) | What a thing worn or carried, or a feat, says in its `effects`, as numbers, skills, resistances and counters on the sheet |
| `candy-effects.js` | [effects-engine.md](effects-engine.md) | What eaten candy does to a hero and crushed candy to the monsters of a fight |
| `hero-file.js` | [hero-files.md](hero-files.md) | A hero as a file for another server, with the numbers of the table's own entries it uses; where those come from and whether they may be shared; what a file's hero needs that this server does not have |
| `turn-guide.js` | [api.md](api.md) (`turnGuide`, `turnMark`) | Server only: what a hero in a fight has used of its action, bonus action and reaction, kept on its line of the initiative order |
| `hero-spells.js` | [derive-sheet.md](derive-sheet.md#spells-of-a-quick-made-hero) | Spell slots and spell buttons: what a hero can cast now and what a casting spends; a quick-made hero's spells, read through the derived sheet; the starter spells of each class |
| `legacy-level.js` | [derive-sheet.md](derive-sheet.md) | Server only (not in the bundle): what a level or class change does to a sheet without a build: hit point maximum, current hit points, the quick builder's attack bonuses, and the one-line note |

## Status

- The modules are in use by the server, the hero builder and the sheets. What each does in play is in its guide.
- `node --test app/tests/*.test.js` runs every module test, the monster profile tests and `client-kits.test.js`.
- `client-kits.test.js` checks the new-hero kits in `app/client/player.js` against `classes-2014.js`, and the tabletop's trap difficulty table against the Halloween campaign's Lair Scaling rule.

## Play and map modules

Modules in `app/engine/` that run the board rather than the character rules. Each is pure: the server holds the game and
calls them. A few are also served to the pages under `/engine/` (`vision.js`, `vision-check.js`, `exploration.js`,
`map-grid.js`, `map-drawings.js`, `creature-profiles.js`, `monster-statblock.js`, `homebrew-fields.js`, `homebrew-text.js`, `import-formats.js`, `party-ledger.js`, `improvised-actions.js`, `improvised-simulate.js`), so a page checks with the server's own code.

| Module | What it does | Guide |
|---|---|---|
| `terrain.js` | Terrain areas of a room setup: their points, flags (difficult ground, obscured, hazard), label, and height: a flat `elevation` or a `slope` (`toward`, `fromFt`, `toFt`) in whole feet from -500 to 500; `underFt` and `levelId` for a level surface (a bridge or a balcony) | [Map configuration](map-configuration.md), [Map Builder: terrain areas](map-builder-guide.md#terrain-areas) |
| `elevation.js` | The ground under a point (`groundAt`), the stack of surfaces where levels overlap (`stackAt`), what a straight walk does in height (walked, climbed or dropped, `walk`), the highest point on a path (`highest`) and the falling damage for a drop (`fallDice`, 1d6 per full 10 feet, at most 20d6) | [Map Builder: elevation](map-builder-guide.md#elevation-ledges-pits-stairs-and-ramps) |
| `flight.js` | Flying, hovering and climbing under the 2014 rules: speeds read from a stat block or a sheet, when a flyer loses its flight, whether it stays up, the movement a change of height costs | [Map Builder: flying](map-builder-guide.md#flying-climbing-falling-and-areas-of-effect-phase-16e) |
| `area-3d.js` | Areas of effect as true 3D shapes (sphere, cylinder, cone, line) and whether a creature's box is inside one | as above |
| `spell-areas.js` | The area of a spell or a breath read from its own words, who stands in it, what a failed save does besides, and how many a group healing reaches | server.js (spells on the fight card), `monster-moves.js` |
| `spell-zones.js` | The spells whose area stays on the map: when each one harms or holds a creature, how it is moved, what it slows, hides and blocks, what breaks, burns or blows it away, the rounds of Storm of Vengeance, the layers of Prismatic Wall, and the shapes of the walls | server.js, `zone-play.js` |
| `zone-play.js` | Those spells at the table: laid, entered, met at the start or end of a turn, moved, drifting, and ended with the concentration | server.js |
| `vision-elevation.js` | Sight, light and cover with height: walls with a `height` and walls `onLevel`, lights with `heightFt`, ledge edges and level floors that hide what is below, a token's eye height, cover between two creatures | [Map Builder: sight, light and cover](map-builder-guide.md#sight-light-and-cover-with-height) |
| `vision.js`, `vision-runtime.js`, `vision-check.js`, `sight-shape.js`, `one-way.js` | What each hero sees in a room, the room check of the Map Builder, the compact sight shape sent to a page, one-way walls | [Vision engine](vision-engine.md) |
| `movement.js`, `terrain-cost.js`, `combat-movement.js` | Walls and doors that stop a move, the cost of difficult ground, the movement used in a fight's turn | [Map Builder: movement during combat](map-builder-guide.md#movement-during-combat) |
| `improvised-actions.js`, `improvised-play.js`, `improvised-simulate.js` | "Try Something Cool": what a ruling is and what things on a map allow; carrying one out at the table; how strong one is beside the hero's own attack | [Improvised actions](improvised-actions.md) |
| `map-generators.js`, `map-noise.js`, `map-reach.js` | Maps made by the computer from a number, and the check that every part of one can be reached | [Making a map](map-generators.md) |
| `scene-model.js`, `scene-geometry.js`, `scene-commands.js`, `scene-compile.js` | A drawn room: its document, its places and heights, its edits, and the room setup made from it | [Drawn rooms](map-scenes.md) |
| `map-kits.js` | The art kits for drawn rooms, checked | [Art kits](map-kits.md) |
| `map-drafts.js`, `map-draft-files.js` | Rooms being drawn: projects, edits, undo, pictures, putting a room in the game, and their files. Off unless `MAP_BUILDER=1` or `BUILDERS=1` | [Map drafts](map-drafts.md), [Map publishing](map-publishing.md) |
| `map-update.js` | What a room in play keeps when it gets its new drawing: doors, pins, what was explored | [Map publishing](map-publishing.md) |
| `campaign-send.js` | What the DM made or changed in a running game, put into its campaign in the library when the DM asks | [Campaign Creator](campaign-creator.md#into-the-library) |
| `map-draft-database.js`, `map-draft-carry.js` | With `BUILDERS=1`: the same maps in the server's database, held in memory while they are used, and bringing those kept as files over once | [The map library](map-library.md#in-the-database) |
| `map-file.js`, `campaign-map.js` | One map as a file for another server, and a map put into a campaign made here | [The map library](map-library.md) |
| `map-atlas-pack.js` | The drawings in a campaign's folder: written by Save to library, checked when read | [Map publishing](map-publishing.md#in-a-campaign) |
| `backup-parts.js` | What a saved-game backup holds beside the game: drawings and region maps | [Saved-game backups](game-backups.md) |
| `environment-rules.js` | Breath, and the time that passes for each hero | [What water and empty space do](environment-rules.md) |
| `vertical-movement.js` | Swimming and drifting up and down in one room: what holds a creature up and what stops it | [Up and down in one room](swimming-and-drifting.md) |
| `environment.js` | What is round a drawn room: the choices, the art each starts with and what players read. No rules | [Surroundings](map-surroundings.md) |
| `atlas.js`, `atlas-travel.js` | The region map of a map project, checked, and what players may know of it; which way a hero may take and where everybody arrives | [Region maps](region-maps.md) |
| `map-regions.js`, `creature-forms.js` | Named regions of a map, and creatures with forms (`campaign.json` `creatureForms`): a token is a form's creature by its picture or by its identity, its name, so a neutral token of the creature can be placed and takes a form on entering a region | [Campaign authoring: creatures with forms](campaign-authoring.md#creatures-with-forms) |
| `area-events.js`, `goal-rules.js` | A campaign's area events, and goals that open (`opensWhen`) or resolve (`doneWhen`) by themselves when their conditions hold | [Campaign authoring: area events](campaign-authoring.md#area-events), [Campaign Creator: goals](campaign-creator.md#goals) |
| `monster-statblock.js` | A monster as a stat block: checked, read from pasted text or a file, and made into a creature profile | [Monster builder](monster-builder.md) |
| `new-ui.js` | Which pages have the screens of the new interface, and the style sheet and scripts each of them names | [The new interface](new-interface.md) |
| `campaign-collections.js` | Whether the content collections a campaign names (`campaign.json` `collections`) are there | [Content contract](engineering/content-contract.md#the-collections-a-campaign-names) |
| `homebrew-fields.js` | The standard fields of each kind of homebrew: names, how a typed answer is read, what is asked for and what skipping does | [Homebrew from a PDF](homebrew-pdf.md) |
| `homebrew-text.js` | Finds spells, items, monsters, classes and more in the lines of a text | [Homebrew from a PDF](homebrew-pdf.md) |
| `builder-library.js`, `builder-kinds.js` | What is made with a builder, kept apart from every game: versions, copies and adding once; and for each kind its check and how a copy goes into a campaign or a game. Off unless `BUILDERS=1` | [The library of the builders](builder-library.md) |
| `homebrew-builder.js` | What the Homebrew Builder needs from the server: a check, copies of the free rules, files read and made, and what a game or a campaign is given | [The Homebrew Builder](homebrew-builder.md) |
| `import-formats.js` | The standard format of every kind that can be imported, its blank sheet, and the reader of a filled one | [Standard formats](import-formats.md) |
| `creature-profiles.js` | A pack's own creature statistics by level and party size | [Campaign authoring: creature profiles](campaign-authoring.md#creature-profiles) |

Old maps, saves and packs need no change: an area without a height is 0 ft, a wall without a height is full height, and a
room without a level surface is worked out exactly as before.

## Heroes, levels and spells in play

What the 2014 rules above become at the table, with or without a DM. Pure: the server hands in the game.

| Module | What it does | Guide |
|---|---|---|
| `level-up.js`, `hero-growth.js`, `feature-notes-2014.js` | What the next level gives and what the player chooses; what a hero without a build has chosen as it grew; one plain line for each feature | [Hero sheets](derive-sheet.md) |
| `hero-add.js` | Adding a feature, a feat, a spell or a skill to a hero from the rules lists or by hand, and taking it back | [Rules catalog](rules-catalog.md) |
| `hero-options.js`, `save-rules.js` | What a hero's feats, weapons and features change in a fight and in a saving throw | [What the game works of a hero's abilities](ability-coverage.md) |
| `ability-coverage.js` | How far the game works each ability with no DM: by itself, with a button, or left to the table | [What the game works of a hero's abilities](ability-coverage.md) |
| `hand-spells.js`, `spell-outcomes.js` | The spells and slots of a sheet filled in by hand; what a spell without a plain damage or healing roll does | [Hero spells](derive-sheet.md#spells-of-a-quick-made-hero) |
| `beast-forms.js` | The beasts a druid may turn into, from the SRD | – |
| `play-powers.js` | What class, people and feats do in play, boons and timed conditions, rests, and the monsters' special moves | – |
| `effects-live.js` | Which effects the tabletop applies in play, and the words for the others | [Effects engine](effects-engine.md) |
| `campaign-heroes.js` | The ready-made heroes in a campaign's own folder, which its games offer | [Character Builder](character-builder.md) |
| `saved-heroes.js` | The heroes this server keeps, for any of its games | [Saved heroes](saved-heroes.md) |

## Fights and exploration without a DM

| Module | What it does | Guide |
|---|---|---|
| `encounter-play.js`, `monster-moves.js` | The rules behind a fight played with one press: reach, distance, where a monster can walk; the moves of a monster that heroes answer with a save | [API: actions](api.md#actions-post-apiaction) |
| `encounters.js` | Random encounters the table rolls and places by itself (`content/encounters.json`) | [Campaign authoring](campaign-authoring.md#random-encounters-encountersjson) |
| `villain-powers.js`, `essence-powers.js` | What a campaign's Essences give its villain and the hero who absorbs one | [Essence powers](campaign-authoring.md#essence-powers) |
| `guided-exploration.js`, `map-things.js` | What the heroes of an area are offered, and the things they can use and the people they can talk to (`content/map-things.json`) | [Campaign authoring](campaign-authoring.md) |
| `sneak.js` | Hiding and being invisible between players | – |
| `lore-boosts.js`, `lore-play.js` | What a hero earns by studying a campaign's books: the rules, and the same at the table | [Campaign authoring](campaign-authoring.md#what-books-teach-lore-boostsjson) |
| `milestone-levels.js`, `night-run.js` | Levels for what the party achieves; a campaign's night that plays by itself | [Campaign authoring](campaign-authoring.md#levels-for-what-the-party-achieves) |
| `map-exits.js`, `village-travel.js` | Walking from one map to another, and travel between places | [Map exits](map-exits.md), [Village travel](village-travel.md) |
| `dm-guide.js`, `room-materials.js` | The DM's guide step by step, and what belongs to each map | [The DM's guide](dm-guide.md) |
| `wall-art.js` | Which parts of a picture are painted walls, so that they are shown with the room | – |

## Homebrew and the Workshop

All off unless `WORKSHOP=1`. The guide to all of them is [the Workshop](workshop.md); `homebrew-fields.js`, `homebrew-text.js`, `import-formats.js` and `homebrew-class.js` in the tables above belong to them too.

| Module | What it does |
|---|---|
| `workshop.js` | The addresses under `/api/v1/workshop`, and what may be asked for |
| `import-staging.js` | The waiting room: files sent, kept apart from every game until somebody reviews them |
| `import-worker.js`, `import-check.js`, `import-inspect.js` | One file looked at in a worker with a limit on time and memory: what kind of file it is, told from its bytes, and everything wrong with it |
| `csv.js`, `homebrew-csv.js` | A table as spreadsheets write it, and a homebrew pack made of it |
| `content-effects.js` | What any entry says it gives or takes, as data, and which entries it goes with ([effects and links](engineering/content-contract.md#effects-and-links)) |
| `homebrew-kinds.js`, `homebrew-preview.js` | The fields of each kind of entry, and what a pack would add |
| `workshop-library.js` | The installed collections and which of them each game uses, in the database (`WORKSHOP_STORE=1`) |
| `homebrew-rooms.js`, `homebrew-bundle.js` | Rooms in a ZIP, and one ZIP with collections and rooms |
| `workshop-creators.js` | People invited to send homebrew (`WORKSHOP_CREATORS=1`) |

## Files and saving

| Module | What it does | Guide |
|---|---|---|
| `safe-write.js` | New content in a file's place, so that a crash leaves the old file or the new one | [Storage inventory](engineering/storage-inventory.md) |
| `passing-actions.js` | The actions that leave nothing for good; their answers are kept for a day when a server plays from the database | [Switching to the database](engineering/switching-to-the-database.md) |

## Checked against the official document

Every class table (hit dice, proficiencies, saving throws, skill lists, features by level, subclass and ability score improvement levels), every race and subrace, the twelve subclasses, the multiclass prerequisites and proficiencies and the Acolyte background were compared with the official SRD 5.1 PDF. No differences were found. Ability score generation methods are not in the SRD (see `LICENSE-SRD.md`).

## SRD catalogs

`app/catalogs/srd-5.1/` holds the official PDF and JSON catalogs extracted from it (319 spells, 317 stat blocks, 238 magic items, equipment tables, 15 conditions, 1 feat). The tabletop serves them at `/srd/`: the PDF appears under Rulebooks for everyone, and the **Find** box at the top of the menu searches the catalogs. Monsters are searchable by the DM only.

## Campaign content comes first

The SRD catalogs are reference material only. A campaign's own monsters, scaling, encounter rules and special mechanics stay in the campaign pack and its profiles, and the tabletop's monster panel, encounter builder and expedition use only those. When the DM looks up an SRD monster that shares a name with a campaign monster, the lookup says so and points to the campaign version.

## How the campaigns use them

Both shipped campaigns play under the 2014 rules. The three quick questions and the guided builder make heroes from these modules, and the sheets, attacks, spells and checks of play are worked out by them on the server. The DM puts active effects on tokens in play (`effectApply`, [active effects in play](effects-engine.md#active-effects-in-play)); a campaign's own powers, such as Halloween's candy and Essences, are run by the campaign's mechanics and the DM, not written as effect definitions in the packs.
