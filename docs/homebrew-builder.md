# The Homebrew Builder

Make and change your own spells, magic items, items, weapons, armor, feats, backgrounds, races, classes, paths of classes, rules and features,
poisons, diseases, traps, madness, campaign rules, story texts, effects, conditions and NPCs. You need no game and no campaign. Open **Homebrew Builder** on the first page, or `/homebrew.html`.

The builders are off unless the server is started with `BUILDERS=1`. What you make is then kept in the server's database, also when games are in
files. It is for the DM: a server with a passphrase asks for it.

## Make something

1. Under **Make a new**, choose what it is.
2. Under **Start from**, choose an empty form or something from the free rules (SRD 5.1). You get a copy; the original never changes.
3. Fill in the form. Only the fields marked *needed* must be there. **More fields** holds what few things have.
4. Press **Save**.

The fields are the same as in [the standard formats](import-formats.md). Tick **Only the DM may see it** for what players should not find in their
lists.

## Bring in a file

**Bring in a file** takes a [PDF](homebrew-pdf.md), pasted text, [a filled-in sheet](import-formats.md), a homebrew file (JSON) or a table (CSV).
You see what was found, fill in or skip what is missing, and add what you ticked to your homebrew. Nothing that is there already is
replaced. What you have just the same already is not added again, so a file can be brought in twice; what is different, also because you changed it
since, is added beside the one you have.

Pictures and maps are not for this page ([maps from a file](map-import.md)). A ZIP goes into a game, in [the Homebrew panel](workshop.md).

## Installed homebrew, by creator

Above **Your homebrew** the page lists what [the Workshop](workshop.md) has installed on this server, such as the
[community homebrew](../homebrew/README.md), under the name of who made it. Each creator has a section with the link their collection gives, and
their entries by kind: items, spells, creatures, species, subclasses and the rest. Search by name or creator, or choose one kind. Open an entry to
read it: its words are shown as the creator wrote them, with the creator's own cards and art, who made them and the original post. Nothing is
changed here, and the list is for the DM.

An installed collection needs no button to be used: it is in [every game](workshop.md#in-every-game) already, unless a game's DM chose "not in this
game". At the table its entries are in **Find** and in the lists of the hero builder under the creator's name, and its creatures are in the DM's
monster list. The section says whether the game that is open now has it.

A collection that is in the `homebrew` folder and is not installed is named below the list, with how to install it: in a game, as the DM, open
**Characters**, then **Homebrew**, choose the creator's `collection.json` and press **Install**. A server that installs nothing (`WORKSHOP=1` and
`WORKSHOP_STORE=1` are not both set) says so, and names the two switches.

## Your homebrew

Each thing can be opened, renamed, copied, saved as a file, added to a campaign or a game, and deleted. Tick several to do it with all of them.
Monsters that came with a file are in the list too; they have a [builder of their own](monster-builder.md).

- **Save as file** makes one homebrew file. What a thing needs, such as the items in a pack, goes along. The file says whose work is in it and
  whether it may be passed on. If somebody else made part of it and nothing says that it may be, the page tells you to ask first.
- **Add to a campaign or game** gives away a copy. What you change here later does not change it there; add it again to put the new one in its place.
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
originals, and reads and makes files; its routes are in [the API](api.md#the-homebrew-builder). `client/homebrew-page.js` is the page, with its list of installed homebrew (`GET /api/homebrew-builder/creators` and `.../creators/entry`, read only). The import
is the Homebrew panel's (`client/workshop.js`) with a `library` in place of the Workshop's routes. A game keeps what was added in
`builderEntries` of its saved state, and every entry is checked again when it is read.
