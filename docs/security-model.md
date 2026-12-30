# Security model: trusted-table mode and protected mode

Diabolic VTT runs in one of two modes, chosen when the server starts with the `AUTH_MODE` environment variable.

| Mode | `AUTH_MODE` | For | Who is who |
|---|---|---|---|
| **Trusted table** | unset, empty or `trusted` (the default) | a home game on a private network, everybody at the table known | the honor system: a screen joins under the name it types, as the DM or a player (`DM_PASSPHRASE`, when set, guards joining as the DM and the DM's own routes) |
| **Protected** | `protected` | any network where somebody you did not invite could reach the server | everybody signs in; every request is checked on the server |

Trusted-table mode is exactly how the game has always worked. Existing games, saves, links and screens are unchanged by
this feature; nothing new is written to the data folder. A game started from the [DM dashboard](dm-dashboard.md) adds two
checks of its own in trusted-table mode: a player joins with that game's join code, and the DM with that game's DM key (or
`DM_PASSPHRASE`). Turn protected mode on only when the game can be reached by
people who are not at the table.

## Turning protected mode on

Set, in the server's environment (for Docker, the `environment:` of the service in `docker-compose.yml`):

| Variable | Needed | What it does |
|---|---|---|
| `AUTH_MODE=protected` | yes | turns sign-in on |
| `DM_PASSPHRASE` | yes, 8 characters or more (16 or more recommended) | the DM signs in with it |
| `DM_NAME` | no (default `DM`) | the name the DM is signed in under |
| `AUTH_SESSION_IDLE_HOURS` | no (default 12) | a session nobody used for this long ends |
| `AUTH_SESSION_MAX_HOURS` | no (default 168, seven days) | no session lasts longer than this |
| `AUTH_COOKIE_SECURE=1` | when served over HTTPS | the session cookie is sent over HTTPS only |
| `AUTH_PLAYER_BOOKS=1` | no | players may open the mounted rulebooks (`/books/`); otherwise they are the DM's |
| `TRUST_PROXY=1` | behind a reverse proxy only | the failed sign-in limits use the proxy's `X-Forwarded-For` address |

The server refuses to start when `AUTH_MODE` is anything but `trusted` or `protected`, or when it is `protected` without a
DM passphrase of 8 characters or more. A mistyped setting never leaves a game open that was meant to be protected.

Then:

1. Restart the server. The join screen now asks for a join code (players) or the passphrase (the DM).
2. The DM signs in with the passphrase and opens **Sign-ins (players and join codes)** in the menu.
3. For each player: type their name and choose **Make a join code**. The code is shown once; give it to that player. Only
   its hash is kept.
4. Each player signs in with their name and their code. Their browser stays signed in (an HttpOnly cookie) until it signs
   out with **Leave**, the session expires, or the DM ends it.
5. Heroes belong to the player whose name is their owner. A hero made before protected mode was turned on keeps its owner
   name; a player signs in under that same name to keep playing it, or the DM hands the hero over on its sheet.

To go back to the trusted table, remove `AUTH_MODE` (or set it to `trusted`) and restart. The sign-in records stay in
`auth.json` in the data folder, unused, until protected mode is turned on again; delete the file to forget every code.

## Trust boundaries

| Boundary | Trusted table | Protected |
|---|---|---|
| Network | the private network (LAN or a private overlay network) is the boundary | the network is not trusted; the server is |
| Who is the DM | the screen that asks (or gives `DM_PASSPHRASE` when set); in a game started from the DM dashboard, the screen with that game's DM key or the passphrase. With `ONE_CODE=1` (off by default) also any screen with its join code, one browser at a time ([one code for everybody](dm-dashboard.md#one-code-for-everybody)) | the DM's signed-in session only, which is the DM of every game |
| Who a player is | the name the screen types; in a game started from the DM dashboard, only with that game's join code | the name of the signed-in session (the DM made their join code); no game join code is asked for |
| Hero ownership | the honor system: any player may change any hero | a player changes only their own heroes and their heroes' companions |
| The DM's NPC and monster sheets | the DM's: a player's sheet action on one answers 403 `DM_REQUIRED` (a hero's companion is a hero's) | the DM's: 403 `NOT_YOUR_CHARACTER` |
| Campaign files | the same rule as protected mode, file by file ([player information](#player-information)); the DM is the tab holding the DM's content key (told to the DM's screen only) | the same rule, file by file ([player information](#player-information)); the DM is the DM's session; the monster profiles: the DM only |
| Rulebooks (`/books/`) | anybody who can reach the server | the DM only, unless `AUTH_PLAYER_BOOKS=1` |
| Saved game, backups, room setups and the other map tools, local AI, the Campaign Creator | the DM's screen (connection); with `DM_PASSPHRASE` set, that or the passphrase (`x-dm-key`) and nothing else. A game with its own DM key asks the same: its DM's screen, that key (`x-game-key`) or the passphrase. Without either the old headers that only name the DM still count, for one release: that table trusts everybody | the DM's session |
| Rules catalog entries marked for the DM only | whoever asks as the DM; with `DM_PASSPHRASE` set or a DM key on the game, the DM's screen or that key (anybody else gets the players' list and counts) | the DM's session |
| DM dashboard: the campaign library, the builders and what is made with them, the list of games, Start, Create, Resume, Save to library | `DM_PASSPHRASE` when set, otherwise anybody; resuming a game or saving from it needs that game's DM key or the passphrase ([permissions](dm-dashboard.md#permissions)); the browser keeps each game's DM key | the DM's session (the dashboard routes are the DM's in the authorization table), which is the DM of every game; no DM key is given to the browser or kept there |
| The page itself, health, version, API description | open | open (so the sign-in screen can load) |
| Sending homebrew as an [invited creator](workshop.md#invited-creators) (`/api/v1/workshop/inbox`, off unless switched on) | not there | the key of an open invitation, which opens nothing else |

## Threat model

What protected mode is built to stop, and how:

| Threat | Defence |
|---|---|
| Somebody on the network joins as the DM or as a player | every route needs a session; the event stream refuses a request without one (401) before it opens |
| A player claims to be the DM (`role=dm`, `key=`, `x-role`, a body's `role`/`who`) | all ignored: the role and name come from the session |
| A player uses another screen's connection id | a connection counts only for the session that opened it |
| A player changes, damages, deletes or moves another player's hero or companion | `NOT_YOUR_CHARACTER` (403), decided on the server for every sheet and token action |
| A player reads the DM's notes, the saved game or backups | a player may fetch only what the game has revealed from the campaign pack ([player information](#player-information)); notes anywhere in it answer 404, DM-only routes and rulebooks 403 |
| Guessing join codes or the passphrase | 5 failures per account or 20 per address in 15 minutes, then 429 with `Retry-After`; codes are about 59 random bits |
| A player on a trusted table with `DM_PASSPHRASE` set, or in a game with a DM key, names the DM in a request | a name or a role is not a key there: the DM's routes need the DM's connection, the game's DM key or the passphrase |
| Guessing `DM_PASSPHRASE` in trusted-table mode | one count for joining, the dashboard and the DM's routes: 20 wrong passphrases from one address in 15 minutes and that address is connected as a player, without checking, until the window passes; its screen is told to wait and the server logs it once |
| A stolen saved game or data folder | only hashes are kept: scrypt for join codes, SHA-256 for session tokens; the passphrase is never written anywhere |
| Another web site making the browser act (CSRF) | the cookie is `SameSite=Strict`, and a changing request whose `Origin` or `Sec-Fetch-Site` names another site is refused (`CROSS_SITE`) |
| A page script reading the session (XSS) | the cookie is `HttpOnly`; the token is never in a page's reach |
| An invited creator reads or does more than send files | their key is no session: it is asked for by the inbox routes alone, which answer with that person's own files and say nothing of games, players or what is installed. Only its SHA-256 is kept; 20 wrong keys from one address in 15 minutes, then 429; it ends by itself and stops at once when the DM takes it back |
| A departed player | the DM resets or removes their code, or ends their sessions; their open screens are closed at once |
| A mistyped setting | the server will not start |
| A page or script stored as a "picture" and sent back from the game's own address (both modes) | a token picture (`/api/upload`) is taken only when its `Content-Type` is exactly `image/png`, `image/jpeg`, `image/webp` or `image/gif` and its bytes are a whole picture of that same type (signature and structure checked, as for uploaded maps); anything else is refused with 400 and not stored. `/uploads/` and `/map-uploads/` send a file as the picture type its extension names (the extension comes from the checked format), with `X-Content-Type-Options: nosniff`, and never look at the bytes; any other file in `/uploads/` answers 404 |
| Another page framing the game to trick a click, or a page script injected into it (both modes) | every answer, pages, API, files, errors and the event stream alike, carries a `Content-Security-Policy` that runs only the app's own script files (no inline script, no inline event handler, no `eval`), allows the app's own style sheet and, by its SHA-256 hash, the one inline style block of the API docs page (no style attributes), and loads nothing from another site; `frame-ancestors 'none'` with `X-Frame-Options: DENY` (no other page may frame it); `X-Content-Type-Options: nosniff`; and `Referrer-Policy: same-origin`, so an address with a join code or the content key (`?ck=`) in it is never sent to another site ([security headers](#security-headers)) |
| A request body large enough to use up the server's memory (both modes) | every route that reads a body reads it through one size check: over the route's limit it answers 413 (before reading a byte when the `Content-Length` says so) and keeps nothing more ([request bodies](#request-bodies)) |
| A new route added without a check | any `/api/` path not in the authorization table is the DM's by default, and `authorization-matrix.test.js` reads `server.js` for routes |
| In trusted-table mode, a player joining a dashboard game without being given its code, or a screen claiming to be its DM | the game's join code (wrong codes limited to 20 per address in ten minutes) and the game's DM key (144 random bits, only its hash stored); see the [DM dashboard](dm-dashboard.md#permissions) |

What it does **not** do:

- **Encrypt traffic.** Plain HTTP carries the passphrase, codes and cookie in the clear, so plain HTTP is for a trusted
  private network only. An untrusted deployment must be served over HTTPS (a reverse proxy, or an overlay network that
  encrypts) with `AUTH_COOKIE_SECURE=1`. Do not expose the server directly to the public internet.
- **Keep the campaign secret.** The repository and its campaign packs are public. The rules below keep play at the table
  honest (nobody stumbles on an undiscovered Essence or the die's table on a screen or by an address); anybody can still
  read the published campaign itself.
- **Hide the DM's content key from somebody using the DM's own tab.** It is in that tab's memory and in the addresses of the
  campaign files the DM's tab loads (`?ck=`), so it can reach that browser's history and a proxy's logs. It changes when the
  server restarts or switches games and when the game's DM key is replaced.
- **Choose rulebooks per player.** `AUTH_PLAYER_BOOKS=1` opens every mounted rulebook to every signed-in player.
- **Keep the trusted-table passphrase out of addresses.** In trusted-table mode the page sends `DM_PASSPHRASE` as `key=` in
  the event-stream address (a browser event stream cannot send headers), where it can reach browser history and proxy
  logs. Programs should send the `x-dm-key` header; `key=` is deprecated and protected mode never uses it.
- **Replace network access control.** Remove a departed player's network access as well.

## Player information

What a player's screen is sent and what a player's requests can reach, in both modes. One rule, `contentAccess` in
`app/engine/authorization.js`, decides every `/content/...` file; `catalogFor` and `viewFor` in `app/server.js` shape what
the event stream and `/api/catalog` send.

A screen playing a hero is sent the tokens and initiative trackers of the rooms its player's heroes are in, and of no other
room, whatever the vision setting: a split party's groups are never sent each other's rooms, revealed monsters included. Where
vision is on, what the hero sees narrows that further. A screen with no hero chosen (the table view, a spectator) is sent every
revealed room's shown tokens. The DM's screen is sent everything.

| Kept from a player's screen until | Files refused (404) | Not in the catalog or state |
|---|---|---|
| an Essence type is awarded | its card `Handouts/images/Essences/<type>.<picture>`, however the address is spelled; the Essence handout | the monster list (each monster's Essence); a buff only for the player's own hero that absorbed it |
| a numbered lair is revealed (the table, a hero or a rolled group has been in or sent to it) | its map (the file name carries the door number) | its map entry, grid, grid style, initiative tracker and tokens; the door table always |
| a map of a pack with a `campaign.json` and no door table is revealed (the table or a hero has been there) | its map picture (a later map's name or picture gives the story away) | the same as for a numbered lair. A pack with neither a `campaign.json` nor a door table keeps every map open, and a map the DM uploaded is never hidden |
| always (the DM's) | monster, villain, NPC and lair notes, `Handouts/Monster-List.md`, story notes, `content/*.json` (counterplay, room scenes and checks, candy, map setups), `DM Secrets/` | monster notes, lair links, profiles; counterplay and lair progress; notes other than the Player Guide |
| a token of the creature is shown on a board | its art and token pictures under `Monsters/`, `NPCs/`, `Villain/` | the monster tokens in the catalog |
| always (each player's own) | | other heroes' held candy, eaten Treats, bottles and absorbed powers |
| a token wearing it is shown on a board | a picture the campaign lists in `content/dm-only-pictures.json` (`{ "version": 1, "paths": [...] }`, each a picture or, ending in `/`, a folder), however the address is spelled | |
| the DM shows it by hand (`showContent`) | a picture of that list; a handout (below) | `state.handouts` |
| the party has been on the map | a picture the same file lists under `arrival` for that map (`"arrival": [{ "map": "01 Village", "paths": [...] }]`, pictures only) | |

Regions for creature forms (a map's room setup, `regions`) are read and saved only through the DM's `/api/map-configuration`, like walls and lights; a player is refused (403) and is never sent them, nor any outline. `campaign.json` `creatureForms` reaches the DM's catalog only (`catalog.forms`, with each form's picture and powers note); a player's catalog has no `forms`, a token's `form` record is left out of a player's state, and the powers notes stay the DM's like every note outside the Player Guide (404 to a player). The `creatureForm` action is the DM's (403 `DM_REQUIRED`). A player sees a change of form only as the token's new picture and name and, when the token is shown and their hero can see it, one line in the log; the DM's line with the region, the hit points and any entry roll is secret.

Creature profiles of a campaign pack (`content/monster-profiles/*.json`) are the DM's files: a player's request for one is refused like every other file under `content/` that is not opened to players, and a player's catalog lists no monsters. What a monster token keeps of its profile (`stat`: the level of its statistics, what is left in its pools, the powers it used, an influence the DM chose) and its temporary hit points (`temp`) are left out of a player's state with its hit points, armor class and form. The log lines about them (the level chosen, a power used, a spell cast, damage taken by temporary hit points) and the attack and damage rolls are secret. The `monsterLevel`, `monsterPower` and `monsterTrack` actions are the DM's (403 `DM_REQUIRED`).

In a campaign with a `campaign.json` the DM's catalog also lists every other note of the campaign's folders (for links) and its pictures by file name (`pictures`, for a note's embedded pictures). Both lists are the DM's alone: a player's catalog has neither, and a listed note or picture is served to a player only by the rules in this section.

A note listed in `campaign.json` `extraNotes` (notes kept outside the folders the catalog reads) is in the DM's catalog and the DM's alone, like every other note outside the Player Guide. It is a player's, in the catalog and by its address, only when the entry says `"audience": "players"` and the note's own front matter already says `visibility: player-open`, and never under `DM Secrets/`; the list cannot open a note the note itself keeps back. An entry with `"reveal": "dm"` is a handout: the DM's until the DM shows it (`showContent`, 403 `DM_REQUIRED` from anyone else), then a player's in the catalog, by its address and in `state.handouts`, and the DM's again when taken back; it too must say `visibility: player-open` itself and is never under `DM Secrets/`. Showing a note opens none of the pictures the campaign keeps for the DM: each is shown on its own. What the DM has shown by hand is saved with the game (`state.shownContent`, the DM's) and cleared by a campaign reset. An entry that leaves the campaign folder (`..`, an absolute path, a link that leads out) or names the private `content/map-configs/` folder is left out when the game is bound.

A campaign.json `library` (the DM's Library of book covers) keeps each listed cover the DM's, on the picture request itself, until the DM shows that book to the players (cover and title, or as located), and then it is theirs; hiding the book takes it back. A book's manuscript note is a player's only while the DM shares it (never one under `DM Secrets/`); its DM reference, reward and rule notes are never opened by the Library. Only the DM can show, locate, share or hide a book (`libraryBook`, 403 `DM_REQUIRED` otherwise). A player's screen is sent its shelf (`state.libraryShelf`: titles, cover addresses, located, the shared manuscript's address), never `catalog.library`. The shelf is saved with the game and cleared by a campaign reset.

A campaign's area events (`content/area-events.json`: what can happen in each area, with triggers, DM play text, checks and outcomes) are the DM's alone. The file is served to the DM only, as every file under `content/` is; its checked content is in the DM's catalog (`catalog.areaEvents`) and the events the DM marked resolved or deferred in the DM's state (`state.areaEvents`), and a player's catalog and state have neither key. Only the DM can mark an event, send its read-aloud or ask one of its checks (`areaEvent`, `areaEventReadAloud`, `areaEventCheck`, 403 `DM_REQUIRED` otherwise). Two things of an event reach players, each only when the DM presses its button: the read-aloud text, as a chat line, and a roll request for one hero's player, named by the event's title and nothing else (the check's own label, trigger, DC and outcomes stay with the DM, as for every roll request). Event keys are never shown on any screen.

The party's list (`state.party`, `engine/party-ledger.js`) reaches a player cut down by `partyView`: only the things and coins the DM showed, and of the campaign's goals only the title, read-aloud and done mark of those the DM showed or sent. Hidden things, hidden coins, the DM's session notes and goals not told are in no state, chat line, error or route a player can reach; a player who asks to take a hidden thing gets the answer for one that does not exist. Session notes are in the saved game, so they are in the DM's backups and saved-game files, which are the DM's alone. A hero's purse, experience and things from the party are on its sheet, which follows the rules for sheets, and only the party actions change them: a sheet save that names them is not believed. A player moves things and coins for an own hero only (`NOT_YOUR_CHARACTER`), and the server makes each move whole before it answers the next one.

A campaign without `content/dm-only-pictures.json` keeps its other pictures (art outside `Lairs/`, `Monsters/`, `NPCs/`, `Villain/` and the Essence cards) open to anyone who knows the address, as before; with the file, the listed ones are served to the DM alone, on the picture request itself.

A player cannot reveal a picture by wearing it: a token a player puts down, or a sheet picture a player sets, with a campaign
picture the players may not load yet (a creature not shown, a map not revealed, a picture kept for the DM) gets a lettered
token or keeps the picture it had. A monster token's Armor Class is never in a player's state. Its hit points are, for a monster the players can see, while the DM's switch "Players see monster HP" is on (the default); with the switch off they are not.

A player keeps: the maps of revealed rooms, the tokens on the board, the cards the game shows (an awarded Essence, every
candy card), the player's own hero, the Player Guide, the cover and theme pictures, uploaded maps and token pictures. What
is revealed (`state.discovered`) is saved with the game and stays revealed after a room is left, a reconnect or a restart,
until a campaign reset. Other games' data is never served: the server serves only the running game's pack and files, and
the dashboard routes are the DM's (protected) or need `DM_PASSPHRASE` (trusted, when it is set).

The DM's content key in trusted-table mode: the DM's screen, and only the DM's, is told this game's content key in its hello
(`you.contentKey`), a random value made when the server starts or switches games, and again when the game's DM key is
replaced. The DM's page keeps it in that tab's memory alone and adds it to every campaign file address it builds
(`client/content-key.js`, `?ck=<key>`: map backgrounds, tokens, cards, the ledger, notes and their pictures, and every
`fetch` of a campaign file); the DM's campaign files are served only with it. It is never a cookie, so a player's tab in the
same browser window as the DM's is a player. `role=dm` in an address, the old `x-role` headers and a wrong or old key get the
player's answer. Protected mode never uses the key: the DM's session decides. A refusal is a 404, the same as a missing file,
so asking never confirms that an undiscovered file exists; a file that is not everybody's is served
`Cache-Control: private, no-store`. Decided with the project's design review (owner approved recommendation, 2026-12-11): a
server-issued DM proof over `role=dm`, creature pictures only once shown, 404 for every refusal; the owner then chose the
per-tab key over a browser cookie, since the DM and the players share one browser at the table (2026-12-11).

## Chosen mechanism

- **Identities.** One DM who runs the server, signed in with `DM_PASSPHRASE` under `DM_NAME`. That DM can make sign-in codes for
  other DMs, who are DM of every game too; only the homebrew each keeps is [their own](shared-homebrew.md), and only the first adds or removes
  DMs or ends a DM's session. Their codes are made, kept and limited like join codes, and the wrong tries of all DMs are one count. Players are made by the DM, one join code each,
  in the game itself. No email, no passwords to remember, no outside service: a family or club DM hands each player a code
  at the table or in a message.
- **Join codes.** 12 characters from an alphabet without look-alikes (no 0/O, 1/I/L), shown as `ABCD-EFGH-JKMN`; case, spaces
  and dashes do not matter when typed. Stored as scrypt (N=16384, r=8, p=1) with a random salt. Shown once, when made or
  reset.
- **Sessions.** A random 256-bit token, kept by the browser in the `dvtt_session` cookie (`HttpOnly; SameSite=Strict;
  Path=/`, plus `Secure` with `AUTH_COOKIE_SECURE=1`), or sent by a program as `Authorization: Bearer <token>` (a sign-in with
  `"bearer": true` answers the token). The server keeps only the token's SHA-256. A session ends after 12 hours without a
  request (an open screen that sends nothing does not keep it alive), at 7 days whatever its use, on sign-out, when the DM
  ends it, or when the player's code is reset or removed. When it ends, its open screens are sent `signedOut` and closed
  within a minute.
- **Identity.** A player is their name: the DM makes it, it is unique without case, it is never the DM's, and it cannot be
  renamed, so it is the immutable identity hero ownership is bound to (`owner` on a hero sheet). Removing a player does
  not free their heroes; a player made again later under the same name gets them back, so the DM hands heroes over on
  their sheets before reusing a name.
- **Reconnecting.** The browser's event stream reconnects with the same cookie, also after a server restart: sessions and
  codes are kept in `auth.json` in the data folder (hashes only, file mode 600), never in the saved game, its backups or
  exports.
- **Decided** with the project's design review (owner approved recommendation, 2026-12-10): per-player join codes over a shared
  password; 12 hour idle and 7 day limits; the trusted-table passphrase limit; notes, rulebooks and monster profiles the DM's;
  unlisted routes closed; HTTPS for any untrusted deployment.
- **Authorization.** `app/engine/authorization.js` holds one table of what every route needs (`public`, `player` or `dm`)
  and decides each request in protected mode before any route runs, the event stream included. Inside `POST /api/action`,
  the existing DM-only action list still applies, and a hero-ownership check runs for every action on a sheet or token.
- **Node only.** `app/engine/authentication.js` and `app/engine/authorization.js` use Node's `crypto` and nothing else.

### Alternatives considered

- *One shared table password plus a typed name*: simpler, but anybody with the password can sign in under any name, which
  is the honor system again for hero ownership.
- *Accounts with personal passwords*: more to manage for a home DM, a password reset flow, and nothing gained over
  DM-issued codes for a small group.
- *An outside identity provider*: needs the internet, which the game must not.

## Security headers

Sent with every answer by `securityHeaders()` in `app/server.js`, before any route runs, so 400, 404 and 413 answers, files and the event stream carry them too (`tests/security/security-headers.test.js`):

| Header | Value | Why |
|---|---|---|
| `Content-Security-Policy` | `default-src 'self'; script-src 'self'; style-src 'self' 'sha256-...'; img-src 'self' data: blob:; connect-src 'self'; font-src 'self'; media-src 'self'; object-src 'none'; worker-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'` | a script injected into a page does not run; the pages load nothing from another site |
| `X-Frame-Options` | `DENY` | older browsers: no other page may frame the game |
| `X-Content-Type-Options` | `nosniff` | a file is only ever the type it is sent as |
| `Referrer-Policy` | `same-origin` | addresses (join codes, `?ck=`) never go to another site as a referrer. Not `no-referrer`: with it a browser may send `Origin: null` on some of the page's own changing requests (form posts and other non-CORS requests), which the protected-mode same-site check refuses |

The client is written for the policy: every script is a file (`<script src>`), handlers are set from script, and styles come from `style.css` or are set through `element.style`, never as a `style` attribute (Safari does not honour `style-src-attr`, so allowing attributes would mean `'unsafe-inline'` for all styles). The one inline `<style>` block, in `api-docs.html`, is allowed by its SHA-256 hash, which the server works out from the file when it starts. Pictures may be data: or blob: addresses (a picture being cut into a token in the browser). A new inline script, inline handler or style attribute breaks a test; campaign content is never given an inline allowance. Owner approved recommendation, 2026-12-11: the strict policy (no `'unsafe-inline'` for styles) and `same-origin` referrers.

## Campaign Creator

The Creator and the campaign packages write files, so they are for the DM only, in trusted mode and in protected mode:

- **`/api/creator/...`** needs the DM's own connection of the running game (`mapDM`): a player, an unknown connection, a request without a connection, and, in protected mode, a request without a signed-in DM session are refused 403 `DM_REQUIRED`. It changes the running game's own copy of its campaign, never the campaign in the library, with one exception: `POST /api/creator/library` puts things the DM ticked into that campaign, or into a new one. It also needs the dashboard's authority (the deployment's passphrase when it sets one), takes nothing out, and sends no part of the live game. Save to library, which writes the whole campaign, is refused in a played game (409 `NOT_AUTHORING`). The server's first game has no copy of its own and answers 409 `NOT_AUTHORING`, so the server's own campaign can't be changed. The authorization table lists `/api/creator` and `/api/library/` as DM routes, and an unlisted `/api/` path defaults to DM.
- **`/api/library/validate`, `export`, `import`** need the dashboard's authority: the deployment's passphrase when it sets one, and a signed-in DM in protected mode. Without a passphrase in trusted mode anyone who reaches the dashboard can use them, which is the honor system of trusted mode; set `DVTT_PASSPHRASE` (or protected mode) when others can reach the server.
- **Uploads** are limited and path-safe: a picture is 5 MB at most and must be PNG, JPEG, WebP or GIF with bytes that match; a handout note 20000 characters; a Creator JSON body 200 kB; a campaign 300 MB, 200 creatures, 100 handouts, 400 pictures, 60 areas. File names are made safe (no path separators, no dots at the start, no reserved names) and every write is checked to stay inside the campaign's folder. The campaign never holds a script: files are notes, pictures and JSON only.
- **A ZIP import** is read by our own code and never extracted blindly: names with `..`, a drive, a leading slash, backslashes, links, encrypted or duplicate entries, more than 5000 entries, a size or checksum that doesn't match, a ZIP over 200 MB or one that expands past 300 MB are refused (400 or 413); only notes, JSON, text and pictures are kept; the pack is staged in a temporary folder, must pass the same checks as Save to library (422 `INVALID_CAMPAIGN` otherwise), and lands under a new id so it can't replace a campaign that exists.
- **Tools** a server is started without ([choosing the tools](dm-dashboard.md#choosing-the-tools)) are refused by the server (409 `TOOL_DISABLED`), by one table (`app/engine/server-tools.js`). It is no permission: every check of who may do what stays as it is.
- **Feature switches** a campaign turns off are refused by the server (409 `FEATURE_OFF`), not only hidden by the client.

Tests: `app/tests/campaign-creator.test.js` (players, an unknown connection and no connection refused in both modes; limits; hostile ZIPs) and the authorization matrix.

## Request bodies

Every route that reads a body (actions, sign-in, the DM dashboard, local AI, backups, map and room setup routes, map and token picture uploads) reads it through `body()` in `app/server.js`, with the route's own limit: 100 kB for an action, 4 kB for sign-in, 10 kB for the dashboard and local AI, 10 MB for a saved game, 128 KiB for a map configuration, 5 MiB for a room setup file, 8 MB for a hero file, 20 MB for a map picture and 5 MB for a token picture.

- A body whose `Content-Length` is over the limit is answered 413 before a byte of it is read; a sender that asked for `100 Continue` is never told to go on. A body sent without a length is answered 413 the moment it passes the limit.
- Nothing past the limit is kept, and the route never runs: an oversized action changes nothing.
- The 413 is the API's one error shape on every route, `{"error":{"code":"TOO_LARGE","message"}}`, its message naming the route's own limit (Phase 7: the map, room setup, picture and local AI routes answered in forms of their own before).
- The rest of the body is read and dropped so the sender reads the 413 instead of a broken connection, at most 25 MB more and for at most 10 seconds; past either, or when the `Content-Length` is beyond that, the connection is closed.

Owner approved recommendation, 2026-12-11: refuse early, keep each route's answer form, bound what is dropped by bytes and by time.

## Where it lives

| Part | File |
|---|---|
| Sign-in, sessions, join codes, failed sign-in limits | `app/engine/authentication.js` |
| What each route needs, hero ownership | `app/engine/authorization.js` |
| Route gate, event stream, sign-in routes, hero ownership in actions | `app/server.js` |
| Upload checks (token pictures, maps) and how `/uploads/` and `/map-uploads/` are sent | `app/server.js` (`checkTokenUpload`, `completeMapImage`); test `security/upload-security` |
| Sign-in on the join screen | `app/client/app.js`, `app/client/index.html` |
| The DM's Sign-ins panel | `app/client/sign-ins.js` |
| API | [api.md](api.md) (*Sign-in*), `app/openapi.json` (`sessionCookie`, `bearerSession`) |
| Game instances, join codes and DM keys of dashboard games | `app/engine/game-library.js`, `app/client/dashboard.js`; [dm-dashboard.md](dm-dashboard.md) |
| What a player's screen and requests can reach | `contentAccess` in `app/engine/authorization.js`; `catalogFor`, `viewFor`, `contentFacts`, `recordDiscoveries` and the DM's content key in `app/server.js`; `app/client/content-key.js` |
| Tests | `authentication`, `authorization-matrix` (with the campaign file matrix), `session-security`, `sse-authorization` (player information isolation in both modes, on the Halloween campaign); protected cases in `action-authority`, `player-payload`, `game-state-api`, `local-ai-server`, `game-instances` |
