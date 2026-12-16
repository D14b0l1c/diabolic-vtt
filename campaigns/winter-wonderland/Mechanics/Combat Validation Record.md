---
visibility: dm-only
status: established (owner-approved planning recommendation 2026-12-12; results Calculated by simulation)
type: mechanics
---
# Combat Validation Record

Results of the representative combat tests, decided under Later decisions in [[Consistency Audit]]. The harness is development-only and lives outside the campaign and the app; it tests the established rules and adds none. Encounter status moves to Combat validated only when its mechanical assertions, simulations and tactical walkthroughs are all complete.

## Harness

**Three layers.** A, rules validation: deterministic assertions. B, encounter simulation: seeded randomized fights. C, tactical validation: temporary grids and manual walkthroughs for anything positional that numbers can't decide. A good simulation never compensates for a failed assertion.

**Parties** (2014 rules, human, standard array, average HP after level 1, every ASI to level 20, no feats or magic items):

| Hero | Build | Armor | Key features modeled |
|---|---|---|---|
| Fighter | Champion, Dueling, longsword and shield | chain mail, splint from L3, plate from L6 | Extra Attack (1/2/3/4), Action Surge, Second Wind, Improved and Superior Critical, Indomitable |
| Cleric | Life domain, Wisdom caster | as the Fighter | Sacred Flame, Healing Word with Disciple of Life, Spiritual Weapon, Spirit Guardians (concentration), Channel Divinity: Turn and Destroy Undead, Preserve Life |
| Wizard | Evocation | Mage Armor (cast before the day) | Fire Bolt, Magic Missile, Shatter, Scorching Ray, Fireball (upcast), Meteor Swarm, Shield, Sculpt Spells, Empowered Evocation |
| Rogue | Thief, rapier | leather, studded leather from L3 | Sneak Attack, Uncanny Dodge, Evasion |
| Ranger | Hunter, Archery, longbow | as the Rogue | Hunter's Mark (concentration), Colossus Slayer, Extra Attack |

Three heroes are Fighter, Cleric and Wizard; four add the Rogue; five add the Ranger. Alternative archetypes (martial-heavy, spellcasting-heavy, no healer, optimized) are reserved for high-risk encounters and the encounter difficulty investigation.

**Monsters** exactly as written: the level formulas, Multiattack, each signature with its trigger, save, damage, duration, limits and cleanup; conditions applied as written; areas catch whoever is legally inside them on the grid (the two-target area figure is a CR convention only).

**Policies.** Heroes: Beginner (straight attacks, no counters, no repositioning out of telegraphed areas), Standard (reasonable positioning, steps out of telegraphed areas, sensible resource use) and Optimized. Monsters: Standard (nearest accessible threat, signatures when worthwhile), with focused pressure and defensive variants as labeled stress tests. Monsters act only on observable information.

**Records.** Each scenario keeps its name, seed range, party, level, starting resources (fresh unless stated), monster setup, layout and policies; 2,000 seeded fights by default, more where a result is near a boundary. Reported: win, defeat and unresolved rates with 95% confidence intervals; rounds (mean, median, 90th percentile, maximum); damage per round; largest single-hero damage in one round (maximum, 95th and 99th percentiles); heroes dropped and killed; total party defeats; control and counters; resources spent. Zero failures in 2,000 fights means none were observed under these assumptions, not that failure is impossible.

**Known abstractions** (reported with every result): an open grid per room without cover or elevation unless the test sets them; monsters start grouped at the far side about 35 ft away; heroes start fresh; spell lists are the fixed selections above.

**Verification gate.** 35 of 35 assertions pass: dice means, advantage and disadvantage, seed reproducibility, natural 1 and 20, critical dice doubling without modifiers, Champion critical range, resistance and immunity, dropping to 0 HP, damage at 0 HP as one failure and a critical as two, massive damage, healing from 0 HP, concentration loss, melee hits on an unconscious hero as criticals, frightened disadvantage, Extra Attack and Multiattack progressions, hero HP, AC and slot tables, monster scaling formulas, the six Extinguished Recovery worked examples and delayed effects resolving at the start of the source's next turn.

## Regular creatures (Calculated)

Status: Calculated, representative combat simulations completed; balance review and the remaining tactical validation are pending (owner-approved planning recommendation 2026-12-12). Every district encounter in [[Monster index]] and the Archives rooms, at three, four and five heroes and levels 1, 3, 5, 8, 11, 17 and 20 (882 scenarios), plus Beginner-policy runs of each district's combined high-threat encounter at levels 1, 5 and 11 (45 scenarios): 2,000 seeded fights each, 1,854,000 in all, none unresolved. Heroes are fresh (one fight, full resources); party resources across a route are under Campaign attrition.

**Harness corrections before acceptance.** Death-cause attribution exposed two harness defects, fixed and rerun: the Wizard kept casting fire at fire-immune and fire-resistant creatures, and greedy movement could deadlock behind an ally (236 unresolved fights). The Wizard now changes element only after observing a resistance or immunity in that fight, and movement uses shortest paths. The first dataset is superseded and is not used for any conclusion.

**Checks.** Layer A now passes 35 of 35 engine assertions, 78 of 78 creature and guardian mechanic assertions (among them the Lament ending only on real damage, one Kindled Fury charge per round and none from fire, an ember mark clearing when its Imp falls, a heated square used once, grapple and restraint setting speed to 0, temporary HP absorbing first, confiscated items returning on defeat, routing around an ally, and element changes after an observed immunity) and 587 of 587 numeric checks of harness HP, AC and attack bonus against every Challenge Rating row of the 15 regular creatures, levels 1–20.

### Spirit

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

### Air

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

### Fire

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

### Earth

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

### Water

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

### Level 1 risk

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

### Level 1 policy comparison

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

With established tactics most deaths are downed heroes failing their own death saving throws, then massive damage at level 1 hit points. Aggressive targeting raises death to 5–16%. Rescue cuts death by 22–79% in every scenario, but defeat rises because stabilizing actions aren't attacks. Disposition: resolved by placement and rescue guidance.

### Summary

- From level 3 upward, 750 of 756 scenarios end in victory at least 99.5% of the time with a drop in under 1% of fights; median 1–3 rounds and at most 14% of party HP lost. The creatures work as written but are consistently trivial against a full fresh party: evidence for the encounter difficulty finding, not a new finding.
- Level 1 holds all the real risk, across districts rather than in one: 26 of 126 level 1 scenarios drop a hero in at least 25% of fights and 10 reach at least 1% death (the level 1 mortality finding, resolved by placement and rescue guidance).
- Signature use, share of fights: Constellation 70% (heroes step out of a telegraphed line about 0.9 times per fight), Spiteful Spark 70%, Lament 56%, Ribbon 45%, Extinguished Recovery 2%, Covetous Wrapping 1.9%, Procession 2%, Nutcracker follow-up 0.7%, Hearthburst 0.6%. Low use mostly reflects creatures falling before the trigger; recorded under the encounter difficulty finding with a requirement to separate short fights, missing triggers, counterplay, policy limits and impractical triggers before any change.
- Remaining before Combat Validated status: every signature and counter executed legally, checked counter failures, exact durations, source incapacitation versus defeat, retreat and re-entry, reward and persistence cleanup, mixed-level Destroy Undead and positional walkthroughs. Countermelody, Anchor the Draft, Douse the Trail, Predict the March, Vent the Hearth, Jammed Mechanism, Reclaim the Hoard and the Water counters are not yet modeled by the harness.

## Guardians and principal bosses (Calculated)

Status: Calculated, representative combat simulations completed; tactical validation, balance review and outstanding mechanical coverage pending (owner-approved planning recommendation 2026-12-12). Challenge Ratings unchanged. The five guardians at levels 1, 2, 3, 4, 5, 11, 17 and 20, Morvanna at 1, 5, 7, 9, 10, 14, 17 and 20 and the Forsaken Claus at 1, 6, 8, 10, 11, 15, 18 and 20, at three, four and five heroes under five policies: combat only; restoration only, with and without manuscript mastery; and combined (the Wizard, or the Wizard and Rogue, work objectives while the others fight), with and without mastery. Added: Phase III starts at levels 11 and 17 and the focus check of the Claus at 17–20 focusing the lowest-AC hero. 866 scenarios, 1,000 seeded fights each, 866,000 in all, none unresolved; heroes fresh.

**Model.** Each boss uses its stat block: HP by party size, AC, attack, DC, saves, defenses, phases at 66% and 33%, legendary actions and Legendary Resistance by level and party size, all six signatures with unlocks, phase gates, saves, dice, delayed timing and counters, and its objectives (DC 12 checks, Prepared after a failure, one tenth of starting HP lost, the listed defenses and powers removed, and the two-part final action). Boss-specific routes are kept: Astravex ends when his five braziers are purified, with no separate final action; the Claus stops all hostile action when the fifth point is purified, and his two safe redemption actions follow, so the fight is counted as won there. Assertions check HP, AC, attack, DC, Legendary Resistance and legendary actions at levels 1, 11 and 20, phase thresholds, objective HP loss and the Claus Earth reduction.

**Abstractions** (qualify every result here; to close before Combat Validated status): Large bosses occupy one anchor square with 10-ft. reach instead of a 10 × 10 ft. footprint; control-only effects are partly modeled (Sever blocks healing, Tribute slows, Echoes wastes one attack, Extinguish the Light gives darkness advantage, Stolen Refrain and Severed Chorus silence casters); lanes resolve once at activation, without entry or turn-start triggers; mastery is advantage on a hero's first restoration check; arenas use provisional control positions; the Claus suppression action and his containment routes are not modeled.

### Astravex, the Hope Eater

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

### Vaeloria, the Silent Song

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

### Ignarok, the Black Hearth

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

### Gildrath, the Hoarder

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

### Crysalith, the Heartless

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

### Morvanna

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

### The Forsaken Claus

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

Chain Strike focus check, the Claus at 17–20 focusing the lowest-AC hero (combat only):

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

- At intended levels no boss defeats a fresh full party under any policy except 0.1–0.5% at level 2 under restoration only; hero deaths are at most 1.4% and usually none, fights last a median 3–6 rounds and cost 6–21% of party HP. evidence for the encounter difficulty finding, not a new finding; corrections wait for the campaign attrition study.
- Restoration works as a route on its own, and combined play wins by restoration in 0–58% of fights, falling with level as damage outpaces the fixed objective actions. Each route must stay a practical option; the comparison continues under the encounter difficulty finding.
- The Claus keeps real concentrated pressure at 17–20 (a drop in 26–48% of three-hero fights, burst up to 91); no damage increase. The Chain Strike damage review stays open for the Earth suppression, critical-hit attribution, Earth and Fire together and partial-HP checks.
- Before Combat Validated status: real footprints, exact control effects, lane triggers, individual manuscript benefits, the Claus suppression and all six of his resolution routes (lethal, redemption, nonlethal containment, environmental containment, containment then redemption, retreat and re-entry with partial purification), persistence and rewards. Manual walkthroughs suffice where simulation adds little.

## Campaign attrition (Calculated)

Status: Calculated, supplemental validation required (owner-approved planning recommendation 2026-12-12). One persistent party per campaign through a whole route: the five districts in order (Standard: the main fights; Completionist: every district fight), each guardian, the palace fights, Morvanna, a long rest, then the Forsaken Claus, at the budgeted milestone levels with hit points, Hit Dice, spell slots and class resources carried between fights. Six presets × two routes × three to five heroes × two rest policies × 300 seeded campaigns: 21,600 campaigns, none unresolved. Combined policy at every guardian and boss. Rest policies: **generous**, a long rest after every guardian (a favorable-recovery comparison); **strict**, only a short rest after each guardian until the long rest before the Claus (a permitted voluntary choice, used as an attrition stress test). Neither is the campaign baseline; rules-aligned adaptive recovery is.

**Reading the figures.** This harness stops a campaign at the first hero death or total party defeat, so the share below is campaigns **completed with no hero death**. It is not a campaign failure rate: under the Rest, Death and Defeat rules a party can continue after a death, with a replacement hero at a sensible point, and only total party defeat ends a campaign. The adaptive recovery study separates the four outcomes. The level 1 placement and rescue safeguards were not applied by this harness; the adaptive recovery study checks them.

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
- The encounter difficulty finding is revised: difficulty is uneven across party size, level, recovery and optional content, and single fights are often too light for a rested higher-level party. Global HP, AC, damage or creature-count increases are not justified; any later change is targeted (in the findings review, after the adaptive recovery, tactical coverage and Claus burst checks).
- Three-hero parties are a supported baseline; required progression, restoration routes, recovery and counters must stay practical for them.
- Still required: adaptive recovery under the rules (rest when depleted, legal retreat without resetting fights, one long rest per 24 hours of tracked time), the Focused, Standard and Completionist routes, confidence intervals, full checkpoints and the four outcomes; level 1 mortality regression. Tactical coverage closes the tactical abstractions and the Claus burst checks close the remaining Chain Strike damage checks.

