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

## Rules coverage (M901b, Calculated)

Status: Rules walkthrough, findings only, no mechanical change (owner-approved planning recommendation 2026-12-12)

Six areas walked from trigger to record against the current notes. Each row names the governing rule as [[Note]] › heading. Finding codes: **OK** (covered and consistent), **Gap** (no rule or no record field), **Contradiction** (two current notes disagree), **Ambiguous** (the trigger or outcome can be read two ways), **Abstraction** (left to DM judgment or simplified in validation). Nothing here changes a rule; every correction below is a suggestion for later decision.

### 1. Manuscript benefits (30 books)

| Step | Trigger | Governing rule ([[Note]] › heading) | Record kept | Finding |
|---|---|---|---|---|
| M1 Discover a book | A hero completes a 30-minute search block in the Library | [[Library Discovery Roll]] › The roll; › Searching; › Finding books in other rooms | Stage I on [[Knowledge Progression Record]] | OK. One d20 + d10 roll per hero per block, no skill. |
| M2 Restricted and plot-critical books | A roll names results 1, 2, 28–30, or a book the ending needs | [[Library Discovery Roll]] › Restricted Archives access; › Plot-critical protection | Catalog reference; located-but-inaccessible note | OK. The entrance ward has a guaranteed route, and plot books never depend on luck. |
| M3 Duplicates and catalog references | A roll repeats a found book, or an Archives event awards a reference | [[Library Discovery Roll]] › Duplicates; [[Archives of Eternal Winter - Area Events]] | Party catalog-reference count | Gap. No record template or session checklist has an explicit field for the party's running count of catalog references (three are needed for a targeted search). |
| M4 Stage II, read | 30 minutes reading, translation or instruction | [[Ancient Knowledge Progression]] › Five stages | Stage column | OK. |
| M5 Stage III, understand | 30 minutes of study plus the feat's comprehension check, or the no-roll alternative route | [[Ancient Knowledge Progression]] › Study and checks; each feat note's Stage III row | "Study blocks / check" column | Ambiguous. 22 feats grant "proficiency in the skill used", but only one says which skill applies when the stage succeeds through the no-roll route. |
| M6 Stage IV, practice | A meaningful scene or supervised exercise | [[Ancient Knowledge Progression]] › Five stages; feat Stage IV rows | "Practice and mastery evidence" | OK. Failed demonstrations can be retried in a new scene. |
| M7 Stage V, mastery feat | Mastery demonstration plus 30 minutes of reflection | [[Manuscript Mastery]] (index of 30); each feat note › Feat benefits | "Reward IDs and uses" | OK. All 30 books map to one feat each, and each is awarded once. |
| M8 Shared caps | An ability increase or skill proficiency would pass +4 combined, a score of 20, or two skills | [[Knowledge Rewards and Balancing]] › Permanent rewards (shared fallback, MG26) | Header fields on [[Knowledge Progression Record]] | Contradiction. The record says to keep "earned/applied" increases and "unused ability score entitlements", but the rules say nothing over the caps is banked. The record also has no field for the single shared fallback use. |
| M9 Preparation | End of a long rest | [[Knowledge Rewards and Balancing]] › Prepared knowledge | "Prepared?" column; prepared-manuscripts header | OK. Two prepared at levels 1–8, three at 9–16 and four at 17–20, matching [[Consistency Audit]] › Relics, knowledge and NPCs. |
| M10 Knowledge spells | A hero casts a manuscript spell | [[Universal Knowledge Spellcasting]] › Casting | Shared uses remaining / proficiency bonus; per-spell uses | OK. One casting ability per hero, a shared budget equal to the proficiency bonus, and level gates. |
| M11 Study during rests | A hero wants to read or study during a short or long rest | [[Rest, Death and Defeat]] › Rest (reading during a rest); [[Ancient Knowledge Progression]] › Study and checks | "Last long rest" | Ambiguous. Ordinary reading counts as light activity, but the notes don't say whether a Stage III study block or a Stage IV exercise can share time with a rest. |
| M12 Knowledge survives loss | A book is lost, a hero dies, or the relics transform | [[Ancient Knowledge Progression]] › Rewards and preparation; [[Final Chapters - DM Procedure]] › Relics through the transformation; [[Rest, Death and Defeat]] › Character death | Record kept even when unprepared or the book is lost | OK. |
| M13 Catalog status | The DM checks whether manuscript texts exist | [[Library Catalog]] (header versus "Development status"); [[DM Guide]] › 11 — Knowledge, Clues and Handouts | None | Contradiction. The catalog header lists all 30 full texts as established, but its closing status line says the full manuscripts have not been created. |
| M14 Knowledge used in the finale | A hero with Stage III of the matching relic manuscript makes the first attempt at a pentacle point | [[The Forsaken Claus - Stat Block]] › The Pentacle of Corruption (Knowledge) | [[Final Encounter and Recovery - Area Events]] AE-09-03 record | Gap. The advantage applies once per point per hero, but the encounter record has no field for which hero has used it at which point. |

