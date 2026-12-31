# Back up, update and go back with the ready-made image

For a tabletop that runs the ready-made image, set up from the setup or the full download ([selected campaigns](selected-campaigns.md)). No source code is needed: the backup program is inside the image. If you built the tabletop from the source, use [Back up everything](backup-and-restore.md); that page also says what a backup holds and what it leaves out.

- Make a backup before every update, and now and then in between.
- Copy the newest one to another disk or computer.
- **A backup is private.** It holds your players' data, their private chat and the sign-in records. Do not send it to anybody or put it in a public place.
- `.env` and the campaigns in `packs/` are not in it. Keep a copy of both yourself.

Run the commands in the folder with `compose.yaml`: on Windows in PowerShell, on macOS and Linux in a terminal. On Windows, PowerShell shows Docker's progress lines in red, as if they were errors; what counts is the line that begins with `DONE` or `FAIL`.

## Make a backup

Once, make a folder for the backups, beside the tabletop's folder:

```
mkdir ../diabolic-backups
```

Then, each time:

```
docker compose run --rm --no-deps --name diabolic-vtt-backup -v "${PWD}/../diabolic-backups:/backups" diabolic-vtt node storage/installation-backup.js backup --data /data --to /backups
```

It ends with `DONE` and the name of the new backup, for example `diabolic-vtt-backup-20260102T183000Z`: a folder in `diabolic-backups`, already checked. The game may go on meanwhile; best is a moment when nobody plays.

To keep only the newest seven, add `--keep 7` at the end. Without it nothing is ever removed. Give each tabletop a backup folder of its own.

If it says that nothing can be written there, on Linux: `sudo chown 1000 ../diabolic-backups` (the tabletop runs as user 1000 in its container).

## Try it out

This restores the backup into a temporary place, starts a second server on it that only the container itself can reach, opens every game and cleans up again. Your games are not touched. Put the name of your backup at the end:

```
docker compose run --rm --no-deps --name diabolic-vtt-backup -v "${PWD}/../diabolic-backups:/backups:ro" diabolic-vtt node storage/installation-backup.js drill --set /backups/diabolic-vtt-backup-20260102T183000Z
```

With `verify` in the place of `drill` it only checks the files. Do that after copying a backup to another disk.

## Get it back

A backup is only ever restored into a **new, empty** volume. The old volume stays as it is, so you can go back to it.

1. Stop the tabletop (never with `-v`: that deletes the volume):

   ```
   docker compose down
   ```

2. Choose a name for the new volume and put it into `.env`, in the place of the line `#DVTT_DATA_VOLUME=diabolic-vtt-data`:

   ```
   DVTT_DATA_VOLUME=diabolic-vtt-restored
   ```

3. Restore, with the name of your backup:

   ```
   docker compose run --rm --no-deps --name diabolic-vtt-backup -v "${PWD}/../diabolic-backups:/backups:ro" diabolic-vtt node storage/installation-backup.js restore --set /backups/diabolic-vtt-backup-20260102T183000Z --to /data
   ```

4. Start it, and open the games:

   ```
   docker compose up -d
   ```

Keep the line in `.env`: it says which volume is used from now on. Use the version of Diabolic VTT that made the backup, or a newer one; `verify` says which it was.

## Update

Between sessions:

1. Read what is new in the [changelog](../CHANGELOG.md) and the [upgrade guide](upgrade-guide.md).
2. Make a backup and try it out, as above.
3. Write down the line `DVTT_IMAGE=` of your `.env`. It is the way back.
4. Change the image and the campaigns together, as [The installer](installer.md#another-release) says.
5. Open the games. Keep the backup and the old line until you have played a whole session.

## Go back to the version before

1. `docker compose down`.
2. Put the old `DVTT_IMAGE=` line back into `.env`.
3. If the new version had opened your games, restore the backup from before the update into a new volume, as above. An older version may not be able to read games a newer one has saved.
4. `docker compose up -d`. This starts the old image, which Docker still has unless you removed it.
5. If the update changed campaigns, `sh dvtt rollback` (on Windows: `powershell -ExecutionPolicy Bypass -File .\dvtt.ps1 rollback`) puts the earlier ones back. If it changed none, leave this step out: `rollback` would undo your last change of campaigns before the update.

What was played on the new version is not in the backup from before it. It stays in the old volume.
