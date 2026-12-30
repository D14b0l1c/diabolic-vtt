# Change campaigns with the installer

For a server that runs the ready-made image ([selected campaigns](selected-campaigns.md)). One command changes which campaigns it offers. It shows the plan and asks before it does anything, and it can go back. It needs Docker with Compose, and nothing else: the work is done by a program inside the application image.

**No release is published yet.** The release files are the ones a maintainer makes ([release downloads](release-downloads.md)).

## Before you start

You need two folders:

- **the tabletop's folder**, from the setup or the full download, with `compose.yaml`, `dvtt` and `dvtt.ps1`;
- **the release files**: `catalog-<version>.json` and the ZIPs of the campaigns you want, best with `SHA256SUMS`. The unpacked download with every campaign works too. Name the folder with `--from`, or call it `release` and put it beside `compose.yaml`. The full download has every campaign in it and needs no other files for its first setup.

Open a terminal in the tabletop's folder. On Linux and macOS a command starts with `sh dvtt`. On Windows it starts with `powershell -ExecutionPolicy Bypass -File .\dvtt.ps1`; what follows is the same.

```sh
sh dvtt setup --packs winter-wonderland --from "../release files" --plan
sh dvtt setup --packs winter-wonderland --from "../release files"
```

The first one only shows the plan. The first setup also makes `.env` from `.env.example` and starts the tabletop. To set a passphrase before that, make `.env` yourself, or add `--no-start`.

## Commands

| Command | What it does |
|---|---|
| `setup --full` | Offer every campaign of the release |
| `setup --packs <id>,<id>` | Offer exactly these. One you have and do not name is taken out |
| `setup --packs none` | Offer none |
| `setup` | Keep the campaigns you have, put a missing one back, and start the tabletop |
| `packs add <id>`, `packs disable <id>` | Offer one more, or stop offering one |
| `packs verify` | Name every file that is not as it was installed |
| `status` | What is installed, what `rollback` goes back to, and whether the tabletop runs |
| `update` | Change your campaigns to the ones of another release |
| `rollback` | Go back to the campaigns before the last change |

`--plan` only shows what would be done. `--yes` does not ask, for use in a script. Doing the same thing twice changes nothing the second time.

While campaigns change places the tabletop stops for a moment, if it was running. Afterwards it must be healthy and offer the campaigns in the plan. If it does not, the earlier campaigns are put back and it is started again.

## What it leaves alone

- **Your games.** The program never sees the data volume. A game already started has its own copy of its campaign, so it plays on when the campaign is taken out.
- **A campaign you changed.** When the folder is not as it was installed, a command that would replace it or take it out stops and names the files. Move the folder out of `packs/` to keep it, then run the command again.
- **Folders you put in `packs/` yourself.** They are listed, left where they are and still offered. So are the campaigns of the full download that you do not choose: move those out yourself. One that is exactly a campaign of the release is taken over when you ask for that campaign.

## Going back

The campaigns the last change took out are kept in `.dvtt/rollback`, and `rollback` puts them back, also without the release files. There is one step back, not a history: the next change replaces it. `status` says how much room it takes. After a rollback, go forward again with `packs add`, `packs disable` or `update`.

`rollback` is about campaigns only. It does not change the application image back, and it does not touch or restore saved games.

If the computer stops in the middle, run the same command again. It first undoes the interrupted change, or finishes it when only tidying up was left. `rollback` then undoes it and does no more. If the tabletop is still stopped after that, `docker compose up -d` starts it.

## Another release

Campaigns and application are changed together. The installer never changes the image and never backs up your games:

1. Run `update --plan` with the new release files. It shows the campaigns that change and the line for `.env`.
2. Make a backup and try it out, between sessions: [Back up, update and go back](ready-made-backup.md).
3. Set `DVTT_IMAGE` in `.env` to the new image.
4. Run `update --backup-made`. The option says that step 2 is done; without it a command that would start another image is refused.

If the new version does not start, the earlier campaigns come back but the image does not. Set `DVTT_IMAGE` back, and restore the backup if the new version had opened your games ([how](ready-made-backup.md#go-back-to-the-version-before)).

A campaign the new release no longer has stays as it is. New ones are named, not added.

## How far to trust it

- **The checksums find damage, not forgery.** They show that a file is complete and belongs to its catalog. They do not prove who made it: someone who can replace a ZIP can replace the catalog and the checksums beside it. Take release files only from a place you trust.
- The program runs in a container that is gone afterwards. It sees the tabletop's folder and, read only, the release files. It has no network, no port, no data volume, no rulebooks and no Docker. Only the script talks to Docker.
- After the image is there, nothing is downloaded: it works offline.

## What it keeps

All of it is beside `compose.yaml`:

| File | What it is |
|---|---|
| `install.lock.json` | The release and its catalog's checksum, the image, how many changes there were, and the chosen campaigns with their revision and the checksum of every file. No passphrase, name or game code |
| `.dvtt/rollback/` | The campaigns and the lock from before the last change |
| `.dvtt/staging/`, `.dvtt/journal.json` | Only during a change: the new campaigns, and which folders change places |
| `.dvtt/busy` | Only while an installer works. A second one is turned away |

Do not edit these. To stop using the installer, delete them and go on by hand: `packs/` stays as it is.

## When it stops

| It says | Do this |
|---|---|
| Another installer is at work | Wait for it. If there is none, delete `.dvtt/busy` |
| The installer may not write in the folder | Make the owner of the tabletop's folder the owner of `packs/` and `.dvtt/` too |
| Does not match the catalog | The file is damaged or from another release. Get it again |
| These files are of release X, and `.env` is version Y | [Another release](#another-release) |
| `Cannot find module '/app/installer/cli.js'` | The image in `.env` is older than the installer. Change the campaigns [by hand](selected-campaigns.md#change-the-campaigns) |

`packs/` and the folder it is in must be on one disk, and `packs` may not be a link. A comma in the path of either folder is not possible.

## For developers

`app/installer/` is the program: `source.js` reads the release files (a source that downloads would take its place), `plan.js` works out the plan, `store.js` does the file work and `cli.js` holds the steps the launchers call. It uses only Node built-ins and runs without Docker, on any folder:

```sh
node app/installer/cli.js preview --install <folder> --release <folder> --image <name> setup --full
```

`app/tests/installer.test.js` stops it at every change it makes to the disk. `app/tests/installer-launcher.test.js` runs both launchers with a stand-in for Docker, `dvtt.ps1` only where `pwsh` is installed.