### 2. The Forsaken Claus routes

The notes name three endings: **A, The Last Gift** (kill), **B, The Christmas Restored** (cleanse) and **C, The Winter Yet to Come** (contain, then banish). They also list six resolution events in [[Final Chapters - DM Procedure]] › Chapter VII (resolution priority) and in the AE-09-05 table in [[Final Encounter and Recovery - Area Events]]: lethal defeat, nonlethal defeat, purification loss to 0 before the fifth point, fifth point purified, both redemption actions, and environmental containment. Rows C2–C7 walk those six events.

| Step | Trigger | Governing rule ([[Note]] › heading) | Record kept | Finding |
|---|---|---|---|---|
| C1 Start and lock | Initiative after the Awakening | [[Final Chapters - DM Procedure]] › Preparing for the Rite (scaling); › Chapter VII | Readiness ledger; FINAL_ENCOUNTER_ACTIVE | OK. Scale locks at initiative, starting from 0/5 purified and 0/5 suppressions used. |
| C2 Lethal defeat (A, The Last Gift) | Lethal damage takes him to 0 HP | [[Final Chapters - DM Procedure]] › A, The Last Gift; [[The Forsaken Claus - Stat Block]] › Victory and endings; AE-09-05 | SANTA_KILLED | OK. |
| C3 Nonlethal defeat | An eligible melee attack takes him to 0 HP and the attacker chooses to knock him out | [[The Forsaken Claus - Stat Block]] › Victory and endings (C); AE-09-05 | SANTA_CONTAINED | Gap. One label covers both containment types, which have different states (unconscious and stable, or suspended inside the pentacle). |
| C4 Purification loss to 0 before the fifth point | A purification's HP loss takes him to 0 | [[Final Chapters - DM Procedure]] › Chapter VII (resolution priority); [[The Forsaken Claus - Stat Block]] › The Pentacle of Corruption (purification and 0 HP); AE-09-05 table | No named state | Ambiguous. The procedure calls this containment, the stat block calls it "defeated and held", and the AE table says "held by the network". None says which state to record or whether the banishment path opens. |
| C5 Fifth point purified | The fifth purification completes | [[The Forsaken Claus - Stat Block]] › The Pentacle of Corruption (Restore Nicholas); AE-09-05 | No named state | Gap. Suspended redemption persists through retreat (stat block › Retreat and persistence), but [[Final Chapters - DM Procedure]] › Campaign state has no label for it. |
| C6 Cleanse (B, The Christmas Restored) | Both redemption actions are done, in either order | [[Final Chapters - DM Procedure]] › B, The Christmas Restored; AE-09-05 | SANTA_CLEANSED plus both contributions | OK. |
| C7 Environmental containment | HP at or below the Phase III threshold, at least three points purified, the rest suppressed or purified, then one action at the central control | [[The Forsaken Claus - Stat Block]] › Victory and endings (C); AE-09-05 | SANTA_CONTAINED | OK. The trigger is fully specified; the shared label is covered under C3. |
| C8 Kill aftermath | SANTA_KILLED with unpurified weapons | [[Final Chapters - DM Procedure]] › A, The Last Gift (aftermath: restore or neutralize); › Relic custody (sealing a neutralized vessel is possible after a kill); › Chapter VIII Stage II (kill: purify only); AE-09-07 | Each connection; vessel custody | Ambiguous. The aftermath and the custody table allow neutralizing or sealing after a kill, but Stage II gives the kill route only the purification procedure. |
| C9 After containment | The party chooses to finish purification, prepare banishment, do nothing, or kill | [[Final Chapters - DM Procedure]] › C, The Winter Yet to Come; AE-09-10 ("containment alone doesn't complete the campaign") | None for "do nothing" | Ambiguous. The return ritual and AE-01-12 need "Santa's fate settled", but no note defines which states count as settled. |
| C10 Killing a contained Nicholas | The party attacks him after containment | [[Final Chapters - DM Procedure]] › C, The Winter Yet to Come ("if legally resolved"); [[The Forsaken Claus - Stat Block]] › Victory and endings (C) | SANTA_KILLED | Ambiguous. No note says how attacks and damage apply to a suspended, or unconscious and stable, contained Nicholas. |
| C11 Banishment | Containment holds, the village is free and the party authorizes the ritual | [[Final Chapters - DM Procedure]] › C, The Winter Yet to Come (requirements, procedure); AE-09-10 | SANTA_BANISHED | Abstraction. "A suitable destination identified" is required, but nothing says how it is identified (research, a check or narration). |
| C12 Binding release | Nicholas killed, cleansed or validly contained | [[Final Chapters - DM Procedure]] › Chapter VIII (Stages I–V); [[DM Guide]] › 16 — Readiness and Outstanding Development | CONNECTIONS_IDENTIFIED through VILLAGE_FREE | Contradiction. The DM Guide still lists the binding's release condition and the Crown's position as open decisions, but both are established (stat block › Roster and sources, precedence). |

