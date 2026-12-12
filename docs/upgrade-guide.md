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

## Node 22 to Node 26 LTS (image base, 0.5.0)

The image moves from `node:22-alpine` to Node 26 LTS, pinned exactly: `node:26.15.0-alpine3.25@sha256:86e5f875d14818ce8131f24a3e8936c20694140045b8f03b645e60534852424e` in `app/Dockerfile`. Nothing else changes: the app still has no npm dependencies, and running from source still works on Node 22, 24 or 26 (`engines` in `app/package.json`; CI requires all three).

What stays the same:

- **Saved games, campaigns and uploads.** They are JSON files and plain files in the data volume and the campaign folder; nothing in them depends on the Node version. The data volume, the read-only campaign mount and `/books` are mounted exactly as before.
- **Protected mode.** Join codes (scrypt hashes) and sessions (SHA-256 of the token) are kept in `auth.json` in the data volume, and Node 26 computes both the same way, so existing codes and unexpired sessions keep working.
- **Event streams and the health check.** The server-sent event stream and `GET /api/health` are unchanged; the container health check still calls `/api/health`.

### Upgrade

1. Follow the general steps above to the backup (step 3), between sessions.
2. **Keep the previous image for rollback.** Rebuilding reuses the image name `diabolic-vtt:<version>`, so tag the image the container runs now before rebuilding:

   ```sh
   docker image tag "$(docker inspect -f '{{.Image}}' diabolic-halloween)" diabolic-vtt:pre-node26
   ```

   Use your own container name if it is not `diabolic-halloween`. Also keep the backup from step 3.
3. Rebuild and start: `docker compose --profile <game> up -d --build`.
4. Check it: `/api/health` answers `"ok":true`; `/api/version` names the expected version and build; `docker exec diabolic-halloween node --version` prints `v26.15.0`; the saved game, maps and uploaded pictures load; in protected mode the DM and a player can sign in with their existing codes; and a change made on one screen (a token move or a dice roll) appears on another without reloading (the event stream).
5. Keep `diabolic-vtt:pre-node26` and the backup until the new image has run at least one full session. Then remove the old image with `docker image rm diabolic-vtt:pre-node26`.

### Rollback

Rolling back switches the container back to the kept image with the same data volume; no data needs converting, as long as the release did not also change the saved-game format (see the changelog).

1. Stop the game: `docker compose --profile <game> stop`.
2. Point the image name back at the kept image: `docker image tag diabolic-vtt:pre-node26 diabolic-vtt:<version>` (the `image:` name in `docker-compose.yml`).
3. Start it without rebuilding: `docker compose --profile <game> up -d --no-build --force-recreate`.
4. Check `/api/health` and the saved game as in step 4 above. If the saved game is wrong, restore the backup.

Later Node 26 patch and security updates come as weekly automated update pull requests that change the pinned tag and digest; a move to a new Node major line is never proposed automatically and gets its own section here.

## 0.4.0 to 0.5.0

Draft; completed when 0.5.0 is released.

- No action needed for saved games: games saved by 0.4.0 load unchanged.
- `/api/version` reports the version from `app/package.json` and adds a `build` field. A server run from source reports `0.5.0` (or `0.5.0-dev` on `main`) instead of `dev`.
- The Compose file names the image `diabolic-vtt:<version>`. Old `diabolic-vtt:0.4.0` images can be removed with `docker image rm diabolic-vtt:0.4.0` once the new one runs.
- Optional: set a DM passphrase if the server can be reached by anyone outside the table (see [networking.md](networking.md)).
