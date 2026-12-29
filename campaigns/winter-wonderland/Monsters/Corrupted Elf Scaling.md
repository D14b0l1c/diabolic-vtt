---
visibility: dm-only
type: monster-scaling
---
# Corrupted Elf Scaling

Baseline numbers for the [[Corrupted Elf]], the roaming creature of the village roads. One creature uses one set of numbers in all six forms (Spirit, Air, Fire, Earth, Water, Convergence); only powers, features and resistances change with the form ([[Corrupted Elf - Powers]]). Status: proposed design (owner-approved planning recommendation 2026-12-15). Not CR-validated or playtested; no numbers in this note have been rebalanced.

The elf is deliberately a little less durable than the district creatures ([[Spirit Creature Scaling]] and its siblings), because it is a roaming enemy the heroes can meet again and again on the roads.

## Scaling inputs

| Input | Meaning |
|---|---|
| L | Average character level of the heroes in the encounter when initiative is rolled |
| PB | Monster proficiency bonus by L: 1–4 +2, 5–8 +3, 9–12 +4, 13–16 +5, 17–20 +6 |

**Encounter lock.** Set the scaling when initiative is rolled. Maximum HP, AC, attack modifier and save DC stay fixed until the encounter ends, the same rule as every district creature. A transformation never changes the lock. Design review (2026-12-16): the lock is set once for a group, by the average level of the heroes present on that map when initiative is first rolled for it, and it is permanent. Heroes elsewhere and heroes who arrive during the fight do not change it, and a group met again after a retreat keeps its first L, maximum HP, AC, attack, DCs and level unlocks even if the heroes have gained levels.

In the tabletop (ruled 2026-12-22) L is the average hero level in the whole campaign, and it is set when the elf is placed; this replaces "the heroes in the encounter" above. The same applies to every Winter Wonderland creature when its fight starts. The number of elves still counts the heroes who enter.

## Shared statistics

| Statistic | Corrupted Elf |
|---|---|
| Type and size | Medium humanoid (elf), chaotic evil while corrupted |
| Maximum HP | 7 + 4L |
| AC | 12 + floor(L/5) |
| Attack modifier | PB + 2 + floor(L/8) |
| Signature save DC | 10 + PB + floor(L/8) |
| Speed | 30 ft. |
| Initiative | +2 |
| STR DEX CON INT WIS CHA | 10 14 12 10 10 12 |
| Basic attack | Corrupted Strike (melee 5 ft.), damage type set by the current form |

The Spirit form's basic attack is Soul Claw (psychic), Air's is Wailing Slash (thunder), Fire's is Ember Claw (fire), Earth's is Gilded Fist (bludgeoning), Water's is Frost Claw (cold) and the Convergence form's is Convergent Strike (the type its current affinity gives).

| Scaling level | Basic attack damage | Attacks per Attack action | Signature power damage |
|---|---|---|---|
| 1–4 | 1d6 + 2 | 1 | 1d8 |
| 5–8 | 1d6 + 1 | 2 (Multiattack from level 5) | 2d6 |
| 9–10 | 1d8 + 2 | 2 | 2d8 |
| 11–16 | 2d6 + 3 | 2 | 3d8 |
| 17–20 | 2d8 + 4 | 2 | 4d8 |

A signature power replaces the Attack action unless its own rule names another action type (reaction, bonus action or passive).

## Levels 5 to 8 (balance, 2026-12-22)

At levels 5 to 8 the elf has its own row instead of the formulas above: 24 HP, AC 13, two Corrupted Strikes at +5 for 1d6 + 1, signature DC 12 with 2d6 (half on a successful save), one corruption charge and cantrips only (each form keeps its own). Each form keeps one signature power, Shattered Hope (Spirit), Cry of Sorrow (Air), Wrathful Ember (Fire), Golden Shackles (Earth) and Frozen Hatred (Water); each strikes a single target and each elf uses it once. The tabletop's monster turns pay the same charges and uses and hold spell damage to the damage cap.

## Levels 8 to 12 (balance, 2026-12-28)

Level 8 leaves the row above, and levels 9 to 12 leave the formulas: hit points, attack modifier, save DC and basic damage climb in even steps from level 7 to level 13 instead of jumping at level 9. Approved by the owner for testing. The reference table below shows it. AC, attacks, signature dice, charges, spell points and spell levels are unchanged. Record: [[Monster Validation]].

## Level 1–20 reference

Spell points and the highest spell level are the proposed spellcasting layer ([[Corrupted Elf - Corruption Rules]]); the spell level is further capped by each form. Corruption charges are the pool shared by the named active signature powers.