### 3. Relic custody

| Step | Trigger | Governing rule ([[Note]] › heading) | Record kept | Finding |
|---|---|---|---|---|
| R1 Recovery | A guardian is resolved | Each relic note › Relic advancement (I, Discovered); district Area Events (for example AE-07-14 in [[Starlit Reindeer Barn - Area Events]]) | Relic ID, bearer, four charges, Discovered | Ambiguous. Four relic notes say "after defeating" the guardian, while the Area Events and [[Campaign Chapters]] (ADV17) accept any valid victory, including restoration. |
| R2 Relic stages | Manuscript Stage III, IV or V, plus a demonstration while holding the relic | [[Relic Knowledge and Mastery]] › Shared sacred relic rules | None per hero | Gap. Relic stages are tracked per character, but no record template, readiness ledger or persistent-records list has a field for them. |
| R3 Superseded relic notes | The DM consults an older note | [[Relic mastery]]; [[Relic Knowledge System]]; [[Relic Knowledge and Mastery]] › Virtue mastery | None | Contradiction. Two notes still call the stages and powers proposed, with charges "pending". The Virtue mastery table unlocks Identified "through research", while the shared rules need manuscript Stage III. |
| R4 Charges in normal play | A power is used or a long rest ends | [[Relic Knowledge and Mastery]] › Shared sacred relic rules; each relic note (charges) | Charges and cooldowns per relic | OK. Four charges owned by the object, one refresh per long-rest cycle, no refill when the bearer changes. |
| R5 Placement in the Rite | The relics are placed on their points | [[Final Chapters - DM Procedure]] › Chapter VI (no cost; stopping) | Ritual-positioned; readiness ledger | OK. |
| R6 Charges through transformation | The relics are positioned, corrupted or secured across rests | [[Consistency Audit]] › Relics, knowledge and NPCs (charges frozen while unavailable, M778); [[Final Chapters - DM Procedure]] › Relics through the transformation | Charges per relic | Gap. The freeze is recorded only in the audit, not in the shared relic rules or the procedure, and neither says whether once-per-long-rest power limits also freeze. |
| R7 Purification | A pentacle point is purified | [[The Forsaken Claus - Stat Block]] › The Pentacle of Corruption (relic custody) | Purified-secured | OK. Same identity and charges, and no activation during the fight. |
| R8 Suppression | A suppress action at a point | [[The Forsaken Claus - Stat Block]] › The Pentacle of Corruption (suppress) | Corrupted-suppressed; used suppressions | OK. A suppression never counts as purification or toward custody. |
| R9 After the fight, before custody | The encounter resolves; Chapter VIII begins | [[The Forsaken Claus - Stat Block]] › The Pentacle of Corruption ("secured until the encounter is resolved"); [[Final Chapters - DM Procedure]] › Relic custody | Restored | Gap. No note says who holds a restored relic between the end of the fight and the custody decision, or whether heroes may use it or recharge it then. |
| R10 Neutralizing in Stage II | A connection still has a corrupted weapon | [[Final Chapters - DM Procedure]] › Chapter VIII Stage II; AE-09-07 | Each connection; sealed-vessel custody | OK for cleanse and contain. The kill-route split is covered under C8. |
| R11 Final custody | VILLAGE_FREE is set | [[Final Chapters - DM Procedure]] › Relic custody; AE-09-10 | Relic state list | Gap. The procedure's list of relic states has no value for the default outcome, village custody (AE-09-10 names it), so the default can't be recorded as a state. |
| R12 Entrusting a relic | The story offers a relic to a hero | [[Final Chapters - DM Procedure]] › Relic custody (entrusting) | Entrusted | Abstraction. One condition, that the village foundation is shown stable without the relic, has no test or procedure. |
| R13 Bearer dies | The hero carrying a relic dies | [[Rest, Death and Defeat]] › Character death | Relic location and custody | OK. The relic stays recoverable, and its knowledge stays with the dead hero. |

