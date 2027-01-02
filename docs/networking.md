# Diabolic VTT — Offline and online deployment

Diabolic VTT supports self-hosted tabletop campaigns for local, geographically distributed, or hybrid groups. Run the campaign offline on a local area network (LAN), or online over a private overlay network (a mesh VPN such as Tailscale or ZeroTier). Players use a browser; remote participants also need the chosen overlay client unless their network already provides access.

## Start the tabletop

With Docker and Docker Compose installed, from the repository root:

```sh
docker compose up -d --build
docker compose ps
```

The Compose file maps host TCP port 30000 to container port 3000. Open http://localhost:30000 on the host. Before a session, http://localhost:30000/api/health should answer `"ok":true` (503 means the game cannot be saved); `docker compose ps` shows the container as healthy from the same check. http://localhost:30000/api/version names the running build. Initial setup and image builds may require internet access; once built, local play does not require internet.

### Without a port number (optional)

To open the game as `http://localhost` and `http://<host address>`, with no `:30000` on the end, start it with the extra file `docker-compose.port-80.yml`: `docker compose -f docker-compose.yml -f docker-compose.port-80.yml up -d --build`. It also publishes the tabletop on host TCP port 80, the standard web port; the address with `:30000` keeps working. Use it only when nothing else on the host listens on port 80 (another web server does), otherwise the container does not start. Everything this page says about port 30000 (firewall, overlay access rules, trusted networks only) applies to port 80 as well.

## Saved-game backups

The DM's **Party** tab has a **Saved-game backups** block: **Back up now** before a session, **Restore** after a mistake, **Download** a backup or **Import a saved game** file (10 MB at most; it is checked and kept as a backup, and played only once restored). A restore first backs up the game being played, then every screen is sent the restored game. Backups live in the data volume: `backups/game-*.json` (newest 20), `backups/before-restore-*.json` (newest 10) and the campaign reset's own `state-before-reset-*.json` (newest 10). The same is available to a connected DM screen at `/api/v1/game/backups` (see [api.md](api.md)).

These hold one game each and are in the same volume as the game. For all games, heroes, pictures and campaigns, kept outside the volume, see [Back up everything, and get it back](backup-and-restore.md).

## Offline: local LAN or home lab

Find the host's LAN IP (Linux: `ip -br address`; Windows: `ipconfig`; macOS: network settings). Share a URL such as `http://192.168.1.50:30000` (substitute the actual host address) with players on the same trusted network. No overlay client is required. Check that guest Wi-Fi isolation and firewall settings do not block communication.

## Online: geographically distributed or hybrid play

Host the same Docker instance at home or in a lab. Local participants can continue using its LAN address; remote participants connect through a private overlay. Normally no public router port forwarding is required.

### Set up a private overlay network

Any private overlay network (a mesh VPN that gives each device a private address) works; the tabletop needs no changes for it. The steps are the same in outline whichever one you choose; exact steps for Tailscale and ZeroTier follow the outline.

1. Create the private network in the overlay's admin page, or use your existing one. If it asks for an address range, choose one that does not overlap your local networks.
2. Install the overlay's client on the host and on each remote player's device, and sign in or join the network.
3. Admit each player individually: share the host with them, invite them with their own identity, or authorize each known device. Avoid one shared login for everybody.
4. Restrict access with the overlay's access rules and the host firewall, so remote devices reach only the host's TCP port 30000; review any existing broad rules too.
5. Find the host's overlay address in the admin page or the client, then players open `http://<HOST_OVERLAY_IP>:30000` in their browser.

### Tailscale

