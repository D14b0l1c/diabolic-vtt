# What the game works of a hero's abilities with no DM

Made by `app/tests/ability-coverage.test.js` from `app/engine/ability-coverage.js` (run it with `WRITE_COVERAGE=1` to write it again).

- automatic: the sheet or the rules code works it out without a press.
- button: the hero's card, or a question that pops up, offers it when it can be used.
- not worked: left to the table, with the reason.

Features: 105 automatic, 58 button, 23 not worked (186 in all).

Spells: all 319 in the catalog can be cast from the hero's card; the four reaction spells are offered when their moment comes. A spell without a damage or healing roll has a simple outcome of its own (`app/engine/spell-outcomes.js`): a condition, a helping bonus, a helper creature or a sentence of story. These are simplifications of the written spells.

House rule: a falling hero may try to tumble (Acrobatics, 15 or more) to halve the damage.

| From | Ability | How | Why, or how it is simpler here |
| --- | --- | --- | --- |
| class:barbarian | Rage | button |  |
| class:barbarian | Unarmored Defense | automatic |  |
| class:barbarian | Reckless Attack | button |  |
| class:barbarian | Danger Sense | automatic |  |
| class:barbarian | Extra Attack | automatic |  |
| class:barbarian | Fast Movement | automatic |  |
| class:barbarian | Feral Instinct | automatic |  |
| class:barbarian | Brutal Critical | automatic |  |
| class:barbarian | Relentless Rage | automatic |  |
| class:barbarian | Persistent Rage | automatic |  |
| class:barbarian | Indomitable Might | automatic | saving throws and Athletics |
| class:barbarian | Primal Champion | automatic |  |
| subclass:barbarian:berserker | Frenzy | button |  |
| subclass:barbarian:berserker | Mindless Rage | automatic |  |
| subclass:barbarian:berserker | Intimidating Presence | button | frightens for two rounds |
| subclass:barbarian:berserker | Retaliation | button |  |
| background | Shelter of the Faithful | button |  |
| class:bard | Spellcasting | automatic |  |
| class:bard | Bardic Inspiration | button |  |
| class:bard | Jack of All Trades | automatic |  |
| class:bard | Song of Rest | automatic |  |
| class:bard | Expertise | automatic |  |
| class:bard | Font of Inspiration | automatic |  |
| class:bard | Countercharm | button |  |
| class:bard | Magical Secrets | automatic |  |
| class:bard | Superior Inspiration | automatic |  |
| subclass:bard:lore | Bonus Proficiencies | automatic |  |
| subclass:bard:lore | Cutting Words | button |  |
| subclass:bard:lore | Additional Magical Secrets | automatic |  |
| subclass:bard:lore | Peerless Skill | button |  |
| class:cleric | Spellcasting | automatic |  |
| class:cleric | Channel Divinity | button |  |
| class:cleric | Turn Undead | button |  |
| class:cleric | Destroy Undead | automatic | judged by hit points, not by challenge rating |
| class:cleric | Divine Intervention | button | heals every hero when it is heard |
| subclass:cleric:life | Bonus Proficiency | automatic |  |
| subclass:cleric:life | Disciple of Life | automatic |  |
| subclass:cleric:life | Preserve Life | button |  |
| subclass:cleric:life | Blessed Healer | automatic |  |
| subclass:cleric:life | Divine Strike | automatic |  |
| subclass:cleric:life | Supreme Healing | automatic |  |
| class:druid | Druidic | button |  |
| class:druid | Spellcasting | automatic |  |
| class:druid | Wild Shape | button | a short list of beasts |
| class:druid | Timeless Body | not worked | Ageing does not happen in play. |
| class:druid | Beast Spells | automatic |  |
| class:druid | Archdruid | automatic |  |
| subclass:druid:land | Bonus Cantrip | automatic |  |
| subclass:druid:land | Natural Recovery | automatic |  |
| subclass:druid:land | Circle Spells | automatic |  |
| subclass:druid:land | Land's Stride | not worked | Difficult ground is not lowered for one hero. |
| subclass:druid:land | Nature's Ward | automatic |  |
| subclass:druid:land | Nature's Sanctuary | automatic |  |
| class:fighter | Fighting Style | automatic |  |
| class:fighter | Second Wind | button |  |
| class:fighter | Action Surge | button |  |
| class:fighter | Extra Attack | automatic |  |
| class:fighter | Indomitable | button |  |
| subclass:fighter:champion | Improved Critical | automatic |  |
| subclass:fighter:champion | Remarkable Athlete | automatic |  |
| subclass:fighter:champion | Additional Fighting Style | automatic |  |
| subclass:fighter:champion | Superior Critical | automatic |  |
| subclass:fighter:champion | Survivor | automatic |  |
| class:monk | Unarmored Defense | automatic |  |
| class:monk | Martial Arts | button |  |
| class:monk | Ki | button |  |
| class:monk | Unarmored Movement | automatic |  |
| class:monk | Deflect Missiles | button |  |
| class:monk | Slow Fall | automatic |  |
| class:monk | Extra Attack | automatic |  |
| class:monk | Stunning Strike | button |  |
| class:monk | Ki-Empowered Strikes | not worked | Monsters' resistance to non-magic weapons is not tracked. |
| class:monk | Evasion | automatic |  |
| class:monk | Stillness of Mind | button |  |
| class:monk | Purity of Body | automatic |  |
| class:monk | Tongue of the Sun and Moon | not worked | Every creature already understands the hero's words here. |
| class:monk | Diamond Soul | automatic |  |
| class:monk | Timeless Body | not worked | Ageing does not happen in play. |
| class:monk | Empty Body | button |  |
| class:monk | Perfect Self | automatic |  |
| subclass:monk:open-hand | Open Hand Technique | button |  |
| subclass:monk:open-hand | Wholeness of Body | button |  |
| subclass:monk:open-hand | Tranquility | automatic |  |
| subclass:monk:open-hand | Quivering Palm | button |  |
| class:paladin | Divine Sense | button |  |
| class:paladin | Lay on Hands | button |  |
| class:paladin | Fighting Style | automatic |  |
| class:paladin | Spellcasting | automatic |  |
| class:paladin | Divine Smite | button |  |
| class:paladin | Divine Health | not worked | The game has no diseases. |
| class:paladin | Extra Attack | automatic |  |
| class:paladin | Aura of Protection | automatic |  |
| class:paladin | Aura of Courage | automatic |  |
| class:paladin | Improved Divine Smite | automatic |  |
| class:paladin | Cleansing Touch | button |  |
| class:paladin | Channel Divinity | button |  |
| subclass:paladin:devotion | Oath Spells | automatic |  |
| subclass:paladin:devotion | Sacred Weapon | button |  |
| subclass:paladin:devotion | Turn the Unholy | button |  |
| subclass:paladin:devotion | Aura of Devotion | automatic |  |
| subclass:paladin:devotion | Purity of Spirit | automatic |  |
| subclass:paladin:devotion | Holy Nimbus | button |  |
| class:ranger | Favored Enemy | not worked | Tracking and lore only; no number in a fight changes. |
| class:ranger | Natural Explorer | not worked | Travel pace and foraging are not tracked. |
| class:ranger | Fighting Style | automatic |  |
| class:ranger | Spellcasting | automatic |  |
| class:ranger | Primeval Awareness | button |  |
| class:ranger | Extra Attack | automatic |  |
| class:ranger | Land's Stride | not worked | Difficult ground is not lowered for one hero. |
| class:ranger | Hide in Plain Sight | button |  |
| class:ranger | Vanish | button |  |
| class:ranger | Feral Senses | not worked | Attacks on unseen creatures are not rolled. |
| class:ranger | Foe Slayer | automatic |  |
| subclass:ranger:hunter | Hunter's Prey | button |  |
| subclass:ranger:hunter | Defensive Tactics | not worked | Steel Will works by itself; the other two choices are not tracked. |
| subclass:ranger:hunter | Multiattack | button |  |
| subclass:ranger:hunter | Superior Hunter's Defense | button | Evasion and standing against the tide; uncanny dodge is offered when hit |
| class:rogue | Expertise | automatic |  |
| class:rogue | Sneak Attack | automatic |  |
| class:rogue | Thieves' Cant | not worked | A secret language: nothing to roll. |
| class:rogue | Cunning Action | button |  |
| class:rogue | Uncanny Dodge | button |  |
| class:rogue | Evasion | automatic |  |
| class:rogue | Reliable Talent | automatic |  |
| class:rogue | Blindsense | not worked | Hidden creatures are found by searching. |
| class:rogue | Slippery Mind | automatic |  |
| class:rogue | Elusive | automatic |  |
| class:rogue | Stroke of Luck | button |  |
| subclass:rogue:thief | Fast Hands | not worked | Using objects and picking locks are not counted against the turn. |
| subclass:rogue:thief | Second-Story Work | not worked | Climbing cost and jump length are not changed for one hero. |
| subclass:rogue:thief | Supreme Sneak | automatic |  |
| subclass:rogue:thief | Use Magic Device | automatic |  |
| subclass:rogue:thief | Thief's Reflexes | automatic |  |
| class:sorcerer | Spellcasting | automatic |  |
| class:sorcerer | Font of Magic | button |  |
| class:sorcerer | Metamagic | button | quickened, empowered, twinned and heightened; careful, distant, extended and subtle change nothing here |
| class:sorcerer | Sorcerous Restoration | automatic |  |
| subclass:sorcerer:draconic-bloodline | Dragon Ancestor | automatic |  |
| subclass:sorcerer:draconic-bloodline | Draconic Resilience | automatic |  |
| subclass:sorcerer:draconic-bloodline | Elemental Affinity | automatic |  |
| subclass:sorcerer:draconic-bloodline | Dragon Wings | button |  |
| subclass:sorcerer:draconic-bloodline | Draconic Presence | button |  |
| class:warlock | Pact Magic | automatic |  |
| class:warlock | Eldritch Invocations | button | the at-will spells and the blast and blade ones; the rest are on the sheet |
| class:warlock | Pact Boon | button |  |
| class:warlock | Mystic Arcanum (6th) | automatic |  |
| class:warlock | Mystic Arcanum (7th) | automatic |  |
| class:warlock | Mystic Arcanum (8th) | automatic |  |
| class:warlock | Mystic Arcanum (9th) | automatic |  |
| class:warlock | Eldritch Master | button |  |
| subclass:warlock:fiend | Expanded Spell List | automatic |  |
| subclass:warlock:fiend | Dark One's Blessing | automatic |  |
| subclass:warlock:fiend | Dark One's Own Luck | button |  |
| subclass:warlock:fiend | Fiendish Resilience | button |  |
| subclass:warlock:fiend | Hurl Through Hell | button |  |
| class:wizard | Spellcasting | automatic |  |
| class:wizard | Arcane Recovery | automatic |  |
| class:wizard | Spell Mastery | not worked | The chosen spells still spend slots; the free casting is not tracked. |
| class:wizard | Signature Spells | not worked | The chosen spells still spend slots; the free casting is not tracked. |
| subclass:wizard:evocation | Evocation Savant | not worked | Copying spells costs nothing here. |
| subclass:wizard:evocation | Sculpt Spells | automatic |  |
| subclass:wizard:evocation | Potent Cantrip | automatic |  |
| subclass:wizard:evocation | Empowered Evocation | automatic |  |
| subclass:wizard:evocation | Overchannel | not worked | Maximum damage and its cost are not tracked. |
| race | Draconic Ancestry | automatic |  |
| race | Breath Weapon | button |  |
| race | Damage Resistance | automatic |  |
| race | Dwarven Resilience | automatic |  |
| race | Stonecunning | button |  |
| race | Heavy Armor Speed | automatic |  |
| race | Dwarven Toughness | automatic |  |
| race | Fey Ancestry | automatic |  |
| race | Trance | not worked | A long rest is one press for everybody. |
| race | High Elf Cantrip | automatic |  |
| race | Gnome Cunning | automatic |  |
| race | Artificers Lore | not worked | A bonus to some History checks; not told apart from others. |
| race | Tinker | button |  |
| race | Skill Versatility | automatic |  |
| race | Relentless Endurance | automatic |  |
| race | Savage Attacks | automatic |  |
| race | Lucky | automatic |  |
| race | Brave | automatic |  |
| race | Halfling Nimbleness | not worked | Tokens may already pass each other. |
| race | Naturally Stealthy | not worked | Hiding behind a larger creature is not told apart from other cover. |
| race | Infernal Legacy | automatic |  |
| feat | Grappler | automatic |  |