### 4. Retreat

| Step | Trigger | Governing rule ([[Note]] › heading) | Record kept | Finding |
|---|---|---|---|---|
| T1 Decide to withdraw | The party chooses to leave an unresolved encounter | [[Rest, Death and Defeat]] › Retreat and persistence; [[Chapters II-VIII - DM Outline]] › Retreat, death and defeat (ADV33, ADV36) | Encounter record | OK. Retreat must be physically possible: not while trapped in melee. |
| T2 Opportunity attacks | A hero leaves an enemy's reach | [[Rest, Death and Defeat]] › Retreat and persistence; [[The Forsaken Claus - Stat Block]] › Basic attacks (one Chain Strike, 10-ft. reach) | None needed | OK. Ordinary rules, with each creature's opportunity attack named on its card. |
| T3 Guardian and boss pursuit | The party leaves a guardian or boss arena | [[Celestial Vault]] › Retreat; the Retreat and persistence sections of [[Vaeloria, the Silent Song]], [[Ignarok, the Black Hearth]], [[Gildrath, the Hoarder]], [[Crysalith, the Heartless]], [[Morvanna - Stat Block]] and [[The Forsaken Claus - Stat Block]] | Encounter record | OK. All seven are bound to their arenas and never pursue, and each arena keeps a retreat route that can't be sealed. |
| T4 Regular creature pursuit | The party withdraws from regular creatures | [[Rest, Death and Defeat]] › Retreat and persistence | None | Gap. No general rule says whether regular creatures follow a withdrawing party or how far. Only special powers such as the [[Ice Revenant]]'s pursuit are defined. |
| T5 Carry downed heroes | A hero at 0 HP must be moved out | No campaign rule; [[Combat Validation Record]] › Adaptive recovery (M900); › Recovery sensitivity (M903) | None | Gap. Validation assumed downed heroes are carried out, but no note sets the movement cost or the action needed to carry or drag one. |
| T6 Reach a safe place | The party looks for somewhere to rest | [[Rest, Death and Defeat]] › Rest (where); [[Chapters II-VIII - DM Outline]] › Recovery checkpoints (ADV32) | In-game time; rest eligibility | Abstraction. Safety rests on the DM judging whether a credible immediate threat remains, with no stated test. |
| T7 Rest eligibility | A short or long rest is started | [[Rest, Death and Defeat]] › Rest (durations, recovery) | Last long rest | OK. One long rest per 24 hours, ordinary interruption rules, and relic charges only by their own rules. |
| T8 Persistence | The party later returns to the encounter | [[Rest, Death and Defeat]] › Retreat and persistence; each boss's Retreat and persistence section; AE-09-05 (retreat) | Locked scale, HP, objectives, spent powers | OK. Nothing resets, and the party earns no milestone for a retreat. |
| T9 Rules cross-references | A boss note sends the DM to the campaign rest and defeat policy | [[The Forsaken Claus - Stat Block]] › Retreat and persistence; [[Morvanna - Stat Block]] › Retreat and persistence; [[Celestial Vault]] › Retreat | None | Contradiction. All three still describe the campaign rest or total-defeat rules as "once set", "still pending" or "still to write", although [[Rest, Death and Defeat]] is established. |

### 5. Defeat

