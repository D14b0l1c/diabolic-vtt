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

## Regular creatures (M884–M888, Calculated)

Status: Calculated, representative combat simulations completed; balance review and the remaining tactical validation are pending (owner-approved planning recommendation 2026-12-12). Every district encounter in [[District Creature Roster]] and the Archives rooms, at three, four and five heroes and levels 1, 3, 5, 8, 11, 17 and 20 (882 scenarios), plus Beginner-policy runs of each district's combined high-threat encounter at levels 1, 5 and 11 (45 scenarios): 2,000 seeded fights each, 1,854,000 in all, none unresolved. Heroes are fresh (one fight, full resources); party resources across a route are M896.

**Harness corrections before acceptance.** Death-cause attribution exposed two harness defects, fixed and rerun under M883: the Wizard kept casting fire at fire-immune and fire-resistant creatures, and greedy movement could deadlock behind an ally (236 unresolved fights). The Wizard now changes element only after observing a resistance or immunity in that fight, and movement uses shortest paths. The first dataset is superseded and is not used for any conclusion.

**Checks.** Layer A now passes 35 of 35 engine assertions, 78 of 78 creature and guardian mechanic assertions (among them the Lament ending only on real damage, one Kindled Fury charge per round and none from fire, an ember mark clearing when its Imp falls, a heated square used once, grapple and restraint setting speed to 0, temporary HP absorbing first, confiscated items returning on defeat, routing around an ally, and element changes after an observed immunity) and 587 of 587 numeric checks of harness HP, AC and attack bonus against every Challenge Rating row of the 15 regular creatures, levels 1–20.

### Spirit (M884)

| Level | Scenarios | Lowest victory | Highest defeat | Fights with a drop | Highest death | Party HP lost | Median rounds |
|---|---|---|---|---|---|---|---|
| 1 | 18 | 97.9% | 2.10% | 0%–43% | 2.95% | 1%–27% | 1–5 |
| 3 | 18 | 100.0% | 0.00% | 0%–1% | 0.00% | 0%–9% | 1–3 |
| 5 | 18 | 100.0% | 0.00% | 0%–0% | 0.00% | 0%–9% | 1–2 |
| 8 | 18 | 100.0% | 0.00% | 0%–0% | 0.00% | 0%–7% | 1–2 |
| 11 | 18 | 100.0% | 0.00% | 0%–0% | 0.00% | 0%–8% | 1–2 |
| 17 | 18 | 100.0% | 0.00% | 0%–0% | 0.00% | 0%–3% | 1–1 |
| 20 | 18 | 100.0% | 0.00% | 0%–0% | 0.00% | 0%–2% | 1–1 |

Beginner policy, combined high-threat encounter:

| Party | Level | Victory | Defeat | Fights with a drop | Death |
|---|---|---|---|---|---|
| 3 | 1 | 95.9% | 4.10% | 49% | 2.80% |
| 3 | 5 | 100.0% | 0.00% | 0% | 0.00% |
| 3 | 11 | 100.0% | 0.00% | 0% | 0.00% |
| 4 | 1 | 100.0% | 0.00% | 32% | 0.40% |
| 4 | 5 | 100.0% | 0.00% | 0% | 0.00% |
| 4 | 11 | 100.0% | 0.00% | 0% | 0.00% |
| 5 | 1 | 99.9% | 0.10% | 43% | 0.95% |
| 5 | 5 | 100.0% | 0.00% | 0% | 0.00% |
| 5 | 11 | 100.0% | 0.00% | 0% | 0.00% |

### Air (M885)

| Level | Scenarios | Lowest victory | Highest defeat | Fights with a drop | Highest death | Party HP lost | Median rounds |
|---|---|---|---|---|---|---|---|
| 1 | 21 | 99.5% | 0.55% | 0%–41% | 1.45% | 2%–26% | 1–4 |
| 3 | 21 | 100.0% | 0.00% | 0%–1% | 0.00% | 0%–10% | 1–3 |
| 5 | 21 | 100.0% | 0.00% | 0%–0% | 0.00% | 0%–12% | 1–2 |
| 8 | 21 | 100.0% | 0.00% | 0%–0% | 0.00% | 0%–9% | 1–2 |
| 11 | 21 | 100.0% | 0.00% | 0%–0% | 0.00% | 0%–10% | 1–2 |
| 17 | 21 | 100.0% | 0.00% | 0%–0% | 0.00% | 0%–4% | 1–1 |
| 20 | 21 | 100.0% | 0.00% | 0%–0% | 0.00% | 0%–4% | 1–1 |

Beginner policy, combined high-threat encounter:

| Party | Level | Victory | Defeat | Fights with a drop | Death |
|---|---|---|---|---|---|
| 3 | 1 | 99.5% | 0.55% | 25% | 0.55% |
| 3 | 5 | 100.0% | 0.00% | 0% | 0.00% |
| 3 | 11 | 100.0% | 0.00% | 0% | 0.00% |
| 4 | 1 | 100.0% | 0.00% | 27% | 0.25% |
| 4 | 5 | 100.0% | 0.00% | 0% | 0.00% |
| 4 | 11 | 100.0% | 0.00% | 0% | 0.00% |
| 5 | 1 | 100.0% | 0.05% | 41% | 1.35% |
| 5 | 5 | 100.0% | 0.00% | 0% | 0.00% |
| 5 | 11 | 100.0% | 0.00% | 0% | 0.00% |

### Fire (M886)

| Level | Scenarios | Lowest victory | Highest defeat | Fights with a drop | Highest death | Party HP lost | Median rounds |
|---|---|---|---|---|---|---|---|
| 1 | 27 | 97.4% | 2.65% | 1%–59% | 3.55% | 3%–24% | 1–6 |
| 3 | 27 | 100.0% | 0.00% | 0%–1% | 0.00% | 1%–11% | 1–3 |
| 5 | 27 | 100.0% | 0.00% | 0%–1% | 0.05% | 1%–13% | 1–2 |
| 8 | 27 | 100.0% | 0.00% | 0%–0% | 0.00% | 1%–10% | 1–3 |
| 11 | 27 | 100.0% | 0.00% | 0%–0% | 0.00% | 1%–12% | 1–3 |
| 17 | 27 | 100.0% | 0.00% | 0%–0% | 0.00% | 1%–10% | 1–2 |
| 20 | 27 | 100.0% | 0.00% | 0%–0% | 0.00% | 1%–8% | 1–2 |

Beginner policy, combined high-threat encounter:

| Party | Level | Victory | Defeat | Fights with a drop | Death |
|---|---|---|---|---|---|
| 3 | 1 | 97.1% | 2.90% | 57% | 3.35% |
| 3 | 5 | 100.0% | 0.00% | 1% | 0.05% |
| 3 | 11 | 100.0% | 0.00% | 0% | 0.00% |
| 4 | 1 | 99.9% | 0.10% | 48% | 1.60% |
| 4 | 5 | 100.0% | 0.00% | 1% | 0.00% |
| 4 | 11 | 100.0% | 0.00% | 0% | 0.00% |
| 5 | 1 | 99.9% | 0.15% | 59% | 3.15% |
| 5 | 5 | 100.0% | 0.00% | 1% | 0.00% |
| 5 | 11 | 100.0% | 0.00% | 0% | 0.00% |

### Earth (M887)

| Level | Scenarios | Lowest victory | Highest defeat | Fights with a drop | Highest death | Party HP lost | Median rounds |
|---|---|---|---|---|---|---|---|
| 1 | 30 | 99.5% | 0.50% | 0%–41% | 0.80% | 1%–18% | 1–5 |
| 3 | 30 | 100.0% | 0.00% | 0%–1% | 0.00% | 0%–8% | 1–3 |
| 5 | 30 | 100.0% | 0.00% | 0%–0% | 0.00% | 0%–5% | 1–2 |
| 8 | 30 | 100.0% | 0.00% | 0%–0% | 0.00% | 0%–4% | 1–2 |
| 11 | 30 | 100.0% | 0.00% | 0%–0% | 0.00% | 0%–4% | 1–2 |
| 17 | 30 | 100.0% | 0.00% | 0%–0% | 0.00% | 0%–2% | 1–2 |
| 20 | 30 | 100.0% | 0.00% | 0%–0% | 0.00% | 0%–2% | 1–2 |

Beginner policy, combined high-threat encounter:

| Party | Level | Victory | Defeat | Fights with a drop | Death |
|---|---|---|---|---|---|
| 3 | 1 | 99.4% | 0.60% | 35% | 0.70% |
| 3 | 5 | 100.0% | 0.00% | 0% | 0.00% |
| 3 | 11 | 100.0% | 0.00% | 0% | 0.00% |
| 4 | 1 | 100.0% | 0.00% | 21% | 0.05% |
| 4 | 5 | 100.0% | 0.00% | 0% | 0.00% |
| 4 | 11 | 100.0% | 0.00% | 0% | 0.00% |
| 5 | 1 | 100.0% | 0.05% | 35% | 0.40% |
| 5 | 5 | 100.0% | 0.00% | 0% | 0.00% |
| 5 | 11 | 100.0% | 0.00% | 0% | 0.00% |

### Water (M888)

