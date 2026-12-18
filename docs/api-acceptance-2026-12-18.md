# API acceptance, 2026-12-18 (Phase 7)

The evidence for the open Phase 7 items (finalize API development and integration) of the [roadmap](roadmap.md). Branch
`dev/api-finalize`, built on main `90223b8e`. The roadmap is ticked separately, after review. The contract is
[api.md](api.md) and `app/openapi.json` (1.1.0); versions and deprecation are in
[versioning.md](versioning.md#the-http-api-v1-and-its-deprecation-policy); who may do what is in
[security-model.md](security-model.md).

## Summary

| # | Item | State | Evidence |
| --- | --- | --- | --- |
| 1 | Audit every endpoint and action | Done | the inventory below, made from `openapi.json`, which the contract test keeps equal to server.js and `ROUTES` |
| 2 | Versioning | Done | `API-Version: 1` on every `/api` answer, `/api/version` `api:"1"`, `Deprecation` and `Warning` on deprecated use; [versioning.md](versioning.md#the-http-api-v1-and-its-deprecation-policy); `api-contract.test.js` |
| 3 | Request and response schemas | Done | every route and all 116 actions described; `x-auth-need` on every operation; `api-contract.test.js` (routes, `ROUTES` and `DM_ACTIONS` in step; live answers match their schemas) |
| 4 | Validation and error responses | Done (outliers fixed) | one shape `{"error":{"code","message"}}` on every `/api` refusal; every page caller reads it; the route and action sweeps check it |
| 5 | API coverage of the engine | Verified | the engine list below: every capability is reached by an action or a route, or is an internal library |
| 6 | Campaign import and export | Done (gap closed) | `POST /api/library/import?step=check`; `api-contract.test.js` "the import check step" |
| 7 | Integration and security testing | Done | `security/action-sweep.test.js` (every action by role), `route-sweep` checks the error shape, `api-contract.test.js` (10 tests) |
| 8 | Documentation | Done | api.md and openapi.json; `api-doc.test.js`, `openapi.test.js` and `api-contract.test.js` keep them equal to the code |
| 9-10 | DM and player controls are server-authoritative | Verified, one gap fixed | the controls audit below; `control-authority.test.js` |
| 11 | Unused or duplicate controls | Done | `#wizRuleset` was shown but never read: it is read now; nothing removed (below) |
| 12 | UI regression and usability | Done | browser pass on both campaigns, DM and player (below) |

## 2. Versioning

- The HTTP API is **v1**. `/api/v1/<route>` is the same route as `/api/<route>`; the `/api/v1/game/...` routes have no
  older name. Every `/api` answer carries `API-Version: 1`, and `GET /api/version` says `"api":"1"`.
- `info.version` in openapi.json (now 1.1.0) is the description's own version: a minor step for anything added or
  described better, a major step only with a new API version.
- Within v1 a route, field or code may be added; nothing a page or script relies on is removed or changes meaning. What
  would break a caller waits for `/api/v2/`, with v1 kept alongside for at least one release.
- Deprecated use is answered as before plus `Deprecation: true` and a `Warning` naming what to send instead: the DM named
  by `x-role` and `x-name` without `x-connection` (trusted mode), and `key=` in the address of `/api/events`. The list is
  in [api.md](api.md#deprecated).

## 3-4. Schemas and errors

Every refusal of every `/api` route is `{"error":{"code","message"}}` (a few add `details`). Before Phase 7 these answered
plain text or shapes of their own; each was changed, and its page callers with it:

| Where | Was | Now |
| --- | --- | --- |
| DM map tools (cover, area, hero preview, darkness door, exit seal, room light, map configuration, map setups, elevation) | text 400, 403, 404, 409 | `BAD_REQUEST`, `DM_REQUIRED`, `NO_TOKEN`, `ROOM_REVISION_CONFLICT`, `BAD_STEP`, `IMPORT_FAILED` |
| map upload and map manage | text | `BAD_MAP`, `NAME_TAKEN`, `NO_MAP`, `NO_START_MAP`, `BAD_ACTION`, `MAP_MANAGE_FAILED`, `MAP_DELETE_FAILED`, `STORE_FAILED`, `MAP_COUNT_LIMIT`, `MAP_BYTES_LIMIT` |
| picture upload | text | `BAD_PICTURE`, `STORE_FAILED`, `UPLOAD_COUNT_LIMIT`, `UPLOAD_BYTES_LIMIT` |
| an action's own refusal | text 400 | 400 `ACTION_REFUSED`, the sentence in `message` |
| rules catalog | `{"error":"sentence"}` | `NO_ENTRY`, `UNKNOWN_KIND`, `RULES_UNAVAILABLE` |
| local model routes | `{"ok":false,"code":"bad-model"}` refusals | `BAD_MODEL`, `BAD_PROMPT`, `BUSY`, `DM_REQUIRED` (results, 200 and 202, unchanged) |
| any body over its cap | text 413 | `TOO_LARGE` |
| an address that cannot be read, a handler that fails | text 400, 500 | `BAD_ADDRESS`, `SERVER` |
| an `/api` address no route answers | the page file fallback | 404 `NOT_FOUND`; another method 405 `METHOD_NOT_ALLOWED` with `Allow` |

The page shows the same words as before: `refusalText` (app.js) reads the message of the new shape and the text of the
old, and every caller that showed a refusal uses it (14 client files). The words of each refusal are unchanged.

Bug fixed on the way: seven campaign ledger actions (`essenceAdd`, `essenceChange`, `candy`, `heroFell`, `heroRevive`,
`fifthToll`, `campaignEnd`) were DM-only by their own check but answered a player with a silent 204. They are in
`DM_ACTIONS` now and answer 403 `DM_REQUIRED` like the other 72 DM actions. Nothing a player screen sends changed.

Found in the browser pass: `pinAdd` was described with `note` and `shown` optional, but the server has always required
both (the pin tests say so). The description and api.md now say they are required.

## 1. Inventory: routes

From `app/openapi.json`; `api-contract.test.js` fails when a server route, an openapi path or a `ROUTES` row is missing
from the others. Need: `public` anyone; `player` a joined screen (in protected mode a player or DM session); `dm` the DM's
connection (trusted mode) or session (protected mode). Errors are the codes of the one shape, by status.

| Method | Path | Need | Security | Body | Success | Errors |
| --- | --- | --- | --- | --- | --- | --- |
| GET | `/api/events` | player | none (x-dm-key) | - | 200 |  |
| GET | `/api/health` | public | none | - | 200 | 503 |
| GET | `/api/version` | public | none | - | 200 |  |
| GET | `/api/openapi.json` | public | none | - | 200 |  |
| GET | `/api/docs` | public | none | - | 200 |  |
| GET | `/api/v1/game/state` | dm | dmConnection | - | 200 | 400 BAD_VIEW; 403 DM_REQUIRED; 404 NO_HERO; 405 METHOD_NOT_ALLOWED |
| GET | `/api/v1/game/backups` | dm | dmConnection | - | 200 | 403 DM_REQUIRED; 405 METHOD_NOT_ALLOWED |
| POST | `/api/v1/game/backups` | dm | dmConnection | - | 201 | 403 DM_REQUIRED; 405 METHOD_NOT_ALLOWED; 507 BACKUP_FAILED |
| POST | `/api/v1/game/backups/import` | dm | dmConnection | application/json | 201 | 400 BAD_BACKUP; 403 DM_REQUIRED; 405 METHOD_NOT_ALLOWED; 413 TOO_LARGE; 507 BACKUP_FAILED |
| GET | `/api/v1/game/backups/{id}` | dm | dmConnection | - | 200 | 400 BAD_ID; 403 DM_REQUIRED; 404 NOT_FOUND; 405 METHOD_NOT_ALLOWED |
| POST | `/api/v1/game/backups/{id}/restore` | dm | dmConnection | - | 200 | 400 BAD_ID; 403 DM_REQUIRED; 404 NOT_FOUND; 405 METHOD_NOT_ALLOWED; 409 BAD_BACKUP; 507 BACKUP_FAILED/SAVE_FAILED |
| GET | `/api/guest-name` | player | none | - | 200 |  |
| GET | `/api/catalog` | player | none or dmConnection | - | 200 |  |
| GET | `/api/rules-catalog` | player | none | - | 200 | 400 UNKNOWN_KIND; 500 RULES_UNAVAILABLE |
| GET | `/api/rules-catalog/entry` | player | none | - | 200 | 404 NO_ENTRY |
| POST | `/api/action` | player | none or dmConnection | application/json | 200, 204 | 400 BAD_REQUEST/UNKNOWN_ACTION/ACTION_REFUSED; 403 DM_REQUIRED/NOT_YOUR_CHARACTER/JOIN_REQUIRED/NOT_YOUR_TOKEN/DM_ONLY; 409 FEATURE_OFF/STALE_CONNECTION/NO_FLY_SPEED/CANNOT_FLY; 413 TOO_LARGE |
| POST | `/api/upload` | player | none | image/png, image/jpeg, image/webp, image/gif | 200 | 400 BAD_PICTURE; 413 TOO_LARGE; 500 STORE_FAILED; 507 UPLOAD_COUNT_LIMIT/UPLOAD_BYTES_LIMIT |
| GET | `/api/cover` | dm | dmConnection | - | 200 | 403 DM_REQUIRED; 404 NO_TOKEN |
| GET | `/api/area` | dm | dmConnection | - | 200 | 400 BAD_REQUEST; 403 DM_REQUIRED |
| GET | `/api/hero-preview` | dm | dmConnection | - | 200 | 400 BAD_REQUEST; 403 DM_REQUIRED |
| POST | `/api/darkness-door` | dm | dmConnection | application/json | 204 | 400 BAD_REQUEST; 403 DM_REQUIRED; 413 TOO_LARGE |
| POST | `/api/exit-seal` | dm | dmConnection | application/json | 204 | 400 BAD_REQUEST; 403 DM_REQUIRED; 413 TOO_LARGE |
| POST | `/api/room-light-state` | dm | dmConnection | application/json | 200 | 400 BAD_REQUEST; 403 DM_REQUIRED; 413 TOO_LARGE |
| GET | `/api/map-configuration` | dm | dmConnection | - | 200 | 400 BAD_REQUEST; 403 DM_REQUIRED |
| POST | `/api/map-configuration` | dm | dmConnection | application/json | 200 | 400 BAD_REQUEST; 403 DM_REQUIRED; 409 ROOM_REVISION_CONFLICT; 413 TOO_LARGE |
| GET | `/api/elevation-ground` | dm | dmConnection | - | 200 | 400 BAD_REQUEST; 403 DM_REQUIRED |
| GET | `/api/map-setups/export` | dm | dmConnection | - | 200 | 400 BAD_REQUEST; 403 DM_REQUIRED |
| GET | `/api/map-setups/status` | dm | dmConnection | - | 200 | 400 BAD_REQUEST; 403 DM_REQUIRED |
| POST | `/api/map-setups/import` | dm | dmConnection | application/json | 200 | 400 BAD_STEP; 403 DM_REQUIRED; 413 TOO_LARGE; 500 IMPORT_FAILED |
| POST | `/api/map-manage` | dm | dmConnection | application/json | 204 | 400 BAD_ACTION/MAP_MANAGE_FAILED; 403 DM_REQUIRED; 404 NO_MAP; 409 NAME_TAKEN/NO_START_MAP; 413 TOO_LARGE; 500 MAP_DELETE_FAILED |
| POST | `/api/map-upload` | dm | dmConnection | image/png, image/jpeg, image/webp | 200 | 400 BAD_MAP; 403 DM_REQUIRED; 409 NAME_TAKEN; 413 TOO_LARGE; 500 STORE_FAILED; 507 MAP_COUNT_LIMIT/MAP_BYTES_LIMIT |
| GET | `/api/local-ai/status` | dm | dmConnection | - | 200 | 403 DM_REQUIRED |
| POST | `/api/local-ai/test` | dm | dmConnection | application/json | 200 | 400 BAD_MODEL/BAD_PROMPT/BAD_REQUEST; 403 DM_REQUIRED; 409 BUSY; 413 TOO_LARGE; 500 SERVER |
| POST | `/api/local-ai/pull` | dm | dmConnection | application/json | 202 | 400 BAD_MODEL/BAD_REQUEST; 403 DM_REQUIRED; 409 BUSY; 413 TOO_LARGE; 500 SERVER |
| GET | `/api/auth/session` | public | none | - | 200 |  |
| POST | `/api/auth/login` | public | none | application/json | 200 | 400 BAD_REQUEST; 401 BAD_CREDENTIALS; 404 AUTH_OFF; 413 TOO_LARGE; 429 RATE_LIMITED |
| POST | `/api/auth/logout` | public | none | - | 200 | 404 AUTH_OFF |
| GET | `/api/auth/players` | dm | sessionCookie or bearerSession | - | 200 | 401 AUTH_REQUIRED; 403 DM_REQUIRED; 404 AUTH_OFF |
| POST | `/api/auth/players` | dm | sessionCookie or bearerSession | application/json | 200 | 400 BAD_REQUEST/BAD_NAME/BAD_ACTION; 401 AUTH_REQUIRED; 403 DM_REQUIRED; 404 NO_PLAYER/AUTH_OFF; 409 NAME_TAKEN; 413 TOO_LARGE |
| GET | `/api/auth/sessions` | dm | sessionCookie or bearerSession | - | 200 | 401 AUTH_REQUIRED; 403 DM_REQUIRED; 404 AUTH_OFF |
| POST | `/api/auth/sessions` | dm | sessionCookie or bearerSession | application/json | 200 | 400 BAD_REQUEST/BAD_ACTION; 401 AUTH_REQUIRED; 403 DM_REQUIRED; 404 AUTH_OFF; 413 TOO_LARGE |
| GET | `/api/games/running` | dm | none | - | 200 | 405 METHOD_NOT_ALLOWED |
| GET | `/api/join` | dm | none | - | 200 | 404 NO_GAME; 405 METHOD_NOT_ALLOWED; 429 TOO_MANY |
| GET | `/api/library/campaigns` | dm | none (x-dm-key) | - | 200 | 403 DM_REQUIRED; 405 METHOD_NOT_ALLOWED |
| POST | `/api/library/campaigns` | dm | none (x-dm-key) | application/json | 201 | 400 BAD_CAMPAIGN/BAD_REQUEST; 403 DM_REQUIRED; 405 METHOD_NOT_ALLOWED; 413 TOO_LARGE |
| POST | `/api/library/campaigns/rename` | dm | none (x-dm-key, x-game-key) | application/json | 200 | 400 BAD_NAME/BAD_REQUEST; 403 DM_REQUIRED/DM_KEY_REQUIRED; 404 NO_CAMPAIGN; 405 METHOD_NOT_ALLOWED; 409 READ_ONLY_CAMPAIGN/DM_SEATED; 413 TOO_LARGE; 500 LIBRARY_FAILED |
| POST | `/api/library/campaigns/duplicate` | dm | none (x-dm-key, x-game-key) | application/json | 201 | 400 BAD_NAME/BAD_REQUEST; 403 DM_REQUIRED/DM_KEY_REQUIRED; 404 NO_CAMPAIGN; 405 METHOD_NOT_ALLOWED; 409 BAD_CAMPAIGN/DM_SEATED; 413 TOO_LARGE; 500 LIBRARY_FAILED; 507 LIBRARY_FAILED |
| POST | `/api/library/campaigns/delete` | dm | none (x-dm-key, x-game-key) | application/json | 200 | 400 BAD_REQUEST; 403 DM_REQUIRED/DM_KEY_REQUIRED; 404 NO_CAMPAIGN; 405 METHOD_NOT_ALLOWED; 409 READ_ONLY_CAMPAIGN/CAMPAIGN_IN_USE/DM_SEATED; 413 TOO_LARGE; 500 LIBRARY_FAILED |
| GET | `/api/games` | dm | none (x-dm-key) | - | 200 | 403 DM_REQUIRED; 405 METHOD_NOT_ALLOWED |
| POST | `/api/games` | dm | none (x-dm-key, x-game-key) | application/json | 201 | 403 DM_REQUIRED; 404 NO_CAMPAIGN; 405 METHOD_NOT_ALLOWED; 409 GAME_IN_PROGRESS/DRAFT_CAMPAIGN/READ_ONLY_CAMPAIGN/DM_SEATED; 413 TOO_LARGE; 507 SAVE_FAILED |
| POST | `/api/games/{id}/resume` | dm | none (x-dm-key, x-game-key) | - | 200 | 403 DM_REQUIRED/DM_KEY_REQUIRED; 404 NO_GAME; 405 METHOD_NOT_ALLOWED; 409 GAME_IN_PROGRESS/DM_SEATED; 507 SAVE_FAILED |
| GET | `/api/games/{id}` | dm | none (x-dm-key, x-game-key) | - | 200 | 403 DM_REQUIRED/DM_KEY_REQUIRED; 404 NO_GAME; 405 METHOD_NOT_ALLOWED |
| POST | `/api/games/{id}/rename` | dm | none (x-dm-key, x-game-key) | application/json | 200 | 400 BAD_NAME/BAD_REQUEST; 403 DM_REQUIRED/DM_KEY_REQUIRED; 404 NO_GAME; 405 METHOD_NOT_ALLOWED; 409 DM_SEATED; 413 TOO_LARGE; 500 LIBRARY_FAILED |
| POST | `/api/games/{id}/duplicate` | dm | none (x-dm-key, x-game-key) | application/json | 201 | 400 BAD_NAME/BAD_REQUEST; 403 DM_REQUIRED/DM_KEY_REQUIRED; 404 NO_GAME; 405 METHOD_NOT_ALLOWED; 409 DM_SEATED; 413 TOO_LARGE; 500 LIBRARY_FAILED; 507 SAVE_FAILED/LIBRARY_FAILED |
| POST | `/api/games/{id}/delete` | dm | none (x-dm-key, x-game-key) | application/json | 200 | 400 BAD_REQUEST; 403 DM_REQUIRED/DM_KEY_REQUIRED; 404 NO_GAME; 405 METHOD_NOT_ALLOWED; 409 GAME_OPEN/GAME_IN_USE/ROOT_GAME/DM_SEATED; 413 TOO_LARGE; 500 LIBRARY_FAILED; 507 SAVE_FAILED/LIBRARY_FAILED |
| POST | `/api/games/{id}/save-to-library` | dm | none (x-dm-key, x-game-key) | - | 200 | 403 DM_REQUIRED/DM_KEY_REQUIRED; 404 NO_GAME; 405 METHOD_NOT_ALLOWED; 409 NOT_AUTHORING/NOT_RUNNING/READ_ONLY_CAMPAIGN/TEMPLATE_CHANGED; 500 SAVE_FAILED |
| POST | `/api/games/{id}/dm-key` | dm | none (x-dm-key) | - | 200 | 403 DM_REQUIRED/PASSPHRASE_REQUIRED; 404 NO_GAME; 405 METHOD_NOT_ALLOWED; 409 ROOT_GAME |
| GET | `/api/creator` | dm | dmConnection | - | 200 | 400; 403; 405; 409 |
| GET | `/api/creator/validate` | dm | dmConnection | - | 200 | 400; 403; 405; 409 |
| POST | `/api/creator/settings` | dm | dmConnection | application/json | 200 | 400; 403; 405; 409; 413 |
| POST | `/api/creator/creature` | dm | dmConnection | application/json | 200 | 400; 403; 405; 409; 507 |
| POST | `/api/creator/creature/remove` | dm | dmConnection | application/json | 200 | 400; 403; 404; 405; 409 |
| POST | `/api/creator/picture` | dm | dmConnection | image/* | 200 | 400; 403; 405; 409; 413; 415 |
| POST | `/api/creator/picture/remove` | dm | dmConnection | application/json | 200 | 400; 403; 404; 405; 409 |
| POST | `/api/creator/handout` | dm | dmConnection | application/json | 200 | 400; 403; 405; 409; 413 |
| POST | `/api/creator/handout/remove` | dm | dmConnection | application/json | 200 | 400; 403; 404; 405; 409 |
| POST | `/api/creator/event` | dm | dmConnection | application/json | 200 | 400; 403; 405; 409 |
| POST | `/api/creator/event/remove` | dm | dmConnection | application/json | 200 | 400; 403; 404; 405; 409 |
| POST | `/api/creator/goal` | dm | dmConnection | application/json | 200 | 400; 403; 404; 405; 409; 507 |
| POST | `/api/creator/rule` | dm | dmConnection | application/json | 200 | 400; 403; 404; 405; 409; 507 |
| POST | `/api/creator/rule/remove` | dm | dmConnection | application/json | 200 | 400; 403; 404; 405; 409 |
| GET | `/api/library/validate` | dm | none (x-dm-key) | - | 200 | 400; 403; 404; 405 |
| GET | `/api/library/export` | dm | none (x-dm-key) | - | 200 | 400; 403; 404; 405 |
| POST | `/api/library/import` | dm | none (x-dm-key) | application/zip | 200, 201 | 400; 403; 405; 413; 422 |

## 1. Inventory: actions (`POST /api/action`)

116 action types, 79 of them the DM's. Every action can also answer 400 `BAD_REQUEST` (no body or no `type`), 400
`UNKNOWN_ACTION`, 400 `ACTION_REFUSED` (its own reason), 401 in protected mode when nobody is signed in, and 409
`FEATURE_OFF` when its campaign feature is off. The fields are the request's; each schema in openapi.json has the types.

| Type | Who | Required | Optional | Answer |
| --- | --- | --- | --- | --- |
| `map` | DM only (403 DM_REQUIRED) | `url` | - | 204; 200 `{message}` if a lair exit seal blocks. non-DM 403 `DM_REQUIRED`. |
| `room` | DM only (403 DM_REQUIRED) | `id`, `url` | - | 204; 200 `{message}` if sealed; non-DM 403 `DM_REQUIRED`; other refusals silent 204. |
| `place` | any | `id` | - | 204; missing or NPC sheet silent 204. |
| `add` | any (DM: hpMax, NPC/monster sheetId) | `url`, `name`, `kind` | `sheetId`, `map`, `x`, `y`, `size`, `hidden`, `hpMax` | 204; 400 at the token limit. |
| `move` | DM, a player token's mover, or a companion's owner | `id`, `x`, `y` | `drag`, `dragged` | 204; 200 `{message}` when blocked (still broadcasts), or with what terrain and height did (for the DM: a climb's cost or a drop). |
| `playerDoorMarkers` | any non-DM screen under who | `connection` | - | 200 `{playerDoors?, ...lights}`; DM or bad connection silent 204; no save. |
| `playerLight` | non-DM screen with its token there | `connection`, `map`, `handle`, `lit`, `tokenId` | - | 204; refusals silent 204. |
| `playerDoor` | non-DM screen with its token there | `connection`, `map`, `handle`, `state`, `tokenId` | - | 204; 200 `{message}` if locked or the doorway is occupied. |
| `update` | any (DM: hidden, hit points; size, conds: DM or a player token) | `id` | `size`, `hidden`, `hpMax`, `hp`, `conds` | 204; a field the sender may not change is ignored. |
| `creatureForm` | DM only (403 DM_REQUIRED) | `id` | `form`, `auto` | 200 `{message}`; 400 unknown token, a token that is no creature with forms, an unknown form or a bad field; non-DM 403 `DM_REQUIRED`. |
| `monsterLevel` | DM only (403 DM_REQUIRED) | - | `map`, `tokenId`, `level` | 200 `{message}`; 400 no creature with a profile, or a level outside 1-20; non-DM 403 `DM_REQUIRED`. |
| `monsterPower` | DM only (403 DM_REQUIRED) | `tokenId` | `power`, `spell`, `spellLevel`, `undo` | 200 `{message}`; 400 a token with no profile, a power or spell it does not have at its level and form, one already used, or a cost it cannot |
| `monsterTrack` | DM only (403 DM_REQUIRED) | `tokenId` | `temp`, `pools`, `used`, `influence` | 200 `{message}`; 400 a token that is no monster, a value out of range, or pools/used/influence for a token with no profile or no level yet;  |
| `remove` | any (non-DM: player tokens only) | `id` | - | 204; a non-DM removing any other token: 403 `DM_REQUIRED`. |
| `playing` | any non-DM screen | `connection`, `id` | - | 204, no save; 400 if the connection does not match `who`. |
| `team` | DM only (403 DM_REQUIRED) | `id`, `group` | - | 204. |
| `teamRoom` | DM only (403 DM_REQUIRED) | `group`, `url` | - | 204; 200 `{message}` if the group has no heroes or a sealed exit holds. |
| `carryLight` | owner or DM | `id` | `source` | 204; 400 missing hero, not owner, bad source. |
| `tokenFly` | DM, or the token's own player | `id` | `feet`, `held` | 200 `{message}`; 400 no such token or a bad height; 403 `NOT_YOUR_TOKEN` or `DM_ONLY`; 409 `NO_FLY_SPEED` or `CANNOT_FLY`. |
| `tokenLevel` | DM only (403 DM_REQUIRED) | `id`, `feet` | - | 200 `{message}`; 400 no such token, a flying token, only one level there, or no level at that height; non-DM 403 `DM_REQUIRED`. |
| `fallResolve` | DM only (403 DM_REQUIRED) | `fallId` | `apply` | 200 `{message}`; 400 already answered or unknown, or the creature left that room; non-DM 403 `DM_REQUIRED`. |
| `pinAdd` | DM only (403 DM_REQUIRED) | `map`, `x`, `y`, `title` | `note`, `shown` | 204; 400 bad map, limit or fields; non-DM 403 `DM_REQUIRED`. |
| `pinUpdate` | DM only (403 DM_REQUIRED) | `map`, `id`, `changes` | - | 204; 400. |
| `pinMove` | DM only (403 DM_REQUIRED) | `map`, `id`, `x`, `y` | - | 204; 400. |
| `pinRemove` | DM only (403 DM_REQUIRED) | `map`, `id` | - | 204; 400. |
| `drawingAdd` | DM only (403 DM_REQUIRED) | `map`, `drawing` | - | 204; 400 limit or bad drawing. |
| `drawingUpdate` | DM only (403 DM_REQUIRED) | `map`, `id`, `changes` | - | 204; 400. |
| `drawingMove` | DM only (403 DM_REQUIRED) | `map`, `id`, `dx`, `dy` | - | 204; 400. |
| `drawingRemove` | DM only (403 DM_REQUIRED) | `map`, `id` | - | 204; 400. |
| `drawingsClear` | DM only (403 DM_REQUIRED) | `map` | - | 204; 400 bad map. |
| `teamsImport` | DM only (403 DM_REQUIRED) | `teams` | - | 204; non-DM 403 `DM_REQUIRED`; other refusals silent 204. |
| `chat` | any | `text` | `to`, `group`, `dmOnly` | 204; sends `chat`, not `state`. |
| `group` | any | `name` | `members` | 204; fewer than 2 members silent 204; 400 at the limit. |
| `roll` | any (DM: secret) | `expr` | `adv`, `label`, `sheetId`, `tokenId`, `kind`, `ability`, `targetId`, `useEffect`, `useId`, `secret`, `to`, `group`, `dmOnly`, `turn` | 204; sends `chat`, not `state`. With `useEffect`: 200 `{ message }` (the uses left) and a new `state`; 200 `{ message }` and no roll for a ` |
| `monsterCombatRoll` | DM only (403 DM_REQUIRED) | `map`, `tokenId`, `sheetId` | `adjustment`, `ac`, `acMode`, `adv`, `attack` | 204; 400 (also an unknown `acMode`, or `base`/`final` without `ac`). |
| `monsterCombatResolve` | DM only (403 DM_REQUIRED) | `id`, `amount` | `discard` | 204; 400. |
| `encounterRequest` | DM only (403 DM_REQUIRED) | `sheetId` | `map`, `bonus`, `dc`, `adv`, `label`, `hazardId`, `ability`, `kind` | 204; 400. |
| `encounterRespond` | owner or DM | `id` | - | 204; 400. |
| `encounterCancel` | DM only (403 DM_REQUIRED) | `id` | - | 204; 400. |
| `encounterHP` | DM only (403 DM_REQUIRED) | `map`, `mode`, `amount` | `sheetId`, `tokenId` | 204; 400. |
| `sheet` | any (DM: owner, role) | `sheet` | `buildRev`, `owner` | 204; 200 `{stale, id, rev, kept}` when stale; 200 `{message}` when the equipment was kept (`buildRev`); 400 at the sheet limit. |
| `sheetPatch` | any (DM: owner and role fields) | `id`, `patch` | `owner` | 204; 400 missing sheet or unknown field. |
| `sheetHp` | any | `id`, `mode`, `amount` | - | 204; 400. |
| `sheetRest` | any | `id` | - | 204; 400 missing sheet. |
| `castSpell` | owner or DM (or the screen playing the hero; a companion's owner) | `id`, `spell`, `way` | `classId`, `connection` | 204; 200 `{message}` and nothing spent when the spell is not ready, no slot is left or the hero is incapacitated; 400 missing sheet or anoth |
| `sheetClasses` | any | `id`, `classes` | `text` | 204; 400. |
| `sheetDelete` | DM, or the sheet's owner | `id` | - | 204; anybody else: 403 `DM_REQUIRED`. |
| `grid` | DM only (403 DM_REQUIRED) | `url`, `cols` | - | 204; non-DM 403 `DM_REQUIRED`. |
| `gridStyle` | DM only (403 DM_REQUIRED) | `url`, `style` | - | 204; non-DM 403 `DM_REQUIRED`; other refusals silent 204. |
| `kick` | DM only (403 DM_REQUIRED) | `name` | - | 204, no `state`. |
| `levelUp` | DM only (403 DM_REQUIRED) | - | - | 204; 400 if there are no heroes. |
| `expedition` | DM only (403 DM_REQUIRED) | - | `teams`, `groups` | 204; 400 all rounds played or no heroes. |
| `embark` | DM only (403 DM_REQUIRED) | `n` | - | 204; 200 `{message}` if sealed. |
| `lairGroupOpen` | DM only (403 DM_REQUIRED) | `monster`, `map`, `members` | `manual` | 204; 400; 200 `{message}` if sealed. |
| `encounter` | DM only (403 DM_REQUIRED) | `monster` | `map`, `groups`, `fresh` | 204; unknown monster silent 204. |
| `initRoll` | DM only (403 DM_REQUIRED) | `map` | - | 204; non-DM 403 `DM_REQUIRED`; other refusals silent 204. |
| `initAsk` | DM only (403 DM_REQUIRED) | `map` | - | 204. |
| `initMine` | owner or DM (or the screen playing the hero) | `sheetId` | `connection` | 204; 200 `{message}` if not one's hero. |
| `initFill` | DM only (403 DM_REQUIRED) | `map` | - | 204. |
| `initAdd` | DM only (403 DM_REQUIRED) | `map`, `tokenId` | - | 204. |
| `initSet` | DM only (403 DM_REQUIRED) | `map`, `id`, `value` | - | 204. |
| `initRemove` | DM only (403 DM_REQUIRED) | `map`, `id` | - | 204. |
| `initNext` | DM only (403 DM_REQUIRED) | `map` | - | 204. |
| `initPrev` | DM only (403 DM_REQUIRED) | `map` | - | 204. |
| `initDash` | owner or DM | `map`, `tokenId` | `connection` | 200 `{message}` (also when refused); a Dash sends every screen a new `state`. |
| `initMovementRemaining` | owner (non-DM) | `map`, `tokenId`, `connection` | - | 200 `{message}`; DM or refusal silent 204. |
| `initDone` | any (checked: sheetId is the current hero) | `map`, `sheetId` | - | 204; mismatch silent 204. |
| `turnMark` | owner or DM (or the screen playing the hero) | `map`, `sheetId`, `part`, `used` | `connection` | 204; 200 `{message}` when the hero is not in a fight there or it is not its turn; 400 another player's hero or an unknown part. |
| `initEnd` | DM only (403 DM_REQUIRED) | `map` | `removeDefeated` | 204; non-DM 403 `DM_REQUIRED`. |
| `removeDefeated` | DM only (403 DM_REQUIRED) | `map` | - | 204. |
| `campaignReset` | DM only (403 DM_REQUIRED) | - | `heroes` | 204; 400 if the backup fails. |
| `forgetExploration` | DM only (403 DM_REQUIRED) | - | `map`, `heroId` | 204. |
| `revealAreaAdd` | DM only (403 DM_REQUIRED) | `map`, `patch` | - | 204; 400. |
| `revealAreaRemove` | DM only (403 DM_REQUIRED) | `map`, `index` | - | 204; 400. |
| `revealAreasClear` | DM only (403 DM_REQUIRED) | `map` | - | 204. |
| `campaign` | DM only (403 DM_REQUIRED) | - | `round`, `reset`, `lock`, `trust`, `essences`, `clues`, `announce` | 204; non-DM 403 `DM_REQUIRED`. |
| `progress` | DM only (403 DM_REQUIRED) | `map`, `key`, `done` | - | 204. |
| `customAdd` | any | `entry` | - | 204; 400 bad entry. |
| `customEdit` | its creator (by who) or DM | `id`, `entry` | - | 204; 400. |
| `customRemove` | its creator (by who) or DM | `id` | - | 204; 400. |
| `effectApply` | DM only (403 DM_REQUIRED) | `tokenId`, `effect` | `sourceId`, `instanceId`, `secret`, `concentration`, `concentrationId` | 200 `{message}`; 400 unknown token, bad or unsupported effect, conflict, limit, a turn of the source's with the DM as source, concentration  |
| `effectRemove` | DM only (403 DM_REQUIRED) | `instanceId` | - | 204; 200 `{message}` if it had already ended; non-DM 403 `DM_REQUIRED`. |
| `effectEvent` | DM only (403 DM_REQUIRED) | `tokenId`, `event` | - | 200 `{message}`; 400 unknown token or event; non-DM 403 `DM_REQUIRED`. |
| `effectSecret` | DM only (403 DM_REQUIRED) | `instanceId`, `secret` | - | 200 `{message}`, also when it was already so or has ended; 400 `secret` not true or false; non-DM 403 `DM_REQUIRED`. |
| `effectUse` | owner or DM | `instanceId`, `useId` | `rollId` | 200 `{message}` with the uses left (and the new total); 200 `{message}` for a `useId` already spent (nothing changes); 400 a use that cannot |
| `concentrationStart` | DM only (403 DM_REQUIRED) | `tokenId`, `name` | `concentrationId`, `visibility` | 200 `{message, concentrationId}`; 200 `{message}` for a `concentrationId` started before (nothing changes); 400 unknown token, no name, bad  |
| `concentrationEnd` | DM only (403 DM_REQUIRED) | `tokenId` | - | 200 `{message}`; 400 unknown token; non-DM 403 `DM_REQUIRED`. |
| `concentrationSave` | DM only (403 DM_REQUIRED) | `tokenId` | `saveId`, `passed`, `bonus` | 200 `{message}`; 400 unknown token or a bonus outside -20 to 30; non-DM 403 `DM_REQUIRED`. |
| `concentrationShow` | DM only (403 DM_REQUIRED) | `tokenId`, `visibility` | - | 200 `{message}`; 400 unknown token or visibility; non-DM 403 `DM_REQUIRED`. |
| `libraryBook` | DM only (403 DM_REQUIRED) | `book`, `op` | - | 204; 200 `{message}` when nothing changed (already on the shelf, only located, not in the Library, no manuscript); non-DM 403 `DM_REQUIRED`. |
| `showContent` | DM only (403 DM_REQUIRED) | `url` | `shown` | 204; 200 `{message}` when nothing changed (already shown, or not a handout or a kept picture); non-DM 403 `DM_REQUIRED`. |
| `areaEvent` | DM only (403 DM_REQUIRED) | `event`, `status` | - | 204; 200 `{message}` when nothing changed (the same status, an event the campaign does not have, an unknown status); non-DM 403 `DM_REQUIRED |
| `areaEventReadAloud` | DM only (403 DM_REQUIRED) | `event` | - | 204; 200 `{message}` when nothing was sent (an event the campaign does not have, or one with no read-aloud text of its own); non-DM 403 `DM_ |
| `areaEventCheck` | DM only (403 DM_REQUIRED) | `event`, `check`, `sheetId` | `skill`, `adv` | 204; 200 `{message}` when nothing was asked (no such event, check or hero, or a skill the check does not allow); non-DM 403 `DM_REQUIRED`. |
| `partyLoot` | DM only (403 DM_REQUIRED) | `op` | `id`, `name`, `qty`, `note`, `shown` | 204; 400 with the reason (200 things at most); non-DM 403 `DM_REQUIRED`. |
| `partyCoins` | DM only (403 DM_REQUIRED) | `op` | `coins`, `shown`, `hidden` | 204; 400 with the reason; non-DM 403 `DM_REQUIRED`. |
| `partySplit` | DM only (403 DM_REQUIRED) | `heroes` | - | 204; 400 with the reason (nothing to split); non-DM 403 `DM_REQUIRED`. |
| `partyXp` | DM only (403 DM_REQUIRED) | `heroes`, `xp` | `split` | 204; 200 `{message}` (who can level up, what was left over); 400 with the reason; non-DM 403 `DM_REQUIRED`. |
| `sessionNote` | DM only (403 DM_REQUIRED) | `op` | `id`, `date`, `title`, `text` | 204; 400 with the reason (100 notes, 4000 characters each, 60000 in all); non-DM 403 `DM_REQUIRED`. |
| `goalShow` | DM only (403 DM_REQUIRED) | `event` | `shown` | 204; 400 when it is no goal of the campaign; non-DM 403 `DM_REQUIRED`. |
| `partyTake` | player (own hero), DM | `id`, `sheetId` | `qty` | 204; 400 with the reason (no longer in the list, too few left); 403 `NOT_YOUR_CHARACTER` for another player's hero. |
| `partyPut` | player (own hero), DM | `sheetId`, `index`, `key` | `qty` | 204; 400 with the reason (no longer on the sheet, too few); 403 `NOT_YOUR_CHARACTER` for another player's hero. |
| `partyPurse` | player (own hero), DM | `sheetId`, `op`, `coins` | - | 204; 400 with the reason (too few coins); 403 `NOT_YOUR_CHARACTER` for another player's hero. |
| `essenceAdd` | DM only (403 DM_REQUIRED) | `essence`, `status` | `holder` | 204; 400 with the reason (unknown type, type already absorbed by that hero, the night is over); non-DM 403 `DM_REQUIRED`. |
| `essenceChange` | DM only (403 DM_REQUIRED) | `id` | `status`, `holder` | 204; 400 with the reason; non-DM 403 `DM_REQUIRED`. |
| `candy` | DM only (403 DM_REQUIRED) | `heroId` | `source`, `d4`, `d20`, `d6` | 204; 400 with the reason (no candy table, dead hero, a die out of range); non-DM 403 `DM_REQUIRED`. |
| `candyUse` | player (own hero), DM | `heroId`, `id` | - | 204; 400 with the reason (not held by that hero, already used, dead hero, Restoration); 403 for another player's hero. |
| `candyGive` | player (own hero), DM | `heroId`, `id`, `to` | - | 204; 400 with the reason (farther than 5 feet, dead hero, not held); 403 for another player's hero. |
| `candyFeed` | player (own hero), DM | `heroId`, `id`, `to` | - | 204; 400 with the reason (not Restoration, not at 0 hit points, farther than 5 feet); 403 for another player's hero. |
| `heroFell` | DM only (403 DM_REQUIRED) | `heroId` | - | 204; 400 with the reason; non-DM 403 `DM_REQUIRED`. |
| `heroRevive` | DM only (403 DM_REQUIRED) | `heroId` | `bottleId` | 204; 400 with the reason; non-DM 403 `DM_REQUIRED`. |
| `fifthToll` | DM only (403 DM_REQUIRED) | - | `types` | 204; 400 with the reason (too few types, a fight running, already rung); non-DM 403 `DM_REQUIRED`. |
| `campaignEnd` | DM only (403 DM_REQUIRED) | `outcome` | - | 204; 400 with the reason; non-DM 403 `DM_REQUIRED`. |
| `dawnStep` | DM only (403 DM_REQUIRED) | `by` | - | 204; 400 with the reason (no toll yet, a missing by or one other than 1 or -1, no final round to take back, the villain is down, the night i |
| `counterplay` | DM only (403 DM_REQUIRED) | `map`, `step`, `on` | - | 204; 400 with the reason. |
| `counterplayReset` | DM only (403 DM_REQUIRED) | `map` | - | 204; 400. |

## 5. Engine capabilities and the API

Every module in `app/engine/` was checked for a way in:

- **Reached by actions**: effects, concentration, conditions, combat movement, movement, terrain and terrain cost, flight,
  elevation, door interaction, darkness doors, one-way passages, lair exit seals, lair counterplay, carried light, room
  light state, reveal areas, exploration, map pins, map drawings, map regions, area events, campaign ledger, party ledger,
  turn guide, creature forms, creature profiles, hero spells, character build, goal rules.
- **Reached by routes**: hero preview, area (3D areas), map configuration, map setup bundle, lint and status, vision check,
  map grid, rules catalog, campaign creator, campaign export and package, campaign manifest and theme, game library,
  content catalog, the local model helper, authentication and authorization.
- **Internal libraries, intentionally without a route**: the 2014 rules modules (abilities, backgrounds, classes, class
  options, multiclass, races, spellcasting, subclasses), reached through `derive-sheet` and `build-sheet` when a sheet is
  saved or built; `vision`, `vision-runtime`, `vision-elevation` and `sight-shape` (the server works out what each screen
  is sent; a screen never asks); `picture-url` (address checks); `legacy-level` (old saves on load); `exploration-store`
  (storage under exploration).
- **Not an engine capability**: a short rest with hit dice is a DM ruling at the table; there is nothing to expose.
- **API-only on purpose**: `customEdit` and `customRemove` (custom rules catalog entries; the Creator edits them in its own
  draft) and `drawingMove` (no page control moves a drawing yet). They stay: tests and scripts use them.

## 6. Campaign import and export

| What | Routes | State |
| --- | --- | --- |
| Library campaigns | `GET /api/library/<id>/export` (ZIP), `POST /api/library/import` | gap closed: `?step=check` checks a ZIP without storing it (a scratch folder, removed at once) |
| Game backups | `/api/games/<id>/backups`: list, create, import, download, restore | complete; covered by the backup tests |
| Map setups | `/api/map-setups/export`, `/api/map-setups/import?step=check` or `apply` | complete |
| A game into the library | `/api/games/<id>/save-to-library` | complete |

## 9-11. Controls audit

Every control on the DM and player screens was followed to the request it sends:

- **No control changes shared state only on its own screen.** Every change of the game goes through an action or a
  route and comes back in `state`.
- **Fixed**: `+ Blank sheet` put the new sheet in the screen's own list before the server answered, and a refused sheet
  (the game is full) stayed listed until the next state. It leaves the list at once now (`control-authority.test.js`,
  which fails on the old handler).
- **Local by design**: the lair combat guide's preparation checklist, panel layout, folds and the map view.
- **Kept, noted**: the token card's damage sends the new hit points (`update`), so two screens hurting one token at the
  same moment keep the later number. A relative action would change gameplay, not the API, so it is left for later.
- **Unused**: `#wizRuleset` (the wizard's Rules choice) was shown and never read; the request named the 2014 rules
  itself. The wizard reads it now (there is one choice, so nothing changes). No control was removed: the overlapping DM
  controls sit in different panels for different moments and are kept.
- No page sends an action the server lacks.

## 12. Browser pass

Two servers of this branch on ports 30698 (Halloween) and 30699 (Winter Wonderland), each with its own temporary data
folder; one DM tab and one player tab in Chrome.

| Campaign | Screen | Checked | Result |
| --- | --- | --- | --- |
| Halloween | DM | dashboard Join and Continue; the map, Scene panel and campaign tracker; vision on for the room; an action refusal shown as a toast (`That character sheet is no longer in the game.`); an `/api/area` refusal read by `refusalText`; `API-Version: 1` | as before; no console errors |
| Halloween | player | join; a hero sheet; `I got hurt` (server and DM agree at 9 of 10); `levelUp` and `candy` refused 403 with the toast `Only the DM can do that.`; `/api/v1/game/state` 403 `DM_REQUIRED` | as before; no console errors |
| Winter Wonderland | DM | dashboard; the map; Combat tab and Roll initiative; a pin refusal shown as a toast; picture upload, map upload and map manage refusals read as their sentences; an unknown `/api` address 404 `NOT_FOUND` | as before; no console errors; the pin schema mismatch found and fixed |
| Winter Wonderland | player | join; a hero sheet; `campaignEnd` refused 403 with the toast | as before; no console errors |

## Risks to live play

- A script outside the page that read refusals as plain text reads JSON now; the page itself reads both shapes.
- A player screen that sent one of the seven ledger actions got a silent 204 and now gets 403 with a toast; no player
  control sends them.