| L | PB | HP | AC | Attack | Save DC | Basic damage | Attacks | Signature dice | Spell points | Highest spell level | Corruption charges |
|---:|---:|---:|---:|---:|---:|---|---:|---|---:|---|---:|
| 1 | +2 | 11 | 12 | +4 | 12 | 1d6 + 2 | 1 | 1d8 | 2 | 1st | 1 |
| 2 | +2 | 15 | 12 | +4 | 12 | 1d6 + 2 | 1 | 1d8 | 2 | 1st | 1 |
| 3 | +2 | 19 | 12 | +4 | 12 | 1d6 + 2 | 1 | 1d8 | 3 | 2nd | 1 |
| 4 | +2 | 23 | 12 | +4 | 12 | 1d6 + 2 | 1 | 1d8 | 3 | 2nd | 1 |
| 5 | +3 | 24 | 13 | +5 | 12 | 1d6 + 1 | 2 | 2d6 | 5 | cantrips | 1 |
| 6 | +3 | 24 | 13 | +5 | 12 | 1d6 + 1 | 2 | 2d6 | 5 | cantrips | 1 |
| 7 | +3 | 24 | 13 | +5 | 12 | 1d6 + 1 | 2 | 2d6 | 5 | cantrips | 1 |
| 8 | +3 | 28 | 13 | +5 | 12 | 1d6 + 2 | 2 | 2d6 | 5 | cantrips | 1 |
| 9 | +4 | 33 | 13 | +6 | 13 | 1d8 + 2 | 2 | 2d8 | 7 | 4th | 2 |
| 10 | +4 | 39 | 14 | +6 | 14 | 1d8 + 2 | 2 | 2d8 | 7 | 4th | 2 |
| 11 | +4 | 46 | 14 | +7 | 14 | 2d6 + 2 | 2 | 3d8 | 7 | 4th | 2 |
| 12 | +4 | 53 | 14 | +7 | 15 | 2d6 + 3 | 2 | 3d8 | 7 | 4th | 2 |
| 13 | +5 | 59 | 14 | +8 | 16 | 2d6 + 3 | 2 | 3d8 | 9 | 5th | 2 |
| 14 | +5 | 63 | 14 | +8 | 16 | 2d6 + 3 | 2 | 3d8 | 9 | 5th | 2 |
| 15 | +5 | 67 | 15 | +8 | 16 | 2d6 + 3 | 2 | 3d8 | 9 | 5th | 2 |
| 16 | +5 | 71 | 15 | +9 | 17 | 2d6 + 3 | 2 | 3d8 | 9 | 5th | 2 |
| 17 | +6 | 75 | 15 | +10 | 18 | 2d8 + 4 | 2 | 4d8 | 12 | 6th | 2 |
| 18 | +6 | 79 | 15 | +10 | 18 | 2d8 + 4 | 2 | 4d8 | 12 | 6th | 2 |
| 19 | +6 | 83 | 15 | +10 | 18 | 2d8 + 4 | 2 | 4d8 | 12 | 6th | 2 |
| 20 | +6 | 87 | 16 | +10 | 18 | 2d8 + 4 | 2 | 4d8 | 12 | 6th | 2 |

## Level 1 card

AC 12, HP 11 (2d8 + 2), speed 30 ft., initiative +2, Dexterity save +4, Wisdom save +2, Perception +2, Stealth +4, passive Perception 12, darkvision 60 ft., Common and Elvish. Corrupted Strike +4, 1d6 + 2 in the current form's damage type. Challenge Rating 1/4 (planning estimate; see Challenge Rating below).

## Level 20 card

AC 16, HP 87, attack +10, signature DC 18. Multiattack: two Corrupted Strikes, 2d8 + 4. Signature power damage 4d8. Twelve spell points (highest spell level 6th, capped by the form) and two corruption charges.

## Party size

Party size never changes an elf's own numbers; it changes how many appear (the d4 on [[Corrupted Elf Encounters]]). Every elf has full HP. Lock the statistics when initiative begins; Eldrivar and Solstice never count.

## Challenge Rating

Settled in the design review (2026-12-16) as planning estimates. Spell attack bonus = PB + casting ability modifier; spell save DC = 8 + PB + casting ability modifier (+1 for the Air and Fire forms, +0 for Spirit, Earth and Water; Convergence uses its current affinity). Destructive spells deal at most the cap below to each target per casting, counting every ray, burst and later damage of that casting, applied before halving on a successful save. Details: [[Corrupted Elf - Corruption Rules]].

| Scaling level | PB | Damage cap per target per casting | Challenge Rating (planning estimate) |
|---|---:|---:|---|
| 1-4 | +2 | 5 | 1/4 |
| 5-8 | +3 | 10 | 1 |
| 9-12 | +4 | 10 | 2 |
| 13-16 | +5 | 15 | 3 |
| 17-20 | +6 | 20 | 5 |

These Challenge Ratings stay planning estimates until each form's strongest legal three-round routine is checked against the method in [[Consistency Audit]]; nothing is marked Calculated before then.

## Rewards

None: Corrupted Elves drop no items, and the campaign advances by milestones, so there is no per-kill XP (confirmed in the design review (2026-12-15)).

## Design decisions 2026-12-16 (creature profile)

- **Spell levels.** The elf's spells keep their standard 2014 spell levels, and a spell's level sets its spell point cost (cantrip 0, 1st 2, 2nd 3, 3rd 5, 4th 6, 5th 7, 6th 9). The unlock levels of [[Corrupted Elf - Corruption Rules]] decide when a spell is available.
- **Corruption charges.** Only the action powers unlocked at levels 1, 5 and 13, and Convergence Burst, cost one corruption charge each time they are used. Windborne Escape, Retributive Heat, Elemental Convergence and Unstable Affinity cost no charge and keep their own triggers and limits.
- **Initiative.** The elf rolls initiative with its fixed +2 at every level and in every form.
- **In the tabletop.** These numbers are the elf's creature profile (`content/monster-profiles/Corrupted Elf.json`). The level is locked on each elf when initiative is rolled and stays with it, with its spent charges, spell points and used powers, through every change of form.

## Not yet established

Checking each form's strongest three-round routine against the Challenge Rating estimates, encounter difficulty against the 2014 budget, and combat testing are all pending. Nothing here is marked Calculated until they are done ([[Development Tracker]]).
