---
campaign: "[00 Campaign Home](../00%20Campaign%20Home.md)"
type: rules
audience: dm
tags:
  - dnd
  - dnd/5e
  - halloween-mansion
  - audience/dm
---
# Playtest Validation Record

Release playtest validation of the frozen campaign, run on 2026-12-15 after the design review (2026-12-15). It sits beside [[Campaign Release Review]] and answers its open balance playtest gate as far as a desk can.

> [!warning] What this record is
> Every result below is a **calculated desk run or a seeded dice simulation** made from the campaign's written rules. **None of it is live table play.** No table of players, no tabletop app and no Dungeon Master judgment took part. The simulated heroes fight simply and never retreat, so real tables will usually do better than the worst rows and sometimes worse than the best. Treat the percentages as a guide to where the rules are safe, risky or broken, not as a prediction for one table. The live-play gate in [[Campaign Release Review]] stays open.

## Method

- **Desk runs.** Each scenario was walked through from the notes only, in the order a new Dungeon Master would read them: [[First-Time Dungeon Master Guide]], [[Dungeon Master's Guide]], [[Player's Guide]], [[00 Start]], the lair notes, [[Lair Scaling]], [[Campaign Clock and Progression]], [[Candy Adjudication]], [[Tricks-or-Treats]], [[Essence Collection and Corruption]], [[NPC Assistance and Trust]], [[Shadeclaw]], [[Umbraeth Scaling]], [[Umbraeth Essence Powers]], [[Umbraeth Final Encounter]], [[Narrative and Endings]], [[DM Dice and Checks]] and [[Gameplay Balance Review]]. Every missing step, contradiction and unanswered pointer was written down with the note and line.
- **Number checks.** The scaling tables in [[Lair Scaling]] and [[Umbraeth Scaling]], the worked examples in [[First-Time Dungeon Master Guide]] and [[DM Dice and Checks]], and the figures in [[Gameplay Balance Review]] were recalculated from the formulas and compared with the stat-block generator. All of them agree; no number was changed.
- **Simulations.** Where dice decide the answer, small seeded programs (plain Python, standard library random generator) played each case thousands of times. They are kept outside the repository because no tools test covers them. The rules they follow are listed under Assumptions, and each table gives the seed and number of runs, so the tables can be rebuilt by anyone who codes the same rules. Base seed for all runs: 20261215. Each row uses its own seed, counted up from the first seed given for its table.

## Assumptions

Heroes (2014 rules, standard array, common classes):

- A fighter (sword and shield, AC 18, defensive style, self-healing and extra action from level 2, two attacks from level 5), a cleric (AC 18, healing word on fallen friends, a guiding ranged spell, spirit weapon from level 3, spirit guardians from level 5), a rogue (two weapons, sneak attack when an ally is adjacent, AC 11 plus Dexterity) and a wizard (mage armor, magic missile, sleep at low levels, fireball from level 5, fire cantrip otherwise).
- Best ability 16 at levels 1 to 3, 18 at levels 4 to 7, 20 from level 8. Constitution 14. Average hit points per level. No magic items; weapons are nonmagical.
- "Party of four" is one of each. "Party of three" drops the wizard. "Casters out of slots" means the cleric and wizard start the fight with no spell slots left.

Lair fights:

- Monsters are the baseline profile at the locked level from [[Lair Scaling]] and use only their ordinary attack. Profile special actions, lair twists, hazards and terrain are left out, except the trap damage in the repeated-lair rows. "Tough", "fragile" and "weapon-resistant" rows use the extremes of the monster profiles.
- Monsters spread attacks across standing heroes unless a row says "focused". Nobody retreats. Death saves, healing a fallen friend and instant death from massive damage follow the 2014 rules.
- A lone hero gets Shadeclaw's Protective Instinct once per expedition ([[NPC Assistance and Trust]] line 58).
- A group that loses a lair is counted as dead.

Whole-night runs:

- Ten expedition rounds. Door on a d20, quantity on a d4, containment at difficulty 15 Wisdom by the living hero with the best Wisdom save. One level for each new unique bottled type. One short rest after each cleared lair. A long rest every second round (the session plan in [[Story & Rules/Storyline|Storyline]] line 162 implies about two lairs a night) and before the finale unless a row says otherwise.
- A dead hero is brought back with a spare duplicate bottle first, or with a last bottle of a type while at least three rounds remain.
- No candy, no voluntary absorption, no hints and no hidden discovery unless a row says otherwise.

Umbraeth:

- Statistics from [[Umbraeth Scaling]] at the party's highest level, five powers from [[Umbraeth Essence Powers]] with the shared limits, twelve-round dawn countdown, heroes may smash one bottle each as written in [[Umbraeth Final Encounter]]. He spreads his claws unless a row says otherwise and uses every legendary action.
- Trust is tested at the lowest tier (hostile), neutral and the highest tier (devoted). Heroes stay inside a marked danger area 30 percent of the time unless stated.

## Scenario results

| # | Scenario | Result |
|---|---|---|
| 1 | First-time Dungeon Master walkthrough rehearsal | **Finding** (medium, corrected) |
| 2 | Level 1 solo hero against four monsters with Shadeclaw's help | **Finding** (high, design choice) |
| 3 | Full party at minimum and maximum d4 | **Pass with notes** |
| 4 | Split party, independent lairs and matching door | **Finding** (high, design choice) |
| 5 | Level 5 transition | **Finding** (high for mixed starting levels, design choice); equal levels pass with notes |
| 6 | Repeated lair: new trap, twist, duplicate Essence | **Pass with notes** |
| 7 | Candy and Essence rules | **Finding** (medium; contradictions corrected, order questions open) |
| 8 | Umbraeth power combinations and trust | **Finding** (medium, design choice) |
| 9 | Endings: midnight failure, dawn failure, escape | **Pass with notes** (duplicate read-aloud guidance corrected) |

### 1. First-time Dungeon Master walkthrough rehearsal

Run literally from [[First-Time Dungeon Master Guide]] and the generated [[Halloween Campaign DM Walkthrough]]: Session Zero, entrance, first door (the Banshee lair was used as the rehearsal lair), return, the fifth toll and summoning, then each ending.

What works: the Session Zero checklist, the entrance chapter, the reunion order (bodies, containment, resurrection, milestones and clues, candy, short rests, clock once), the worked difficulty examples, and all twenty lair notes (each has a three-row twist table, an Essence object, the seal text and scripted hints). 49 of 51 heading links resolve; the other two are view embeds and are fine.

What a first-time reader trips over is listed in findings 1 to 7. All seven were clear errors and are corrected.

### 2. Level 1 solo hero against four monsters

Closed form at level 1: four monsters have 100 hit points and four attacks at +4 for 5.5 damage; a fighter has 12 hit points and removes about 6.9 a round. Protective Instinct takes 1d6+2 off one hit, once. The fight needs about fourteen rounds; the fighter lasts about three.

Simulation, 20,000 fights per row, first seed 20261315:

| Lone level 1 hero | 1 monster | 2 | 3 | 4 | Random d4 |
|---|---|---|---|---|---|
| Fighter | 94.0% | 44.9% | 5.6% | 0.2% | 35.7% |
| Cleric | 54.5% | 3.3% | 0.0% | 0.0% | 14.4% |
| Rogue | 59.8% | 3.6% | 0.0% | 0.0% | 16.1% |
| Wizard | 50.6% | 2.7% | 0.0% | 0.0% | 13.1% |

(Random d4 for the cleric, rogue and wizard: 10,000 fights, seeds 20261747 to 20261749.) Without Shadeclaw the fighter wins 0.0% against four. Against four fragile monsters 10.5%; tough or weapon-resistant 0.0%. A lone level 5 fighter against a random d4 wins 22.3%.

Result: by open combat a lone level 1 hero loses to three or four monsters almost every time, and Shadeclaw's one use does not change that. [[Gameplay Balance Review]] line 24 calls this "substantial risks, not evidence of guaranteed defeat"; the numbers say it is close to guaranteed unless the lair's own puzzle, hint or terrain is used. See finding 8.

### 3. Full party at minimum and maximum d4

20,000 fights per row, first seed 20261341.

| Party of four | 1 monster: win | 4 monsters: win | 4 monsters: any hero dies |
|---|---|---|---|
| Level 1 | 100.0% | 91.5% | 20.4% |
| Level 2 | 100.0% | 99.4% | 4.0% |
| Level 3 | 100.0% | 99.9% | 0.9% |
| Level 4 | 100.0% | 99.0% | 3.5% |
| Level 5 | 100.0% | 98.9% | 2.1% |
| Level 6 | 100.0% | 99.3% | 1.5% |
| Level 9 | not run | 90.0% | 12.6% |

Notes: the minimum is a one-to-two-round fight at every level. The maximum is a real fight that a fresh party of four wins. The margin is thin in three places: level 1 (random d4 97.9%, but four tough monsters 71.0%, casters out of slots 60.6%), a party of three at maximum (58.2% at level 1, 55.1% at level 4, 45.8% at level 5, 7.1% at level 9), and any party of four that meets four monsters with its casters out of slots (38.7% at level 4, 26.3% at level 5, 20.1% at level 6, 1.0% at level 9). See findings 9 and 10.