| Level | Scenarios | Lowest victory | Highest defeat | Fights with a drop | Highest death | Party HP lost | Median rounds |
|---|---|---|---|---|---|---|---|
| 1 | 30 | 98.2% | 1.75% | 0%–41% | 1.10% | 0%–26% | 1–5 |
| 3 | 30 | 100.0% | 0.00% | 0%–1% | 0.00% | 0%–10% | 1–3 |
| 5 | 30 | 100.0% | 0.00% | 0%–0% | 0.00% | 0%–8% | 1–2 |
| 8 | 30 | 100.0% | 0.00% | 0%–0% | 0.00% | 0%–6% | 1–2 |
| 11 | 30 | 100.0% | 0.00% | 0%–0% | 0.00% | 0%–7% | 1–2 |
| 17 | 30 | 100.0% | 0.00% | 0%–0% | 0.00% | 0%–3% | 1–2 |
| 20 | 30 | 100.0% | 0.00% | 0%–0% | 0.00% | 0%–3% | 1–2 |

Beginner policy, combined high-threat encounter:

| Party | Level | Victory | Defeat | Fights with a drop | Death |
|---|---|---|---|---|---|
| 3 | 1 | 98.2% | 1.75% | 41% | 1.10% |
| 3 | 5 | 100.0% | 0.00% | 0% | 0.00% |
| 3 | 11 | 100.0% | 0.00% | 0% | 0.00% |
| 4 | 1 | 100.0% | 0.05% | 37% | 0.70% |
| 4 | 5 | 100.0% | 0.00% | 0% | 0.00% |
| 4 | 11 | 100.0% | 0.00% | 0% | 0.00% |
| 5 | 1 | 100.0% | 0.00% | 37% | 0.95% |
| 5 | 5 | 100.0% | 0.00% | 0% | 0.00% |
| 5 | 11 | 100.0% | 0.00% | 0% | 0.00% |

### Level 1 risk (F019)

Every scenario with at least 1% defeat or 1% death; all are level 1.

| District | Encounter | Heroes | Policy | Victory | Defeat (95% CI) | Fights with a drop | Death |
|---|---|---|---|---|---|---|---|
| Fire | Combined high threat | 3 | Standard | 97.4% | 2.65% (2.0%–3.4%) | 58% | 3.55% |
| Fire | Combined high threat | 3 | Beginner | 97.1% | 2.90% (2.3%–3.7%) | 57% | 3.35% |
| Fire | Combined high threat | 5 | Beginner | 99.9% | 0.15% (0.1%–0.4%) | 59% | 3.15% |
| Fire | Combined high threat | 5 | Standard | 99.9% | 0.15% (0.1%–0.4%) | 59% | 3.10% |
| Spirit | Restricted Archives | 3 | Standard | 97.9% | 2.10% (1.6%–2.8%) | 42% | 2.95% |
| Spirit | Restricted Archives | 3 | Beginner | 95.9% | 4.10% (3.3%–5.1%) | 49% | 2.80% |
| Spirit | Hall of Sacred Relics | 3 | Standard | 98.8% | 1.20% (0.8%–1.8%) | 31% | 2.50% |
| Fire | Combined high threat | 4 | Beginner | 99.9% | 0.10% (0.0%–0.4%) | 48% | 1.60% |
| Fire | The Scorched Procession | 5 | Standard | 100.0% | 0.00% (0.0%–0.2%) | 38% | 1.55% |
| Fire | Combined high threat | 4 | Standard | 100.0% | 0.00% (0.0%–0.2%) | 48% | 1.55% |
| Air | Combined high-threat | 5 | Standard | 100.0% | 0.05% (0.0%–0.3%) | 41% | 1.45% |
| Air | Combined high-threat | 5 | Beginner | 100.0% | 0.05% (0.0%–0.3%) | 41% | 1.35% |
| Fire | The Scorched Procession | 3 | Standard | 99.7% | 0.35% (0.2%–0.7%) | 28% | 1.30% |
| Water | Combined high threat | 3 | Standard | 98.2% | 1.75% (1.3%–2.4%) | 41% | 1.10% |
| Water | Combined high threat | 3 | Beginner | 98.2% | 1.75% (1.3%–2.4%) | 41% | 1.10% |
| Water | The Frozen Watch | 5 | Standard | 100.0% | 0.00% (0.0%–0.2%) | 39% | 1.00% |

### F019 policy comparison (M899)

4,000 seeded fights per scenario and policy. Established: creatures attack active heroes and don't deliberately strike the unconscious (the campaign baseline). Aggressive: creatures finish heroes at 0 hit points (an upper-bound stress test). Beginner: no counters. Rescue: any non-cleric hero spends its action to stabilize an adjacent dying ally (DC 10 Wisdom check) and marks are put out. Defeat and Death are the shares of fights with a party defeat or at least one hero death; the cause columns count individual hero deaths (a fight can have more than one), by the event that caused each death.

| Scenario | Policy | Defeat | Death | Deaths: failed death-save rolls | Deaths: critical hits at 0 HP | Deaths: instant death | Deaths: delayed or area damage at 0 HP |
|---|---|---|---|---|---|---|---|
| Fire, Combined high threat, 3 heroes, L1 | Established | 2.83% | 3.08% | 104 | 0 | 23 | 17 |
| Fire, Combined high threat, 3 heroes, L1 | Aggressive | 7.20% | 15.57% | 188 | 438 | 339 | 32 |
| Fire, Combined high threat, 3 heroes, L1 | Beginner | 3.25% | 3.00% | 101 | 0 | 24 | 19 |
| Fire, Combined high threat, 3 heroes, L1 | Rescue | 4.10% | 1.62% | 31 | 0 | 32 | 7 |
| Fire, Combined high threat, 4 heroes, L1 | Established | 0.10% | 1.52% | 37 | 0 | 20 | 6 |
| Fire, Combined high threat, 4 heroes, L1 | Aggressive | 0.27% | 9.00% | 58 | 146 | 192 | 24 |
| Fire, Combined high threat, 4 heroes, L1 | Beginner | 0.12% | 1.47% | 37 | 0 | 18 | 6 |
| Fire, Combined high threat, 4 heroes, L1 | Rescue | 0.43% | 0.97% | 16 | 0 | 21 | 2 |
| Fire, Combined high threat, 5 heroes, L1 | Established | 0.00% | 2.15% | 50 | 0 | 20 | 22 |
| Fire, Combined high threat, 5 heroes, L1 | Aggressive | 0.03% | 16.10% | 101 | 305 | 317 | 47 |
| Fire, Combined high threat, 5 heroes, L1 | Beginner | 0.00% | 2.08% | 47 | 0 | 19 | 22 |
| Fire, Combined high threat, 5 heroes, L1 | Rescue | 0.60% | 1.30% | 19 | 0 | 35 | 5 |
| Fire, Scorched Procession, 5 heroes, L1 | Established | 0.00% | 1.62% | 30 | 0 | 8 | 28 |
| Fire, Scorched Procession, 5 heroes, L1 | Aggressive | 0.00% | 7.70% | 40 | 136 | 118 | 28 |
| Fire, Scorched Procession, 5 heroes, L1 | Beginner | 0.00% | 1.62% | 30 | 0 | 8 | 28 |
| Fire, Scorched Procession, 5 heroes, L1 | Rescue | 0.03% | 0.68% | 14 | 0 | 9 | 4 |
| Spirit, Restricted Archives, 3 heroes, L1 | Established | 2.23% | 2.30% | 85 | 0 | 16 | 1 |
| Spirit, Restricted Archives, 3 heroes, L1 | Aggressive | 2.23% | 9.83% | 135 | 234 | 179 | 10 |
| Spirit, Restricted Archives, 3 heroes, L1 | Beginner | 3.90% | 2.25% | 97 | 0 | 14 | 1 |
| Spirit, Restricted Archives, 3 heroes, L1 | Rescue | 4.40% | 0.90% | 11 | 0 | 25 | 1 |
| Spirit, Hall of Sacred Relics, 3 heroes, L1 | Established | 1.62% | 2.50% | 99 | 0 | 14 | 1 |
| Spirit, Hall of Sacred Relics, 3 heroes, L1 | Aggressive | 1.12% | 7.47% | 104 | 159 | 121 | 1 |
| Spirit, Hall of Sacred Relics, 3 heroes, L1 | Beginner | 2.20% | 1.70% | 67 | 0 | 12 | 2 |
| Spirit, Hall of Sacred Relics, 3 heroes, L1 | Rescue | 3.48% | 0.53% | 11 | 0 | 11 | 1 |
| Water, Combined high threat, 3 heroes, L1 | Established | 1.98% | 1.15% | 37 | 0 | 12 | 5 |
| Water, Combined high threat, 3 heroes, L1 | Aggressive | 2.23% | 6.70% | 80 | 169 | 152 | 9 |
| Water, Combined high threat, 3 heroes, L1 | Beginner | 1.98% | 1.15% | 37 | 0 | 12 | 5 |
| Water, Combined high threat, 3 heroes, L1 | Rescue | 2.85% | 0.90% | 18 | 0 | 17 | 5 |
| Air, Combined high-threat, 5 heroes, L1 | Established | 0.07% | 1.45% | 43 | 0 | 13 | 11 |
| Air, Combined high-threat, 5 heroes, L1 | Aggressive | 0.03% | 4.95% | 44 | 67 | 93 | 30 |
| Air, Combined high-threat, 5 heroes, L1 | Beginner | 0.07% | 1.40% | 39 | 0 | 12 | 14 |
| Air, Combined high-threat, 5 heroes, L1 | Rescue | 0.90% | 1.05% | 18 | 0 | 15 | 10 |
| Fire, Combined high threat, 3 heroes, L5 | Established | 0.00% | 0.03% | 0 | 0 | 0 | 1 |
| Fire, Combined high threat, 3 heroes, L5 | Aggressive | 0.00% | 0.33% | 4 | 7 | 0 | 2 |
| Fire, Combined high threat, 3 heroes, L5 | Beginner | 0.00% | 0.03% | 0 | 0 | 0 | 1 |
| Fire, Combined high threat, 3 heroes, L5 | Rescue | 0.03% | 0.00% | 0 | 0 | 0 | 0 |

