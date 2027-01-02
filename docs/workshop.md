# The Workshop

The Workshop is where homebrew files (items, spells, monsters, rooms and more, made by you or sent by somebody) will be checked,
reviewed and added to a game. It is still being built. **Today it can read a file of what characters are made of, tell every problem in
it, show what it would add, and with a second switch install it. A game that uses it then has its entries in the lists heroes are
built from.** The DM does it in the **Homebrew** panel. It is off unless you switch it on.

To write homebrew yourself, start with [the guide for creators and its samples](homebrew-guide.md),
or make it with forms in [the Homebrew Builder](homebrew-builder.md), which works without the Workshop (`BUILDERS=1`).

## Switching it on

Set `DVTT_WORKSHOP=1` in `.env` and run `docker compose up -d` again (the server's own setting is `WORKSHOP=1`). Take the line
out and start again to switch it off. Switching it on or off changes no game, hero or campaign.

**Installing** entries needs `DVTT_WORKSHOP_STORE=1` as well (`WORKSHOP_STORE=1`). The server then makes a [database](engineering/sqlite-foundation.md)
in `<DATA_DIR>/db/`. Without this setting none is made or opened. A server that already [plays from a database](engineering/sqlite-foundation.md#playing-from-the-database) uses that one. [The backup of everything](backup-and-restore.md) holds
the database. A [saved-game backup](game-backups.md) says which versions the game used, and restoring it brings them back. With the setting taken out again, what is installed stays on the disk and is not used. If the database cannot be opened, the log says
why, installing answers 503, and the rest of the server runs as always.

## The Homebrew panel

With the Workshop on, the DM has **Homebrew** on the Characters tab, under **Saved-game backups**.

1. **Choose a file**, or paste text, or [fill in a blank sheet](import-formats.md). [A PDF](homebrew-pdf.md) is read on your screen, and what it does not say you fill in or skip. [A map](map-import.md) opens its own check below. For a table, say who made it, which version it is, what its rows are and what each column means, then **Check the table**. The columns
   it knows are filled in.
2. Read what is to be put right, by row and column or by entry. What a box can put right is asked for on the spot. Anything else you put right in the file and choose it again, or take only the entries without errors.
3. **Install** adds exactly the ticked entries. What is installed is in [every game](#in-every-game) at once.
4. Under **Installed collections** you can choose another version for this game, or "not in this game", and press **Use these in this game**. You are asked first when
   a hero would lose something, and which one counts when two collections have the same entry.
5. **Browse by creator** lists what is installed by who made it: items, spells, creatures, species, subclasses and the rest, with a search, and a card for each entry that names its creator. Nothing is changed there, and nothing leads outside the server. The [Homebrew Builder](homebrew-builder.md#homebrew-by-creator) page has the same list, without a game being joined.

## What happens to a file

A file somebody sends waits in a place of its own, `<DATA_DIR>/workshop-imports/`. No game reads it, no browser can fetch it, and
it is in no campaign or saved-game backup. Only the DM of the game it was sent in can see or delete it. Each file is looked at in a
separate worker, one at a time, so a large one does not hold up the table.

| Limit | |
|---|---|
| One file | 10 MB, or 60 MB for a ZIP of rooms (150 MB unpacked, a picture 20 MB), JSON at most 32 levels deep, 20 seconds and 256 MB of memory to look at it |
| Waiting to be checked | 2 for a game, 10 in all |
| Kept | 20 for a game, 60 in all, of these 3 and 6 with rooms; each for a day after it was last sent, and never longer than a week |

Files past their time are deleted when the server starts and every hour, also while the Workshop is off. A check that was cut short,
because the server stopped or the table changed game, says so, and the same file can be sent again. You may delete the folder
while the server is stopped: only files nobody has used yet are lost.

## What a file may hold

| Kind | Must have | |
|---|---|---|
| `item`, `magic-item` | | an `item` may have the fields of a magic item too. How many charges are left is counted at the table |
| `weapon` | `category`, `weaponKind`, `damage`, `damageType` | |
| `armor` | `category`, `baseAc` | a shield too: `category` `shield`, `baseAc` 2 |
| `spell` | `level` | |
| `feat` | | its bonuses count; `prerequisite` is shown, nobody checks it |
| `background` | `skills`, two of them | `toolChoices` and `languageChoices` add up to two. `tools` named in it are shown, not given |
| `race` | | its numbers, languages, skills and resistances count; `traits` are names, and what they do is read in `text` |
| `ability` | | a name and a text in the rules lists; the hero builder does not offer it |
| `subclass` | `subclassOf`, `featuresByLevel` | a path of one of the game's twelve classes: a list of `{ "level": 3, "name": "Shadow Step", "text": "..." }`, beginning at the level that class chooses its path. The hero gets each feature's name at its level; what it does is read at the table |
| `class` | `hitDie`, `saves`, `skillCount`, `skills`, `featuresByLevel` | a whole new class with its own paths: see [Classes](#classes). Only in a JSON file |
| `monster` | a whole stat block | the fields of [the monster builder](monster-builder.md), which also writes such files. Only in a JSON file |
| `npc` | `race` | somebody with a name of their own: see [NPCs](#npcs) |
| `condition` | | a condition beside the game's own: see [Conditions of your own](#conditions-of-your-own) |
| `effect` | `operations` | what the DM's Effects list puts on a creature: `operations`, `duration`, `stack`, `group`, `removeOn` and `resource`, as in [the effects engine](effects-engine.md). Only in a JSON file. The preview says when the tabletop cannot run it |

### Classes

```json
{ "kind": "class", "id": "tidecaller", "name": "Tidecaller", "data": {
  "text": "Keeps the tides.", "hitDie": 8, "saves": ["wis", "con"], "armor": ["light", "shields"], "weapons": ["simple", "trident"],
  "tools": ["herbalism-kit"], "skillCount": 2, "skills": ["Insight", "Medicine", "Nature", "Survival"],
  "improvementLevels": [4, 8, 12, 16, 19], "attacksByLevel": [{ "level": 5, "count": 2 }],
  "featuresByLevel": [{ "level": 1, "name": "Tide Sense", "text": "You feel moving water nearby." }, { "level": 5, "name": "Undertow" }],
  "casting": { "type": "full", "ability": "wis", "mode": "prepared", "cantrips": [{ "level": 1, "count": 2 }, { "level": 4, "count": 3 }],
    "lists": ["druid"], "spells": ["srd-5-1:spell:light"] },
  "pathLevel": 3, "paths": [{ "id": "storm", "name": "Path of Storms", "featuresByLevel": [{ "level": 3, "name": "Thunderhead" }] }],
  "gear": [{ "id": "srd-5-1:weapon:trident", "quantity": 1 }] } }
```

| Field | |
|---|---|
| `hitDie` | 6, 8, 10 or 12 |
| `saves` | two abilities |
| `armor`, `weapons`, `tools` | what the class is trained in: `light`, `medium`, `heavy`, `shields`; `simple`, `martial` or a weapon's id; ids of tools |
| `skillCount`, `skills` | how many skills are chosen, and from which |
| `improvementLevels` | when an ability score improvement or a feat comes. Without it: 4, 8, 12, 16 and 19 |
| `attacksByLevel` | how many attacks the Attack action has from a level on |
| `casting` | leave it out for a class without spells. `type`: whose slots it has, `full` (a wizard's), `half` (a paladin's) or `pact` (a warlock's). `mode`: `prepared` (level, or half of it, and the ability's modifier) or `known`, which needs `known`, a list like `cantrips`. `lists`: classes whose spells it may take. `spells`: more spells by their ids. A homebrew spell may also name the class's id in its own `classes` |
| `pathLevel`, `paths` | when a path is chosen, and at least one path. Both or neither |
| `gear` | what a new hero is given |

The hero builder offers the class with the twelve others, marked homebrew. The numbers above are worked out at every level. **What a
feature does is read at the table**: the game shows its name and level. A hero keeps a copy of the class it was made with, so another
version of the collection, or none, changes nothing for it.

Not possible yet: a homebrew class together with a second class, a path for it in another entry or collection, and starting gear to
choose from.

### NPCs

A monster has only its kind, and you put down as many as you like. An NPC is one person: a name, a race, and perhaps a class.

```json
{ "kind": "npc", "id": "mira-tallow", "name": "Mira Tallow", "data": {
  "race": "Half-elf", "class": "wizard", "level": 3, "role": "Keeper of the harbor lamp",
  "text": "A tired woman with soot on her sleeves.", "dmNotes": "She put the lamp out herself.",
  "statBlock": { "ac": 12, "hp": 18, "abilities": { "dex": 14, "int": 16 },
    "actions": [{ "name": "Dagger", "text": "Melee Weapon Attack: +4 to hit, reach 5 ft., one target. Hit: 4 (1d4 + 2) piercing damage." }] } } }
```

| Field | |
|---|---|
| `race` | needed, at most 40 characters, as is the name |
| `class`, `level`, `subclass` | the level needs a class |
| `role`, `size`, `type`, `alignment` | what they are in the story; Medium and humanoid when nothing is said |
| `text` | what players may know. It is on the sheet |
| `dmNotes` | what only the DM may know, at most 6,000 characters. **It is sent to no player**, also when the NPC walks with a hero |
| `picture` | one this table keeps, such as `/uploads/lamp-keeper.png` |
| `statBlock` | their numbers, in the fields of [the monster builder](monster-builder.md). What is left out is that of an ordinary person: armor class 10, 4 hit points, every ability 10, 30 ft. |
| `monster` | instead of `statBlock`: whose numbers they use, such as `srd-5-1:monster:commoner`, or a monster of a homebrew collection. One that grows with the party cannot be used |

An attack written in the usual way is an attack on the sheet. Traits and everything else are text under its features. In a table a column named `Race` makes each row an NPC.

### Conditions of your own

```json
{ "kind": "condition", "id": "tar-soaked", "name": "Tar-soaked", "data": {
  "text": "Lamp tar clings to you until somebody spends an action to scrape it off.", "does": ["speed-half", "save-dex-disadvantage"] } }
```

`does` is a list of things the conditions of the 2014 rules do already, from [a fixed list](import-formats.md#condition): advantage or disadvantage on attack rolls, checks or saves (all, or of one
ability), saves that fail, attacks against the creature that have advantage or disadvantage, critical hits from within 5 feet, no actions, speed 0 or halved. A blank sheet and a table take them in words.
Without `does` it is a label: it shows, and whoever runs the table goes by its text. There are no formulas and no code. The name and the id may not be those of a condition the game has.

A bonus with a number, or something that ends after some rounds, is an `effect`.

## Files of entries

**A JSON file** is a content pack ([its format](engineering/content-contract.md)):

```json
{ "format": "diabolic-vtt-homebrew", "schemaVersion": 1, "source": { "id": "harbor-lab", "author": "Harbor Lab" },
  "packVersion": "1.0.0", "ruleset": "5e-2014", "license": { "id": "CC0-1.0", "redistribution": "allowed" },
  "entries": [
    { "kind": "item", "id": "signal-lens", "name": "Signal Lens", "data": { "weight": 1, "charges": 3, "text": "Flash a signal." } },
    { "kind": "spell", "id": "lantern-call", "name": "Lantern Call", "data": { "level": 1, "school": "evocation", "text": "A lamp flares." } } ] }
```

`data` has the fields of [the rules catalog](rules-catalog.md) for its kind. A weight is in pounds. A field the game does not use is kept and told of. An item may hold others (`contents`): of the same file as
`hb-harbor-lab:item:signal-lens`, or the app's own such as `srd-5-1:item:torch`.

**A CSV file** is one table with its column names in the first row, at most 2,000 rows and 100 columns, with commas, semicolons or tabs, in UTF-8. A table
does not say who made it or what a column means, so the DM says so once, in the mapping:

```json
{ "source": { "id": "harbor-lab", "author": "Harbor Lab" }, "packVersion": "1.0.0", "kind": "item", "units": { "weight": "lb" },
  "columns": [ { "column": "Item Name", "field": "name" }, { "column": "Wt.", "field": "weight" }, { "column": "Creator Notes", "field": null } ] }
```

- The import proposes a mapping from the column names. It never guesses pounds or kilograms: say it in `units`, in the column's name or in the cells.
- Leave `kind` out when a column says for each row what it is.
- A price is written `5 gp`, a cantrip `0` or `cantrip`, components `V, S, M (a feather)`, several classes `wizard, bard`, a weapon's range `20/60`, ability
  bonuses `dex +2, wis +1`, how much Dexterity armor lets count `full`, `max2` or `none`,
  and a path's features `3: Shadow Step; 9: Night Eyes`. An empty cell or a dash means
  nobody said, not zero. A formula is taken as the text it is.
- An entry without an id gets one from its name. Give ids of your own: a changed name would otherwise be another entry.
- The mapping is remembered for the game and proposed for its next table with the same columns, without the `packVersion`. It is kept in the same
  folder, for the last 50 tables.

**What it would add.** Each entry is `new`, `changed` (with every field before and after), `unchanged` or `blocked` by an error. It is compared with the
newest installed version of the same collection, which `against` names; `absent` lists entries that version has and this file has not. `select` chooses entries: `"all"`, `"valid"` for those without an error, or
a list such as `["item:signal-lens"]`. When a chosen entry needs another one that is not chosen, `needs` names it; nothing is added to the choice by itself.

## Rooms

Rooms come in a ZIP, made with any program. There are two kinds:

- **Finished rooms.** Put the file of [room setups](map-configuration.md) and the pictures of its rooms in one ZIP. A setup finds its picture by the file name,
  with or without the number this app puts before it. The room gets its walls, doors, lights, areas and grid with the picture. The
  preview says how many squares the picture is, so you see at once whether the scale is right. A setup without a grid says so: set the scale on the Map tab.
  A room whose picture is missing is not added; the others can be.
- **Rooms as they were drawn** with the [map builder](map-drafts.md), in an exported campaign or a ZIP with its folder `content/atlas`. They can be drawn on
  here. The server needs `MAP_BUILDER=1` for them. Of a whole campaign only the drawn rooms are taken; the campaign itself is imported on the DM dashboard.

Tick the rooms you want and press **Add to this game**. This needs no database, and it adds to the running game only.

- A finished room is a new map in the game's list, under its own address. It replaces no other map, and players hear nothing of it until the game first goes there.
- A drawn room is a new project on the drawing page. Look at it there and press **Put it in the game**. Nothing is put in the game for you.
- The same room is added once, however often the file is sent. A changed one is another room beside the first, and nobody playing in the first notices.
- All the chosen rooms are added, or none when the game has no space for them. Exits to other rooms are not in these files.
- A ZIP carries the pictures it was given. Send on only what you may.

**Passing rooms on.** Under **Pass homebrew on to another game**, tick rooms of this game and save them as `rooms.zip`, which the Homebrew panel of another
game or server takes as above. Finished rooms and drawings go in ZIPs of their own.

- A finished room goes with its picture, walls, doors, lights, areas and scale, as they are now. An open door stays open.
- **What stays behind:** exits to other rooms, creatures, heroes, pins, notes and everything that has happened there. The list says how many exits and tokens a
  room has here. The region map of a drawing goes with it.
- A room drawn with a picture nobody has said may be passed on is not saved, with the picture's name. The app knows nothing about the picture of a map you
  uploaded yourself: that is yours to know.
- A campaign's own maps are not in the list. They go with the campaign.
- Together at most 60 MB, which is what another game takes at once.

## One file with everything

Under **Pass homebrew on to another game** the DM ticks installed collections, finished rooms and drawings, and saves them as one ZIP,
`homebrew.zip`. (Rooms of one kind alone are a `rooms.zip`, as above.) It needs no network on either side: carry it on a stick if you like.

- **A collection goes exactly as it is installed**, one version of it, so the other server knows it for the same one. The homebrew it needs goes along. What
  comes with the app, such as the basic rules, does not: the other server has it.
- **Only what may be passed on.** The file's `license` must say `"redistribution": "allowed"`, or `"with-attribution"` with the credit in `attribution`;
  the same for all it needs. Saying nothing is not a yes. For a table, choose it at **May others have it?** when you explain the columns. An
  installed version never changes, so to clear one, install a new version that says so.
- **Everything written in a collection goes along**, also entries for the DM only and fields the app does not know. The list counts the entries for the DM
  only; they stay marked so. Nothing about this server, its games, heroes or players is in the file.
- **Taking it in:** choose the ZIP in the Homebrew panel. It lists its parts, what is needed first at the top. **Look at it** shows a part like
  any file you were sent, and you install it there or leave it. Nothing is installed by itself; what you install is then in [every game](#in-every-game).
- A part that was changed or damaged on the way is named and cannot be used; the others can. `homebrew.json` in the ZIP says of each collection which
  versions of others it was made with, each by its digest. Each file in the ZIP can also be sent by itself.
- Heroes are not in it. At most 60 MB together.

## Invited creators

People can send you files without being in a game. This is off unless `DVTT_WORKSHOP_CREATORS=1` is set (`WORKSHOP_CREATORS=1`), and it works only in
[protected mode](security-model.md), where everybody signs in: at a trusted table a name says nothing about who somebody is.

1. In the Homebrew panel, under **Invited creators**, type a name and press **Make a key**. You may allow only one collection id, and choose how long the key
   works: 30 days if you do not say. The key is shown once. Give it to them privately, with the server's address and `/send-homebrew.html`.
2. They open that page, type the key, and send a JSON, CSV or ZIP file with a word to you. They must be able to reach the server, so
   [the same rules as for players](networking.md) count: a private network, or HTTPS.
3. You see it under **Invited creators**. **Look at it** opens it like a file you chose yourself. Install it, or write what should be different and
   press **Send the answer**. The errors that were found are written there for you to change or delete.
4. They read the answer on their page and send a better version, which takes the place of the first.

- **A key opens that page and nothing else.** With it nobody sees a game, a player, what is installed, or what somebody else sent. They learn that a file was
  accepted, not where it is used.
- **Take back** stops a key at once. What was sent stays until you decide, and what is installed stays installed.
- Each may have 5 files waiting and send 20 a day, each at most 10 MB. A file is deleted once it is accepted, declined or taken back; the
  record of it, with the answers and the digest of what was installed, stays (the last 500), and **What happened** lists the last steps.
- Installing something of a file accepts it, also when it is only a part of it.
- Only a key's hash is kept, in `<DATA_DIR>/workshop-creators/`. The panel's review is the DM's; there are no other reviewers. Nobody is told by mail
  or message: look at the panel, and they at their page.

## Installing, and the games that use it

### In every game

Every installed collection is in every game, without anybody pressing a button: a game gets it when it is installed, when the server starts, and when the game is begun. A DM switches a collection off for one game by choosing "not in this game"; the server keeps that choice, and does not switch it on again until the DM does.

- A game gets the newest version of a collection it does not have. One that it has stays at its version.
- A copy of a game has the same collections switched off. A [restored backup](game-backups.md) brings back the versions it used; what is installed and not switched off is in the game beside them.
- Where [more than one DM signs in](shared-homebrew.md), only collections shared with the other DMs go into a game by themselves, so that nothing private is shown. A private one goes in when its keeper chooses it for the game, or when they share it.
- One that cannot be used with the others, such as one that needs a collection switched off, is left out, and the server's log says why.
- Choices made before this: a collection that was simply never chosen for a game counts as not switched off, and is in that game after the update.

- **You approve what you saw.** The preview has a `digest`, the name of exactly the chosen entries. Installing takes that digest and nothing else: after
  another choice, or when another version was installed meanwhile, it is refused and you look again. Whoever is the DM approves; there is no second person.
- **A version never changes.** Another content needs another `packVersion`. Older versions stay installed beside it. A game that has the collection keeps the version it has.
- **A collection is private to the DM who installs it.** Where several DMs sign in, its keeper can [share it](shared-homebrew.md) with the others, who use it and do not change it.
- **A collection is its id and its author.** The same id from another author is another collection, never a new version of the first. The author is only
  what the file says: nobody checks who made it.
- **Each game uses its own list of versions**, at most one of each collection, with the collections they need. To go back, choose the earlier version. To
  stop using a collection, leave it out. When two collections have the same entry, say which one counts in `choose`.
- **A file may need the collections that come with the app**: `"dependencies": [{ "source": "srd-5-1", "versions": ["5.1-1"] }]` for the basic rules,
  or `winter-wonderland`, version `1.3.0`, or `halloween-haunted-mansion`, version `1.0.0`, for the monsters of a campaign that is there. A game gets them by itself with
  the homebrew that needs them, and they are in no list to choose from. The preview says when there is no such version. This is only needed to
  hold a file to one version, and a later version that has all of the one you name will do: naming an entry such as `srd-5-1:item:torch` works without it.
- **At the table** its entries are in the rules lists and the hero builder beside the others, under the creator's name ("homebrew" when the file names none, and for what was made in the builders here), and their numbers count
  on a hero. An entry marked `dmOnly` is in the DM's lists only. What an entry says and the app does not work out, such as a field it does not
  know, is in `manual` and stands beside the entry in the hero builder as "not worked out by the app".
- An `effect` is in the DM's Effects list on the token card, under Homebrew, and in no list a player sees. One that is already on a creature stays as it
  was put on, whatever version the game uses later.
- A `monster` is in the DM's monster list, under its creator's name, with its numbers, its page and what stays with the DM. **Place one** puts it on the map, hidden;
  **Build encounter here** puts down as many as you say, up to 12, hidden and numbered, on free squares near the middle of the map (it knows no walls: drag them where you want them). It
  keeps the numbers it had then, its damage and its used powers, whatever version the game uses later: the saved game holds them, so a backup does too.
- An `npc` is in the DM's monster list, under its creator's NPCs. **Place on this map** puts them down hidden, with a character sheet of their own that you can change like any other. Your notes are on that sheet,
  under **Notes for the DM only**. Each is there once: taken off the map they keep the sheet, hit points and all, and are placed with it again; delete the sheet to begin anew. Another version of the collection, or none, changes nothing for them.
- A `condition` is on the token card, below the game's own conditions. The DM presses it to put it on a hero, an NPC or a monster and again to take it off; players see it on the token and the sheet and cannot change it. What it does counts
  in the rolls, the speed and the fight as the game's own do, and the roll says its name. One marked `dmOnly` counts too, and players are told only "something the DM knows of". The game keeps what the condition was when it was put on,
  so without its collection it goes on. It has one meaning in a game at a time: when you put it on somebody after choosing another version, it changes to that for everybody who has it.
- **Another version counts for every hero of that game** the next time the hero is saved or changed. Nothing changes without a word: as soon as you choose it, you and the player of each hero whose numbers will be others are told which, such as "Armor Class 15 → 17". The same is told when an entry is gone, or when the campaign or an update of the program says something else. When heroes have an entry the game would lose, the
  change is refused with their names, unless you say `evenIfUsed`; the hero keeps the entry's id, and it counts again when the collection is back.
  A race, a background and a subclass are different: the hero has a copy of them from the day they were chosen, and keeps it.
- A copy of a game uses the same versions. A hero taken to another game takes only the ids along.
- An installed version cannot be deleted yet. No saved game, hero, map or campaign file is written by any of this.

### Which one counts

The order is always the same, and nothing depends on when a thing was installed:

1. **What is written on the hero itself.** A race, a class, a path and a background are copies from the day they were chosen. A hero brought in from a file or from the saved heroes carries its things as well.
2. **What the running game has of its own**: things from the Homebrew Builder, and what was made with **Add your own**.
3. **What the game's campaign brings** (`content/homebrew.json`, `content/collection.json`, `content/rules-catalog.json`): the game's own copy, as it was begun from it.
4. **The versions of installed collections this game chose.** Installing another version changes nothing here; choosing it does. Where two collections were put in a game by themselves and have the same entry, the one that was installed first keeps it until the DM says otherwise. For an entry that two collections have, the game's own choice counts.
5. **The free rules.**

Every collection has a name space of its own in the keys, so a thing never takes the place of another by its name alone. A saved hero keeps the numbers of a homebrew thing, and where it is from, also while its collection is switched off or gone.

### The creators' pictures

The [community homebrew](../homebrew/README.md) comes with its creators' own cards and art. The game shows them where the thing itself is read, always with the name of who made them, and without a link that leads outside the server: under an entry in **Find** and in **Browse by creator**, on the DM's monster card, and under an item a hero carries. Press a picture to see it large. There the DM has **Show to players...**: it opens on the screens the DM chooses, with the creator's name under it.

A copy that was brought into the Homebrew Builder has the pictures too, as long as its text still ends with the original post. Pictures are not used as tokens, since a token has no room for the creator's name.

The pictures (82 MB) are not in the application's image. The server reads them from the `homebrew` folder:

- **Built from the repository** (`docker-compose.yml`): the folder is there already. After an update run `docker compose up -d`.
- **From the ready-made image**: take the `homebrew` folder out of the repository's source ZIP on GitHub and put it beside `compose.yaml`, then run `docker compose up -d`. Without it everything works, only without these pictures.
- **Somewhere else**: name the folder in `.env` as `DVTT_HOMEBREW`. A server without Docker takes `HOMEBREW_DIR`.

The server reads the folder once, so restart it after changing something there. If a creator's folder is taken out, their pictures are gone from every game.

### Adding to a game that is being played

The DM can add to any running game, also one of a campaign such as Halloween Haunted Mansion or Winter Wonderland, and also in the middle of a fight. Nobody has to stop or
load the page again. What is added belongs to that game: its campaign stays as it is, and another game of the same campaign does not get it. A copy, a backup and a restart keep it.

| What | How |
|---|---|
| A monster of the free rules (SRD 5.1) | **Find**, open the monster, say how many, **Place on this map (hidden)** |
| An item or spell of the free rules | It is in every game's lists already: give the item, or add the spell on the hero's sheet |
| A homebrew collection | **Homebrew** panel: install it. Its entries are in the lists at once |
| Somebody with a name, or a condition of your own | in a homebrew collection: write a file, a table or [a sheet](import-formats.md), and install it. The NPC is then in the monster list, the condition on every token card |
| Something of your own | **Add your own** in the lists of the hero builder: a race, class, background, feat, spell, weapon, armor, item, magic item, or ability |

What cannot be added to a game that is being played:

- a monster, an NPC or a condition of your own under **Add your own**. They come in a homebrew collection, and a monster also as a monster sheet;
- a change of the campaign itself: a game keeps the version it was started with, and its lair encounters roll the campaign's own monsters only;
- two versions of one collection at a time, or a version whose needed collections are not installed.

In a fight nothing more is refused, but a monster that is put down is hidden and has no turn yet: show it and add it to the turn order. A hero cannot
rest until the fight is over, so new spells that need a rest wait for that.

## Looking after it

- **Try it first** on a copy: make [a backup](backup-and-restore.md), restore it into a new volume, and switch the Workshop on there. In your own installation switch on `DVTT_WORKSHOP=1` alone at first. Files can
  then be looked at, and nothing can be installed.
- **Going back, from small to large.** Choose the earlier version of a collection for the game. Or leave the collection out. Or take both lines out of `.env` and start again: every game plays as before, homebrew
  stops counting, and what is installed waits on the disk. The last resort is the backup from before, restored into a new volume. It does not have what was played since.
- **What stays without the Workshop:** creatures and NPCs with their numbers and your notes, effects and conditions on a creature, a hero's race, background, path and class, and rooms that were added.
- **Space.** An installed version takes two to three times the size of its file, so 100 entries are well under 1 MB and the largest file about 30 MB. It is not given back, since a version cannot be deleted yet.
  Files that wait take at most 900 MB when the waiting room is full of the largest (usually nothing), and those of invited creators at most 50 MB for each and 400 MB together. A room takes the size of its picture.
- **Backup.** The backup of everything has it all: collections, which game uses what, files that wait, invited creators. A saved-game backup has the game and the names of its versions, not the collections themselves.
- **Somebody should no longer send files:** press **Take back** beside their name. It counts at once, also for a request that was sent before and is repeated. What they sent stays until you decide. When you do not
  know who has a key, take all of them back and make new ones; or take out `DVTT_WORKSHOP_CREATORS=1`.
- **After a crash** nothing is half installed. If you do not know whether an install went through, look at **Installed collections**, or install the same file again: it says that it is there already.

| What fits what | |
|---|---|
| The address of the routes | `/api/v1/workshop`. New fields may be added to answers; `capabilities` says what a server can do |
| A file of entries | `schemaVersion` 1. A higher one is refused, and says that the server needs an update |
| `homebrew.zip` | `schemaVersion` 1, in the same way. The files in it can always be sent one by one |
| Rules | `5e-2014`, also written `dnd-5e-2014` |
| Rooms | [room setups](map-configuration.md) version 1, drawings as [the map builder](map-drafts.md) packs them; drawings need `MAP_BUILDER=1` |
| Saved games | those of 0.7.0 and later are opened and used with homebrew by a test. Nobody has tried a game with homebrew on an older server: go back with a backup instead |

What was tried and measured is in [the acceptance list](engineering/homebrew-acceptance.md).

## For programs

The routes are under `/api/v1/workshop/`, and that is their only name. `/api/workshop/...` and `/api/v1/v1/workshop/...` are
404, and so is every one of these addresses while the Workshop is off.

`GET /api/v1/workshop/capabilities` answers a connected screen (`x-connection`) or, in protected mode, a signed-in session:

```json
{ "version": 1, "role": "dm", "game": "g-1a2b3c4d5e", "operations": ["capabilities", "imports"], "kinds": ["item", "spell", "weapon", "armor", "magic-item", "feat", "background", "race", "ability", "subclass", "class", "effect", "condition", "npc", "monster", "poison", "disease", "trap", "madness", "mechanic", "lore"], "formats": ["homebrew-json", "csv", "rooms-zip", "bundle-zip"] }
```

`kinds` and `formats` list what this server can really check. Read them instead of guessing from the app's version.

- Who asks, and for which game, comes from the open screen or the session, never from the request's own words. A screen of a
  game that is no longer running is refused with 409 `STALE_CONNECTION`.
- In protected mode a player may ask what the Workshop can do; every other Workshop address is the DM's.
- Every answer, a refusal included, carries `X-Request-Id`, made by the server for that request. Refusals have the shape every
  other route has (see [the API](api.md)).

To send a file, as the DM:

1. `POST /api/v1/workshop/imports` with `{"purpose":"content","fileName":"harbor.json","declaredBytes":4096}` (`"purpose":"rooms"` for a ZIP of rooms) and an `Idempotency-Key`
   header, new for every file: 201 with the import and its `Location`. The same key and request again gives the same import.
2. `PUT /api/v1/workshop/imports/{id}/file` with the bytes: 202. 429 `QUEUE_FULL` says in `Retry-After` when to try again.
3. `GET /api/v1/workshop/imports/{id}` until `state` is `needs_mapping`, `ready`, `inspected` or `failed`.
4. For `needs_mapping`, and to choose entries: `PUT /api/v1/workshop/imports/{id}/mapping` with the import's `ETag` as `If-Match`: 202, and back
   to step 3. Without `If-Match` it is 428, and 412 when the import was changed meanwhile.
5. `GET /api/v1/workshop/imports/{id}/entries?from=0&limit=100` for what each entry would add.
6. `DELETE /api/v1/workshop/imports/{id}` when it is no longer needed: 204.

To add the rooms of a ZIP (its `preview` has `rooms: true`), `POST /api/v1/workshop/imports/{id}/install` as below, also without `WORKSHOP_STORE=1`: 201, or 200
when the game has them all, with `{status, rooms: [{id, name, as, added}], digest}`; `as` is `map` or `drawing`.

With `WORKSHOP_STORE=1` (`operations` then has `install` and `sources`). Both changes take an `Idempotency-Key`; after a lost answer or a 503 send the same
request with the same key, and it is still done once.

1. `POST /api/v1/workshop/imports/{id}/install` with `{"digest": preview.digest}` and the import's `ETag` as `If-Match`: 201, or 200 when exactly this is
   installed already, with `{status, releaseId, sourceKey, digest, findings}`.
2. `GET /api/v1/workshop/sources` for every collection with its versions; `inGame` is the version the running game uses.
3. `GET /api/v1/workshop/games/{game}/sources` for the list of the running game (`game` of the capabilities), and `PUT` with its `ETag` as `If-Match` and
   `{"releases": ["rel_..."], "choose": {}, "evenIfUsed": false}` to replace the whole list. Any other game is 404.

| `state` | |
|---|---|
| `needs_mapping` | a CSV table; `table` has its columns and a proposal |
| `ready` | it was read; `preview.usable` says whether the chosen entries could be used as they are |
| `inspected` | it cannot be used at all |
| `failed` | the look did not finish |

`family` says what it is (`homebrew-json`, `csv`, `rooms-zip`, or something
that belongs elsewhere: `zip`, `map-setup`, `saved-game`, `campaign-rules`, `unknown`), and an `error` among its `findings` says why it cannot
be used. A finding is `{severity, code, path, message}`; `path` is a JSON Pointer, empty for the whole file. One about an entry has its
`index`, counted from 0, and `path` is then inside the entry; one about a table has the `row` and `column` a spreadsheet shows. `failed` has an `error` with
`retryable`: when it is true, send the same bytes again.

The existing ways to bring something in stay as they are: a campaign ZIP, a saved game and a file of room setups each keep
their own import.