| Step | Trigger | Governing rule ([[Note]] › heading) | Record kept | Finding |
|---|---|---|---|---|
| D1 0 HP and death saves | A hero drops to 0 HP | [[Rest, Death and Defeat]] › Character death; [[Bearer of the First Light]] › Feat benefits; [[Final Chapters - DM Procedure]] › Eldrivar and Solstice in the finale | Party health and status | OK. Ordinary 2014 rules apply. Campaign effects that save a life are bounded, and Eldrivar makes his own death saves on initiative 10. |
| D2 A hero dies | A hero fails three death saves or dies outright | [[Rest, Death and Defeat]] › Character death | Knowledge record kept; relic custody | OK. |
| D3 Replacement hero | The party survives, but a hero is permanently dead | [[Rest, Death and Defeat]] › Character death (replacement heroes); [[Campaign Chapters]] › Default party and advancement (ADV20) | Party identities and levels | OK. Joins at the agreed level without the dead hero's manuscripts, at a calm moment. |
| D4 Replacement under the XP option | The table uses XP and a replacement joins | [[Campaign Encounter and Advancement Budget]] › Advancement (XP option, step 3) | Hero XP | Ambiguous. The XP option defers to the replacement rule, which sets only a level, not a starting XP total. |
| D5 Declare total defeat | No participating hero can act | [[Rest, Death and Defeat]] › Total party defeat | Encounter and party records | OK. Real death saves are resolved first, and all four party states are distinguished. |
| D6 Everyone stable at 0 HP | The whole party is down but stable | [[Rest, Death and Defeat]] › Total party defeat; [[The Forsaken Claus - Stat Block]] › Tactics | None | Abstraction. The outcome is left to "circumstances". Districts get "what the creature would actually do", but bound guardians and the Claus have only tactical guidelines. |
| D7 Story consequences | Total defeat in a district, against Morvanna or against the Claus | [[Rest, Death and Defeat]] › Total party defeat (three bullets) | World state | OK. Encounters stay unresolved, and progress and relic states persist. |
| D8 Table decision | After a terminal defeat | [[Rest, Death and Defeat]] › Total party defeat; [[Chapters II-VIII - DM Outline]] › Retreat, death and defeat | Campaign decision | OK. The table ends the campaign, continues with new heroes, or replays a checkpoint. |
| D9 New party in a locked encounter | New heroes of a different level or size enter an unresolved encounter | [[Rest, Death and Defeat]] › Total party defeat (new party); [[Consistency Audit]] › Scaling (M760–M762) and F013; [[Final Chapters - DM Procedure]] › Next: the consistency audit (still open) | Locked encounter record | Contradiction. The audit decided that the original lock and current HP stand. [[Rest, Death and Defeat]] still calls this a pending audit decision, and the procedure still lists party-size rebasing as open. |
| D10 Checkpoint replay | The table agrees to roll back | [[Rest, Death and Defeat]] › Total party defeat (checkpoint replay); [[DM Guide]] › 14 — VTT Administration and Session Records | Session snapshot | OK. |

### 6. Rewards

| Step | Trigger | Governing rule ([[Note]] › heading) | Record kept | Finding |
|---|---|---|---|---|
| W1 Milestone schedule | Any accomplishment | [[Campaign Chapters]] › Default party and advancement; [[Consistency Audit]] › Advancement; [[Final Chapters - DM Procedure]] › Conclusion and rewards; › Next: the consistency audit | Milestones awarded | Contradiction. The procedure says the level schedule still waits for the audit and lists it as open, but the schedule is adopted (ADV15–ADV20). The procedure's milestone list also doesn't mark which entries grant a level. |
| W2 Award timing | An accomplishment completes and the party reaches a calm pause | [[Campaign Chapters]] › Default party and advancement (when to award, ADV17) | Milestone ledger | OK. Covers a pending relic, a pending ashes milestone, environmental resolution and retreat. |
| W3 Who advances | A milestone is awarded | [[Campaign Chapters]] › Default party and advancement (who advances, ADV20) | Hero levels | Ambiguous. "Each eligible participating hero" doesn't say whether absent heroes, dead heroes or a replacement who joins after the accomplishment are eligible. |
| W4 First milestone | First substantive district challenge, or the entrance objective before the first guardian | [[Campaign Chapters]] › Default party and advancement (first milestone, ADV16) | Milestone ledger | OK. |
| W5 Relic milestones | A relic is recovered | [[Campaign Chapters]] › Default party and advancement | Milestone ledger; relic custody | OK. A level comes with the first, third and fifth relics, and none from losing and recovering one. |
| W6 Final-encounter milestone | Any valid Claus resolution | [[Campaign Chapters]] › Default party and advancement (when to award); AE-09-05 (reward) | Milestone ledger | OK. Awarded once; moving from containment to redemption earns no second award. |
| W7 Chapter VIII milestone | The binding is removed (and, on route C, banishment if chosen) | [[Consistency Audit]] › Advancement; [[Campaign Chapters]] › Default party and advancement; [[Final Chapters - DM Procedure]] › Conclusion and rewards | Milestone ledger | Ambiguous. One note awards it for removing the binding, another for completing Chapter VIII, and Chapter VIII includes banishment. Timing on route C is unclear. |
| W8 XP option | The table chooses XP before play | [[Campaign Encounter and Advancement Budget]] › Advancement | Hero XP | OK. Base XP once, story XP up to each level-granting threshold, never mixed with milestones. |
| W9 Manuscript rewards | A stage is earned | [[Ancient Knowledge Progression]] › Rewards and preparation; [[DM Guide]] › 10 — Items, Rewards and Advancement | Reward IDs | OK. Once per book per hero, kept for good, independent of advancement. |
| W10 Relic power rewards | A relic stage is unlocked | [[Relic Knowledge and Mastery]] › Shared sacred relic rules; each relic note | Relic stage (see R2) | OK. Rules are complete; the record gap is under R2. |
| W11 Ending rewards | CAMPAIGN_RESOLVED | [[Final Chapters - DM Procedure]] › Conclusion and rewards; AE-09-10 (campaign rewards) | Ending, title, kept rewards | OK. All three endings give equal credit, and the narrative title carries no mechanical benefit. |
| W12 Departure choice | The Rite of Returning Stars opens | [[Final Chapters - DM Procedure]] › The Rite of Returning Stars; [[Sanctum of the First Star - Area Events]] AE-02-14 | Each hero's choice; CAMPAIGN_RESOLVED | Ambiguous. "Delay" is a valid choice, but no note says whether a hero who delays can leave after the gateway closes, or how CAMPAIGN_RESOLVED treats that hero. |