## Adaptive recovery (Calculated)

Status: Calculated, supplemental validation required (owner-approved planning recommendation 2026-12-12). The rules-aligned recovery baseline asked for after the campaign attrition study; the rest thresholds and withdrawal trigger are harness policies, not campaign rules. One persistent party per campaign at the budgeted milestone levels, combined policy at every guardian and boss, standard creature targeting (active threats first) and the rescue policy (stabilize with DC 10 Wisdom (Medicine), put out ember marks). Six presets × Focused, Standard and Completionist routes × three to five heroes × 300 seeded campaigns: 16,200 campaigns, none unresolved.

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
- Read with the campaign attrition results: the hard cases there came from declining to rest. Under rules-aligned recovery the pressure that remains is per-fight, not cumulative, which supports the encounter difficulty finding's revised scope.
- Level 1 mortality regression: with placement as written (no level 1 party meets a combined high-threat fight, the Hall of Sacred Relics or the Restricted Archives; the first milestone comes before the first guardian), rescue and active-threat targeting, there were no level 1 deaths.
- Not modeled by this harness: relic charges, manuscript benefits and individual manuscript use, later death saving throws when the whole party is down at once (no such case occurred), and rooms that aren't safe to rest in; the three-withdrawal cap is a simulation limit only. The recovery sensitivity study covers them.

## The Claus burst checks (Calculated)

Status: Calculated, development-only; accepted and the Chain Strike damage review closed with no change (owner-approved planning recommendation 2026-12-12). No mechanical changes. The Forsaken Claus fights 3, 4 and 5 heroes at levels 5, 11, 17, 18, 19 and 20, focusing the lowest-AC hero, combat only, 1,000 seeded fights per row (90 rows, 90,000 fights). Each row records defeat, any hero death, any hero dropped to 0 HP, the 99th-percentile and largest single-round damage one hero took from monsters, and how much of the worst 1% of rounds came from critical hits. Variants: baseline; Earth suppressed (Earth-empowered Chain Strike off, AC −1 and force resistance off until the end of his first turn); Earth purified; Earth and Fire purified; heroes entering at half HP.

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
- Conclusion: the revised Earth-empowered Chain Strike keeps real pressure on a vulnerable hero without lethal spikes at full HP; entering the fight at half HP is the real risk (a drop in up to 92% of three-hero fights). Recommendation for the Chain Strike damage review: no change; the DM Guide's advice to rest before the Claus covers it. The decision goes to the planning discussion.

## Recovery sensitivity (Calculated)

Status: Calculated, supplemental validation, development-only (owner-approved planning recommendation 2026-12-12). No mechanical changes. The adaptive-recovery campaign rerun with different recovery policies, 300 seeded campaigns per row, 36 rows (10,800 campaigns): starting levels 1 (Beginner), 6 (complete boss package) and 13 (Epic); Standard and Completionist routes; three and five heroes.

- Cautious: long rest when HP < 65% or spell slots < 50% (90% / 75% before a boss), short rest below 80% (90%), withdraw when a third of the party is down or HP < 40%.
- Resource-conserving: long rest when HP < 35% or slots < 20% (60% / 40% before a boss), short rest below 55% (70%), withdraw only when two thirds are down or HP < 12%.
- Unsafe rooms: the adaptive recovery policy, but half of all between-fight rests first need a one-hour walk back to a verified safe place.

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
- Not modeled here (left to tactical coverage or later): relic charges, individual manuscript benefits, carrying a downed hero during a withdrawal beyond the adaptive recovery stabilization rule, and the three-withdrawal cap, which stays a documented simulation limit.

## Rules coverage (Calculated)

Status: Rules walkthrough, findings only, no mechanical change (owner-approved planning recommendation 2026-12-12)

Six areas walked from trigger to record against the current notes. Each row names the governing rule as `[[Note]]` › heading. Finding codes: **OK** (covered and consistent), **Gap** (no rule or no record field), **Contradiction** (two current notes disagree), **Ambiguous** (the trigger or outcome can be read two ways), **Abstraction** (left to DM judgment or simplified in validation). Nothing here changes a rule; every correction below is a suggestion for later decision.

### 1. Manuscript benefits (30 books)

| Step | Trigger | Governing rule (`[[Note]]` › heading) | Record kept | Finding |
|---|---|---|---|---|
| Discover a book | A hero completes a 30-minute search block in the Library | [[Library Discovery Roll]] › The roll; › Searching; › Finding books in other rooms | Stage I on [[Knowledge Progression Record]] | OK. One d20 + d10 roll per hero per block, no skill. |
| Restricted and plot-critical books | A roll names results 1, 2, 28–30, or a book the ending needs | [[Library Discovery Roll]] › Restricted Archives access; › Plot-critical protection | Catalog reference; located-but-inaccessible note | OK. The entrance ward has a guaranteed route, and plot books never depend on luck. |
| Duplicates and catalog references | A roll repeats a found book, or an Archives event awards a reference | [[Library Discovery Roll]] › Duplicates; [[Archives of Eternal Winter - Area Events]] | Party catalog-reference count | Gap. No record template or session checklist has an explicit field for the party's running count of catalog references (three are needed for a targeted search). |
| Stage II, read | 30 minutes reading, translation or instruction | [[Ancient Knowledge Progression]] › Five stages | Stage column | OK. |
| Stage III, understand | 30 minutes of study plus the feat's comprehension check, or the no-roll alternative route | [[Ancient Knowledge Progression]] › Study and checks; each feat note's Stage III row | "Study blocks / check" column | Ambiguous. 22 feats grant "proficiency in the skill used", but only one says which skill applies when the stage succeeds through the no-roll route. |
| Stage IV, practice | A meaningful scene or supervised exercise | [[Ancient Knowledge Progression]] › Five stages; feat Stage IV rows | "Practice and mastery evidence" | OK. Failed demonstrations can be retried in a new scene. |
| Stage V, mastery feat | Mastery demonstration plus 30 minutes of reflection | [[Manuscript Mastery]] (index of 30); each feat note › Feat benefits | "Reward IDs and uses" | OK. All 30 books map to one feat each, and each is awarded once. |
| Shared caps | An ability increase or skill proficiency would pass +4 combined, a score of 20, or two skills | [[Knowledge Rewards and Balancing]] › Permanent rewards (shared fallback) | Header fields on [[Knowledge Progression Record]] | Contradiction. The record says to keep "earned/applied" increases and "unused ability score entitlements", but the rules say nothing over the caps is banked. The record also has no field for the single shared fallback use. |
| Preparation | End of a long rest | [[Knowledge Rewards and Balancing]] › Prepared knowledge | "Prepared?" column; prepared-manuscripts header | OK. Two prepared at levels 1–8, three at 9–16 and four at 17–20, matching [[Consistency Audit]] › Relics, knowledge and NPCs. |
| Knowledge spells | A hero casts a manuscript spell | [[Universal Knowledge Spellcasting]] › Casting | Shared uses remaining / proficiency bonus; per-spell uses | OK. One casting ability per hero, a shared budget equal to the proficiency bonus, and level gates. |
| Study during rests | A hero wants to read or study during a short or long rest | [[Rest, Death and Defeat]] › Rest (reading during a rest); [[Ancient Knowledge Progression]] › Study and checks | "Last long rest" | Ambiguous. Ordinary reading counts as light activity, but the notes don't say whether a Stage III study block or a Stage IV exercise can share time with a rest. |
| Knowledge survives loss | A book is lost, a hero dies, or the relics transform | [[Ancient Knowledge Progression]] › Rewards and preparation; [[Final Chapters - DM Procedure]] › Relics through the transformation; [[Rest, Death and Defeat]] › Character death | Record kept even when unprepared or the book is lost | OK. |
| Catalog status | The DM checks whether manuscript texts exist | [[Library Catalog]] (header versus "Development status"); [[DM Guide]] › 11 — Knowledge, Clues and Handouts | None | Contradiction. The catalog header lists all 30 full texts as established, but its closing status line says the full manuscripts have not been created. |
| Knowledge used in the finale | A hero with Stage III of the matching relic manuscript makes the first attempt at a pentacle point | [[The Forsaken Claus - Stat Block]] › The Pentacle of Corruption (Knowledge) | [[Final Encounter and Recovery - Area Events]] › The Forsaken Claus record | Gap. The advantage applies once per point per hero, but the encounter record has no field for which hero has used it at which point. |

### 2. The Forsaken Claus routes

The notes name three endings: **A, The Last Gift** (kill), **B, The Christmas Restored** (cleanse) and **C, The Winter Yet to Come** (contain, then banish). They also list six resolution events in [[Final Chapters - DM Procedure]] › Chapter VII (resolution priority) and in the table under The Fate of Saint Nicholas in [[Final Encounter and Recovery - Area Events]]: lethal defeat, nonlethal defeat, purification loss to 0 before the fifth point, fifth point purified, both redemption actions, and environmental containment. The rows from Lethal defeat to Environmental containment walk those six events.

| Step | Trigger | Governing rule (`[[Note]]` › heading) | Record kept | Finding |
|---|---|---|---|---|
| Start and lock | Initiative after the Awakening | [[Final Chapters - DM Procedure]] › Preparing for the Rite (scaling); › Chapter VII | Readiness ledger; the final encounter is active | OK. Scale locks at initiative, starting from 0/5 purified and 0/5 suppressions used. |
| Lethal defeat (A, The Last Gift) | Lethal damage takes him to 0 HP | [[Final Chapters - DM Procedure]] › A, The Last Gift; [[The Forsaken Claus - Stat Block]] › Victory and endings; The Fate of Saint Nicholas | Santa is killed | OK. |
| Nonlethal defeat | An eligible melee attack takes him to 0 HP and the attacker chooses to knock him out | [[The Forsaken Claus - Stat Block]] › Victory and endings (C); The Fate of Saint Nicholas | Santa is contained | Gap. One label covers both containment types, which have different states (unconscious and stable, or suspended inside the pentacle). |
| Purification loss to 0 before the fifth point | A purification's HP loss takes him to 0 | [[Final Chapters - DM Procedure]] › Chapter VII (resolution priority); [[The Forsaken Claus - Stat Block]] › The Pentacle of Corruption (purification and 0 HP); the table under The Fate of Saint Nicholas | No named state | Ambiguous. The procedure calls this containment, the stat block calls it "defeated and held", and the AE table says "held by the network". None says which state to record or whether the banishment path opens. |
| Fifth point purified | The fifth purification completes | [[The Forsaken Claus - Stat Block]] › The Pentacle of Corruption (Restore Nicholas); The Fate of Saint Nicholas | No named state | Gap. Suspended redemption persists through retreat (stat block › Retreat and persistence), but [[Final Chapters - DM Procedure]] › Campaign state has no label for it. |
| Cleanse (B, The Christmas Restored) | Both redemption actions are done, in either order | [[Final Chapters - DM Procedure]] › B, The Christmas Restored; The Fate of Saint Nicholas | Santa is cleansed plus both contributions | OK. |
| Environmental containment | HP at or below the Phase III threshold, at least three points purified, the rest suppressed or purified, then one action at the central control | [[The Forsaken Claus - Stat Block]] › Victory and endings (C); The Fate of Saint Nicholas | Santa is contained | OK. The trigger is fully specified; the shared label is covered under Nonlethal defeat. |
| Kill aftermath | Santa is killed with unpurified weapons | [[Final Chapters - DM Procedure]] › A, The Last Gift (aftermath: restore or neutralize); › Relic custody (sealing a neutralized vessel is possible after a kill); › Chapter VIII Stage II (kill: purify only); Silence the Corrupted Resonance | Each connection; vessel custody | Ambiguous. The aftermath and the custody table allow neutralizing or sealing after a kill, but Stage II gives the kill route only the purification procedure. |
| After containment | The party chooses to finish purification, prepare banishment, do nothing, or kill | [[Final Chapters - DM Procedure]] › C, The Winter Yet to Come; The Future of Christmas ("containment alone doesn't complete the campaign") | None for "do nothing" | Ambiguous. The return ritual and A Wonderland Remembered need "Santa's fate settled", but no note defines which states count as settled. |
| Killing a contained Nicholas | The party attacks him after containment | [[Final Chapters - DM Procedure]] › C, The Winter Yet to Come ("if legally resolved"); [[The Forsaken Claus - Stat Block]] › Victory and endings (C) | Santa is killed | Ambiguous. No note says how attacks and damage apply to a suspended, or unconscious and stable, contained Nicholas. |
| Banishment | Containment holds, the village is free and the party authorizes the ritual | [[Final Chapters - DM Procedure]] › C, The Winter Yet to Come (requirements, procedure); The Future of Christmas | Santa is banished | Abstraction. "A suitable destination identified" is required, but nothing says how it is identified (research, a check or narration). |
| Binding release | Nicholas killed, cleansed or validly contained | [[Final Chapters - DM Procedure]] › Chapter VIII (Stages I–V); [[DM Guide]] › 16 — Readiness and Outstanding Development | From "the connections are identified" through "the village is free" | Contradiction. The DM Guide still lists the binding's release condition and the Crown's position as open decisions, but both are established (stat block › Roster and sources, precedence). |