1. Install [Tailscale](https://tailscale.com/download) on the host and remote devices. On Linux follow the official instructions and authenticate with `sudo tailscale up`.
2. Find the host overlay address with `tailscale ip -4`.
3. In the [admin console](https://login.tailscale.com/admin/machines), share the host with specific players using machine sharing or invite them to a dedicated tailnet. Each player accepts the invitation with their own identity.
4. Configure grants/ACLs to restrict access to the host's TCP port 30000; review existing broad grants too.
5. Players open `http://<HOST_TAILSCALE_IP>:30000` in their browser.

Official documentation: [Quickstart](https://tailscale.com/docs/how-to/quickstart), [Installation](https://tailscale.com/docs/install), [Linux installation](https://tailscale.com/docs/install/linux), [Device sharing](https://tailscale.com/docs/features/sharing), [Access control grants](https://tailscale.com/docs/features/access-control/grants), and [Connecting to devices](https://tailscale.com/docs/how-to/connect-to-devices).

### ZeroTier

1. Create a private network in [ZeroTier Central](https://central.zerotier.com/) and copy its network ID. Choose a managed address range that does not overlap local networks.
2. Install [ZeroTier](https://www.zerotier.com/download/) on the host and remote devices.
3. Join the network from each device; on Linux use `sudo zerotier-cli join <NETWORK_ID>`.
4. Authorize each known device individually in Central. Obtain the host's managed IP in Central or with `sudo zerotier-cli listnetworks`.
5. Players open `http://<HOST_ZEROTIER_IP>:30000`. Restrict access using flow rules and host firewall policy.

Official documentation: [Quickstart](https://docs.zerotier.com/quickstart/), [Network administration and device authorization](https://docs.zerotier.com/networks/), [CLI reference](https://docs.zerotier.com/cli/), and [Documentation home](https://docs.zerotier.com/).

## Security and troubleshooting

The server runs in one of two modes (see [the security model](security-model.md)). **Trusted-table mode** is the default and is described in the next two paragraphs. **Protected mode** (`AUTH_MODE=protected` with a `DM_PASSPHRASE` of 8 characters or more) makes everybody sign in: the DM with the passphrase, each player with their name and a join code the DM makes in the game. Every request, the event stream included, is then checked on the server, and a player may change only their own heroes. Use protected mode whenever somebody you did not invite could reach the server; it does not encrypt traffic, so plain HTTP is for a trusted private network only: an untrusted deployment must be served over HTTPS with `AUTH_COOKIE_SECURE=1`. In protected mode players may fetch the campaign's pictures and player's guide only; notes, monster profiles and rulebooks are the DM's (`AUTH_PLAYER_BOOKS=1` opens the rulebooks to players).

In trusted-table mode the game has no player accounts. What the server enforces: DM actions (`POST /api/action`) and the DM's own routes are accepted only from a screen connected as the DM. Each screen sends the connection id it was given in the event stream's `hello` (header `x-connection`); the body's `role` and `who` are not trusted, and the name an action is taken under is the connection's. A request from an unknown or closed connection, or with none, counts as a player; a refused DM action is answered 403 `{"error":{"code":"DM_REQUIRED",...}}`. On a table without a `DM_PASSPHRASE` and without `ONE_CODE=1`, the DM routes for one release still accept the old `x-role`/`x-name` headers when no `x-connection` is sent (logged as deprecated); with a passphrase set they need the DM's connection or the passphrase (`x-dm-key`).

What is still the honor system in trusted-table mode: player names are whatever a screen joins under, and anyone who can reach the service may read campaign content, edit sheets or join as DM, unless the optional `DM_PASSPHRASE` environment variable is set. With it, a screen joins as the DM only with that passphrase (the page asks for it; programs send `x-dm-key` or `key=`); without it the screen is connected as a player. After 20 wrong passphrases from one address in 15 minutes that address is connected as a player until the window passes. The passphrase is never saved or sent to screens, but it crosses ordinary LAN HTTP unencrypted. Only invite trusted players. Overlay encryption protects remote network traffic; ordinary LAN HTTP is not encrypted.

The existing Compose port mapping publishes on host interfaces by default. Restrict TCP 30000 to trusted networks using appropriate Docker-aware firewall rules or bind to an intended host interface. Docker-published ports can bypass ordinary host firewall rules (for example `ufw`); see https://docs.docker.com/engine/network/packet-filtering-firewalls/. Do not expose the preview directly to the public internet or turn on an overlay feature that publishes the host to the public internet. Revoke departing players' network access.

If connections fail, check the container status, test localhost first, confirm the host IP and remote network membership, then inspect firewall and overlay rules. Online play requires internet connectivity. Local offline play and remote online play use the same campaign and persistent Docker volume. No application code changes are needed for these deployment options.