With established tactics most deaths are downed heroes failing their own death saving throws, then massive damage at level 1 hit points. Aggressive targeting raises death to 5–16%. Rescue cuts death by 22–79% in every scenario, but defeat rises because stabilizing actions aren't attacks. Disposition: resolved by placement and rescue guidance (M899).

### Summary

- From level 3 upward, 750 of 756 scenarios end in victory at least 99.5% of the time with a drop in under 1% of fights; median 1–3 rounds and at most 14% of party HP lost. The creatures work as written but are consistently trivial against a full fresh party: F017 evidence, not a new finding.
- Level 1 holds all the real risk, across districts rather than in one: 26 of 126 level 1 scenarios drop a hero in at least 25% of fights and 10 reach at least 1% death (F019, resolved by placement and rescue guidance, M899).
- Signature use, share of fights: Constellation 70% (heroes step out of a telegraphed line about 0.9 times per fight), Spiteful Spark 70%, Lament 56%, Ribbon 45%, Extinguished Recovery 2%, Covetous Wrapping 1.9%, Procession 2%, Nutcracker follow-up 0.7%, Hearthburst 0.6%. Low use mostly reflects creatures falling before the trigger; recorded under F017 with a requirement to separate short fights, missing triggers, counterplay, policy limits and impractical triggers before any change.
- Remaining before Combat Validated status (M846): every signature and counter executed legally, checked counter failures, exact durations, source incapacitation versus defeat, retreat and re-entry, reward and persistence cleanup, mixed-level Destroy Undead and positional walkthroughs. Countermelody, Anchor the Draft, Douse the Trail, Predict the March, Vent the Hearth, Jammed Mechanism, Reclaim the Hoard and the Water counters are not yet modeled by the harness.

## Guardians and principal bosses (M889–M895, Calculated)

Status: Calculated, representative combat simulations completed; tactical validation, balance review and outstanding mechanical coverage pending (owner-approved planning recommendation 2026-12-12). Challenge Ratings unchanged. The five guardians at levels 1, 2, 3, 4, 5, 11, 17 and 20, Morvanna at 1, 5, 7, 9, 10, 14, 17 and 20 and the Forsaken Claus at 1, 6, 8, 10, 11, 15, 18 and 20, at three, four and five heroes under five policies: combat only; restoration only, with and without manuscript mastery; and combined (the Wizard, or the Wizard and Rogue, work objectives while the others fight), with and without mastery. Added: Phase III starts at levels 11 and 17 and the M752 check of the Claus at 17–20 focusing the lowest-AC hero. 866 scenarios, 1,000 seeded fights each, 866,000 in all, none unresolved; heroes fresh.

**Model.** Each boss uses its stat block: HP by party size, AC, attack, DC, saves, defenses, phases at 66% and 33%, legendary actions and Legendary Resistance by level and party size, all six signatures with unlocks, phase gates, saves, dice, delayed timing and counters, and its objectives (DC 12 checks, Prepared after a failure, one tenth of starting HP lost, the listed defenses and powers removed, and the two-part final action). Boss-specific routes are kept: Astravex ends when his five braziers are purified, with no separate final action; the Claus stops all hostile action when the fifth point is purified, and his two safe redemption actions follow, so the fight is counted as won there. Assertions check HP, AC, attack, DC, Legendary Resistance and legendary actions at levels 1, 11 and 20, phase thresholds, objective HP loss and the Claus Earth reduction.

**Abstractions** (qualify every result here; to close before Combat Validated status): Large bosses occupy one anchor square with 10-ft. reach instead of a 10 × 10 ft. footprint; control-only effects are partly modeled (Sever blocks healing, Tribute slows, Echoes wastes one attack, Extinguish the Light gives darkness advantage, Stolen Refrain and Severed Chorus silence casters); lanes resolve once at activation, without entry or turn-start triggers; mastery is advantage on a hero's first restoration check; arenas use provisional control positions; the Claus suppression action and his containment routes are not modeled.

### Astravex, the Hope Eater (M889)

Four heroes at intended levels; Combined at three and five heroes in the last rows.

| Level | Policy | Victory | Defeat | Death | Fights with a drop | Median rounds | Party HP lost | Won by restoration |
|---|---|---|---|---|---|---|---|---|
| 2 | Combat | 100.0% | 0.0% | 0.0% | 16% | 4 | 17% | 0% |
| 2 | Restoration | 100.0% | 0.0% | 0.1% | 3% | 3 | 14% | 100% |
| 2 | Restoration, mastery | 100.0% | 0.0% | 0.0% | 2% | 3 | 13% | 100% |
| 2 | Combined | 100.0% | 0.0% | 0.0% | 0% | 5 | 12% | 58% |
| 2 | Combined, mastery | 100.0% | 0.0% | 0.0% | 0% | 4 | 12% | 64% |
| 3 | Combat | 100.0% | 0.0% | 0.0% | 0% | 3 | 9% | 0% |
| 3 | Combined | 100.0% | 0.0% | 0.0% | 0% | 4 | 8% | 34% |
| 3 | Combined, mastery | 100.0% | 0.0% | 0.0% | 0% | 4 | 8% | 39% |
| 4 | Combat | 100.0% | 0.0% | 0.0% | 0% | 3 | 6% | 0% |
| 4 | Combined | 100.0% | 0.0% | 0.0% | 0% | 4 | 6% | 34% |
| 4 | Combined, mastery | 100.0% | 0.0% | 0.0% | 0% | 4 | 6% | 41% |
| 5 | Combat | 100.0% | 0.0% | 0.0% | 1% | 3 | 11% | 0% |
| 5 | Restoration | 100.0% | 0.0% | 0.0% | 0% | 3 | 10% | 100% |
| 5 | Restoration, mastery | 100.0% | 0.0% | 0.0% | 0% | 3 | 9% | 100% |
| 5 | Combined | 100.0% | 0.0% | 0.0% | 0% | 3 | 8% | 5% |
| 5 | Combined, mastery | 100.0% | 0.0% | 0.0% | 0% | 3 | 8% | 5% |
| 11 | Combat | 100.0% | 0.0% | 0.0% | 0% | 3 | 7% | 0% |
| 11 | Combined | 100.0% | 0.0% | 0.0% | 0% | 3 | 7% | 3% |
| 11 | Combined, mastery | 100.0% | 0.0% | 0.0% | 0% | 3 | 7% | 4% |
| 17 | Combat | 100.0% | 0.0% | 0.0% | 0% | 4 | 10% | 0% |
| 17 | Combined | 100.0% | 0.0% | 0.0% | 0% | 3 | 9% | 22% |
| 17 | Combined, mastery | 100.0% | 0.0% | 0.0% | 0% | 3 | 9% | 23% |
| 20 | Combat | 100.0% | 0.0% | 0.0% | 0% | 4 | 9% | 0% |
| 20 | Restoration | 100.0% | 0.0% | 0.0% | 0% | 3 | 7% | 100% |
| 20 | Restoration, mastery | 100.0% | 0.0% | 0.0% | 0% | 3 | 6% | 100% |
| 20 | Combined | 100.0% | 0.0% | 0.0% | 0% | 4 | 7% | 24% |
| 20 | Combined, mastery | 100.0% | 0.0% | 0.0% | 0% | 3 | 7% | 27% |
| 2–20, 3 heroes | Combined | 100.0% or more | 0.0% or less | 0.0% or less | 0%–2% | 3–5 | 9%–18% | 0%–0% |
| 2–20, 5 heroes | Combined | 100.0% or more | 0.0% or less | 0.0% or less | 0%–0% | 3–4 | 4%–9% | 0%–9% |

### Vaeloria, the Silent Song (M890)

Four heroes at intended levels; Combined at three and five heroes in the last rows.

