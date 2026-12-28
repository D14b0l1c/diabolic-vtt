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

The table's own entries that a hero of the guided builder uses (**Add your own...**, or a campaign's) go along with their numbers, so the sword still hits as hard. Their descriptions stay behind, and the other table's lists are not changed. Where the hero has homebrew from a collection, the file says which collection and version, with its license and credit. When you save the file, the page names what you may not pass on, or what nobody has said anything about: ask the maker first.

Not in the file: the player's name, the game's name, damage, used slots, coins and things from the party, and what a campaign's books gave the hero.

The page that takes a file in shows each collection and its credit. When your game has another version of the same collection, it says so, and the hero keeps the numbers it came with.

## What a character has

One standard for every way in: a hero file holds these fields, and a [character sheet PDF](sheet-pdf.md) is read into them. This is the fifth edition (2014) sheet.

**Needed.** A hero file without it is refused.

- Name, up to 40 letters. From a PDF it is asked for; skipped, the hero is called "New hero".

**Asked for.** When a PDF leaves one empty or unclear, you fill it in or skip it, and what is used instead is said.

| What | Example | Used when skipped |
| --- | --- | --- |
| Class and level | Rogue 3, or Fighter 2 / Wizard 3 | the words on the sheet, without spell buttons |
| Strength, Dexterity, Constitution, Intelligence, Wisdom, Charisma | 14 (the score, not the bonus) | 10, or the likely reading of an unclear one |
| Armor Class | 15 | worked out from the armor on the sheet, else 10 |
| Hit points, the highest number | 24 | the average of the class and level, else 10 |
| Speed in feet | 30 | 30 |
| Bonus to hit and damage of a known weapon | 5 and 1d8+3 slashing | worked out from the hero's numbers |
| A weapon or spell whose name is nearly one the game knows | Daggr: is it Dagger? | the name as it is written |

**Optional.** A hero can do without these. From a PDF, the first four can be filled in under "Not found, and not needed" when they are empty; so can the numbers of an attack the game does not know.

- Race, background, alignment, equipment.
- Trained saves and skills, attacks, spells, hit dice, experience points.
- Proficiencies and languages, features, personality, looks, allies, backstory, treasure, notes.
- A picture (hero files only).

A hero file is not asked about: what it leaves out has the plain numbers above (10, 10 and 30, level 1).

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

A hero filled in by hand has its numbers on the sheet and no `build`. This is a whole file; only `kind`, `formatVersion`, `ruleset` and the hero's `name` are needed:

```json
{ "kind": "diabolic-vtt-hero", "formatVersion": 1, "ruleset": "5e-2014",
  "hero": { "name": "Odo Fenn", "cls": "Cleric 3", "classes": [{ "classId": "cleric", "level": 3 }], "race": "Dwarf", "background": "Acolyte", "alignment": "Neutral Good",
    "abil": { "str": 14, "dex": 12, "con": 14, "int": 10, "wis": 16, "cha": 8 }, "saves": { "wis": true, "cha": true }, "skills": { "Medicine": 1, "Religion": 1 },
    "ac": 18, "hpMax": 24, "speed": 25, "hitDice": "3d8", "xp": 900,
    "attacks": [{ "name": "Mace", "hit": 4, "dmg": "1d6+2 bludgeoning" }, { "name": "Sacred Flame", "hit": 0, "dmg": "1d8 radiant", "save": { "dc": 13, "abil": "dex" } }],
    "casting": { "spells": [{ "id": "sacred-flame", "classId": "cleric" }, { "id": "bless", "classId": "cleric", "prepared": true }] },
    "inventory": "Chain mail\nShield\nMace", "notes": "" } }
```

In `skills`, 1 is trained and 2 is doubled.

- `GET /api/saved-heroes/{id}/file` and `POST /api/saved-heroes/import?step=check|apply[&without=1]` ([API](api.md)).
- `attribution` is the SRD 5.1 credit, for the names and short rules a sheet repeats; it is not read back.
- The ruleset is written as `5e-2014`; `dnd-5e-2014` is read as the same rules.
- `formatVersion` goes up only when an older version could misread the file. A new optional field does not change it.
- Entries of the table or a campaign are written into `hero.build.custom`, which the rules engine reads before the server's own lists. Saved heroes are stored the same way from their next change on, so such a hero keeps its items in another game of the same server too.
- A quick-made or hand-filled hero has no build to carry entries in; its numbers travel as they are written on the sheet.

### Where entries come from

`content` lists the entries in the build that are not the SRD's, for whoever reads the file:

```json
{ "id": "hb-pier-nights:item:signal-lens", "name": "Signal Lens",
  "pin": { "ref": "hb-pier-nights:item:signal-lens", "release": "rel_...", "digest": "sha256:..." },
  "source": { "id": "pier-nights", "author": "Harbor Lab" }, "version": "1.1.0",
  "license": { "id": "CC-BY-4.0", "attribution": "Pier Nights by Harbor Lab", "redistribution": "with-attribution" } }
```

- `pin` is a pinned reference of the [content contract](engineering/content-contract.md#names). An entry made in a game names the game by its id (`"game": "main"`), never by its name; a campaign's names the campaign. Between servers, only `digest` can be compared.
- An entry without a `pin` has nothing on record, such as one in a file made before this. Without a `license` that allows sharing, `notToShare` lists it.
- The same facts are in `hero.build.origins`, one record for all the entries of a collection. That is what is read; `content` is not read back. A reference that is not written right is left out, and the hero comes in all the same.
- An origin is written down when the hero is saved in the game that has the entry, and stays with the hero in every later game and file. Races, classes, subclasses and backgrounds are copied into the build when they are chosen, so theirs is the version the game uses at the hero's next save. A subclass or background chosen before this was recorded has none.
- What a file says about its origin is a claim, not proof.
