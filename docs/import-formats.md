# Standard formats

Every kind of thing you import has one format: the same fields, with the same names, however it reaches the game. A PDF, pasted text, a table
or a sheet you fill in is made into it, you check it, and only then it is saved.

| What you have | What happens |
|---|---|
| **A blank sheet, filled in** | The surest way. Every field is named, nothing has to be guessed |
| [A PDF, or pasted text](homebrew-pdf.md) | The fields are found by the way 5e books are laid out |
| [A table (CSV)](homebrew-guide.md#a-table-from-a-spreadsheet) | A column for each field, a row for each thing. Not for monsters, classes and effects |
| [A homebrew file (JSON)](workshop.md#files-of-entries) | The standard format itself. **Save them as a file** in the Homebrew panel writes one |

In all of them a spot that is missing is asked for, and you may fill it in or skip it.

## Fill in a sheet

1. In the **Homebrew** panel open **Or fill in a blank sheet**, choose the kind and save it. The same sheets are in [import-sheets](import-sheets/).
2. Open it with any writing program and write behind the colons. What stands in square brackets only explains.
   - **needed**: the game cannot use the thing without it.
   - Leave a line empty when you do not know it. Write `-` when there is none, and you are not asked again.
   - For another thing copy everything from `Kind` on, below the first. One file may hold as many as you like, of different kinds.
3. Save it as text or as a PDF, and choose the file in the Homebrew panel. A word-processor document has to be saved as one of the two.

## Characters and maps

These are no part of a homebrew file, because they belong to a game and not to a collection.

- **A character** is a hero with its own file. The guided builder and the hero's sheet are where it is made.
- **A map** is a picture and its [room setup](map-configuration.md): the size of a square, walls, doors, windows, lights and areas. Only the picture is needed. It comes from [a picture, a PDF or a Universal VTT file](map-import.md), or as [rooms in a ZIP](workshop.md#rooms).

## Where a thing belongs

Everything goes where the rules of the game, the System Reference Document 5.1, have it, also a thing that one campaign made up. Which campaign it is from is told by its
collection and never by its kind. Only what has no place in those rules is in the last part.

| In the SRD 5.1 | Kind | Remarks |
|---|---|---|
| Races and subraces | `race`, `subrace` | |
| Classes and subclasses with their features | `class`, `subclass` | |
| Backgrounds | `background` | |
| Feats | `feat` | A feat that a book gives stays a feat. The book is a magic item that grants it |
| Weapons, armor and shields | `weapon`, `armor` | |
| Adventuring gear, tools, equipment packs, trade goods, mounts and vehicles | `item` | `tool`, `pack` and `mountOrVehicle` tell the tables apart |
| Magic items: armor, weapons, potions, rings, rods, scrolls, staffs, wands, wondrous items | `magic-item` | `category` is which of these, `type` the line of the book ("Wondrous item, rare"), `consumable` that it is used up. A candy that raises Strength is a wondrous item, as a Tome of Understanding is |
| Spells | `spell` | |
| Monsters, by size and type | `monster` | |
| Nonplayer characters | `npc` | Somebody with a name; the numbers may be those of a monster |
| Conditions | `condition` | |
| Poisons | `poison` | By how it gets in: contact, ingested, inhaled, injury |
| Diseases | `disease` | |
| Traps | `trap` | Also a hazard of a place that works like one, with the type `hazard` |
| Madness | `madness` | Short-term, long-term, indefinite |
| A feature or power that belongs to something else, such as a power of a person, a feat or a magic item | `ability` | `partOf` says whose it is |

| Campaign-specific | Kind | What goes there |
|---|---|---|
| A rule that a campaign made up | `mechanic` | A stage of corruption, a trust score, a trick that weakens every later monster, a clock |
| A text that is only story | `lore` | A song, a letter, a book that gives nothing |

The rules of the game write no kinds for rests, light or travel; a homebrew rule about them is a `mechanic`. `effect` is an effect that is put on a token at the table.

## What a thing does

An entry of **any** kind may have `effects`: a list of what it gives or takes, as data. The text stays beside it for people. A sheet takes the short words of the list in
[Item](#item), one in a line; a file may say all of this. (A `condition` has its own list, `does`, and its `effects` are words.)

```json
"effects": [
  { "kind": "add", "stat": "ability.str", "value": 1, "highest": 30, "action": "bonus action", "usedUp": true, "stack": "cumulative", "duration": { "kind": "event", "event": "campaign-end" } },
  { "kind": "damage", "damage": "fire", "dice": "2d6", "levels": [ { "level": 5, "dice": "3d6" } ], "range": 60, "save": { "ability": "dex", "dc": 13, "half": true } }
]
```

| `kind` | Says what it is about in | Such as |
|---|---|---|
| `add`, `minimum`, `maximum`, `set` | `stat`: `ability.str` to `ability.cha`, `ac`, `speed`, `attack`, `damage`, `criticalThreshold`, `saves`, `abilityChecks`, `spellAttack`, `spellDc`, `hpMax`, `initiative`, `hp`, `reactions` | +1 Strength; speed 0; not below 1 hit point |
| `roll-mode`, `bonus-die`, `reroll` | `roll`: `attack`, `check`, `check.stealth`, `check.str`, `save`, `save.wis`, `death-save`, `initiative` | Advantage (`mode`) on Stealth; a d4 (`dice`) on one save |
| `defense`, `damage`, `reduce-damage` | `damage`: a damage type, or `all` | Resistance (`mode`) to fire; 2d6 cold; 1d8 less fire damage |
| `heal`, `temporary-hp` | | 2d6+2 hit points |
| `condition`, `end-condition`, `condition-immunity` | `id`: the condition | Frightened; no longer charmed |
| `grant` | `category` (`spell`, `ability`, `condition`, `skill`, `feat`, `choice`) and `id` | The spell Fear; one of three skills |
| `other` | `text` | What no other word fits |

What it is about may be a list. All of it counts, or `choose` says how many of them are picked. Every other field may be left out, and one that is left out is not known:

| Field | What it says |
|---|---|
| `value`, or `dice`, `times`, `plus` | How much: a number; dice, how many times over ("half the level, rounded up") and what is added ("proficiency bonus") |
| `lowest`, `highest` | The limit that the result never passes |
| `level`, `levels` | The level it starts at; what is different from a higher level on: `level` with `value`, `dice`, `uses`, `range`, `targets` or `text` |
| `target`, `range`, `when` | Whom, how far in feet, and in what case |
| `action` | `none`, `action`, `bonus action`, `reaction` or `minute` |
| `uses`, `recharge`, `charges`, `usedUp` | How often until what gives it back; what it costs of the thing's charges; that the thing is gone afterwards |
| `save` | `ability`, `dc` (a number, or words when it grows) and `half` |
| `duration` | `{ "kind": "instant" }`, `permanent`, `rounds` with `rounds`, `event` with `event` (`short-rest`, `long-rest`, `encounter-end`, `death`, `campaign-end`, `concentration-end`, `unequip`, `dismiss`, `used`), or `turn` with `at` (`start`, `end`) and `of` (`source`, `target`) |
| `concentration`, `stack` | Needs concentration; `cumulative`, `unique` (the same again does not count twice) or `replace` |
| `name`, `stage`, `text`, `from` | What it is called, the stage it comes with, words for people, and the file that says it |

Two links between entries: `partOf` is the key of what a power belongs to, or a list of them. `replaces` is the key of an entry of the same collection that this one stands for:
the earlier one stays for the games that name it, and lists have only the new one. What the game plays of a homebrew thing besides its
effects is in [the Workshop](workshop.md#what-a-file-may-hold).

**What the game does with them.** For an item, a magic item, a weapon, armor or a feat that a hero made with the builder has (worn, and attuned if it asks for that), the sheet carries out
by itself what always holds: changes of a number, a fixed ability score (the better one stays), resistance, immunity and vulnerability, skills and spells it grants, immunity to a condition,
and advantage on checks, one skill, saving throws, death saves, attacks or initiative. A spell with `uses` that a long or short rest brings back is on the spell list with its own counter, and anything
else with such `uses`, or `charges` of the thing, has a counter. Whatever has a `when`, `stage`, `choose`, `dice`, `save`, an action, a time that runs out, a limit such as `highest`, or somebody else as its `target` stays
with the DM: the thing's text says it, and the builder's list names it. A number that the entry also has in a field of its own (`acBonus`, `saveBonus`, ...) counts once, from that field.
A thing that is used up (`consumable`) gives nothing by being carried.

## Every kind and its fields

"asked for" means: a rulebook usually says it, so you are asked when it is missing. The others are only looked for. In a file the name stands beside `data`, as does `dmOnly`; all else is in `data`.

<!-- made by tools/import_formats.js: begin -->

### Spell

`spell` in a file. [Blank sheet](import-sheets/spell.txt).

| On the sheet | Needed | What goes in | In a file |
|---|---|---|---|
| Name | **yes** | a line of text | `"name": "Lantern Call"` |
| Spell level | **yes** | Cantrip, or Level 1 to Level 9 | `"level": 1` |
| School of magic | asked for | Abjuration, Conjuration, Divination, Enchantment, Evocation, Illusion, Necromancy, Transmutation | `"school": "conjuration"` |
| Casting time | asked for | a line of text | `"castingTime": "1 action"` |
| Range | asked for | a line of text | `"range": "60 feet"` |
| Components | asked for | V, S, M, the material in brackets | `"components": ["V","S","M"]` |
| Material |  | a line of text | `"material": "a feather"` |
| Duration | asked for | a line of text | `"duration": "Up to 1 minute"` |
| Needs concentration |  | yes or no | `"concentration": true` |
| Can be cast as a ritual |  | yes or no | `"ritual": true` |
| Classes that can learn it | asked for | words with commas between them | `"classes": ["wizard","sorcerer"]` |
| Damage |  | dice | `"damage": "2d6"` |
| Damage type |  | Acid, Bludgeoning, Cold, Fire, Force, Lightning, Necrotic, Piercing, Poison, Psychic, Radiant, Slashing, Thunder | `"damageType": "bludgeoning"` |
| Spell attack |  | Ranged, Melee | `"attack": "melee"` |
| Saving throw |  | Strength, Dexterity, Constitution, Intelligence, Wisdom, Charisma | `"save": "dex"` |
| Description | asked for | text, as long as it needs | `"text": "What it is and what it does."` |
| Page in the book |  | a whole number | `"page": 12` |
| Only for the DM |  | yes or no | `"dmOnly": true` |

### Item

`item` in a file. [Blank sheet](import-sheets/item.txt).

| On the sheet | Needed | What goes in | In a file |
|---|---|---|---|
| Name | **yes** | a line of text | `"name": "Lantern Call"` |
| Price | asked for | an amount and a coin: cp, sp, ep, gp or pp | `"cost": {"amount":5,"unit":"gp"}` |
| Weight in pounds | asked for | a number of pounds | `"weight": 3` |
| Group |  | a line of text | `"group": "Adventuring gear"` |
| Is a tool |  | yes or no | `"tool": true` |
| Is a pack of several things |  | yes or no | `"pack": true` |
| Is a mount or vehicle |  | yes or no | `"mountOrVehicle": true` |
| Carries, in pounds |  | a number | `"capacity": 480` |
| Kind of magic item |  | a line of text | `"type": "Wondrous item"` |
| Category |  | a line of text | `"category": "wondrous item"` |
| Rarity |  | words with commas between them | `"rarity": ["uncommon"]` |
| Needs attunement |  | yes or no | `"attunement": true` |
| Charges |  | a number, and when they come back | `"charges": {"max":3,"recharge":"dawn"}` |
| Is used up |  | yes or no | `"consumable": true` |
| Bonus to armor class |  | a whole number | `"acBonus": 1` |
| Bonus to attack rolls |  | a whole number | `"attackBonus": 1` |
| Bonus to damage |  | a whole number | `"damageBonus": 1` |
| Bonus to saving throws |  | a whole number | `"saveBonus": 1` |
| Bonus to ability checks |  | a whole number | `"abilityCheckBonus": 1` |
| Bonus to spell attacks |  | a whole number | `"spellAttackBonus": 1` |
| Bonus to spell save DC |  | a whole number | `"spellDcBonus": 1` |
| Effects |  | a line for each thing it does | `"effects": [{"kind":"add","stat":"ability.str","value":1}]` |
| Description |  | text, as long as it needs | `"text": "What it is and what it does."` |
| Page in the book |  | a whole number | `"page": 12` |
| Only for the DM |  | yes or no | `"dmOnly": true` |

### Magic item

`magic-item` in a file. [Blank sheet](import-sheets/magic-item.txt).

| On the sheet | Needed | What goes in | In a file |
|---|---|---|---|
| Name | **yes** | a line of text | `"name": "Lantern Call"` |
| Kind of magic item | asked for | a line of text | `"type": "Wondrous item"` |
| Category |  | a line of text | `"category": "wondrous item"` |
| Rarity | asked for | Common, Uncommon, Rare, Very rare, Legendary, Artifact, Varies | `"rarity": ["uncommon"]` |
| Needs attunement | asked for | yes or no | `"attunement": true` |
| Charges |  | a number, and when they come back | `"charges": {"max":3,"recharge":"dawn"}` |
| Is used up |  | yes or no | `"consumable": true` |
| Weight in pounds |  | a number of pounds | `"weight": 3` |
| Bonus to armor class |  | a whole number | `"acBonus": 1` |
| Bonus to attack rolls |  | a whole number | `"attackBonus": 1` |
| Bonus to damage |  | a whole number | `"damageBonus": 1` |
| Bonus to saving throws |  | a whole number | `"saveBonus": 1` |
| Bonus to ability checks |  | a whole number | `"abilityCheckBonus": 1` |
| Bonus to spell attacks |  | a whole number | `"spellAttackBonus": 1` |
| Bonus to spell save DC |  | a whole number | `"spellDcBonus": 1` |
| Effects |  | a line for each thing it does | `"effects": [{"kind":"add","stat":"ability.str","value":1}]` |
| Description | asked for | text, as long as it needs | `"text": "What it is and what it does."` |
| Page in the book |  | a whole number | `"page": 12` |
| Only for the DM |  | yes or no | `"dmOnly": true` |

### Weapon

`weapon` in a file. [Blank sheet](import-sheets/weapon.txt).

| On the sheet | Needed | What goes in | In a file |
|---|---|---|---|
| Name | **yes** | a line of text | `"name": "Lantern Call"` |
| Simple or martial | **yes** | Simple, Martial | `"category": "martial"` |
| Melee or ranged | **yes** | Melee, Ranged | `"weaponKind": "ranged"` |
| Damage | **yes** | dice | `"damage": "1d8"` |
| Damage type | **yes** | Acid, Bludgeoning, Cold, Fire, Force, Lightning, Necrotic, Piercing, Poison, Psychic, Radiant, Slashing, Thunder | `"damageType": "bludgeoning"` |
| Properties | asked for | words with commas between them | `"properties": ["finesse","light"]` |
| Range, normal and long, in feet |  | two numbers with a slash | `"range": [20,60]` |
| Damage with two hands |  | dice | `"versatile": "1d10"` |
| Bonus to attack rolls |  | a whole number | `"attackBonus": 1` |
| Bonus to damage |  | a whole number | `"damageBonus": 1` |
| Price | asked for | an amount and a coin: cp, sp, ep, gp or pp | `"cost": {"amount":5,"unit":"gp"}` |
| Weight in pounds | asked for | a number of pounds | `"weight": 3` |
| Effects |  | a line for each thing it does | `"effects": [{"kind":"add","stat":"ability.str","value":1}]` |
| Description |  | text, as long as it needs | `"text": "What it is and what it does."` |
| Only for the DM |  | yes or no | `"dmOnly": true` |

### Armor

`armor` in a file. [Blank sheet](import-sheets/armor.txt).

| On the sheet | Needed | What goes in | In a file |
|---|---|---|---|
| Name | **yes** | a line of text | `"name": "Lantern Call"` |
| Kind of armor | **yes** | Light, Medium, Heavy, Shield | `"category": "medium"` |
| Armor class without Dexterity (a shield: 2) | **yes** | a whole number | `"baseAc": 14` |
| Dexterity that counts | asked for | All of it, 2 at most, None | `"dex": "max2"` |
| Strength needed |  | a whole number | `"strength": 13` |
| Disadvantage on Stealth |  | yes or no | `"stealthDisadvantage": true` |
| Bonus to armor class |  | a whole number | `"acBonus": 1` |
| Price | asked for | an amount and a coin: cp, sp, ep, gp or pp | `"cost": {"amount":5,"unit":"gp"}` |
| Weight in pounds | asked for | a number of pounds | `"weight": 3` |
| Effects |  | a line for each thing it does | `"effects": [{"kind":"add","stat":"ability.str","value":1}]` |
| Description |  | text, as long as it needs | `"text": "What it is and what it does."` |
| Only for the DM |  | yes or no | `"dmOnly": true` |

### Monster

`monster` in a file. [Blank sheet](import-sheets/monster.txt).

| On the sheet | Needed | What goes in | In a file |
|---|---|---|---|
| Name | **yes** | a line of text | `"name": "Lantern Call"` |
| Size | **yes** | Tiny, Small, Medium, Large, Huge, Gargantuan | `"size": "Medium"` |
| Kind of creature | **yes** | a word | `"type": "beast"` |
| Tags |  | a line of text | `"tags": "goblinoid"` |
| Alignment |  | a line of text | `"alignment": "neutral evil"` |
| Class |  | a class, for a monster that has one | `"class": "wizard"` |
| Level of the class |  | a number from 1 to 20 | `"classLevel": 5` |
| Armor class | **yes** | a number from 1 to 40 | `"ac": 13` |
| Armor |  | a line of text | `"acNote": "natural armor"` |
| Hit points | **yes** | a number from 1 to 9999 | `"hp": 22` |
| Hit dice |  | dice | `"hitDice": "4d8 + 4"` |
| Speed |  | feet, and other ways to move | `"speed": "30 ft., swim 30 ft."` |
| Strength | **yes** | a number from 1 to 30 | `"abilities": { "str": 14 }` |
| Dexterity | **yes** | a number from 1 to 30 | `"abilities": { "dex": 14 }` |
| Constitution | **yes** | a number from 1 to 30 | `"abilities": { "con": 14 }` |
| Intelligence | **yes** | a number from 1 to 30 | `"abilities": { "int": 14 }` |
| Wisdom | **yes** | a number from 1 to 30 | `"abilities": { "wis": 14 }` |
| Charisma | **yes** | a number from 1 to 30 | `"abilities": { "cha": 14 }` |
| Saving throws |  | abilities, each with a number | `"saves": "Dex +6, Con +13"` |
| Skills |  | skills, each with a number | `"skills": "Stealth +6"` |
| Vulnerable to |  | kinds of damage | `"vulnerabilities": "fire"` |
| Resists |  | kinds of damage | `"resistances": "cold"` |
| Immune to damage |  | kinds of damage | `"immunities": "poison"` |
| Immune to conditions |  | conditions | `"conditionImmunities": "charmed"` |
| Senses |  | a line of text | `"senses": "darkvision 60 ft."` |
| Languages |  | a line of text | `"languages": "Common"` |
| Challenge rating |  | 0, 1/8, 1/4, 1/2 or 1 to 30 | `"cr": "1/2"` |
| Experience points |  | a number | `"xp": 100` |
| Traits |  | a paragraph for each: its name, a full stop, what it does | `"traits": [{"name":"Drawn to Light","text":"The crab moves toward the brightest light."}]` |
| Actions | asked for | a paragraph for each: its name, a full stop, what it does | `"actions": [{"name":"Claw","text":"Melee Weapon Attack: +4 to hit, reach 5 ft., one target. Hit: 6 (1d8 + 2) bludgeoning damage."}]` |
| Reactions |  | a paragraph for each: its name, a full stop, what it does | `"reactions": [{"name":"Shell","text":"The crab adds 2 to its armor class against one attack."}]` |
| Legendary actions, the first lines |  | text | `"legendaryIntro": "The crab can take 1 legendary action."` |
| Legendary actions |  | a paragraph for each: its name, a full stop, what it does | `"legendaryActions": [{"name":"Scuttle","text":"The crab moves up to its speed."}]` |
| Only for the DM |  | yes or no | `"dmOnly": true` |

### NPC

`npc` in a file. [Blank sheet](import-sheets/npc.txt).

| On the sheet | Needed | What goes in | In a file |
|---|---|---|---|
| Name | **yes** | a line of text | `"name": "Lantern Call"` |
| Race | **yes** | a line of text | `"race": "Half-elf"` |
| Class |  | one of the list | `"class": "wizard"` |
| Level of the class |  | a whole number | `"level": 3` |
| Path of the class |  | a line of text | `"subclass": "School of the Lamp"` |
| Who they are | asked for | a line of text | `"role": "Keeper of the harbor lamp"` |
| Size |  | Tiny, Small, Medium, Large, Huge, Gargantuan | `"size": "Small"` |
| Kind of creature |  | a line of text | `"type": "humanoid"` |
| Alignment |  | a line of text | `"alignment": "neutral good"` |
| What players may know | asked for | text, as long as it needs | `"text": "What it is and what it does."` |
| Notes for the DM only | asked for | text, as long as it needs | `"dmNotes": "What it is and what it does."` |
| Picture |  | a line of text | `"picture": "/uploads/lamp-keeper.png"` |
| Uses the numbers of |  | a monster of the free rules by its name, or any by its key | `"monster": "srd-5-1:monster:mage"` |
| Armor class | asked for | a whole number | `"statBlock": { "ac": 12 }` |
| Hit points | asked for | a whole number | `"statBlock": { "hp": 18 }` |
| Hit dice |  | a line of text | `"statBlock": { "hitDice": "4d8" }` |
| Speed |  | a line of text | `"statBlock": { "speed": "30 ft." }` |
| Ability scores | asked for | abilities, each with a score from 1 to 30 | `"statBlock": { "abilities": {"str":8,"dex":14,"con":11,"int":16,"wis":12,"cha":13} }` |
| Saving throws |  | a line of text | `"statBlock": { "saves": "Int +5, Wis +3" }` |
| Skills |  | a line of text | `"statBlock": { "skills": "Arcana +5" }` |
| Vulnerable to |  | a line of text | `"statBlock": { "vulnerabilities": "fire" }` |
| Resists |  | a line of text | `"statBlock": { "resistances": "cold" }` |
| Immune to damage |  | a line of text | `"statBlock": { "immunities": "poison" }` |
| Immune to conditions |  | a line of text | `"statBlock": { "conditionImmunities": "charmed" }` |
| Senses |  | a line of text | `"statBlock": { "senses": "darkvision 60 ft." }` |
| Languages |  | a line of text | `"statBlock": { "languages": "Common" }` |
| Challenge rating |  | a line of text | `"statBlock": { "cr": "1/2" }` |
| Traits |  | a paragraph for each: its name, a full stop, what it does | `"statBlock": { "traits": [{"name":"Lamp Sight","text":"She sees in dim light as if it were bright."}] }` |
| Actions |  | a paragraph for each: its name, a full stop, what it does | `"statBlock": { "actions": [{"name":"Dagger","text":"Melee Weapon Attack: +4 to hit, reach 5 ft., one target. Hit: 4 (1d4 + 2) piercing damage."}] }` |
| Reactions |  | a paragraph for each: its name, a full stop, what it does | `"statBlock": { "reactions": [{"name":"Shutter","text":"She closes the lamp when somebody comes near."}] }` |
| Only for the DM |  | yes or no | `"dmOnly": true` |

### Feat

`feat` in a file. [Blank sheet](import-sheets/feat.txt).

| On the sheet | Needed | What goes in | In a file |
|---|---|---|---|
| Name | **yes** | a line of text | `"name": "Lantern Call"` |
| Prerequisite |  | a line of text | `"prerequisite": "Dexterity 13 or higher"` |
| Ability scores that go up |  | abilities, each with a number | `"abilityBonus": {"dex":1}` |
| Bonus to armor class |  | a whole number | `"acBonus": 1` |
| Bonus to saving throws |  | a whole number | `"saveBonus": 1` |
| Bonus to initiative |  | a whole number | `"initiativeBonus": 1` |
| Feet of speed more |  | a whole number | `"speedBonus": 10` |
| Hit points more for each level |  | a whole number | `"hpPerLevel": 2` |
| Hit points more |  | a whole number | `"hpMaxBonus": 5` |
| Effects |  | a line for each thing it does | `"effects": [{"kind":"add","stat":"ability.str","value":1}]` |
| Description | asked for | text, as long as it needs | `"text": "What it is and what it does."` |
| Page in the book |  | a whole number | `"page": 12` |
| Only for the DM |  | yes or no | `"dmOnly": true` |

### Background

`background` in a file. [Blank sheet](import-sheets/background.txt).

| On the sheet | Needed | What goes in | In a file |
|---|---|---|---|
| Name | **yes** | a line of text | `"name": "Lantern Call"` |
| Two skills it teaches | **yes** | skills with commas between them | `"skills": ["Insight","Religion"]` |
| Tools to choose | asked for | None, One, Two | `"toolChoices": 1` |
| Languages to choose | asked for | None, One, Two | `"languageChoices": 1` |
| Tools it names |  | names with commas between them | `"tools": ["Forgery kit"]` |
| Its feature | asked for | a line of text | `"feature": "Shelter of the Faithful"` |
| Description | asked for | text, as long as it needs | `"text": "What it is and what it does."` |
| Only for the DM |  | yes or no | `"dmOnly": true` |

### Race

`race` in a file. [Blank sheet](import-sheets/race.txt).

| On the sheet | Needed | What goes in | In a file |
|---|---|---|---|
| Name | **yes** | a line of text | `"name": "Lantern Call"` |
| Ability scores that go up | asked for | abilities, each with a number | `"abilityBonus": {"dex":2,"wis":1}` |
| Size | asked for | Small, Medium, Large | `"size": "medium"` |
| Speed in feet | asked for | a whole number | `"speed": 30` |
| Darkvision in feet |  | a whole number | `"darkvision": 60` |
| Languages | asked for | names with commas between them | `"languages": ["Common","Elvish"]` |
| Names of its traits | asked for | names with commas between them | `"traits": ["Keen Senses","Trance"]` |
| Skills it knows |  | skills with commas between them | `"skills": ["Perception"]` |
| Tools it knows |  | names with commas between them | `"tools": ["Smith's tools"]` |
| Weapons it knows |  | names with commas between them | `"weapons": ["Longsword","shortbow"]` |
| Damage it resists |  | words with commas between them | `"resistances": ["poison"]` |
| Hit points more for each level |  | a whole number | `"hpPerLevel": 1` |
| Description | asked for | text, as long as it needs | `"text": "What it is and what it does."` |
| Only for the DM |  | yes or no | `"dmOnly": true` |

### Path of a class

`subclass` in a file. [Blank sheet](import-sheets/subclass.txt).

| On the sheet | Needed | What goes in | In a file |
|---|---|---|---|
| Name | **yes** | a line of text | `"name": "Lantern Call"` |
| Path of which class | **yes** | Barbarian, Bard, Cleric, Druid, Fighter, Monk, Paladin, Ranger, Rogue, Sorcerer, Warlock, Wizard | `"subclassOf": "bard"` |
| Features and their levels | **yes** | a line for each: the level, a colon, the name, a full stop, what it does | `"featuresByLevel": [{"level":3,"name":"Shadow Step"}]` |
| Description | asked for | text, as long as it needs | `"text": "What it is and what it does."` |
| Only for the DM |  | yes or no | `"dmOnly": true` |

### Class

`class` in a file. [Blank sheet](import-sheets/class.txt).

| On the sheet | Needed | What goes in | In a file |
|---|---|---|---|
| Name | **yes** | a line of text | `"name": "Lantern Call"` |
| Hit die | **yes** | d6, d8, d10, d12 | `"hitDie": 8` |
| Its two saving throws | **yes** | two abilities | `"saves": ["dex","wis"]` |
| How many skills it chooses | **yes** | a whole number | `"skillCount": 2` |
| Skills to choose from | **yes** | skills with commas between them | `"skills": ["Athletics","Insight","Survival"]` |
| Armor it knows | asked for | light, medium, heavy, shields | `"armor": ["light","medium","shields"]` |
| Weapons it knows | asked for | names with commas between them | `"weapons": ["simple","longsword"]` |
| Tools it knows |  | names with commas between them | `"tools": ["thieves-tools"]` |
| Features and their levels | **yes** | a line for each: the level, a colon, the name, a full stop, what it does | `"featuresByLevel": [{"level":1,"name":"Carried Flame"}]` |
| Spell slots |  | like a wizard, a paladin or a warlock, with Intelligence, Wisdom or Charisma. For example: Like a wizard, with Wisdom | `"casting": {"type":"full","ability":"wis","mode":"prepared"}` |
| Description | asked for | text, as long as it needs | `"text": "What it is and what it does."` |
| Only for the DM |  | yes or no | `"dmOnly": true` |

### Effect

`effect` in a file. [Blank sheet](import-sheets/effect.txt).

| On the sheet | Needed | What goes in | In a file |
|---|---|---|---|
| Name | **yes** | a line of text | `"name": "Lantern Call"` |
| What it changes | **yes** | a line for each change | `"operations": [{"kind":"add","stat":"saves","value":1}]` |
| How long it lasts | asked for | rounds, minutes, or until something happens | `"duration": {"kind":"rounds","rounds":10}` |
| Description | asked for | text, as long as it needs | `"text": "What it is and what it does."` |
| Only for the DM |  | yes or no | `"dmOnly": true` |

### Condition

`condition` in a file. [Blank sheet](import-sheets/condition.txt).

| On the sheet | Needed | What goes in | In a file |
|---|---|---|---|
| Name | **yes** | a line of text | `"name": "Lantern Call"` |
| What it does | asked for | a line for each, from the list below this table | `"does": ["attack-disadvantage","speed-zero"]` |
| Description | asked for | text, as long as it needs | `"text": "What it is and what it does."` |
| Only for the DM |  | yes or no | `"dmOnly": true` |

What a condition can do. Each is something the conditions of the 2014 rules do already; write it as in either column. Anything else belongs in the description, and is done by whoever runs the table.

| On the sheet | In a file |
|---|---|
| Advantage on its attack rolls | `attack-advantage` |
| Disadvantage on its attack rolls | `attack-disadvantage` |
| Advantage on ability checks | `check-advantage` |
| Disadvantage on ability checks | `check-disadvantage` |
| Advantage on saving throws | `save-advantage` |
| Disadvantage on saving throws | `save-disadvantage` |
| Advantage on Strength saving throws | `save-str-advantage` |
| Disadvantage on Strength saving throws | `save-str-disadvantage` |
| Fails Strength saving throws | `fail-save-str` |
| Advantage on Dexterity saving throws | `save-dex-advantage` |
| Disadvantage on Dexterity saving throws | `save-dex-disadvantage` |
| Fails Dexterity saving throws | `fail-save-dex` |
| Advantage on Constitution saving throws | `save-con-advantage` |
| Disadvantage on Constitution saving throws | `save-con-disadvantage` |
| Fails Constitution saving throws | `fail-save-con` |
| Advantage on Intelligence saving throws | `save-int-advantage` |
| Disadvantage on Intelligence saving throws | `save-int-disadvantage` |
| Fails Intelligence saving throws | `fail-save-int` |
| Advantage on Wisdom saving throws | `save-wis-advantage` |
| Disadvantage on Wisdom saving throws | `save-wis-disadvantage` |
| Fails Wisdom saving throws | `fail-save-wis` |
| Advantage on Charisma saving throws | `save-cha-advantage` |
| Disadvantage on Charisma saving throws | `save-cha-disadvantage` |
| Fails Charisma saving throws | `fail-save-cha` |
| Attacks against it have advantage | `attacked-with-advantage` |
| Attacks against it have disadvantage | `attacked-with-disadvantage` |
| A hit from within 5 feet is a critical hit | `critical-within-5` |
| Cannot act | `no-actions` |
| Speed 0 | `speed-zero` |
| Speed halved | `speed-half` |

### Rule or feature

`ability` in a file. [Blank sheet](import-sheets/ability.txt).

| On the sheet | Needed | What goes in | In a file |
|---|---|---|---|
| Name | **yes** | a line of text | `"name": "Lantern Call"` |
| Effects |  | a line for each thing it does | `"effects": [{"kind":"add","stat":"ability.str","value":1}]` |
| Description | asked for | text, as long as it needs | `"text": "What it is and what it does."` |
| Only for the DM |  | yes or no | `"dmOnly": true` |

### Poison

`poison` in a file. [Blank sheet](import-sheets/poison.txt).

| On the sheet | Needed | What goes in | In a file |
|---|---|---|---|
| Name | **yes** | a line of text | `"name": "Lantern Call"` |
| How it gets in | asked for | Contact, Ingested, Inhaled, Injury | `"type": "ingested"` |
| Price | asked for | an amount and a coin: cp, sp, ep, gp or pp | `"cost": {"amount":5,"unit":"gp"}` |
| Saving throw | asked for | Strength, Dexterity, Constitution, Intelligence, Wisdom, Charisma | `"save": "dex"` |
| Difficulty | asked for | a number, or words for one that grows | `"dc": 15` |
| Effects | asked for | a line for each thing it does | `"effects": [{"kind":"add","stat":"ability.str","value":1}]` |
| Description | asked for | text, as long as it needs | `"text": "What it is and what it does."` |
| Page in the book |  | a whole number | `"page": 12` |
| Only for the DM |  | yes or no | `"dmOnly": true` |

### Disease

`disease` in a file. [Blank sheet](import-sheets/disease.txt).

| On the sheet | Needed | What goes in | In a file |
|---|---|---|---|
| Name | **yes** | a line of text | `"name": "Lantern Call"` |
| How somebody catches it | asked for | a line of text | `"starts": "the bite of a rat"` |
| How long it lasts, and what ends it | asked for | a line of text | `"lasts": "until three saving throws succeed"` |
| Saving throw | asked for | Strength, Dexterity, Constitution, Intelligence, Wisdom, Charisma | `"save": "dex"` |
| Difficulty | asked for | a number, or words for one that grows | `"dc": 15` |
| Effects | asked for | a line for each thing it does | `"effects": [{"kind":"add","stat":"ability.str","value":1}]` |
| Description | asked for | text, as long as it needs | `"text": "What it is and what it does."` |
| Page in the book |  | a whole number | `"page": 12` |
| Only for the DM |  | yes or no | `"dmOnly": true` |

### Trap

`trap` in a file. [Blank sheet](import-sheets/trap.txt).

| On the sheet | Needed | What goes in | In a file |
|---|---|---|---|
| Name | **yes** | a line of text | `"name": "Lantern Call"` |
| Kind of trap | asked for | Mechanical, Magic, Hazard | `"type": "magic"` |
| What sets it off | asked for | a line of text | `"starts": "stepping on the loose plank"` |
| How it is found | asked for | a line of text | `"detect": "DC 15 Wisdom (Perception)"` |
| How it is taken away | asked for | a line of text | `"disarm": "DC 15 Dexterity with thieves' tools"` |
| Saving throw | asked for | Strength, Dexterity, Constitution, Intelligence, Wisdom, Charisma | `"save": "dex"` |
| Difficulty | asked for | a number, or words for one that grows | `"dc": 15` |
| Effects | asked for | a line for each thing it does | `"effects": [{"kind":"add","stat":"ability.str","value":1}]` |
| Description | asked for | text, as long as it needs | `"text": "What it is and what it does."` |
| Page in the book |  | a whole number | `"page": 12` |
| Only for the DM |  | yes or no | `"dmOnly": true` |

### Madness

`madness` in a file. [Blank sheet](import-sheets/madness.txt).

| On the sheet | Needed | What goes in | In a file |
|---|---|---|---|
| Name | **yes** | a line of text | `"name": "Lantern Call"` |
| Kind of madness | asked for | Short-term, Long-term, Indefinite | `"type": "long-term"` |
| How long it lasts, and what ends it | asked for | a line of text | `"lasts": "1d10 minutes"` |
| Saving throw | asked for | Strength, Dexterity, Constitution, Intelligence, Wisdom, Charisma | `"save": "dex"` |
| Difficulty | asked for | a number, or words for one that grows | `"dc": 15` |
| Effects | asked for | a line for each thing it does | `"effects": [{"kind":"add","stat":"ability.str","value":1}]` |
| Description | asked for | text, as long as it needs | `"text": "What it is and what it does."` |
| Page in the book |  | a whole number | `"page": 12` |
| Only for the DM |  | yes or no | `"dmOnly": true` |

### Campaign rule

`mechanic` in a file. [Blank sheet](import-sheets/mechanic.txt).

| On the sheet | Needed | What goes in | In a file |
|---|---|---|---|
| Name | **yes** | a line of text | `"name": "Lantern Call"` |
| Group |  | a line of text | `"group": "Harbor tides"` |
| Ruling for Try Something Cool |  | its parts, each on a line or with a \| between them: Roll, Costs, On, Works, Fails, Often | `"ruling": {"kind":"check","skill":"Athletics","ability":"str","dc":15,"mode":"normal","cost":"action","target":"creature","range":5,"success":[{"do":"condition","cond":"prone","to":"target"}],"failure":[{"do":"condition","cond":"prone","to":"self"}],"repeat":"encounter"}` |
| Effects |  | a line for each thing it does | `"effects": [{"kind":"add","stat":"ability.str","value":1}]` |
| Description | asked for | text, as long as it needs | `"text": "What it is and what it does."` |
| Page in the book |  | a whole number | `"page": 12` |
| Only for the DM |  | yes or no | `"dmOnly": true` |

### Story text

`lore` in a file. [Blank sheet](import-sheets/lore.txt).

| On the sheet | Needed | What goes in | In a file |
|---|---|---|---|
| Name | **yes** | a line of text | `"name": "Lantern Call"` |
| Group |  | a line of text | `"group": "Harbor songs"` |
| Description | asked for | text, as long as it needs | `"text": "What it is and what it does."` |
| Page in the book |  | a whole number | `"page": 12` |
| Only for the DM |  | yes or no | `"dmOnly": true` |

<!-- made by tools/import_formats.js: end -->

## For programs

`app/engine/import-formats.js` holds the formats together, `app/engine/homebrew-fields.js` the fields and how an answer is read, and [the content contract](engineering/content-contract.md) the file around them.
After a change to a field run `node tools/import_formats.js`. A test fails when the sheets or this page are out of date.
A class, a path, an item or an effect can hold more than its sheet, such as a class's own paths or what is in a pack. [What a file may hold](workshop.md#what-a-file-may-hold) has these. A monster's `source` (`name`, `license`, `attribution`) carries the credit for a creature that is not your own.