### 4. Split party

20,000 fights per row, first seed 20261355.

| Group | Level 1 | Level 4 |
|---|---|---|
| Fighter and cleric, random d4 | 60.5% | 54.5% |
| Rogue and wizard, random d4 | 39.6% | 51.9% |
| Fighter and cleric, 4 monsters | 9.4% | 1.3% |
| Two pairs at a matching door, 2d4 monsters | 58.1% | 72.0% |
| Two pairs at a matching door, 8 monsters | 0.8% | 1.7% |
| Four lone heroes at a matching door, 4d4 monsters | 3.0% | 5.1% |

The matching-door rule itself is clear and consistent ([[Lair Scaling]] line 15 and [[Campaign Clock and Progression]] line 73: sum the quantities, two rewards, one clock advance), and Shadeclaw's eligibility after a merge is defined ([[NPC Assistance and Trust]] line 52).

The balance is the finding. A pair wins a random lair about half the time, and a lost lair kills the group. Over a whole night (3,000 nights per row, first seed 20266215) four level 1 heroes who always split into two pairs escape 0.9% of the time and are all dead in a lair 99.0% of the time; the same four staying together escape 54.2%. Yet [[Story & Rules/Storyline|Storyline]] line 162 suggests "try a split night", and the collection figures in [[Gameplay Balance Review]] make splitting look like the better plan because they assume fixed clear rates. See finding 9.

### 5. Level 5 transition

At level 5 each monster gains a second attack (11.7 damage a round against AC 18, up from 4.9 at level 4) and 65 hit points. Heroes gain their own level 5 features at the same moment.

Equal-level parties cross it well (20,000 fights per row, first seed 20261369): party of four, level 4 against 1/2/3/4 monsters wins 100/100/100/99.0%; level 5 wins 100/100/100/98.9% and finishes faster (2.8 rounds against 5.2). Pass with notes: the notes are the spent-caster and party-of-three rows in scenario 3.

Mixed starting levels do not. Monsters are built for the highest hero ([[Lair Scaling]] line 15) and [[First-Time Dungeon Master Guide]] line 17 tells the Dungeon Master not to assume equal starting levels.

| Party of four, mixed levels | 1 | 2 | 3 | 4 | Random d4 |
|---|---|---|---|---|---|
| Levels 5/2/2/2, monsters at level 5 | 100.0% | 94.7% | 34.1% | 1.1% | 57.5% |
| Levels 4/1/1/1, monsters at level 4 | 100.0% | 94.5% | 42.8% | 4.1% | 60.7% |
| Levels 5/4/3/2, monsters at level 5 | not run | not run | not run | 15.4% | 72.3% |
| Levels 4/3/2/1, monsters at level 4 | not run | not run | not run | not run | 82.9% |

(First rows seeds 20261381 to 20261384; the rest 10,000 fights each, seeds 20261715 to 20261723.) Over a whole night a party starting at levels 4/1/1/1 escapes 1.0% and a party starting 4/3/2/1 escapes 8.7%. See finding 10.

### 6. Repeated lair

Desk run: a repeat visit re-rolls quantity and twist, keeps the medium trap known (advantage) and adds the new hard trap; the duplicate Essence is contained with the same save and counts as a spare bottle, never as a milestone or level ([[Umbraeth Scaling]] line 103). The rules agree across [[Lair Scaling]], [[Campaign Clock and Progression]] and [[Essence Collection and Corruption]].

Simulation with trap damage added (20,000 fights per row, first seed 20261391): party of four against a random d4, first visit and repeat visit: level 1 96.8% and 95.2%; level 4 99.6% and 99.4%; level 5 99.5% and 98.9%. The repeat costs one to two points of win rate and about five points of remaining hit points.

Notes: a repeat is fair for a full party. A duplicate bottle is valuable (it is the only cheap resurrection payment), so repeats are not wasted rounds. A party may legally absorb on purpose to delay the fifth bottle and keep collecting candy; nothing forbids it and the ten-round limit bounds it.

### 7. Candy and Essence rules

Desk run of every case asked for: maximum stacking, Candy of Restoration, death resets, Tricks; collection, absorption, resurrection, milestones, duplicates, sacrifice.

Defined once and consistent: no cap on stacked candy ([[Candy Adjudication]] line 38); candy effects survive lairs, rests and death (line 18); Tricks are one shared ledger applied once to each later hostile creature (line 17); Restoration only works on a living hero at zero hit points (line 43); one reward per successful group roll; duplicates and absorbed Essences never give a level; the reunion order is fixed; the resurrection sacrifice is taken before milestones are counted, so spending the last bottle of a type removes the milestone type but not a level already awarded.

