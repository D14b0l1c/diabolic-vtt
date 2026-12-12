---
visibility: dm-only
status: established (owner-approved planning recommendation 2026-12-12; results Calculated by simulation)
type: mechanics
---
# Combat Validation Record

Results of the representative combat tests (M845–M849), decisions M883 onward in [[Consistency Audit]]. The harness is development-only and lives outside the campaign and the app; it tests the established rules and adds none. Encounter status moves to Combat validated only when its mechanical assertions, simulations and tactical walkthroughs are all complete.

## Harness (M883)

**Three layers.** A, rules validation: deterministic assertions. B, encounter simulation: seeded randomized fights. C, tactical validation: temporary grids and manual walkthroughs for anything positional that numbers can't decide. A good simulation never compensates for a failed assertion.

**Parties** (2014 rules, human, standard array, average HP after level 1, every ASI to level 20, no feats or magic items):

| Hero | Build | Armor | Key features modeled |
|---|---|---|---|
| Fighter | Champion, Dueling, longsword and shield | chain mail, splint from L3, plate from L6 | Extra Attack (1/2/3/4), Action Surge, Second Wind, Improved and Superior Critical, Indomitable |
| Cleric | Life domain, Wisdom caster | as the Fighter | Sacred Flame, Healing Word with Disciple of Life, Spiritual Weapon, Spirit Guardians (concentration), Channel Divinity: Turn and Destroy Undead, Preserve Life |
| Wizard | Evocation | Mage Armor (cast before the day) | Fire Bolt, Magic Missile, Shatter, Scorching Ray, Fireball (upcast), Meteor Swarm, Shield, Sculpt Spells, Empowered Evocation |
| Rogue | Thief, rapier | leather, studded leather from L3 | Sneak Attack, Uncanny Dodge, Evasion |
| Ranger | Hunter, Archery, longbow | as the Rogue | Hunter's Mark (concentration), Colossus Slayer, Extra Attack |

Three heroes are Fighter, Cleric and Wizard; four add the Rogue; five add the Ranger. Alternative archetypes (martial-heavy, spellcasting-heavy, no healer, optimized) are reserved for high-risk encounters and the F017 investigation.

**Monsters** exactly as written: the level formulas, Multiattack, each signature with its trigger, save, damage, duration, limits and cleanup; conditions applied as written; areas catch whoever is legally inside them on the grid (the M825 two-target figure is a CR convention only).

**Policies.** Heroes: Beginner (straight attacks, no counters, no repositioning out of telegraphed areas), Standard (reasonable positioning, steps out of telegraphed areas, sensible resource use) and Optimized. Monsters: Standard (nearest accessible threat, signatures when worthwhile), with focused pressure and defensive variants as labeled stress tests. Monsters act only on observable information.

**Records.** Each scenario keeps its ID, seed range, party, level, starting resources (fresh unless stated), monster setup, layout and policies; 2,000 seeded fights by default, more where a result is near a boundary. Reported: win, defeat and unresolved rates with 95% confidence intervals; rounds (mean, median, 90th percentile, maximum); damage per round; largest single-hero damage in one round (maximum, 95th and 99th percentiles); heroes dropped and killed; total party defeats; control and counters; resources spent. Zero failures in 2,000 fights means none were observed under these assumptions, not that failure is impossible.

**Known abstractions** (reported with every result): an open grid per room without cover or elevation unless the test sets them; monsters start grouped at the far side about 35 ft away; heroes start fresh; spell lists are the fixed selections above.

**Verification gate.** 35 of 35 assertions pass: dice means, advantage and disadvantage, seed reproducibility, natural 1 and 20, critical dice doubling without modifiers, Champion critical range, resistance and immunity, dropping to 0 HP, damage at 0 HP as one failure and a critical as two, massive damage, healing from 0 HP, concentration loss, melee hits on an unconscious hero as criticals, frightened disadvantage, Extra Attack and Multiattack progressions, hero HP, AC and slot tables, monster scaling formulas, the six F015 worked examples and delayed effects resolving at the start of the source's next turn.