| Level | Policy | Victory | Defeat | Death | Fights with a drop | Median rounds | Party HP lost | Won by restoration |
|---|---|---|---|---|---|---|---|---|
| 2 | Combat | 100.0% | 0.0% | 0.4% | 19% | 4 | 14% | 0% |
| 2 | Restoration | 100.0% | 0.0% | 1.1% | 14% | 4 | 14% | 100% |
| 2 | Restoration, mastery | 100.0% | 0.0% | 0.4% | 13% | 4 | 13% | 100% |
| 2 | Combined | 100.0% | 0.0% | 0.8% | 11% | 5 | 14% | 17% |
| 2 | Combined, mastery | 100.0% | 0.0% | 0.2% | 8% | 5 | 14% | 18% |
| 3 | Combat | 100.0% | 0.0% | 0.0% | 1% | 3 | 7% | 0% |
| 3 | Combined | 100.0% | 0.0% | 0.0% | 0% | 5 | 12% | 2% |
| 3 | Combined, mastery | 100.0% | 0.0% | 0.0% | 0% | 4 | 12% | 3% |
| 4 | Combat | 100.0% | 0.0% | 0.0% | 0% | 3 | 5% | 0% |
| 4 | Combined | 100.0% | 0.0% | 0.0% | 0% | 5 | 9% | 1% |
| 4 | Combined, mastery | 100.0% | 0.0% | 0.0% | 0% | 4 | 9% | 2% |
| 5 | Combat | 100.0% | 0.0% | 0.0% | 2% | 3 | 10% | 0% |
| 5 | Restoration | 100.0% | 0.0% | 0.3% | 5% | 4 | 13% | 100% |
| 5 | Restoration, mastery | 100.0% | 0.0% | 0.1% | 4% | 4 | 12% | 100% |
| 5 | Combined | 100.0% | 0.0% | 0.2% | 2% | 3 | 12% | 0% |
| 5 | Combined, mastery | 100.0% | 0.0% | 0.3% | 3% | 3 | 11% | 0% |
| 11 | Combat | 100.0% | 0.0% | 0.0% | 0% | 3 | 7% | 0% |
| 11 | Combined | 100.0% | 0.0% | 0.0% | 0% | 4 | 8% | 0% |
| 11 | Combined, mastery | 100.0% | 0.0% | 0.0% | 0% | 4 | 8% | 0% |
| 17 | Combat | 100.0% | 0.0% | 0.0% | 0% | 3 | 9% | 0% |
| 17 | Combined | 100.0% | 0.0% | 0.0% | 0% | 4 | 11% | 0% |
| 17 | Combined, mastery | 100.0% | 0.0% | 0.0% | 0% | 4 | 11% | 0% |
| 20 | Combat | 100.0% | 0.0% | 0.0% | 0% | 4 | 8% | 0% |
| 20 | Restoration | 100.0% | 0.0% | 0.0% | 0% | 4 | 12% | 100% |
| 20 | Restoration, mastery | 100.0% | 0.0% | 0.0% | 0% | 4 | 12% | 100% |
| 20 | Combined | 100.0% | 0.0% | 0.0% | 0% | 4 | 9% | 0% |
| 20 | Combined, mastery | 100.0% | 0.0% | 0.0% | 0% | 4 | 9% | 0% |
| 2–20, 3 heroes | Combined | 100.0% or more | 0.0% or less | 0.0% or less | 0%–4% | 3–5 | 9%–15% | 0%–0% |
| 2–20, 5 heroes | Combined | 100.0% or more | 0.0% or less | 0.1% or less | 0%–6% | 3–4 | 5%–9% | 0%–0% |

### Ignarok, the Black Hearth (M891)

Four heroes at intended levels; Combined at three and five heroes in the last rows.

| Level | Policy | Victory | Defeat | Death | Fights with a drop | Median rounds | Party HP lost | Won by restoration |
|---|---|---|---|---|---|---|---|---|
| 2 | Combat | 100.0% | 0.0% | 0.0% | 22% | 5 | 14% | 0% |
| 2 | Restoration | 100.0% | 0.0% | 0.1% | 12% | 5 | 17% | 100% |
| 2 | Restoration, mastery | 100.0% | 0.0% | 0.0% | 8% | 4 | 15% | 100% |
| 2 | Combined | 100.0% | 0.0% | 0.3% | 3% | 6 | 16% | 21% |
| 2 | Combined, mastery | 100.0% | 0.0% | 0.4% | 3% | 6 | 16% | 22% |
| 3 | Combat | 100.0% | 0.0% | 0.0% | 2% | 4 | 9% | 0% |
| 3 | Combined | 100.0% | 0.0% | 0.0% | 2% | 5 | 11% | 3% |
| 3 | Combined, mastery | 100.0% | 0.0% | 0.0% | 2% | 5 | 11% | 3% |
| 4 | Combat | 100.0% | 0.0% | 0.0% | 0% | 4 | 6% | 0% |
| 4 | Combined | 100.0% | 0.0% | 0.0% | 0% | 5 | 9% | 2% |
| 4 | Combined, mastery | 100.0% | 0.0% | 0.0% | 0% | 5 | 9% | 2% |
| 5 | Combat | 100.0% | 0.0% | 0.1% | 1% | 4 | 11% | 0% |
| 5 | Restoration | 100.0% | 0.0% | 0.6% | 7% | 5 | 13% | 100% |
| 5 | Restoration, mastery | 100.0% | 0.0% | 0.6% | 5% | 4 | 13% | 100% |
| 5 | Combined | 100.0% | 0.0% | 0.0% | 1% | 4 | 11% | 0% |
| 5 | Combined, mastery | 100.0% | 0.0% | 0.0% | 1% | 4 | 11% | 0% |
| 11 | Combat | 100.0% | 0.0% | 0.0% | 0% | 4 | 8% | 0% |
| 11 | Combined | 100.0% | 0.0% | 0.0% | 0% | 4 | 8% | 0% |
| 11 | Combined, mastery | 100.0% | 0.0% | 0.0% | 0% | 4 | 8% | 0% |
| 17 | Combat | 100.0% | 0.0% | 0.0% | 0% | 4 | 12% | 0% |
| 17 | Combined | 100.0% | 0.0% | 0.0% | 0% | 4 | 11% | 0% |
| 17 | Combined, mastery | 100.0% | 0.0% | 0.0% | 0% | 4 | 11% | 0% |
| 20 | Combat | 100.0% | 0.0% | 0.0% | 0% | 4 | 10% | 0% |
| 20 | Restoration | 100.0% | 0.0% | 0.0% | 0% | 4 | 10% | 100% |
| 20 | Restoration, mastery | 100.0% | 0.0% | 0.0% | 0% | 4 | 10% | 100% |
| 20 | Combined | 100.0% | 0.0% | 0.0% | 0% | 4 | 9% | 0% |
| 20 | Combined, mastery | 100.0% | 0.0% | 0.0% | 0% | 4 | 9% | 0% |
| 2–20, 3 heroes | Combined | 100.0% or more | 0.0% or less | 0.0% or less | 0%–3% | 4–6 | 9%–13% | 0%–0% |
| 2–20, 5 heroes | Combined | 100.0% or more | 0.0% or less | 0.1% or less | 0%–1% | 3–4 | 6%–10% | 0%–0% |

### Gildrath, the Hoarder (M892)

Four heroes at intended levels; Combined at three and five heroes in the last rows.

| Level | Policy | Victory | Defeat | Death | Fights with a drop | Median rounds | Party HP lost | Won by restoration |
|---|---|---|---|---|---|---|---|---|
| 2 | Combat | 100.0% | 0.0% | 1.4% | 54% | 5 | 16% | 0% |
| 2 | Restoration | 100.0% | 0.0% | 1.3% | 22% | 5 | 17% | 100% |
| 2 | Restoration, mastery | 100.0% | 0.0% | 0.8% | 20% | 4 | 16% | 100% |
| 2 | Combined | 100.0% | 0.0% | 0.0% | 12% | 5 | 19% | 13% |
| 2 | Combined, mastery | 100.0% | 0.0% | 0.1% | 11% | 5 | 19% | 11% |
| 3 | Combat | 100.0% | 0.0% | 0.2% | 13% | 4 | 12% | 0% |
| 3 | Combined | 100.0% | 0.0% | 0.0% | 1% | 5 | 14% | 4% |
| 3 | Combined, mastery | 100.0% | 0.0% | 0.0% | 1% | 5 | 13% | 5% |
| 4 | Combat | 100.0% | 0.0% | 0.0% | 2% | 4 | 9% | 0% |
| 4 | Combined | 100.0% | 0.0% | 0.0% | 0% | 5 | 11% | 3% |
| 4 | Combined, mastery | 100.0% | 0.0% | 0.0% | 0% | 5 | 11% | 3% |
| 5 | Combat | 100.0% | 0.0% | 0.2% | 12% | 4 | 14% | 0% |
| 5 | Restoration | 100.0% | 0.0% | 0.5% | 12% | 5 | 16% | 100% |
| 5 | Restoration, mastery | 100.0% | 0.0% | 0.1% | 9% | 4 | 15% | 100% |
| 5 | Combined | 100.0% | 0.0% | 0.2% | 6% | 4 | 15% | 0% |
| 5 | Combined, mastery | 100.0% | 0.0% | 0.0% | 5% | 4 | 15% | 0% |
| 11 | Combat | 100.0% | 0.0% | 0.0% | 0% | 4 | 11% | 0% |
| 11 | Combined | 100.0% | 0.0% | 0.0% | 0% | 4 | 11% | 0% |
| 11 | Combined, mastery | 100.0% | 0.0% | 0.0% | 0% | 4 | 11% | 0% |
| 17 | Combat | 100.0% | 0.0% | 0.0% | 6% | 4 | 16% | 0% |
| 17 | Combined | 100.0% | 0.0% | 0.0% | 0% | 4 | 14% | 0% |
| 17 | Combined, mastery | 100.0% | 0.0% | 0.0% | 0% | 4 | 14% | 0% |
| 20 | Combat | 100.0% | 0.0% | 0.0% | 2% | 4 | 14% | 0% |
| 20 | Restoration | 100.0% | 0.0% | 0.0% | 1% | 4 | 14% | 100% |
| 20 | Restoration, mastery | 100.0% | 0.0% | 0.0% | 0% | 4 | 13% | 100% |
| 20 | Combined | 100.0% | 0.0% | 0.0% | 0% | 4 | 13% | 0% |
| 20 | Combined, mastery | 100.0% | 0.0% | 0.0% | 0% | 4 | 12% | 0% |
| 2–20, 3 heroes | Combined | 100.0% or more | 0.0% or less | 0.0% or less | 0%–15% | 4–6 | 11%–19% | 0%–0% |
| 2–20, 5 heroes | Combined | 100.0% or more | 0.0% or less | 0.2% or less | 0%–6% | 3–4 | 7%–13% | 0%–0% |

### Crysalith, the Heartless (M893)

Four heroes at intended levels; Combined at three and five heroes in the last rows.

