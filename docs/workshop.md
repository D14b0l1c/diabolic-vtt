# The Workshop

The Workshop is where homebrew files (items, spells, monsters and more, made by you or sent by somebody) will be checked,
reviewed and added to a game. It is still being built. **Today it cannot read a file**: it only answers what it can do, and it
is off unless you switch it on.

## Switching it on

Set `DVTT_WORKSHOP=1` in `.env` and run `docker compose up -d` again (the server's own setting is `WORKSHOP=1`). Take the line
out and start again to switch it off. It stores nothing, so switching it on or off changes no game, hero or campaign.

## For programs

The routes are under `/api/v1/workshop/`, and that is their only name. `/api/workshop/...` and `/api/v1/v1/workshop/...` are
404, and so is every one of these addresses while the Workshop is off.

`GET /api/v1/workshop/capabilities` answers a connected screen (`x-connection`) or, in protected mode, a signed-in session:

```json
{ "version": 1, "role": "dm", "game": "g-1a2b3c4d5e", "operations": ["capabilities"], "kinds": [], "formats": [] }
```

`kinds` and `formats` list what files can really be checked by this server, so both are empty for now. Read them instead of
guessing from the app's version.

- Who asks, and for which game, comes from the open screen or the session, never from the request's own words. A screen of a
  game that is no longer running is refused with 409 `STALE_CONNECTION`.
- In protected mode a player may ask what the Workshop can do; every other Workshop address is the DM's.
- Every answer, a refusal included, carries `X-Request-Id`, made by the server for that request. Refusals have the shape every
  other route has (see [the API](api.md)).

The existing ways to bring something in stay as they are: a campaign ZIP, a saved game and a file of room setups each keep
their own import.
