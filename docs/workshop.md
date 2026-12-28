# The Workshop

The Workshop is where homebrew files (items, spells, monsters and more, made by you or sent by somebody) will be checked,
reviewed and added to a game. It is still being built. **Today it can take a file and tell what kind of file it is, but it
cannot read the entries or add them to a game**, and there is no screen for it yet. It is off unless you switch it on.

## Switching it on

Set `DVTT_WORKSHOP=1` in `.env` and run `docker compose up -d` again (the server's own setting is `WORKSHOP=1`). Take the line
out and start again to switch it off. Switching it on or off changes no game, hero or campaign.

## What happens to a file

A file somebody sends waits in a place of its own, `<DATA_DIR>/workshop-imports/`. No game reads it, no browser can fetch it, and
it is in no campaign or saved-game backup. Only the DM of the game it was sent in can see or delete it. Each file is looked at in a
separate worker, one at a time, so a large one does not hold up the table.

| Limit | |
|---|---|
| One file | 10 MB, JSON at most 32 levels deep, 20 seconds and 256 MB of memory to look at it |
| Waiting to be checked | 2 for a game, 10 in all |
| Kept | 20 for a game, 60 in all; each for a day after it was last sent, and never longer than a week |

Files past their time are deleted when the server starts and every hour, also while the Workshop is off. A check that was cut short,
because the server stopped or the table changed game, says so, and the same file can be sent again. You may delete the folder
while the server is stopped: only files nobody has used yet are lost.

## For programs

The routes are under `/api/v1/workshop/`, and that is their only name. `/api/workshop/...` and `/api/v1/v1/workshop/...` are
404, and so is every one of these addresses while the Workshop is off.

`GET /api/v1/workshop/capabilities` answers a connected screen (`x-connection`) or, in protected mode, a signed-in session:

```json
{ "version": 1, "role": "dm", "game": "g-1a2b3c4d5e", "operations": ["capabilities", "imports"], "kinds": [], "formats": [] }
```

`kinds` and `formats` list what files can really be checked by this server, so both are empty for now. Read them instead of
guessing from the app's version.

- Who asks, and for which game, comes from the open screen or the session, never from the request's own words. A screen of a
  game that is no longer running is refused with 409 `STALE_CONNECTION`.
- In protected mode a player may ask what the Workshop can do; every other Workshop address is the DM's.
- Every answer, a refusal included, carries `X-Request-Id`, made by the server for that request. Refusals have the shape every
  other route has (see [the API](api.md)).

To send a file, as the DM:

1. `POST /api/v1/workshop/imports` with `{"purpose":"content","fileName":"harbor.json","declaredBytes":4096}` and an `Idempotency-Key`
   header, new for every file: 201 with the import and its `Location`. The same key and request again gives the same import.
2. `PUT /api/v1/workshop/imports/{id}/file` with the bytes: 202. 429 `QUEUE_FULL` says in `Retry-After` when to try again.
3. `GET /api/v1/workshop/imports/{id}` until `state` is `inspected` or `failed`.
4. `DELETE /api/v1/workshop/imports/{id}` when it is no longer needed: 204.

`inspected` means the look at the file finished, not that the file is good. `family` says what it is (`homebrew-json`, `csv`, or something
that belongs elsewhere: `zip`, `map-setup`, `saved-game`, `campaign-rules`, `unknown`), and an `error` among its `findings` says why it cannot
be used. A finding is `{severity, code, path, message}`; `path` is a JSON Pointer, empty for the whole file. `failed` has an `error` with
`retryable`: when it is true, send the same bytes again.

The existing ways to bring something in stay as they are: a campaign ZIP, a saved game and a file of room setups each keep
their own import.
