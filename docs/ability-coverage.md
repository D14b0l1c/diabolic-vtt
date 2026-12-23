# What the game understands of a hero's abilities

Made by `app/tests/ability-coverage.test.js` from `app/engine/ability-coverage.js` (run it with `WRITE_COVERAGE=1` to write it again).

- automatic: the sheet or the rules code works it out without a press.
- button: the hero's card offers it when it can be used.
- ask the DM: not yet understood. The card shows it by name and the DM says what happens.

Features: 44 automatic, 21 button, 121 ask the DM (186 in all).

Spells: 319 in the catalog. 317 are cast by a button (the hero's card or the Spells block), which spends the slot; for those without a damage or healing roll the DM says what they do. 2 reaction spells are asked of the DM: Counterspell, Feather Fall.

| From | Ability | How |
| --- | --- | --- |
| class:barbarian | Rage | button |
| class:barbarian | Unarmored Defense | automatic |
| class:barbarian | Reckless Attack | button |
| class:barbarian | Danger Sense | ask the DM |
| class:barbarian | Extra Attack | automatic |
| class:barbarian | Fast Movement | automatic |
| class:barbarian | Feral Instinct | ask the DM |
| class:barbarian | Brutal Critical | automatic |
| class:barbarian | Relentless Rage | ask the DM |
| class:barbarian | Persistent Rage | ask the DM |
| class:barbarian | Indomitable Might | ask the DM |
| class:barbarian | Primal Champion | ask the DM |
| subclass:barbarian:berserker | Frenzy | button |
| subclass:barbarian:berserker | Mindless Rage | ask the DM |
| subclass:barbarian:berserker | Intimidating Presence | ask the DM |
| subclass:barbarian:berserker | Retaliation | ask the DM |
| background | Shelter of the Faithful | ask the DM |
| class:bard | Spellcasting | automatic |
| class:bard | Bardic Inspiration | button |
| class:bard | Jack of All Trades | automatic |
| class:bard | Song of Rest | ask the DM |
| class:bard | Expertise | automatic |
| class:bard | Font of Inspiration | ask the DM |
| class:bard | Countercharm | ask the DM |
| class:bard | Magical Secrets | ask the DM |
| class:bard | Superior Inspiration | ask the DM |
| subclass:bard:lore | Bonus Proficiencies | automatic |
| subclass:bard:lore | Cutting Words | button |
| subclass:bard:lore | Additional Magical Secrets | ask the DM |
| subclass:bard:lore | Peerless Skill | ask the DM |
| class:cleric | Spellcasting | automatic |
| class:cleric | Channel Divinity | button |
| class:cleric | Turn Undead | button |
| class:cleric | Destroy Undead | ask the DM |
| class:cleric | Divine Intervention | ask the DM |
| subclass:cleric:life | Bonus Proficiency | automatic |
| subclass:cleric:life | Disciple of Life | automatic |
| subclass:cleric:life | Preserve Life | button |
| subclass:cleric:life | Blessed Healer | ask the DM |
| subclass:cleric:life | Divine Strike | automatic |
| subclass:cleric:life | Supreme Healing | ask the DM |
| class:druid | Druidic | ask the DM |
| class:druid | Spellcasting | automatic |
| class:druid | Wild Shape | ask the DM |
| class:druid | Timeless Body | ask the DM |
| class:druid | Beast Spells | ask the DM |
| class:druid | Archdruid | ask the DM |
| subclass:druid:land | Bonus Cantrip | ask the DM |
| subclass:druid:land | Natural Recovery | ask the DM |
| subclass:druid:land | Circle Spells | ask the DM |
| subclass:druid:land | Land's Stride | ask the DM |
| subclass:druid:land | Nature's Ward | ask the DM |
| subclass:druid:land | Nature's Sanctuary | ask the DM |
| class:fighter | Fighting Style | ask the DM |
| class:fighter | Second Wind | button |
| class:fighter | Action Surge | button |
| class:fighter | Extra Attack | automatic |
| class:fighter | Indomitable | ask the DM |
| subclass:fighter:champion | Improved Critical | automatic |
| subclass:fighter:champion | Remarkable Athlete | automatic |
| subclass:fighter:champion | Additional Fighting Style | ask the DM |
| subclass:fighter:champion | Superior Critical | automatic |
| subclass:fighter:champion | Survivor | ask the DM |
| class:monk | Unarmored Defense | automatic |
| class:monk | Martial Arts | button |
| class:monk | Ki | button |
| class:monk | Unarmored Movement | automatic |
| class:monk | Deflect Missiles | button |
| class:monk | Slow Fall | ask the DM |
| class:monk | Extra Attack | automatic |
| class:monk | Stunning Strike | button |
| class:monk | Ki-Empowered Strikes | ask the DM |
| class:monk | Evasion | ask the DM |
| class:monk | Stillness of Mind | ask the DM |
| class:monk | Purity of Body | ask the DM |
| class:monk | Tongue of the Sun and Moon | ask the DM |
| class:monk | Diamond Soul | ask the DM |
| class:monk | Timeless Body | ask the DM |
| class:monk | Empty Body | ask the DM |
| class:monk | Perfect Self | ask the DM |
| subclass:monk:open-hand | Open Hand Technique | ask the DM |
| subclass:monk:open-hand | Wholeness of Body | ask the DM |
| subclass:monk:open-hand | Tranquility | ask the DM |
| subclass:monk:open-hand | Quivering Palm | ask the DM |
| class:paladin | Divine Sense | button |
| class:paladin | Lay on Hands | button |
| class:paladin | Fighting Style | ask the DM |
| class:paladin | Spellcasting | automatic |
| class:paladin | Divine Smite | button |
| class:paladin | Divine Health | ask the DM |
| class:paladin | Extra Attack | automatic |
| class:paladin | Aura of Protection | automatic |
| class:paladin | Aura of Courage | ask the DM |
| class:paladin | Improved Divine Smite | automatic |
| class:paladin | Cleansing Touch | ask the DM |
| class:paladin | Channel Divinity | button |
| subclass:paladin:devotion | Oath Spells | ask the DM |
| subclass:paladin:devotion | Sacred Weapon | ask the DM |
| subclass:paladin:devotion | Turn the Unholy | ask the DM |
| subclass:paladin:devotion | Aura of Devotion | ask the DM |
| subclass:paladin:devotion | Purity of Spirit | ask the DM |
| subclass:paladin:devotion | Holy Nimbus | ask the DM |
| class:ranger | Favored Enemy | ask the DM |
| class:ranger | Natural Explorer | ask the DM |
| class:ranger | Fighting Style | ask the DM |
| class:ranger | Spellcasting | automatic |
| class:ranger | Primeval Awareness | ask the DM |
| class:ranger | Extra Attack | automatic |
| class:ranger | Land's Stride | ask the DM |
| class:ranger | Hide in Plain Sight | ask the DM |
| class:ranger | Vanish | ask the DM |
| class:ranger | Feral Senses | ask the DM |
| class:ranger | Foe Slayer | ask the DM |
| subclass:ranger:hunter | Hunter's Prey | ask the DM |
| subclass:ranger:hunter | Defensive Tactics | ask the DM |
| subclass:ranger:hunter | Multiattack | ask the DM |
| subclass:ranger:hunter | Superior Hunter's Defense | ask the DM |
| class:rogue | Expertise | automatic |
| class:rogue | Sneak Attack | automatic |
| class:rogue | Thieves' Cant | ask the DM |
| class:rogue | Cunning Action | button |
| class:rogue | Uncanny Dodge | button |
| class:rogue | Evasion | ask the DM |
| class:rogue | Reliable Talent | ask the DM |
| class:rogue | Blindsense | ask the DM |
| class:rogue | Slippery Mind | ask the DM |
| class:rogue | Elusive | ask the DM |
| class:rogue | Stroke of Luck | ask the DM |
| subclass:rogue:thief | Fast Hands | ask the DM |
| subclass:rogue:thief | Second-Story Work | ask the DM |
| subclass:rogue:thief | Supreme Sneak | ask the DM |
| subclass:rogue:thief | Use Magic Device | ask the DM |
| subclass:rogue:thief | Thief's Reflexes | ask the DM |
| class:sorcerer | Spellcasting | automatic |
| class:sorcerer | Font of Magic | ask the DM |
| class:sorcerer | Metamagic | ask the DM |
| class:sorcerer | Sorcerous Restoration | ask the DM |
| subclass:sorcerer:draconic-bloodline | Dragon Ancestor | ask the DM |
| subclass:sorcerer:draconic-bloodline | Draconic Resilience | automatic |
| subclass:sorcerer:draconic-bloodline | Elemental Affinity | ask the DM |
| subclass:sorcerer:draconic-bloodline | Dragon Wings | ask the DM |
| subclass:sorcerer:draconic-bloodline | Draconic Presence | ask the DM |
| class:warlock | Pact Magic | automatic |
| class:warlock | Eldritch Invocations | ask the DM |
| class:warlock | Pact Boon | ask the DM |
| class:warlock | Mystic Arcanum (6th) | ask the DM |
| class:warlock | Mystic Arcanum (7th) | ask the DM |
| class:warlock | Mystic Arcanum (8th) | ask the DM |
| class:warlock | Mystic Arcanum (9th) | ask the DM |
| class:warlock | Eldritch Master | ask the DM |
| subclass:warlock:fiend | Expanded Spell List | ask the DM |
| subclass:warlock:fiend | Dark One's Blessing | ask the DM |
| subclass:warlock:fiend | Dark One's Own Luck | ask the DM |
| subclass:warlock:fiend | Fiendish Resilience | ask the DM |
| subclass:warlock:fiend | Hurl Through Hell | ask the DM |
| class:wizard | Spellcasting | automatic |
| class:wizard | Arcane Recovery | ask the DM |
| class:wizard | Spell Mastery | ask the DM |
| class:wizard | Signature Spells | ask the DM |
| subclass:wizard:evocation | Evocation Savant | ask the DM |
| subclass:wizard:evocation | Sculpt Spells | ask the DM |
| subclass:wizard:evocation | Potent Cantrip | ask the DM |
| subclass:wizard:evocation | Empowered Evocation | ask the DM |
| subclass:wizard:evocation | Overchannel | ask the DM |
| race | Draconic Ancestry | automatic |
| race | Breath Weapon | button |
| race | Damage Resistance | automatic |
| race | Dwarven Resilience | automatic |
| race | Stonecunning | ask the DM |
| race | Heavy Armor Speed | automatic |
| race | Dwarven Toughness | automatic |
| race | Fey Ancestry | ask the DM |
| race | Trance | ask the DM |
| race | High Elf Cantrip | automatic |
| race | Gnome Cunning | ask the DM |
| race | Artificers Lore | ask the DM |
| race | Tinker | ask the DM |
| race | Skill Versatility | automatic |
| race | Relentless Endurance | automatic |
| race | Savage Attacks | automatic |
| race | Lucky | automatic |
| race | Brave | ask the DM |
| race | Halfling Nimbleness | ask the DM |
| race | Naturally Stealthy | ask the DM |
| race | Infernal Legacy | automatic |
| feat | Grappler | automatic |