### Findings

1. **Contradiction: stale rest and defeat references.** [[The Forsaken Claus - Stat Block]] › Retreat and persistence ("once set", "still pending"), [[Morvanna - Stat Block]] › Retreat and persistence ("once set") and [[Celestial Vault]] › Retreat ("still to write") predate the established [[Rest, Death and Defeat]]. *Suggestion:* point all three to [[Rest, Death and Defeat]] and remove the pending wording.
2. **Contradiction: lock for a new party.** [[Rest, Death and Defeat]] › Total party defeat calls keeping or rebasing a boss's lock a pending audit decision, and [[Final Chapters - DM Procedure]] › Next: the consistency audit lists party-size rebasing as open. [[Consistency Audit]] › Scaling (M760–M762) and F013 already keep the original lock and current HP, and [[Chapters II-VIII - DM Outline]] › Retreat, death and defeat agrees. *Suggestion:* restate the audit decision in both notes.
3. **Contradiction: level schedule still shown as open.** [[Final Chapters - DM Procedure]] › Conclusion and rewards and › Next: the consistency audit say the level schedule waits for the audit. [[Campaign Chapters]] › Default party and advancement and [[Consistency Audit]] › Advancement have adopted it. *Suggestion:* link the adopted table and mark which listed milestones grant a level.
4. **Contradiction: binding release listed as undecided.** [[DM Guide]] › 16 — Readiness and Outstanding Development still lists how the binding ends and where the Crown lies as open decisions. [[Final Chapters - DM Procedure]] › Chapter VIII and [[The Forsaken Claus - Stat Block]] › Roster and sources (precedence) establish both. *Suggestion:* replace the two bullets with links to those sections.
5. **Contradiction: banked ability increases on the record.** [[Knowledge Progression Record]] (draft) keeps "earned/applied" increases and "unused ability score entitlements". [[Knowledge Rewards and Balancing]] › Permanent rewards (MG26) says nothing over the caps is banked. *Suggestion:* change the header to applied increases only, and add a field for the shared fallback.
6. **Contradiction: catalog status line.** [[Library Catalog]] lists all 30 full texts and points to the established [[Manuscript Mastery]], but its "Development status" line says the full manuscripts don't exist; [[DM Guide]] › 11 — Knowledge, Clues and Handouts still says "planned". *Suggestion:* update the status line to cover only artwork and the battle map.
7. **Contradiction: superseded relic notes.** [[Relic mastery]] and [[Relic Knowledge System]] still call the relic stages and powers proposed, with charges pending. [[Relic Knowledge and Mastery]] › Virtue mastery unlocks Identified "through research", while › Shared sacred relic rules needs manuscript Stage III. *Suggestion:* label the older text as design history and point to the shared rules.
8. **Ambiguous: skill gained on the no-roll route.** 21 of the 22 feats that grant "proficiency in the skill used" at Stage III don't say which skill applies when the stage succeeds through the alternative route in [[Ancient Knowledge Progression]] › Study and checks. [[Keeper of Sacred Severance]] is the only exception. *Suggestion:* adopt that feat's wording for all of them (the hero picks one listed skill).
9. **Ambiguous: studying during a rest.** [[Rest, Death and Defeat]] › Rest allows ordinary reading during a long rest but bars counting time twice. [[Ancient Knowledge Progression]] › Study and checks says a study block isn't a short rest. Neither says whether a Stage III study block may happen during a long rest. *Suggestion:* allow Stage II reading only, and keep Stages III–V outside rests.
10. **Gap: relic charge freeze recorded only in the audit.** [[Consistency Audit]] › Relics, knowledge and NPCs (M778) freezes the charges of a relic that is unavailable. [[Relic Knowledge and Mastery]] › Shared sacred relic rules, the five relic notes and [[Final Chapters - DM Procedure]] › Relics through the transformation don't repeat it, and no note covers once-per-long-rest limits. *Suggestion:* add the freeze to the shared rules and say that per-rest limits freeze with it.
11. **Gap: relics between the fight and custody.** [[The Forsaken Claus - Stat Block]] › The Pentacle of Corruption secures purified relics only until the encounter resolves. [[Final Chapters - DM Procedure]] › Relic custody doesn't say who holds them, or whether they can be used or recharged, until custody is decided. Its relic-state list also has no value for the default, village custody, which AE-09-10 names. *Suggestion:* add a "held pending custody" rule and a village-custody state.
12. **Ambiguous: dormant weapons after a kill.** [[Final Chapters - DM Procedure]] › A, The Last Gift (aftermath: restore or neutralize) and › Relic custody (sealing a neutralized vessel is possible after a kill) allow neutralizing. › Chapter VIII Stage II and AE-09-07 in [[Final Encounter and Recovery - Area Events]] give the kill route only purification. *Suggestion:* either add the isolation option to the kill route or remove "neutralize" and "seal" from it.
13. **Ambiguous: relic recovery wording.** [[Bell of Joy]], [[Lantern of Warmth]], [[Gift of Generosity]] and [[Heart of Love]] › Relic advancement say "after defeating" the guardian. The district Area Events (for example AE-07-14) and [[Campaign Chapters]] › Default party and advancement (when to award) accept any valid victory; [[Star of Hope]] already says "resolving". *Suggestion:* use "resolving by any valid victory" in all five.
14. **Gap: no per-hero relic stage record.** [[Relic Knowledge and Mastery]] › Shared sacred relic rules tracks relic stages per character. [[Knowledge Progression Record]] says to track them separately but has no field, and [[Final Chapters - DM Procedure]] › Preparing for the Rite (readiness ledger) and › Campaign state (persistent records) don't list them. *Suggestion:* add a five-row relic-stage table to the record.
15. **Gap: missing Claus encounter states.** [[Final Chapters - DM Procedure]] › Campaign state has no labels for "held by the network" or suspended redemption, and SANTA_CONTAINED doesn't distinguish nonlethal from environmental containment. The AE-09-03 record doesn't track each hero's once-per-point manuscript advantage. *Suggestion:* add the two states, a containment-type field and an advantage-used field.
16. **Ambiguous: purification loss to 0 before the fifth point.** [[Final Chapters - DM Procedure]] › Chapter VII (resolution priority) calls it containment, [[The Forsaken Claus - Stat Block]] › The Pentacle of Corruption says "defeated and held", and AE-09-05 says "held by the network". *Suggestion:* record it as SANTA_CONTAINED (held type) and state that the banishment path is open.
17. **Ambiguous: "fate settled".** [[Final Chapters - DM Procedure]] › The Rite of Returning Stars, AE-09-10 and AE-01-12 ([[Winter Wonderland Village - Area Events]]) all need Nicholas's fate settled. AE-09-10 says containment alone doesn't complete the campaign, but no note defines "settled". *Suggestion:* define it as killed, cleansed or banished.
18. **Ambiguous: attacking a contained Nicholas.** [[Final Chapters - DM Procedure]] › C, The Winter Yet to Come allows the kill ending after containment "if legally resolved". No note says how attacks and damage apply to him while he is suspended, or unconscious and stable, inside the pentacle. *Suggestion:* state the 2014 rules for an unconscious target and say whether the suspension blocks attacks.
19. **Gap: regular creature pursuit.** [[Rest, Death and Defeat]] › Retreat and persistence covers opportunity attacks but not pursuit. Guardians and bosses are bound to their arenas; regular creatures have no general rule apart from specific powers such as the [[Ice Revenant]]'s. *Suggestion:* state that regular creatures don't leave their room or area unless their note says otherwise.
20. **Gap: carrying downed heroes.** No note governs moving an unconscious hero during a withdrawal. [[Combat Validation Record]] › Adaptive recovery (M900) assumed it, and › Recovery sensitivity (M903) lists it as not modeled. *Suggestion:* point to the ordinary 2014 rules for carrying and dragging, and state the movement cost.
21. **Ambiguous: who counts as eligible for a milestone.** [[Campaign Chapters]] › Default party and advancement (who advances, ADV20) doesn't define "eligible participating hero". *Suggestion:* heroes who are alive and in the party when the award is made; a replacement takes the party level instead.
22. **Ambiguous: Chapter VIII milestone on the banishment route.** [[Consistency Audit]] › Advancement awards it for removing the binding and completing Chapter VIII, [[Campaign Chapters]] for completing Chapter VIII, and [[Final Chapters - DM Procedure]] › Conclusion and rewards for removing the binding. *Suggestion:* award it at VILLAGE_FREE on every route.
23. **Ambiguous: a replacement hero's XP.** [[Campaign Encounter and Advancement Budget]] › Advancement (XP option) defers to [[Rest, Death and Defeat]] › Character death (replacement heroes), which sets only a level. *Suggestion:* the replacement starts at the XP threshold for the party's level.
24. **Ambiguous: delayed departure.** [[Final Chapters - DM Procedure]] › The Rite of Returning Stars and AE-02-14 allow "delay", but neither says whether the gateway can reopen later or how CAMPAIGN_RESOLVED records a delaying hero. *Suggestion:* record the delay as a choice and allow a later ten-minute activation while the network stands.
25. **Gap: no field for catalog references.** [[Library Discovery Roll]] › Duplicates and the [[Archives of Eternal Winter - Area Events]] rewards build toward a three-reference targeted search, but neither [[Knowledge Progression Record]] nor the session record in [[DM Guide]] › 14 — VTT Administration and Session Records has an explicit field for the party's count (the session record lists only general "research progress"). *Suggestion:* add a party-level catalog-reference count to the session record.

