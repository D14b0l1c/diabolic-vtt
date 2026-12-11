---
visibility: dm-only
status: established (owner-approved 2026-12-10)
type: monster-scaling
---
# Spirit Creature Scaling

Baseline numbers for the three regular Spirit creatures of the [[Archives of Eternal Winter]]: [[Hollow Spirit]], [[Fallen Star Sentinel]] and [[Wraith of Despair]]. The same creature uses the same numbers in every Library room. Full production stat blocks (saving throw proficiencies, senses, languages, condition immunities, traits) are in each creature note (Hollow Spirit and Fallen Star Sentinel established 2026-12-10; Wraith of Despair pending); [[Astravex, the Hope Eater]] is a guardian and scales separately. Not CR-validated or playtested.

## Scaling inputs

| Input | Meaning |
|---|---|
| L | Highest character level among the heroes in the encounter (a campaign tier, not Challenge Rating) |
| P | Number of heroes, 3 to 5 |
| PB | Monster proficiency bonus by L: 1–4 +2, 5–8 +3, 9–12 +4, 13–16 +5, 17–20 +6 |

**Encounter lock.** Set the scaling when initiative is rolled. Maximum HP, AC, attack modifier and save DC stay fixed until the encounter ends; a hero dropping or leaving does not weaken the creatures. Rescale for the next encounter. Review mixed-level parties by hand, since scaling to the highest level can be harsh on much lower-level companions.

## Shared statistics

| Statistic | Hollow Spirit | Fallen Star Sentinel | Wraith of Despair |
|---|---|---|---|
| Type and size | Medium undead | Medium celestial | Medium undead |
| Maximum HP | 8 + 4L | 12 + 5L | 10 + 4L |
| AC | 11 + floor(L/5) | 13 + floor(L/5) | 12 + floor(L/5) |
| Attack modifier | PB + 2 + floor(L/8) | same | same |
| Signature save DC | 10 + PB + floor(L/8) | same | same |
| Speed | 30 ft., fly 30 ft. (hover) | 30 ft. | 30 ft., fly 30 ft. (hover) |
| Basic attack | Spectral Touch (melee 5 ft., psychic) | Celestial Blade (melee 5 ft., slashing) | Withering Touch (melee 5 ft., necrotic) |
| STR DEX CON INT WIS CHA | 8 14 12 10 13 12 | 14 12 14 11 12 10 | 8 14 12 12 14 13 |

The attack and DC formulas govern basic attacks and signature powers; ability scores cover ordinary checks and unlisted saves. Spirit affinity alone grants no resistance, immunity or vulnerability.

| Scaling level | Basic attack damage | Attacks per Attack action |
|---|---|---|
| 1–4 | 1d6 + 1 | 1 |
| 5–10 | 1d8 + 2 | 2 |
| 11–16 | 2d6 + 3 | 2 |
| 17–20 | 2d8 + 4 | 2 |

A signature power replaces the Attack action unless its own rule names another action type.

## Level 1–20 reference

| L | Hollow HP/AC | Sentinel HP/AC | Wraith HP/AC | Attack | Save DC |
|---:|---|---|---|---:|---:|
| 1 | 12/11 | 17/13 | 14/12 | +4 | 12 |
| 2 | 16/11 | 22/13 | 18/12 | +4 | 12 |
| 3 | 20/11 | 27/13 | 22/12 | +4 | 12 |
| 4 | 24/11 | 32/13 | 26/12 | +4 | 12 |
| 5 | 28/12 | 37/14 | 30/13 | +5 | 13 |
| 6 | 32/12 | 42/14 | 34/13 | +5 | 13 |
| 7 | 36/12 | 47/14 | 38/13 | +5 | 13 |
| 8 | 40/12 | 52/14 | 42/13 | +6 | 14 |
| 9 | 44/12 | 57/14 | 46/13 | +7 | 15 |
| 10 | 48/13 | 62/15 | 50/14 | +7 | 15 |
| 11 | 52/13 | 67/15 | 54/14 | +7 | 15 |
| 12 | 56/13 | 72/15 | 58/14 | +7 | 15 |
| 13 | 60/13 | 77/15 | 62/14 | +8 | 16 |
| 14 | 64/13 | 82/15 | 66/14 | +8 | 16 |
| 15 | 68/14 | 87/16 | 70/15 | +8 | 16 |
| 16 | 72/14 | 92/16 | 74/15 | +9 | 17 |
| 17 | 76/14 | 97/16 | 78/15 | +10 | 18 |
| 18 | 80/14 | 102/16 | 82/15 | +10 | 18 |
| 19 | 84/14 | 107/16 | 86/15 | +10 | 18 |
| 20 | 88/15 | 112/17 | 90/16 | +10 | 18 |

## Signature powers at scale

Full wording in each creature's powers note under Monsters/Signature Powers. Countermeasure checks stay at a fixed DC 12 at every level, so understanding the environment grows more reliable as heroes advance.

- **Hollow Spirit — Lantern of Lost Courage.** Action, 30 ft., one creature; Wisdom save against the signature DC or frightened of the spirit until the end of the target's next turn; once per encounter. *Borrowed Courage:* an adjacent ally uses an action to return the captured spark and end that fear, no check.
- **Fallen Star Sentinel — Fractured Constellation.** Action: mark two visible floor squares within 30 ft.; at the start of its next turn a 5-ft.-wide line between them deals psychic damage (Dexterity save for half): 1d8 (levels 1–4), 2d8 (5–10), 3d8 (11–16), 4d8 (17–20). Once per encounter; always show both marks. *Broken Oath:* an adjacent creature uses an action and makes a DC 12 Intelligence (History or Arcana) check to erase one mark and cancel the line.
- **Wraith of Despair — Extinguished Recovery.** Reaction, once per round, when a creature within 30 ft. is healed: Wisdom save or the healing drops by the wraith's PB (minimum 0), stored as a visible spark. Only one spark at a time; no new healing is captured while one is unresolved. *Rekindle the Spark:* a creature within 5 ft. uses an action and makes a DC 12 Wisdom (Medicine or Insight) check to return it to its original recipient (alive, within 30 ft.). If the wraith dies holding a spark, the healing returns to that recipient if alive and within 30 ft.
