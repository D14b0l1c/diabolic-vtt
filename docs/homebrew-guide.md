# Make homebrew others can use

This is for whoever writes homebrew: items, spells, monsters, classes, rooms. It starts from three files that work, so you change something rather
than begin with an empty page. What the DM does with your file, and every rule in full, is in [the Workshop](workshop.md).
Is your homebrew in a PDF already? [Read it from there](homebrew-pdf.md), and save what was found as a file.
Would you rather fill in a form? [Take a blank sheet](import-formats.md).

## Start from a sample

| Take this | When | How to open it |
|---|---|---|
| [lamp-keepers.json](homebrew-samples/lamp-keepers.json) | you want any kind of thing, or several that belong together. One entry of every kind there is | any text editor |
| [lamp-room-gear.csv](homebrew-samples/lamp-room-gear.csv) | you have a list of items or spells in a spreadsheet | a spreadsheet, saved as CSV UTF-8 |
| [lamp-room.zip](homebrew-samples/lamp-room.zip) | you have a finished map picture with walls, doors and lights | unpack it: a picture and `map-setups.json` |

The samples are CC0: do with them what you like. They hold only invented things.

1. Save a copy, and change `source` first: an `id` of your own (small letters, digits, dashes) and your name as `author`. Both together are your collection's name for good.
2. Change one entry and delete the rest. Keep `format`, `schemaVersion` and `ruleset` as they are.
3. Choose the file in the **Homebrew** panel (Characters tab, as the DM). Every mistake is named with its entry, or its row and column. Nothing is added to a game by looking.
4. Put it right in the file and choose it again, until there is nothing to put right. Then install it, or send the file to a DM.

You need a server where you are the DM and [the Workshop is on](workshop.md#switching-it-on). Without one, ask a DM for [an invitation](workshop.md#invited-creators):
you send the file from a page of its own and read there what they want different.

## Which kind is it?

| It is | `kind` | At the table |
|---|---|---|
| something to carry | `item` | in the lists; weight and price count |
| a weapon, a suit of armor or a shield | `weapon`, `armor` | its attack line and armor class are worked out on the sheet |
| something with magic in it | `magic-item` | its bonuses count while it is worn, and attuned if it needs that. Its `effects` that always hold count too. Charges have a counter, and you count them down |
| a spell or a cantrip | `spell` | offered to its `classes`. `damage` with `attack` or `save` gives a cantrip an attack line |
| a feat, a background, a people | `feat`, `background`, `race` | offered in the hero builder, their numbers count |
| a path of a class the game has | `subclass` | the hero gets each feature's name at its level |
| a class of its own | `class` | [hit points, saves, slots and features by level](workshop.md#classes) |
| something the DM puts on somebody that changes a number or runs out | `effect` | in the DM's Effects list, with its duration |
| a condition of your own, beside blinded, prone and the others | `condition` | the DM puts it on a token and takes it off. [What it does](workshop.md#conditions-of-your-own) you choose from a list; without that it is a label |
| a kind of creature | `monster` | the DM places as many as they like. [The monster builder](monster-builder.md) writes this file for you |
| one person with a name | `npc` | the DM places them once, with [a sheet of their own](workshop.md#npcs) and notes that only the DM sees |
| a poison, a disease, a trap or a kind of madness | `poison`, `disease`, `trap`, `madness` | it is listed with the rules and features, with its saving throw and [what it does](import-formats.md#what-a-thing-does); the DM applies it |
| a rule that only your campaign has, or a text that is only story | `mechanic`, `lore` | the same: something to look up |
| a rule everybody should be able to look up | `ability` | a name and a text |

Mark an entry `"dmOnly": true` beside its name when players must not see it. That hides it from their lists. It does not hide it from somebody you give the file to.

## What the table does not work out

The game counts numbers. It does not read your text. These are shown, and a person at the table does them:

- **What a feature does**, of a class, a subclass, a race's traits or a feat. Only the numbers in fields of their own count, and for an item or a feat of a hero made with the builder what its
  [`effects`](import-formats.md#what-a-thing-does) say that always holds.
- **Prerequisites** of a feat, and the tools a background names.
- **Spending charges** of an item. A hero made with the builder has a counter for them, which a rest brings back; somebody has to count them down.
- **Fields the game does not know.** They are kept, shown to the DM as "not worked out by the app", and the preview says so while you still can change it.
- **A monster's action that is not written in the usual way.** Write "Melee Weapon Attack: +4 to hit, reach 5 ft., one target. Hit: 6 (1d8 + 2) bludgeoning
  damage." and "must make a DC 11 Dexterity saving throw, taking 7 (2d6) fire damage on a failed save": the game reads those. The rest stays with the DM, and the page of the monster says what.
- **Some effects** that the DM puts on a creature (kind `effect`), such as resistance to a damage type. The preview says "cannot be put on a creature" when that is so.

Not possible at all yet: a homebrew class together with a second class, a path of your own for a homebrew class in another file, starting gear to choose from,
programs or macros in a file, a link to a picture on the internet, and files of other programs (their PDFs can be [read](homebrew-pdf.md)).

## A table from a spreadsheet

- The first row has the names of the columns. One row is one thing. Save as CSV in UTF-8.
- A column named for what it holds is understood: `Name`, `Description`, `Weight (lb)`, `Price`, `Level`, `School`. For any other the DM chooses once what it means, or that it is only a note of yours, like `My notes` in the sample.
- Say pounds or kilograms, in the column's name or in the cell. Nobody guesses, and an empty cell means "nobody said", not zero.
- Give things an `Id` column. Without it a thing you rename is a new thing.
- A table cannot hold monsters, classes or effects. Use JSON for these. It can hold NPCs, one in a row, and conditions.
- The table does not say who made it or whether others may have it. The DM is asked, so tell them.

## Your next version

- Give it another `packVersion`, such as `1.1.0`. An installed version never changes, and the same number with other content is refused.
- **Keep the `id` of every entry**, also when its name changes. Heroes and other entries find it by that.
- The DM sees each field before and after, and what your new file no longer has. They choose when a game takes it.
- A creature or an NPC that was placed stays as it was, and so does a condition somebody has. A race, background, class or path was copied to the hero on the day it was chosen.

## Things that need other things

- Name an entry of the same file as `hb-<your id>:<kind>:<entry id>`, the basic rules as `srd-5-1:item:torch`. The sample's satchel does both.
- Something in another collection is named the same way, and that collection then belongs in `dependencies` with the versions that will do.
- What cannot be found is named, and stops only the entry that needs it.

## Whose is it, and who may have it

- `license` says what others may do: `{ "id": "CC-BY-4.0", "redistribution": "with-attribution", "attribution": "Made by ..." }`, or `"allowed"` as in the sample. Without a clear yes the DM can use your
  collection but cannot [pass it on](workshop.md#one-file-with-everything).
- Write your own words. Text and pictures out of a book, a paid product or a web page belong to somebody, also when you typed them yourself. The basic rules (SRD 5.1) are CC BY 4.0: say where a text came from.
- Only the DM's eye checks who made a file: the name in it is what the file says.

## When it is refused

| It says | Do this |
|---|---|
| "There is no ..." with an id | write the id as above, or put the missing thing in the file |
| "... is missing" | the kind needs that field: compare with the sample |
| "The game does not use the field ..." | only a hint. Is it a typing mistake? Otherwise it stays as a note |
| a row and a column | open the table at that row; row 1 has the names |
| The version is used already | raise `packVersion` |
| The file is newer than this server | the server needs an update; the file is fine |