| Level | Policy | Victory | Defeat | Death | Fights with a drop | Median rounds | Party HP lost | Won by restoration |
|---|---|---|---|---|---|---|---|---|
| 2 | Combat | 100.0% | 0.0% | 0.3% | 43% | 4 | 16% | 0% |
| 2 | Restoration | 100.0% | 0.0% | 1.1% | 24% | 4 | 19% | 100% |
| 2 | Restoration, mastery | 100.0% | 0.0% | 1.4% | 24% | 4 | 18% | 100% |
| 2 | Combined | 100.0% | 0.0% | 0.0% | 17% | 5 | 20% | 10% |
| 2 | Combined, mastery | 100.0% | 0.0% | 0.0% | 16% | 5 | 20% | 10% |
| 3 | Combat | 100.0% | 0.0% | 0.0% | 2% | 4 | 8% | 0% |
| 3 | Combined | 100.0% | 0.0% | 0.1% | 1% | 5 | 13% | 3% |
| 3 | Combined, mastery | 100.0% | 0.0% | 0.2% | 1% | 5 | 13% | 3% |
| 4 | Combat | 100.0% | 0.0% | 0.0% | 0% | 3 | 6% | 0% |
| 4 | Combined | 100.0% | 0.0% | 0.0% | 0% | 5 | 10% | 2% |
| 4 | Combined, mastery | 100.0% | 0.0% | 0.0% | 0% | 5 | 10% | 3% |
| 5 | Combat | 100.0% | 0.0% | 0.0% | 2% | 3 | 9% | 0% |
| 5 | Restoration | 100.0% | 0.0% | 0.7% | 12% | 4 | 18% | 100% |
| 5 | Restoration, mastery | 100.0% | 0.0% | 0.1% | 9% | 4 | 17% | 100% |
| 5 | Combined | 100.0% | 0.0% | 0.0% | 2% | 4 | 13% | 0% |
| 5 | Combined, mastery | 100.0% | 0.0% | 0.1% | 1% | 4 | 13% | 0% |
| 11 | Combat | 100.0% | 0.0% | 0.0% | 0% | 3 | 8% | 0% |
| 11 | Combined | 100.0% | 0.0% | 0.0% | 0% | 3 | 10% | 0% |
| 11 | Combined, mastery | 100.0% | 0.0% | 0.0% | 0% | 3 | 10% | 0% |
| 17 | Combat | 100.0% | 0.0% | 0.0% | 3% | 3 | 14% | 0% |
| 17 | Combined | 100.0% | 0.0% | 0.1% | 2% | 4 | 15% | 0% |
| 17 | Combined, mastery | 100.0% | 0.0% | 0.0% | 1% | 4 | 15% | 0% |
| 20 | Combat | 100.0% | 0.0% | 0.0% | 0% | 4 | 13% | 0% |
| 20 | Restoration | 100.0% | 0.0% | 0.0% | 2% | 4 | 16% | 100% |
| 20 | Restoration, mastery | 100.0% | 0.0% | 0.0% | 2% | 4 | 15% | 100% |
| 20 | Combined | 100.0% | 0.0% | 0.0% | 0% | 4 | 13% | 0% |
| 20 | Combined, mastery | 100.0% | 0.0% | 0.0% | 0% | 4 | 13% | 0% |
| 2–20, 3 heroes | Combined | 100.0% or more | 0.0% or less | 0.0% or less | 0%–19% | 3–6 | 9%–20% | 0%–0% |
| 2–20, 5 heroes | Combined | 100.0% or more | 0.0% or less | 0.0% or less | 0%–9% | 3–4 | 6%–13% | 0%–0% |

### Morvanna (M894)

Four heroes at intended levels; Combined at three and five heroes in the last rows.

| Level | Policy | Victory | Defeat | Death | Fights with a drop | Median rounds | Party HP lost | Won by restoration |
|---|---|---|---|---|---|---|---|---|
| 5 | Combat | 100.0% | 0.0% | 0.1% | 14% | 4 | 14% | 0% |
| 5 | Restoration | 100.0% | 0.0% | 1.0% | 19% | 5 | 17% | 100% |
| 5 | Restoration, mastery | 100.0% | 0.0% | 1.2% | 15% | 5 | 17% | 100% |
| 5 | Combined | 100.0% | 0.0% | 0.0% | 8% | 4 | 15% | 0% |
| 5 | Combined, mastery | 100.0% | 0.0% | 0.1% | 7% | 4 | 15% | 0% |
| 7 | Combat | 100.0% | 0.0% | 0.0% | 2% | 4 | 12% | 0% |
| 7 | Combined | 100.0% | 0.0% | 0.0% | 0% | 4 | 11% | 0% |
| 7 | Combined, mastery | 100.0% | 0.0% | 0.0% | 0% | 4 | 11% | 0% |
| 9 | Combat | 100.0% | 0.0% | 0.0% | 0% | 4 | 10% | 0% |
| 9 | Combined | 100.0% | 0.0% | 0.0% | 0% | 4 | 12% | 0% |
| 9 | Combined, mastery | 100.0% | 0.0% | 0.0% | 0% | 4 | 12% | 0% |
| 10 | Combat | 100.0% | 0.0% | 0.0% | 0% | 4 | 10% | 0% |
| 10 | Combined | 100.0% | 0.0% | 0.0% | 0% | 5 | 11% | 0% |
| 10 | Combined, mastery | 100.0% | 0.0% | 0.0% | 0% | 4 | 11% | 1% |
| 14 | Combat | 100.0% | 0.0% | 0.0% | 0% | 4 | 9% | 0% |
| 14 | Combined | 100.0% | 0.0% | 0.0% | 0% | 4 | 10% | 0% |
| 14 | Combined, mastery | 100.0% | 0.0% | 0.0% | 0% | 4 | 10% | 0% |
| 17 | Combat | 100.0% | 0.0% | 0.0% | 2% | 3 | 13% | 0% |
| 17 | Combined | 100.0% | 0.0% | 0.0% | 2% | 4 | 15% | 0% |
| 17 | Combined, mastery | 100.0% | 0.0% | 0.0% | 1% | 4 | 15% | 0% |
| 20 | Combat | 100.0% | 0.0% | 0.0% | 1% | 4 | 12% | 0% |
| 20 | Restoration | 100.0% | 0.0% | 0.2% | 8% | 5 | 16% | 100% |
| 20 | Restoration, mastery | 100.0% | 0.0% | 0.0% | 8% | 5 | 16% | 100% |
| 20 | Combined | 100.0% | 0.0% | 0.1% | 0% | 4 | 13% | 0% |
| 20 | Combined, mastery | 100.0% | 0.0% | 0.0% | 0% | 4 | 13% | 0% |
| 5–20, 3 heroes | Combined | 100.0% or more | 0.0% or less | 0.1% or less | 0%–7% | 4–5 | 12%–19% | 0%–0% |
| 5–20, 5 heroes | Combined | 100.0% or more | 0.0% or less | 0.0% or less | 0%–2% | 3–4 | 6%–9% | 0%–0% |

### The Forsaken Claus (M895)

Four heroes at intended levels; Combined at three and five heroes in the last rows.

| Level | Policy | Victory | Defeat | Death | Fights with a drop | Median rounds | Party HP lost | Won by restoration |
|---|---|---|---|---|---|---|---|---|
| 6 | Combat | 100.0% | 0.0% | 0.2% | 10% | 5 | 16% | 0% |
| 6 | Restoration | 100.0% | 0.0% | 0.4% | 7% | 5 | 12% | 100% |
| 6 | Restoration, mastery | 100.0% | 0.0% | 0.2% | 5% | 5 | 10% | 100% |
| 6 | Combined | 100.0% | 0.0% | 0.0% | 2% | 5 | 13% | 0% |
| 6 | Combined, mastery | 100.0% | 0.0% | 0.0% | 1% | 5 | 13% | 0% |
| 8 | Combat | 100.0% | 0.0% | 0.0% | 0% | 5 | 12% | 0% |
| 8 | Combined | 100.0% | 0.0% | 0.0% | 0% | 5 | 12% | 0% |
| 8 | Combined, mastery | 100.0% | 0.0% | 0.0% | 0% | 5 | 12% | 0% |
| 10 | Combat | 100.0% | 0.0% | 0.0% | 0% | 5 | 12% | 0% |
| 10 | Combined | 100.0% | 0.0% | 0.0% | 0% | 5 | 11% | 0% |
| 10 | Combined, mastery | 100.0% | 0.0% | 0.0% | 0% | 5 | 11% | 0% |
| 11 | Combat | 100.0% | 0.0% | 0.0% | 0% | 4 | 13% | 0% |
| 11 | Combined | 100.0% | 0.0% | 0.0% | 0% | 5 | 12% | 0% |
| 11 | Combined, mastery | 100.0% | 0.0% | 0.0% | 0% | 5 | 12% | 0% |
| 15 | Combat | 100.0% | 0.0% | 0.0% | 0% | 5 | 11% | 0% |
| 15 | Combined | 100.0% | 0.0% | 0.0% | 0% | 5 | 11% | 0% |
| 15 | Combined, mastery | 100.0% | 0.0% | 0.0% | 0% | 5 | 11% | 0% |
| 18 | Combat | 100.0% | 0.0% | 0.2% | 28% | 5 | 20% | 0% |
| 18 | Combined | 100.0% | 0.0% | 0.0% | 1% | 5 | 18% | 0% |
| 18 | Combined, mastery | 100.0% | 0.0% | 0.0% | 1% | 5 | 18% | 0% |
| 20 | Combat | 100.0% | 0.0% | 0.0% | 16% | 5 | 19% | 0% |
| 20 | Restoration | 100.0% | 0.0% | 0.0% | 3% | 5 | 12% | 100% |
| 20 | Restoration, mastery | 100.0% | 0.0% | 0.0% | 3% | 5 | 11% | 100% |
| 20 | Combined | 100.0% | 0.0% | 0.0% | 0% | 5 | 16% | 0% |
| 20 | Combined, mastery | 100.0% | 0.0% | 0.0% | 0% | 5 | 15% | 0% |
| 6–20, 3 heroes | Combined | 100.0% or more | 0.0% or less | 0.0% or less | 0%–2% | 5–5 | 14%–22% | 0%–0% |
| 6–20, 5 heroes | Combined | 100.0% or more | 0.0% or less | 0.0% or less | 0%–0% | 3–4 | 6%–11% | 0%–0% |

