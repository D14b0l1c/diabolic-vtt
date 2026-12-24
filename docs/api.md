# Diabolic VTT HTTP API

This is the contract of the server in `app/server.js` as it is on main: every route `route()` answers, every message the
live event stream sends, and every action type `POST /api/action` takes. `app/tests/api-doc.test.js` reads `server.js` and
fails when a route or an action type is missing here, so a new one is documented in the same branch that adds it.

## Conventions

- **Auth `none`**: anybody who can reach the server.
- **Auth `DM connection`**: the request carries the header `x-connection: <id>`, the connection id a DM screen was given in
  its `hello` (`hello.you.connection`), and that screen is still connected (`mapDM(req)` in server.js). Anything else is
  refused with **403**. For one release, a request with no `x-connection` is still accepted with the old headers `x-role: dm`
  and `x-name: <name>` when a DM screen is connected under that name; the server logs that once as deprecated and answers
  with `Deprecation: true` (see [Deprecated](#deprecated)). The refusal is `{"error":{"code":"DM_REQUIRED","message":"DM connection required"}}`.
- **Bodies** are read up to a cap. Over the cap every route answers **413** `TOO_LARGE` before it reads the rest (the message
  names the route's own limit; see [the security model](security-model.md)).
- **Errors** (Phase 7): every refusal of every `/api` route, under its `/api/v1/` name too, is JSON
  `{"error":{"code","message"}}` (a few add `details`, a list of lines). `code` is a fixed upper-case word a program tests;
  `message` is the sentence a person is shown and may be worded better at any time. The status says the kind of refusal: 400
  the request cannot be used, 401 nobody is signed in (protected mode), 403 not allowed, 404 no such thing, 405 the route takes
  another method (with `Allow`), 409 a conflict with the game as it is, 413 too large, 415 wrong media type, 422 a campaign
  package that fails its checks, 429 too many tries, 500 the server failed, 503 not healthy (`/api/health`), 507 storage full.
  An `/api` address no route answers is **404** `NOT_FOUND` (not a page file). Until Phase 7 the map tools, uploads, actions'
  own refusals and the rules catalog answered plain text or shapes of their own; the page reads both (`refusalText` in
  `app/client/app.js`).
- **Version**: every `/api` answer carries `API-Version: 1`. See [versioning](versioning.md#the-http-api-v1-and-its-deprecation-policy).
- **Who is the DM**: a screen is the DM when it joined `/api/events` with `role=dm`. When the server was started with the
  `DM_PASSPHRASE` environment variable, the screen must also give it (`key=` in the address or the `x-dm-key` header);
  without it the screen is connected as a player and its `hello.you.dm` is `false`. The passphrase is never saved or sent
  to a screen. After 20 wrong passphrases from one address in 15 minutes, that address is connected as a player without
  checking until the window passes, and its `hello.you` carries `dmKeyWait` (seconds). `key=` is deprecated (it can reach
  browser history and logs); programs send `x-dm-key`.
- **Protected mode** (`AUTH_MODE=protected`; see [the security model](security-model.md)): everybody signs in first
  (`/api/auth/...` below) and every route is checked on the server against the table in `app/engine/authorization.js`
  before it runs. Open to anybody: the sign-in routes, `/api/health`, `/api/version`, `/api/openapi.json`, `/api/docs`, the
  page's own files, `/engine/...`, `/srd/...` and `/letter/...`. Everything else needs a session (the `dvtt_session` cookie,
  or `Authorization: Bearer <token>`); every route marked *DM connection* here needs the DM's session. Of the files, a
  player may fetch `/map-uploads/...`, `/uploads/...` and the `/content/...` files the game has revealed (see `GET /content/...`
  below; the same rule in both modes); `/monster-profiles/...` and `/books/...` (unless `AUTH_PLAYER_BOOKS=1`) are the DM's. Refusals are JSON:
  **401** `AUTH_REQUIRED` (nobody signed in, or the session ended), **403** `DM_REQUIRED` (a player), **403**
  `NOT_YOUR_CHARACTER` (a player acting on another player's hero or companion), **403** `CROSS_SITE` (a changing request
  another site's page sent). The role and name of a screen and of an action are the session's; the `role`, `name`, `key`,
  `guest` and `who` the request names are ignored, and an `x-connection` counts only for the session that opened it. In
  trusted mode (the default) none of this applies and everything is as described in the rest of this document.
- **Successes** are JSON (`application/json`, `Cache-Control: no-store` on live data) or **204** with no body.
- Unknown addresses fall through to the static client files (`app/client/`); a path that leaves a served folder is **403**,
  a missing file **404**.
- Any request whose address cannot be read is **400** `BAD_ADDRESS` (`That address cannot be read.`); a handler that fails
  unexpectedly is **500** `SERVER` (`The server could not do that.`).

### Deprecated

Each keeps working for the rest of API v1 and is answered with `Deprecation: true` and a `Warning` header naming what to send
instead ([the policy](versioning.md#the-http-api-v1-and-its-deprecation-policy)).

| What | Instead | Since |
|---|---|---|
| A DM request named by `x-role: dm` and `x-name` without `x-connection` (trusted mode) | `x-connection: <hello.you.connection>` | the `x-connection` header |
| `key=<DM passphrase>` in the address of `/api/events` | the `x-dm-key` header | the `x-dm-key` header |
| `role` and `who` in an action's body | nothing: the sender is the connection's (they are ignored for authority already) | `x-connection` |

## Routes

### Live channel

| Method | Path | Auth | Request | Response |
|---|---|---|---|---|
| GET | `/api/events` | none (role is what the query says); protected mode: a session, and the role and name are the session's (401 JSON without one; a `hero` that is not the player's own is ignored) | query `role=dm\|player`, `name`, `device` (40), `guest=1` (server picks a free guest name), `hero=<sheet id>` (players only: the hero this screen starts with) | `text/event-stream`, kept open; trusted mode: the `hello` of a screen accepted as the DM (and only the DM's) carries `you.contentKey`, the DM's content key for the DM's `/content/...` files (`?ck=`), made again when the server starts, switches games or the game's DM key is replaced. No cookie is set. See [Event stream](#event-stream-sse). |
| GET | `/granted/{token}/{part}` | | | A book, handout or picture the DM gave or showed (`cover`, `text`, `p0`...): only the players it is for are sent the address. 404 once taken back. |

### Sign-in (protected mode)

In trusted mode (the default) `/api/auth/session` answers `{"mode":"trusted","signedIn":false}` and every other path under
`/api/auth/...` is **404** `AUTH_OFF`. Errors here are JSON `{"error":{"code","message"}}`.

| Method | Path | Auth | Request | Response |
|---|---|---|---|---|
| GET | `/api/auth/session` | none | - | 200 `{"mode":"trusted"\|"protected","signedIn":bool,"role"?,"name"?,"expiresAt"?}` |
| POST | `/api/auth/login` | none | JSON `{"role":"dm"\|"player","secret","name"?,"bearer"?}`: the DM passphrase, or a player's name and join code | 200 `{"role","name","expiresAt","token"?}` with `Set-Cookie: dvtt_session=...; Path=/; HttpOnly; SameSite=Strict; Max-Age=...` (`; Secure` with `AUTH_COOKIE_SECURE=1`); `token` only when `"bearer":true`. **400** `BAD_REQUEST`, **401** `BAD_CREDENTIALS`, **429** `RATE_LIMITED` with `Retry-After` after 5 failures for one account or 20 from one address in 15 minutes. |
| POST | `/api/auth/logout` | none | - | 200 `{"signedIn":false}`; the session ends, its open screens are sent `signedOut` and closed, and the cookie is cleared |
| GET | `/api/auth/players` | DM session | - | 200 `{"players":[{"name","createdAt","sessions"}]}`; never a join code |
| POST | `/api/auth/players` | DM session | JSON `{"action":"add"\|"reset"\|"remove","name"}` | add and reset: 200 `{"name","code"}`, the join code shown this once; remove: 200 `{"name","removed":true}`. Reset and remove end the player's sessions. **409** `NAME_TAKEN`, **404** `NO_PLAYER`, **400** `BAD_NAME` / `BAD_ACTION`. |
| GET | `/api/auth/sessions` | DM session | - | 200 `{"sessions":[{"id","role","name","createdAt","lastSeen","expiresAt","current"}]}` |
| POST | `/api/auth/sessions` | DM session | JSON `{"action":"revoke","id"}`, `{"action":"revokePlayer","name"}` or `{"action":"revokeOthers"}` | 200 `{"ended":n}`; their open screens are sent `signedOut` and closed |
| any | `/api/auth/...` | - | - | another path here: **404** `NOT_FOUND` |

### Health and version

| Method | Path | Auth | Request | Response |
|---|---|---|---|---|
| GET | `/api/health` | none | - | 200 `{"ok":true,"uptimeS":n,"clients":n,"dmConnected":bool,"lastSaveOk":bool,"lastSaveAt":"<ISO>"\|null}`. **503** with `ok:false` while the last save failed or the data folder is not writable (then also `"dataWritable":false`). The Docker image's `HEALTHCHECK` asks this. |
| GET | `/api/version` | none | - | 200 (header `API-Version: 1`) `{"app":"diabolic-vtt","version":"<app/package.json version>","build":"<commit>" or null,"api":"1","node":"<process.version>","campaign":"<GAME_TITLE>"}`. `version` never comes from anywhere else; `build` is the image's `APP_BUILD` (its commit) or the `+metadata` of a matching `APP_VERSION`. See [versioning](versioning.md) |

### Versioned names, OpenAPI file and docs page

Every `/api/<path>` route in this document also answers as `/api/v1/<path>`: `route()` rewrites the name once, before any
handler, so both names reach the same handler and give the same status, headers and body (`/api/v1/map-configuration`,
`/api/v1/action`, `/api/v1/events`, ...). The old names keep working unchanged. `/api/v1/game/...` are v1's own routes and
have no other name. Only `/api` routes get the alias; the files under [Files](#files) do not.

`app/openapi.json` is a hand-written OpenAPI 3.1 description of every route here, with its auth (`dmConnection`: the
`x-connection` header), request body and answers, including the JSON error shape `{"error":{"code","message"}}`.
`POST /api/action` is one operation whose body is a `oneOf` with a `discriminator` on `type`, one schema per row of
[Actions](#actions-post-apiaction). `app/tests/openapi.test.js` checks it against `server.js` both ways: every path in the file
is a route, and every route and action type `api-doc.test.js` finds is in the file. A new route or action goes in both.

| Method | Path | Auth | Request | Response |
|---|---|---|---|---|
| any | `/api/v1/{path}` | as `/api/{path}` | as `/api/{path}` | exactly what `/api/{path}` answers (not for `/api/v1/game/...`) |
| GET | `/api/openapi.json` | none | - | 200 `app/openapi.json` (`application/json`) |
| GET | `/api/docs` | none | - | 200 a plain page (`app/client/api-docs.html` with `api-docs.js`) that reads `/api/openapi.json` and lists the routes and action types, with a filter. It loads nothing from another site. |

### Game state and backups (`/api/v1`, DM connection)

Every refusal is JSON `{"error":{"code","message"}}`; a wrong method is **405** `METHOD_NOT_ALLOWED`.

| Method | Path | Auth | Request | Response |
|---|---|---|---|---|
| GET | `/api/v1/game/state` | DM connection | query `view=dm` (default) or `view=player`, `hero=<hero sheet id>` (player view only; none: the table's view) | 200 `view=dm`: the whole game as saved (`state` plus `exploration`; the server-private movement ledger is left out). `view=player`: exactly the `state` message `viewFor()` sends a player's screen with that hero chosen, under the hero's owner's name. Reads only: nothing is recorded or saved. 400 `BAD_VIEW`, 404 `NO_HERO`. |
| GET | `/api/v1/game/backups` | DM connection | - | 200 `[{"id","at","bytes","kind"}]`, newest first. `kind`: `manual` (`data/backups/game-*.json`, newest 20 kept), `before-restore` (`data/backups/before-restore-*.json`, newest 10), `before-reset` (`data/state-before-reset-*.json`, written by `campaignReset`, newest 10). |
| POST | `/api/v1/game/backups` | DM connection | no body | 201 `{"id":"game-<time>","bytes":n,"at":"<ISO>"}`: the game as `stateText()` writes it. 507 `BACKUP_FAILED`. |
| POST | `/api/v1/game/backups/import` | DM connection | body: a saved game (JSON object), 10 MB cap | 201 `{"id","bytes","at","warnings":[...]}`: checked like a restore and kept as a `manual` backup; the game being played is not changed. 400 `BAD_BACKUP`, 413 `TOO_LARGE`, 507 `BACKUP_FAILED`. |
| GET | `/api/v1/game/backups/{id}` | DM connection | `id` matches `^[\w.-]{1,80}$` and a backup kind's prefix | 200 the file, `application/json`, `Content-Disposition: attachment`. 400 `BAD_ID`, 404 `NOT_FOUND`. |
| POST | `/api/v1/game/backups/{id}/restore` | DM connection | no body | 200 `{"restored":id,"before":"before-restore-<time>","warnings":[...]}`. The current game is backed up first, the backup goes through the same checks as `state.json` at start, is saved at once and every screen is sent a new `hello`. 409 `BAD_BACKUP` (not a game; nothing changed), 404 `NOT_FOUND`, 400 `BAD_ID`, 507 `BACKUP_FAILED` / `SAVE_FAILED` (nothing changed). |

### DM dashboard: campaign library and games (JSON)

The campaign library and the game instances ([DM dashboard](dm-dashboard.md)). Every refusal is JSON `{"error":{"code","message"}}`; a wrong method is **405** `METHOD_NOT_ALLOWED`. "Dashboard" means `x-dm-key: <DM_PASSPHRASE>` when the deployment sets one, otherwise anybody. "DM of the game" means that game's key in `x-game-key` (comma-separated for several), or the passphrase; the root game `main` has no key and keeps the deployment's rule. Leaving the running game for another needs DM authority over the running game, with one exception, the idle table: when nobody is connected to the running game from another browser (header `x-device`, or query `device`), anybody the dashboard allows may start a game to play or open a saved game with its join code. It never applies in protected mode.

| Method | Path | Auth | Request | Response |
|---|---|---|---|---|
| GET | `/api/games/running` | none | - | 200 `{"id","name","title","mode","needsCode","dmProtected","oneCode"}`. No code or key. |
| GET | `/api/join` | none | query `code` | 200 `{"id","name","title","running"}`. 404 `NO_GAME`; 429 `TOO_MANY` (20 wrong codes in 10 minutes from one address). Never switches the game. |
| POST | `/api/join` | dashboard; leave, or an idle table | `{"code"}` | 200 `{"id","name","title","running":true}`: a player's code of a saved game; a game that is not the running one is opened (the running game is saved first). 404 `NO_GAME`; 409 `NOT_RUNNING` (a Create session, or the dashboard is not allowed), `GAME_IN_PROGRESS` (somebody else is connected to the running game); 429 `TOO_MANY`; 507 `SAVE_FAILED`. |
| GET | `/api/library/campaigns` | dashboard | - | 200 `[{"ref","id","kind","source","title","description","schemaVersion","templateVersion","status","features","theme"}]` (`theme`: `{"colors":{...}}` or null). `ref` is `mounted/<id>`, `prebuilt/<id>` or `custom/<id>`. 403 `DM_REQUIRED`. |
| POST | `/api/library/campaigns` | dashboard | `{"title","description"}` | 201 a new draft custom campaign. 400 `BAD_CAMPAIGN`. |
| GET | `/api/games` | dashboard | - | 200 `{"running","games":[{"id","name","mode","campaign":{"ref","title","schemaVersion","templateVersion","fingerprint"},"createdAt","lastPlayedAt","protected","joinCode"}]}`, last played first. |
| POST | `/api/games` | dashboard + leave (`mode` `play`: or an idle table, which is how a player starts a campaign with no DM) | `{"campaign":"<ref>","name","mode":"play"\|"authoring"}` | 201 `{"game","dmKey"}`: Start (the key is shown this once). Every screen is sent `gameChanged` and disconnected. 404 `NO_CAMPAIGN`; 409 `GAME_IN_PROGRESS`, `DRAFT_CAMPAIGN`, `READ_ONLY_CAMPAIGN`; 507 `SAVE_FAILED`. |
| POST | `/api/games/{id}/resume` | DM of that game + leave | no body | 200 `{"game"}`: the saved game is running again, exactly as saved. 403 `DM_KEY_REQUIRED`; 404 `NO_GAME`; 409 `GAME_IN_PROGRESS`; 507 `SAVE_FAILED`. |
| POST | `/api/games/{id}/save-to-library` | DM of that game | no body | 200 `{"campaign","templateVersion","maps","sheets","tokens"}`: Create's Save to library from the running authoring game. 409 `NOT_AUTHORING`, `NOT_RUNNING`, `READ_ONLY_CAMPAIGN`, `TEMPLATE_CHANGED`; 500 `SAVE_FAILED` (the library is as it was). |
| POST | `/api/games/{id}/dm-key` | the passphrase | no body | 200 `{"game","dmKey"}`: a new key for a game whose key was lost; the old one stops working. 403 `PASSPHRASE_REQUIRED`; 409 `ROOT_GAME`. |
| GET | `/api/games/{id}` | DM of that game | - | 200 `{"game","open","heroes":["<name>"],"pictures","maps","backups"}`: what a saved game holds, as last saved (the last three are counts). 403 `DM_KEY_REQUIRED`; 404 `NO_GAME`. |
| POST | `/api/games/{id}/rename` | DM of that game | `{"name"}` | 200 `{"game"}`. 400 `BAD_NAME`. |
| POST | `/api/games/{id}/duplicate` | DM of that game | `{"name"?}` | 201 `{"game","dmKey"}`: an independent copy with its own id, join code and DM key (shown this once). Backups are not copied; the open game stays open. 507 `SAVE_FAILED` (the open game could not be saved, so it was not copied). |
| POST | `/api/games/{id}/delete` | DM of that game | `{"close"?}` | 200 `{"deleted":{"id","name"}}`. It cannot be undone. With `close` true the open game is closed first: the server goes back to its first game. 409 `GAME_OPEN` (the open game, without `close`), `GAME_IN_USE` (a player is still connected to it), `ROOT_GAME` (the server's first game). |
| POST | `/api/library/campaigns/rename` | dashboard + DM of the running game | `{"ref","title"}` | 200 `{"campaign"}`. Custom campaigns only: 409 `READ_ONLY_CAMPAIGN`. 400 `BAD_NAME`; 404 `NO_CAMPAIGN`. |
| POST | `/api/library/campaigns/duplicate` | dashboard + DM of the running game | `{"ref","title"?}` | 201 `{"campaign"}`: a custom campaign with its own id, from any campaign of the library. 404 `NO_CAMPAIGN`; 409 `BAD_CAMPAIGN` (its campaign.json cannot be used). |
| POST | `/api/library/campaigns/delete` | dashboard + DM of the running game | `{"ref"}` | 200 `{"deleted":{"ref","title"}}`. It cannot be undone. 409 `READ_ONLY_CAMPAIGN`, `CAMPAIGN_IN_USE` (the message says how many saved games use it, and their names); 404 `NO_CAMPAIGN`. |

With `ONE_CODE=1` ([one code for everybody](dm-dashboard.md#one-code-for-everybody)) a game's join code is accepted wherever its DM key is, and Start, Resume, rename, duplicate and delete answer 409 `DM_SEATED` while another browser is the game's DM (`x-device` says which browser asks; on the event stream, `device=`). A second DM's event stream gets one `refused` message (`DM_SEATED`) and is closed.

The routes that rename, duplicate or delete also refuse a request from a player's screen (`x-connection`) with 403 `DM_REQUIRED`, and answer 403 `DM_KEY_REQUIRED` without the DM key they need. The root game has no key of its own, so changing it needs the DM of the running game. A failure on the disk is 500 `LIBRARY_FAILED` (507 when the disk is full) and changes nothing.

In a game started from the dashboard, `POST /api/action` takes actions only from a connected screen: 409 `STALE_CONNECTION` (in every game) for the connection of a screen of a game the server has left, 403 `JOIN_REQUIRED` without one.

### Campaign Creator and campaign packages (JSON)

The routes of the [Campaign Creator](campaign-creator.md). Every refusal is JSON `{"error":{"code","message"}}`. The `/api/creator/...` routes belong to the DM of the running Create session (the DM's connection, `x-connection`; in protected mode a signed-in DM): nobody else is let in, in either mode (403 `DM_REQUIRED`), and a game that is not a Create session answers 409 `NOT_AUTHORING`. The library routes use the dashboard's authority (the passphrase when the deployment sets one, a signed-in DM in protected mode).

| Method | Path | Auth | Request | Response |
|---|---|---|---|---|
| GET | `/api/creator` | Create session DM | - | 200 `{"campaign","creatures","pictures","handouts","events","goals","rules","ruleForm","maps","limits","packBytes"}`: the draft as it stands. |
| GET | `/api/creator/materials` | Create session DM | - | 200 `{"maps","file","choices"}`: what belongs to each map ([room materials](campaign-authoring.md#room-materials)) and the campaign's full lists. |
| POST | `/api/creator/materials` | Create session DM | `{"map","lists"}` (`lists: null` removes the map's entry) | 200 `{"saved":true}`. 400 `BAD_MATERIALS`. |
| GET | `/api/creator/validate` | Create session DM | - | 200 `{"ok","errors","warnings","summary","id","title"}`. |
| POST | `/api/creator/settings` | Create session DM | `{"title","description","ruleset","features","visionAtStart","theme"}` (any of them) | 200 `{"campaign"}`. 400 `BAD_RULESET`, `BAD_THEME`. |
| POST | `/api/creator/creature` | Create session DM | `{"role":"monster"\|"npc","name","ac","hp","attackBonus","saveDc","type","speed","senses","abilities","attacks":[{"name","kind","damage","damageType","reach"\|"range","bonus"}],"powers":[{"name","text"}],"description"}` | 200 `{"creature"}`: its note and, with an attack or a power, its profile. 409 `NAME_TAKEN`; 507 `TOO_MANY`, `PACK_FULL`. |
| POST | `/api/creator/creature/remove` | Create session DM | `{"role","name"}` | 200 `{"removed"}`. 404 `NOT_FOUND`. |
| POST | `/api/creator/picture` | Create session DM | query `kind` (`monster`, `npc` or `handout`) and `name`; body: the picture, its `Content-Type` naming it | 200 the stored picture. 400 `BAD_PICTURE`; 413 `TOO_LARGE` (5 MB); 415 `BAD_TYPE`. |
| POST | `/api/creator/picture/remove` | Create session DM | `{"kind","name"}` | 200 `{"removed"}`. 404 `NOT_FOUND`. |
| POST | `/api/creator/handout` | Create session DM | `{"name","text","houseRule"?}` (`true`: listed as a house rule) | 200 `{"name","path"}`. 409 `NAME_TAKEN` (a handout and a house rule share their names); 413 `TOO_LARGE`. |
| POST | `/api/creator/handout/remove` | Create session DM | `{"name"}` | 200 `{"removed"}`. 404 `NOT_FOUND`. |
| POST | `/api/creator/event` | Create session DM | `{"area","title","trigger","readAloud","play","reward","check"}` | 200 `{"events"}`. 400 `BAD_EVENT`. |
| POST | `/api/creator/event/remove` | Create session DM | `{"area","id"?}` | 200 `{"events"}`. 404 `NOT_FOUND`. |
| POST | `/api/creator/goal` | Create session DM | `{"id"?,"chapter","title","required","opens","tell","play","reward","opensWhen"?,"doneWhen"?}`; `id` changes that goal; `opensWhen` and `doneWhen` are the lines of the Goals tab or lists of conditions ([Goals](campaign-creator.md#goals)) | 200 `{"goals"}`. 400 `BAD_EVENT`, `BAD_GOAL`; 404 `NOT_FOUND`; 409 `GOAL_CYCLE`. Removed with `/api/creator/event/remove`. |
| POST | `/api/creator/rule` | Create session DM | `{"key"?,"kind","name","text","dmOnly",...}` with the fields `ruleForm` lists for the kind; `key` (`weapon:bone-club`) changes that option | 200 `{"rules":{"entries","problem"}}`. 400 `BAD_RULE`, `BAD_RULES` (the file itself cannot be used); 404 `NOT_FOUND`; 409 `NAME_TAKEN`. |
| POST | `/api/creator/rule/remove` | Create session DM | `{"key"}` | 200 `{"rules"}`. 404 `NOT_FOUND`. |
| GET | `/api/library/validate` | dashboard | query `ref` | 200 as `/api/creator/validate`, for a campaign of the library. 404 `NO_CAMPAIGN`. |
| GET | `/api/library/export` | dashboard | query `ref` | 200 `application/zip`: the campaign in a folder of its id. 404 `NO_CAMPAIGN`. |
| POST | `/api/library/import` | dashboard | query `step` (`apply`, the default, or `check`); body: the ZIP (200 MB at most), `Content-Type: application/zip` | 201 `{"id","title","warnings","files","campaign"}`. With `step=check`: 200 `{"id","title","warnings","files","imported":false}` after the same unpacking and checks in a scratch folder that is removed at once; nothing is stored and the library is not changed. 400 `BAD_PACKAGE`, `BAD_FILES`, `BAD_STEP`; 413 `TOO_LARGE`; 422 `INVALID_CAMPAIGN` (`details` lists why). |

### Join screen, catalogs and actions

| Method | Path | Auth | Request | Response |
|---|---|---|---|---|
| GET | `/api/guest-name` | none | - | 200 `text/plain`: a free guest name (`Adventurer`, `Adventurer 2`, ...) |
| GET | `/api/catalog` | none (DM catalog only with a DM connection) | headers `x-role`, `x-name` | 200 the campaign catalog `{title, maps, monsters, notes, doors, books, tokens, cover}`, plus `features` when the campaign has `campaign.json` and `theme: {colors}` when it has a colour theme (see [Start screen and colour themes](start-screen-and-themes.md)); without a DM connection it is the players' catalog (see *What a player's view leaves out*: no `doors`, only revealed rooms, no monster list, only the Player Guide notes). |
| GET | `/api/rules-catalog` | none | query `role=dm\|player`, `kind` (none: the list of kinds), `text=1` (with rules text) | 200 `{"kinds":[...]}` or `{"kind","options":[...]}`; 400 `UNKNOWN_KIND`; 500 `RULES_UNAVAILABLE` |
| GET | `/api/rules-catalog/entry` | none | query `id`, `role` | 200 the entry; 404 `NO_ENTRY`; 500 `RULES_UNAVAILABLE` |
| POST | `/api/action` | `x-connection` (see [Actions](#actions-post-apiaction)) | JSON `{type, role, who, ...}`, 1e5 bytes cap | 204, or 200 JSON when the action has something to tell its sender; 400 `BAD_REQUEST` / `UNKNOWN_ACTION` / `ACTION_REFUSED` (the action's own reason in `message`), 403 `DM_REQUIRED`, 409 `FEATURE_OFF` (see [Actions](#actions-post-apiaction)) |
| POST | `/api/upload` | none | body: a whole PNG, JPEG, WebP or GIF; `Content-Type` exactly `image/png`, `image/jpeg`, `image/webp` or `image/gif` (parameters allowed) and matching the bytes; 5 MB cap; header `x-name` (file name hint) | 200 `{"url":"/uploads/...","name"}`, stored under the checked format's extension; 400 `BAD_PICTURE` another type, empty, not a picture, a picture of another type than declared, or damaged or incomplete; 413 `TOO_LARGE`; 507 picture storage full (`UPLOAD_COUNT_LIMIT`, `UPLOAD_BYTES_LIMIT`); 500 `STORE_FAILED` |

### DM map tools (DM connection)

Refused without the DM's connection with 403 `DM_REQUIRED`; another refusal is 400 `BAD_REQUEST` with the reason in `message`
unless the row names a code.

| Method | Path | Auth | Request | Response |
|---|---|---|---|---|
| GET | `/api/cover` | DM connection | query `attacker`, `target` (token ids, 80) | 200 `{attacker, target, cover}`: `cover` is `{level, blocked, lines, acBonus, from, words}` (`level` none, half, three-quarters or total; `acBonus` 0, 2, 5 or null for total; `from` among walls, doors, edges), or null when the two tokens are not in the same room or the room has no vision setup. Advice only (Phase 16D): never applied, never sent to a player; 404 `NO_TOKEN` |
| GET | `/api/area` | DM connection | query `shape` (`sphere`, `cylinder`, `cone` or `line`), `size` (radius or length, whole feet 1 to 1000), `height` (a cylinder's, whole feet), `width` (a line's, default 5), `origin` (a token id, or `x,y` from 0 to 1 on `map`), `toward` (a cone's or line's aim: a token id or `x,y`), `map` (with a point of origin) | 200 `{map, shape, origin: {x, y, z}, tokens: [{id, name, hidden?}], words}`: the tokens on that map the area of effect touches, heights counted (Phase 16E, `app/engine/area-3d.js`). A sphere or cylinder centred on a token sits at the token's height, one at a point at the ground there; a cone or line starts at the middle of the caster's body (the caster is left out) and aims at the middle of the target token's body or the ground at a point. Shapes use true 3D geometry (owner approved, 2026-12-17): a sphere within its radius in a straight line, a cylinder a flat circle with a height band from its base, a cone of the 2014 shape (its width at any distance equals that distance) along its aim, a line its width wide and as thick; a creature counts when its box (footprint by size, height by size) overlaps the area, not when it only touches its edge. Walls and cover are not considered. Advice only, never sent to a player; 400 a bad shape, size, origin or aim, or a room without a grid |
| GET | `/api/hero-preview` | DM connection | query `map` (a map URL), `hero` (sheet id, 60) | 200 what that hero would see there (`HeroPreview`); 400 `Unknown map` |
| GET | `/api/saved-heroes` | a connected screen (`x-connection`) | - | 200 `{heroes:[{id,name,cls,level,player,mine,picture,game,updatedAt,inGame}]}`: every saved hero, whatever the screen's name (protected mode: a player's own); never a sheet. 403 `JOIN_REQUIRED` ([saved heroes](saved-heroes.md)) |
| POST | `/api/darkness-door` | DM connection | JSON `{map, id, state:"open"\|"closed"}`, 4096 bytes | 204; 400 `Choose a darkness door.` / `Open the door first.` |
| POST | `/api/exit-seal` | DM connection | JSON `{map, lifted:boolean}`, 4096 bytes | 204; 400 when the room has no marked exit |
| POST | `/api/room-light-state` | DM connection | JSON `{map, mode:"set"\|"allOut"\|"relightAll"\|"reset", ids?, lit?}`, 16384 bytes | 200 `{"map","extinguished":[ids]}`; 400 |
| GET | `/api/map-configuration` | DM connection | query `map` | 200 `{configuration, source, warnings, revision, visionSetup, enabled, runtimeActive}`; 400 `Unknown map` |
| POST | `/api/map-configuration` | DM connection | JSON `{type:"save", url, configuration, revision?}`, `{type:"toggle", url, enabled}`, `{type:"clear", url}`, `{type:"resetGrid", url}` or `{type:"regions", url, regions, revision?}` (the map's regions for creature forms, the rest kept); 128 KB cap | 200 the new status; 409 `ROOM_REVISION_CONFLICT` (`This room was changed elsewhere...`, a stale `revision`); 400 |
| GET | `/api/elevation-ground` | DM connection | query `map`, `points` (1 to 64 picture points `x,y` from 0 to 1, separated by `;`) | 200 `{map, feet}`: the ground under each point in whole feet, `feet` null when the map has no elevation (the DM's 3D ruler; area heights never go to players); 400 `Unknown map` or points that cannot be read |
| GET | `/api/map-setups/export` | DM connection | - | 200 every room setup as one file (`attachment; filename="map-setups.json"`) |
| GET | `/api/map-setups/status` | DM connection | - | 200 `{maps:[...], summary}`: each room's setup check |
| POST | `/api/map-setups/import` | DM connection | query `step=check\|apply`; body: a setup bundle, 5 MB cap | 200 `{...answer, loaded:bool}` (`check` changes nothing); 400 `BAD_STEP`; 413 `TOO_LARGE`; 500 `IMPORT_FAILED` |
| POST | `/api/map-manage` | DM connection | JSON `{type:"rename", url, name}` or `{type:"delete", url}` (uploaded maps only), 10000 bytes | 204; 404 `NO_MAP`; 409 `NAME_TAKEN` / `NO_START_MAP`; 400 `BAD_ACTION` / `MAP_MANAGE_FAILED`; 500 `MAP_DELETE_FAILED` |
| POST | `/api/map-upload` | DM connection | body: PNG, JPEG or WebP, 20 MB cap, at most 16000 px a side and 64 megapixels; header `x-map-name` | 200 the new catalog map entry; 400 `BAD_MAP` type, damaged or too large; 409 `NAME_TAKEN`; 413 `TOO_LARGE`; 507 map storage full (`MAP_COUNT_LIMIT`, `MAP_BYTES_LIMIT`); 500 `STORE_FAILED` |

### Local AI (optional, DM connection, JSON answers)

Off unless the server has `OLLAMA_URL`; see [the local AI walkthrough](local-ai-walkthrough.md). Every path under `/api/local-ai/...` needs a DM connection (403 `DM_REQUIRED` otherwise); another path there is 404 `NOT_FOUND`. A result (200, 202) is the panel's own `{ok, ...}`, `ok:false` when the model could not answer; a refusal is the one error shape with the panel's code in upper case (`BAD_MODEL`, `BAD_PROMPT`, `BUSY`, `TOO_LARGE`, `SERVER`; a busy download adds `pull`).

| Method | Path | Auth | Request | Response |
|---|---|---|---|---|
| GET | `/api/local-ai/status` | DM connection | - | 200 `{enabled, reachable, version, models:[{name,size,modified}], error, code, pull}` |
| POST | `/api/local-ai/test` | DM connection | JSON `{model, prompt}` (prompt 1-2000 characters), 10000 bytes | 200 `{ok:true, text, ms}` or `{ok:false, code, error}`; 400 `BAD_MODEL` / `BAD_PROMPT`; 409 `BUSY` |
| POST | `/api/local-ai/pull` | DM connection | JSON `{model}`, 10000 bytes | 202 `{ok:true, started:true, pull}` (progress in status); 400 `BAD_MODEL`; 409 `BUSY` |

### Files

| Method | Path | Auth | Response |
|---|---|---|---|
| GET | `/` | none | the page (`app/client/index.html`); other paths not listed here are files of `app/client/` |
| GET | `/favicon.ico` | none | 204 (no icon) |
| GET | `/letter/{A-Z0-9_}-{hue}.svg` | none | a lettered hero token, drawn on request |
| GET | `/engine/map-grid.js`, `/engine/creature-profiles.js`, `/engine/party-ledger.js`, `/engine/map-drawings.js`, `/engine/vision.js` | none | engine modules the page uses as they are |
| GET | `/engine/vision-check.js`, `/engine/exploration.js` | none | engine modules wrapped for the browser; 500 `engine unavailable` |
| GET | `/engine/bundle.js` | none | the engine bundle, with `ETag` (304 when unchanged) |
| GET | `/content/...` | the DM's content key or session, or a revealed file | the campaign pack (read only); `content/map-configs/` is private: 403. Decided file by file by `contentAccess` in `app/engine/authorization.js`, in both modes. The DM (protected: the DM's session; trusted: `?ck=<you.contentKey>`, the key only the DM's screen is told; never `?role=dm`, the `x-role` headers or a cookie) gets every file. Anybody else (protected: a signed-in player; trusted: any request) gets only `Player Guide/...`, ordinary pictures (the cover, candy cards, theme pictures), an Essence card (`Handouts/images/Essences/<type>.<picture>`) once that type is in the night's Essence ledger, a picture under `Lairs/` once that room is revealed (a room without a Devil's Die door number always is), and a picture under `Monsters/`, `NPCs/` or `Villain/` once a token of that creature has been shown on a board. Every other file (notes, `Handouts/Monster-List.md`, lair notes, `content/*.json`, `DM Secrets/...`) is the DM's. A refusal is **404**, the same as a missing file, with `Cache-Control: no-store`; a file that is not everybody's is served `private, no-store` |
| GET | `/srd/...`, `/books/...`, `/monster-profiles/...` | none | SRD files, rulebook PDFs (when mounted), monster profiles |
| GET | `/map-uploads/...` | none | uploaded maps (`X-Content-Type-Options: nosniff`) |
| GET | `/uploads/...` | none | uploaded token pictures, as the image type their extension names (`X-Content-Type-Options: nosniff`); a file without a picture extension: 404 |
| GET | `/saved-heroes/{file}` | none | a saved hero's token picture, named by the list | the picture; 404 |

## Event stream (SSE)

`GET /api/events` sends `data: <JSON>\n\n` lines. Every message has a `type`.

| type | To | Body | When |
|---|---|---|---|
| `hello` | the new screen (and every screen after a backup restore) | `you:{name, connection}`, `game:{id, name, mode}` (and `joinCode`, the DM's screen only), `catalog` (`catalogFor`), `state` (`viewFor` plus `chat` from `chatHistory`) | on connect; after `POST /api/v1/game/backups/{id}/restore` |
| `refused` | the screen that asked to connect, then the stream is closed | `code` (`JOIN_CODE`, `DM_KEY`, `AUTHORING`), `message` | a player without the running game's join code, a DM without its DM key, a player of an authoring game |
| `gameChanged` | every screen, then every stream is closed | `game:{id, title}` | the server left this game for another (Start or Resume on the DM dashboard) |
| `state` | every screen, each its own view | `state`: `viewFor(c)` | after most actions |
| `chat` | the screens that may see the entry | `entry`: `chatFor(entry, c)` | a chat line or roll |
| `chatReset` | every screen | - | campaign reset clears the chat |
| `catalog` | every screen | `catalog`: `catalogFor(c)` | maps, tokens or room setups changed |
| `mapConfiguration` | DM screens | - | a room setup changed: reload it |
| `playerDoorMarkers` | one player's screen | the doors that screen may click | a player's door markers changed without a full state |
| `rulesCatalog` | every screen | `kind` | a custom rules entry changed: fetch that kind again |
| `presence` | every screen | `users`: who is connected | a screen connects or leaves |
| `kicked` | the kicked player's screens | - | the DM's `kick` action; the stream ends (protected mode: their sessions end too) |
| `signedOut` | the screens of a session that ended | - | protected mode: signed out, revoked by the DM, a join code reset or removed, or the session expired; the stream ends |
| `ping` | every screen | - | every 25 s |
| `openGiven` | one player's screen | `id` | a book, note or picture that hero has just found: the screen opens it |

**What a player's view leaves out.** The DM's `state`/`hello` is the whole game. A player's screen gets `viewFor(c)`:

- `tokens`: no hidden token and, where vision applies to the room, none the screen's hero cannot see; monsters without `hp`/`hpMax` (only `down`).
- `init`: each tracker through `playerInit`: hidden and unseen entries removed, `hiddenTurn:true` with `turn:-1` while one of them acts; other heroes' values are sent, monsters' are not.
- `sheets`: `playerSheets`: every hero and companion whole; an NPC or monster sheet only while a shown, seen token of it is on a map, and then only `{id, name, role, limited, hp/hpMax (NPC) or down (monster)}`.
- `turnGuide` (only while a hero is in a fight; the DM is sent every hero, a player their own and the one they play): one row per hero, `{ map, sheetId, tokenId, up, action, bonus, reaction, stuck?, move? }`. `up`: it is its turn. `action`, `bonus` and `reaction`: `""` while available, else how it was used (`attack`, `dash`, `spell`, `hand`). `stuck`: the condition that takes its actions away. `move` (on its own turn): `{ speed, left?, dash? }` in feet.
- `encounterRolls`: only the screen's own pending requests, without DM notes; `monsterCombatRolls`, `revealAreas`, `darknessDoorState`, `liftedExitSeals`, `roomLightState`, `visits`, `progress`, `fought` and campaign details beyond `round` are not sent (from the campaign ledger only the screen's own heroes' candy eaten and held, bottles and absorbed powers, the crushed Tricks and those that wait for the next encounter, and the ending's stage); an initiative tracker's `encounter` number is the DM's; `expedition` is `playerExpedition` (groups, door and lair name, never the monster or twist).
- `groups`: only the chat groups the screen's name is in; `carriedLights`, pins and sketches only as that screen may see them.
- `effects`: the DM's view has `active` (every active effect: `instanceId`, `id`, `name`, `tokenId`, `map`, `target`, `source`, `duration`, `roundsLeft`, `does` (what it does, in words: "+2 AC"), `uses?` (limited uses: `remaining`, `max`, `recovery` and `words`, "2 of 3 uses left, back on a long rest"), `operations`, `stack`, `group`, `removeOn`, `secret?`, `concentration?` (the id of the casting that holds it)), `concentration` (each creature concentrating: `id`, `tokenId`, `map`, `target`, `name`, `visibility`, `since`, `holds` (how many effects it holds) and `saves` (the Constitution saves still asked for: `id`, `dc`, `damage`, `request?`)), `numbers` (per token id: `ac` and `speed` as `{base, value}`, and per roll `{bonus, mode}`) and `ended` (the last 50, each with its `reason` and, while it is known, `tokenId`). A player's view holds public effects only (not secret, on a token that is not hidden) on the tokens that view is sent (so never one its hero cannot see): `onTokens` (token id to the effect names, for the marks on the map) and `active` for the effects on that player's own heroes and companions with `instanceId`, `id`, `name`, `tokenId`, `map`, `target`, `source` (only when it is the DM or a token that view is sent), `duration`, `roundsLeft`, `does` and `uses?`; `concentration` for what that player's own heroes and companions concentrate on (`tokenId`, `target`, `name`, `saves`: how many are asked for), unless it is secret; and `concentrationOn` (token id to the spell's name) for a `named` concentration on a token that view is sent. Others see only the `concentrating` condition the server sets on the token. Never `operations`, `numbers`, `ended` or `secret`, and nothing of another player's hero beyond the names. No key when there is nothing to send.
- `sight` and `explored`: where vision applies, the shape the hero sees and the squares it has seen.
- `chat` (`chatFor`/`chatHistory`): secret rolls and private messages only to the people they are for; named parts filtered by sight.
- `catalog.roomMaterials` (what belongs to each map, from `content/room-materials.json`: `{ kinds, rooms: { <map name>: <lists> }, own }`) is sent to the DM alone, only by a campaign that has the file.
- `areaEvents` (the DM's event statuses, `{ status: { <event id>: "resolved" | "deferred" } }`, in a campaign with `content/area-events.json`) is the DM's alone: a player's view has no such key, and a player's catalog has no `areaEvents` (the checked content of the file: `{ areas: [{ id, title, summary?, events: [...] }], count }`).
- `party` (only while there is something to tell; engine/party-ledger.js): the DM's has `items` (`id`, `name`, `qty`, `note?`, `shown`), `coins`, `stash` (hidden coins), `notes` (session notes) and `goals` (the ids of the goals the players know). A player's has only the shown `items`, the `coins` and `goals` as `[{ title, text?, done }]` for the goals the DM has shown or whose read-aloud was sent: never a hidden thing, hidden coins, a session note or another goal, and no sign that there are any.
- `catalog` (`catalogFor`): without `keptPictures` (the DM's list of the pictures the campaign keeps for the DM, lower-case paths, for the Show buttons under a Reference note), `doors` and `pictures` (the DM's list of a campaign pack's pictures by file name, `[{ name, url }]`, for the note reader's `![[Picture.png]]`); `maps` only the rooms revealed (a numbered lair, or any map of a pack with a `campaign.json` and no door table, once the table, a hero or a rolled group has been in or sent to it), `monsters` empty, `tokens` only the players' own uploaded pictures, `notes` only the `Player Guide` notes. A numbered lair not yet revealed is not named in any form: no `grid`, `gridStyle`, `init` or `tokens` entry of it either. A revealed room or creature stays revealed until a campaign reset (`state.discovered`, the DM's). The `catalog` message is sent again when something new is revealed.

`GET /api/v1/game/state?view=player&hero=<id>` answers exactly that `state` for a hero, so it can be checked without a player's screen.

## Actions (`POST /api/action`)

Body: JSON `{type, ...fields}`, sent with the header `x-connection: <id>` (the screen's id from `hello.you.connection`). The
server takes who sent it, and whether it is the DM, from that connection, never from the body: `dm` below means the sender's
connection is a DM's, and `who` is the connection's name. A request without a known connection is a player under the body's
`who`. `owner` means `who` names the sheet's or token's owner.

Refusals that are told as JSON `{"error":{"code","message"}}`, before anything changes:

- **400** `BAD_REQUEST`: the body is not a JSON object.
- **400** `UNKNOWN_ACTION`: the `type` is not one of the rows below.
- **403** `DM_REQUIRED`: a DM-only action (Who `DM`) from any screen that is not the DM's. Every action whose Who is `DM`
  is in `DM_ACTIONS` in server.js and marked `x-dm-only` in openapi.json (`api-contract.test.js` keeps the three equal), so
  none of them ends in a silent 204 for a player.
- **400** `ACTION_REFUSED`: a refusal the action words itself; the reason is the `message`. Until Phase 7 this was plain
  text.

Most actions save the game and send every screen a new `state`.

Unless a row says otherwise, an action that is carried out saves the game, sends every screen a new `state` and answers 204.
"Silent 204" means a refused request changes nothing and is not told so. The channel of `chat` and `roll` is
`channel` (`public`, `dm`, `to:<name>`, `group:<id>`, as the page sends it) or, without it, `dmOnly: true`, `to` (a name or a list of
names) or `group` (a group's id); a private line whose people cannot be found goes to the DM, never to everybody. `connection` is the screen's id from `hello.you.connection`.

| type | Who | Required fields | Effect | Reply |
|---|---|---|---|---|
| `map` | DM | `url` | Moves the whole party (heroes) to a map, with a chat note. | 204; 200 `{message}` if a lair exit seal blocks. non-DM 403 `DM_REQUIRED` |
| `room` | DM | `id`, `url` | Sends one hero to another map. The DM page shows a `{message}` or error answer to the DM and puts the hero's Room select back on the hero's room. | 204; 200 `{message}` if sealed; non-DM 403 `DM_REQUIRED`; other refusals silent 204 |
| `place` | any | `id` | Puts a hero sheet's token on its room's map (heroes only). | 204; missing or NPC sheet silent 204 |
| `add` | any (DM: `hpMax`, NPC/monster `sheetId`) | `url`, `name`, `kind`, `sheetId?`, `map?`, `x?`, `y?`, `size?`, `hidden?`, `hpMax?` | Adds a token. | 204; 400 at the token limit |
| `move` | DM, a `player` token's mover, or a companion's owner | `id`, `x`, `y`, `drag?`, `dragged?` (DM) | Moves a token; for players a speed-0 condition (grappled, restrained, paralyzed, stunned, unconscious, petrified, exhaustion 5) or speed 0 from an active effect, walls, seals and terrain are checked. Terrain elevation (areas with a height or a slope): a ramp or stairs are walked, a sheer rise is climbed at 2 extra feet of movement per foot, or none extra for a creature with a climbing speed (Phase 16E; added to a player's movement this turn and said in the message), a drop of 10 ft or more posts a DM-only fall request (`fallResolve`), and a flying token lands where the ground reaches its flying height. The DM's drag sends `drag: true` on the way and `dragged: true` where the token is let go: height is worked out once, from where the drag began. | 204; 200 `{message}` when blocked (still broadcasts), or with what terrain and height did (the DM is told a climb's cost or a drop) |
| `playerDoorMarkers` | any non-DM screen under `who` | `connection` | Read only: the door and light markers this screen may use. | 200 `{playerDoors?, ...lights}`; DM or bad connection silent 204; no save |
| `playerLight` | non-DM screen with its token there | `connection`, `map`, `handle`, `lit`, `tokenId` | Turns a visible, reachable room light on or off (reachable: within 5 ft, and the token's height within 5 ft of the ground at the light). | 204; refusals silent 204 |
| `playerDoor` | non-DM screen with its token there | `connection`, `map`, `handle`, `state`, `tokenId` | Opens or closes a visible, reachable door (reachable: within 5 ft, and the token's height within 5 ft of the ground at the door). | 204; 200 `{message}` if locked or the doorway is occupied |
| `thingLook` | non-DM screen whose hero stands next to it | `connection`, `map`, `handle`, `tokenId` | Reads a thing on the map (a book, handout, picture or item) that this screen's hero can see, is within 5 ft of, and that is not hidden or taken. | 200 `{thing: {name, kind, text, pictures}}`, or `{message}` when it cannot be reached; DM silent 204 |
| `thingTake` | non-DM screen whose hero stands next to it | `connection`, `map`, `handle`, `tokenId` | Takes it: an item joins what the hero carries, a book, handout or picture what the hero was given. The DM gets a private chat line. | 200 `{message}`; DM silent 204 |
| `npcCard` | non-DM screen whose hero sees the NPC | `connection`, `npcId` | What a player may know of an NPC token: name, picture, the campaign's player-safe line and, within 5 ft, what this hero can try. | 200 `{npc: {id, name, picture, about, near, options}}` or `{message}`; DM silent 204 |
| `npcDo` | non-DM screen whose hero is within 5 ft of the NPC | `connection`, `npcId`, `key`, `adv?`, `say?` | Tries one of the card's options. A skill rolls the hero's check; the DM and the sender get the line, nobody else. | 200 `{message}`; DM silent 204 |
| `fightCard` | non-DM screen playing a hero | `connection`, `targetId?` | What the hero can do to a monster, a friend or (without `targetId`) itself: plain-worded choices from its own sheet. Never a monster's numbers. | 200 `{card: {targetId, name, picture, health, kind, note, canEnd, choices}}` or `{message}`; DM silent 204 |
| `fightDo` | non-DM screen playing a hero | `connection`, `targetId?`, `key` | Does one choice of the card: the server walks up if needed, rolls, applies damage or healing, marks the turn and tells the room in one sentence. | 200 `{message, card?}`; DM silent 204 |
| `fightReact` | non-DM screen playing a hero | `connection`, `id`, `key` | A creature is leaving (or entering) the hero's reach: swing with a weapon, or `no` to let it go. Uses the reaction. | 200 `{message}`; DM silent 204 |
| `fightDefend` | the hit hero's screen, or the DM | `connection`, `id`, `key` | A hit is waiting: a reaction or feature from the sheet, or `take`. The DM can only take it. | 200 `{message}` |
| `exitAnswer` | non-DM screen playing a hero | `connection`, `id`, `key` | With no DM, a hero at an exit with friends near first chooses how to leave: `ask` (the others are asked who comes) or `quiet` (alone, nobody is told), or `stay`. Asked who comes, the leaver sends `go` or `stay`, the others `join` or `stay`. Also answers "Roll to notice" when a hero goes out of sight: `roll` (the id of `fightAsk.notice`). | 200 `{message}` |
| `exploreDo` | non-DM screen playing a hero | `connection`, `id`, `key` | With no DM, a hero who enters an area is asked "What would you like to do?" (`fightAsk.explore`: `id`, `text`, `options`). The answer is the `key` of one option: an action (`look`, `search`, `read`, `sneak`, `magic`, `tracks`, `nature`, `lore`, `sacred`, or `skill:<Skill>` for another skill the room has a clue for), which makes one roll of its skill and settles the room's clues for that skill; `more` or `back` to turn the list; `close` to put the question away. | 200 `{message}` |
| `farewell` | non-DM screen playing a hero | `connection`, `key` | With no DM, after a campaign's ending: the hero's answer to its last question (`fightAsk.farewell.options`). | 200 `{message}` |
| `joinAnswer` | the group leader's screen | `connection`, `id`, `key` | A hero asked to join the group: `yes` or `no`. | 200 `{message}` |
| `fightSeen` | DM | `id` | Clears one prompt to the DM with its default: tells the table the default answer, or rolls a downed hero's death save. | 204; non-DM 403 `DM_REQUIRED` |
| `doorTry` | non-DM screen playing a hero | `connection`, `handle`, `key` | At a locked door: pick it, force it or cast Knock. The roll goes to the DM, who opens the door or not. | 200 `{message}`; DM silent 204 |
| `monsterGo` | DM | `map` | Plays the turn of the monster that is up: picks the nearest hero, moves, attacks, applies the damage and goes to the next turn. | 200 `{message}`; non-DM 403 `DM_REQUIRED` |
| `autoFight` | DM | `on` | Whether things happen by themselves (on unless switched off): a fight starts when a monster that can see a hero has it in range, a hero attacks or an ambush springs, and ends when the monsters are down, heroes the DM sends to a road meet what its table rolls, and a party's first walked road always has monsters. | 204; non-DM 403 `DM_REQUIRED` |
| `thingAdd` | DM | `map`, `x`, `y`, `kind`, `ref` | Puts a book (Library book id), handout or picture (campaign address) or item (name) on a map. | 204; 200 `{message}` when refused; non-DM 403 `DM_REQUIRED` |
| `thingUpdate` | DM | `id`, `op`, `sheetId?` | Hides or shows a thing on a map, gives it to a hero (`sheetId`), takes it back onto the map, or removes it. | 204; 200 `{message}` when refused; non-DM 403 `DM_REQUIRED` |
| `npcReply` | DM | `id`, `text?` | Answers what a hero asked an NPC: `text` opens on that hero's screen; without it the question is put aside. | 204; 200 `{message}` when refused; non-DM 403 `DM_REQUIRED` |
| `pinRead` | non-DM screen whose hero is on the pin's map | `connection`, `id` | Opens a pinned note the player can see: it is kept for that hero, once, with the campaign's pictures for it. | 200 `{open}` or `{message}`; DM silent 204 |
| `storyRead` | non-DM screen | `connection`, `id` | Says the player closed something the story told them; what comes next may wait for it. | 204 |
| `autoStory` | DM | `on` | Switches the campaign's self-playing story on or off. | 204; non-DM 403 `DM_REQUIRED` |
| `storyPlay` | DM | `id` | Plays a story step now, or again, for every hero on a map. | 204; 200 `{message}` when refused; non-DM 403 `DM_REQUIRED` |
| `storyAnswer` | DM | `id`, `text?`, `done?` | Answers the questions an NPC asked for in the story, or says they are done so the story goes on. | 204; 200 `{message}` when refused; non-DM 403 `DM_REQUIRED` |
| `finale` | DM | `show` | Shows or hides the finale's controls on the DM's screen. | 204; non-DM 403 `DM_REQUIRED` |
| `penaltyUndo` | DM | `id` | Gives back what attacking someone protected cost a hero. | 204; non-DM 403 `DM_REQUIRED` |
| `penaltyApply` | DM | `id`, `what` | Applies the DM's choice after an attack: half, evil, hostile or none. | 204; non-DM 403 `DM_REQUIRED` |
| `update` | any (DM: `hidden`, hit points; `size`, `conds`: DM or a player token) | `id`, `size?`, `hidden?`, `hpMax?`, `hp?`, `conds?` | Edits a token's size, visibility, hit points or conditions. `conds` keeps known condition names once each and one exhaustion level (the last named). The DM lowering a sheetless token's `hp` is damage taken (concentration). | 204; a field the sender may not change is ignored |
| `creatureForm` | DM | `id`, `form?`, `auto?` | Sets a creature's form by hand (`form`: one of its form tags from campaign.json `creatureForms`) or turns its automatic change by region on or off (`auto`). The token keeps its id, hit points, conditions, effects and initiative place; its picture, name and form change, and the log says so. See [campaign authoring](campaign-authoring.md#creatures-with-forms). | 200 `{message}`; 400 unknown token, not a creature with forms, unknown form; non-DM 403 `DM_REQUIRED` |
| `monsterLevel` | DM | `map` or `tokenId`, `level?` | Chooses the level a creature with a [pack profile](campaign-authoring.md#creature-profiles) has its statistics at, for one token or for every such creature in a room. Without `level`: the level a fight in that room has now. Hit points and armor class become the profile's (damage taken stays taken; what it spent stays spent) and the DM's log says so. Reply 200 `{message}`. |
| `monsterPower` | DM | `tokenId`, `power` or `spell`, `spellLevel?`, `undo?` | A creature with a pack profile uses a power or casts a spell of its form. Uses per encounter and the cost in its pools are checked and kept on the token; damage dice are rolled into the DM's log. `undo` takes a power's use back. Reply 200 `{message}`; 400 with the reason it cannot be used. |
| `monsterTrack` | DM | `tokenId`, `temp?`, `pools?`, `used?`, `influence?` | The DM's corrections on a monster token: temporary hit points (any monster token), and for a creature with a pack profile what is left in its pools, how often a power was used, and the influence chosen for a form that takes one. Reply 200 `{message}`. |
| `remove` | any (non-DM: player tokens only) | `id` | Deletes a token and its initiative entries. | 204; a non-DM removing any other token: 403 `DM_REQUIRED` |
| `playing` | any non-DM screen | `connection`, `id` | Records which hero this screen plays and resends its view. | 204, no save; 400 if the connection does not match `who` |
| `team` | DM | `id`, `group` | Sets a hero's expedition group (1-6). | 204 |
| `teamRoom` | DM | `group`, `url` | Sends every hero of that group (1-6) to a room, with their companions. Needs the split party switch. | 204; 200 `{message}` if the group is empty or sealed |
| `travel` | DM | `op`, `group`, `to`, `road`, `status` | One step along the campaign's village paths: `go`, `arrive`, `back`, `set`, or `road` (mark a road). [Village travel](village-travel.md). | 204; 200 `{message}` if the step cannot be taken |
| `autoTravel` | DM | `on` | Whether a player's move through a campaign's exit takes the hero to the other map (on unless `on` is false). [Map exits](map-exits.md). | 204 |
| `guide` | DM | `group`, `step` | Puts a group on a step of the campaign's DM guide. [DM guide](dm-guide.md). | 204; 200 `{message}` if there is no such step |
| `carryLight` | owner or DM | `id`, `source` (`""`/null clears) | Sets or clears the light a hero carries. | 204; 400 missing hero, not owner, bad source |
| `tokenFly` | DM for any token; a player for their own hero, companion or player token | `id`, `feet` (whole feet, -500 to 1000; null or `""` lands), `held` (DM only, `true` to hold aloft a creature that cannot fly now) | Sets a token's flying height above the map's ground level, kept with the game as the token's `fly` and shown to everyone who sees the token. A height at or below the ground under it lands it. Phase 16E: a player may lift a creature off the ground only when it has a flying speed (a built hero's derived speeds, a campaign creature's profile speed line) and, unless it hovers, is not prone, at speed 0 or at 0 hit points; landing is always allowed. The DM may set any height; to put up a creature that cannot fly at that moment the DM sends `held: true` (magic, a rope, a grab), and it is held aloft (`flyHeld: true`, sent to the DM only) until it lands or can fly on its own again. The hold is never automatic, so a creature the DM set flying by hand still falls when it loses its flight. A player's change of height on their own turn in a fight is movement: the feet up or down are added to the turn's movement and the message says them, with the usual warning past the speed. After every action, a flying token that is prone, at speed 0 or at 0 hit points and neither hovers nor is held aloft falls to the ground under it: a fall of 10 ft or more is a DM fall request (`fallResolve`), a shorter one a note in the DM's log, and its player is told it falls. A token's `ground` (the height under it, whole feet, left out at 0) is sent to the DM for every token and to a player for their own tokens only. Phase 16F: on a map with level surfaces a token lands on the surface at or below its height, and records it as its `level` (see `tokenLevel`). | 200 `{message}`; 400 no such token or a bad height; 403 `NOT_YOUR_TOKEN`, or `DM_ONLY` (a player sending `held`); 409 `NO_FLY_SPEED` (a player lifting a creature without a flying speed) or `CANNOT_FLY` (prone, speed 0 or 0 hit points, no hover, and not `held` by the DM) |
| `pinAdd` | DM | `map`, `x`, `y`, `title`, `note` (may be empty), `shown` | Adds a map pin. | 204; 400 bad map, limit or fields; non-DM 403 `DM_REQUIRED` |
| `pinUpdate` | DM | `map`, `id`, `changes` | Edits a pin. | 204; 400 |
| `pinMove` | DM | `map`, `id`, `x`, `y` | Moves a pin. | 204; 400 |
| `pinRemove` | DM | `map`, `id` | Deletes a pin. | 204; 400 |
| `drawingAdd` | DM | `map`, `drawing` | Adds a sketch to a map. | 204; 400 limit or bad drawing |
| `drawingUpdate` | DM | `map`, `id`, `changes` | Edits a sketch. | 204; 400 |
| `drawingMove` | DM | `map`, `id`, `dx`, `dy` | Shifts a sketch. | 204; 400 |
| `drawingRemove` | DM | `map`, `id` | Deletes a sketch. | 204; 400 |
| `drawingsClear` | DM | `map` | Removes every sketch on a map. | 204; 400 bad map |
| `teamsImport` | DM | `teams` | One-time import of group numbers for heroes that have none. | 204; non-DM 403 `DM_REQUIRED`; other refusals silent 204 |
| `chat` | any | `text`, channel fields | Posts a chat line. | 204; sends `chat`, not `state` |
| `group` | any | `name`, `members?` | Starts a group chat (sender plus up to 11 others). | 204; fewer than 2 members silent 204; 400 at the limit |
| `roll` | any (DM: `secret`) | `expr`, `adv?`, `label?`, `secret?`, `crit?`, `sheetId?`, `tokenId?`, `kind?`, `ability?`, `targetId?`, `useEffect?`, `useId?`, `turn?`, channel fields | Rolls dice into chat. On a hero's own turn its attack roll, or the damage of a cantrip the target saves against, marks its action in the turn helper (a new `state`); `turn: false` leaves that out. A critical hit: after a natural 20 on `<hero>: <attack> to hit`, the same sender's next `<hero>: <attack> damage` roll (with or without a bracketed save note) rolls every die twice and adds the modifiers once (`1d8+3` becomes `2d8+3`), once only; another roll of that attack that is not a natural 20 clears it. `crit: true` marks a damage roll as a critical by hand. The chat label then ends `· critical hit: damage dice doubled`. A d20 roll for a token with conditions is rolled under them: the token of `sheetId`, else of the name before the label's `: `, else `tokenId`, else the hero the player's screen plays; the kind from the label (`Strength save`, `Stealth`, `Longsword to hit`), else `kind`/`ability`; `targetId` is an attack's target. The token's active effects count too: their advantage and disadvantage cancel with the conditions', and what they add is added to `expr` (`1d20+5` becomes `1d20+5+1`). The chat entry carries `why`, for a failed save `roll.autoFail`, and for a d20 roll for a creature a `rollId` (a bonus die may be added to it just after, `effectUse`). A secret effect, or one on a hidden token, counts in full but is never named in `why` unless the roll is the DM's `secret` one: `why` gives the mode rolled ("straight roll" when a secret advantage cancels a seen disadvantage) and the public effects, and a DM-only line names the rest. The same goes for the initiative lines and a requested check or save. With `useEffect` (the `instanceId` of a limited-use effect on the rolling token) and `useId` (this use's own id), one use adds the effect's bonus die to the roll (`1d20+1+1d6`, `why` "+1d6 effect Bardic Inspiration"); checked before anything is rolled: the DM or the player of the hero or companion it is on, a use left, a die for that kind of roll, a secret effect only on the DM's `secret` roll (see [effects-engine.md](effects-engine.md#limited-uses-in-play)). | 204; sends `chat`, not `state`; 200 `{ message }` and no roll for a player's attack by an incapacitated token; with `useEffect`: 200 `{ message }` (the uses left) and a new `state`, 200 `{ message }` and no roll for a `useId` already spent, 400 a use that cannot be spent, with the reason |
| `monsterCombatRoll` | DM | `map`, `tokenId`, `sheetId`, `adjustment?`, `acMode?`, `ac?`, `adv?`, `attack?` | Secretly rolls a monster's attack on a hero; damage waits for the DM. A creature with a [pack profile](campaign-authoring.md#creature-profiles) rolls with its own numbers at the level kept on its token (chosen now if the fight has not started); `attack` names which of its attacks (its first when left out) and the record keeps `attackName` and `damageType`. The monster's and the hero's conditions and the monster's active effects count. The Armor Class by `acMode`: `sheet` (the hero's sheet AC under its active effects), `base` (`ac` typed, the hero's active effects added once) or `final` (`ac` used as typed, nothing added); without `acMode`, `base` when `ac` is given, else `sheet`, as before. The record keeps `ac` (the AC used), `acMode`, `acBase` and `acReason` ("AC 14 from the sheet → 16: effect Shield of Faith"); `why` says how effects changed it, and the DM's chat line ends with `acReason`, then, when the hero has cover from the monster, the cover advice ("Cover (advice): half cover, +2 AC and Dexterity saves, from walls"; Phase 16D, never added to the AC). | 204; 400 (also an unknown `acMode`, or `base`/`final` without `ac`) |
| `monsterCombatResolve` | DM | `id`, `amount`, `discard?` | Applies or discards a pending monster attack's damage. Damage to a concentrating creature asks for a Constitution save at DC max(10, half the damage). | 204; 400 |
| `encounterRequest` | DM | `sheetId`, `map`, `bonus`, `dc?`, `adv?`, `label?`, `kind?`, `ability?` (or `hazardId`, `ability`, `dc?`) | Asks a hero's player for a check or hazard save. The answer is rolled under the hero's token conditions and active effects at that moment (`kind`/`ability`, else the label); an automatic failure is `success: false`. | 204; 400 |
| `encounterRespond` | owner or DM | `id` | Rolls the requested check; the result goes to the DM. A concentration save (`label` "Constitution save (concentration)") that fails ends the casting it was asked for, never a newer one. | 204; 400 |
| `encounterCancel` | DM | `id` | Cancels a pending check request. | 204; 400 |
| `fallResolve` | DM | `fallId`, `apply` | Answers a fall request: the DM-only chat entry with `fall` {`id`, `tokenId`, `map`, `feet`, `dice`} posted when a token drops 10 ft or more off a sheer edge, or a flying token without hover falls 10 ft or more out of the air (Phase 16E). `apply: true` rolls the dice on the server (1d6 bludgeoning per full 10 ft, at most 20d6), takes the damage off the creature's sheet (temporary hit points first; its player is told) or its token's hit points, and lays it prone. Anything else dismisses it and nothing changes. Each request is answered once. | 200 `{message}`; 400 already answered or unknown, or the creature left that room; non-DM 403 `DM_REQUIRED` |
| `tokenLevel` | DM | `id`, `feet` (whole feet: one of the levels at the token's place) | Phase 16F: puts a token on another level where the map has more than one surface at its place (the ground under a bridge and the bridge). Kept with the game as the token's `level` (whole feet) and `levelId` (the level surface's id, when it has one), only while it stands where there is more than one surface. A walk keeps a token on its level, and records the level it ends on; a token just put down stands on the top level. The DM is sent every token's `levels` there (the surfaces at its place, whole feet from the lowest up); a player is sent the `level` and `levelId` of their own tokens only, never another token's and never `levels`. | 200 `{message}`; 400 no such token, a flying token, a place with only one level, or no level at that height; non-DM 403 `DM_REQUIRED` |
| `encounterHP` | DM | `map`, `mode`, `amount`, `sheetId` or `tokenId` | Damages or heals one hero or monster token. Damage to a concentrating creature asks for a Constitution save at DC max(10, half the damage). | 204; 400 |
| `sheet` | any (DM: `owner`, role) | `sheet`, `owner?`, `buildRev?` (the revision the guided builder began from) | Creates or replaces a whole sheet; a new hero's token goes on the map. The purse, the experience points and the things from the party (`coins`, `xp`, `carried`) stay as stored: only the party actions change them. | 204; 200 `{stale, id, rev, kept}` when stale; 200 `{message}` when things moved between the hero and the party since `buildRev` and the stored equipment was kept; 400 at the sheet limit; 400 when the build holds more than two hands can (unless its equipment is unchanged from the stored sheet) |
| `sheetPatch` | any (DM: owner and role fields) | `id`, `patch`, `owner?` | Applies only the changed sheet fields. | 204; 400 missing sheet or unknown field |
| `sheetHp` | any | `id`, `mode`, `amount` | Damages or heals a sheet. Damage to a concentrating creature asks for a Constitution save at DC max(10, half the damage). A hero with a player is asked through `encounterRolls` unless its concentration is secret or its token hidden; any other save the DM answers with `concentrationSave`. | 204; 400 |
| `sheetRest` | any | `id` | Long rest on a sheet; active effects on its hero that end on a long rest end. | 204; 400 missing sheet |
| `castSpell` | owner or DM (or the screen playing the hero; a companion's owner) | `id`, `spell`, `way` (`free`, `slot:1` to `slot:9`, `pact`, `once`, `ritual`), `classId?`, `connection?` | A hero casts a spell it has ready: the slot is spent, the chat says so, and in a fight the turn helper marks what the casting time takes. Dice are rolled with `roll`. | 204; 200 `{message}` and nothing spent when the spell is not ready, no slot is left or the hero is incapacitated; 400 missing sheet or another player's hero |
| `sheetClasses` | any | `id`, `classes`, `text?` | Sets class levels and works the sheet out again. | 204; 400 |
| `sheetDelete` | DM, or the sheet's `owner` | `id` | Deletes a sheet with its tokens, exploration and carried light. | 204; anybody else: 403 `DM_REQUIRED` |
| `heroLoad` | a player or the DM | `id`, `owner?` (DM) | Puts a saved hero into the game, rested, with its picture, as the hero of whoever chose it (protected mode: a player's own only). Nothing in the game is replaced. | 200 `{id, message?}` (a hero already in the game: its id and a message); 400 |
| `heroRemove` | DM | `id` | Removes a hero from the saved heroes (heroes in games stay). | 204; non-DM 403 `DM_REQUIRED`; 400 |
| `grid` | DM | `url`, `cols` | Sets or clears a map's grid; that map's vision and exploration start over. | 204; non-DM 403 `DM_REQUIRED` |
| `gridStyle` | DM | `url`, `style` | Sets the grid line colour and strength. | 204; non-DM 403 `DM_REQUIRED`; other refusals silent 204 |
| `kick` | DM | `name` | Disconnects a player's screens (they are sent `kicked`). Protected mode: also ends that player's sessions, so they sign in again. | 204, no `state` |
| `levelUp` | DM | - | Every hero gains a level. | 204; 400 if there are no heroes |
| `levelMine` | non-DM screen playing that hero | `connection`, `sheetId`, optional `classId`, `picks`, `preview` | A hero with enough experience takes the next level; no DM is asked, connected or not. `preview: true` changes nothing and answers `{plan}`: what the level gives and the choices the rules leave to the player, each with a default. `picks` (by the plan's choice keys) are taken where the rules allow them and the defaults fill the rest; `classId` is the class that grows on a hero of several. | 200 `{message, level, again}`, `{plan}` or `{message}` |
| `sheetAdd` | non-DM screen playing that hero, or the DM | `connection`, `id`, `op` (`options`, `add`, `remove`), `entry` or `key` | Add from the rulebooks. `options` answers the lists the hero can add from and what was added. `add` takes `entry.ref` from those lists, or an entry written by hand (`kind`, `name`, `note`, optional `uses {max, recharge}`, spell `level`, skill `expertise`). `remove` takes the `key` of something added this way. Another player's hero is refused. | 200 `{options}` or `{message, done, added}` |
| `expedition` | DM | `teams?`, `groups?` | Rolls the round's expedition dice per group and locks the monster level. | 204; 400 all rounds played or no heroes |
| `embark` | DM | `n` | Sends a door's groups into its lair. | 204; 200 `{message}` if sealed |
| `lairGroupOpen` | DM | `monster`, `map`, `members`, `manual?` | Opens a lair for a chosen group: hidden monsters placed, heroes moved in. | 204; 400; 200 `{message}` if sealed |
| `encounter` | DM | `monster`, `map?`, `groups?`, `fresh?` | Places hidden monsters for a lair with a secret summary. | 204; unknown monster silent 204 |
| `initRoll` | DM | `map` | Rolls initiative for every token on a map. | 204; non-DM 403 `DM_REQUIRED`; other refusals silent 204 |
| `initAsk` | DM | `map` | Rolls for non-heroes and asks players to roll for their heroes. | 204 |
| `initMine` | owner or DM (or the screen playing the hero) | `sheetId`, `connection?` | Rolls initiative for one's own hero. | 204; 200 `{message}` if not one's hero |
| `initFill` | DM | `map` | Rolls for every hero still waiting. | 204 |
| `initAdd` | DM | `map`, `tokenId` | Adds a token to the order. | 204 |
| `initSet` | DM | `map`, `id`, `value` | Sets an initiative value by hand. | 204 |
| `initRemove` | DM | `map`, `id` | Removes an entry from the order. | 204 |
| `initNext` | DM | `map` | Next turn (not while waiting for rolls). | 204 |
| `initPrev` | DM | `map` | Back one turn. | 204 |
| `initDash` | owner or DM | `map`, `tokenId`, `connection?` | Uses Dash for the current turn's token. The turn helper marks a hero's action, except for a rogue or monk of level 2 or more, who may Dash as a bonus action. | 200 `{message}` (also when refused); a Dash sends every screen a new `state` |
| `initMovementRemaining` | owner (non-DM) | `map`, `tokenId`, `connection` | Read only: feet of movement left this turn. | 200 `{message}`; DM or refusal silent 204 |
| `initDone` | any (checked: `sheetId` is the current hero) | `map`, `sheetId` | Ends the current hero's turn. | 204; mismatch silent 204 |
| `turnMark` | owner or DM (or the screen playing the hero) | `map`, `sheetId`, `part` (`action`, `bonus`, `reaction`, `movement`, `dash`), `used`, `connection?` | The turn helper: marks a part of a hero's turn as used or as available again; `dash` with `used` false takes a Dash back. The action, bonus action and movement only on the hero's own turn. A guide: it stops no roll and no move. | 204; 200 `{message}` when the hero is not in a fight there or it is not its turn; 400 another player's hero or an unknown part |
| `initEnd` | DM | `map`, `removeDefeated?` | Ends initiative on a map; active effects that end with the fight, and those waiting for a turn of a creature there, end for every token there. | 204; non-DM 403 `DM_REQUIRED` |
| `removeDefeated` | DM | `map` | Removes defeated campaign monsters from a map. | 204 |
| `campaignReset` | DM | `heroes?` (`"delete"`) | Backs the game up, then starts the campaign over (heroes kept and healed, or deleted); the tokens of `content/game-start.json` are put down again; sends `chatReset`. | 204; 400 if the backup fails |
| `forgetExploration` | DM | `map?`, `heroId?` | Clears explored squares for a map, a hero or everything. | 204 |
| `revealAreaAdd` | DM | `map`, `patch` | Adds an area the DM reveals or hides by hand. | 204; 400 |
| `revealAreaRemove` | DM | `map`, `index` | Removes one such area. | 204; 400 |
| `revealAreasClear` | DM | `map` | Clears those areas on a map. | 204 |
| `campaign` | DM | `round?`, `reset?`, `lock?`, `trust?`, `essences?`, `clues?`, `announce?` | Changes the campaign tracker; can announce the round. | 204; non-DM 403 `DM_REQUIRED` |
| `essenceAdd` | DM | `essence`, `status` (`bottled`/`absorbed`), `holder?` | Adds an Essence to the campaign ledger (engine/campaign-ledger.js): bottled (a hero may carry it) or absorbed by a hero who has not absorbed that type. The tracker's unique bottled list follows the ledger. | 204; 400 with the reason (unknown type, type already absorbed by that hero, the night is over); non-DM 403 `DM_REQUIRED` |
| `essenceChange` | DM | `id`, `status?` (`destroyed`/`faded`), `holder?` | Hands a bottle to another hero (or nobody), smashes or sacrifices it, or ends an absorbed power. | 204; 400 with the reason; non-DM 403 `DM_REQUIRED` |
| `candy` | DM | `heroId`, `source?` (`discovery`: the hidden opening reward, no d4), `d4?`, `d20?`, `d6?` | One Trick-or-Treat roll on the campaign's table (`content/candy.json`); dice not given are rolled by the server. A d4 of 1 or 3 is a Trick, 2 or 4 a Treat. The candy goes into the hero's inventory and does nothing until it is used (`candyUse`). Announced to everyone, with its card. | 204; 400 with the reason (no candy table, dead hero, a die out of range); non-DM 403 `DM_REQUIRED` |
| `essenceUse` | player (own hero), DM | `heroId`, `id` | A hero uses a bottled Essence it carries, or one nobody carries: the Essence becomes absorbed by that hero, and the bottle no longer counts as bottled. Refused for another hero's bottle, a type the hero has already absorbed, a dead hero, or a hero at 0 hit points. Told to everyone. | 204; 400 with the reason (not held by that hero, already used, dead hero, Restoration); 403 for another player's hero |
| `essenceLearn` | player (own hero), DM | `heroId`, `spell`? | The spell an absorbed Essence lets its hero learn, when the Essence's power has a `learn` button (`Power:` line of the campaign's Essence note). Without `spell`: answers the spells to choose from and changes nothing. With `spell` (a spell's id from that list): the spell is added to the hero as `sheetAdd` adds one, once for that Essence, and is taken off again when the power fades. Told to everyone. | 200 `{ options: [{ id, name, level }] }` without `spell`; 200 `{ message, done }` with one; 400 with the reason (no spell to learn, a spell not in the list); 403 for another player's hero |
| `candyUse` | player (own hero), DM | `heroId`, `id` | A hero uses a candy it holds: a Trick is crushed (no target; it joins the shared Tricks ledger and is on every eligible monster of later encounters only, never the fight running now; an encounter is a fight begun on an initiative tracker), a Treat is eaten (its effect goes to the eater). A bonus action in a fight, free outside one. Candy of Restoration is refused: it is fed with `candyFeed`. Told in the log. A player acts only for its own hero (protected: `NOT_YOUR_CHARACTER`), and not while that hero is at 0 hit points; the DM for anyone. | 204; 400 with the reason (not held by that hero, already used, dead hero, Restoration); 403 for another player's hero |
| `candyGive` | player (own hero), DM | `heroId`, `id`, `to` | Hands a held candy to another living hero within 5 feet (a free object interaction; refused when both tokens are on one map and farther apart). The DM may hand on what a dead hero still holds, at any distance. Told in the log. | 204; 400 with the reason (farther than 5 feet, dead hero, not held); 403 for another player's hero |
| `candyFeed` | player (own hero), DM | `heroId`, `id`, `to` | Candy of Restoration fed to a hero at 0 hit points within 5 feet (an action in a fight, free outside one): that hero is back to full hit points, and the candy is spent. Refused for a hero above 0 hit points or a dead hero. | 204; 400 with the reason (not Restoration, not at 0 hit points, farther than 5 feet); 403 for another player's hero |
| `heroFell` | DM | `heroId` | Confirms a hero's death: the Treats the hero has eaten and its absorbed powers are lost; bottles and the candy it still holds stay (the DM hands them on with `essenceChange` and `candyGive`). | 204; 400 with the reason; non-DM 403 `DM_REQUIRED` |
| `heroRevive` | DM | `heroId`, `bottleId?` | Brings a dead hero back at half hit points; `bottleId` sacrifices that bottle (before the summoning only), without it the revival is by magic. | 204; 400 with the reason; non-DM 403 `DM_REQUIRED` |
| `fifthToll` | DM | `types?` (five types when more than five are bottled) | The summoning: needs five distinct bottled types and no fight. Freezes the five types, trust and the monster level, sets the clock to midnight, moves every hero to the summoning room and places the villain hidden there. Rings once. | 204; 400 with the reason (too few types, a fight running, already rung); non-DM 403 `DM_REQUIRED` |
| `campaignEnd` | DM | `outcome` (`victory`/`midnight`/`defeat`; `dawn` comes by itself) | The DM confirms how the night ends: victory once the summoned villain is down (absorbed powers fade), midnight with fewer than five types and no summoning, defeat in the final fight or with every hero dead. | 204; 400 with the reason; non-DM 403 `DM_REQUIRED` |
| `dawnStep` | DM | `by` (`1` or `-1`) | Moves the dawn countdown after the Fifth Toll by one final round: for a fight run without the tracker, or a correction. The summoning room's initiative counts the rounds by itself (each round it reaches that it had not reached before completes one; nothing counts twice). Each completed round is 30 mansion minutes from midnight; the signals at 1, 2, 3, 4 and 5 AM and the last round are said once; the twelfth ends the night with the `dawn` ending unless the villain is down, which stops the countdown. | 204; 400 with the reason (no toll yet, the villain is down, the night is over) |
| `counterplay` | DM | `map`, `step`, `on` | Ticks a step of the lair's counterplay (`content/counterplay.json`, engine/lair-counterplay.js) on or off for the lair's current visit. A step waits for its `after` steps; a round step holds for the room's current initiative round. Completing it tells the DM, in secret, what it does; nothing is applied. Never sent to players. | 204; 400 with the reason |
| `counterplayReset` | DM | `map` | Clears the lair's counterplay ticks for this visit. A campaign reset clears every lair's. | 204; 400 |
| `libraryBook` | DM | `book` (a book's id from `catalog.library`), `op` (`show`, `locate`, `share`, `unshare`, `hide`) | The campaign's Library (campaign.json `library`): shows a book to the players (its cover and title), or shows it as located (found, not yet reachable); shares its manuscript note with them or stops sharing it; or takes it off their shelf (both go). A book already on the shelf is not added twice; its manuscript can be shared only once it is shown and not located. See [campaign authoring](campaign-authoring.md#runtime-paths-and-authoring-folders). | 204; 200 `{message}` when nothing changed (already on the shelf, only located, not in the Library, no manuscript); non-DM 403 `DM_REQUIRED` |
| `grant` | DM | `kind` (`book`, `handout`, `picture`, `item`), `ref` (a book id from `catalog.library`, a handout's or picture's address, or an item's name), `to` (`"all"` or hero ids), `show` (optional) | With `show: true` it only opens on those screens and nothing is given. Otherwise gives or shows it to those players only (`state.granted`, files under `/granted/<token>/`); an item goes into each hero's inventory through the party ledger. |
| `grantTake` | DM | `id` (from `state.grants`) | Takes a given or shown book, handout or picture back. |
| `showContent` | DM | `url` (a campaign file's `/content/...` address), `shown?` (`false` takes it back) | Shows the players a handout (a note `campaign.json` lists under `extraNotes` with `"reveal": "dm"` whose front matter says `visibility: player-open`) or a picture the campaign keeps for the DM (`content/dm-only-pictures.json`). From then on a player's screen may load it and is told of it in `state.handouts` (`[{ kind, name, url, pictures? }]`); the DM's state has `shownContent`. Saved with the game; a campaign reset clears it. | 204; 200 `{message}` when nothing changed (already shown, or not a handout or a kept picture); non-DM 403 `DM_REQUIRED` |
| `areaEvent` | DM | `event` (an event's id from `catalog.areaEvents`), `status` (`available`, `resolved`, `deferred`) | Area events (`content/area-events.json`): marks an event available, resolved or deferred. The DM's state has `areaEvents.status` (event id to `resolved` or `deferred`; an event without an entry is available). Saved with the game; a campaign reset clears it. Never sent to players. See [campaign authoring](campaign-authoring.md#runtime-paths-and-authoring-folders). | 204; 200 `{message}` when nothing changed (the same status, an event the campaign does not have, an unknown status); non-DM 403 `DM_REQUIRED` |
| `areaEventReadAloud` | DM | `event` | Sends the event's read-aloud text to everybody as a chat line. Nothing of an event reaches the players before this. | 204; 200 `{message}` when nothing was sent (no such event, or no read-aloud text of its own); non-DM 403 `DM_REQUIRED` |
| `areaEventCheck` | DM | `event`, `check` (the number of the check in the event's list, from 0), `sheetId` (a hero), `skill?` (one of the check's skills; its first when left out), `adv?` (`adv`/`dis`) | Asks the hero's player for that check, in the hero's own room, through the same roll request as `encounterRequest` (the player answers with `encounterRespond`). The server works out the ability, the DC and the hero's modifier from the check row and the sheet, and names the request by the event's title only: the row's label, trigger and outcomes are never sent to a player. | 204; 200 `{message}` when nothing was asked (no such event, check or hero, or a skill the check does not allow); non-DM 403 `DM_REQUIRED` |
| `partyLoot` | DM | `op` (`add`, `edit`, `show`, `hide`, `remove`), `id?` (not for `add`), `name?`, `qty?`, `note?`, `shown?` (`add`) | The party's list of things. A thing that is added is hidden until the DM shows it (`show`) or gives it to a hero (`partyTake`); `hide` hides it again, `edit` changes its name, number or note, `remove` takes it off the list. Players are told of a thing only when it is shown. | 204; 400 with the reason (200 things at most); non-DM 403 `DM_REQUIRED` |
| `partyCoins` | DM | `op` (`add`, `remove`, `show`), `coins?` (`{cp, sp, ep, gp, pp}`), `shown?`, `hidden?` | The party's purse. Coins that are added are hidden until `show`, unless `shown` is true; `remove` takes coins out of the purse (`hidden` true: out of the hidden ones). | 204; 400 with the reason; non-DM 403 `DM_REQUIRED` |
| `partySplit` | DM | `heroes` (hero ids) | Splits the party's purse evenly between the heroes, each kind of coin for itself; what does not divide stays in the purse. | 204; 400 with the reason (nothing to split); non-DM 403 `DM_REQUIRED` |
| `partyXp` | DM | `heroes` (hero ids), `xp`, `split?` | Awards experience points to each hero, or splits them evenly (`split`). A minus takes points back. A hero counts from at least the points its level starts at. No hero is levelled up: the sheet shows that it can be. | 204; 200 `{message}` (who can level up, what was left over); 400 with the reason; non-DM 403 `DM_REQUIRED` |
| `sessionNote` | DM | `op` (`add`, `edit`, `remove`), `id?` (not for `add`), `date?` (`YYYY-MM-DD`), `title?`, `text?` | The DM's private session notes, saved with the game and kept through a campaign reset. Never sent to a player in any form. | 204; 400 with the reason (100 notes, 4000 characters each, 60000 in all); non-DM 403 `DM_REQUIRED` |
| `goalShow` | DM | `event` (a goal's id from `catalog.areaEvents`), `shown?` (`false` takes it back) | Tells the players of one of the campaign's goals (an area event of the type `Goal`), or takes it back (`shown` false). `areaEventReadAloud` of a goal tells them as well. They see its title, its read-aloud and whether the DM marked it resolved. | 204; 400 when it is no goal of the campaign; non-DM 403 `DM_REQUIRED` |
| `partyTake` | player (own hero), DM | `id`, `sheetId`, `qty?` (all of it when left out) | Moves a thing, or `qty` of it, from the party's list to a hero's equipment: whole or not at all. A player can take only what is shown; the DM can give a hidden thing. | 204; 400 with the reason (no longer in the list, too few left); 403 `NOT_YOUR_CHARACTER` for another player's hero |
| `partyPut` | player (own hero), DM | `sheetId`, `index`, `key` (the row's entry id, or its name), `qty?` | Moves a thing, or `qty` of it, from a hero's equipment to the party's list. `index` and `key` name the row; it moves only while that row is still the same thing. On a sheet filled in by hand the rows are the things that came from the party (`sheet.carried`). | 204; 400 with the reason (no longer on the sheet, too few); 403 `NOT_YOUR_CHARACTER` for another player's hero |
| `partyPurse` | player (own hero), DM | `sheetId`, `op` (`take`, `put`, `spend`), `coins` | A hero's own purse (`sheet.coins`): takes coins from the party's purse, puts them in it, or spends them. | 204; 400 with the reason (too few coins); 403 `NOT_YOUR_CHARACTER` for another player's hero |
| `progress` | DM | `map`, `key`, `done` | Ticks a story-progress item for a map. | 204 |
| `effectApply` | DM | `tokenId`, `effect`, `sourceId?`, `instanceId?`, `secret?` | Puts an active effect on a token (see [effects-engine.md](effects-engine.md#active-effects-in-play)): `effect` is an `effects.js` definition, with `name` for display; `sourceId` is the token it comes from; a repeated `instanceId` changes nothing (checked first). `duration` may be `{ kind: "turn", at: "start" | "end", of: "source" | "target" }`: until the start or end of that creature's next turn (a source token, never the DM). `concentration`: `new` (a new casting by the source token, `concentrationId?` its id) or the id of the source's casting now; the effect is then held by that concentration. Rounds count on the initiative of the room the token is in. Announced in chat, to the DM only when the token is hidden or `secret`. | 200 `{message}` (also for a duplicate or a unique group already there); 400 unknown token, bad definition, an operation or event the tabletop does not run, a conflicting value, 300 active effects; non-DM 403 `DM_REQUIRED` |
| `effectRemove` | DM | `instanceId` | Takes an active effect off; the end and its reason are said and kept. | 204; 200 `{message}` if it had already ended; non-DM 403 `DM_REQUIRED` |
| `effectEvent` | DM | `tokenId`, `event` (`short-rest`, `long-rest`, `death`, `encounter-end`) | Ends the active effects on one token that end on that event; `death` also ends its concentration. | 200 `{message}`; 400 unknown token or event; non-DM 403 `DM_REQUIRED` |
| `concentrationStart` | DM | `tokenId`, `name`, `concentrationId?`, `visibility?` (`secret`, `indicator`, `named`) | The creature starts concentrating on a spell, a new casting (see [effects-engine.md](effects-engine.md#concentration-in-play)): whatever it concentrated on before ends, with every effect it held. | 200 `{message, concentrationId}`; 200 `{message}` for a `concentrationId` started before; 400 unknown token, no name, bad visibility or id; non-DM 403 `DM_REQUIRED` |
| `concentrationEnd` | DM | `tokenId` | Ends a creature's concentration: every effect it holds comes off every target, saves still asked for are cancelled, the chip comes off. | 200 `{message}`; 400 unknown token; non-DM 403 `DM_REQUIRED` |
| `concentrationSave` | DM | `tokenId`, `saveId?`, `passed?` or `bonus?` | Answers a Constitution save damage asked for (the oldest without `saveId`): `passed` as rolled at the table, or 1d20 + `bonus` rolled here under the token's conditions and effects. A failure ends the concentration; an answer for a casting that has ended changes nothing. | 200 `{message}`; 400 unknown token, bonus outside -20 to 30; non-DM 403 `DM_REQUIRED` |
| `concentrationShow` | DM | `tokenId`, `visibility` | Who is told of a creature's concentration. | 200 `{message}`; 400 unknown token or visibility; non-DM 403 `DM_REQUIRED` |
| `effectSecret` | DM | `instanceId`, `secret` (true or false) | Marks an active effect secret (the DM alone is told of it; players are sent nothing of it) or public (its name to players who can see the token, the whole of it to the owner of the hero or companion it is on). Made public, it is announced to those who can see the token. | 200 `{message}` (also when it was already so or has ended); 400 `secret` not a boolean; non-DM 403 `DM_REQUIRED` |
| `effectUse` | DM, or the player of the hero or companion the effect is on | `instanceId`, `useId`, `rollId?` | Spends one use of a limited-use effect. A bonus die needs `rollId`: the `rollId` of a roll's chat entry, or `latest` for the newest roll of the creature the effect is on; only that creature's newest roll, made in the last 2 minutes, takes it, once per effect, said in a line of its own (`rollOf`: the roll's id) with the new total and the natural d20 unchanged. A spell or ability use is said in chat. The effect must be public for a player (not secret, its token not hidden). An effect whose uses are not regained ends with its last use. A `useId` already spent by the same sender on the same effect changes nothing; one used by someone else or for another effect is refused. | 200 `{message}` with the uses left (and the new total); 200 `{message}` for a `useId` already spent; 400 ended, not the sender's, no limited uses or none left, a bonus die without a roll to go on or with one that is too old, not the newest or already has it, with the reason |
| `customAdd` | any | `entry` | Adds a custom rules-catalog entry. | 204; 400 bad entry |
| `customEdit` | its creator (by `who`) or DM | `id`, `entry` | Edits a custom entry. | 204; 400 |
| `customRemove` | its creator (by `who`) or DM | `id` | Removes a custom entry. | 204; 400 |

An unknown `type` is refused 400 `UNKNOWN_ACTION` (above).
