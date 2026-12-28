# Switching to the database, and back

How a **test installation** changes from saving its games in files to playing from [the database](sqlite-foundation.md#playing-from-the-database), and how it goes
back. The switch is experimental and off by default. Do not do this with the only copy of games you care about.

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
| `THE SERVER DID NOT START` | The message has the two ways to go on |
| `INSTALLATION_LOCKED` | Another server or command uses the folder. Stop it; never delete the lock |
| "The game is paused" at the table | The server is finding out what was saved. If it stays, start the server again: what was answered is saved |
| "The server did not say whether your last action was saved" | Look at the game, and do it again only if it is not there |

A program version from before this page does not know the note in `db/games-in-database.json`. Do not start an older version on a folder with a database: use the way
back to files first.
