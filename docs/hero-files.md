# Hero files

A hero can be saved as a file and brought into another Diabolic VTT. The file is `<name>.hero.json`.

## Using it

Open **Load a saved hero** (a player on **My hero**, the DM under **Characters**).

- **Save as file**, beside a hero, downloads its file.
- **Bring in a hero file or sheet PDF** reads one. You see the hero's name, class and level first; nothing is kept until you tap **Add to the saved heroes**. The hero is then in the list: tap it to play it.

**Bring in a hero file or sheet PDF** also takes the fillable [5e character sheet PDF](sheet-pdf.md).

The [Character Builder](character-builder.md) page saves and reads the same files with no game running.

The server a file goes to works the numbers out again from the hero's choices.

Nothing is replaced. When the server already has a hero with that identity and the two differ, the one from the file comes in beside it as a copy. The very same hero is not added twice.

## What is in the file

The whole sheet as it travels between games ([saved heroes](saved-heroes.md#what-travels-and-what-does-not)): the guided builder's choices, abilities, skills, attacks, spells, the hero's own equipment, experience points, story boxes and **notes**, and the token picture. Read the notes before you give the file to somebody.

The table's own entries that a hero of the guided builder uses (**Add your own...**, or a campaign's) go along with their numbers, so the sword still hits as hard. Their descriptions stay behind, and the other table's lists are not changed. The page names them when you save the file: nothing on record says their maker allows sharing them, so ask first.

Not in the file: the player's name, the game's name, damage, used slots, coins and things from the party, and what a campaign's books gave the hero.

## When something is missing

A hero may use an item, spell or feat that is neither in the file nor on the server. Each is named before anything is saved. **Bring in without it** leaves it out, and you choose something else in the guided builder; **Cancel** keeps nothing. Something with the same name is never put in its place.

These are refused, with the reason: a file that is not a hero file, one made by a newer version, and a hero made for other rules than this server plays. A refused file is not changed.

## For developers

`app/engine/hero-file.js` writes, reads and checks the file; `add` in `app/engine/saved-heroes.js` keeps the hero.

```json
{ "kind": "diabolic-vtt-hero", "formatVersion": 1, "ruleset": "5e-2014", "app": "1.1.0", "exportedAt": "...", "attribution": "...",
  "hero": { "id": "...", "name": "...", "build": { } },
  "picture": { "type": "image/png", "data": "<base64>" } }
```

- `GET /api/saved-heroes/{id}/file` and `POST /api/saved-heroes/import?step=check|apply[&without=1]` ([API](api.md)).
- `attribution` is the SRD 5.1 credit, for the names and short rules a sheet repeats; it is not read back.
- `content` lists the table's and campaign's entries in the build: `{ id, name }`, with room for `source`, `release` and `license`. An entry without a `license` has no permission on record.
- The ruleset is written as `5e-2014`; `dnd-5e-2014` is read as the same rules.
- `formatVersion` goes up only when an older version could misread the file. A new optional field does not change it.
- Entries of the table or a campaign are written into `hero.build.custom`, which the rules engine reads before the server's own lists. Saved heroes are stored the same way from their next change on, so such a hero keeps its items in another game of the same server too.
- A quick-made or hand-filled hero has no build to carry entries in; its numbers travel as they are written on the sheet.