### Stress tests

Level 1 is below every preset's first meeting (first guardian 2, Morvanna 5, the Claus 6): off-progression stress tests, recorded for scaling completeness.

| Boss | Heroes | Policy | Victory | Defeat | Death |
|---|---|---|---|---|---|
| Vaeloria | 3 | Restoration | 99.6% | 0.4% | 8.2% |
| Vaeloria | 4 | Restoration | 99.9% | 0.1% | 5.2% |
| Ignarok | 3 | Restoration | 99.7% | 0.3% | 8.7% |
| Gildrath | 3 | Restoration | 99.5% | 0.5% | 5.0% |
| Gildrath | 4 | Restoration | 100.0% | 0.0% | 5.8% |
| Crysalith | 3 | Restoration | 98.2% | 1.8% | 10.6% |
| Crysalith | 3 | Combined | 99.5% | 0.5% | 2.6% |
| Crysalith | 4 | Restoration | 99.5% | 0.5% | 6.2% |
| Crysalith | 5 | Restoration | 99.9% | 0.1% | 5.8% |
| Morvanna | 3 | Combat | 99.1% | 0.9% | 2.4% |
| Morvanna | 3 | Restoration | 99.0% | 1.0% | 12.8% |
| Morvanna | 3 | Combined | 98.9% | 1.1% | 2.5% |
| Morvanna | 4 | Restoration | 100.0% | 0.0% | 9.9% |
| Morvanna | 5 | Restoration | 100.0% | 0.0% | 9.5% |
| Claus | 3 | Combat | 89.0% | 11.0% | 10.9% |
| Claus | 3 | Restoration | 95.9% | 4.1% | 14.2% |
| Claus | 3 | Combined | 98.7% | 1.3% | 5.8% |
| Claus | 4 | Combat | 95.3% | 4.7% | 23.9% |
| Claus | 4 | Restoration | 99.6% | 0.4% | 9.7% |
| Claus | 4 | Combined | 99.4% | 0.6% | 5.6% |
| Claus | 5 | Combat | 99.8% | 0.2% | 14.4% |
| Claus | 5 | Restoration | 100.0% | 0.0% | 7.4% |

Phase III starts (four heroes, Combined): every fight ends in 2 rounds with no defeat; the concentration finale is broken before it resolves in 58–95% of fights and hits at most 0.14 heroes per fight.

M752, the Claus at 17–20 focusing the lowest-AC hero (combat only):

| Level | Heroes | Victory | Death | Fights with a drop | Burst, 99th percentile |
|---|---|---|---|---|---|
| 17 | 3 | 100.0% | 0.6% | 43% | 91 |
| 17 | 4 | 100.0% | 0.0% | 2% | 77 |
| 17 | 5 | 100.0% | 0.0% | 1% | 78 |
| 18 | 3 | 100.0% | 0.2% | 48% | 89 |
| 18 | 4 | 100.0% | 0.0% | 1% | 80 |
| 18 | 5 | 100.0% | 0.0% | 0% | 79 |
| 19 | 3 | 100.0% | 0.0% | 40% | 88 |
| 19 | 4 | 100.0% | 0.1% | 11% | 79 |
| 19 | 5 | 100.0% | 0.0% | 2% | 77 |
| 20 | 3 | 100.0% | 0.2% | 26% | 88 |
| 20 | 4 | 100.0% | 0.0% | 8% | 79 |
| 20 | 5 | 100.0% | 0.0% | 2% | 78 |

### Summary

- At intended levels no boss defeats a fresh full party under any policy except 0.1–0.5% at level 2 under restoration only; hero deaths are at most 1.4% and usually none, fights last a median 3–6 rounds and cost 6–21% of party HP. F017 evidence, not a new finding; corrections wait for M896.
- Restoration works as a route on its own, and combined play wins by restoration in 0–58% of fights, falling with level as damage outpaces the fixed objective actions. Each route must stay a practical option; the comparison continues under F017.
- The Claus keeps real concentrated pressure at 17–20 (a drop in 26–48% of three-hero fights, burst up to 91); no damage increase. M752 stays open for the Earth suppression, critical-hit attribution, Earth and Fire together and partial-HP checks.
- Before Combat Validated status: real footprints, exact control effects, lane triggers, individual manuscript benefits, the Claus suppression and all six of his resolution routes (lethal, redemption, nonlethal containment, environmental containment, containment then redemption, retreat and re-entry with partial purification), persistence and rewards. Manual walkthroughs suffice where simulation adds little.

## Campaign attrition (M896, Calculated)

Status: Calculated, supplemental validation required (owner-approved planning recommendation 2026-12-12). One persistent party per campaign through a whole route: the five districts in order (Standard: the main fights; Completionist: every district fight), each guardian, the palace fights, Morvanna, a long rest, then the Forsaken Claus, at the M882 milestone levels with hit points, Hit Dice, spell slots and class resources carried between fights. Six presets × two routes × three to five heroes × two rest policies × 300 seeded campaigns: 21,600 campaigns, none unresolved. Combined policy at every guardian and boss. Rest policies: **generous**, a long rest after every guardian (a favorable-recovery comparison); **strict**, only a short rest after each guardian until the long rest before the Claus (a permitted voluntary choice, used as an attrition stress test). Neither is the campaign baseline; rules-aligned adaptive recovery (M900) is.

**Reading the figures.** This harness stops a campaign at the first hero death or total party defeat, so the share below is campaigns **completed with no hero death**. It is not a campaign failure rate: under the Rest, Death and Defeat rules a party can continue after a death, with a replacement hero at a sensible point, and only total party defeat ends a campaign. M900 separates the four outcomes. The F019 level 1 placement and rescue safeguards were not applied by this harness; M900 checks them.

Completed with no hero death, by preset start level (300 campaigns each):

| Route | Rests | Heroes | Preset 1 | Preset 3 | Preset 5 | Preset 6 | Preset 10 | Preset 13 |
|---|---|---|---|---|---|---|---|---|
| Standard | Generous | 3 | 95% | 99% | 100% | 100% | 100% | 100% |
| Standard | Generous | 4 | 100% | 99% | 100% | 100% | 100% | 100% |
| Standard | Generous | 5 | 100% | 100% | 100% | 100% | 100% | 100% |
| Standard | Strict | 3 | 82% | 72% | 88% | 92% | 87% | 88% |
| Standard | Strict | 4 | 99% | 96% | 99% | 100% | 100% | 99% |
| Standard | Strict | 5 | 98% | 97% | 99% | 100% | 99% | 98% |
| Completionist | Generous | 3 | 60% | 96% | 98% | 98% | 98% | 99% |
| Completionist | Generous | 4 | 94% | 99% | 100% | 100% | 100% | 100% |
| Completionist | Generous | 5 | 91% | 100% | 99% | 100% | 100% | 100% |
| Completionist | Strict | 3 | 19% | 24% | 38% | 34% | 24% | 12% |
| Completionist | Strict | 4 | 81% | 83% | 98% | 97% | 93% | 91% |
| Completionist | Strict | 5 | 60% | 87% | 97% | 97% | 90% | 81% |

