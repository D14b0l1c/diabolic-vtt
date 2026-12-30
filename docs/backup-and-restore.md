# Back up everything, and get it back

One command copies the whole installation: every saved game with its maps, pictures and room setups, the saved heroes, the campaigns you made, the sign-in records and the database if there is one. Another puts it back.

This is not the **Saved-game backups** block on the DM's screen. That one keeps earlier moments of *one* game, inside the same data volume, for a mistake during play. If the disk or the volume is lost, those are lost too.

- Make a backup before every update, and now and then in between.
- Copy the newest one to another disk or computer. A backup on the disk that fails is no backup.
- **A backup is private.** It holds your players' data, their private chat and the sign-in records. Do not send it to anybody or put it in a public place.

## With Docker

These are for the installation of [Getting started](getting-started.md), on Windows (in PowerShell), macOS and Linux. Run them in the project folder, the one with `docker-compose.yml`. If you run the ready-made image without the source, the commands are in [Back up, update and go back with the ready-made image](ready-made-backup.md).

### Make a backup

Once, make a folder for the backups, beside the project folder:

```
mkdir ../diabolic-backups
```

Then, each time:

```
docker compose run --rm --no-deps --name diabolic-vtt-backup -v "${PWD}:/repo:ro" -v "${PWD}/../diabolic-backups:/backups" diabolic-vtt node /repo/tools/installation_backup.js backup --data /data --to /backups
```

It ends with `DONE` and the name of the new backup, for example `diabolic-vtt-backup-20260102T183000Z`: a folder in `diabolic-backups`, already checked. The game may go on meanwhile; best is a moment when nobody plays.

To keep only the newest seven, add `--keep 7` at the end. It removes older complete backups that this command made of the same data folder, and nothing else. Without it nothing is ever removed. Give each installation a folder of its own.

If it says that nothing can be written there, on Linux: `sudo chown 1000 ../diabolic-backups` (the tabletop runs as user 1000 in its container).

### Try it out

A backup you have never tried is only a hope. This restores it into a temporary place, starts a second server on it that only the container itself can reach, opens every game and cleans up again. Your games are not touched. Put the name of your backup at the end:

```
docker compose run --rm --no-deps --name diabolic-vtt-backup -v "${PWD}:/repo:ro" -v "${PWD}/../diabolic-backups:/backups:ro" diabolic-vtt node /repo/tools/installation_backup.js drill --set /backups/diabolic-vtt-backup-20260102T183000Z
```

With `verify` in the place of `drill` it only checks that every file is still as it was backed up, that the database is whole and that every saved game can be read. Do that after copying a backup to another disk.

If your games live in the database (the experimental switch, [Switching to the database](engineering/switching-to-the-database.md)), all commands here are the same: `verify` reads the games from the database, `drill` starts its server with the switch on, and `restore` brings them back as they were. The restored folder needs the switch too: a server without it says so and does not start. Only if the server moved the games there by itself (`GAME_STORAGE=auto`) does it go on with the database without being told.

### Get it back

A backup is only ever restored into a **new, empty** volume. The old volume stays as it is, so you can go back to it.

1. Stop the tabletop: `docker compose down` (never with `-v`: that deletes the volume).
2. Choose a name for the new volume. In the project folder, put this line into the file named `.env` (make the file if there is none; keep what else is in it):

   ```
   DVTT_DATA_VOLUME=diabolic-vtt-restored
   ```

3. Restore, with the name of your backup:

   ```
   docker compose run --rm --no-deps --name diabolic-vtt-backup -v "${PWD}:/repo:ro" -v "${PWD}/../diabolic-backups:/backups:ro" diabolic-vtt node /repo/tools/installation_backup.js restore --set /backups/diabolic-vtt-backup-20260102T183000Z --to /data
   ```

4. Start it: `docker compose up -d`, and open the games.

Keep the line in `.env`: it says which volume is used from now on. Docker may mention that the old volume does not match any more and is left untouched; that is meant so. To go back to the old volume, stop the tabletop, take the line out and start it again.

On a new computer, first do steps 1 and 2 of [Getting started](getting-started.md), copy the backup into `diabolic-backups` beside the project folder, then do steps 2 to 4 here. Use the version of Diabolic VTT that made the backup, or a newer one; `verify` says which it was.

### The backup from before the database

A server that moved its games into the database by itself (`DVTT_GAME_STORAGE=auto`, [how](engineering/switching-to-the-database.md#the-server-does-it-by-itself)) made a backup first. It is in the volume, in `database-switch/backups`, and has the games as they were at that moment, in files. To play what was
played since, do not use it: `DVTT_GAME_STORAGE=files` brings the games back with everything. To return to that moment, stop the tabletop, choose a new volume as in step 2 above, take `DVTT_GAME_STORAGE` out of `.env`, and:

```
docker compose run --rm --no-deps -v diabolic-vtt-data:/old:ro diabolic-vtt sh -c "node storage/installation-backup.js restore --set /old/database-switch/backups/* --to /data"
docker compose up -d
```

It lies on the same disk as the games and is not in the backups you make with the command above, so it does not replace them.

## Without Docker

`--data` is the folder you give the server as `DATA_DIR`. Run the command as the same user as the server.

```
node tools/installation_backup.js backup --data ./vtt-data --to ../diabolic-backups --keep 7
node tools/installation_backup.js drill --set ../diabolic-backups/diabolic-vtt-backup-20260102T183000Z
node tools/installation_backup.js restore --set ../diabolic-backups/diabolic-vtt-backup-20260102T183000Z --to ./vtt-data-restored
```

Then start the server as always, with `DATA_DIR` set to the restored folder.

## What is in it, and what is not

A backup is a folder with `data/`, which is the data folder again, and `manifest.json`, the list of its files with their sizes and checksums. The list is written last: a folder without it was never finished, and is refused.

- **Everything in the data folder** is copied, also files this version does not know; those are named at the end.
- **Left out** is the server's own backup from before the database, if there is one, and otherwise only what a stopped write, upload, import or delete left behind, which the program never reads again (such as `*.tmp`), and the lock of a running database. What was left out is named too.
- **Not in the data folder, so not in the backup:** your `.env` file with its passphrase, rulebook PDFs, campaigns you mount from a folder of your own, models of the local AI, and the program itself. Keep a copy of `.env` and of your own campaign folders yourself.

**While the server runs,** all files of a backup are as they were at one same moment. The command looks at every file before and after copying, copies again what changed, and stops with an error if the folder does not come to rest. The database is copied by SQLite's own backup. What the server had not saved yet, about the last second of play, is not in it.

If it stops with an error it leaves no backup, and says why. Two reasons you may meet: a **link** in the data folder that leads elsewhere (put the real files there), and a **damaged database** (stop the server and copy the whole volume or folder by hand before you try anything else). A saved game that is already damaged does not stop it: it is copied as it is, and named.
