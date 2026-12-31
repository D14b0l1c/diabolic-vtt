# Upgrade guide

How to move a running Diabolic VTT server from one release to the next without losing the game. Each release that needs more than the general steps adds a section below, newest first. [CHANGELOG.md](../CHANGELOG.md) lists what changed; [versioning.md](versioning.md) explains the numbers.

## General steps

1. **Check what is running.** Open `http://<host>:<port>/api/version`. It names the application version, the build (commit) and the HTTP API version.
2. **Read the notes.** Read every `CHANGELOG.md` section between the running version and the new one, and every section of this guide for those versions.
3. **Back up everything** with one command, and try the backup out: [Back up everything, and get it back](backup-and-restore.md). A release that does not have `tools/installation_backup.js` yet uses the one of the new release: fetch it (the two `git` commands of step 4), make the backup, and only then rebuild. Never upgrade during a session.
4. **Update and rebuild.** Fetch the release (`git fetch --tags` and `git switch --detach vX.Y.Z`), then `docker compose up -d --build`.
5. **Check it.** `/api/health` answers `"ok":true`, `/api/version` names the new version, and the DM and a player can join and see the saved game.
6. **If it goes wrong,** switch back to the previous tag, rebuild, and [restore the backup](backup-and-restore.md#get-it-back) from step 3 into a new volume.

Saved games, room setups and campaign content stay in the data volume and the campaign folder; an upgrade rebuilds only the application image.

## Compatibility promises

- Within a major version, a newer release loads every saved game an older one wrote.
- HTTP API v1 routes keep their names and meanings for as long as v1 is served. New fields may be added to answers; clients ignore fields they do not know.
- While the application is below 1.0.0, a minor release may change behaviour; such changes are listed under "Changed" or "Removed" in the changelog and, when an action is needed, in this guide.

## 1.0.0 to the next release

Nothing has to be done, and nothing changes on its own: games stay in files. New is the setting `DVTT_GAME_STORAGE=auto` in `.env`, with which the server moves its games into a database by itself at its next start, after a backup: [Switching to the database](engineering/switching-to-the-database.md). It is still experimental.

If you have used it and want to return to 1.0.0 or an older version: first `DVTT_GAME_STORAGE=files` and `docker compose up -d` with the newer version, wait until the table opens, then switch back as in the general steps. An older version started without that stops with `EEXIST ... map-configs` and changes nothing.

## Node 22 to Node 26 LTS (image base, 0.5.0)

The image moves from `node:22-alpine` to Node 26 LTS, pinned exactly, by version and digest, in the `FROM` line of `app/Dockerfile`. Nothing else changes: the app still has no npm dependencies, and running from source still works on Node 22, 24 or 26 (`engines` in `app/package.json`; CI requires all three).

What stays the same:

- **Saved games, campaigns and uploads.** They are JSON files and plain files in the data volume and the campaign folder (with the games [in the database](engineering/switching-to-the-database.md), the saved games are in `db/` instead); nothing in them depends on the Node version. The data volume, the read-only campaign mount and `/books` are mounted exactly as before.
- **Protected mode.** Join codes (scrypt hashes) and sessions (SHA-256 of the token) are kept in `auth.json` in the data volume, and Node 26 computes both the same way, so existing codes and unexpired sessions keep working.
- **Event streams and the health check.** The server-sent event stream and `GET /api/health` are unchanged; the container health check still calls `/api/health`.

### Upgrade

1. Follow the general steps above to the backup (step 3), between sessions.
2. **Keep the previous image for rollback.** Rebuilding reuses the image name `diabolic-vtt:<version>`, so tag the image the container runs now before rebuilding:

   ```sh
   docker image tag "$(docker inspect -f '{{.Image}}' diabolic-vtt)" diabolic-vtt:pre-node26
   ```

   Use your own container name if it is not `diabolic-vtt`. Also keep the backup from step 3.
3. Rebuild and start: `docker compose up -d --build`.
4. Check it: `/api/health` answers `"ok":true`; `/api/version` names the expected version and build; `docker exec diabolic-vtt node --version` prints the version in the `FROM` line of `app/Dockerfile` (now `v26.15.1`); the saved game, maps and uploaded pictures load; in protected mode the DM and a player can sign in with their existing codes; and a change made on one screen (a token move or a dice roll) appears on another without reloading (the event stream).
5. Keep `diabolic-vtt:pre-node26` and the backup until the new image has run at least one full session. Then remove the old image with `docker image rm diabolic-vtt:pre-node26`.

### Rollback

Rolling back switches the container back to the kept image with the same data volume; no data needs converting, as long as the release did not also change the saved-game format (see the changelog).

1. Stop the game: `docker compose stop`.
2. Point the image name back at the kept image: `docker image tag diabolic-vtt:pre-node26 diabolic-vtt:<version>` (the `image:` name in `docker-compose.yml`).
3. Start it without rebuilding: `docker compose up -d --no-build --force-recreate`.
4. Check `/api/health` and the saved game as in step 4 above. If the saved game is wrong, restore the backup.

Later Node 26 patch and security updates come as weekly automated update pull requests that change the pinned tag and digest; a move to a new Node major line is never proposed automatically and gets its own section here.

## 0.7.0 to 1.0.0

Diabolic VTT 1.0.0 is the first stable release. It runs the same way as 0.7.0: one container, `diabolic-vtt`, on port **30000**, with the data volume `diabolic-vtt-data`. Saved games, campaigns in the library and backups from 0.7.0 open as they are, with nothing moved. What changes for a running server:

- **API v1:** every `/api` answer carries `API-Version: 1`, and `/api/v1/...` names the same routes. Every refusal is now `{"error":{"code","message"}}`; a script that read a refusal as plain text reads `error.message` instead. The page itself reads both. See [versioning](versioning.md) and the [API](api.md).
- **Protected mode:** with a DM passphrase set, the DM's signed-in session is the DM of every game, and no DM key is handed to the browser. A game started this way and later opened in trusted mode needs the passphrase.
- **What the DM sees:** Play, Build and Combat modes; a click on a door or a light opens its card (Shift+click and Enter on a door still act at once); "Won when" in a fight's steps.
- **What players see:** the room's player line at the top of My hero, and the height of the ground under their own hero on maps with heights.
- **Heights:** rooms can carry heights, ramps, wall heights and levels. A map without them plays exactly as before.

### Upgrade to 1.0.0

1. Between sessions, open `/api/version` and note the version and build that run now.
2. Fetch the release and rebuild: `git fetch --tags`, `git switch --detach v1.0.0`, then `docker compose up -d --build`.
3. Check it: `/api/health` answers `"ok":true`, `/api/version` names 1.0.0 and `"api":"1"`, and the Start list on port 30000 shows the campaigns.

### Rolling back to 0.7.0

Stop it with `docker compose down`, switch back to `v0.7.0` and run `docker compose up -d --build`. 0.7.0 opens the games 1.0.0 saved; fields it does not know, such as a flying height, are kept and ignored.

## 0.6.0 to 0.7.0

Diabolic VTT 0.7.0 runs as **one container on one address**. What changes for a running server:

- **One way to run it:** `docker compose up -d --build` starts a single service, `diabolic-vtt`, on port **30000**, with one data volume, `diabolic-vtt-data`. The Compose profiles `halloween` and `winter` and the ports 30001 and 30002 are gone: use no profile at all. The only profile left is the optional `local-ai`.
- **Every campaign in one list:** Halloween Haunted Mansion, Winter Wonderland, the Starter Campaign and every campaign made in the Campaign Creator are chosen under **Start** on the DM dashboard. Each game keeps its own saves and its own copy of its campaign.
- **Saved games start empty:** the 0.6.0 containers (`diabolic-halloween` and `diabolic-winter`) each had their own separate saved games, in the volumes `diabolic-halloween-data` and `diabolic-winter-data`. 0.7.0 does **not** import them: the new installation starts on its own volume and shows no saved games until you start one. Those old volumes are left as they are; nothing here deletes them.
- **Bookmarks and links:** an address or a join link that named port 30001 or 30002 must name port 30000 now. A custom Compose service you added yourself keeps working as it was.
- **Passphrase:** to ask for a DM passphrase, put `DVTT_PASSPHRASE=<8 or more characters>` in a `.env` file next to `docker-compose.yml` (see the [security model](security-model.md)).

### Upgrade to 0.7.0

1. Between sessions, open `/api/version` and note the version and build that run now.
2. Fetch the release and rebuild: `git fetch --tags`, `git switch --detach v0.7.0`, then `docker compose up -d --build`.
3. Check it: `/api/health` answers `"ok":true`, `/api/version` names 0.7.0, and the Start list on port 30000 shows the campaigns.

### Rolling back to 0.6.0

0.7.0 does not change any 0.6.0 container or volume. Stop it with `docker compose down`, switch back to `v0.6.0` and start the old profile as 0.6.0's own guide says.

## 0.5.0 to 0.6.0

Follow the general steps above. What 0.6.0 changes for a running server:

- **Saved games:** no action needed. A game saved by 0.5.0 loads as it was saved: `app/tests/upgrade-compatibility.test.js` loads a Halloween night written by the 0.5.0 release (rooms, the tracker, held candy, the Essence ledger, the rooms revealed to players), plays on and checks nothing is lost. What 0.6.0 adds to a saved game belongs to its new features (area event statuses, found books, a creature's form, level, pools and temporary hit points).
- **The Halloween game:** same profile, container (`diabolic-halloween`), port (30001) and data volume (`diabolic-halloween-data`). The image name follows the version: `diabolic-vtt:0.6.0`; the `diabolic-vtt:0.5.0` image stays on the machine for a rollback.
- **Winter Wonderland:** new, and optional. `docker compose --profile winter up -d --build` starts a second container (`diabolic-winter`) on port 30002 with its own data volume (`diabolic-winter-data`), from the same image. It never reads or writes the Halloween volume, and nothing changes for a host who does not start it. Allow port 30002 through the firewall if players cannot connect.
- **What players are sent:** a campaign pack with a `campaign.json` and no door table (Winter Wonderland) now shows a player only the maps the table has reached, and a monster token's statistics stay with the DM. The Halloween pack has no `campaign.json` and plays as before.
- **A custom service on port 30002:** a Compose service you added yourself on that port collides with the new `winter` service; move yours to another port.

### Upgrade to 0.6.0

1. Between sessions, open `/api/version` and note the version and build that run now.
2. Make a backup: in the DM screen make a saved-game backup and download it, or stop the game and copy the data volume as in [0.4.0 to 0.5.0](#upgrade-1), step 2.
3. Note the image the container runs now, for rollback: `docker inspect -f '{{.Config.Image}} {{.Image}}' diabolic-halloween`. From the 0.5.0 release it is `diabolic-vtt:0.5.0` and stays on the machine. A server built from `main` after the release also names its image `diabolic-vtt:0.5.0`: tag it first so the rollback finds exactly what ran, `docker image tag "$(docker inspect -f '{{.Image}}' diabolic-vtt)" diabolic-vtt:rollback-0.5.0`.
4. Fetch the release and rebuild: `git fetch --tags`, `git switch --detach v0.6.0`, then `docker compose --profile halloween up -d --build`.
5. Check it: `/api/health` answers `"ok":true`; `/api/version` reports `0.6.0` and the release commit as `build` (when built with `DVTT_GIT_COMMIT`); the saved game, maps and uploaded pictures load; the DM and a player can join; and a token move on one screen shows on another without reloading.
6. Optional: start Winter Wonderland with `docker compose --profile winter up -d --build` and open port 30002.
7. Keep the old image and the backup until 0.6.0 has run at least one full session.

### Rollback to 0.5.0

The data volumes are never removed by an upgrade or a rollback; never use `docker compose down -v`, which deletes them.

1. Stop the game: `docker compose --profile halloween stop` (and `--profile winter stop` if it was started; its volume stays for the next upgrade).
2. Go back to the release that was running: `git switch --detach v0.5.0`. Its Compose file names `diabolic-vtt:0.5.0`, which is still on the machine. For an image tagged away in step 3 of the upgrade, point the name at it: `docker image tag diabolic-vtt:rollback-0.5.0 diabolic-vtt:0.5.0`.
3. Start the old image without rebuilding, on the same data volume: `docker compose --profile halloween up -d --no-build --force-recreate`.
4. Check `/api/health`, `/api/version` and the saved game. An older build is not promised to read a game that 0.6.0 has saved since the upgrade: if anything is missing or wrong, restore the backup from step 2 of the upgrade. A Winter Wonderland game cannot be played on 0.5.0, whose Compose file has no `winter` profile.

## 0.4.0 to 0.5.0

Follow the general steps above. What 0.5.0 changes for a running server:

- **Saved games:** no action needed. Games saved by 0.4.0, and by `main` at any point since, load and are brought up to date when the server starts, when the DM restores a backup and when the DM dashboard switches to a game. See [Saved games from earlier versions](#saved-games-from-earlier-versions) below.
- **Image base:** the image runs on Node 26 LTS; see [Node 22 to Node 26 LTS](#node-22-to-node-26-lts-image-base-050) above. Nothing in the data volume depends on it.
- **Version report:** `/api/version` reports the version from `app/package.json` and adds a `build` field. A server run from source reports `0.5.0` (or `0.5.0-dev` on `main`) instead of `dev`.
- **Image name:** the Compose file names the image `diabolic-vtt:<version>`. A server built from `main` before the release runs `diabolic-vtt:0.5.0-dev`; the release builds a new image, `diabolic-vtt:0.5.0`, and leaves the `0.5.0-dev` image in place. The container name (`diabolic-halloween`) and the data volume (`diabolic-halloween-data`, named in the Compose file) stay the same, so the rebuilt container finds the same game.
- **Optional:** set a DM passphrase, or use protected mode, if the server can be reached by anyone outside the table (see [networking.md](networking.md)).

### Upgrade

1. Between sessions, open `/api/version` and note the version and build that run now.
2. Make a backup: in the DM screen make a saved-game backup and download it, or stop the game (`docker compose --profile halloween stop`) and copy the data volume:

   ```sh
   docker run --rm -v diabolic-halloween-data:/data:ro -v "$PWD":/backup alpine tar czf /backup/diabolic-halloween-data.tgz -C /data .
   ```

3. Note the image the container runs now, for rollback: `docker inspect -f '{{.Config.Image}} {{.Image}}' diabolic-halloween`. Coming from `main`, it is `diabolic-vtt:0.5.0-dev` and stays on the machine. Coming from a 0.4.0 image, or any image whose name the new build reuses, tag it first so the rebuild cannot take its name: `docker image tag "$(docker inspect -f '{{.Image}}' diabolic-vtt)" diabolic-vtt:rollback-0.4.0`.
4. Fetch the release and rebuild: `git fetch --tags`, `git switch --detach v0.5.0`, then `docker compose --profile halloween up -d --build`.
5. Check it: `/api/health` answers `"ok":true`; `/api/version` reports `0.5.0` and the release commit as `build` (when built with `DVTT_GIT_COMMIT`); the saved game, maps and uploaded pictures load; the DM and a player can join; and a token move on one screen shows on another without reloading.
6. Keep the old image and the backup until 0.5.0 has run at least one full session.

### Rollback

The data volume is never removed by an upgrade or a rollback; never use `docker compose down -v`, which deletes it.

1. Stop the game: `docker compose --profile halloween stop`.
2. Go back to the commit that was running (from step 1 of the upgrade), for example `git switch --detach <that commit>`. Its Compose file names the earlier image (`diabolic-vtt:0.5.0-dev`), which is still on the machine. For a tagged-away image, point the name that Compose file uses at it instead: `docker image tag diabolic-vtt:rollback-0.4.0 diabolic-vtt:<that version>`.
3. Start the old image without rebuilding, on the same data volume: `docker compose --profile halloween up -d --no-build --force-recreate`.
4. Check `/api/health`, `/api/version` (the earlier version and build) and the saved game. An older build is not promised to read a game that 0.5.0 has saved since the upgrade: if anything is missing or wrong, restore the backup from step 2 (the game returns to that moment): in the DM screen restore the downloaded backup, or with the game stopped put the copied volume back:

   ```sh
   docker run --rm -v diabolic-halloween-data:/data -v "$PWD":/backup alpine sh -c "rm -rf /data/* && tar xzf /backup/diabolic-halloween-data.tgz -C /data"
   ```

5. When 0.5.0 is wanted again, switch back to `v0.5.0` and run `docker compose --profile halloween up -d --no-build --force-recreate`: its image is still on the machine.

## Saved games from earlier versions

A saved game (`state.json`, a backup, an imported file) is taken through the same steps whatever wrote it. These are the changes since 0.4.0 that a saved game needs, and what the server does about each. Nothing is asked of the DM; what was changed is printed on the server console at start, and the answer of a backup import or restore lists it as `warnings`.

- **The Halloween lairs carry their Devil's Die door numbers.** The lair notes and maps were renamed so that door 2 is `02 Vampire Lair` (before: `01 Vampire Lair`), and so on for all twenty lairs; the door table itself is unchanged. A game saved before keeps the old names and addresses. Each one, wherever it is in the game, becomes the lair's name or address now: the room the party is in, tokens, hero rooms, initiative trackers, story progress, grids and grid styles, lair visits and repeat-visit twists, counterplay ticks, the Journal's rooms, the Devil's Die doors rolled and the groups sent, rooms fought in, pins, sketches, hand-made areas, vision switches, room lights, doors, exit seals, exploration, the clocks of active effects and the rooms revealed to players. A room is matched by its title (the name without its number) to the one campaign room with that title; chat lines keep their words. The DM's own room setups saved for a renamed lair (`map-configs/` in the game's data folder) move to the lair's new address. Without this, a game saved before the renaming lost its lair rooms, their trackers, visits and setups, and the players' screens hid the lairs the heroes were in.
- **Candy is held until used.** Candy in a game saved before was applied when it was rolled; it loads as used candy: each Treat eaten by the hero who rolled it, each Trick crushed before the first encounter (on every monster, as it was), a Treat lost at a death stays lost. Nothing is in an inventory and nothing can be used twice.
- **The Essence ledger, the Fifth Toll and the dawn countdown.** A 0.4.0 game's bottled Essences (the tracker's list) become one bottle each that no hero carries yet. The ledger, the summoning types, the countdown's completed rounds and the signals already told carry over unchanged and keep counting.
- **Rooms revealed to players.** A game saved before players were shown only the lairs the game had revealed has no such list. It is made on the first view: the party's room, every hero's room, every room in the Journal, the doors the Devil's Die rolled and the lairs a group was sent to. A lair nobody has been near stays hidden from the players.

Good to know:

- `state.json` itself is rewritten the next time the game is saved (any move, roll or chat line). Until then the server repeats the changes at every start, the same way each time.
- A game in the DM dashboard keeps its own pinned copy of the campaign. A game pinned to a copy with the old lair names keeps them, and nothing is renamed; once it is moved to a copy with the new names, it is renamed as above.
- A DM's map drawing kept as a local draft in the browser (not yet saved to the game) under an old lair address is not moved. Save drafts before upgrading.
- `app/tests/upgrade-compatibility.test.js` loads saved games written by the server of each of these versions (`app/tests/fixtures/saves/`) and checks that nothing in them is lost.