### Unresolved abstractions

- **Safe place.** Whether a place is safe to rest in depends on the DM judging whether a credible immediate threat remains ([[Rest, Death and Defeat]] › Rest; [[Chapters II-VIII - DM Outline]] › Recovery checkpoints). The validation modeled it only as a one-hour walk back.
- **A party down but stable.** The outcome for a party that is entirely down but stable is left to circumstances, especially against bound guardians and the Claus ([[Rest, Death and Defeat]] › Total party defeat).
- **Banishment destination.** "A suitable destination identified" has no identification procedure ([[Final Chapters - DM Procedure]] › C, The Winter Yet to Come).
- **Entrusting a relic.** "Village foundation shown stable without it" has no test ([[Final Chapters - DM Procedure]] › Relic custody).
- **Validation simplifications.** The three-withdrawal cap, replacements of the same class at fixed points, carrying downed heroes, and relic charges and manuscript benefits not being modeled ([[Combat Validation Record]] › Adaptive recovery; › Recovery sensitivity) remain documented simulation limits, not rules.

**Text-only corrections made 2026-12-12** (owner-approved planning recommendation 2026-12-12; documentation reconciliation only, no mechanical change): finding 1 (the Claus and Morvanna stat blocks and [[Celestial Vault]] now point to [[Rest, Death and Defeat]]); 2 (the audit's kept lock and current HP, F013, restated in [[Rest, Death and Defeat]] and [[Final Chapters - DM Procedure]]); 3 (the procedure links the adopted schedule in [[Campaign Chapters]]); 4 ([[DM Guide]] section 16 links Chapter VIII and the Crown's established location); 5 ([[Knowledge Progression Record]] records applied increases only and has a shared-fallback field); 6 ([[Library Catalog]] status line and [[DM Guide]] section 11); 7 in part ([[Relic mastery]] and [[Relic Knowledge System]] marked design history; the Identified-stage prerequisite conflict inside [[Relic Knowledge and Mastery]] waits for M897); 13 (four relic notes now say the relic is recovered after resolving the guardian encounter by any valid victory). Every other finding waits for M897.