Party state on reaching Morvanna (mean share of the party's hit point maximum and of its spell slots, range across presets):

| Route | Rests | 3 heroes, HP | 3 heroes, slots | 4–5 heroes, HP | 4–5 heroes, slots |
|---|---|---|---|---|---|
| Standard | Generous | 93–96% | 94–97% | 96–99% | 90–97% |
| Standard | Strict | 59–73% | 29–47% | 73–82% | 36–51% |
| Completionist | Generous | 93–95% | 94–97% | 97–99% | 85–97% |
| Completionist | Strict | 45–67% | 15–35% | 60–75% | 27–44% |

### Summary

- Persistent parties change the picture from the single-fight tests: cumulative depletion can make the campaign hard, above all for three heroes on the Completionist route with strict rests (12–38% complete with no death; deaths spread through Earth, Water, Gildrath and Crysalith). With generous rests every route and size reaches at least 96% from preset 3, and preset 1 is the weakest start (three heroes: 95% Standard, 60% Completionist, the deaths mostly in Spirit and at Astravex).
- Four and five heroes stay at 96–100% on the Standard route under both rest policies.
- F017 is revised: difficulty is uneven across party size, level, recovery and optional content, and single fights are often too light for a rested higher-level party. Global HP, AC, damage or creature-count increases are not justified; any later change is targeted (M897, after M900–M902).
- Three-hero parties are a supported baseline; required progression, restoration routes, recovery and counters must stay practical for them.
- Still required (M900): adaptive recovery under the rules (rest when depleted, legal retreat without resetting fights, one long rest per 24 hours of tracked time), the Focused, Standard and Completionist routes, confidence intervals, full checkpoints and the four outcomes; F019 regression. M901 closes the tactical abstractions and M902 the remaining M752 checks.

## Adaptive recovery (M900, Calculated)

Status: Calculated, supplemental validation required (owner-approved planning recommendation 2026-12-12). The rules-aligned recovery baseline asked for in M896; the rest thresholds and withdrawal trigger are harness policies, not campaign rules. One persistent party per campaign at the M882 milestone levels, combined policy at every guardian and boss, standard creature targeting (active threats first) and the rescue policy (stabilize with DC 10 Wisdom (Medicine), put out ember marks). Six presets × Focused, Standard and Completionist routes × three to five heroes × 300 seeded campaigns: 16,200 campaigns, none unresolved.

**Recovery under [[Rest, Death and Defeat]].** Time is tracked: each fight or room 1 hour, each guardian 1 hour, travel between districts 2 hours, a short rest 1 hour, a long rest 8 hours and at most one long rest per 24 hours. After a won fight the area is secure: a long rest if the party is below half its hit points or a third of its spell slots and 24 hours have passed, otherwise a short rest below 70% hit points; before a guardian or boss the thresholds are 75% hit points and 60% of slots for a long rest and 85% for a short rest. The party long-rests in the Sanctum before the final summoning, waiting out the 24 hours if needed.

**Retreat with persistence.** At the end of a round the party withdraws if half or more of it is down or its hit points are under 25% while the enemies keep more than 20% of theirs, unless every conscious hero is grappled or restrained. Each adjacent enemy gets its opportunity attack; downed heroes are carried out and stabilized between death saving throws. The party rests (waiting for the long rest if needed) and re-enters the same encounter: monster hit points, deaths, spent signatures, objectives and Legendary Resistance persist. After three withdrawals the party fights it out.

**Deaths and replacements.** A dead hero stays dead; a replacement of the same class joins at the party's level with fresh resources at the next district, the palace or the final summoning, never mid-encounter. Total party defeat is every hero down or dead at once (counted as defeat without resolving later death saves).

Outcomes (300 campaigns each; total party defeat was 0 in every group, Wilson 95% upper bound 1.3%):

| Route | Heroes | Preset 1 | Preset 3 | Preset 5 | Preset 6 | Preset 10 | Preset 13 |
|---|---|---|---|---|---|---|---|
| Focused | 3 | 99.7% (1 with a death) | 99.7% (1 with a death) | 100.0% | 100.0% | 100.0% | 100.0% |
| Focused | 4 | 99.3% (2 with a death) | 100.0% | 100.0% | 100.0% | 100.0% | 100.0% |
| Focused | 5 | 100.0% | 99.7% (1 with a death) | 99.7% (1 with a death) | 100.0% | 100.0% | 100.0% |
| Standard | 3 | 99.7% (1 with a death) | 98.0% (6 with a death) | 100.0% | 100.0% | 100.0% | 100.0% |
| Standard | 4 | 100.0% | 100.0% | 100.0% | 100.0% | 100.0% | 100.0% |
| Standard | 5 | 100.0% | 99.0% (3 with a death) | 99.7% (1 with a death) | 100.0% | 100.0% | 100.0% |
| Completionist | 3 | 99.0% (3 with a death) | 98.7% (4 with a death) | 100.0% | 99.7% (1 with a death) | 99.7% (1 with a death) | 100.0% |
| Completionist | 4 | 98.3% (5 with a death) | 99.7% (1 with a death) | 99.3% (2 with a death) | 100.0% | 100.0% | 100.0% |
| Completionist | 5 | 98.3% (5 with a death) | 99.7% (1 with a death) | 99.3% (2 with a death) | 100.0% | 99.7% (1 with a death) | 100.0% |

Cells: campaigns completed with no hero death; in brackets, campaigns completed after a death (one without a replacement, the rest with one).

| Measure | Focused | Standard | Completionist |
|---|---|---|---|
| Elapsed time, hours | 26–36 | 51–66 | 76–84 |
| Short rests | 1.4–2.8 | 1.4–5.8 | 3.1–8.5 |
| Long rests | 1.0–1.5 | 2.2–3.0 | 3.0–3.7 |
| Hours waited for a long rest | 0.1–5.4 | 1.9–10.1 | 3.2–9.3 |
| Campaigns with a withdrawal | 0% | 0.0–0.7% | 0.0–4.0% |
| Mean rounds per fight | 3.3–5.0 | 2.3–4.0 | 2.4–3.8 |
| Guardian and boss wins by restoration | 0.00–0.65 | 0.00–0.72 | 0.00–0.76 |

Party state at the checkpoints (group means, range across presets and party sizes; lowest single campaign in brackets):

| Checkpoint | Route | Hit points | Hit Dice | Class resources | 1st-level slots |
|---|---|---|---|---|---|
| Before Astravex | Focused | 100–100% (100%) | 100–100% | 100–100% | 100–100% |
| Before Astravex | Standard | 92–100% (80%) | 84–100% | 58–100% | 74–100% |
| Before Astravex | Completionist | 90–100% (75%) | 73–100% | 66–100% | 78–100% |
| Before Crysalith | Focused | 88–92% (76%) | 73–94% | 76–96% | 61–98% |
| Before Crysalith | Standard | 88–98% (53%) | 66–96% | 70–100% | 68–100% |
| Before Crysalith | Completionist | 87–97% (55%) | 63–90% | 88–99% | 63–100% |
| Before Morvanna | Focused | 88–92% (62%) | 69–89% | 82–95% | 61–98% |
| Before Morvanna | Standard | 89–95% (67%) | 71–97% | 72–94% | 62–100% |
| Before Morvanna | Completionist | 87–96% (69%) | 67–89% | 79–91% | 72–100% |
| Before Claus | Focused | 100–100% (100%) | 93–100% | 100–100% | 100–100% |
| Before Claus | Standard | 100–100% (100%) | 90–100% | 100–100% | 100–100% |
| Before Claus | Completionist | 100–100% (100%) | 86–99% | 100–100% | 100–100% |

### Summary

- Under the recovery rules the campaign is survivable for every preset, route and party size: no total party defeat in 16,200 campaigns, and 98.0–100% complete with no hero death. 43 campaigns lost a hero (47 deaths: 36 failed death saving throws, 9 hits at 0 hit points, 2 ember marks at 0; none at level 1, no massive-damage death); 42 continued with a replacement and finished.
- Parties meet every guardian and boss close to full strength (80–100% of hit points at initiative); withdrawals are rare (34 in all, at most 4% of campaigns in a group) and the 5 boss re-entries all succeeded.
- Read with M896: the hard cases there came from declining to rest. Under rules-aligned recovery the pressure that remains is per-fight, not cumulative, which supports F017's revised scope.
- F019 regression: with placement as written (no level 1 party meets a combined high-threat fight, the Hall of Sacred Relics or the Restricted Archives; the first milestone comes before the first guardian), rescue and active-threat targeting, there were no level 1 deaths.
- Not modeled by this harness: relic charges, manuscript benefits and individual manuscript use, later death saving throws when the whole party is down at once (no such case occurred), and rooms that aren't safe to rest in; the three-withdrawal cap is a simulation limit only. M903 covers them.

## The Claus burst checks (M902, Calculated)

Status: Calculated, development-only; accepted and M752 closed with no change (owner-approved planning recommendation 2026-12-12). No mechanical changes. The Forsaken Claus fights 3, 4 and 5 heroes at levels 5, 11, 17, 18, 19 and 20, focusing the lowest-AC hero, combat only, 1,000 seeded fights per row (90 rows, 90,000 fights). Each row records defeat, any hero death, any hero dropped to 0 HP, the 99th-percentile and largest single-round damage one hero took from monsters, and how much of the worst 1% of rounds came from critical hits. Variants: baseline; Earth suppressed (Earth-empowered Chain Strike off, AC −1 and force resistance off until the end of his first turn); Earth purified; Earth and Fire purified; heroes entering at half HP.

Three heroes, by level (defeat / any death / any drop / 99th-percentile burst / largest burst):

| Variant | L5 | L11 | L17 | L18 | L19 | L20 |
|---|---|---|---|---|---|---|
| Baseline | 0.0% / 0.6% / 30% / 34 / 42 | 0.0% / 0.0% / 2% / 46 / 57 | 0.0% / 0.6% / 45% / 89 / 125 | 0.0% / 0.4% / 48% / 89 / 107 | 0.0% / 0.3% / 43% / 89 / 118 | 0.0% / 0.0% / 24% / 88 / 98 |
| Earth suppressed (first turn) | 0.0% / 0.6% / 30% / 31 / 42 | 0.0% / 0.0% / 2% / 44 / 57 | 0.0% / 0.3% / 45% / 88 / 125 | 0.0% / 0.1% / 48% / 88 / 107 | 0.0% / 0.2% / 42% / 88 / 97 | 0.0% / 0.0% / 24% / 87 / 97 |
| Earth purified | 0.0% / 0.0% / 5% / 26 / 30 | 0.0% / 0.0% / 0% / 36 / 46 | 0.0% / 0.0% / 0% / 60 / 71 | 0.0% / 0.0% / 0% / 61 / 68 | 0.0% / 0.0% / 0% / 61 / 81 | 0.0% / 0.0% / 0% / 60 / 98 |
| Earth and Fire purified | 0.0% / 0.0% / 2% / 25 / 34 | 0.0% / 0.0% / 0% / 33 / 40 | 0.0% / 0.0% / 0% / 56 / 63 | 0.0% / 0.0% / 0% / 56 / 63 | 0.0% / 0.0% / 0% / 58 / 72 | 0.0% / 0.0% / 0% / 57 / 72 |
| Heroes at half HP | 0.0% / 0.7% / 64% / 30 / 42 | 0.0% / 0.3% / 26% / 44 / 54 | 0.0% / 1.4% / 91% / 86 / 128 | 0.1% / 1.3% / 92% / 89 / 128 | 0.0% / 0.7% / 90% / 84 / 108 | 0.0% / 0.9% / 80% / 90 / 108 |

Chance any hero drops to 0 HP, baseline, at levels 17–20 (three / four / five heroes):

| Level | 3 heroes | 4 heroes | 5 heroes |
|---|---|---|---|
| 17 | 45% | 2% | 1% |
| 18 | 48% | 2% | 1% |
| 19 | 43% | 12% | 2% |
| 20 | 24% | 8% | 1% |

Summary:

- No party defeat in any baseline, suppressed or purified row (0 of 72,000 fights). With heroes at half HP, 3 defeats in 18,000 fights (two in four-hero fights at level 5, one in a three-hero fight at level 18; worst row 0.2%).
- No massive-damage deaths in any row. Hero deaths are rare: at most 0.6% of fights at full HP and 2.7% at half HP (four heroes, level 5).
- The single-round burst on one hero tops out at a 99th percentile of 89 and a maximum of 125 at full HP (three heroes, level 17). Purifying Earth cuts the 99th percentile at 17–20 from 77–89 to 48–61 and removes almost every drop; Earth and Fire together cut it to 50–58.
- Critical hits are 8–20% of all monster damage, but they are in almost every one of the worst 1% of rounds (40–100% of those rounds include a crit, and crits supply 16–77% of their damage). The worst bursts are crit-driven, not a flat damage excess.
- Earth suppression changes little, because it lasts only until the end of his first turn: the 99th percentile drops by at most 5 points.
- Pressure concentrates on three-hero parties at 17–19 (a drop in 43–48% of fights) and falls to 1–12% with four heroes and 1–2% with five.
- Conclusion: the revised Earth-empowered Chain Strike keeps real pressure on a vulnerable hero without lethal spikes at full HP; entering the fight at half HP is the real risk (a drop in up to 92% of three-hero fights). Recommendation for M752: no change; the DM Guide's advice to rest before the Claus covers it. The decision goes to the planning discussion.

## Recovery sensitivity (M903, Calculated)

Status: Calculated, supplemental validation, development-only (owner-approved planning recommendation 2026-12-12). No mechanical changes. The M900 adaptive-recovery campaign rerun with different recovery policies, 300 seeded campaigns per row, 36 rows (10,800 campaigns): starting levels 1 (Beginner), 6 (complete boss package) and 13 (Epic); Standard and Completionist routes; three and five heroes.

- Cautious: long rest when HP < 65% or spell slots < 50% (90% / 75% before a boss), short rest below 80% (90%), withdraw when a third of the party is down or HP < 40%.
- Resource-conserving: long rest when HP < 35% or slots < 20% (60% / 40% before a boss), short rest below 55% (70%), withdraw only when two thirds are down or HP < 12%.
- Unsafe rooms: the M900 policy, but half of all between-fight rests first need a one-hour walk back to a verified safe place.

| Policy | Start | Route | Heroes | No hero death | Completed after a replacement | Total party defeat (95% CI) | All heroes down, one still alive |
|---|---|---|---|---|---|---|---|
| Cautious | 1 | Standard | 3 | 299 | 0 | 0 (0.0%–1.3%) | 0 |
| Resource-conserving | 1 | Standard | 3 | 291 | 6 | 2 (0.2%–2.4%) | 1 |
| Cautious | 1 | Standard | 5 | 300 | 0 | 0 (0.0%–1.3%) | 0 |
| Resource-conserving | 1 | Standard | 5 | 298 | 2 | 0 (0.0%–1.3%) | 0 |
| Cautious | 1 | Completionist | 3 | 300 | 0 | 0 (0.0%–1.3%) | 0 |
| Resource-conserving | 1 | Completionist | 3 | 263 | 13 | 24 (5.4%–11.6%) | 12 |
| Cautious | 1 | Completionist | 5 | 296 | 4 | 0 (0.0%–1.3%) | 0 |
| Resource-conserving | 1 | Completionist | 5 | 292 | 8 | 0 (0.0%–1.3%) | 0 |
| Cautious | 6 | Standard | 3 | 300 | 0 | 0 (0.0%–1.3%) | 0 |
| Resource-conserving | 6 | Standard | 3 | 300 | 0 | 0 (0.0%–1.3%) | 0 |
| Cautious | 6 | Standard | 5 | 300 | 0 | 0 (0.0%–1.3%) | 0 |
| Resource-conserving | 6 | Standard | 5 | 299 | 1 | 0 (0.0%–1.3%) | 0 |
| Cautious | 6 | Completionist | 3 | 300 | 0 | 0 (0.0%–1.3%) | 0 |
| Resource-conserving | 6 | Completionist | 3 | 292 | 8 | 0 (0.0%–1.3%) | 0 |
| Cautious | 6 | Completionist | 5 | 300 | 0 | 0 (0.0%–1.3%) | 0 |
| Resource-conserving | 6 | Completionist | 5 | 296 | 4 | 0 (0.0%–1.3%) | 0 |
| Cautious | 13 | Standard | 3 | 300 | 0 | 0 (0.0%–1.3%) | 0 |
| Resource-conserving | 13 | Standard | 3 | 300 | 0 | 0 (0.0%–1.3%) | 0 |
| Cautious | 13 | Standard | 5 | 299 | 1 | 0 (0.0%–1.3%) | 0 |
| Resource-conserving | 13 | Standard | 5 | 299 | 1 | 0 (0.0%–1.3%) | 0 |
| Cautious | 13 | Completionist | 3 | 300 | 0 | 0 (0.0%–1.3%) | 0 |
| Resource-conserving | 13 | Completionist | 3 | 298 | 2 | 0 (0.0%–1.3%) | 0 |
| Cautious | 13 | Completionist | 5 | 300 | 0 | 0 (0.0%–1.3%) | 0 |
| Resource-conserving | 13 | Completionist | 5 | 296 | 4 | 0 (0.0%–1.3%) | 0 |
| Unsafe rooms (half of rests need a 1 h walk back) | 1 | Standard | 3 | 299 | 0 | 0 (0.0%–1.3%) | 0 |
| Unsafe rooms (half of rests need a 1 h walk back) | 1 | Standard | 5 | 300 | 0 | 0 (0.0%–1.3%) | 0 |
| Unsafe rooms (half of rests need a 1 h walk back) | 1 | Completionist | 3 | 295 | 5 | 0 (0.0%–1.3%) | 0 |
| Unsafe rooms (half of rests need a 1 h walk back) | 1 | Completionist | 5 | 296 | 4 | 0 (0.0%–1.3%) | 0 |
| Unsafe rooms (half of rests need a 1 h walk back) | 6 | Standard | 3 | 300 | 0 | 0 (0.0%–1.3%) | 0 |
| Unsafe rooms (half of rests need a 1 h walk back) | 6 | Standard | 5 | 300 | 0 | 0 (0.0%–1.3%) | 0 |
| Unsafe rooms (half of rests need a 1 h walk back) | 6 | Completionist | 3 | 300 | 0 | 0 (0.0%–1.3%) | 0 |
| Unsafe rooms (half of rests need a 1 h walk back) | 6 | Completionist | 5 | 300 | 0 | 0 (0.0%–1.3%) | 0 |
| Unsafe rooms (half of rests need a 1 h walk back) | 13 | Standard | 3 | 300 | 0 | 0 (0.0%–1.3%) | 0 |
| Unsafe rooms (half of rests need a 1 h walk back) | 13 | Standard | 5 | 300 | 0 | 0 (0.0%–1.3%) | 0 |
| Unsafe rooms (half of rests need a 1 h walk back) | 13 | Completionist | 3 | 300 | 0 | 0 (0.0%–1.3%) | 0 |
| Unsafe rooms (half of rests need a 1 h walk back) | 13 | Completionist | 5 | 300 | 0 | 0 (0.0%–1.3%) | 0 |

Summary:

- 26 total party defeats in 10,800 campaigns, all in the resource-conserving policy at starting level 1: 24 of 300 (8.0%) for three heroes on the Completionist route and 2 of 300 for three heroes on Standard. Every cautious and unsafe-rooms row had none.
- Half of the resource-conserving level 1 defeats (12 of 24) were fights where every hero was down but one was still making death saves, so the party lost on death saves rather than on damage alone.
- From starting level 6 up, no policy produced a total party defeat; the resource-conserving policy only adds replacements (0–8 per 300).
- Walking back to a safe place (about 2,700 walks per 300 Standard campaigns and 4,500 per 300 Completionist) changed nothing measurable: the time cost fits inside the one-long-rest-per-24-hours rule.
- Conclusion: the recovery rules are robust for sensible play. The real risk is a small party at level 1 that pushes on at low HP through the Completionist route; the DM Guide's level 1 advice (rest early, take short rests, withdraw when half the party is down) covers it. No mechanical change is recommended.
- Decision (owner-approved planning recommendation 2026-12-12): accepted as Calculated and closed with no mechanical change. The DM Guide's level 1 advice gains one precautionary sentence for three heroes starting at level 1 on the Completionist route (rest before overall party hit points fall below about half; withdraw when one hero falls unconscious); it is a precaution, not an independently validated threshold. The simulation limits above stay documented.
- Not modeled here (M901 or later): relic charges, individual manuscript benefits, carrying a downed hero during a withdrawal beyond the M900 stabilization rule, and the three-withdrawal cap, which stays a documented simulation limit.