Contradictions found and corrected: findings 1 and 2. Undefined order or wording: findings 13 to 18, now settled as rulings (see Settled rule rulings).

Numbers (seeds in the table):

| Case | Result |
|---|---|
| Hidden opening discovery, 200,000 parties, seed 20261515 | Each hero gains on average 1.05 AC candy and 1.05 attack candy; the whole party's pool of AC candy averages 4.2, 95th percentile 8, largest seen 19 |
| Lone level 1 fighter against four monsters with the party's pooled AC and attack candy handed to that one hero, 20,000 fights each, seeds 20261525 to 20261529 | +0: 0.2% win; +2: 3.6%; +4: 27.3%; +6: 72.0% |
| Shared Trick ledger after the opening and ten cleared lairs, every roll accepted and crushed, seed 20261516 | Monster AC and attack each average 2.2 lower, 95th percentile 5 lower |
| Level 4 party of four against four monsters with Tricks at 0, 2 and 4, seeds 20261530 to 20261532 | Any hero dies: 3.7%, 1.2%, 0.4% |
| Five types by midnight, one group, 95% clear rate, 100,000 nights, seed 20261615 | Collector with +5 Wisdom save: 54.3%; no bonus: 8.6%; +5 and an extra 1d4 on the save: 82.5% |
| Five types by midnight, two pairs | 75% clear rate and +5: 91.2%; no bonus: 37.7% |

The collection table in [[Gameplay Balance Review]] (line 39 onward) was reproduced exactly. The finding is what it means in play: one group that never loses a fight still reaches midnight short of five types almost half the time. See finding 11. Pooling candy on one hero is legal ([[Tricks-or-Treats]] line 34) and has no cap. See finding 12.

### 8. Umbraeth

Party of four at his level, fresh, 4,000 fights per row, first seed 20262215. Win rate at hostile / neutral / devoted trust:

| Five powers | Level 6 | Level 9 |
|---|---|---|
| Ordinary mix (Dread, Frenzy, Mortality, Mischief, Harvest) | 93.3 / 97.8 / 98.1% | 77.0 / 90.7 / 90.9% |
| On-hit damage (Corruption, Decay, Annihilation, Malice, Torment) | 95.6 / 98.9 / 98.7% | 89.3 / 96.2 / 96.2% |
| Healing and copies (Corruption, Frenzy, Suffering, Trickery, Regeneration) | 94.7 / 98.5 / 98.2% | 84.4 / 94.1 / 94.4% |
| Control (Dread, Terror, Madness, Despair, Torment) | 93.3 / 97.6 / 97.4% | 76.6 / 88.8 / 89.1% |
| Most defensive (Suffering, Witchcraft, Undeath, Trickery, Regeneration) | 98.8 / 99.7 / 99.8% | 95.3 / 99.0 / 99.1% |
| Least pressure (Dread, Despair, Fear, Deception, Mischief) | 100.0 / 100.0 / 100.0% | 99.7 / 99.9 / 100.0% |

Levels 7 and 8 were also run and fall between the two columns (87 to 100% across all rows). Wins take 2.5 to 4.4 rounds. Dawn failure for a fresh party of four is 0.0 to 0.3% in every row. With no powers at all (cannot happen in play, reference only) the party wins 100% in about 2.5 rounds.

Random combinations (300 random sets of five, 400 fights each, neutral trust, seed 20264215): level 6 lowest 72.2%, median 99.2%, 255 of 300 sets at 95% or better, none under 50%. Level 9 lowest 45.0%, tenth percentile 78.0%, median 95.8%, 165 of 300 at 95% or better, one under 50%. The hardest set at both levels is Corruption, Suffering, Madness, Annihilation, Trickery. Powers that most lower the party's chances at level 9: Madness (79.8% with, 95.1% without), Harvest (86.5 and 93.6), Annihilation (87.1 and 93.6), Suffering (87.3 and 93.6). Powers that cost him his claws for a turn (Undeath, Despair, Terror, Deception) make the fight easier.

Trust: neutral and devoted are within a point of each other. Hostile costs up to 14 points of win rate (least against the defensive and low-pressure sets) and raises "some hero drops" from about a quarter to 44 to 70% for the damaging and control sets. Trust never decides the fight on its own.

Stress rows (4,000 fights each, neutral trust, first seed 20263215):