### 3. Relic custody

| Step | Trigger | Governing rule (`[[Note]]` › heading) | Record kept | Finding |
|---|---|---|---|---|
| Recovery | A guardian is resolved | Each relic note › Relic advancement (I, Discovered); district Area Events (for example The Heart of Love in [[Starlit Reindeer Barn - Area Events]]) | Relic, bearer, four charges, Discovered | Ambiguous. Four relic notes say "after defeating" the guardian, while the Area Events and [[Campaign Chapters]] accept any valid victory, including restoration. |
| Relic stages | Manuscript Stage III, IV or V, plus a demonstration while holding the relic | [[Relic Knowledge and Mastery]] › Shared sacred relic rules | None per hero | Gap. Relic stages are tracked per character, but no record template, readiness ledger or persistent-records list has a field for them. |
| Superseded relic notes | The DM consults an older note | [[Relic mastery]]; [[Relic Knowledge System]]; [[Relic Knowledge and Mastery]] › Virtue mastery | None | Contradiction. Two notes still call the stages and powers proposed, with charges "pending". The Virtue mastery table unlocks Identified "through research", while the shared rules need manuscript Stage III. |
| Charges in normal play | A power is used or a long rest ends | [[Relic Knowledge and Mastery]] › Shared sacred relic rules; each relic note (charges) | Charges and cooldowns per relic | OK. Four charges owned by the object, one refresh per long-rest cycle, no refill when the bearer changes. |
| Placement in the Rite | The relics are placed on their points | [[Final Chapters - DM Procedure]] › Chapter VI (no cost; stopping) | Ritual-positioned; readiness ledger | OK. |
| Charges through transformation | The relics are positioned, corrupted or secured across rests | [[Consistency Audit]] › Relics, knowledge and NPCs (charges frozen while unavailable); [[Final Chapters - DM Procedure]] › Relics through the transformation | Charges per relic | Gap. The freeze is recorded only in the audit, not in the shared relic rules or the procedure, and neither says whether once-per-long-rest power limits also freeze. |
| Purification | A pentacle point is purified | [[The Forsaken Claus - Stat Block]] › The Pentacle of Corruption (relic custody) | Purified-secured | OK. Same identity and charges, and no activation during the fight. |
| Suppression | A suppress action at a point | [[The Forsaken Claus - Stat Block]] › The Pentacle of Corruption (suppress) | Corrupted-suppressed; used suppressions | OK. A suppression never counts as purification or toward custody. |
| After the fight, before custody | The encounter resolves; Chapter VIII begins | [[The Forsaken Claus - Stat Block]] › The Pentacle of Corruption ("secured until the encounter is resolved"); [[Final Chapters - DM Procedure]] › Relic custody | Restored | Gap. No note says who holds a restored relic between the end of the fight and the custody decision, or whether heroes may use it or recharge it then. |
| Neutralizing in Stage II | A connection still has a corrupted weapon | [[Final Chapters - DM Procedure]] › Chapter VIII Stage II; Silence the Corrupted Resonance | Each connection; sealed-vessel custody | OK for cleanse and contain. The kill-route split is covered under Kill aftermath. |
| Final custody | The village is free | [[Final Chapters - DM Procedure]] › Relic custody; The Future of Christmas | Relic state list | Gap. The procedure's list of relic states has no value for the default outcome, village custody (The Future of Christmas names it), so the default can't be recorded as a state. |
| Entrusting a relic | The story offers a relic to a hero | [[Final Chapters - DM Procedure]] › Relic custody (entrusting) | Entrusted | Abstraction. One condition, that the village foundation is shown stable without the relic, has no test or procedure. |
| Bearer dies | The hero carrying a relic dies | [[Rest, Death and Defeat]] › Character death | Relic location and custody | OK. The relic stays recoverable, and its knowledge stays with the dead hero. |

### 4. Retreat

| Step | Trigger | Governing rule (`[[Note]]` › heading) | Record kept | Finding |
|---|---|---|---|---|
| Decide to withdraw | The party chooses to leave an unresolved encounter | [[Rest, Death and Defeat]] › Retreat and persistence; [[Chapters II-VIII - DM Outline]] › Retreat, death and defeat | Encounter record | OK. Retreat must be physically possible: not while trapped in melee. |
| Opportunity attacks | A hero leaves an enemy's reach | [[Rest, Death and Defeat]] › Retreat and persistence; [[The Forsaken Claus - Stat Block]] › Basic attacks (one Chain Strike, 10-ft. reach) | None needed | OK. Ordinary rules, with each creature's opportunity attack named on its card. |
| Guardian and boss pursuit | The party leaves a guardian or boss arena | [[Celestial Vault]] › Retreat; the Retreat and persistence sections of [[Vaeloria, the Silent Song]], [[Ignarok, the Black Hearth]], [[Gildrath, the Hoarder]], [[Crysalith, the Heartless]], [[Morvanna - Stat Block]] and [[The Forsaken Claus - Stat Block]] | Encounter record | OK. All seven are bound to their arenas and never pursue, and each arena keeps a retreat route that can't be sealed. |
| Regular creature pursuit | The party withdraws from regular creatures | [[Rest, Death and Defeat]] › Retreat and persistence | None | Gap. No general rule says whether regular creatures follow a withdrawing party or how far. Only special powers such as the [[Ice Revenant]]'s pursuit are defined. |
| Carry downed heroes | A hero at 0 HP must be moved out | No campaign rule; [[Combat Validation Record]] › Adaptive recovery; › Recovery sensitivity | None | Gap. Validation assumed downed heroes are carried out, but no note sets the movement cost or the action needed to carry or drag one. |
| Reach a safe place | The party looks for somewhere to rest | [[Rest, Death and Defeat]] › Rest (where); [[Chapters II-VIII - DM Outline]] › Recovery checkpoints | In-game time; rest eligibility | Abstraction. Safety rests on the DM judging whether a credible immediate threat remains, with no stated test. |
| Rest eligibility | A short or long rest is started | [[Rest, Death and Defeat]] › Rest (durations, recovery) | Last long rest | OK. One long rest per 24 hours, ordinary interruption rules, and relic charges only by their own rules. |
| Persistence | The party later returns to the encounter | [[Rest, Death and Defeat]] › Retreat and persistence; each boss's Retreat and persistence section; The Fate of Saint Nicholas (retreat) | Locked scale, HP, objectives, spent powers | OK. Nothing resets, and the party earns no milestone for a retreat. |
| Rules cross-references | A boss note sends the DM to the campaign rest and defeat policy | [[The Forsaken Claus - Stat Block]] › Retreat and persistence; [[Morvanna - Stat Block]] › Retreat and persistence; [[Celestial Vault]] › Retreat | None | Contradiction. All three still describe the campaign rest or total-defeat rules as "once set", "still pending" or "still to write", although [[Rest, Death and Defeat]] is established. |

### 5. Defeat

| Step | Trigger | Governing rule (`[[Note]]` › heading) | Record kept | Finding |
|---|---|---|---|---|
| 0 HP and death saves | A hero drops to 0 HP | [[Rest, Death and Defeat]] › Character death; [[Bearer of the First Light]] › Feat benefits; [[Final Chapters - DM Procedure]] › Eldrivar and Solstice in the finale | Party health and status | OK. Ordinary 2014 rules apply. Campaign effects that save a life are bounded, and Eldrivar makes his own death saves on initiative 10. |
| A hero dies | A hero fails three death saves or dies outright | [[Rest, Death and Defeat]] › Character death | Knowledge record kept; relic custody | OK. |
| Replacement hero | The party survives, but a hero is permanently dead | [[Rest, Death and Defeat]] › Character death (replacement heroes); [[Campaign Chapters]] › Default party and advancement | Party identities and levels | OK. Joins at the agreed level without the dead hero's manuscripts, at a calm moment. |
| Replacement under the XP option | The table uses XP and a replacement joins | [[Campaign Encounter and Advancement Budget]] › Advancement (XP option, step 3) | Hero XP | Ambiguous. The XP option defers to the replacement rule, which sets only a level, not a starting XP total. |
| Declare total defeat | No participating hero can act | [[Rest, Death and Defeat]] › Total party defeat | Encounter and party records | OK. Real death saves are resolved first, and all four party states are distinguished. |
| Everyone stable at 0 HP | The whole party is down but stable | [[Rest, Death and Defeat]] › Total party defeat; [[The Forsaken Claus - Stat Block]] › Tactics | None | Abstraction. The outcome is left to "circumstances". Districts get "what the creature would actually do", but bound guardians and the Claus have only tactical guidelines. |
| Story consequences | Total defeat in a district, against Morvanna or against the Claus | [[Rest, Death and Defeat]] › Total party defeat (three bullets) | World state | OK. Encounters stay unresolved, and progress and relic states persist. |
| Table decision | After a terminal defeat | [[Rest, Death and Defeat]] › Total party defeat; [[Chapters II-VIII - DM Outline]] › Retreat, death and defeat | Campaign decision | OK. The table ends the campaign, continues with new heroes, or replays a checkpoint. |
| New party in a locked encounter | New heroes of a different level or size enter an unresolved encounter | [[Rest, Death and Defeat]] › Total party defeat (new party); [[Consistency Audit]] › Scaling and the replacement-party finding; [[Final Chapters - DM Procedure]] › Next: the consistency audit (still open) | Locked encounter record | Contradiction. The audit decided that the original lock and current HP stand. [[Rest, Death and Defeat]] still calls this a pending audit decision, and the procedure still lists party-size rebasing as open. |
| Checkpoint replay | The table agrees to roll back | [[Rest, Death and Defeat]] › Total party defeat (checkpoint replay); [[DM Guide]] › 14 — VTT Administration and Session Records | Session snapshot | OK. |

### 6. Rewards

| Step | Trigger | Governing rule (`[[Note]]` › heading) | Record kept | Finding |
|---|---|---|---|---|
| Milestone schedule | Any accomplishment | [[Campaign Chapters]] › Default party and advancement; [[Consistency Audit]] › Advancement; [[Final Chapters - DM Procedure]] › Conclusion and rewards; › Next: the consistency audit | Milestones awarded | Contradiction. The procedure says the level schedule still waits for the audit and lists it as open, but the schedule is adopted. The procedure's milestone list also doesn't mark which entries grant a level. |
| Award timing | An accomplishment completes and the party reaches a calm pause | [[Campaign Chapters]] › Default party and advancement (when to award) | Milestone ledger | OK. Covers a pending relic, a pending ashes milestone, environmental resolution and retreat. |
| Who advances | A milestone is awarded | [[Campaign Chapters]] › Default party and advancement (who advances) | Hero levels | Ambiguous. "Each eligible participating hero" doesn't say whether absent heroes, dead heroes or a replacement who joins after the accomplishment are eligible. |
| First milestone | First substantive district challenge, or the entrance objective before the first guardian | [[Campaign Chapters]] › Default party and advancement (first milestone) | Milestone ledger | OK. |
| Relic milestones | A relic is recovered | [[Campaign Chapters]] › Default party and advancement | Milestone ledger; relic custody | OK. A level comes with the first, third and fifth relics, and none from losing and recovering one. |
| Final-encounter milestone | Any valid Claus resolution | [[Campaign Chapters]] › Default party and advancement (when to award); The Fate of Saint Nicholas (reward) | Milestone ledger | OK. Awarded once; moving from containment to redemption earns no second award. |
| Chapter VIII milestone | The binding is removed (and, on route C, banishment if chosen) | [[Consistency Audit]] › Advancement; [[Campaign Chapters]] › Default party and advancement; [[Final Chapters - DM Procedure]] › Conclusion and rewards | Milestone ledger | Ambiguous. One note awards it for removing the binding, another for completing Chapter VIII, and Chapter VIII includes banishment. Timing on route C is unclear. |
| XP option | The table chooses XP before play | [[Campaign Encounter and Advancement Budget]] › Advancement | Hero XP | OK. Base XP once, story XP up to each level-granting threshold, never mixed with milestones. |
| Manuscript rewards | A stage is earned | [[Ancient Knowledge Progression]] › Rewards and preparation; [[DM Guide]] › 10 — Items, Rewards and Advancement | Reward IDs | OK. Once per book per hero, kept for good, independent of advancement. |
| Relic power rewards | A relic stage is unlocked | [[Relic Knowledge and Mastery]] › Shared sacred relic rules; each relic note | Relic stage (see Relic stages) | OK. Rules are complete; the record gap is under Relic stages. |
| Ending rewards | The campaign is resolved | [[Final Chapters - DM Procedure]] › Conclusion and rewards; The Future of Christmas (campaign rewards) | Ending, title, kept rewards | OK. All three endings give equal credit, and the narrative title carries no mechanical benefit. |
| Departure choice | The Rite of Returning Stars opens | [[Final Chapters - DM Procedure]] › The Rite of Returning Stars; [[Sanctum of the First Star - Area Events]] › Farewell to the First Keeper | Each hero's choice; the campaign is resolved | Ambiguous. "Delay" is a valid choice, but no note says whether a hero who delays can leave after the gateway closes, or how "the campaign is resolved" treats that hero. |

