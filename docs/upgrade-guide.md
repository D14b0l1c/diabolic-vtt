# Upgrade guide

How to move a running Diabolic VTT server from one release to the next without losing the game. Each release that needs more than the general steps adds a section below, newest first. [CHANGELOG.md](../CHANGELOG.md) lists what changed; [versioning.md](versioning.md) explains the numbers.

## General steps

1. **Check what is running.** Open `http://<host>:<port>/api/version`. It names the application version, the build (commit) and the HTTP API version.
2. **Read the notes.** Read every `CHANGELOG.md` section between the running version and the new one, and every section of this guide for those versions.
3. **Back up the game.** In the DM screen, make a saved-game backup, or copy the data volume while the server is stopped. Never upgrade during a session.
4. **Update and rebuild.** Fetch the release (`git fetch --tags` and `git switch --detach vX.Y.Z`), then `docker compose --profile <game> up -d --build`.
5. **Check it.** `/api/health` answers `"ok":true`, `/api/version` names the new version, and the DM and a player can join and see the saved game.
6. **If it goes wrong,** switch back to the previous tag, rebuild, and restore the backup from step 3.

Saved games, room setups and campaign content stay in the data volume and the campaign folder; an upgrade rebuilds only the application image.

## Compatibility promises

- Within a major version, a newer release loads every saved game an older one wrote.
- HTTP API v1 routes keep their names and meanings for as long as v1 is served. New fields may be added to answers; clients ignore fields they do not know.
- While the application is below 1.0.0, a minor release may change behaviour; such changes are listed under "Changed" or "Removed" in the changelog and, when an action is needed, in this guide.

## 0.4.0 to 0.5.0

Draft; completed when 0.5.0 is released.

- No action needed for saved games: games saved by 0.4.0 load unchanged.
- `/api/version` reports the version from `app/package.json` and adds a `build` field. A server run from source reports `0.5.0` (or `0.5.0-dev` on `main`) instead of `dev`.
- The Compose file names the image `diabolic-vtt:<version>`. Old `diabolic-vtt:0.4.0` images can be removed with `docker image rm diabolic-vtt:0.4.0` once the new one runs.
- Optional: set a DM passphrase if the server can be reached by anyone outside the table (see [networking.md](networking.md)).
