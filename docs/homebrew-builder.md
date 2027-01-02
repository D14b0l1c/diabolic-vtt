# The Homebrew Builder

Make and change your own spells, magic items, items, weapons, armor, feats, backgrounds, races, classes, paths of classes, rules and features,
poisons, diseases, traps, madness, campaign rules, story texts, effects, conditions and NPCs. You need no game and no campaign. Open **Homebrew Builder** on the first page, or `/homebrew.html`.

The builders are off unless the server is started with `BUILDERS=1`. What you make is then kept in the server's database, also when games are in
files. It is for the DM: a server with a passphrase asks for it.

## Make something

The row under **Make Something New** reads from left to right: **Creator**, **Kind**, **Title**, **Start from**, **Make it**. It stands on the same
columns as the search and the filter of the list below.

1. **Creator**: where the new thing is listed. **Your homebrew**, a creator whose collection is installed, a name of your own, or **+ Add new**,
   which asks for the name of a new creator or collection and lists it like the others.
2. **Kind**: Items, Spells, Creatures, Species, Classes, Subclasses, Feats, Backgrounds or Other, the same names in the same order as the list.
   A kind with more than one sort asks for the **Type**: Item, Magic Item, Weapon or Armor; NPC or Monster (a monster is made in the
   [Monster Builder](monster-builder.md)); Rule or Feature, Campaign Rule, Story Text, Trap, Poison, Disease, Madness, Effect or Condition.
3. **Title**: the name of the new thing. It is in the form when that opens.
4. **Start from**: an empty form, or something from the free rules (SRD 5.1). You get a copy; the original never changes.
5. Fill in the form. Only the fields marked *needed* must be there. **More fields** holds what few things have. Press **Save**.

The fields are the same as in [the standard formats](import-formats.md). Tick **Only the DM may see it** for what players should not find in their
lists.

### Under a creator's name

A creator's installed collection is their work, and nothing here changes it. What you make with a creator chosen is yours: it is kept in this
server's own library, it is listed in that creator's section with the mark **Added here**, and its card says that it was made on this server and
not by the creator. The name is only where you file it: it is not in a file you save and not in a game you add the thing to, so nothing you
typed is passed on as the creator's. **Filed under** on a thing's card moves it to another name, or back to **Your homebrew**.

A name you added with **+ Add new** is kept by the server also while nothing is under it. **Remove this name** takes an empty one away.

## Bring in a file

**Bring in a file** takes a [PDF](homebrew-pdf.md), pasted text, [a filled-in sheet](import-formats.md), a homebrew file (JSON) or a table (CSV).
You see what was found, fill in or skip what is missing, and add what you ticked to your homebrew. Nothing that is there already is
replaced. What you have just the same already is not added again, so a file can be brought in twice; what is different, also because you changed it
since, is added beside the one you have.

Pictures and maps are not for this page ([maps from a file](map-import.md)). A ZIP goes into a game, in [the Homebrew panel](workshop.md).

## Homebrew, by Creator

One list has everything: what [the Workshop](workshop.md) has installed on this server, such as the [community homebrew](../homebrew/README.md),
under the name of who made it, and what was made or brought in here, under **Your homebrew** or the name you filed it under. Every creator
starts folded, with its name and how many entries it has. Open one, press a kind (**Items 158**, **Spells 79**), and open an entry. A search by
name, kind or creator opens what fits; **Show** keeps one kind.

