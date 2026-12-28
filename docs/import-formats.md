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
3. Save it as text or as a PDF, and choose the file in the Homebrew panel. A Word document has to be saved as one of the two.

## Characters and maps

These are no part of a homebrew file, because they belong to a game and not to a collection.

- **A character** is a hero with its own file. The guided builder and the hero's sheet are where it is made.
- **A map** is a picture and its [room setup](map-configuration.md): the size of a square, walls, doors, windows, lights and areas. Only the picture is needed. It comes from [a picture, a PDF or a Universal VTT file](map-import.md), or as [rooms in a ZIP](workshop.md#rooms).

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
| Description | asked for | text, as long as it needs | `"text": "What it is and what it does."` |
| Only for the DM |  | yes or no | `"dmOnly": true` |

<!-- made by tools/import_formats.js: end -->

## For programs

`app/engine/import-formats.js` holds the formats together, `app/engine/homebrew-fields.js` the fields and how an answer is read, and [the content contract](engineering/content-contract.md) the file around them.
After a change to a field run `node tools/import_formats.js`. A test fails when the sheets or this page are out of date.
A class, a path, an item or an effect can hold more than its sheet, such as a class's own paths or what is in a pack. [What a file may hold](workshop.md#what-a-file-may-hold) has these. A monster's `source` (`name`, `license`, `attribution`) carries the credit for a creature that is not your own.