### Findings

1. **Contradiction: stale rest and defeat references.** [[The Forsaken Claus - Stat Block]] › Retreat and persistence ("once set", "still pending"), [[Morvanna - Stat Block]] › Retreat and persistence ("once set") and [[Celestial Vault]] › Retreat ("still to write") predate the established [[Rest, Death and Defeat]]. *Suggestion:* point all three to [[Rest, Death and Defeat]] and remove the pending wording.
2. **Contradiction: lock for a new party.** [[Rest, Death and Defeat]] › Total party defeat calls keeping or rebasing a boss's lock a pending audit decision, and [[Final Chapters - DM Procedure]] › Next: the consistency audit lists party-size rebasing as open. [[Consistency Audit]] › Scaling and the replacement-party finding already keep the original lock and current HP, and [[Chapters II-VIII - DM Outline]] › Retreat, death and defeat agrees. *Suggestion:* restate the audit decision in both notes.
3. **Contradiction: level schedule still shown as open.** [[Final Chapters - DM Procedure]] › Conclusion and rewards and › Next: the consistency audit say the level schedule waits for the audit. [[Campaign Chapters]] › Default party and advancement and [[Consistency Audit]] › Advancement have adopted it. *Suggestion:* link the adopted table and mark which listed milestones grant a level.
4. **Contradiction: binding release listed as undecided.** [[DM Guide]] › 16 — Readiness and Outstanding Development still lists how the binding ends and where the Crown lies as open decisions. [[Final Chapters - DM Procedure]] › Chapter VIII and [[The Forsaken Claus - Stat Block]] › Roster and sources (precedence) establish both. *Suggestion:* replace the two bullets with links to those sections.
5. **Contradiction: banked ability increases on the record.** [[Knowledge Progression Record]] (draft) keeps "earned/applied" increases and "unused ability score entitlements". [[Knowledge Rewards and Balancing]] › Permanent rewards says nothing over the caps is banked. *Suggestion:* change the header to applied increases only, and add a field for the shared fallback.
6. **Contradiction: catalog status line.** [[Library Catalog]] lists all 30 full texts and points to the established [[Manuscript Mastery]], but its "Development status" line says the full manuscripts don't exist; [[DM Guide]] › 11 — Knowledge, Clues and Handouts still says "planned". *Suggestion:* update the status line to cover only artwork and the battle map.
7. **Contradiction: superseded relic notes.** [[Relic mastery]] and [[Relic Knowledge System]] still call the relic stages and powers proposed, with charges pending. [[Relic Knowledge and Mastery]] › Virtue mastery unlocks Identified "through research", while › Shared sacred relic rules needs manuscript Stage III. *Suggestion:* label the older text as design history and point to the shared rules.
8. **Ambiguous: skill gained on the no-roll route.** 21 of the 22 feats that grant "proficiency in the skill used" at Stage III don't say which skill applies when the stage succeeds through the alternative route in [[Ancient Knowledge Progression]] › Study and checks. [[Keeper of Sacred Severance]] is the only exception. *Suggestion:* adopt that feat's wording for all of them (the hero picks one listed skill).
9. **Ambiguous: studying during a rest.** [[Rest, Death and Defeat]] › Rest allows ordinary reading during a long rest but bars counting time twice. [[Ancient Knowledge Progression]] › Study and checks says a study block isn't a short rest. Neither says whether a Stage III study block may happen during a long rest. *Suggestion:* allow Stage II reading only, and keep Stages III–V outside rests.
10. **Gap: relic charge freeze recorded only in the audit.** [[Consistency Audit]] › Relics, knowledge and NPCs freezes the charges of a relic that is unavailable. [[Relic Knowledge and Mastery]] › Shared sacred relic rules, the five relic notes and [[Final Chapters - DM Procedure]] › Relics through the transformation don't repeat it, and no note covers once-per-long-rest limits. *Suggestion:* add the freeze to the shared rules and say that per-rest limits freeze with it.
11. **Gap: relics between the fight and custody.** [[The Forsaken Claus - Stat Block]] › The Pentacle of Corruption secures purified relics only until the encounter resolves. [[Final Chapters - DM Procedure]] › Relic custody doesn't say who holds them, or whether they can be used or recharged, until custody is decided. Its relic-state list also has no value for the default, village custody, which The Future of Christmas names. *Suggestion:* add a "held pending custody" rule and a village-custody state.
12. **Ambiguous: dormant weapons after a kill.** [[Final Chapters - DM Procedure]] › A, The Last Gift (aftermath: restore or neutralize) and › Relic custody (sealing a neutralized vessel is possible after a kill) allow neutralizing. › Chapter VIII Stage II and Silence the Corrupted Resonance in [[Final Encounter and Recovery - Area Events]] give the kill route only purification. *Suggestion:* either add the isolation option to the kill route or remove "neutralize" and "seal" from it.
13. **Ambiguous: relic recovery wording.** [[Bell of Joy]], [[Lantern of Warmth]], [[Gift of Generosity]] and [[Heart of Love]] › Relic advancement say "after defeating" the guardian. The district Area Events (for example The Heart of Love) and [[Campaign Chapters]] › Default party and advancement (when to award) accept any valid victory; [[Star of Hope]] already says "resolving". *Suggestion:* use "resolving by any valid victory" in all five.
14. **Gap: no per-hero relic stage record.** [[Relic Knowledge and Mastery]] › Shared sacred relic rules tracks relic stages per character. [[Knowledge Progression Record]] says to track them separately but has no field, and [[Final Chapters - DM Procedure]] › Preparing for the Rite (readiness ledger) and › Campaign state (persistent records) don't list them. *Suggestion:* add a five-row relic-stage table to the record.
15. **Gap: missing Claus encounter states.** [[Final Chapters - DM Procedure]] › Campaign state has no labels for "held by the network" or suspended redemption, and "Santa is contained" doesn't distinguish nonlethal from environmental containment. The event record for The Forsaken Claus doesn't track each hero's once-per-point manuscript advantage. *Suggestion:* add the two states, a containment-type field and an advantage-used field.
16. **Ambiguous: purification loss to 0 before the fifth point.** [[Final Chapters - DM Procedure]] › Chapter VII (resolution priority) calls it containment, [[The Forsaken Claus - Stat Block]] › The Pentacle of Corruption says "defeated and held", and The Fate of Saint Nicholas says "held by the network". *Suggestion:* record it as "Santa is contained" (held type) and state that the banishment path is open.
17. **Ambiguous: "fate settled".** [[Final Chapters - DM Procedure]] › The Rite of Returning Stars, The Future of Christmas and A Wonderland Remembered ([[Winter Wonderland Village - Area Events]]) all need Nicholas's fate settled. The Future of Christmas says containment alone doesn't complete the campaign, but no note defines "settled". *Suggestion:* define it as killed, cleansed or banished.
18. **Ambiguous: attacking a contained Nicholas.** [[Final Chapters - DM Procedure]] › C, The Winter Yet to Come allows the kill ending after containment "if legally resolved". No note says how attacks and damage apply to him while he is suspended, or unconscious and stable, inside the pentacle. *Suggestion:* state the 2014 rules for an unconscious target and say whether the suspension blocks attacks.
19. **Gap: regular creature pursuit.** [[Rest, Death and Defeat]] › Retreat and persistence covers opportunity attacks but not pursuit. Guardians and bosses are bound to their arenas; regular creatures have no general rule apart from specific powers such as the [[Ice Revenant]]'s. *Suggestion:* state that regular creatures don't leave their room or area unless their note says otherwise.
20. **Gap: carrying downed heroes.** No note governs moving an unconscious hero during a withdrawal. [[Combat Validation Record]] › Adaptive recovery assumed it, and › Recovery sensitivity lists it as not modeled. *Suggestion:* point to the ordinary 2014 rules for carrying and dragging, and state the movement cost.
21. **Ambiguous: who counts as eligible for a milestone.** [[Campaign Chapters]] › Default party and advancement (who advances) doesn't define "eligible participating hero". *Suggestion:* heroes who are alive and in the party when the award is made; a replacement takes the party level instead.
22. **Ambiguous: Chapter VIII milestone on the banishment route.** [[Consistency Audit]] › Advancement awards it for removing the binding and completing Chapter VIII, [[Campaign Chapters]] for completing Chapter VIII, and [[Final Chapters - DM Procedure]] › Conclusion and rewards for removing the binding. *Suggestion:* award it when the village is free, on every route.
23. **Ambiguous: a replacement hero's XP.** [[Campaign Encounter and Advancement Budget]] › Advancement (XP option) defers to [[Rest, Death and Defeat]] › Character death (replacement heroes), which sets only a level. *Suggestion:* the replacement starts at the XP threshold for the party's level.
24. **Ambiguous: delayed departure.** [[Final Chapters - DM Procedure]] › The Rite of Returning Stars and Farewell to the First Keeper allow "delay", but neither says whether the gateway can reopen later or how "the campaign is resolved" records a delaying hero. *Suggestion:* record the delay as a choice and allow a later ten-minute activation while the network stands.
25. **Gap: no field for catalog references.** [[Library Discovery Roll]] › Duplicates and the [[Archives of Eternal Winter - Area Events]] rewards build toward a three-reference targeted search, but neither [[Knowledge Progression Record]] nor the session record in [[DM Guide]] › 14 — VTT Administration and Session Records has an explicit field for the party's count (the session record lists only general "research progress"). *Suggestion:* add a party-level catalog-reference count to the session record.

### Unresolved abstractions

- **Safe place.** Whether a place is safe to rest in depends on the DM judging whether a credible immediate threat remains ([[Rest, Death and Defeat]] › Rest; [[Chapters II-VIII - DM Outline]] › Recovery checkpoints). The validation modeled it only as a one-hour walk back.
- **A party down but stable.** The outcome for a party that is entirely down but stable is left to circumstances, especially against bound guardians and the Claus ([[Rest, Death and Defeat]] › Total party defeat).
- **Banishment destination.** "A suitable destination identified" has no identification procedure ([[Final Chapters - DM Procedure]] › C, The Winter Yet to Come).
- **Entrusting a relic.** "Village foundation shown stable without it" has no test ([[Final Chapters - DM Procedure]] › Relic custody).
- **Validation simplifications.** The three-withdrawal cap, replacements of the same class at fixed points, carrying downed heroes, and relic charges and manuscript benefits not being modeled ([[Combat Validation Record]] › Adaptive recovery; › Recovery sensitivity) remain documented simulation limits, not rules.

**Text-only corrections made 2026-12-12** (owner-approved planning recommendation 2026-12-12; documentation reconciliation only, no mechanical change): finding 1 (the Claus and Morvanna stat blocks and [[Celestial Vault]] now point to [[Rest, Death and Defeat]]); 2 (the audit's kept lock and current HP, restated in [[Rest, Death and Defeat]] and [[Final Chapters - DM Procedure]]); 3 (the procedure links the adopted schedule in [[Campaign Chapters]]); 4 ([[DM Guide]] section 16 links Chapter VIII and the Crown's established location); 5 ([[Knowledge Progression Record]] records applied increases only and has a shared-fallback field); 6 ([[Library Catalog]] status line and [[DM Guide]] section 11); 7 in part ([[Relic mastery]] and [[Relic Knowledge System]] marked design history; the Identified-stage prerequisite conflict inside [[Relic Knowledge and Mastery]] waits for the findings review); 13 (four relic notes now say the relic is recovered after resolving the guardian encounter by any valid victory). Every other finding waits for the findings review.