An entry opens as a card: its name, what it is and whose, its facts (a spell's level, school, casting time, range, components and duration; an
item's type and rarity), its text, and the creator's own cards and art beside it. Press a picture to see it large. One card is open at a time in
a list. The words are shown as they are kept. The creator is named once, and nothing on the page leads outside the server: no address is shown
or linked, and the closing line of a text that names the original post is left out of what is shown. What is kept is not changed.

An installed collection needs no button to be used: it is in [every game](workshop.md#in-every-game) already, unless a game's DM chose "not in this
game", and the card says so. At the table its entries are in **Find** and in the lists of the hero builder under the creator's name, and its
creatures are in the DM's monster list. The line under a creator's name says whether the open game has it; **How to use it** has the rest.

A collection that is in the `homebrew` folder and is not installed is named below the list, with how to install it: in a game, as the DM, open
the **Library** tab, then **Homebrew files and collections**, choose the creator's `collection.json` and press **Install**. A server that installs
nothing (`WORKSHOP=1` and `WORKSHOP_STORE=1` are not both set) says so, and names the two switches.

The same list, to read only, is in the **Library** section of the first screen under **Homebrew**, and in a game under **Homebrew by creator**
(the DM's Library tab, a player's Journal tab). The DM is told everything; a player is told what the open game has and what **Find** would tell a
player: nothing that is the DM's alone, and no rules to look up.

### Your own things

The card of a thing you made or brought in has **Change**, **Rename**, **Copy**, **Save as file**, **Add to a game or campaign**, **Filed under**
and **Delete**. Tick several in the list to save them as one file, add them, or delete them together.
Monsters that came with a file are in the list too; they have a [builder of their own](monster-builder.md).

- **Save as file** makes one homebrew file. What a thing needs, such as the items in a pack, goes along. The file says whose work is in it and
  whether it may be passed on. If somebody else made part of it and nothing says that it may be, the page tells you to ask first.
- **Add to a game or campaign** gives away a copy. The game that is open now is offered first. What you change here later does not change it there; add it again to put the new one in its place.
  A game that is not open gets it when it is opened next.

| | A game | A campaign of your own |
|---|---|---|
| Spells, items, weapons, armor, magic items, feats, backgrounds, races, paths, rules | yes | yes |
| Poisons, diseases, traps, madness, campaign rules, story texts | yes | yes, as a rule; what it does is in its text. A campaign rule with a [ruling](improvised-actions.md#rulings-from-the-homebrew-builder) is offered under Try Something Cool |
| Classes, effects, conditions and NPCs | yes | yes |
| A pack that holds other things of your homebrew | yes, with them | yes, with them |

In a game they are in the lists of the character builder and the sheets at once, like [installed homebrew](homebrew-guide.md#what-the-table-does-not-work-out),
and the Workshop does not have to be on. Conditions and NPCs are in the DM's lists, and so are effects. They are part of the saved game, so they are in its backups.

| What | Where it is in the game |
|---|---|
| Everything but effects, conditions and NPCs | **Find**, with its text. Rules to look up (traps, poisons, diseases, madness, campaign rules, story texts) are there for the DM only |
| NPCs | **Characters**, **Monsters**, in the list of monsters |
| Conditions and effects | On the card of a figure on the map |

A spell is cast like one of the free rules. What it does is read from its text and from **Damage**, **Damage type**, **Spell attack** and **Saving
throw** under **More fields**. Write "half as much damage" in the text when a creature that makes its save still takes half.

What is in a campaign is in every game started from it, and goes along when the campaign is exported, imported or duplicated. The
[Campaign Creator](campaign-creator.md) lists it under **Rules**, where it can be removed. To change a class, an effect, a condition, an NPC or such a
pack, change it here and add it again. A game that is running already has its own copy of the campaign, so add the thing to that game too. An NPC
who stands on a map when the campaign is saved is there when a game starts, with the notes that only the DM sees.

## Not there yet

- Taking a thing out of a game again. Adding a changed one in its place works.
- Choosing what is in a pack, and a class's own starting gear and spell list: a copy, or a file, keeps what it has, and the form does not show it.

## For developers

The library itself is shared with the other builders ([the builders' library](builder-library.md), `/api/builder`). `engine/homebrew-builder.js` checks, copies the
originals, and reads and makes files; its routes are in [the API](api.md#the-homebrew-builder). `client/homebrew-page.js` is the page. The list and its
cards are `client/homebrew-list.js`, which the Library's Homebrew shelf and the game's window use too; it has the one set of names for the kinds
(`GROUPS`, `NAMES`). The page reads `GET /api/homebrew-builder/creators` and `.../creators/entry` (what is installed, read only) and
`GET /api/homebrew-builder/own` and `.../own/entry` (the DM's own, each with the name it is filed under); the names with nothing under them are
`/api/homebrew-builder/shelves`. A screen that is not the DM's reads `GET /api/homebrew/by-creator`. The import is the Homebrew panel's
(`client/workshop.js`) with a `library` in place of the Workshop's routes. A game keeps what was added in `builderEntries` of its saved state, and
every entry is checked again when it is read.
