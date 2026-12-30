# Monster builder and import

The [Campaign Creator](campaign-creator.md) makes monsters from whole stat blocks: written in a form, started from one of the free rules, or brought in from a file or pasted text. Open **Creator**, **Monsters and NPCs** in a Create session. The short **Quick creature** form is still there for a creature that needs only a few numbers.

## The Monster Builder page

The same form also has a page of its own, `/monsters.html`, linked from the first screen. It needs no game and no campaign. The server has to be started with [`BUILDERS=1`](builder-library.md); the link shows then.

1. **Make a new monster**, or **Bring in a file** (the three import steps below; pasted text works too). Nothing you have is replaced: a monster whose name you have already comes in beside it, and only when you tick it.
2. **Your monsters** lists what you made. Each one can be opened and changed, renamed, copied, saved as a file and deleted. A monster of the free rules is only ever copied: the original stays as it is.
3. **Add to a campaign or game** puts a copy where you choose. From then on the two are separate. Built-in campaigns are not offered, because they are read-only; duplicate one to get your own.
   - In a campaign it joins **Monsters and NPCs**, also in a Create session of it.
   - In a game it stands under **Homebrew** in the DM's monster list (**Characters**, **Monsters**), ready to place or to build an encounter with. When the open game's campaign has a monster of that name too, the page says so; neither is replaced. A game that is not open gets it when it is opened next.
   - A name that is taken there is said, and replaced only when you choose the same place again. Monsters already on a map stay as they are.

If the same monster was changed on another screen meanwhile, your save is refused and can be kept as a copy. A monster whose numbers grow with the party's level has no form; everything else works for it.

The page is the DM's: it asks for the DM passphrase when the server has one. The monsters are kept in [the builders' library](builder-library.md) on the server.

## Build a full monster

1. **Build a full monster** opens the form. To start from the free rules, choose one of the 317 creatures of the SRD 5.1 and press **Fill in**.
2. Fill in the stat block: size, type, armor class, hit points, speed, the six scores, saving throws, skills, senses, defenses and challenge, then its traits, actions, reactions and legendary actions. An action is an attack (to hit, reach or range, damage) or anything else, in words.
3. **At the table**, under the form, says for each entry what the tabletop does with it:
   - an attack gets a button that rolls to hit and for damage;
   - an action with a saving throw gets a button that names the ability and DC and rolls its damage;
   - everything else is text the DM reads and applies. Riders after a hit, spells, and resistances that depend on the attack ("from nonmagical attacks") are listed there too.
4. **Add monster** saves it. It joins the monster list at once, with its token picture and encounters as for any other creature. Without a picture it goes down as its first letter. **Edit** opens the same form again.

