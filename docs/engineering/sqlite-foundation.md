# SQLite foundation

The groundwork for keeping games in one SQLite database instead of many JSON files. **It is off.** Nothing in `server.js` loads
it, no setting turns it on, and a normal start makes no `db` folder. It has tables for [content](#content), which only a
[command](#the-applications-own-collections) run by hand fills, and none for saved games. Games are
saved exactly as before. `app/tests/storage/normal-start.test.js` keeps this true. The container image has the files,
because `app/storage/legacy/` beside them keeps today's games.

## What there is

| File under `app/storage/` | What it does |
|---|---|
| `contract.js` | The operations that may be asked for, the check of their values, and the error codes |
| `sqlite/client.js` | `open()`, then `call()`, `health()`, `reopen()` and `close()`: takes the lock, starts the worker, keeps the queue |
| `sqlite/worker.js` | The one thread that owns the writable connection |
| `sqlite/operations.js`, `sqlite/content.js` | The SQL behind each operation; the second has those for content |
| `repositories/content.js` | Collections, releases, campaigns and what a game uses, as the rest of the program will ask for them |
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
- **Upgrades are asked for.** A database that needs an upgrade step is refused unless it is opened with `migrate: true`. Each
  step, its row in `schema_migrations` and `user_version` are one transaction. A changed, missing or newer step is refused,
  and the file is left as it was. There is no automatic backup before an upgrade yet: [make one](../backup-and-restore.md) first.
- **An empty database is never a fallback.** Only `initialise()` makes one, and only where there is no trace of an earlier one.

`health()` gives the state (`opening`, `open`, `blocked`, `crashed`, `closed`), queue depth and limit, the age of the oldest
request, the last commit, the size of the write-ahead log, the last error, the number of restarts, the schema version, whether
the storage could be recognised as local, and who had the lock before if they did not close it.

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

- It trusts the operating system's file locks. NFS, SMB, 9P, Ceph, AFS and Coda folders and Windows network paths are refused.
  A mapped Windows network drive and storage passed through FUSE cannot be recognised; there `storageVerified` is false. Two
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
- **Who may see it.** The person who looks after its creator; someone in a game that uses that release; everyone, for what comes with the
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

**Not built yet:** anything in the server that uses this; storing or serving the files themselves
(`recordAsset` only takes note of one that is stored); readers of the references inside `data`, which each builder brings; previews and
drafts; switching a collection off for new games; removing collections, unused files or old receipts. Saved games, heroes and monsters in
play are not in the database: `game_id` points at no table, no receipt has a game's revision, and a hero that keeps an older release
than its game does not yet keep it readable.

### The application's own collections

The files stay where they are and stay what is edited; the database gets a copy that can be made again at any time.

```sh
node tools/import_built_in_content.js --dry-run                  # reads, checks and reports; writes nothing
node tools/import_built_in_content.js --data <folder> --create   # makes a database there if there is none, and fills it
```

| Collection | Read from | `data` of an entry | License |
|---|---|---|---|
| `srd-5-1` | every file of `app/catalogs/srd-5.1/` | the file's row without `id` and `name`, which the entry has | CC BY 4.0 |
| `winter-wonderland` | `campaigns/winter-wonderland/content/monster-profiles/` | `{ "form": "levels", "profile": ... }` | CC BY-NC 4.0 |
| `halloween-haunted-mansion` | `app/monster-profiles/` | `{ "form": "formula", "profile": ... }` | CC BY-NC 4.0 |

- **Keys** are those the [rules catalog](../rules-catalog.md) gives today. SRD monsters, which it does not offer, are `srd-5-1:monster:<id>`.
  A campaign monster's id comes from its file's name. The campaigns' monsters are `dmOnly`.
- **SRD rows** keep every field as the file writes it, also empty ones. Two things are said in the rules catalog's words: a weapon's `kind` is
  `weaponKind`, and `tool`, `pack` or `mountOrVehicle` marks an item of those tables. Races, classes and backgrounds are engine code, not
  entries of a catalog, so they are not in the pack.
- **Versions** are written by hand in `app/engine/built-in-packs.js`: `5.1-1` is the first extraction of the SRD 5.1. After changing a file,
  raise the version of its collection before it is published again. Until then a database that has the old contents refuses the new ones
  (`VERSION_REUSED`), keeps what it has, and the report names the entries that differ. The application's own version would not do: it
  stays the same while files change, and changes while they do not.
- **Whole or not at all**, for each collection. A file that cannot be read, a table that is missing or not known, or a campaign profile the
  tabletop would not play refuses its collection and no other. A campaign that is not installed is left out.
- **Again** is safe: what is there is `unchanged`. After a crash or `COMMIT_UNCERTAIN`, run the same command again.
- **Read back.** Each run compares every definition in the database, and the whole pack, with the files, and says whether they are the same.
- **Where.** The command takes no default folder. It refuses the server's own data folder, any folder with a game in it or above it, and one that
  holds anything besides `db`.
- They belong to the creators "Wizards of the Coast LLC" and "Diabolic VTT", which `system:built-in` looks after. The server must never
  give a person that name.

## Error codes

| Code | What it means | What to do |
|---|---|---|
| `RUNTIME_UNSUPPORTED` | This Node.js cannot run the database safely; the message says why | Use a newer Node.js |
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
| `SCHEMA_OUTDATED` | It needs an upgrade step | Copy the data folder, then open with `migrate: true` |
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
- **`.staging-` folders** are unfinished copies. They may be deleted while the server is stopped.

### The lock cannot be taken

A lock that is held always belongs to a live process, or to one that the system has not finished ending. Find and stop that
server; `owner.json` says which it was. If the message is `LOCK_UNUSABLE`, check the folder's permissions. If the lock file is
not empty, stop every server that uses the folder, make sure that none is left, and only then delete `lock.sqlite`; the next
start makes a new one.

## Backup of the installation

`tools/installation_backup.js` has `backup`, `verify`, `drill` and `restore`; [the guide for hosts](../backup-and-restore.md) has the commands. It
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
- **Refused:** links and special files anywhere in the data folder, a name that is not UTF-8, a target in the data folder or that is not there.
- **Restore** checks the set first, copies into `.restoring` in the new folder, compares every file again and only then moves it into place. A folder that has a
  file, or lies in an installation, is refused.
- **The drill** starts the server on 127.0.0.1 only, with a passphrase of its own, and opens each saved game as the DM.

When games move into the database, `check()` has to read them there too, and the drill has to find them there.

## Adding to it

- **An upgrade step:** write the next numbered file in `sqlite/migrations/` and add it to the list in `index.js` with its
  checksum. Never change a released one. A step is SQL only, without transaction commands or `PRAGMA`; foreign keys stay on, and
  a step that leaves a row pointing at nothing is undone.
- **An operation:** its values go in `OPERATIONS` in `contract.js`, its SQL in `HANDLERS` in `operations.js` or `content.js`. Work
  that needs no database, such as making a digest, goes in `PREPARE` and is done before the transaction. What belongs
  together in one action is one operation: two calls are two transactions.

## Tests

`node --test --test-concurrency=1 app/tests/storage/*.test.js` uses real files and real processes: workers and servers killed
around a commit and around the change of the marker, several servers at once, a disk that refuses, damaged files and unsupported
runtimes. For content: the rules of the tables, raw SQL against a published release, a worker that dies at each step of publishing,
and every example pack out again with its digest. For the application's own collections: the same keys, kinds, names and fields as today's
catalogs and files, and the command. For the backup: files and a database written meanwhile, a kill halfway, spoiled sets, a full disk and odd names. Continuous integration runs it on Node 22, 24 and 26 on Linux. Windows and the Alpine image are not covered yet.