| Case | Level 6 | Level 9 |
|---|---|---|
| Ordinary mix, casters out of slots | 79.0% | 61.8% |
| Ordinary mix, party of three | 74.2% | 57.0% |
| Ordinary mix, party of three, casters out of slots | 52.5% | 36.0% |
| Ordinary mix, he attacks only the weakest hero | 90.2% | 71.0% |
| Most defensive, casters out of slots | 50.3% (dawn failure 11.4%) | 34.8% (dawn failure 10.7%) |
| Most defensive, party of three | 44.0% | 11.8% |
| Most defensive, party of three, casters out of slots | **0.1%** | **0.0%** |
| Two heroes (fighter and cleric), ordinary mix | 36.3% | 9.8% |
| Two heroes, most defensive | 3.8% | 0.0% |
| Lone fighter, ordinary mix | 3.0% | 0.2% |
| Heroes at levels 9/6/6/6 against him at level 9, ordinary mix | not applicable | 62.0% |
| Heroes at levels 9/8/7/6 against him at level 9, ordinary mix | not applicable | 73.5% |

Reading: for a fresh party of four the finale is short and the twelve-round countdown never matters; he (110 to 155 hit points, about three attacks) is less dangerous than a maximum-quantity lair at the same level. Difficulty comes almost entirely from party size and spent resources. The defensive set with Suffering (nonmagical weapon resistance at these levels, [[Umbraeth Essence Powers]] line 37, in a campaign that grants no magic weapons) and Regeneration is **effectively unwinnable for three or fewer heroes whose casters have no slots**, and is the only place the dawn failure appears in numbers. See findings 19 and 20.

### 9. Endings

| Ending | Trigger, defined once | Reachable | What to read and record |
|---|---|---|---|
| Midnight failure | Fewer than five unique bottled types when the tenth round ends ([[Campaign Clock and Progression]]) | Yes: 30.3% of whole nights for four level 1 heroes together | Short box under Outcome decision or the longer box at [[Narrative and Endings]] line 99 onward, then the closing portrait scene and the Final DM record (line 191) |
| Dawn failure | Twelfth round of the finale ends with Umbraeth standing ([[Umbraeth Final Encounter]]) | Yes, but only for small or spent parties against the defensive powers (about 1 to 17% there; 0.0 to 0.3% for a fresh party of four) | Same pattern: dawn failure box, portrait scene, Final DM record |
| Successful escape | Umbraeth reduced to zero hit points before dawn | Yes: 54.2% of whole nights for four level 1 heroes together, 67.0% for four at level 4 | Liberation, Alistair's fate, Shadeclaw, dawn awakening, Final DM record |

The three triggers agree in [[Campaign Clock and Progression]], [[Umbraeth Final Encounter]], [[Narrative and Endings]], [[Story & Rules/Storyline|Storyline]], [[DM Dice and Checks]] and [[Tabletop Play Sheets]]. Total party death is covered by its own confirmed box. Total party death needs confirmed deaths, "not merely unconsciousness" ([[Narrative and Endings]] line 183), so when every hero is down but alive the countdown runs on to deaths or dawn ([[Umbraeth Final Encounter]] line 126); survivors of a victory are defined at [[Narrative and Endings]] line 153. Notes: each ending had two read-aloud versions with no instruction on which to use, and the toll and midnight moments were boxed in two notes; both corrected (findings 5 and 6).

## Findings

Severity: **high** can end a campaign night unfairly or make a written suggestion a trap; **medium** stalls or misleads a Dungeon Master; **low** is wording.

### Corrected (clear errors)

