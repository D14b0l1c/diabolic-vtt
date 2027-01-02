# The library of the builders

What is made with a builder is kept on the server, apart from every game and campaign, until somebody adds a copy of it to one. The [Monster Builder](monster-builder.md#the-monster-builder-page) and the [Homebrew Builder](homebrew-builder.md) use it. Heroes are kept with the [saved heroes](saved-heroes.md), which the same switch puts in the database too, and maps in [the map library](map-library.md).

It is off unless the server is started with `BUILDERS=1` (`DVTT_BUILDERS=1` in `.env` with Docker Compose). Switching it on makes the server's [database](engineering/sqlite-foundation.md) in the data folder, or uses the one that is there, whether the games are kept in files or in the database. When the database cannot be opened, the builders say that nothing can be kept, and games run as before. [A backup of the whole installation](backup-and-restore.md) holds the library.

- `app/engine/builder-library.js` has the rules: checking, versions, copies, adding once. It is given a store and knows no files, SQL or HTTP. `app/storage/builders.js` is that store: it opens the database when the server starts, and closes it when the server stops.
- `app/engine/builder-kinds.js` says for each kind how it is checked and how a copy goes into a campaign or a game. A new kind is one more object there.
- The routes are under `/api/builder` ([API](api.md)). They need the DM dashboard's authority and refuse a player's screen.

## A record

`{ kind, id, name, owner?, shared?, dmOnly?, data, own?, origin?, rev, createdAt, updatedAt }`

- `data` is the `data` of one entry of a homebrew file, and `id` can be that entry's id. The id is made of the first name and does not change with a rename.
- `own` is what its maker keeps with it (`notes`, `role`, `shelf`). Notes and role go into a campaign or a game with a copy, and never into a file. `shelf` is the name the thing is filed under on the [Homebrew Builder's page](homebrew-builder.md#under-a-creators-name): it stays in the library, and another DM is not told it. A save that gives `own` changes only what it names.
- `origin` (`source`, `author`, `license`, `attribution`) stays with it and with its copies.
- `owner` is the DM whose it is; without it, the DM who runs the server. It is private until its owner has [shared it](shared-homebrew.md), and only the owner changes, shares or deletes it. The routes tell the owner's name as `keeper` to anybody else.
- `rev` counts up with every save. A save or delete names the `rev` it was opened with; an older one is refused, so that two screens never overwrite each other.

## Adding a copy

Every request to add carries an `operationId`; sent twice, it is done once. A copy for a game that is not open waits in the library as it was, and goes in when the game is opened. Then a name that is taken is given to it as "... copy". A copy for a campaign goes into the campaign and into the Create sessions of it whose DM is asking, so that saving such a session does not take it out again.

A game keeps its copies in the saved game (monsters in `builderCreatures`, up to 200; everything else in `builderEntries`, up to 1,000), so they are in its backups and stay when the library's own is changed or deleted.
