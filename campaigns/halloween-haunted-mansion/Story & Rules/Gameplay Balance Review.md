---
campaign: "[00 Campaign Home](../00%20Campaign%20Home.md)"
type: rules
audience: dm
---
# Gameplay Balance Review

Analytical review, not a completed playtest. Preserve full individual monster HP, D4 quantities, locked average hero level, merged quantities and existing player rewards. Do not adjust locked statistics secretly. Sources: app/client/scaling.js, [[Lair Scaling]], [[Essence Collection and Corruption]], [[Candy Adjudication]], [[Umbraeth Scaling]], [[Umbraeth Essence Powers]] and [[Umbraeth Final Encounter]].

## Baseline pressure

For standard profiles without overrides, HP = 15 + 10L, attack = 3 + ceil(L/2), attacks = 1 at L1–4, 2 at L5–10, 3 at L11–20. A fair D4 averages 2.5 monsters per committed group. Matching destinations sum quantities. The table shows full HP and expected ordinary attack damage before hit probability, criticals, defenses, special powers, traps or candy.

| L | Individual HP | Four monsters HP | Average damage per hit | Attacks per monster | Four monsters raw damage if all hit |
|---|---|---|---|---|---|
| 1 | 25 | 100 | 5.5 | 1 | 22 |
| 4 | 55 | 220 | 11 | 1 | 44 |
| 5 | 65 | 260 | 12 | 2 | 96 |
| 6 | 75 | 300 | 12 | 2 | 96 |
| 7 | 85 | 340 | 13 | 2 | 104 |
| 8 | 95 | 380 | 17.5 | 2 | 140 |
| 9 | 105 | 420 | 18.5 | 2 | 148 |

Level five is a major pressure breakpoint: standard attacks double while HP and damage per hit also increase. At L1 a four-monster solo encounter has 100 baseline hostile HP and four attacks per round; the sole hero may have only one attack and one Shadeclaw aid. A low-level hero in a higher-level party faces the locked higher stats. These are substantial risks, not evidence of guaranteed defeat; the Dungeon Master is told to signal the danger early and keep the hint, puzzle, retreat and rescue options clear. The collection figures below assume the fights are won, so a split party does worse than they suggest. Test class-specific survivability, movement, trap counterplay and resource depletion. Profile overrides must be applied individually.

## Collection probability

Exact finite-state model: k is the count of distinct bottled types, capped at five. For each independent committed roll, probability of adding a new type is p*(20-k)/20, where p is a constant effective probability that the roll produces a bottled Essence. This combines successful encounter and successful bottling assumptions. State five is absorbing. Starting distribution is [1,0,0,0,0,0]; update for 10*g rolls for g groups per round. This is not a simulation of combat, collector eligibility, resurrection, adaptive splitting or correlated merged outcomes. No sacrifices assumed.

| p | 1 group | 2 groups | 3 groups | 4 groups |
|---|---|---|---|---|
| 30% | 10.22% | 65.66% | 93.42% | 99.13% |
| 45% | 37.45% | 95.06% | 99.85% | rounds to 100% |
| 50% | 48.95% | 97.94% | 99.97% | rounds to 100% |
| 60% | 70.95% | 99.76% | rounds to 100% | rounds to 100% |
| 75% | 92.62% | rounds to 100% | rounds to 100% | rounds to 100% |
| 100% | 99.96% | rounds to 100% | rounds to 100% | rounds to 100% |

DC15 Wisdom save succeeds on 15 or higher without modifiers (30%); +3 yields 45%, +5 yields 55%. Natural 1 and 20 have no automatic outcome for ordinary saves under 2014 rules. Voluntary absorption and failed encounters reduce effective p; advantages and eligibility fallback can increase it. Do not equate these conditional probabilities with campaign survival. A single group with p=45% has only 37.45% modeled objective completion even before resurrection costs. Splitting trades better acquisition odds for harder action economy. Preserve that design; investigate actual success rates before recommending changes.

## Candy pressure

Hidden opening discovery averages 10.5 Treats per hero, including 6.3 ability-score increments, 1.05 each speed, AC and attack increments, 0.525 critical-range increments and 0.525 instantaneous Restoration results. Expected values are not guarantees. Test no-discovery and discovery paths, twenty-result extremes, persistent shared Tricks and repeated critical modifiers. Use the recorded campaign defaults in [[Candy Adjudication]] consistently during trials. No silent caps or resets.

## Final encounter

Normal final level is 6–9 after five milestones. Base HP 110–155, AC15–16, two claws per Attack action, and one possible additional legendary claw per round against multiple conscious heroes. At L6 claws average 16.5 each before hit chance; at L9 they average 22. Night's Grasp averages 24.5–35 damage per affected hero before saves. It replaces the normal action and is telegraphed. T2 healing budget is 2L per round; regeneration may therefore restore 12–18 HP per round while active. A single hero must overcome that healing or use suppression/fire/acid. Suppression costs a hero action and an actual bottle.

All 15,504 distinct five-type combinations were enumerated for membership counts only. Regeneration appears in 3,876 sets. The combination containing Suffering, Witchcraft, Trickery and Regeneration plus any fifth type occurs in 16 sets. This is structural enumeration, not a fight simulation. Test these defensive combinations, on-hit combinations, aura and control overlap, and ordinary mixed sets. Apply one empowered hit, exposure, hard-control, healing and summon limits exactly. No assumption that all combinations are balanced.

The 12-round countdown is approved. Base HP alone requires average net party damage of 9.17–12.92 per round across twelve rounds at L6–9, before healing, defenses, missed actions and suppression costs. This is a lower bound, not a target or guarantee.

## Playtest matrix

| Case | Required observations |
|---|---|
| L1 solo, D4=4 | Survival, retreat within map, aid timing, action economy |
| L1 group, D4=1 and 4 | Damage taken, resource expenditure, turns to clear |
| L4 to L5 transition | Attack-count breakpoint and recovery |
| Mixed hero levels | Lower-level hero exposure at the locked average level |
| Two groups merge, D4=4 each | Eight full-health monsters, distinct turns, correct rewards |
| Witch and Ghost overrides | Spell budget, control, defenses and profile HP |
| Repeat lair | Familiar trap advantage, hard trap, no extra attacks |
| Hidden discovery, zero and twenty Treats | Modifier ledger and extreme outcomes |
| Ten expedition rounds | Bottled milestones, duplicate and absorbed rewards, sacrifices |
| Final L6 and L9, all trust tiers | Support, compelled blasts, survival and time to defeat |
| Defensive five-power combination | Healing, resistance, copies, suppression, bounded returns |
| Damage/control combination | Shared caps, lone conscious hero protection, no extra actions |
| Final victory/failure | Correct terminal state and no duplicate rewards |

Record actual party size, class, levels, AC, HP, attack bonuses, spells, candy ledger, destination, quantity, turns, damage, deaths, resources, Essence disposition and milestone progress. For final battle record selected powers, suppression, healing budget, trust and sacrifice. Do not change rules during an individual trial. Compare repeated trials before proposing adjustments. No runtime tests or live playtests were executed in this review.

## Recommendations pending evidence

Keep existing mechanics. Prioritize low-level solo tests and L5 breakpoint; encourage meaningful planning and legal counterplay instead of unannounced HP reductions. Measure actual bottling success and survival together before altering ten rounds, DC15 or the D4. Use the resolved candy boundaries and Essence spell adjudication for formal comparative tests. The approved twelve-round supernatural finale countdown applies. Any numerical change requires explicit review and a separate implementation/test pass.
