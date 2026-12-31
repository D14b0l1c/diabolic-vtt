# SQLite foundation

The groundwork for keeping games in one SQLite database instead of many JSON files. **It is off.** A normal start loads none of
it and makes no `db` folder. It has tables for [content](#content) and for [saved games](#saved-games). Games are saved exactly as before.
`app/tests/storage/normal-start.test.js` keeps this true. The container image has the files, because `app/storage/legacy/` beside them keeps today's games.

What uses it:

- With both `WORKSHOP=1` and `WORKSHOP_STORE=1` the [Workshop](../workshop.md#installing-and-the-games-that-use-it) keeps what the DM installs in the
  [content](#content) tables, through `app/engine/workshop-library.js`. The database is made at the first such start, beside the saved games.
- The same start puts the [shipped collections](#the-applications-own-collections) there, so that what the DM installs may depend on them.
- With `BUILDERS=1` the maps of the map builder are kept in the builders' library, through `app/engine/map-draft-database.js`: in
  memory for the requests, written as one transaction before anybody is answered. `app/engine/map-draft-carry.js` brings those kept as files over once and notes
  it in the library as `map-files`, `atlas` ([where the maps are kept](../map-library.md#in-the-database)).
- With `BUILDERS=1` the builders' library is in [tables of its own](#the-builders-library), and every saved hero is in the database as well as in its file
  (`heroes-beside.js`).
- A server that plays from the database puts the shipped collections there at every start, with the Workshop on or off, and [gives them to its games](#in-the-games-of-a-server).
- Two commands run by hand: [one](#the-applications-own-collections) for the shipped collections and [one](#copying-a-data-folder) that copies a data folder.
- With `GAME_STORAGE=auto` a server [moves its games into the database by itself](#the-switch-that-the-server-makes-by-itself) and plays from it.
- One experimental switch lets a server [play from a copied data folder](#playing-from-the-database). It is for test installations only. The Workshop then uses that
  same database, through the same connection and lock.

## What there is

| File under `app/storage/` | What it does |
|---|---|
| `contract.js` | The operations that may be asked for, the check of their values, and the error codes |
| `sqlite/client.js` | `open()`, then `call()`, `health()`, `reopen()` and `close()`: takes the lock, starts the worker, keeps the queue |
| `sqlite/worker.js` | The one thread that owns the writable connection |
| `play.js` | [Playing from the database](#playing-from-the-database): opens it, or says why not, and gives the server what it plays with |
| `shipped.js`, `shipped-work.js`, `sqlite/shipped.js` | [The shipped collections in a server that plays from the database](#in-the-games-of-a-server): what puts them there and reads the free rules back, the thread that reads their files, and the SQL that gives them to a game |
| `turns.js`, `outbox.js` | One change after another, and nothing sent before its commit; neither knows of SQL or of the game |
| `working.js` | The committed games in memory and what the running change does to them, with the functions of `legacy/` |
| `sqlite/collections.js` | The installed collections of one database, and which of them each game uses, for another database |
| `game-rows.js`, `sqlite/game-rows.js` | How a game becomes [rows](#the-game-in-rows) and rows a game, without SQL; and the SQL that writes, checks, makes again and reads them, and the live game itself, whole or [in tables](#a-game-kept-in-tables) |
| `unsettled.js` | Notes about a folder or a file that is being made, changed or removed together with a commit, so that a stop halfway is put right at the next start |
| `legacy/chosen.js` | What the settings and the folder together mean: play from files, from the database, or move the games first. It loads nothing of the database |
| `legacy/games-in-database.js` | The note that tells a server playing from files that the games are in the database. It loads nothing of the database |
| `switch/` | [The switch that the server makes by itself](#the-switch-that-the-server-makes-by-itself): `at-start.js` leads it, `work.js` is its thread, `to-database.js` and `to-files.js` do it, `aside.js` puts the old files away, `last-try.js` remembers a failure, `waiting.js` answers meanwhile, `notices.js` has the DM's words |
| `installation-backup.js` | [Backup of the installation](#backup-of-the-installation) |
| `kept-in-place.js` | Puts the pictures and campaigns that an import kept where the server reads them, once |
| `sqlite/operations.js`, `sqlite/content.js`, `sqlite/saved-games.js`, `sqlite/play.js` | The SQL behind each operation; the second has those for content, the third those for saved games, the fourth the commit of a change and its receipt |
| `sqlite/details.js` | Makes, checks and reads the [tables for each kind](#a-table-for-each-kind) |
| `sqlite/direct.js` | The same operations on the connection of a command that fills or reads a database nobody uses |
| `sqlite/assets.js` | The stored files, each under its digest |
| `repositories/content.js` | Collections, releases, campaigns and what a game uses, as the rest of the program will ask for them |
| `repositories/games.js`, `room-setups.js`, `files.js`, `saved-heroes.js`, `imports.js` | The same for games with their live state, room setups and map names, files and backups, heroes, and what an import found |
| `repositories/library.js`, `sqlite/library.js` | [The builders' library](#the-builders-library): what people make without a game |
| `beside-files.js` | Opens the database once for all who use it while the games are in files |
| `repositories/actors.js` | Who is in a game, who holds what and who is in a fight, read from the [rows](#the-game-in-rows), for the DM or for one player |
| `compat/` | Reads [today's files](#copying-a-data-folder), copies them into a database and writes them again: `discover.js`, `import.js`, `export.js`; `layout.js` knows where each file stands; `put-back.js` is the way out of a damaged [game in tables](#a-game-kept-in-tables) |
| `own-campaigns.js` | Sorts the [campaigns made here](#campaigns-made-here) into the tables; `own-campaigns-pack.js` makes a collection of a folder, `own-campaigns-work.js` is the thread that does it |
| `built-in.js` | Reads the [application's own collections](#the-applications-own-collections), publishes them and compares the result with the files |
| `sqlite/connection.js` | Opens a file, sets and reads back the settings, runs a transaction |
| `sqlite/probe.js` | Tries out the running Node.js and the kind of storage |
| `sqlite/migrations/` | The numbered upgrade steps and their checksums |
| `sqlite/generations.js` | Which database is in use; `initialise()` and `recover()`; `copyTo()`, the copy for a backup |
| `sqlite/lock.js` | One server for one data folder |

```
<data>/db/active.json                         names the database in use, with a checksum
<data>/db/lock.sqlite                         the lock: always an empty file
<data>/db/owner.json                          who holds the lock, for people to read
<data>/db/generations/<id>/diabolic.sqlite    a complete database, with its -wal and -shm files while it is open
<data>/db/generations/<id>/generation.json    what that database is, with a checksum
<data>/db/generations/.staging-<id>/          a copy that was never finished; nothing opens it
<data>/db/assets/sha256/<ab>/<digest>         a stored file, once for all databases of this folder
```

## Which Node.js

`probe()` tries the real thing, in a temporary folder that it removes: `node:sqlite`, SQLite 3.51.3 or newer (compared as
numbers), JSON functions, strict tables, bound values, a write-ahead log and a transaction on disk seen by a second
connection, and a backup of an open database. When something is missing it says what in plain words. Node.js itself has a
new enough SQLite from **22.22.3**, **24.15.0** and **26.0.0**. Older releases of the 22 and 24 lines run the game but not the
database. See the [dependency policy](../dependency-policy.md#nodesqlite) for how settled the module is on each line.

## How it keeps saves safe

- **One writer.** One worker thread has the only writable connection. The rest of the program sends it named operations with
  checked values; there is no way to send it SQL.
- **Settings, each read back:** `foreign_keys` on, write-ahead log, `synchronous` FULL, `busy_timeout` 2500 ms,
  `wal_autocheckpoint` 1000 pages, extension loading off. A connection that does not accept one is refused.
- **Whole changes.** A write operation is one transaction, kept whole or not at all.
- **Nothing is sent twice.** The worker has one request at a time and the others wait in a queue of at most 256. Every error has
  an `outcome`: `not-applied`, or `uncertain` when the worker died or the disk failed at the commit. After an uncertain one,
  look at what is saved before trying again.
- **It stops when the disk does.** After a full or failing disk it still reads but refuses changes until `reopen()`.
- **Upgrades keep the database from before.** The server [upgrades a copy](#upgrading-an-older-database). Each
  step, its row in `schema_migrations` and `user_version` are one transaction. A changed, missing or newer step is refused,
  and the file is left as it was.
- **An empty database is never a fallback.** Only `initialise()` makes one, and only where there is no trace of an earlier one.

`health()` gives the state (`opening`, `open`, `blocked`, `crashed`, `closed`), queue depth and limit, the age of the oldest
request, the last commit, the size of the write-ahead log, the last error, the number of restarts, the schema version, whether
the storage could be recognised as local, and who had the lock before if they did not close it.

## Upgrading an older database

A database that an earlier version of the program made is upgraded when the server starts, before anybody can join
(`Client.open(dataDir, { upgrade: true })`):

1. It is copied with SQLite's own backup into an unfinished generation. This needs free space of twice its size; with less, the start is refused with `STORAGE_FULL`.
2. The missing steps are applied to the copy, and every page and link in it is checked.
3. The copy is put in use. The server says in its log which generation is the one from before.

The one from before is not changed. When a step fails, or the server is stopped halfway, it is still the one in use, and the next start tries again.
It is also the way back to an earlier version of the program: with the server stopped, move `db/active.json` somewhere else and, with that
version, call `recover(dataDir, id)` with its name. What was played since the upgrade is not in it. Nothing removes old generations yet, so each upgrade takes the size of the database once more. Make a
[backup of the installation](#backup-of-the-installation) before a new version all the same: a copy on the same disk is lost with the disk.

Opened without `upgrade`, such a database is refused with `SCHEMA_OUTDATED` and left as it was.

## The lock

The server holds an exclusive SQLite lock on `db/lock.sqlite` for as long as it lives. The operating system keeps that lock
for the process and drops it when the process ends, also after a crash or a power cut. So there is no stale lock to clean up,
and no timeout or process number to judge: numbers are used again, and mean something else in another container.
`owner.json` may be wrong or missing without any effect. The main thread holds the lock, so a crash of the worker does not let
another server in.

There is a second barrier in the database. Each writer that opens it raises `writer_epoch`, and every change first checks
that the number is still its own. If the lock file is deleted under a running server and a second one starts, the first can no
longer save (`LOCK_LOST`).

What it cannot do:

- It trusts the operating system's file locks. NFS, SMB, 9P, Ceph, AFS and Coda folders and Windows network paths are refused,
  also as a mapped drive letter. Storage passed through FUSE cannot be recognised; there, and on Windows, `storageVerified` is false. Two
  computers must never share the folder.
- Containers on one machine that share a local volume share its locks. Folders passed from a Windows or macOS host into a Linux
  container may not; use a named volume.
- Code in the server must never open `lock.sqlite` or the open database with `fs`: on Linux, closing any handle on a file drops
  the process's locks on it.

## Content

Rulesets, collections, releases and campaigns, for the packs of the [content contract](content-contract.md). Step 2 makes the
tables; `repositories/content.js` writes and reads them. A collection is a row and never a table of its own.

| Table | One row is | Belongs to |
|---|---|---|
| `rulesets` | a ruleset, written from `app/engine/rulesets.js` in the database's spelling when it is first needed | the program |
| `creators` | someone whose work is kept here, and the person on this server who looks after it (`principal`) | that person |
| `content_sources` | a collection for one ruleset, with a key made by the server | its creator |
| `content_licenses` | one set of terms; the same terms are one row | whatever points at it |
| `releases` | one version of a collection, with the whole normal pack as canonical JSON | its collection |
| `release_dependencies` | a collection a release needs, and the release it was matched with | its release |
| `definitions` | one entry of a release: key, kind, name, `data` | its release |
| `definition_edges` | a reference from one definition to another, both by release and key | its release |
| `asset_blobs` | a stored file, once for each digest | nobody: it takes an `asset_refs` row to reach it |
| `asset_refs` | that a creator handed in a file, or that a release has it, with its license | its creator or release |
| `campaigns` | a campaign's name, ruleset and creator; its files stay in their folder | its creator |
| `campaign_sources` | a collection a campaign names, required or suggested, with or without a release | its campaign |
| `game_releases` | a release a game uses, one for each collection | the game |
| `game_bindings` | what a key means in a game | the game |
| `receipts` | what came of a request that had an id | the game, or the library |

- **Whose is it.** The id and the author in a file are claims. Whoever publishes names the creator, and two creators with the same
  source id have two collections. One person may look after several creators. A collection needs no campaign, and a campaign or game
  owns no collection. The same collection for a second ruleset is a second row.
- **Publishing** (`publish`) checks the pack, matches its dependencies, files and references, and keeps everything in one transaction.
  The worker reads the pack again and makes the digest and all rows from the text it keeps. The same digest again is `unchanged`.
- **A release does not change.** It is filled while `published_at` is empty; setting that is the last step. From then on triggers refuse
  every change to the release and to its definitions, edges, dependencies and file references, for any program that opens the database.
- **Who may see it.** The person who looks after its creator; someone in a game that uses that release; another DM of the server once its keeper [shares it](../shared-homebrew.md) (`content_sources.sharing`, the keeper's word and not the file's); everyone, for what comes with the
  application. To anyone else it answers as if it were not there. Nothing is looked up by a digest, and a pack that names a file gets it
  only when the same person handed in that file. The caller says who asks and which game they were let into, and hides `dmOnly` from players.
- **Exporting** (`exportRelease`) gives the pack with the digest it was published with, checked again. It is for its keeper; `shareable`
  says whether the licenses let it be passed on.
- **Games.** `setGameReleases` replaces the whole set at once. It refuses a missing dependency, two releases of one collection, two
  rulesets, and a key that two collections have until one is chosen. A new release changes no game.
- **The same request twice.** A write may carry a `request` id. What came of it is kept in the same transaction, for that person, and for a
  game also within its `epoch`. The same request again is answered from the receipt (without warnings about dependencies); the id with other
  values is `REQUEST_REUSED`. A refusal is not kept. After `COMMIT_UNCERTAIN`, send it again with its id.

A refusal is an answer, not an error: `status: "refused"` and findings of the contract's shape. Besides the contract's own codes:

| Code | Meaning |
|---|---|
| `VERSION_REUSED` | This version label is already published with other contents. |
| `SOURCE_CONFLICT` | The collection's `uid` belongs to another collection of this creator, or is not the one it had. |
| `DEPENDENCY_MISSING` | A collection that is needed is not there, or not in the game. A warning when it is optional. |
| `DEPENDENCY_VERSION` | It is there, but not in a version that is accepted. |
| `DEPENDENCY_RULESET` | It is for another ruleset. |
| `DEPENDENCY_AMBIGUOUS` | Two collections have that id. Choose the release. |
| `REFERENCE_MISSING` | A reference leads to nothing in this collection or in one it needs. |
| `ASSET_MISSING`, `ASSET_MISMATCH` | The file was not handed in, or is not as the pack describes it. |
| `RELEASE_UNKNOWN`, `COLLECTION_UNKNOWN` | It is not there, or not for this person to see. |
| `COLLECTION_TWICE` | A game or campaign names the same collection twice. |
| `RULESET_MISMATCH` | The parts are for different rulesets. |
| `KEY_CONFLICT` | Two collections of a game have this key. Choose one. |

**Not built yet:** storing or serving the files themselves
(`recordAsset` only takes note of one that is stored); readers of the references inside `data`, which each builder brings; previews and
drafts; switching a collection off for new games; removing collections that somebody installed, unused files or old receipts. A game has to be in `games` before
it can use a release. A hero that keeps an older release than its game does not yet keep it readable.

### A table for each kind

`definitions` keeps every entry whole, as JSON. That is what exports, digests and the game read. Step 4 puts tables **beside** it, with columns for what a list
searches, sorts or limits by. This is every table there is for content of a kind:

| Table | One row is | Columns worth knowing |
|---|---|---|
| `race_details` | a race or a subrace (`subrace_of` names its race) | size, speed, darkvision |
| `race_traits` | one trait of it, by name and in order | |
| `class_details` | a class | hit die, number of skills, how it casts and with which ability |
| `subclass_details` | a path | its class |
| `class_features` | one feature of a class or path, in order | level, name |
| `background_details` | a background | tool and language choices, its feature |
| `feat_details` | a feat | prerequisite |
| `ability_details` | a rule or feature; what it does is in `definition_effects` | |
| `condition_details` | a condition | number of levels, if it has any |
| `condition_effects` | one thing a homebrew condition does, in order (step 6) | `does`, a word of the fixed list in `app/engine/homebrew-fields.js` |
| `spell_details` | a spell | level, school, casting time, range, `verbal`, `somatic`, `material`, duration, concentration, ritual, damage type, attack, save |
| `spell_classes` | one class that has the spell | |
| `item_details` | an item | price in copper, weight in pounds, group, tool, pack, mount or vehicle |
| `magic_item_details` | a magic item, or an item with a magic field | type, attunement, charges, bonuses |
| `magic_item_rarities` | one rarity it comes in | |
| `weapon_details` | a weapon | category, melee or ranged, damage and its type, range, price, weight |
| `weapon_properties` | one property of it | |
| `armor_details` | an armor or shield | category, armor class, Dexterity, Strength, Stealth |
| `effect_details` | an effect | how long it lasts |
| `effect_operations` | one thing it changes, in order | kind of change, and of what |
| `monster_details` | a monster | size, type, tags, class and level if it has one, armor class, hit points, speeds, abilities, challenge, XP, senses |
| `monster_features` | one trait, action, reaction or legendary action, in order | section, name, and the level it comes at |
| `npc_details` | somebody with a name of their own | race, class, level, role, armor class, hit points, where their numbers are |
| `hazard_details` | a poison, a disease, a trap or a madness (step 9) | type, price, how it starts, how long it lasts, how it is found and taken away, save, difficulty: `dc`, or `dc_rule` in words when it grows |
| `campaign_details` | a rule that a campaign made up, or a text that is only story (step 9) | group |
| `definition_effects` | one thing that an entry of any kind does, in order (step 9) | operation, amount or dice, limits, action, uses, charges, save, how long, `used_up`, `stacks`, `source_file` |
| `definition_effect_subjects` | one thing the effect is about (step 9) | `ability.str`, `fire`, `frightened`, `check.stealth` |
| `definition_effect_levels` | what is different from a level on (step 9) | amount, dice, uses, range, targets |
| `release_details` | that a release has all its rows here | which version of the code made them |

- **One set of tables for all.** Every row begins with `release_id` and `public_id`, so it belongs to one version of one collection. The SRD and each campaign
  are collections of their own. They share the tables and are never mixed, also when two have an entry of the same name. No campaign has tables of its own.
- **A game takes what it wants.** The DM of a game with the Halloween collection can also use the SRD or homebrew: a game names several releases.
- **Made, not written.** `sqlite/details.js` makes the rows from the JSON, in the transaction that publishes the release. Triggers then refuse every change. An upgraded database
  gets the rows of the releases it already has when it opens, one release in one transaction; a stop in between goes on at the next start.
- **What a thing does** is asked in one place for every kind. Which things of a release give Strength:

  ```sql
  SELECT d.kind, d.name, e.amount FROM definition_effects e JOIN definition_effect_subjects s USING (release_id, public_id, position)
  JOIN definitions d USING (release_id, public_id) WHERE e.release_id = ? AND e.operation = 'add' AND s.subject = 'ability.str';
  ```

  The feats of a campaign have rows from the benefits in their stages. `effect_operations` and `condition_effects` stay beside it for what the tabletop itself carries out.
- **Which kind has which table** follows [where the rules have a thing](../import-formats.md#where-a-thing-belongs). `campaign_details` alone is for what they do not have, and is shared by all campaigns too.
- **An empty column** means that the entry does not say it, or says it in a way the column does not take. Nothing is refused for that. A challenge is a fraction, `1/4`
  as 1 and 4. The numbers of a campaign's monster grow with the party: armor class, hit points and challenge stay in its profile, and the columns are empty.
  The SRD's spells tell their damage, attack and save only in their text, so those three are empty there.
- **A new standard field** in `app/engine/import-formats.js` needs a decision: a column, or `null` in `details.js`. A test fails until there is one. When the rows of
  the same data would change, raise `FORMAT` there: every database then makes its rows again.
- **Lists.** `findDefinitions({ gameId, role, kind, text, filters })` answers the entries of one kind in the releases that a game uses, by name. Without `role: "dm"` it leaves out
  what is `dmOnly`, and always an entry that another one of its release `replaces`. The filters: a spell by `level`, `school`, `class`, `ritual`, `concentration`; a monster by `type`, `size`, `class`, `challenge`, `challengeFrom`, `challengeTo`; a magic item by
  `rarity`, `attunement`; an NPC by `race`, `class`; a subclass by `class`; a subrace by `race`; a weapon and an armor by `category`. Another name or value is refused.
- **Check.** `checkDetails()` compares every row with what the JSON says and names what is missing or different. *(Not built: a page that shows these lists.)*

### The application's own collections

The files stay where they are and stay what is edited; the database gets a copy that can be made again at any time.

```sh
node tools/import_built_in_content.js --dry-run                  # reads, checks and reports; writes nothing
node tools/import_built_in_content.js --data <folder> --create   # makes a database there if there is none, and fills it
```

| Collection | Read from | What it has | License |
|---|---|---|---|
| `srd-5-1` | every file of `app/catalogs/srd-5.1/`; the races, classes, subclasses and the background of the engine | the row of the file without `id` and `name`, which the entry has; the rules in the fields of the [standard sheets](../import-formats.md) | CC BY 4.0 |
| `winter-wonderland` | `campaigns/winter-wonderland/content/` | monsters (`{ "form": "levels", "profile": ... }`), people, items, the relics and manuscripts as magic items, the feat of each manuscript, powers, two traps, and the campaign's own rules | CC BY-NC 4.0 |
| `halloween-haunted-mansion` | `app/monster-profiles/`; `campaigns/halloween-haunted-mansion/content/` | monsters (`{ "form": "formula", "profile": ... }`), people, items, candy and Essences as magic items, the villain's powers, traps, and the campaign's own rules | CC BY-NC 4.0 |

From a campaign's `content` folder come `rules-catalog.json`, the NPC sheets of `game-start.json`, what lies on the maps (`map-things.json`) with its cards (`room-materials.json`), the feats of `lore-boosts.json`,
and `collection.json`: entries written by hand from what the notes clearly say. What they do not say, such as the race of an NPC or the rarity of a relic, is left out.
The tabletop reads its own files (`candy.json`, `lore-boosts.json`, `villain-powers.json`, `room-checks.json`, the profiles and the `Power:` lines), not these entries. `app/tests/campaign-categories.test.js` compares the numbers of both.

- **Keys** are those the [rules catalog](../rules-catalog.md) gives today. SRD monsters, which it does not offer, are `srd-5-1:monster:<id>`.
  A campaign monster's id comes from its file's name. The campaigns' monsters and people are `dmOnly`, and so are a
  feat that is still in its book and a thing that players have not seen yet.
- **SRD rows** keep every field as the file writes it, also empty ones. Two things are said in the rules catalog's words: a weapon's `kind` is
  `weaponKind`, and `tool`, `pack` or `mountOrVehicle` marks an item of those tables. Races, classes and backgrounds are engine code; the
  pack has a copy of them, made from that code. Only what the SRD 5.1 has is in it.
- **Versions** are written by hand in `app/engine/built-in-packs.js`: `5.1-2` is the second extraction of the SRD 5.1, the Halloween campaign is at `1.2.0` and Winter Wonderland at `1.3.0`. After changing a file,
  raise the version of its collection before it is published again. Until then a database that has the old contents refuses the new ones
  (`VERSION_REUSED`), keeps what it has, and the report names the entries that differ. The application's own version would not do: it
  stays the same while files change, and changes while they do not.
- **Earlier versions** stay as they are, in the games that use them. `5.1-2` has every entry of `5.1-1` unchanged, and the `1.2.0` of either campaign every entry of its `1.0.0` and `1.1.0`: the candy that was an `item` is still there under that key, beside the magic item that `replaces` it. Winter Wonderland's `1.3.0` has other numbers for sixteen monsters, so a game that began with an earlier version keeps that one. `HOLDS` in the
  same file says so, and a homebrew file that asks for the earlier version gets the later one.
- **In the Workshop** the server does this itself when its database opens, for each collection whose version is not there with these contents. One
  that is refused is named in the server's log and holds nothing up. A game gets those its homebrew needs, and no list of the Workshop
  shows them. When games are played from the database, [the server has done it already](#in-the-games-of-a-server), and every game has them.
- **Whole or not at all**, for each collection. A file that cannot be read, a table that is missing or not known, or a campaign profile the
  tabletop would not play refuses its collection and no other. A campaign that is not installed is left out.
- **Again** is safe: what is there is `unchanged`. After a crash or `COMMIT_UNCERTAIN`, run the same command again.
- **Read back.** Each run compares every definition in the database, and the whole pack, with the files, and says whether they are the same.
- **Where.** The command takes no default folder. It refuses the server's own data folder, any folder with a game in it or above it, and one that
  holds anything besides `db`.
- They belong to the creators "Wizards of the Coast LLC" and "Diabolic VTT", which `system:built-in` looks after. The server must never
  give a person that name.

#### In the games of a server

A server that plays from the database needs no command: after each start, once it is open, it does this beside the game (`shipped.js`).

1. A thread reads the files and makes the packs. Those whose version and contents are not in the database are published, each in one transaction, and read back. A campaign whose
   folder is not there is left out (Halloween Haunted Mansion then has its monsters alone, version `1.0.0`), and comes at the first start that finds it.
2. Every game gets the SRD, and a game of one of the two campaigns that campaign's collection (`game.ship`). They stand in `game_releases` and `game_bindings` beside the homebrew. From
   then on a new game gets them in the commit that makes it. Which campaign it is, its record says. A game on a campaign that somebody made in the Campaign Creator, also out of one of the two, gets [that campaign's own collection](#campaigns-made-here) a moment later.
3. The rows of these games are [looked up again](#the-game-in-rows).

What goes wrong is said in the log and keeps no game from being played; the next start tries again.

**Versions.** A game keeps the version it was given. When the program brings a later one:

| The later version | What happens |
|---|---|
| holds the earlier one: `HOLDS` says so, the database finds every entry of the earlier one unchanged in it, and the game's homebrew accepts it | The game is moved on at the next start. Nothing it points at changes |
| does not | The game stays with its version, whose release is never removed, and the log names it. A new game gets the later one |

Never to an earlier version. This is about what the rows point at: the options, monsters and profiles that are played are always those of the program and of the campaign's own copy in the game.

**The Workshop** neither lists nor counts them, and no export or backup of a game names them. Giving a game homebrew, taking it away, copying a game and restoring a backup leave them. Homebrew that asks for a later version
than the game has moves the game on. On the way back to files a game that uses homebrew takes them along and the others do not: these get the current ones when the games go into the database again.

**The free rules are read from the release** when the server opens the database: the weapons, armor, gear, magic items, spells, feats, conditions and monsters. Each row is held against the files, value for value; a release is kept sorted,
so the order of the rows is that of the files. One difference, or no answer, and the files are used and the log says where they part. At the very first start they are not there yet, so the files are used until the collections are.
What is still read from files, and why:

- a campaign's `rules-catalog.json`, creature profiles and people. Every game has its own copy of its campaign, which may be another version, and the creator changes it while it is played. The collection has more than the table offers, and some
  of it is for the DM alone, so it cannot take the file's place;
- the races, classes, subclasses and backgrounds, which are code of the engine;
- the SRD tables that the Campaign Creator checks its own entries with, before there is a game.

### Campaigns made here

A campaign that a DM makes, duplicates or imports is sorted into the same tables, as a collection of its own ([own-campaigns.js](../../app/storage/own-campaigns.js)). Nobody has to do
anything for it, and there is no switch. Only a server that [plays from the database](#playing-from-the-database) does it.

| In the campaign's folder | Kind of entry |
| --- | --- |
| Rules options (`content/rules-catalog.json`) | What each says it is: item, magic item, weapon, armor, spell, feat and so on |
| Classes, effects, conditions, NPCs and packs from the Homebrew Builder (`content/homebrew.json`) | The same kinds, with the ids they have there |
| A monster's stat block, creature profile or note | Monster |
| An NPC's note, or the sheet of somebody a new game starts with | NPC |
| Handouts, area events | Lore |
| House rules, goals | Rule of the campaign (`mechanic`) |
| `content/collection.json`, map things, books | As in the [two campaigns of the application](#the-applications-own-collections) |

The folder stays the campaign: it is played, edited and exported from there, and nothing is ever written to it from here. A moment (1.5 s) after a request that may have changed a
campaign or a game, a thread looks at the folders, and what has changed is published as a new release. At a start every folder is looked at once, so campaigns from before come in too.

- **Each game has its own copy** of its campaign, so it points at the release made from that copy. A change for the next game does not reach one that is being played.
- **A game of Halloween Haunted Mansion or Winter Wonderland** points at that collection. If something in the game's copy was changed, only that is a collection beside it ("changed in a game"), and
  it comes first where both have the name.
- **A duplicate** of one of them is a campaign made here, with all of its entries.
- **Earlier versions go.** These releases do not change either, but one that neither the library nor a game needs is deleted, whole (migration 0010). A release of anybody else is never deleted.
- **They are nobody's homebrew.** They belong to the creator `system:campaigns`, are in none of the Workshop's lists, and are left out when games go back to files or are exported: they are made again
  from the folders.

What cannot be an entry is left out, the log says so once, and it is played all the same. Text over 16,000 characters is cut in the table, not in the file.

## Saved games

Step 3 makes the tables. They hold a copy of a data folder, made to be compared and written back, and to be
[played from](#playing-from-the-database) on a test installation.

| Table | One row is |
|---|---|
| `games` | a game: its record without the join code and the DM key's hash, which have columns of their own; `rev` goes up with each change, `epoch` when an older copy is put in its place |
| `installation` | (two more columns) which game runs, and the note that said so |
| `snapshots` | the live game: the whole text of `state.json`, or the frame of a [game kept in tables](#a-game-kept-in-tables) |
| `map_configs`, `game_maps` | a room setup, whole; the name of an uploaded map |
| `custom_entries` | a rules entry added at the table, to look it up; made from the live game, which still owns it |
| `kept_files` | a file that stays a file: where it stands, whose it is, its digest |
| `backup_manifests` | a backup, or a copy made before a reset; the file is in `kept_files` |
| `hero_library`, `hero_seen` | a saved hero; what each game last held of it |
| `import_runs`, `import_files`, `migration_issues` | an import, every file it found with size and digest, and what it could not read |

- `game_releases`, `game_bindings` and `receipts` now point at `games`. A request for an earlier `epoch` is `GAME_CHANGED`. A database that
  already has such rows for a game that does not exist refuses the step and stays as it was.
- `hero_seen` has the id of a game without a reference, because a game that was deleted leaves its note there.
- **These stay files:** pictures, each game's copy of its campaign, the campaigns of the library, backups with their parts, the drawings of the map builder and their
  releases (`atlas/`), the region maps and releases of each game, homebrew files that wait and the invited creators, saves the server had set aside, files
  it does not know, and the sign-in records (`auth.json`). Their bytes are copied to `db/assets`, readable only by the owner. So the `db`
  folder has secrets in it, as the data folder does: keep it as private.

### Copying a data folder

```sh
node tools/import_saved_games.js --source <data> --dry-run                              # looks and reports; writes nothing
node tools/import_saved_games.js --source <data> --target <folder>                      # copies into a new database there
node tools/import_saved_games.js --target <folder> --export <new folder> --source <data>  # writes the files again and compares them
```

Use a copy of the data folder that was made with the server stopped. The source is only read. No folder is guessed, and these are refused: the
server's own data folder (as a target it does while it is new, for a volume in a container: no file, no database in use, and none of the folders a server makes when it starts), one that a running server on this machine has (seen on Linux only, and not in
another container), and a target with anything besides `db`. Only `--export` also takes a folder that a server has [played on](#playing-from-the-database): it then writes the
files that stand beside the database, not the ones the import kept. The exit code is 0 only when all of it was read and is the same.

1. **Look** (`discover`). Both layouts: the first game at the root, and `games/<id>/`. Every file gets a size and a digest.
2. **Copy** (`importFiles`). Into a new database beside those already there; what was there does not change. It is a staging folder until all is
   verified. An import that was killed starts again from the beginning.
3. **Verify.** All rows and stored files are read back and compared with the digests. Then the source is looked at once more; a file that
   changed meanwhile stops the import (`SOURCE_CHANGED`). The [rows](#the-game-in-rows) of each game are compared with its live game too. What is missing in a character,
   such as a race, is told and blocks nothing.
   When the folder has a database of the Workshop, its installed homebrew, which versions each game uses, and the receipts that go with them are copied from it as
   rows, with their ids and digests, and compared too. The database in the folder is only read, from a copy of its files; one that cannot be read blocks.
   `--export` writes them into a `db` folder beside the files, so that the Workshop finds them there again.
4. **Put in use**, only with `--activate`, only when nothing blocks, and only where no database is in use yet.

The same files again are `unchanged`: no second database is made. Changed files make another one.

**Text is kept sign for sign**: unknown fields, old versions, numbers and the order of keys. A save of an earlier version is not brought up to
date here; the server does that when it opens it. Three kinds of files are kept in parts and written again from them: the record of a
game, a saved hero and the map names. They come back the same to the last byte when they have the spacing the server writes, and otherwise
with the same contents. One that could not (a key twice, a number too fine) blocks.

**What is not in the copy:** unfinished temporary files, an empty list of map names, empty folders, links, and the owner and
permissions of files. The report lists the files. The first game reads its campaign from the server's content folder, which is not in the data
folder: keep that folder too (`FIRST_GAME_CAMPAIGN`).

What cannot be read becomes an issue, and its file is kept whole. It is never dropped or replaced with something empty. These block:

| Code | Meaning |
|---|---|
| `GAME_WITHOUT_RECORD`, `RECORD_UNREADABLE`, `GAME_ID_CONFLICT` | A game's folder has no record, one that cannot be read, or that of another game |
| `STATE_UNREADABLE`, `SETUP_UNREADABLE`, `MAP_NAMES_UNREADABLE` | A saved game, a room setup or the map names cannot be read |
| `CAMPAIGN_MISSING`, `CAMPAIGN_UNREADABLE`, `RULESET_UNKNOWN` | A game's own copy of its campaign is gone or damaged, or is for a ruleset this version does not play |
| `ACTIVE_UNREADABLE`, `ACTIVE_MISSING` | The note of which game runs cannot be read, or names one that is not there |
| `HERO_UNREADABLE`, `HERO_ID_TWICE`, `HERO_FILE_NAME` | A saved hero cannot be read, is there twice, or is in a file of another name |
| `SIGN_IN_UNREADABLE` | The sign-in records cannot be read |
| `COLLECTIONS_UNREADABLE` | The folder's own database, with what the Workshop installed, cannot be read whole |
| `JSON_AMBIGUOUS` | A file that is kept in parts would not come back the same |
| `LINK`, `UNREADABLE`, `NAME_UNREADABLE` | A link, a file the disk does not give out, or a name that is not UTF-8 |

These are only told: `NO_FILE`, `DATABASE_THERE`, `UNKNOWN_FILE`, `SET_ASIDE`, `KEY_TWICE`, `NUMBER_INEXACT`, `SETUP_ELSEWHERE`,
`SETUP_TOO_LARGE`, `BACKUP_UNREADABLE`, `CAMPAIGN_CHANGED`, `CUSTOM_ENTRIES_LEFT`, `PICTURE_MISSING`, `ACTIVE_NOT_SAID` and
`FIRST_GAME_CAMPAIGN`. No issue repeats what is in a file.

**Not built yet:** backups of single games in the database; choosing releases for a copied game; keeping the first game's
campaign; removing old databases and the files only they had.

## Playing from the database

**Experimental, and off.** Only with `GAME_STORAGE=auto` ([below](#the-switch-that-the-server-makes-by-itself)) or `EXPERIMENTAL_DATABASE=1` does the server play from the database in its data folder. Without them, or with `0`,
none of this is loaded, unless the server has moved the games there before. Any other value, and a database that is missing, not in use, damaged, or not a whole verified import, stops the
start with the reason. It never falls back to files or to an empty game. For test installations only.
**[Switching to the database, and back](switching-to-the-database.md)** has every step, also for Docker; in short:

```sh
node tools/import_saved_games.js --source <copy of the data> --target <new folder> --activate
EXPERIMENTAL_DATABASE=1 DATA_DIR=<new folder> node app/server.js
node tools/import_saved_games.js --target <new folder> --export <another folder>    # the way back, with the server stopped
```

**The ordinary server does not start on the new folder.** It has no `state.json`, so from files it would look empty. A note, `db/games-in-database.json`, is
on the disk before the database is put in use, and again before the first game is opened. A server without the switch finds it, says what to do, exits with 1 and changes nothing. A
folder without the note starts as ever. An export does not take the note away: the games of that folder are still in its database. The exported folder has none.

### The switch that the server makes by itself

`GAME_STORAGE=auto` ([for hosts](switching-to-the-database.md#the-server-does-it-by-itself)). To make it the default for everybody, change `WHEN_NOT_SET` in `legacy/chosen.js` to `"auto"`; nothing else depends on it.

- **One step decides.** The note is written first and names the database that is about to be used (`pending`). It counts only when `active.json` names the same one. So the rename of `active.json` changes both at once: before it
  a server plays from the files, after it from the database, with or without the setting. Everything before is beside the files, and everything after can be done again.
- **In place.** The import is the one of the command, with one difference: files that stay files are not kept in `db/assets`, because they are where the server reads them. Their digests are compared all the same.
- **The backup** is an ordinary set in `database-switch/backups`. Files that the program never writes again under the same name (uploads, map pictures, pictures of heroes and of campaigns, stored files) get a second name there; the rest is copied. Whether
  the disk can do that is tried with one file. The older set goes only when the newer one was read back.
- **Files of before.** After the change over, and at every later start, whatever stands where a server playing from files has its saves is moved into `database-switch`: to `old-files` when it is byte for byte what the import took, else to `found-<time>`, and the DM is told
  for 30 days. A file named `map-configs` takes the place of the folder that every version without this page makes at its start, before it writes anything: it ends with `EEXIST`.
- **The way back** writes the files into `database-switch/back-to-files` and reads them back. The rename of `back-to-files.json` decides. Then they go to their places, a database with only the installed collections is put in use, and the note goes. A start that finds `back-to-files.json` ends this first, whatever the setting.
- **Failure.** `last-try.json` has the version, a digest of the names, sizes and dates of all files, the step, the code, and for `STORAGE_FULL` the room it needs. "trying" is written before the work, so three starts that die over it are seen. The runtime and the kind of disk are looked at anew each time.
- **Meanwhile** the server's own thread answers on its port: `/api/health` with 200 and a part `preparing`, a page that waits, 503 `PREPARING` for the rest. A container is neither unhealthy nor restarted by it. The port is taken before anything is copied, so a second server on the same port does nothing.

A database that was made by hand is not taken up without a setting, as before. `GAME_STORAGE=auto` plays from it, and `files` brings it back too.

### One turn after another

The server changes the one game in memory in place: in actions, in timers, and in some routes that only look. Rewriting all of them
to work on a copy would touch thousands of lines. So they stay as they are, and what stands around them changes. Every request, every body that
has arrived, every timer and every screen that leaves is a **turn**, and there is one line of turns for the whole server:

1. The turn does its work at once, on the game in memory. Everything it sends, to anybody, is held back.
2. The whole game is written as text. If neither it nor anything else is different from what is saved, the messages go out and the turn is over.
3. Otherwise all that changed goes to the worker as one operation, `game.commit`: the game, room setups, map names, records, which game runs, changed heroes, the
   custom entries, and a receipt. It is made only if each game is still at the `epoch` and `rev` it was read at.
4. When it is committed, the answer and the screens' new views are sent, and the next turn begins.

While a commit runs the server goes on taking requests, but none of them looks at the game before the turn is over. Pictures of the program, the page itself
and `/api/health` do not wait. Every table waits for every change: one game runs at a time, so one line is enough.

| What happens | What the sender is told | The game |
|---|---|---|
| The commit is refused: full disk, lost worker, another writer | 503 `SAVE_FAILED` | The last committed game is put back in memory from its text and sent to all screens |
| The action itself is refused (an answer of 400 or more) | The refusal | The same, without telling anybody. With files, what a refused action had already done stays |
| Nobody knows whether it was committed | Usually the real answer: the database is opened again and the receipt says it. If that fails, 503 `SAVE_UNCERTAIN` | Paused, and others are told `GAME_PAUSED`, until the receipt can be read. The change is never made again |
| 256 turns wait; the server stops | 503 `TOO_BUSY`, `STOPPING` | Nothing was done |
| The game was changed for another, or for an older copy, while the request waited | 409 `GAME_CHANGED` | Nothing was done |

After a full disk the database is opened again when somebody changes something, at most every 5 seconds; timers wait until a change was saved. A timer does not stand in line,
but one that was passed over for 2 seconds at a busy table does, so that a fight goes on. A screen that leaves is taken off the table also after a pause and behind a full line.

**The same action twice.** The hello has `game.at`, where the game stands. A program names an action with `x-command-id` (8 to 80 letters, digits, `.`, `_`, `-`) and sends
`x-game-at` with it, as last told in the hello or in the `X-Game-At` of an answer. The same name with the same contents gets the first answer again, with
`X-Command-Repeated: 1`, also after a restart. An action that is sent again keeps its first `x-game-at`. Without these headers an action is done as ever, so an older page still works.

| Answer 409 | When |
|---|---|
| `REQUEST_REUSED` | The name came with other contents |
| `GAME_CHANGED` | It was named in another game, or before an older copy was put in its place |
| `STALE_CONNECTION` | The `x-connection` is one the server does not know, for example after a restart. Connect again, then send the same name again |
| `COMMAND_EXPIRED` | It is a passing action, named before receipts were removed. Nobody can say any more whether it was done, so it is not done |
| `STALE_REVISION` | `x-game-revision` was sent too, and the game has moved on. Only for an action that is right for exactly what was seen |

**What the page does** (`app/client/named-actions.js`), only when the hello has `game.at`: each action gets one name. When its answer is lost it is sent again under that name, at once when the
screen is connected again, for up to 45 seconds. Until then no other action is sent, so that impatient presses do not add up. What the screen sends by itself, such as "is typing", has no name.
If a change was not saved, or nobody can say, the person who made it sees one short message and has it in the log.

**How long a receipt stays.** Those of rewards, purchases, items, levels, fights and everything else that must not happen twice stay as long as the game does. Only the actions that
`app/engine/passing-actions.js` lists, such as chat and moving a token, are removed after 24 hours, a few at a time with a later change. In their place stays one line that says up to where; an
action of that kind that is older is refused and never repeated. A type that is not in the list is kept.

### The game in rows

Step 5 makes a table for each kind of thing in a game: its characters and creatures, their gear, their spells, the fights. **They are a copy**, unless a second switch makes them
[the owner](#a-game-kept-in-tables): the live game in `snapshots` owns everything, and nothing is played from the rows. The server has no route that shows them. They are there so that later work can read one creature without reading the whole game.

Every table but those of the saved heroes has the game's id first in its key, so the same creature in two games is two rows.

| Table | One row is |
|---|---|
| `game_rows` | a game that has rows: the version of the program's format that made them, and the `epoch` and `rev` of the game they were made from |
| `actors` | somebody in the game: a sheet, or a token without a sheet. Role, name or label, race, level, hit points, armor class, whose companion |
| `actor_scores`, `actor_skills` | one ability with its score and saving throw; one skill |
| `actor_classes` | one class of an actor, with its level and subclass, in order. A monster may have some too |
| `placements` | a token: map, place, size, height, hidden or not |
| `encounters`, `participants` | a fight on a map, with its round and whose turn it is; one line of its order with the initiative |
| `purses` | the coins of an actor, of the party, or set aside by the DM, also counted in copper |
| `held_items` | a thing, and the one place where it is: with an actor, with the party, or on the ground |
| `actor_spells` | a spell of an actor: granted, known or prepared |
| `slot_pools`, `actor_resources` | the spell slots of one level, used and at most; the uses of something else that runs out |
| `active_effects`, `effect_clocks`, `concentrations` | an effect with its target, source and end; the clock of a map that ends count by; a spell that somebody holds |
| `actor_conditions` | a condition of a token, or the text about conditions on a sheet. A homebrew one has its whole key, and the entry it is (step 6) |
| `hero_sheets`, `hero_scores`, `hero_skills`, `hero_classes`, `hero_items`, `hero_spells` | the same for a hero in `hero_library`, without what only means something in a game |

**Names and races.** A hero, a companion and an NPC have a `name` of their own and a `race`. A monster has only a race, which is its kind, and some have a class as well. What a monster's
token is called stands in `label`. The race of a creature without a sheet is read from its form, or from its token's name without the number at the end; `race_from` says which. An older game may lack a name or a
race. Then the column is empty, nothing is made up, and the check names it: `NAME_MISSING`, `RACE_MISSING`, `KIND_MISSING`, `ROLE_MISSING`. None of these stops a game or an import.

**Which entry is meant.** A row points at an entry (`release_id`, `definition_key`, `definition_kind`) only when it is an entry of a collection that the game uses, and only when it can be no other. What two entries could be is none.

- **By id:** the whole key; an id without a collection, which is the SRD's; `campaign:<kind>:<id>` of a campaign's rules options, also when the collection has that id under another kind; and the digest that a monster of the free rules or of homebrew has on its token.
- **By its exact name,** only where the game itself goes by the name. A token without an id that is a monster means the profile its campaign has under that name, one of its other names, or with a form after it ("Corrupted Elf - Fire Form"). An NPC's token
  means the person of the campaign with that name. A thing in the party's list, on the ground or carried on a sheet filled in by hand means the entry with exactly that name, unless the table has one of its own called so. In the builder's equipment a mere name can
  only be a campaign's thing, since the builder writes the id of all others. The people a campaign's game starts with are known by their sheet.
- **Never:** a hero, a monster whose sheet somebody filled in, and any free text.

`resolution` says how it went:

| `resolution` | Meaning |
|---|---|
| `pinned` | It is this entry of this release. With a `written_id` it was found by that id; with none, by its name or its sheet |
| `custom` | A rules entry added at this table |
| `inline` | It is described in full on the sheet |
| `unmatched` | It has an id, and no collection of this game has that. So it is until the shipped collections are in the database |
| `free-text` | Somebody typed it, and it is not exactly the name of one entry. The text is kept as it is |

An NPC that was placed from a homebrew collection (`actors`) and a homebrew condition (`actor_conditions`) are tied in the same way. When the game leaves the collection they are `unmatched`, and play goes on with what
the game itself keeps. A player's read leaves out a homebrew condition unless its entry is there and is not `dmOnly`. Of an item whose entry is `dmOnly` a player reads what is written in it, and not that there is an entry.

The rows are looked up again when the game's collections or its own entries change. Since format 3 names count too, so the rows of older games are made again once, when each is opened.

**What it is good for:** `listMagicItems()` of `repositories/actors.js` answers which magic items are held, by whom, and what each does; a player gets those it may see held that are no secret. `listStatBlocks()`, for the DM alone, answers who of a fight has which stat block.

Step 6 makes `actors` and `actor_conditions` anew, since a check of a table cannot be changed. It takes away the rows of all games, and each game's are written again when it is opened.

**How they are kept right:**

- A turn works out what it changed in the rows, and `game.commit` writes only that, in the same transaction as the game. Both are saved or neither is.
- What has no column stands in `rest`, as JSON. So the covered parts can be put together again from the rows, sign for sign (`parts()`).
- `rows.check` makes the rows anew in memory, compares each one, puts the game together from them and compares that too. The import and the tests use it.
- Rows are made again when the game is opened if they are missing, older than the game, or made by another version of the format. When that is interrupted, everything stays as it was and the next start does it.
- A fault in the rows does not cost anybody a turn. The game is saved, all its rows are removed, the log says so once, and it is tried again when the game is opened.
- Rows that are not those of the saved game are never read: a read answers `ROWS_OUTDATED`.

**Who may read what.** `repositories/actors.js` has two sides, `dm()` and `player(name)`, and there is no reading without one. The DM gets everything, with `dmOnly` on what no player may know. A player gets a short
list of columns: who is shown on a map, everything of an own hero and its companion, what the party was shown, and the visible ones in a fight. Hidden creatures, secret effects, hidden loot, coins set aside and things on the ground
are left out, and so is whose turn it is when that one is hidden. The database does not know what fog, walls or stealth hide. A route for players must also ask the server's own sight.

**Not in columns, only in `rest`:** the choices a hero was built with, attacks, features and notes, what an effect does in detail, and what somebody has done this turn.
**Not in the rows at all:** the DM's notes on a homebrew NPC and what a homebrew condition says and does (the live game keeps both), chat, explored areas, pins, drawings, handouts, books and pictures on the ground, the campaign's own counters, quests and events, the memory of rolls and moves that are under way, and ended effects. For these the saved
game is the only place. The columns for containers and for the charges that are left stay empty, because the game does not have them yet.

### A game kept in tables

**Experimental.** Where the server moved the games into the database by itself (`GAME_STORAGE=auto`), and with `EXPERIMENTAL_DATABASE_TABLES=1` beside `EXPERIMENTAL_DATABASE=1`, the [rows](#the-game-in-rows) are no copy any more: they own what they cover, and the whole
text is not saved. A game is then opened from its rows and the rest. Without the switch, or with `0`, games are kept whole, as before; any other value stops the start.

`snapshots.format` says of each game how it is kept, and the server reads both ways with the switch and without:

| `format` | `payload` | The rows |
|---|---|---|
| 1 | the whole live game | a copy |
| 2 | a small frame: the digest of the whole text, the names of its parts in their order, and which places the rows fill | the owner |

`0008-games-in-tables.sql` adds two tables. `game_rest` has a row for each part at the top of the live game (chat, explored areas, pins) with what the rows do not hold of it: also a sheet that is no sheet, coins of no known
kind and whatever else has no place in a column. `whole_copies` has the whole text of the game as it was some minutes ago.

**The switch may be turned at any start.** With it, the running game goes into tables at the start and any other with its first change. Without it, a game in tables is put together, played, and written whole by its next
change. A start on a game that is already kept as wanted writes nothing. A file from an import with another spacing than the server's stays as it is until the first change.

**Everybody asks one place.** `readLive()` in `sqlite/game-rows.js` gives the text of a live game however it is kept: to the server, a copy of a game, an export, the check after an import, the backup of the installation, `rows.check` and
`rows.rebuild`. `save()` beside it is the only one that writes it. A new part of the program must not read `snapshots.payload` itself.

**How nothing is lost:**

- Before a game goes into tables it is written there, read back and compared with its text, sign for sign, in one transaction. If anything is different, all of that is undone, the game stays whole, and the log says why, naming the
  parts and never what is in them. It is tried again when the server starts.
- A change writes the rows and the parts of the rest that changed, and the digest of the whole text, in the one transaction of `game.commit`. Each creature, token or fight that changed is first made again from its new rows and compared.
- When the rows cannot be written, the same transaction writes the tables anew from the text, and if that fails too, the whole text. The change is saved either way, and the log says so.
- With the first change after 10 minutes everything is read back and compared, and the whole text goes to `whole_copies`. When the server stops, or opens another game, the game is read back once more. One that is not right is then saved whole, from memory.
- When a game is opened, its text must have the digest that was saved. Otherwise it is refused with `GAME_DAMAGED`, with either switch: it is never played, exported or written over. If it is the running game, the server does not start.

**The way out of `GAME_DAMAGED`**, with the server stopped. First copy the whole `db` folder. Then:

```sh
node tools/import_saved_games.js --target <folder> --put-back <game>               # says what there is; changes nothing
node tools/import_saved_games.js --target <folder> --put-back <game> --from copy   # its last whole copy, at most 10 minutes of play behind its last change
node tools/import_saved_games.js --target <folder> --put-back <game> --from rows   # what the tables give now, with whatever is wrong in it
```

`<game>` is `main` or the id in the message. Everything that the database had of the game is first written to `state.corrupt-<time>.json` beside it, with both texts. A backup of the game or of the installation is the other way.

A program from before step 8 does not open such a database (`SCHEMA_TOO_NEW`). Before going back to one, export the games as files.

### What stays files

Pictures, campaigns, the drawings and region maps being drawn (without `BUILDERS=1`; with it they are [in the database](../map-library.md#in-the-database)), a game's region maps, files that wait in the Workshop, backups and the sign-in records. The first start copies those that the import kept from `db/assets` to where the server
has always read them, so the folder needs that room twice. It can be interrupted and goes on at the next start. From then on the folder has the
files, and they are served, added and removed there as ever. They are no part of a commit: a file that a change takes away is removed after it, and a new
game's folder is removed if its record was not saved. A picture that was uploaded or a backup that was made just before a failure can be left over.
The sign-in records are written at once, so a player who is sent away is signed out even if the rest of that action could not be saved.

### Folders and the database together

Making, duplicating and deleting a game, and saving a Create session to the library, change folders as well as the database, and no commit covers both. So a note
(`games/.unsettled-<id>.json`) is on the disk before the folder is touched, and goes when both are done. The record in the database decides: at the next start, or before an export, a
folder whose game is not there is removed, and a campaign whose version the game does not name gets its earlier version back. The rules and answers are those with files.

A few files change together with the running game: the picture and the release of a drawn room that is put in the game, the drawing it was made from, the region maps, and all of these
when rooms come from a file or a backup is restored. What each of them was is first written to one note, `games/.unsettled-files.json`, with the revision of the game. Every commit moves
that revision on. So when the database has a later one the change was made and the note goes; else each file becomes what it was.

A copied game gets its collections in the same commit. After a restore is saved, the drawings and the collections of the backup follow; a server stopped just then has the restored game with
the drawings and collections of before, and nobody was told that it is done: restore it again.

### What does not work yet

- A game whose shipped collection has a later version that does not hold the earlier one stays with the earlier one. There is no button to move it on.
- An installation that mounts one campaign without a `campaign.json`, in a folder with another name and under another title, is not known as a game of that campaign: its root game gets the SRD alone.

- The files that an import kept in `db/assets` stay there when their game is deleted, as do the lists of that import. There is no clean-up yet.
- Something in memory that is not part of a saved game, such as who was asked for a roll by a screen, is not put back after a failure.
- When another program wrote to the game during an uncertain commit, the game stays paused until the server is started again.

### Time

One line of chat from a DM, with two players watching, on a 4-core virtual machine whose disk confirms a write quickly; median and 95th percentile of
100, in milliseconds until the sender has the answer. The players' screens have it at the same moment.

| Saved game | Files | Database |
|---|---|---|
| Small, 13 KB | 1.5 / 3.3 | 3.2 / 5.1 |
| Winter Wonderland after a long evening, 520 KB | 1.3 / 2.5 | 9.8 / 16 |
| Large, 3.3 MB | 1.3 / 1.9 | 53 / 64 |

With files the answer comes before the save, up to a second of play can be lost, and the time to write is not in the table. With the database it is, and
nothing that was answered is lost. A name for the action adds nothing that can be measured. A slow disk adds its own time for one confirmed write to every change. The time grows with the size of the game because the whole
game is one text; a table of its own for what changes most often would be the next step if that is too slow.

The [rows](#the-game-in-rows) add this, measured on the same kind of machine with nothing else running; medians of 100, in milliseconds, without and with them:

| Saved game | A line of chat | A step | A wound |
|---|---|---|---|
| Small, 11 KB | 2.2 / 2.4 | 10.2 / 11.4 | 11.5 / 11.6 |
| Winter Wonderland, 3.3 MB with 4 heroes of level 8 | 40.5 / 48.6 | 57.7 / 63.9 | 50.1 / 58.5 |
| 3.3 MB with 190 heroes and 480 tokens | 56 / 70 | 151 / 165 | 150 / 163 |

Working out and writing the rows takes less than 1 ms of this for a game of ordinary size, and about 3 ms for the crowd. Making all rows again took 19 ms and 118 ms.

A game [kept in tables](#a-game-kept-in-tables), measured in the same way with other work on the machine; two runs of 100 each, medians, whole and in tables:

| Saved game | A line of chat | A step | A wound |
|---|---|---|---|
| Winter Wonderland with 4 heroes and 8 monsters, 40 KB | 2.3, 2.5 / 2.0, 2.5 | 7.5, 7.0 / 6.6, 7.3 | 6.1, 6.1 / 6.4, 7.2 |
| The same, 540 KB | 5.3, 8.8 / 6.0, 7.7 | 10.6, 13.6 / 10.2, 14.2 | 13.3, 11.3 / 12.0, 15.5 |
| The same, 3.3 MB | 39, 40 / 19, 28 | 40, 53 / 24, 32 | 56, 44 / 32, 32 |
| 3.3 MB with 190 heroes and 480 tokens | 56, 51 / 30, 39 | 106, 103 / 76, 88 | 108, 100 / 84, 88 |

Small games gain nothing. The large ones here are large through a part that did not change; when the part that changes is itself the large one, it is written whole each time. What is left is the server's own work, and writing the
game as text to see whether anything changed. A start took the same time either way.

The [shipped collections](#in-the-games-of-a-server) on a 4-core machine: at the first start they took 0.7 to 0.9 seconds beside the game, with the longest transaction 0.15 seconds, for which a turn may have to wait once; the database grew by about 5 MB, and by 0.4 MB for each game. At later
starts the thread needs 0.13 seconds and nothing waits for it. The server was open after 0.43 instead of 0.34 seconds: 0.06 is the check of a database that now holds something, 0.02 reading the free rules and holding them against the files. A new game took 0.02 seconds longer, and a turn the same as before within what can be measured.

## The builders' library

What people make in the builders is kept in tables of its own (`0007-library.sql`), without a game. A game or a campaign gets a copy.

| Table | What a row is |
|---|---|
| `library_entries` | one thing: its kind and id, name, `owner` (whose it is; empty for the DM who runs the server) and whether it is [shared](../shared-homebrew.md) with the other DMs (migration 0011), whether only the DM may see it, `data` as [its kind writes it](../import-formats.md), `own` (notes that are never handed on), `origin` (source, author, license), and `rev`, which goes up with each save |
| `library_additions` | what was added to a game or a campaign, once for each `operation_id`, with a copy of the thing as it was then. It is `waiting` until a game that was not open is opened |
| `map_projects` | drawn maps: a project of the library, or of a game |
| `map_drafts`, `map_edits` | whole drawings of a room, of which the newest two are kept, and one row for each stroke since the older of them |
| `map_releases` | a finished map. It never changes |
| `map_assets` | the pictures a project draws with. The files are [stored by their digest](#what-stays-files) |

Heroes are not here: the saved heroes are the library of heroes.

`repositories/library.js` has the calls. A save names the `rev` that was read and is refused with `REVISION_CONFLICT` when somebody else saved since.
What a thing may say is checked before it comes here; the database looks at sizes and shapes only.

**Games in files.** The library does not need games in the database. `beside-files.js` opens the database beside them, and makes it the first time:
one connection for the Workshop's collections and the library together. A server that plays from the database uses `PLAY.store()` instead, which has the
same calls. When the games are taken into the database, or back to files, the library goes along.

```js
const storage = PLAY ? await PLAY.store() : await require("./storage/beside-files.js").store(DATA);
const library = require("./storage/repositories/library.js").create(storage);
```

## Error codes

| Code | What it means | What to do |
|---|---|---|
| `RUNTIME_UNSUPPORTED` | This Node.js cannot run the database safely; the message says why. A disk that is full or refuses during that look is `STORAGE_FULL` or `STORAGE_IO` instead | Use a newer Node.js |
| `FILESYSTEM_UNSUPPORTED` | The data folder is on network storage | Move it to a local disk |
| `INSTALLATION_LOCKED` | Another running server has the data folder | Stop that server. Do not delete the lock file |
| `LOCK_UNUSABLE` | The lock could not be taken: no permission, or the lock file is not empty | [Below](#the-lock-cannot-be-taken) |
| `LOCK_LOST` | Another server took over, or the lock file was replaced | Stop both servers, then start one |
| `NOT_INITIALISED` | There is no database here yet | Check that the right data folder is mounted; then `initialise()` |
| `ALREADY_INITIALISED` | There is one already | Nothing |
| `PRIOR_DATA` | There are saved games here that a new database would not have | Check the folder; `besideSavedGames: true` goes on |
| `RECOVERY_NEEDED` | The marker or the database it names is missing or damaged | [Below](#recovery) |
| `GENERATION_INVALID` | A database is incomplete, or belongs to another installation | [Below](#recovery) |
| `SCHEMA_TOO_NEW` | A newer version of the program made it | Use that version, or restore a copy from before the upgrade |
| `SCHEMA_OUTDATED` | It needs an upgrade step | Start the server, or run the import of the built-in content: both [upgrade it](#upgrading-an-older-database). The other tools do not |
| `SCHEMA_INCONSISTENT` | Its record of steps does not match the program | Do not edit it; restore a copy, and report it |
| `MIGRATION_INVALID` | A step file of the program is missing or changed | Install the program again |
| `MIGRATION_FAILED` | A step failed and was undone; earlier steps stay | Report it; the message names the step |
| `CONNECTION_UNSAFE` | A setting was not accepted | Check the disk and the Node.js version |
| `DATABASE_DAMAGED` | The file is damaged or not ours | [Below](#recovery) |
| `DATABASE_BUSY` | Another program held the database for more than 2.5 seconds | Close it, and try again |
| `STORAGE_FULL` | No room left; the change was undone | Make room, then `reopen()` |
| `STORAGE_IO` | The disk refused to read or write | Check the disk and the folder's permissions, then `reopen()` |
| `CONSTRAINT` | The change breaks a rule of the database; it was undone | A fault in the request |
| `NOT_FOUND` | The creator is not there, or belongs to someone else | A fault in the request |
| `GAME_CHANGED` | An older copy was put in the place of the game since | Read the game again, then decide |
| `BACKUP_FAILED` | The backup before the server's own switch could not be made, or did not match | The message says why; the games stay in files |
| `SWITCH_INTERRUPTED` | The server ended three times during its own switch | [What to do](switching-to-the-database.md#when-it-is-not-possible); the games stay in files |
| `SOURCE_CHANGED` | A file changed while a data folder was being copied; nothing was taken over | Stop the server, copy its folder, and import that copy |
| `IMPORT_BLOCKED` | The database has an import with something that blocks | Solve what the [report](#copying-a-data-folder) names in the source, then import again |
| `NOT_IMPORTED` | The database was not filled by an import, so there is no game to play | Make one with `tools/import_saved_games.js` |
| `GAME_DAMAGED` | A [game kept in tables](#a-game-kept-in-tables) does not come back as it was saved. It is not opened, and nothing was changed | Stop the server, copy the `db` folder, then `tools/import_saved_games.js --put-back` |
| `ROWS_OUTDATED` | The [rows](#the-game-in-rows) of this game are not those of the saved game, so they are not read | Open the game: they are made again. The game itself is not touched |
| `REVISION_CONFLICT` | The game in the database is not the one the change was made on; nothing was changed | Something else wrote to it: stop it. The server reads the game again |
| `REQUEST_REUSED` | The id of an earlier request came with other values | Give a new request an id of its own |
| `UNKNOWN_OPERATION`, `INVALID_ARGUMENT` | The request is not on the list, or has a wrong value | A fault in the caller |
| `QUEUE_FULL` | 256 requests are waiting; this one was not taken | Try again later |
| `WRITES_BLOCKED` | An earlier failure stopped saving | Solve that one, then `reopen()` |
| `COMMIT_UNCERTAIN` | It is not known whether the change was saved | `reopen()`, look, and only then decide |
| `WORKER_CRASHED` | The worker stopped; this request changed nothing | `reopen()` |
| `NOT_OPEN` | The database is closed, or is being opened | A fault in the caller |
| `INTERNAL` | Something unexpected | Report it |

## Recovery

A [backup of the installation](#backup-of-the-installation) is the first thing to reach for. The steps below have no command yet; they are functions. In every case, first stop the server
and copy the whole `db` folder, with every `-wal` file. Never delete a `-wal` or `-shm` file.

- **The marker is missing or damaged.** `inspect(dataDir)` lists the complete generations. Choose the right one, normally the
  newest that was in use, and call `recover(dataDir, id)`. It checks the whole database first, and keeps a damaged marker as
  `active.json.replaced-<time>`.
- **The database in use is missing or damaged.** Restore the newest good backup into a new folder. `recover()` can also name another complete
  generation, but what was saved since that one was in use is then left behind.
- **The first `initialise()` was interrupted.** Before the database was complete: run it again. After that, just before the marker:
  use `recover()` with the one generation that `inspect()` lists.
- **`.staging-` folders** are unfinished copies. The next import removes them. They may be deleted while the server is stopped.

### The lock cannot be taken

A lock that is held always belongs to a live process, or to one that the system has not finished ending. Find and stop that
server; `owner.json` says which it was. If the message is `LOCK_UNUSABLE`, check the folder's permissions. If the lock file is
not empty, stop every server that uses the folder, make sure that none is left, and only then delete `lock.sqlite`; the next
start makes a new one.

## Backup of the installation

`app/storage/installation-backup.js`, which `tools/installation_backup.js` calls and the image has as `node storage/installation-backup.js`, has `backup`, `verify`, `drill` and `restore`; [the guide for hosts](../backup-and-restore.md) has the commands. It
works on the whole data folder, with or without a database, and does not take the lock, because a server may hold it.

- **One moment.** A file is known by its size and its times of change. The folder is looked at, copied and looked at again; only what changed is
  copied again, until two looks at least 50 ms apart agree and every copy belongs to them. Then all copies were right at one same moment. After 20
  rounds without that it fails and removes what it made. The state is one that a power cut could have left, no better: a change the server makes in
  several steps with a pause between them can be caught halfway, as a power cut would.
- **The database** is copied by `copyTo()` when the files have come to rest, and the files must not change during that either. It opens a second
  connection, never `fs`, takes all pages in one step, so a busy writer neither waits nor makes it start again, and gives the copy without a write-ahead
  log, so that checking the copy later writes nothing. Every complete generation is copied. When no server has the database open, closing that connection puts a
  log left by a crash into the database, as the next start would. A folder in the state `recovery` is refused.
- **The set** is `data/` and `manifest.json` (format 1): application version, date, source folder, and for each file its path, size, SHA-256 and kind, with the
  kinds of the [storage inventory](storage-inventory.md#what-each-kind-of-data-becomes). A file in no known place has the kind `unknown`, is copied and is reported.
  The list has its own sum and is written after the copies were flushed, read back and checked. A new place for data in the data folder should get its line in `KINDS`;
  a new name for temporary files, in `TEMPORARY`.
- **Left out** are temporary files, and the backup from before the database and the note of a failed try that the [server's own switch](#the-switch-that-the-server-makes-by-itself) keeps; the files of before are in the set.
- **Refused:** links and special files anywhere in the data folder, a name that is not UTF-8, a target in the data folder or that is not there.
- **Dates.** A copy keeps the date of its file, in the set and restored: the DM's list of earlier moments of a game goes by it.
- **Restore** checks the set first, copies into `.restoring` in the new folder, compares every file again and only then moves it into place. A folder that has a
  file, or lies in an installation, is refused.
- **The drill** starts the server on 127.0.0.1 only, with a passphrase of its own, and opens each saved game as the DM.
- **Games in the database.** `check()` reads them there, from the copy and without writing; the drill starts its server with the switch when the set was made of such a folder.

## Adding to it

- **An upgrade step:** write the next numbered file in `sqlite/migrations/` and add it to the list in `index.js` with its
  checksum. Never change a released one. A step is SQL only, without transaction commands or `PRAGMA`; foreign keys stay on, and
  a step that leaves a row pointing at nothing is undone.
- **The tables of a game** may own it. So a step may never empty, drop or rewrite them, as step 6 still could; a test refuses it. When `FORMAT` in `game-rows.js` is raised, `parts()` must go on reading the rows
  of the earlier number: they are read once more, compared with the digest, and written anew.
- **An operation:** its values go in `OPERATIONS` in `contract.js`, its SQL in `HANDLERS` in `operations.js`, `content.js` or `saved-games.js`. Work
  that needs no database, such as making a digest, goes in `PREPARE` and is done before the transaction. What belongs
  together in one action is one operation: two calls are two transactions. What a change of the running game has to keep goes into
  `game.commit` and `working.js`, not into an operation of its own.

## Tests

`node --test --test-concurrency=1 app/tests/storage/*.test.js` uses real files and real processes: workers and servers killed
around a commit and around the change of the marker, several servers at once, a disk that refuses, damaged files and unsupported
runtimes. For content: the rules of the tables, raw SQL against a published release, a worker that dies at each step of publishing,
and every example pack out again with its digest. For the application's own collections: the same keys, kinds, names and fields as today's
catalogs and files, and the command. For saved games: both layouts and saves of several versions, in and out again with every file compared;
the unchanged server on the original and on the copy, with the same games, heroes, rooms and pictures; damaged files, odd names, a large
save, and an import killed at each step. For playing: every command of the [way there and back](switching-to-the-database.md) run as the page has it, with play in between. For the [rows](#the-game-in-rows): what stands in each table, 250 games
with random damage, a worker that dies while the rows are written or made again, what a player may be told, and an evening in each campaign with a check after every step. For the [shipped collections](#in-the-games-of-a-server): a new installation and a switched one in each campaign with a restart, the same options as from files, a broken campaign file, homebrew that needs them, and what a player is told. For a [game in tables](#a-game-kept-in-tables): 300 random games one after another, the switch turned at each start, every kind of damage, both ways out, and a kill before and after the commit that
takes a game into tables and that saves it. For the Workshop and the map builder: all they write there and back, every combination of their switches, and a full disk or a kill
at the commit of a published room, a room from a file, a region map, a copy and a restore. For the backup: files and a database written meanwhile, a kill halfway, spoiled sets, a full disk and odd names. Continuous integration runs it on Node 22, 24 and 26 on Linux.

`node tools/ci/docker-switch.js` does the Docker part of that page in real containers of the Alpine image, there and back, with the page's own commands, a container killed
during play, and the mistakes a person can make. It needs Docker and about two minutes, and does nothing when an installation is there. Continuous integration runs it too.

`node tools/ci/docker-switch-by-itself.js` does the same for the switch that the server makes by itself: a new image on the volume of a running installation, kills at random moments, a full disk, and back. `switch-by-itself.test.js` kills the work before every single change of the disk, both ways, and `switch-server.test.js` compares what every screen is sent.

### The ordinary tests on the database

`node app/tests/on-database/run.js` runs every test file that starts a server, with that server playing from the database; `--part 1/3` runs a part, and a
name one file. With `--tables` the games are [kept in tables](#a-game-kept-in-tables), and one that is not, or had to be written anew, is a failure.
No test is changed for it, and without this command everything is as ever. `hook.js` is loaded before each file:

- A server is started through `start.js`, which first imports the files that the test wrote and puts the database in use, as the command does.
- When the test reads `state.json` or another file that is rows now, it gets what is committed at that moment. When it writes one while no server
  runs, the folder is exported to files first and imported again at the next start. Under a running server that is an error.
- After each server has stopped its folder is looked at: no file that belongs in the database, no row that points at nothing, and [rows](#the-game-in-rows) that are those of the saved game. Its output may have no
  word of a change that was not saved or not undone. Each is a failure.

`listed.json` has the tests that cannot pass, each with its reason. They run too, and one that passes has to be taken off.
