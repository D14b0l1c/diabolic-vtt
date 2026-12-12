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
