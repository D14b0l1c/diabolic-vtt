# SQLite foundation

The groundwork for keeping games in one SQLite database instead of many JSON files. **It is off.** Nothing in `server.js` loads
it, no setting turns it on, a normal start makes no `db` folder, and it holds no games or campaign content yet. Games are
saved exactly as before. `app/tests/storage/normal-start.test.js` keeps this true. The container image does not include
`app/storage/` yet either.

## What there is

| File under `app/storage/` | What it does |
|---|---|
| `contract.js` | The operations that may be asked for, the check of their values, and the error codes |
| `sqlite/client.js` | `open()`, then `call()`, `health()`, `reopen()` and `close()`: takes the lock, starts the worker, keeps the queue |
| `sqlite/worker.js` | The one thread that owns the writable connection |
| `sqlite/operations.js` | The SQL behind each operation |
| `sqlite/connection.js` | Opens a file, sets and reads back the settings, runs a transaction |
| `sqlite/probe.js` | Tries out the running Node.js and the kind of storage |
| `sqlite/migrations/` | The numbered upgrade steps and their checksums |
| `sqlite/generations.js` | Which database is in use; `initialise()` and `recover()` |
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
  and the file is left as it was. There is no automatic backup before an upgrade yet: copy the data folder first, with the
  server stopped.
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
| `UNKNOWN_OPERATION`, `INVALID_ARGUMENT` | The request is not on the list, or has a wrong value | A fault in the caller |
| `QUEUE_FULL` | 256 requests are waiting; this one was not taken | Try again later |
| `WRITES_BLOCKED` | An earlier failure stopped saving | Solve that one, then `reopen()` |
| `COMMIT_UNCERTAIN` | It is not known whether the change was saved | `reopen()`, look, and only then decide |
| `WORKER_CRASHED` | The worker stopped; this request changed nothing | `reopen()` |
| `NOT_OPEN` | The database is closed, or is being opened | A fault in the caller |
| `INTERNAL` | Something unexpected | Report it |

## Recovery

There is no command-line tool yet; these steps are functions that a later one will use. In every case, first stop the server
and copy the whole `db` folder, with every `-wal` file. Never delete a `-wal` or `-shm` file.

- **The marker is missing or damaged.** `inspect(dataDir)` lists the complete generations. Choose the right one, normally the
  newest that was in use, and call `recover(dataDir, id)`. It checks the whole database first, and keeps a damaged marker as
  `active.json.replaced-<time>`.
- **The database in use is missing or damaged.** Restore the `db` folder from a copy. `recover()` can also name another complete
  generation, but what was saved since that one was in use is then left behind.
- **The first `initialise()` was interrupted.** Before the database was complete: run it again. After that, just before the marker:
  use `recover()` with the one generation that `inspect()` lists.
- **`.staging-` folders** are unfinished copies. They may be deleted while the server is stopped.

### The lock cannot be taken

A lock that is held always belongs to a live process, or to one that the system has not finished ending. Find and stop that
server; `owner.json` says which it was. If the message is `LOCK_UNUSABLE`, check the folder's permissions. If the lock file is
not empty, stop every server that uses the folder, make sure that none is left, and only then delete `lock.sqlite`; the next
start makes a new one.

## Adding to it

- **An upgrade step:** write the next numbered file in `sqlite/migrations/` and add it to the list in `index.js` with its
  checksum. Never change a released one. A step is SQL only, without transaction commands or `PRAGMA`; foreign keys stay on, and
  a step that leaves a row pointing at nothing is undone.
- **An operation:** its values go in `OPERATIONS` in `contract.js`, its SQL in `HANDLERS` in `operations.js`. What belongs
  together in one action is one operation: two calls are two transactions.

## Tests

`node --test --test-concurrency=1 app/tests/storage/*.test.js` uses real files and real processes: workers and servers killed
around a commit and around the change of the marker, several servers at once, a disk that refuses, damaged files and unsupported
runtimes. Continuous integration runs it on Node 22, 24 and 26 on Linux. Windows and the Alpine image are not covered yet.