**Findings review, part 1 corrections (2026-12-12)**: owner-approved planning recommendation 2026-12-12, applied to the notes; 7b ([[Relic Knowledge and Mastery]] › Virtue mastery now ties Identified to manuscript Stage III under the shared rules); 8 (the 21 other Stage III feats now let alternate routes pick one listed skill, as [[Keeper of Sacred Severance]] does); 9 ([[Rest, Death and Defeat]] › Rest and [[Ancient Knowledge Progression]] › Study and checks allow Stage II reading in a long rest and keep Stages III–V outside rests); 10 ([[Relic Knowledge and Mastery]] › Shared sacred relic rules freezes charges, recharge and per-rest limits outside custody, citing the audit); 11 ([[Final Chapters - DM Procedure]] › Relics through the transformation and › Relic custody add Held Pending Custody and Village Custody; [[The Forsaken Claus - Stat Block]] › The Pentacle of Corruption points there); 12 ([[Final Chapters - DM Procedure]] › A, The Last Gift and the Relic custody Seal row leave purification as the only kill-route resolution); 14 ([[Knowledge Progression Record]] has a five-row relic-stage table); 15 ([[Final Chapters - DM Procedure]] › Campaign state adds the held-by-the-network and suspended-redemption states and a containment-type field; The Forsaken Claus in [[Final Encounter and Recovery - Area Events]] records each hero's per-point manuscript advantage); 16 ([[Final Chapters - DM Procedure]] › Chapter VII, [[The Forsaken Claus - Stat Block]] and The Fate of Saint Nicholas record it as "Santa is contained", type held, with banishment open); 17 ([[Final Chapters - DM Procedure]] › The Rite of Returning Stars defines "fate settled"; The Future of Christmas and A Wonderland Remembered in [[Winter Wonderland Village - Area Events]] link it); 18 ([[Final Chapters - DM Procedure]] › C, The Winter Yet to Come: no attacks or damage while suspended, and the kill route needs the containment released first); 19 ([[Rest, Death and Defeat]] › Retreat and persistence keeps regular creatures in their encounter area); 20, as changed ([[Rest, Death and Defeat]] › Retreat and persistence points moving a downed hero to the 2014 grapple, dragging and carrying rules); 21 ([[Campaign Chapters]] › Default party and advancement defines eligibility and replacement milestones); 22 ([[Consistency Audit]] › Advancement, [[Campaign Chapters]] and [[Final Chapters - DM Procedure]] › Conclusion and rewards award the Chapter VIII milestone once when the binding is removed); 23 ([[Campaign Encounter and Advancement Budget]] › Advancement and [[Rest, Death and Defeat]] › Character death start a replacement at the party level's minimum XP); 24 ([[Final Chapters - DM Procedure]] › The Rite of Returning Stars and Farewell to the First Keeper in [[Sanctum of the First Star - Area Events]] record a delay as a choice and allow a later activation); 25 ([[DM Guide]] › 14 session record adds the party's catalog-reference count). Follow-up to 18 (decided the same day): the kill route after containment is closed; a contained or suspended Nicholas can't be attacked, damaged or deliberately released, and only cleansing or lawful banishment remain ([[Final Chapters - DM Procedure]] › C, The Winter Yet to Come).

## Manuscript reward validation (Calculated)

Status: Calculated, analytic review, findings only, no mechanical change (owner-approved planning recommendation 2026-12-12)

**Method.** Each of the thirty mastery feats listed in [[Manuscript Mastery]] was read in full and its cumulative Stage III–V rewards were valued at character levels 1, 5, 11 and 17, for a martial hero (weapon user, knowledge spellcasting modifier +0 to +1) and a spellcaster (knowledge modifier +3 at level 1, +4 at 5, +5 at 11 and 17), following the "Review and playtesting" method of [[Knowledge Rewards and Balancing]]. "Without knowledge" means only the permanent rewards (ability increase, skill proficiency or the shared fallback). "With knowledge" means the manuscript is prepared: its cantrip, its one leveled spell (once per long rest, subject to the level gates of [[Universal Knowledge Spellcasting]]), its Stage IV and V abilities and its narrow research advantage. The yardstick is a 2014 handbook feat: a full feat is worth about a +2 increase, and a half feat about +1 plus a minor benefit. In numbers, +2 to a martial's attack ability adds about 1.1 damage per attack per round; over about 18 combat rounds per long rest that is roughly **20 / 40 / 60 / 65** points of damage at levels 1 / 5 / 11 / 17, and that figure is used as one "feat" of damage dealt or damage prevented. Healing is compared with the handbook's healing feat, spells with a once-per-day spell from the handbook's spell-learning feat. Each cell is rated against that yardstick for the hero who has mastered the book and still receives its permanent rewards (the first four increases and first two skills): **U** Under (below a half feat), **B** In band (half to about one feat), **S** Strong (clearly above one feat, or a capability the class does not have yet at that level), **O** Over (above about one and a half feats, or overshadowing a class feature). Cells read martial/caster. Monster scaling was not changed, as the rules note requires.

**Without knowledge (all thirty).** The permanent package is one +1 increase plus one skill proficiency (28 feats) or a +1 increase only ([[Primordial Attunement]], [[Architect of Harmony]]). That is a half feat: **In band** while the hero is within the caps (first four increases, first two skills), and **Under** once the caps are spent, because further awards become the single shared research fallback. The study time is the same for every book: 90 minutes minimum (reading, study, reflection) plus two in-play demonstrations; a failed comprehension check costs 30 minutes with a tutor or 60 minutes alone and then succeeds, so the comprehension DC (12–18) only adds time and never blocks mastery. Real pacing comes from discovery, access to the Restricted Archives and the demonstration scenes.

| Manuscript | Feat | Permanent rewards | Prepared rewards | L1 | L5 | L11 | L17 | Note |
|---|---|---|---|---|---|---|---|---|
| [[The Codex of the Five Realms]] | [[Realmwalker]] | +1 Int/Wis; Arcana | *misty step* 1/LR (from L3); Passage of the Five Realms (bonus action, +10 ft, ignore difficult terrain, 1/LR); gateway advantage | B/B | B/B | B/B | B/B | DC 14. Prepared package about a quarter feat from L3, near zero at L1. |
| [[The Chronicles of the First Winter]] | [[Keeper of History]] | +1 Int/Wis; History | Historical Recall (+1d4 History/Investigation, 1/LR); Echo of the Ancient Oath (bonus action, advantage on one attack or save vs an eligible creature, 1/LR); emblem advantage | B/B | B/B | B/B | B/B | DC 12. Prepared package about 0.1 feat; Under once caps are spent. |
| [[Before the First Christmas]] | [[Primordial Attunement]] | +1 Con/Wis (no skill) | *produce flame* at will; *absorb elements* 1/LR; Shelter of the Primordial Winter reduction 1d6/2d6/3d6/4d6 + PB = 5.5 / 10 / 14.5 / 20 (applied before resistance) | B/B | B/B | B/B | B/B | DC 13. Reduction ≈ 0.28 / 0.25 / 0.24 / 0.31 feat; only reduction that follows the handbook order and bars combining. |
| [[The Testament of the Five Virtues]] | [[Bearer of the Sacred Virtues]] | +1 Wis/Cha; Religion or Insight | *light* at will; Sacred Resolve (reroll a failed fear save, 1/LR); Covenant (action, ally temp HP = level + PB: 3 / 8 / 15 / 23, plus advantage on next charm/fear save, 1/LR) | B/B | B/B | B/B | B/B | DC 12. Covenant costs an action; best used just before a fight. |
| [[The Chronicles of the First Keeper]] | [[Ancient Scholar]] | +1 Int/Wis; Investigation | *comprehend languages* 1/LR; Counsel of the First Keeper (reaction, ally rerolls a failed knowledge check, 1/LR); inscription advantage | B/B | B/B | B/B | B/B | DC 13. No combat value; Under once caps are spent. |
| [[The Architects of the Sacred Star]] | [[Architect of Harmony]] | +1 Int/Con (no skill) | *mending* at will; *detect magic* 1/LR; Harmonic Intervention (action interaction as a bonus action + 1d4/1d6/1d6/1d8, uses 1/1/2/2) | B/B | B/B | B/B | B/B | DC 14. Saves one action per use in eligible encounters (about 13 / 24 / 33 martial damage of action value at L5 / 11 / 17). |
| [[The Forgotten Kingdoms of Winter]] | [[Keeper of Lost Knowledge]] | +1 Int/Wis; Nature | *identify* 1/LR (priced component); Secrets of the Forgotten Forge (reaction, +1d6/2d6/3d6/4d6 + PB = 5.5 / 10 / 14.5 / 20 on a hit vs a studied construct or object, 1/LR) | B/B | B/B | B/B | B/B | DC 13. Same numbers as Shelter, but only vs researched constructs. |
| [[The Legacy of Saint Nicholas]] | [[Champion of Christmas]] | +1 Wis/Cha; Persuasion or Insight | *guidance* at will; *heroism* 1/LR; Gift of Saint Nicholas (reaction after a miss or failed save, +1d4/1d6/1d8/1d10, 1/LR) | B/B | B/B | B/B | B/B | DC 12. Converts roughly a third to a half of near misses; no class feature overshadowed (one use vs a bard's several). |
| [[The Grimoire of Eternal Frost]] | [[Frostbound Keeper]] | +1 Con/Wis; skill used | *absorb elements* 1/LR; Enduring Winter (reaction, self, cold only, PB + Con = about 4 / 5 / 7 / 9, after resistance, 1/LR) | B/B | B/B | B/B | B/B | DC 12. Duplicates *absorb elements* with [[Primordial Attunement]]; no level gate written for Enduring Winter. |
| [[The Book of Shattered Bonds]] | [[Keeper of Broken Chains]] | +1 Int/Wis; skill used | *lesser restoration* 1/LR (from L3); Severing Resolve (reaction, reroll own failed save vs charmed/frightened/paralyzed/restrained, 1/LR) | B/B | B/B | B/B | B/B | DC 14. No level gate written; no "one reroll" limit written. |
| [[The Celestial Atlas]] | [[Celestial Wayfinder]] | +1 Int/Dex; skill used | *misty step* 1/LR (from L3); Guiding Constellation (+PB to one navigation check, 1/LR) | B/B | B/B | B/B | B/B | DC 13. Duplicates *misty step* with [[Realmwalker]]; Under once caps are spent; no level gate written. |
| [[The Laws of Elemental Harmony]] | [[Master of Five Currents]] | +1 Int/Wis; skill used | *protection from energy* 1/LR (from L5, 1 hour); Harmonic Intercession (reaction, 30 ft, 2d6 + PB = 9 / 10 / 11 / 13, after resistance, 1/LR) | B/B | S/S | B/B | B/B | DC 15. At L5 an hour of resistance plus 10 off a hit is about 1.1–1.2 feats in an elemental district; does not scale, so [[Primordial Attunement]] (common) outscales it from L11. |
| [[The Ashen Covenant]] | [[Keeper of Lingering Echoes]] | +1 Int/Wis; skill used | *locate object* 1/LR (from L3); Echo of Origin (1 minute, one fact about past magic, 1/LR) | B/B | B/B | B/B | B/B | DC 13. Investigation only; Under once caps are spent; no level gate written. |
| [[The Alchemy of Enchantment]] | [[Master of Living Runes]] | +1 Int/Dex; skill used | *magic weapon* 1/LR (from L3, 1 hour); Runic Precision (+PB to one weapon attack roll after rolling, 1/LR) | B/B | B/B | B/B | B/B | DC 13. *Magic weapon* worth about +1.5 damage per round for an hour at L5 (martial); fades once magic weapons are common; no level gate written. |
| [[The Arcana of Emotion]] | [[Guardian of the Living Spirit]] | +1 Wis/Cha; skill used | *beacon of hope* 1/LR (from L5); Spiritual Reassurance (reaction, creature within 30 ft rerolls a failed charm/fear save, 1/LR) | B/B | B/B | B/B | B/B | DC 15. Reroll can follow another manuscript's reroll (see Finding 4). |
| [[The Testament of the First Star]] | [[Bearer of the First Light]] | +1 Wis/Con; skill used | *heroism* 1/LR; Unyielding Hope (reaction, reroll a failed death save, 1/LR) | B/B | B/B | B/B | B/B | DC 14. Duplicates *heroism* with [[Champion of Christmas]]; temp HP per turn equals the knowledge modifier (0–1 for a martial). |
| [[The Hymns of Eternal Joy]] | [[Keeper of Eternal Joy]] | +1 Cha/Wis; skill used | *calm emotions* 1/LR (from L3); Shared Celebration (bonus action, ally gains a d8 for 1 minute, 1/LR) | B/B | B/B | B/B | B/B | DC 14. A d8 at L1 is larger than a level 1 bard's d6, but one use against the bard's several; no overshadow. |
| [[The Scriptures of the Eternal Hearth]] | [[Keeper of the Eternal Hearth]] | +1 Con/Wis; skill used | *sanctuary* 1/LR; Shelter from the Storm (reaction, fire/cold, 1d8 + PB = 6.5 / 7.5 / 8.5 / 10.5, after resistance, 1/LR) | B/B | B/B | B/B | B/B | DC 13. No cross-manuscript reduction limit written. |
| [[The Covenant of Giving]] | [[Steward of Abundance]] | +1 Int/Cha; skill used | *aid* 1/LR (from L3, +5 max HP to three for 8 hours); Shared Opportunity (bonus action, ally's reaction moves half speed or Helps, 1/LR) | B/B | B/B | B/B | B/B | DC 13. *Aid* = 15 party hit points per long rest. |
| [[The Chronicles of the Sacred Heart]] | [[Guardian of Sacred Bonds]] | +1 Wis/Con; skill used | *prayer of healing* 1/LR (from L3); Compassionate Renewal (reaction, +2 × PB = 4 / 6 / 8 / 12 to one healed ally, 1/LR) | B/B | B/B | B/B | B/B | DC 13. Prayer at L5 ≈ 2d8 + 3 = 12 each, about 60 for five heroes per long rest, about half of what the handbook's healing feat gives over two short rests. |
| [[Spirits Beyond the Veil]] | [[Warden of the Veil]] | +1 Wis/Int; skill used | *protection from evil and good* 1/LR; Steadfast Spirit (+1d4 to a fear save, 1/LR) | B/B | B/B | B/B | B/B | DC 12. Under once caps are spent. |
| [[The Beasts of the Howling Winds]] | [[Warden of the Northern Winds]] | +1 Dex/Wis; skill used | *longstrider* 1/LR; Anchored Footing (reaction, reduce forced movement by 10 ft, 1/LR) | B/B | B/B | B/B | B/B | DC 12. Under once caps are spent. |
| [[Children of the Eternal Flame]] | [[Warden of Sacred Embers]] | +1 Con/Int; skill used | *fire bolt* at will (1d10/2d10/3d10/4d10); Extinguishing Hand (bonus action, end one ignition effect, 1/LR) | B/B | B/B | B/B | B/B | DC 12. A martial's *fire bolt* hits at PB + 0–1, below a bow; mostly caster value. |
| [[Constructs of the Golden Kingdom]] | [[Warden of the Golden Foundry]] | +1 Str/Int; skill used | *shield of faith* 1/LR; Mechanism Breaker (+1d4 to a restraint or mechanism check, 1/LR) | B/B | B/B | B/B | B/B | DC 12. Only book offering Strength; Under once caps are spent from L5. |
| [[Creatures of the Frozen Depths]] | [[Warden of the Living Waters]] | +1 Wis/Con; skill used | *jump* 1/LR; Unbroken Fellowship (bonus action, remove one cold/ice speed reduction from an ally, 1/LR) | B/B | B/B | B/B | B/B | DC 12. Under once caps are spent. |
| [[The Inversion of Virtue]] | [[Guardian of the Unbroken Spirit]] | +1 Int/Wis/Cha; skill used | *greater restoration* 1/LR (from L9, 100 gp component); Severance of the Intrusive Will (action, ends 1 / 1 / 2 / 2 charm, fear or emotional-incapacitation effects, then advantage (immunity at L17) for 1 minute, 1/LR) | B/B | B/B | S/B | S/S | DC 16. A 5th-level spell for a martial at L9–11; Severance has no limit on the power of the effect it ends (Finding 5). |
| [[The Grimoire of the Black Star]] | [[Sentinel of the Black Star]] | +1 Int/Wis/Cha; skill used | *resilient sphere* 1/LR (from L7); Black Star Aegis (reaction, psychic 2d6/3d6/4d6/5d6 + PB = 9 / 13.5 / 18 / 23.5, plus advantage on mental saves until your next turn, 1/LR) | B/B | B/B | S/B | B/B | DC 16. Aegis ≈ 0.45 / 0.34 / 0.30 / 0.36 feat; a 4th-level control spell for a martial at L7–11. |
| [[The Anatomy of a Curse]] | [[Examiner of Enduring Afflictions]] | +1 Int/Wis/Con; skill used | *remove curse* 1/LR (from L5); Seal of Containment (action, concentration, suppress 1 / 1 / 2 / 2 curse manifestations for 1 min / 10 min / 10 min / 1 hour, 1/LR) | B/B | B/B | B/B | B/B | DC 17. Value depends on how often ordinary curses appear. |
| [[The Realm Beyond the Veil]] | [[Guardian of the Uncharted Horizon]] | +1 Int/Wis/Cha; skill used | *dimension door* 1/LR (from L7); Anchor of the Present Realm (reaction, 15 / 30 / 60 / 90 ft, negate one involuntary teleport or plane shift, 1/LR) | B/B | B/B | S/B | B/B | DC 17. A 4th-level escape spell for a martial at L7–11; Anchor can negate a banishment on an ally. |
| [[The Severance of Sacred Power]] | [[Keeper of Sacred Severance]] | +1 Int/Wis/Cha; skill used | *dispel magic* 1/LR (from L5, check without proficiency above 3rd level); Sever the Sacred Bond (action, concentration, suppress one known item property, 30 / 30 / 60 / 90 ft, 1/LR) | B/B | B/B | B/B | B/B | DC 18. Sever depends on enemies using magic items. |

**Cell totals (240 cells):** 233 In band, 7 Strong, 0 Under, 0 Over. **Once the permanent caps are spent** (the realistic case for a hero's fifth and later book), the prepared package alone is Under for eight feats: [[Keeper of History]], [[Ancient Scholar]], [[Celestial Wayfinder]], [[Keeper of Lingering Echoes]], [[Warden of the Veil]], [[Warden of the Northern Winds]], [[Warden of the Golden Foundry]] (from L5) and [[Warden of the Living Waters]]. No single feat overshadows a class feature at any tested level. The nearest overlaps are a bard's Bardic Inspiration (Shared Celebration's d8 at level 1; Gift of Saint Nicholas's d10 at 17), a Battle Master's Precision Attack (Runic Precision), a thief's Fast Hands (Harmonic Intervention) and a paladin's Aura of Courage (Severance at 17). Each manuscript version is once per long rest, against the class version's repeated uses.

### Shared limits

- **+4 increase cap and score 20.** Thirty +1 awards exist against a cap of four, so 26 awards per hero become the shared fallback. Which abilities the books offer is uneven: Strength 1 book ([[Warden of the Golden Foundry]]), Dexterity 3, Constitution 9, Charisma 9, Intelligence 19, Wisdom 24. A Strength-based martial can raise its attack ability by at most +1, while an Intelligence, Wisdom or Charisma caster can put all four into its casting ability from four common books (for example [[Realmwalker]], [[Keeper of History]], [[Ancient Scholar]], [[Keeper of Lost Knowledge]]; DCs 12–14). A level 1 caster at 16 could reach 20 within the first few levels, which is +2 to spell attack and save DC, two class ASIs early. At level 17 many primary abilities are already 20, so later awards go to Constitution or Wisdom, or become the fallback.
- **"No repeat awards."** The wording in [[Knowledge Rewards and Balancing]] can be read as "each book once" (as [[Ancient Knowledge Progression]] says) or "no ability raised twice". Under the second reading the caster example above stops at +1 to any one ability. The two readings differ by up to +1 modifier (5% on every attack or save DC) for the whole campaign.
- **Two skills.** 28 of the 30 feats award a skill (stage III in 26 of them, stage V in [[Bearer of the Sacred Virtues]] and [[Champion of Christmas]]), so the cap is reached after two books. For books 09–30 the skill is "the skill used" for the check, so a hero who uses a skill they already have gets the fallback. That pushes players to use skills they are not proficient in, which is harmless.
- **Prepared count against the shared spell budget.** Every manuscript has exactly one leveled spell at once per long rest, so the most leveled knowledge castings a hero can use in a day equal the prepared count: 2 / 2 / 3 / 4 at levels 1 / 5 / 11 / 17. The budget (proficiency bonus) is 2 / 3 / 4 / 6. **The budget never binds** under the current thirty specifications; at level 1 the two numbers are equal (2), so it is exactly enough.
- **Advantage and identical effects.** The advantage sources ([[Keeper of History]], [[Bearer of the Sacred Virtues]], [[Guardian of the Unbroken Spirit]], [[Sentinel of the Black Star]] and the narrow research advantages) all fall under the "advantage does not stack" default; no problem was found. Identical named effects: three spells are granted by two books each (*misty step* by [[Realmwalker]] and [[Celestial Wayfinder]]; *absorb elements* by [[Primordial Attunement]] and [[Frostbound Keeper]]; *heroism* by [[Champion of Christmas]] and [[Bearer of the First Light]]). The notes do not say whether a hero who prepares both books gets two castings per long rest (Finding 3).
- **Reactions.** Fourteen of the feats rely on a reaction for at least one benefit. A single hero can use only one per round, which limits stacking by one hero. Different heroes can each spend a reaction on the same roll or the same damage instance (Findings 1, 2 and 4).
- **Rewards requirement.** No feat awards increases, mastery, charges or powers for defeating creatures. Creature-linked benefits ([[Keeper of History]], [[Keeper of Lost Knowledge]]) need prior research and are prepared abilities. The +4 / 20 / two-skill wording matches the audit's rewards rule; the manuscript reward finding stays open until these findings are decided and the rewards are playtested.

### Worst combination

- **Level 5 (two prepared, budget 3).** Elemental defense: [[Master of Five Currents]] + [[Primordial Attunement]]. That is one hour of *protection from energy*, *absorb elements* on one hit (about 14 off a 28-point area spell), Shelter 10 and Intercession 10, plus *produce flame*. Two of three budget castings are used. In a single-element district that prevents roughly 50–55 hit points per long rest (assuming 40 points of the warded type taken under *protection from energy*), about 1.3 feats from preparation alone, more than a level 5 fighter's 44 hit points. Support alternative: [[Guardian of Sacred Bonds]] + [[Steward of Abundance]] gives about 60 healing plus 15 maximum hit points per long rest, about the value of two 2nd-level cleric slots. Adding the full permanent caps (+4 increases ≈ two feats, two skills ≈ two-thirds of a feat), a level 5 hero can carry about **four feat-equivalents** from knowledge against the one ASI a level 5 character normally has. **Strong**, and **Over** in the single-element case with all caps used.
- **Level 11 (three prepared, budget 4).** [[Guardian of the Unbroken Spirit]] + [[Sentinel of the Black Star]] + [[Guardian of the Uncharted Horizon]] gives *greater restoration* (5th), *resilient sphere* (4th) and *dimension door* (4th), each once per long rest, plus Severance (two effects), Aegis (18 psychic off and advantage on mental saves) and Anchor (60 ft). That uses three of four budget castings. For a martial this is more than any subclass spellcasting has at 11: an Eldritch Knight or Arcane Trickster casts 2nd-level spells at 11, gets 4th at 19 and never gets 5th, and paladins and rangers reach 4th at 13 and 5th at 17. It is not a replacement for those features, because they have many slots and these are three single castings. For a full caster it is about three extra high-level castings against about six 4th–6th slots. **Strong** (martial), **In band** (caster). Elemental alternative: [[Primordial Attunement]] + [[Master of Five Currents]] + [[Keeper of the Eternal Hearth]] gives one hero 14.5 / 11 / 8.5 off three separate hits (one reaction per round), about 34 hit points, 0.6 feat.
- **Level 17 (four prepared, budget 6).** The level 11 set plus [[Master of Five Currents]] or [[Keeper of Sacred Severance]] uses four of six castings. Aegis 23.5, Severance grants immunity for one minute, and Anchor reaches 90 ft. Against a level 17 baseline (a fighter with six or seven ASIs, a wizard with 9th-level slots) this is **In band** for casters and **Strong** for martials. Party-wide stacking is the bigger risk (Findings 1 and 4).

### Findings

1. **Damage-reduction order and stacking are inconsistent** ([[Primordial Attunement]], [[Frostbound Keeper]], [[Master of Five Currents]], [[Keeper of the Eternal Hearth]], [[Sentinel of the Black Star]]). Primordial applies its reduction before resistance, as the handbook does for other modifiers, and bars combining with another manuscript reduction. The other four apply after resistance and have no combining limit. Evidence: a 28-point fire hit on a resisting target leaves (28 − 10) ÷ 2 = 9 with Shelter, but 28 ÷ 2 − 10 = 4 with Intercession. At level 11, a 45-point cold hit on a creature under *protection from energy* goes 22 → 11 (Intercession, one hero) → about 2.5 (Shelter from the Storm, a second hero). *Suggestion for later decision:* use one order (the handbook's) and copy the Blessing of Warmth rule from [[Leyline Restoration]] ("never combines with another manuscript, relic or blessing damage reduction against the same damage instance") into all five feats.
2. **Bonus-die and flat-bonus stacking are stated unevenly** ([[Champion of Christmas]], [[Warden of the Veil]], [[Warden of the Golden Foundry]] bar another manuscript bonus die; [[Keeper of Eternal Joy]] bars only bardic, Bell and Chorus dice; [[Master of Living Runes]] and [[Celestial Wayfinder]] add a flat proficiency bonus with no limit). Evidence: at level 17, Runic Precision (+6) and Shared Celebration (d8, average 4.5) can land on one attack roll for +10.5. *Suggestion for later decision:* one shared sentence in [[Knowledge Rewards and Balancing]]: at most one manuscript numerical bonus per d20 roll, matching the Foundation Blessing stacking rule.
3. **Duplicate spells across books** (*misty step*: [[Realmwalker]], [[Celestial Wayfinder]]; *absorb elements*: [[Primordial Attunement]], [[Frostbound Keeper]]; *heroism*: [[Champion of Christmas]], [[Bearer of the First Light]]). The notes say a feat "grants no duplicate casting use" and that a mastery feat does not duplicate an earlier spell, but not whether two prepared books each give a casting. Evidence: if they do, a level 5 hero gets 2 *absorb elements* per long rest (budget 3 allows it). If they don't, the second book's Stage IV reward is worth nothing to a hero who has the first. *Suggestion for later decision:* state that each book's casting is separate (budget still applies), or that a duplicate spell gives no extra casting, and say which.
4. **Reroll stacking is only limited in two feats** ([[Bearer of the Sacred Virtues]] and [[Ancient Scholar]] forbid a second reroll; [[Keeper of Broken Chains]], [[Guardian of the Living Spirit]] and [[Bearer of the First Light]] do not). Evidence: a hero with a 50% chance to fail a fear save can reroll with Severing Resolve and then take an ally's Spiritual Reassurance, so the failure chance drops to 12.5% instead of 25%. *Suggestion for later decision:* one manuscript reroll per roll, written once in [[Knowledge Rewards and Balancing]].
5. **Severance of the Intrusive Will has no power limit** ([[Guardian of the Unbroken Spirit]]). From level 1, an action ends one charm or fear effect of any strength with no check, two at level 11. Ending a spell in [[Keeper of Sacred Severance]] needs a check against DC 10 + spell level above 3rd. The phrase "incapacitated by magical emotional influence" is not defined. Evidence: at level 11 it can end two high-level charm effects on one ally once per long rest, which a paladin's Cleansing Touch only does from level 14. *Suggestion for later decision:* give the same check as the book's *dispel magic* for effects above 3rd level, and list what counts as emotional incapacitation.
6. **Ability choices favour casters** (all thirty feats). Evidence: Strength is offered once, Dexterity three times, and Intelligence, Wisdom or Charisma 19–24 times. A level 5 caster can carry +2 to its casting modifier from knowledge while a Strength martial gets at most +1 to its attack ability. The "No repeat awards" wording is ambiguous (see Shared limits). *Suggestion for later decision:* settle the reading. If parity is wanted, let each knowledge increase go to "the listed ability or the hero's highest class ability" without changing the +4 / 20 caps.
7. **Low-level stacking of permanent rewards** (the system, not one feat). Evidence: study takes 90 minutes plus two demonstrations per book, so four common books can be mastered early. +4 increases (about two feats) plus two skills (about two-thirds of a feat) plus two prepared books (about one feat) is about four feat-equivalents at level 5, against one class ASI. *Suggestion for later decision:* either accept this as the campaign's intended second path (the progression note says it supplements normal advancement), or pace the increases (for example at most +2 before level 5); playtest before choosing.
8. **Missing level gates on Stage V abilities** ([[Frostbound Keeper]], [[Keeper of Broken Chains]], [[Celestial Wayfinder]], [[Master of Five Currents]], [[Keeper of Lingering Echoes]], [[Master of Living Runes]]). These six feats state activation, range, uses and recharge, but not the character-level gate that the other twenty-four write out ("available from character level 1" or "minimum level 1"). [[Frostbound Keeper]], [[Keeper of Broken Chains]], [[Celestial Wayfinder]] and [[Keeper of Lingering Echoes]] also omit the "no concentration" statement. The "Future manuscripts must specify…" checklist asks for level gates and stacking. *Suggestion for later decision:* add "minimum level 1; no concentration" and the shared stacking sentences from Findings 1, 2 and 4.
9. **The shared spell budget never binds** ([[Universal Knowledge Spellcasting]] with all thirty feats). Evidence: prepared leveled castings 2 / 2 / 3 / 4 against a budget of 2 / 3 / 4 / 6 at levels 1 / 5 / 11 / 17. *Suggestion for later decision:* keep the budget as a safeguard for future books with several spells, or note that it is currently non-binding. No change is needed now.
10. **Rarity order inverted at high level** ([[Master of Five Currents]] Rare against [[Primordial Attunement]] common). Evidence: Intercession is 2d6 + PB at every level (11 / 13 at levels 11 / 17), while Shelter scales to 3d6 + PB / 4d6 + PB (14.5 / 20). [[Keeper of the Eternal Hearth]] says it is weaker than Five Currents, which holds. *Suggestion for later decision:* scale Intercession like Shelter, or accept that the Rare book's value is its 3rd-level spell. *Decided (design decision, design review 2026-12-16):* Shelter is capped instead, at 1d6 / 1d8 / 1d8 / 2d6 + PB for levels 1–4 / 5–10 / 11–16 / 17–20 (5.5 / 7.5 / 8.5 / 13 on average with the proficiency bonus of levels 1, 5, 11 and 17), and Intercession stays 2d6 + PB; the Shelter figures elsewhere in this record are the earlier values.
11. **Eight feats are thin once caps are spent** (see the cell totals). Evidence: prepared packages worth about 0.05–0.2 feat, mostly research or narrow movement. This matches the rarity notes ("the book's main value is its creature knowledge" and similar) and is a design choice, not an error. *Suggestion for later decision:* none needed unless playtest shows players never prepare them.

### Unresolved / needs playtest

- Whether a single 9-point reduction ([[Master of Five Currents]], [[Sentinel of the Black Star]] at level 1) or *absorb elements* plus Shelter ([[Primordial Attunement]]) decides too many level 1 fights for an 8-hit-point caster.
- How often eligible targets appear: constructs ([[Keeper of Lost Knowledge]]), oath-bound creatures ([[Keeper of History]]), magical mechanisms ([[Architect of Harmony]]), ordinary curses ([[Examiner of Enduring Afflictions]]), magic-item bearers ([[Keeper of Sacred Severance]]), psychic damage ([[Sentinel of the Black Star]]). The ratings assume a moderate frequency.
- The real number of combat rounds per long rest in this campaign. The yardstick assumes about 18; fewer rounds raise the relative value of every once-per-long-rest ability.
- How quickly heroes actually reach four mastered books, and whether Legendary books ([[Guardian of the Unbroken Spirit]], [[Sentinel of the Black Star]], [[Examiner of Enduring Afflictions]], [[Guardian of the Uncharted Horizon]], [[Keeper of Sacred Severance]]) are reachable before level 9.
- Whether players prepare the eight thin books at all, or treat them as permanent-reward-only reading.
- Party-wide stacking in practice (Findings 1, 2 and 4) at levels 5, 11 and 17 with four heroes and different prepared sets.
- Whether the readings chosen for Findings 3 and 6 change any rating. Under the "two castings" reading, *absorb elements* twice a day moves [[Primordial Attunement]] with [[Frostbound Keeper]] toward Strong at level 5.

### Re-run after part 2 of the findings review (2026-12-12)

Status: Calculated, analytic review against the rules as corrected in part 2 of the findings review (owner-approved planning recommendation 2026-12-12). Same method, yardstick, levels, heroes and rating scale as above; the table and findings above are kept as the original record.

**What changed.**

- Findings 1, 2 and 4: all five manuscript damage reductions ([[Primordial Attunement]], [[Frostbound Keeper]], [[Master of Five Currents]], [[Keeper of the Eternal Hearth]], [[Sentinel of the Black Star]]) now apply after resistance and vulnerability and never combine with another manuscript, relic or blessing damage reduction against the same damage instance. [[Knowledge Rewards and Balancing]] now allows at most one manuscript numerical bonus per d20 roll (the hero chooses which) and one manuscript reroll per roll.
- Finding 3: a spell learned from two books gives no additional free casting; class spellcasting is unaffected. Noted in [[Realmwalker]], [[Celestial Wayfinder]], [[Primordial Attunement]], [[Frostbound Keeper]], [[Champion of Christmas]] and [[Bearer of the First Light]].
- Finding 5: Severance of the Intrusive Will ([[Guardian of the Unbroken Spirit]]) ends a spell of 3rd level or lower outright; a higher-level spell needs the [[Keeper of Sacred Severance]] *dispel magic* check (knowledge ability, no automatic proficiency, DC 10 + spell level), and a non-spell effect needs the same check against that effect's save DC. Emotional influence means magical charm, magical fear or an effect that explicitly alters emotions.
- Finding 6: each book grants its increase once, to a listed ability or to a primary ability of one of the hero's existing classes. Caps, the shared fallback and no banking are unchanged.
- Finding 7: at most +2 from knowledge increases before character level 5; an eligible increase beyond that becomes the shared fallback.
- Finding 8: the six Stage V abilities now state minimum level 1 and no concentration. None of them casts a spell, so none needs concentration; the minute spent with Echo of Origin is examination, not concentration.
- Findings 9 and 10: no change. The shared budget is noted as a safeguard for future books in [[Universal Knowledge Spellcasting]].

**Rating counts (240 cells):** 234 In band, 6 Strong, 0 Under, 0 Over (was 233 / 7 / 0 / 0). One cell moved:

| Feat | Level | Old (martial/caster) | New | Why |
|---|---|---|---|---|
| [[Guardian of the Unbroken Spirit]] | 17 | S/S | S/B | Severance's immunity now follows a check. A level 17 caster (+5) succeeds about 35–50% of the time against a 6th–9th level spell (DC 16–19) and about 25–40% against a high-CR creature's fear or charm (save DC about 18–21). Its expected value falls to about half a feat, and it no longer stands in for Aura of Courage. The martial cell stays Strong because of *greater restoration*. |

No other cell moved:

- [[Master of Five Currents]] at level 5 (S/S) keeps its hour of resistance. Resistance is not a damage reduction, so Intercession still lands on a warded hit.
- The martial Strong cells at level 11 ([[Guardian of the Unbroken Spirit]], [[Sentinel of the Black Star]], [[Guardian of the Uncharted Horizon]]) come from their spells, which were not changed.
- [[Primordial Attunement]] gains value against a resisted hit (Shelter now removes its full 10 at level 5 instead of 5), but stays In band.
- At levels 1–10 Severance becomes weaker for martials against creature effects (for example about 30–45% against DC 13–15), but the cells were already In band on the permanent package.
- The duplicate-spell rule makes the second book's Stage IV spell worthless to a hero who has the first. The table rates each feat on its own, so no cell moves; the "two castings" concern in the playtest list no longer applies.

Two cases change while the table's assumptions stay the same:

- **Before level 5.** "Within the caps" now means the first two increases. A hero's third and fourth book mastered before level 5 read as the "caps spent" case, so the eight thin feats are Under for those books.
- **Martial heroes.** Increases can now go to a class's primary ability, so a Strength martial can actually place the half-feat value of each book's increase where the ratings assumed it.

**Shared limits, revised.**

- **Ability parity.** Any hero can now put all four increases into a primary class ability. A Strength fighter can reach +2 to its attack ability, the same as a caster's casting ability. The caster bias in Finding 6 is gone.
- **Pacing.** A hero with a 16 in its main ability reaches 18 at most before level 5 and 20 only from books mastered at level 5 or later.
- **Stacking.** Party-wide stacking from Findings 1, 2 and 4 is capped:
  - The level 17 attack roll example falls from +10.5 to +6, since the hero chooses Runic Precision over the d8.
  - A 50% fear save failure falls to 25% with one manuscript reroll, not 12.5%.
  - The level 11 cold-hit chain stops after one reduction: 45 → 22 (*protection from energy*) → 11 (Intercession), with no second hero's Shelter from the Storm.
- **Shared spell budget.** It still never binds. Prepared leveled castings stay 2 / 2 / 3 / 4 against a budget of 2 / 3 / 4 / 6, and duplicate spells can only lower the castings.

**Worst combinations, revised.**

- **Level 5 (two prepared, budget 3).** [[Master of Five Currents]] + [[Primordial Attunement]] still prevents roughly 50–55 hit points per long rest, about 1.3 feats from preparation alone. Shelter and Intercession can no longer reduce the same hit, but they still work on separate hits in separate rounds. The permanent side drops:
  - Increases gained before level 5 are capped at +2 (one feat). A typical level 5 hero carries about **three feat-equivalents**: +2 (1), two skills (0.67) and the prepared pair (1.3).
  - The old ceiling of about four needs two further books mastered at level 5 itself, after the earlier ones. At levels 1–4 the ceiling falls from about 3.7 to about 2.7.
  - Rating: **Strong**. **Over** only in that single-element case with two books mastered at level 5.
- **Level 11 (three prepared, budget 4).** [[Guardian of the Unbroken Spirit]] + [[Sentinel of the Black Star]] + [[Guardian of the Uncharted Horizon]] keeps its three high-level castings. Severance now succeeds about 30–40% of the time for a martial (+0 to +1) against a 4th–5th level spell and about 20–35% against a CR 8–12 creature's effect (DC 15–17); a caster (+5) succeeds about 55–60% and 45–55%. Ratings: **Strong** (martial), **In band** (caster), unchanged. The elemental alternative still prevents about 34 hit points across three separate hits (0.6 feat). The same-hit chain from Finding 1 is gone.
- **Level 17 (four prepared, budget 6).** The level 11 set plus [[Master of Five Currents]] or [[Keeper of Sacred Severance]] still uses four of six castings. Aegis 23.5 and Anchor 90 ft are unchanged, but Severance's immunity now follows a check of roughly 35–50% (caster) and 10–30% (martial). Ratings: **In band** (caster) and **Strong** (martial), unchanged. Party-wide stacking is no longer the bigger risk: each damage instance, d20 bonus and reroll is capped at one manuscript source.

**Findings after the re-run.**

1. **"After resistance" is not the handbook order.** All five reductions now apply after resistance and vulnerability, so the notes agree with each other. But the 2014 handbook applies resistance and vulnerability after all other damage modifiers, so this order is the campaign's own, despite the decision's "handbook order" label. The effect: against a resisted hit a reduction removes its full value (28 fire, resisted: 14 − 10 = 4, against 9 in the handbook order). No rating moves at the tested levels. *Suggestion for later decision:* confirm the campaign order as intended, or switch all five to before resistance.
2. **Does resistance from a knowledge spell count as a damage reduction?** The new sentence covers "damage reduction". Resistance from *protection from energy* or *absorb elements* is not a reduction under the 2014 rules, and [[Leyline Restoration]] keeps the normal resistance rules, so it still combines with one manuscript reduction on the same hit (45 → 22 → 11 at level 11). *Suggestion for later decision:* state in [[Knowledge Rewards and Balancing]] that resistance from a knowledge spell is not a damage reduction for this rule, if that is the intent.
3. **A failed Severance check.** [[Guardian of the Unbroken Spirit]] does not say whether a failed check spends the use, whether the 1-minute protection still applies, or which DC to use for a non-spell effect that has no save DC. *Suggestion for later decision:* a failed check spends the use and grants no protection, as Sever the Sacred Bond is spent on a failed attempt. An effect with no save DC uses its creature's highest save DC.
4. **Pacing rewards waiting.** Because blocked increases are not banked, a hero who masters four books at levels 1–4 keeps +2 from them, while one who finishes the same books at level 5 keeps +4. Players may delay their Stage V demonstrations until level 5. *Suggestion for later decision:* watch for this in playtest. If it happens, either accept it or let an increase blocked only by the level 5 pacing apply on reaching level 5, as a stated exception to no banking.
5. **Low-level stacking remains** (original Finding 7, reduced). A level 5 hero still carries about three feat-equivalents from knowledge against one class ASI, about four at the ceiling. This is now the same for martials and casters. Reassess in playtest as decided.
6. **Thin books remain** (original Finding 11). The same eight feats are Under once the caps are spent, and before level 5 that now happens after two increases. This remains a design choice.
7. **is unaffected** and stays open pending the matched-seed tactical simulation. The manuscript reward finding stays open until the rewards are playtested.

**Findings review, part 2 follow-up (2026-12-12, owner-approved planning recommendation).** Re-run findings 1–3 decided: (1) manuscript damage reductions now use the standard 2014 order, the reduction first and then resistance or vulnerability, in all five feats (correcting the earlier 'after resistance' wording); (2) resistance from a knowledge spell isn't a damage reduction for the non-stacking rule and combines with one eligible reduction, while several resistances to one damage type never stack ([[Knowledge Rewards and Balancing]] › Stacking between manuscripts); (3) [[Guardian of the Unbroken Spirit]]: a failed check expends the use and the effect remains; a non-spell effect without a save DC uses DC 10 + the originating creature's proficiency bonus, or DC 15 if no creature can be identified. Effect on the re-run: reductions are smaller against resisted damage (a 28-point hit on a resisting target now leaves 9 rather than 4), so the damage-reduction cells can only move down; no cell rated Strong moves up and no cell becomes Over. Findings 4–7 of the re-run stay open for playtest (the manuscript reward finding) and for the matched-seed tactical simulation (the encounter difficulty finding).

### Damage-reduction cells under the 2014 order (2026-12-12)

Status: Calculated, analytic re-run of the five damage-reduction feats against their current text (owner-approved planning recommendation 2026-12-12). Same method, yardstick (one feat ≈ 20 / 40 / 60 / 65 points at levels 1 / 5 / 11 / 17), heroes and rating scale as above; the manuscript is prepared and the hero still receives the permanent rewards.

**Current rules checked.** [[Primordial Attunement]] (Shelter of the Primordial Winter), [[Frostbound Keeper]] (Enduring Winter), [[Master of Five Currents]] (Harmonic Intercession), [[Keeper of the Eternal Hearth]] (Shelter from the Storm) and [[Sentinel of the Black Star]] (Black Star Aegis) each subtract their reduction first and then apply resistance or vulnerability, never below 0, once per long rest by reaction. Only one manuscript, relic or blessing reduction applies to one damage instance. Resistance from a knowledge spell (*absorb elements*, *protection from energy*) is not a reduction, so it still combines with one reduction, and several resistances to one type never stack ([[Knowledge Rewards and Balancing]] › Stacking between manuscripts).

**Assumptions.**

- **Hit sizes.** One level-appropriate damage instance of the eligible type: **10 / 28 / 45 / 60** at levels 1 / 5 / 11 / 17. These follow the 2014 guide's damage per round for CR 1/2–1, 4–5, 8–11 and 13–17 creatures (6–14, 27–38, 51–74, 93–110), taken as one area effect or about half a round's damage. The 28 and 45 figures are the examples already used in Findings 1 above. Psychic hits are assumed to be the same size.
- **Reductions (average).** Shelter 1d6–4d6 + PB = 5.5 / 10 / 14.5 / 20; Enduring Winter PB + Con ≈ 4 / 5 / 7 / 9 (self, cold only); Intercession 2d6 + PB = 9 / 10 / 11 / 13; Shelter from the Storm 1d8 + PB = 6.5 / 7.5 / 8.5 / 10.5 (fire or cold); Aegis 2d6–5d6 + PB = 9 / 13.5 / 18 / 23.5 (psychic only).
- **Prevented.** Against a non-resisting target, the expected reduction capped by the hit. Against a resisting target, the halved hit minus the halved remainder (rounded down), which is about half the reduction. One use per long rest, so the per-long-rest figure equals the per-use figure for each hero; the prepared spells are unchanged and are valued as above.
- **Martial and caster** receive the same reduction (none of the five uses the knowledge modifier), so both columns move together; only the spell value differs.

| Feat | Level | Martial old→new | Caster old→new | Prevented per use non-resisting / resisting |
|---|---|---|---|---|
| [[Primordial Attunement]] | 1 | B → B | B → B | 5.5 / 3 (0.28 / 0.15 feat) |
| [[Primordial Attunement]] | 5 | B → B | B → B | 10 / 5 (0.25 / 0.13) |
| [[Primordial Attunement]] | 11 | B → B | B → B | 14.5 / 7 (0.24 / 0.12) |
| [[Primordial Attunement]] | 17 | B → B | B → B | 20 / 10 (0.31 / 0.16) |
| [[Frostbound Keeper]] | 1 | B → B | B → B | 4 / 2 (0.20 / 0.10) |
| [[Frostbound Keeper]] | 5 | B → B | B → B | 5 / 3 (0.13 / 0.08) |
| [[Frostbound Keeper]] | 11 | B → B | B → B | 7 / 3 (0.12 / 0.05) |
| [[Frostbound Keeper]] | 17 | B → B | B → B | 9 / 5 (0.14 / 0.08) |
| [[Master of Five Currents]] | 1 | B → B | B → B | 8.5 / 4.5 (0.42 / 0.22; a 10-point hit caps the 2d6 + 2) |
| [[Master of Five Currents]] | 5 | S → S | S → S | 10 / 5 (0.25 / 0.13) |
| [[Master of Five Currents]] | 11 | B → B | B → B | 11 / 5 (0.18 / 0.09) |
| [[Master of Five Currents]] | 17 | B → B | B → B | 13 / 7 (0.20 / 0.10) |
| [[Keeper of the Eternal Hearth]] | 1 | B → B | B → B | 6.5 / 3.5 (0.33 / 0.18) |
| [[Keeper of the Eternal Hearth]] | 5 | B → B | B → B | 7.5 / 4 (0.19 / 0.10) |
| [[Keeper of the Eternal Hearth]] | 11 | B → B | B → B | 8.5 / 4 (0.14 / 0.07) |
| [[Keeper of the Eternal Hearth]] | 17 | B → B | B → B | 10.5 / 5.5 (0.16 / 0.08) |
| [[Sentinel of the Black Star]] | 1 | B → B | B → B | 8.5 / 4.5 (0.42 / 0.22) |
| [[Sentinel of the Black Star]] | 5 | B → B | B → B | 13.5 / 7 (0.34 / 0.18) |
| [[Sentinel of the Black Star]] | 11 | S → S | B → B | 18 / 9 (0.30 / 0.15) |
| [[Sentinel of the Black Star]] | 17 | B → B | B → B | 23.5 / 12 (0.36 / 0.18) |

**Why nothing moved.** Against a non-resisting target the order makes no difference, so those figures match the original table. Against a resisting target each reduction now prevents about half its value, against its full value under the part 2 wording. No reduction was ever worth more than about 0.45 feat on its own, so the change moves each package by at most about 0.2 feat. Every cell keeps the half-feat floor of its permanent rewards, so none can fall to Under while the caps allow them, and no value went up, so none can reach Over. The two Strong cells come from spells, not reductions: *protection from energy* for a level 5 hero ([[Master of Five Currents]]; the reaction can still be spent on an unwarded ally for its full 10) and *resilient sphere* for a level 11 martial ([[Sentinel of the Black Star]]; no knowledge spell grants psychic resistance, so Aegis nearly always meets a non-resisting target).

**Party-wide worst case on one hit.** Several heroes can no longer spend their reactions on the same damage instance; only the single largest eligible reduction applies.

| Level | Hit | Largest single reduction | Before the one-reduction limit (all four elemental reactions) | With knowledge-spell resistance on the target |
|---|---|---|---|---|
| 1 | 10 | about 8.5 (Intercession) | whole hit | 10 → about 1.5 → 0 |
| 5 | 28 | 10 (Shelter or Intercession) | whole hit (about 32 available) | 28 → 18 → 9 |
| 11 | 45 | 14.5 (Shelter) | about 41 | 45 → 30.5 → 15 |
| 17 | 60 | 20 (Shelter) | about 52.5 | 60 → 40 → 20 |

The Finding 1 cold-hit chain at level 11 now reads 45 → 34 (Intercession) → 17 (*protection from energy*), against 45 → 22 → 11 under the part 2 wording and about 2.5 before any limit. Per long rest the party total is unchanged in kind: each hero's reaction still works once, on a different hit.

**Worst combinations, updated where these feats are part of them.**

- **Level 5** ([[Master of Five Currents]] + [[Primordial Attunement]]). With both reactions spent on unwarded hits (on an ally if needed), the pair still prevents about 54 per long rest: *protection from energy* 20 (on 40 warded points), *absorb elements* about 14, Shelter 10, Intercession 10. If both reactions have to land on the warded hero, they prevent 5 each, so about 44. That is about 1.1–1.35 feats from preparation, against 1.3 before. Rating **Strong**, unchanged; the narrow **Over** case comes from the permanent increases at the level 5 ceiling, not from these reductions.
- **Level 11.** The main set ([[Guardian of the Unbroken Spirit]] + [[Sentinel of the Black Star]] + [[Guardian of the Uncharted Horizon]]) is unchanged: Aegis 18 against a non-resisting target. **Strong** (martial), **In band** (caster). The elemental alternative ([[Primordial Attunement]] + [[Master of Five Currents]] + [[Keeper of the Eternal Hearth]]) prevents about 34 on three unwarded hits (0.57 feat), or about 17 if every hit is already resisted (0.28 feat).
- **Level 17.** The level 11 set plus [[Master of Five Currents]] adds Intercession 13 / 7. Aegis 23.5 / 12. **In band** (caster), **Strong** (martial), unchanged.

**Conclusion.** All 40 cells of the five feats keep their ratings: 37 In band and 3 Strong ([[Master of Five Currents]] at level 5 for both heroes and [[Sentinel of the Black Star]] at level 11 for the martial). No cell is Over; the full table remains 234 In band, 6 Strong, 0 Under, 0 Over. With this re-run every analytic item of the manuscript reward validation is settled, so it stays **Calculated** with only playtest items open: the list under "Unresolved / needs playtest" and re-run findings 4–6 remain under the manuscript reward finding, which stays open for playtest. The encounter difficulty finding is separate and stays open pending the matched-seed tactical simulation.