1. **Essence power recovery was called undecided in two places** (medium). [[00 Start]] line 287 and [[Dungeon Master's Guide]] line 207 said once-per-day Essence recovery was still pending, while [[Essence Collection and Corruption]] line 103 and the table two lines below in the guide already decide it (refresh at the permitted long rest between sessions, not at midnight). Both lines now state the decided rule.
2. **Candy boundaries were called unapproved** (low). [[Dungeon Master's Guide]] line 89 and [[Campaign Search Index]] line 37 pointed to [[Candy Adjudication]] for numbers "that still require approval" or "pending"; that note records the rulings. Wording updated.
3. **Umbraeth's wound narration disagreed between notes** (medium). [[Umbraeth, Lord of Shadows]] line 26 put the trapped voices at one-quarter hit points; [[Umbraeth Final Encounter]] and [[Narrative and Endings]] put the voices at half and the trembling mansion at one-quarter. The profile now matches the encounter note.
4. **Hint guidance said only one lair has scripted hints** (medium). [[Story & Rules/Storyline|Storyline]] line 72 sent the Dungeon Master to improvise for nineteen lairs; every lair note has earned hints in its first step. Line corrected.
5. **Two versions of each ending read-aloud, no instruction** (medium). [[Narrative and Endings]] has short boxes under Outcome decision and longer ones under the expanded runbook. A new line at the top of the runbook (line 111) says to read one version and gives the order for victory and for failure.
6. **Fifth toll and midnight boxed in two notes** (low). [[00 Start]] section 8b and [[Umbraeth Final Encounter]] both box the same two moments. A line in the encounter note (line 29) now says to read each moment once, from either note. A third, shorter summoning line in [[Story & Rules/Storyline|Storyline]] line 138 is left as the story summary.
7. **Entrance steps skipped two of the three dice** (medium). [[First-Time Dungeon Master Guide]] line 64 said to roll the Devil's Die and stopped; a reader without the tabletop would not roll quantity or twist. The step now names the d20 door, the d4 quantity and the d6 twist for each group.

The generated [[Halloween Campaign DM Walkthrough]] was rebuilt from its sources after these edits. No statistic, table, stat block or generator was changed.

### Balance findings that need a design choice (numbers left as they are)

8. **A lone low-level hero cannot win three or four monsters by fighting** (high). Scenario 2. [[Gameplay Balance Review]] line 24. Options: (a) leave the numbers and add one sentence of Dungeon Master advice that a lone hero facing three or more should be steered to the lair's hint, puzzle or a rescue by recall, and that losing is expected otherwise; (b) cap a lone hero's quantity at two; (c) let Shadeclaw's aid refresh each round for a lone hero. **Recommendation: (a)** now, because the content is frozen and it changes no number; consider (b) after live play.
9. **Splitting the party is suggested but is the losing plan** (high). Scenario 4. [[Story & Rules/Storyline|Storyline]] line 162 ("try a split night") and the collection figures in [[Gameplay Balance Review]]. Options: (a) reword the session plan to say splitting is a risk the heroes may choose, and note in the balance review that its collection figures assume the fights are won; (b) halve the quantity die for groups of two or fewer; (c) leave as is. **Recommendation: (a)**; it is advice, not a rebalance, but it changes a suggestion made by the story note, so it is left for the owner.
10. **Mixed starting levels make ordinary lairs deadly** (high). Scenario 5. [[Lair Scaling]] line 15 with [[First-Time Dungeon Master Guide]] line 17. A party at levels 4/1/1/1 loses four in ten random lairs and almost never finishes the night. Options: (a) keep the rule and advise in Session Zero that starting levels should be within one of each other; (b) build monsters for the average level, rounded up; (c) keep as is and rely on Dungeon Master judgment. **Recommendation: (a)**.
11. **One group that wins every fight still fails at midnight about half the time** (medium). Scenario 7. Containment at difficulty 15 with a +5 save is 55%; ten rounds give 54.3% for five types, and 8.6% with no Wisdom bonus. Combined with finding 9 the safe plan (stay together) is a coin flip and the fast plan (split) is deadly. Whole-night escape for four level 1 heroes together: 54.2%, rising to 74.7% if the collector adds 1d4 to the save. Options: (a) leave it and tell the Dungeon Master plainly that a midnight failure is a normal outcome and that help on the save (guidance-type spells, inspiration, bless) matters more than anything else; (b) lower containment to difficulty 13; (c) give advantage on containment for a duplicate of a type already bottled. **Recommendation: (a)**; the countdown and difficulty were approved in the design review (2026-12-15).
12. **Candy can be pooled on one hero without limit** (medium). Scenario 7. [[Tricks-or-Treats]] line 34 with [[Candy Adjudication]] line 38. After the hidden discovery a party holds on average four AC candies and four attack candies; on one fighter, +6 each turns scenario 2 from 0.2% to 72.0%. This may be intended as the reward for finding the secret. Options: (a) leave it; (b) allow only the rolling hero to eat AC and attack candy; (c) cap candy AC at +3. **Recommendation: (a)**, record it as intended, watch it in live play.
19. **The finale is short for a full fresh party and the dawn clock does not bind** (medium). Scenario 8. [[Gameplay Balance Review]] line 51 already calls its figure a lower bound. A fresh party of four wins in about three rounds at 87 to 100%. Options: (a) accept: the night's real danger is the lairs and the collection race, and the finale is the reward; (b) raise his hit points; (c) shorten the countdown. **Recommendation: (a)**; do not change approved scaling during the freeze.
20. **Defensive powers against a small, spent party are unwinnable** (medium). Scenario 8. [[Umbraeth Essence Powers]] line 37 (Suffering) with Regeneration, and [[Lair Scaling]] line 90 (no long rest on demand). Three heroes with no spell slots win 0.1% at level 6 and 0.0% at level 9. Options: (a) advise the Dungeon Master to end the night before the summoning when the fifth bottle arrives late in a session, so the finale starts after the between-session long rest (the session plan already puts it on its own night); (b) treat weapons as magical while a hero carries a bottled Essence; (c) leave as is. **Recommendation: (a)**.

### Resolution of the design choices (design review, 2026-12-15)

Each balance finding above is addressed by Dungeon Master guidance only. No rule, number, statistic, difficulty or hit point changed. The recommended option (a) was taken in every case.

| Finding | Addressed by | Where |
|---|---|---|
| 8. Lone low-level hero | Keep the roll; signal danger early, make the hint, puzzle, retreat and rescue clear | [[Story & Rules/Storyline\|Storyline]], [[Dungeon Master's Guide]] Session Zero, [[First-Time Dungeon Master Guide]], [[Gameplay Balance Review]] |
| 9. Splitting the party | Storyline reworded: splitting is a risk the heroes may choose; two groups at one door combine their encounters | [[Story & Rules/Storyline\|Storyline]], [[Dungeon Master's Guide]] Session Zero, [[First-Time Dungeon Master Guide]], [[Gameplay Balance Review]] |
| 10. Mixed starting levels | Session Zero: start at the same level or within one; the average hero level sets scaling | [[Dungeon Master's Guide]], [[First-Time Dungeon Master Guide]] |
| 11. Midnight failure | Difficulty 15 kept; about half of parties fail, normal outcome; ways to improve the save shown early | [[Dungeon Master's Guide]], [[First-Time Dungeon Master Guide]], [[Story & Rules/Storyline\|Storyline]] |
| 12. Candy pooling | Kept as an earned reward; to be watched in live play | [[Dungeon Master's Guide]], [[First-Time Dungeon Master Guide]] |
| 19. Short finale | Accepted; hit points and dawn countdown kept; a short finale is expected and fine | [[Umbraeth Final Encounter]], [[Dungeon Master's Guide]], [[First-Time Dungeon Master Guide]], [[Story & Rules/Storyline\|Storyline]] |
| 20. Defensive Umbraeth against a spent party | Plan the session break around the existing long rest before the finale; first thing to recheck in live play | [[Umbraeth Final Encounter]], [[Dungeon Master's Guide]], [[First-Time Dungeon Master Guide]], [[Story & Rules/Storyline\|Storyline]] |

The live-play gate in [[Campaign Release Review]] stays open; the long rest before the finale is the first item to recheck.

### Rule questions as recorded (undefined order or wording)

13. **Does a group have to release the Essence object to earn the reward?** (low) The lair notes list "Essence released for successful reward" (for example [[10 Headless Horseman Haunted Stable]] line 208) while [[Essence Collection and Corruption]] line 14 says releasing "does not change the award". Attempts are unlimited once the monsters are gone, so play is unaffected. Recommendation: the rules note wins; the award follows the cleared lair.
14. **Who may be the collector?** (low) [[Essence Collection and Corruption]] line 16 allows any living eligible hero, not only one from the group that earned the reward. Recommendation: play it as written (any living hero in the hall); it is what makes a high-Wisdom collector possible for a split party.
15. **Candy of Restoration and halved healing.** (low) Rotting Touch halves healing received ([[Umbraeth Essence Powers]] line 59) and names stabilizing and Shadeclaw's Sacrifice as exempt, but not Restoration ([[Candy Adjudication]] line 43). Recommendation: Restoration sets hit points to full and is not halved.
16. **A Trick crushed during a fight and a creature summoned later in that fight.** (low) [[Candy Adjudication]] lines 16 and 17: the ledger applies to "later encounters", but a late summon is a "later hostile creature". Recommendation: use the ledger as it stood when the encounter was built.
17. **Bad Luck Aura: first attack each round, or each enemy's first?** (low) [[Umbraeth Essence Powers]] line 73. Recommendation: one attack per round in total (the simulations used this reading).
18. **Smaller gaps.** (low) (a) Restoration cannot be used by a lone hero at zero hit points, since someone else must feed it ([[Tricks-or-Treats]] line 35); intended, worth one sentence to players. (b) A stable hero at zero hit points at reunion: may they spend Hit Dice in the short rest ([[Campaign Clock and Progression]] line 57)? Recommendation: yes, the short rest brings them to one hit point first. (c) His suggested starting squares ([[Umbraeth Final Encounter]] line 25) are under the chandelier's bright light, where Shroud of Shadow ([[Umbraeth Scaling]] line 82) does not apply; recommendation: say whether that is the intended opening or move him to dim floor. (d) "Successful committed group roll" ([[Essence Collection and Corruption]] line 15) is not in the glossary. (e) [[Campaign Release Review]] line 17 still describes the countdown as awaiting approval; it is a dated history paragraph and was left alone.

### Settled rule rulings (design review, 2026-12-15)

These were open rule questions (undefined order or wording). Each is now settled on paper by the most conservative reading of the written rules: the reading that follows the existing text most literally and changes the least, taking the recommendation above where it matched the text and the reading the simulations used, and otherwise the reading that adds no power to heroes or monsters beyond what is written. No statistic, number, difficulty, table or hit point changed. Each ruling is written as one or two sentences in the note where a Dungeon Master looks for it, marked as a ruling from the design review (2026-12-15). Use the rulings consistently at the table; reopen one only if live play exposes a material problem.

| Finding | Ruling | Written in |
|---|---|---|
| 13. Releasing the Essence object | The reward follows the cleared lair; releasing the painted object is not a separate condition, and the lair notes' "Essence released for successful reward" is read that way. | [[Essence Collection and Corruption]] (Inventory and collection), [[Dungeon Master's Guide]] section 06 |
| 14. Who may be the collector | Any living eligible hero in the hall, not only a member of the group that earned the reward. | [[Essence Collection and Corruption]] (Inventory and collection), [[Dungeon Master's Guide]] section 06 |
| 15. Candy of Restoration and halved healing | Restoration sets hit points to the full maximum and is not halved by Rotting Touch. | [[Candy Adjudication]] (Restoration row), [[Umbraeth Essence Powers]] (Rotting Touch) |
| 16. A creature that joins a fight after a Trick is crushed | It uses the shared ledger as it stood when the encounter was built; a Trick crushed during the fight waits for the next encounter. | [[Candy Adjudication]] (shared ledger rule), [[Dungeon Master's Guide]] section 06 Candy |
| 17. Bad Luck Aura | One attack roll per round in total, the first made by any enemy within the aura (the simulations used this reading). | [[Umbraeth Essence Powers]] (Bad Luck Aura) |
| 18a. Restoration for a lone hero at zero hit points | Cannot be used, because someone else must feed it; intended, and now said to players. | [[Tricks-or-Treats]] (Candy of Restoration) |
| 18b. A stable hero at zero hit points at reunion | The hero is living, takes the short rest and may spend Hit Dice under the class rules, healing from zero; the rest grants no extra hit point of its own. This is stricter than the earlier recommendation, which added one hit point the text does not give. | [[Campaign Clock and Progression]] (Clock-free activity), [[Dungeon Master's Guide]] section 10 |
| 18c. Umbraeth's starting squares | The written squares are the intended opening; he starts in the chandelier's bright light, so Shroud of Shadow does not apply until he stands in dim light or darkness, and he is not moved. | [[Umbraeth Final Encounter]] (Expanded final battle staging) |
| 18d. "Successful committed group roll" | A committed group's door roll whose destination lair was cleared of all its rolled monsters (the "cleared roll" of [[Lair Scaling]]); in a merged encounter each group's roll counts once. | [[Essence Collection and Corruption]] (Inventory and collection) |
| 18e. Countdown paragraph in the release review | Left as a dated history paragraph; the countdown's current status (approved) is stated elsewhere in that review. | [[Campaign Release Review]] (unchanged) |

## Corrections made in this validation

| Note | Line | Change |
|---|---|---|
| [[00 Start]] | 287 | Essence power recovery stated as decided |
| [[Dungeon Master's Guide]] | 89, 207 | Candy rulings and Essence recovery stated as decided |
| [[Campaign Search Index]] | 37 | Candy rulings described as recorded |
| [[Umbraeth, Lord of Shadows]] | 26 | Wound narration matched to the encounter note |
| [[Story & Rules/Storyline]] | 72 | Hint guidance matches the lair notes |
| [[First-Time Dungeon Master Guide]] | 64 | Door, quantity and twist dice named |
| [[Narrative and Endings]] | 111 | Which ending boxes to read, in order |
| [[Umbraeth Final Encounter]] | 29 | Read the toll and midnight once |
| [[Halloween Campaign DM Walkthrough]] | generated | Rebuilt from the notes above |

## Limits of this record

- The simulated heroes do not retreat, hide, use terrain, solve the lair's puzzle, spend hints or use Alistair. The monsters do not use profile special actions, and lair twists and hazards are not modelled outside scenario 6. Both omissions matter; they pull in opposite directions.
- Only four classes and one build each were used. Parties with more healing, more area damage or magical damage will differ.
- The whole-night runs use one fixed resurrection habit and no candy or absorption.
- Live table play of the nine scenarios is still required before the balance gate in [[Campaign Release Review]] can be ticked.
