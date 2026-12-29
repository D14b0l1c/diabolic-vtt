# Switching to the database, and back

A server can keep its games in [a database](sqlite-foundation.md#playing-from-the-database) instead of files. It can move them there by itself, in the same data folder or
volume, and back: that is the first part of this page, and all that a host needs. The other parts do the same by hand, step by step, into a new folder. Both are off by default,
and the database is still experimental: make a [backup on another disk](../backup-and-restore.md) first, as before every update.

## The server does it by itself

**With Docker:** write this line into the file `.env` in the project folder (make the file if there is none, keep what else is in it), then `docker compose up -d` as always:

```
DVTT_GAME_STORAGE=auto
```

**Without Docker:** start the server as always, with `GAME_STORAGE=auto` beside `DATA_DIR`.

That is all. At this start the server looks at the saved games, makes a backup, copies the games into the database, compares every one with its file, and only then changes over. A browser that is
open meanwhile shows "One moment, please" and opens the table by itself. Afterwards everything is as before: the games, heroes, pictures, maps, backups, collections, join codes, the
passphrase, and who is signed in. Later starts find the games in the database and begin at once. A new, empty installation starts in the database straight away.

| `GAME_STORAGE` | What the server does |
|---|---|
| not set | As before: it plays from files. If it once moved the games into the database by itself, it goes on with the database, and its log says so |
| `auto` | It plays from the database, and moves games that are in files there first |
| `files` | It plays from files, and writes games that are in the database back as files first: [the way back](#going-back-to-files) |

**How long, and how much room.** With three games of Winter Wonderland, long chats and 30 backups (640 MB) it took 4 seconds, and with 1 GB of pictures 3 seconds, on a computer with a fast disk; a slow disk or a
small home server needs some minutes for as much. Pictures, maps, campaigns and sign-in records stay where they are, and in the backup they are second names of the same files, so they take no room twice: these two
installations grew by 80 MB and by 4 MB. On a disk that cannot give a file a second name (exFAT, some network and Windows folders shared with Docker) the backup is a full copy, and as much room as all the games and pictures take is
needed once more. The server reckons it first, with a quarter to spare, and does not begin when there is too little.

### What to look at in the log

`docker compose logs diabolic-vtt`, or the window of the server. The lines of this begin with `DATABASE`:

```
DATABASE  The games of this server move from files into its database (GAME_STORAGE). ...
DATABASE  Looking at the saved games.
DATABASE      Found 4 games, 2 saved heroes, 30 backups and 2166 other files, 662 MB in all.
DATABASE  Making a backup of everything.
DATABASE  Copying the games into the database and comparing them.
DATABASE  Changing over.
DATABASE  DONE in 3.5 s. The games are in the database, and the server plays from it from now on. ...
```

A moment later, once for each database:

```
DATABASE  The application's own collections were put in it: the free rules (SRD 5.1) 5.1-2, 1157 entries; Winter Wonderland 1.1.0, 96 entries; ... 4 games now point at their entries. It took 0.7 s, beside the game.
```

The free rules, Winter Wonderland and Halloween Haunted Mansion are set up in the database by themselves, also on a new installation and after an update of the program, whether or not the Workshop is on. You play meanwhile, and there is nothing to press. If the log says that one of them
was not put in, all games are played all the same, and the next start tries again.

Is that the number of games you have? Then it went well. `/api/health` has a part named `database` from then on.

### When it is not possible

Until the last step nothing about your games is changed. Whatever goes wrong, and also when the power goes, the server plays from the files as before. Its log says `THE GAMES STAY IN FILES`, with the step
and the reason, and the DM's screen shows a short notice that **OK** puts away. Players are told nothing.

| Reason | What to do |
|---|---|
| `STORAGE_FULL` | Make room. The log says how much is needed. It is tried again at the next start with enough room |
| `IMPORT_BLOCKED` | A saved game or another file cannot be read; the log names it. Put a good copy in its place, or move it out of the data folder, and start again |
| `RUNTIME_UNSUPPORTED` | The Node.js is too old: 22.22.3, 24.15.0, 26.0.0 or newer. The Docker image has the right one |
| `FILESYSTEM_UNSUPPORTED` | The data folder is on a network drive. A database needs a disk of the computer itself |
| `BACKUP_FAILED` | The backup could not be made or did not match; the log says why |
| `SOURCE_CHANGED` | Something else wrote into the data folder, for example a second server or a backup program that restores. Stop it, and start again |
| `SWITCH_INTERRUPTED` | The server was ended three times while it was at work, perhaps because it had too little memory. It is not tried again by this version; delete `database-switch/last-try.json` in the data folder to try once more |

The same is not tried again for nothing: only when the saved games or the version of the program are others, or there is more room. If the server is switched off in the middle, the next start begins again, or
ends what had been decided.

`THE SERVER DID NOT START` with `INSTALLATION_LOCKED` or a port that is in use means that another server is running on the same games. Stop that one. Nothing was changed.

### What is in the data folder afterwards

| Where | What |
|---|---|
| `db/` | The database. Never change or delete anything in it |
| `database-switch/backups/` | The backup from before: one set, as [the backup command](../backup-and-restore.md) makes it. It is on the same disk, so it does not replace a backup elsewhere |
| `database-switch/old-files/` | The files the games were in, unchanged. They are not read any more, and what is played now is not in them |
| `database-switch/found-<time>/` | Only when an older version or a second server has written beside the database. See below |
| `map-configs` | A small file in the place of a folder. It makes older versions stop. Do not delete it |

Once you have played some evenings and have a newer backup elsewhere, `backups` and `old-files` in `database-switch` may be deleted to make room, with the server stopped.

**From then on the database has the games.** If it cannot be opened one day, the server does not start and says why. It never goes on with the older files by itself, because what was played since would be missing.
Restore a [backup](../backup-and-restore.md#get-it-back).

**Older versions of the program** (0.5.0 to 1.0.0 were tried) do not start on this data folder: they end with `EEXIST: file already exists, mkdir '/data/map-configs'` and change nothing. That is meant so. Go back to files
first, with the newer version. If somebody has removed that file and an older version did play, the newer one finds it out at its next start: the games of the database go on, the other saves are
kept in `database-switch/found-<time>/`, and the DM is told.

### Going back to files

Change the line in `.env` to `DVTT_GAME_STORAGE=files` and `docker compose up -d`; without Docker, start with `GAME_STORAGE=files`. The server writes everything back as files, with all that was played since, and plays
from them. It needs room for the saved games once more, not for the pictures. When that is done the line may stay or go, and an older version of the program can be started again. `auto` changes over again at any time.

If it cannot be done, for example because the disk is full, the server says so and goes on with the database; it is tried again at the next start.

**Taking the line away is no way back.** The server goes on with the database then, and its log says so.

## By hand

This is for a **test installation** that is to stay as it is while the database gets a folder of its own. What the server does by itself differs in this: it works in the same folder, keeps the pictures in
their places instead of copying them, and makes its backup on the same disk.

The old data folder or volume is never changed. The database gets a new one, and until you delete the old one the way back is always there.

- Do the steps in order, and stop at the first one that does not end as described. Until step 6 nothing about your installation has changed.
- The server needs room for the games three times: the old ones, the backup, and the new folder, which holds each picture twice.
- You need Node.js 22.22.3, 24.15.0, 26.0.0 or newer, and a local disk. In Docker that is given, with the volume of `docker-compose.yml`.
- What the [Workshop](../workshop.md) installed, which versions each game uses, the rooms and region maps of the [map builder](../map-drafts.md), files that wait and
  invited creators move too, both ways, and so does [the builders' library](../builder-library.md). Keep the switches you had (`BUILDERS`, `WORKSHOP`, `WORKSHOP_STORE`, `WORKSHOP_CREATORS`, `MAP_BUILDER`) beside the new one.
- Never let two servers use one folder, and never delete anything in its `db` folder.
- The backup, the database and the exported files hold private chat and sign-in records.

The examples call the backup `diabolic-vtt-backup-20260102T183000Z`. Put the name that step 1 printed in its place.

## Without Docker

`./vtt-data` is your data folder, the one the server has as `DATA_DIR`. Run everything in the project folder, as the user who runs the server. In PowerShell,
set a value for the server with `$env:DATA_DIR = "./vtt-data-db"` on a line of its own before `node app/server.js`. It stays
set in that window: `Remove-Item Env:EXPERIMENTAL_DATABASE` takes the switch away again, or open a new window.

1. **Back up.** Stop the server, then:

   ```sh
   mkdir ../diabolic-backups
   node tools/installation_backup.js backup --data ./vtt-data --to ../diabolic-backups
   node tools/installation_backup.js drill --set ../diabolic-backups/diabolic-vtt-backup-20260102T183000Z
   ```

   The first ends with `DONE` and the name of the backup. The second opens every game of it on a temporary server.

2. **Dry run.** It reads the copy in the backup and writes nothing:

   ```sh
   node tools/import_saved_games.js --source ../diabolic-backups/diabolic-vtt-backup-20260102T183000Z/data --dry-run
   ```

   Look at the line `found`: is that the number of games you have? A line with `BLOCKS` names what has to be solved first; what the codes mean is
   [here](sqlite-foundation.md#copying-a-data-folder). A line with `note` does not stop you.

3. **Import** into a new folder. It is not in use yet:

   ```sh
   node tools/import_saved_games.js --source ../diabolic-backups/diabolic-vtt-backup-20260102T183000Z/data --target ./vtt-data-db
   ```

   The last line has to say `read back whole and the same as the files, not in use`.

4. **Verify.** Write the files again from the database and compare them with the copy. No line may begin with `FAIL`:

   ```sh
   node tools/import_saved_games.js --target ./vtt-data-db --export ./vtt-data-check --source ../diabolic-backups/diabolic-vtt-backup-20260102T183000Z/data
   ```

   After that `./vtt-data-check` may be deleted.

5. **Activate.** The same command as in step 3 with `--activate`. It finds the same files, copies nothing again and ends with `in use`:

   ```sh
   node tools/import_saved_games.js --source ../diabolic-backups/diabolic-vtt-backup-20260102T183000Z/data --target ./vtt-data-db --activate
   ```

6. **Start** with the switch and the new folder, and everything else as ever:

   ```sh
   EXPERIMENTAL_DATABASE=1 DATA_DIR=./vtt-data-db node app/server.js
   ```

7. **Check.** Open `http://localhost:3000/api/health` (your port): it begins with `"ok":true` and has a part named `database`. Open each game, look at a hero, a map with its picture and the
   chat, do something, start the server again and look whether it is still there. Then make a backup of the new folder, with the commands of step 1 and
   `--data ./vtt-data-db`; its drill starts the server with the switch by itself.

### Back to files

**Nothing was played since, or it may be lost:** start the server with the old folder and without the switch. That is all.

```sh
DATA_DIR=./vtt-data node app/server.js
```

**What was played since is to be kept:** stop the server, write the games as files into a new folder, and start on that:

```sh
node tools/import_saved_games.js --target ./vtt-data-db --export ./vtt-data-files
DATA_DIR=./vtt-data-files node app/server.js
```

Do not start a server without the switch on `./vtt-data-db`. It says that it did not start, and why, and changes nothing.

## With Docker

Run these in the project folder, in PowerShell or a shell, for the installation of [Getting started](../getting-started.md). All steps use the image you have; make sure
it is of the same version as the project folder: `docker compose build`.

1. **Back up.** Stop the tabletop and copy everything ([more about it](../backup-and-restore.md)):

   ```
   docker compose down
   mkdir ../diabolic-backups
   docker compose run --rm --no-deps --name diabolic-vtt-backup -v "${PWD}:/repo:ro" -v "${PWD}/../diabolic-backups:/backups" diabolic-vtt node /repo/tools/installation_backup.js backup --data /data --to /backups
   docker compose run --rm --no-deps --name diabolic-vtt-backup -v "${PWD}:/repo:ro" -v "${PWD}/../diabolic-backups:/backups:ro" diabolic-vtt node /repo/tools/installation_backup.js drill --set /backups/diabolic-vtt-backup-20260102T183000Z
   ```

   If it says that nothing can be written in `/backups`, on Linux: `sudo chown 1000 ../diabolic-backups` (the tabletop runs as user 1000 in its container).
   Then go on with the third command.

2. **Dry run**, on the copy in the backup:

   ```
   docker compose run --rm --no-deps --name diabolic-vtt-import -v "${PWD}:/repo:ro" -v "${PWD}/../diabolic-backups:/backups:ro" diabolic-vtt node /repo/tools/import_saved_games.js --source /backups/diabolic-vtt-backup-20260102T183000Z/data --dry-run
   ```

3. **Choose a new volume.** Write this line into the file `.env` in the project folder (make the file if there is none, keep what else is in it, and note what an
   earlier line of this name said):

   ```
   DVTT_DATA_VOLUME=diabolic-vtt-database
   ```

   From now on `/data` is that new, empty volume. **Import** into it; it is not in use yet:

   ```
   docker compose run --rm --no-deps --name diabolic-vtt-import -v "${PWD}:/repo:ro" -v "${PWD}/../diabolic-backups:/backups:ro" diabolic-vtt node /repo/tools/import_saved_games.js --source /backups/diabolic-vtt-backup-20260102T183000Z/data --target /data
   ```

   If it is refused because `/data` is the server's own data folder, the volume is not new: the message names what is in it, and the tabletop was perhaps started
   on it. Stop the tabletop and choose another name.

   From here on Docker warns that the volume `diabolic-vtt-data` does not match and may be removed. Do **not** remove it: it is your way back.

4. **Verify.** No line may begin with `FAIL`. The files it writes are gone with the container:

   ```
   docker compose run --rm --no-deps --name diabolic-vtt-import -v "${PWD}:/repo:ro" -v "${PWD}/../diabolic-backups:/backups:ro" diabolic-vtt node /repo/tools/import_saved_games.js --target /data --export /tmp/check --source /backups/diabolic-vtt-backup-20260102T183000Z/data
   ```

5. **Activate**, and look for `in use` at the end:

   ```
   docker compose run --rm --no-deps --name diabolic-vtt-import -v "${PWD}:/repo:ro" -v "${PWD}/../diabolic-backups:/backups:ro" diabolic-vtt node /repo/tools/import_saved_games.js --source /backups/diabolic-vtt-backup-20260102T183000Z/data --target /data --activate
   ```

6. **Start.** Write a second line into `.env`, then start:

   ```
   EXPERIMENTAL_DATABASE=1
   ```

   ```
   docker compose up -d
   ```

7. **Check** as in step 7 above, at `http://localhost:30000/api/health`. If the page does not open, `docker compose logs diabolic-vtt` says why. Backups are made with
   the same command as before.

### Back to files with Docker

**Nothing was played since, or it may be lost:** `docker compose down`, take both lines out of `.env` (or put back what `DVTT_DATA_VOLUME` said before), `docker compose up -d`.

**What was played since is to be kept:** the games are written as files beside the backups, packed as a backup, and restored into a third volume.

1. Stop the tabletop and write the files:

   ```
   docker compose down
   docker compose run --rm --no-deps --name diabolic-vtt-import -v "${PWD}:/repo:ro" -v "${PWD}/../diabolic-backups:/backups" diabolic-vtt node /repo/tools/import_saved_games.js --target /data --export /backups/games-as-files
   docker compose run --rm --no-deps --name diabolic-vtt-backup -v "${PWD}:/repo:ro" -v "${PWD}/../diabolic-backups:/backups" diabolic-vtt node /repo/tools/installation_backup.js backup --data /backups/games-as-files --to /backups
   ```

   If there is a `games-as-files` already, from an earlier time, delete that folder first (on Linux with `sudo`), or write another name in both commands.

2. In `.env`, take out the line `EXPERIMENTAL_DATABASE=1` and choose a new volume: `DVTT_DATA_VOLUME=diabolic-vtt-files`.
3. Restore, with the name that the last command printed, and start:

   ```
   docker compose run --rm --no-deps --name diabolic-vtt-backup -v "${PWD}:/repo:ro" -v "${PWD}/../diabolic-backups:/backups:ro" diabolic-vtt node /repo/tools/installation_backup.js restore --set /backups/diabolic-vtt-backup-20260109T183000Z --to /data
   docker compose up -d
   ```

   When the games are there, `games-as-files` may be deleted. It holds private chat too.

If you only take out `EXPERIMENTAL_DATABASE=1`, the tabletop does not start: the games of that volume are in its database. Its log says so, and nothing is changed.

## When something goes wrong

| What you see | What to do |
|---|---|
| An import stopped halfway | Run the same command again. It begins anew and leaves nothing half done |
| `SOURCE_CHANGED` | A server still writes to the source. Use the copy in the backup |
| `IMPORT_BLOCKED`, or lines with `BLOCKS` | Solve it in the running installation, back up again and import that. Or stay with files |
| `COLLECTIONS_UNREADABLE` | The database in the source, with the installed homebrew, is damaged or belongs to a newer version. [Recovery](sqlite-foundation.md#recovery) |
| `THE SERVER DID NOT START` | The message has the ways to go on. `GAME_STORAGE=auto` goes on with this database too, and `GAME_STORAGE=files` writes the games back as files in the same folder |
| `INSTALLATION_LOCKED` | Another server or command uses the folder. Stop it; never delete the lock |
| "The game is paused" at the table | The server is finding out what was saved. If it stays, start the server again: what was answered is saved |
| "The server did not say whether your last action was saved" | Look at the game, and do it again only if it is not there |

A program version from before this page does not know the note in `db/games-in-database.json`. After the switch by hand nothing stops it: do not start an older version on such a folder. Use the way
back to files first, or start the server once with `GAME_STORAGE=auto`: from then on the folder has [the same guard](#what-is-in-the-data-folder-afterwards) as one that the server moved by itself.