A monster has one set of numbers for every level. A creature whose profile scales with the party, or has forms or pools, is changed in [its profile file](campaign-authoring.md#creature-profiles) and is never replaced by a stat block. A token already on a map keeps its hit points when its monster is changed.

A power that recharges ("Recharge 5-6") can be used once; the DM rolls the d6 at the start of its turn and presses **Take back** when it recharges. Legendary actions are counted by the DM.

When the game plays the monster's turn, it makes the attacks its Multiattack names ("one with its bite and two with its claws"). When the text names none, or leaves a choice ("two melee attacks"), it repeats the first melee attack that reaches the hero.

## Import and export

**Import monsters** reads:

- a **monster file** (`.json`): what **Export** writes, one monster's fields, a list of them, or one [profile file](campaign-authoring.md#creature-profiles) of a campaign;
- **pasted stat blocks** in the layout of the SRD 5.1, one or many, or a text file of them: the name, a line like "Small humanoid (goblinoid), neutral evil", then Armor Class and the rest. Text copied from a PDF may have its lines broken anywhere. Text copied from a website, out of a homebrew editor with its marks, and the newer layout ("AC 15", "CR 3") are read too. A bonus action is kept among the actions with "(Bonus Action)" behind its name; lair actions, regional effects and mythic actions are named and passed over;
- a **PDF** with text in it: the monsters in it are found, up to 500, and everything else is named and passed over. It is read in your browser and sent nowhere. A scan is only pictures and cannot be read;
- a **filled in sheet** ([standard formats](import-formats.md)), as text or a PDF. **Save a blank sheet to fill in** gives you one.

A word-processor document has to be saved as a PDF or as text first. When a file cannot be read, the page says why.

The screen has three steps: choose, check, add. Nothing is saved before the last one.

In the second step each monster is **Ready**, or shows a box for every spot that could not be read, with a plain name and an example. Fill in what you know and press **Save answers**. A box left empty is skipped, and beside it stands what happens then: a number gets a stand-in (10 for an armor class), anything else is left out. **Skip all of these** does that for all of them. What was skipped is listed, and is written in the monster's notes so you can put it right later. An answer that will not do stays in its box with the reason. The other standard fields of a 2014 stat block that were not found, such as saving throws or senses, are folded away under **Not found, and not needed**: many monsters have none.

Untick a monster you do not want, or open it with **See or change everything**. Those that still have open spots stay on the screen when you add the others. A creature of the same name is replaced only when **Replace creatures of the same name** is ticked.

**Export** writes the campaign's monsters to one file: a full monster as its stat block, any other creature with attacks or powers as its profile. Token pictures and the DM's own notes are not in it. The files of other programs are not read.

Import only what you may use, and share only what you may share. A monster that starts from the SRD keeps the SRD's credit in its note and in an exported file, and a changed one says that it was changed.

## The file

```json
{
  "format": "diabolic-vtt-homebrew",
  "schemaVersion": 1,
  "source": { "id": "my-campaign", "sharing": "private" },
  "packVersion": "1.0.0",
  "ruleset": "5e-2014",
  "entries": [
    { "kind": "monster", "id": "bog-lurker", "name": "Bog Lurker",
      "data": {
        "size": "Large", "type": "monstrosity", "alignment": "unaligned",
        "ac": 13, "acNote": "natural armor", "hp": 45, "hitDice": "6d10 + 12", "speed": "20 ft., swim 40 ft.",
        "abilities": { "str": 17, "dex": 10, "con": 14, "int": 3, "wis": 12, "cha": 5 }, "cr": "2",
        "actions": [ { "name": "Bite", "text": "Melee Weapon Attack: +5 to hit, reach 5 ft., one target. Hit: 12 (2d8 + 3) piercing damage." } ]
      } }
  ]
}
```

`data` has the fields of an entry of `app/catalogs/srd-5.1/monsters.json`: `size`, `type`, `tags`, `alignment`, `ac`, `acNote`, `hp`, `hitDice`, `speed`, `abilities`, `saves`, `skills`, `vulnerabilities`, `resistances`, `immunities`, `conditionImmunities`, `senses`, `languages`, `cr`, `xp`, `traits`, `actions`, `reactions`, `legendaryIntro` and `legendaryActions` (the lists hold `{ "name", "text" }`), and optionally `source` (`{ "name", "license", "attribution" }`), and `class` with `classLevel` (1 to 20) for the few monsters that also have a class. `size`, `type`, `ac`, `hp` and `abilities` are required. An `id` has at most 60 letters, and `source.id` 77; an export whose campaign has the name of one that comes with the application gets `my-` in front. Entries of other kinds are passed over and named.

A monster whose numbers grow with the party's level is carried as its whole profile instead: `"data": { "form": "levels", "profile": { ... } }`, with the fields of a [creature profile](campaign-authoring.md#creature-profiles) and the entry's own name in it. It is imported as it is; a picture or a note it points to is kept only when the campaign has that file. The builder's form does not open it. Any other `form` is refused.

A file holds up to 200 monsters.

## In the campaign

A full monster is the same two files as any creature: its note, and `content/monster-profiles/<Name>.json`. The stat block is kept in the profile file as `statBlock`, beside the numbers made from it. An older version of the application ignores that field and plays the numbers. In the note the DM's own text is under `## Notes`; the stat block above it is written again whenever the monster is saved.

The reading, checking and compiling is `app/engine/monster-statblock.js`; the server and the page use the same module. `app/client/monster-files.js` tells the kinds of file apart and hands PDFs and sheets to [the homebrew readers](homebrew-pdf.md). The route is `POST /api/creator/monsters` ([API](api.md#campaign-creator-and-campaign-packages-json)).
