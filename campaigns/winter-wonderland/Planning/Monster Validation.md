---
visibility: dm-only
type: planning
status: validated and frozen, 2026-12-18 (design review (2026-12-18))
---
# Monster Validation

**DM only.** Campaign-wide attrition and tactical validation of the 22 creature profiles (15 regular creatures, the five guardians, Morvanna and the Forsaken Claus), done on 2026-12-18 before their statistics were frozen. It follows the [[Combat Validation Record]] and [[Campaign Encounter and Advancement Budget]] and uses their parties, routes and level model. The [[Corrupted Elf]] meets the party on the roads, not in a fight event, and is outside this validation; its statistics are not frozen.

> [!warning] What this record is
> Every number below is a **seeded dice simulation** of the written statistics, not table play. Simulated heroes fight simply; creatures use their ordinary attacks, their once-per-encounter signatures, their reduced legendary strike and their Legendary Resistance, and nothing else. Restoration objectives, terrain, phases, counters and the DM's judgment are left out, so guardian and boss rows are a combat-only lower bound on what the heroes can do. Read the percentages as where the statistics are safe, risky or light, not as a prediction for one table.

## How to rerun

From the repository root: `node tools/winter_attrition.js` (add `--json FILE` for every number, `--quick` for a small run). It reads this pack's `content/area-events.json` and `content/monster-profiles`, computes each creature with the tabletop's own profile engine, and is reproducible from its seed (20261218). The full run takes under a minute.

## Method

- **Fights.** Every composition of the 23 fight events (53 compositions, plus Windborne Lament from [[Air Creature Scaling]], which the route budget names), at each level a preset meets it, for three, four and five heroes: 972 rows, 1,000 fights each, a fresh party every time.
- **Heroes** (as in the [[Combat Validation Record]]): 2014 rules, standard array, average hit points. Three heroes are a Fighter, a Cleric and a Wizard; four add a Rogue; five add a Ranger. The Cleric heals a fallen ally first and uses Spiritual Weapon and Spirit Guardians; the Wizard uses an area spell against two or more creatures, single-target spells against one, Shield when badly hurt; casters spend at most one leveled spell in a regular fight and as many as they like against a guardian or boss.
- **Creatures.** Ordinary attacks and Multiattack; each damaging or controlling signature once, a regular creature in the first round when it is worth it, a guardian or boss every other round; delayed areas catch a hero 40% of the time (the rest step out); areas catch two heroes; the 1/round reduced legendary strike; Legendary Resistance against leveled spells; damage resistances and immunities as written. Creatures attack standing heroes, melee creatures preferring the heroes in front.
- **Levels** (the budget's model): the first fight of the first district at the starting level; the rest of the Archives and Astravex at +1; the Hall of Silent Bells and the House of the Hearth at +2; the Grand Workshop and the Starlit Reindeer Barn at +3; the palace and Morvanna at +4; the Forsaken Claus at +5. Presets start at 1, 3, 5, 6, 10 and 13.
- **Whole campaigns.** One persistent party through the Focused, Standard or Completionist route of the budget, with hit points, Hit Dice, spell slots and short-rest features carried between fights. Each fight takes an hour, travel between districts two, a short rest one, a long rest eight, one long rest per 24 hours (the party waits if it wants one sooner), and a long rest in the Sanctum before the Forsaken Claus ([[Rest, Death and Defeat]]). **Rules-aligned:** after a won fight a long rest below 50% hit points or a third of spell slots (75% / 60% before a guardian or boss), otherwise a short rest below 70% (85%). **Pressing on:** a long rest below 35% or 20% (60% / 40%), a short rest below 55% (70%). With no healing to hand, another hero stabilizes a dying ally (the [[DM Guide]]'s advice). The party withdraws when half of it is down or it is under 25% of its hit points while the enemies keep over 20% of theirs, rests and comes back to the same wounded creatures, at most three times. A dead hero is replaced at the next district. 2 recovery policies × 3 routes × 6 presets × 3 party sizes × 300 campaigns: 32,400 campaigns.
- **Bands for a fight:** deadly at 2% or more total party defeats or 3% or more fights with a hero death; hard when half the fights or more drop a hero; light ("trivial") when the party loses under 5% of its hit points, drops nobody in 99% of fights and needs two rounds or fewer; otherwise in band.

## Fights, fresh party

**No fight is deadly or hard at the levels the campaign meets it.** 604 of 972 rows are light, 368 in band. Lowest victory 99.9%, highest total party defeat 0.1%, highest share of fights with a hero death 0.6% (Guardians of the Sacred Testament, Guardians of Forbidden Knowledge and the Fire combined high-threat room, all at their first level for three heroes).

Ranges over the presets' levels and three to five heroes:

| Event | Composition | Levels | Hero drop | Party HP lost | Rounds | Light rows |
|---|---|---|---|---|---|---|
| A Shadow at the Crossroads | Hollow Spirit | 2–14 | 0% | 0–1% | 1 | 18 of 18 |
| The Guardians of Forgotten Knowledge | The Wandering Guide | 1–13 | 0% | 0–1% | 1 | 18 of 18 |
| | The Broken Celestial Oath | 2–14 | 0–1% | 1–10% | 1–3 | 16 of 18 |
| | The Stolen Restoration | 2–14 | 0% | 1–7% | 1–2 | 14 of 18 |
| | The Keeper of the Lost Records | 2–14 | 0–2% | 1–10% | 1–3 | 15 of 18 |
| | Guardians of the Sacred Testament | 2–14 | 0–8% | 4–20% | 2–4 | 3 of 18 |
| | Guardians of Forbidden Knowledge | 2–14 | 0–10% | 5–22% | 2–4 | 2 of 18 |
| Astravex, the Hope Eater | Astravex | 2–14 | 0–4% | 1–14% | 2–3 | 12 of 18 |
| The Broken Carol | Screaming Caroller | 3–15 | 0% | 2–6% | 1 | 17 of 18 |
| The Lost Procession and Unanswered Choir | The Lost Procession | 3–15 | 0% | 5–14% | 1–2 | 0 of 18 |
| | The Unanswered Choir | 3–15 | 0% | 3–7% | 1–3 | 12 of 18 |
| | Windborne Lament | 3–15 | 0% | 2–8% | 1–3 | 12 of 18 |
| | Sacred Bell Approach | 3–15 | 0–1% | 7–20% | 2–4 | 0 of 18 |
| Vaeloria, the Silent Song | Vaeloria | 3–15 | 0% | 2–12% | 2–3 | 10 of 18 |
| The Restless Ember | Ember Imp | 3–15 | 0% | 1–3% | 1 | 18 of 18 |
| The Burning Household Guard | The Household Watch | 3–15 | 0–1% | 2–9% | 1–2 | 13 of 18 |
| | The Restless Hearthkeeper | 3–15 | 0% | 1–4% | 1–2 | 18 of 18 |
| | The Angry Hearth | 3–15 | 0–2% | 3–9% | 1–2 | 10 of 18 |
| | The Burning Household Guard | 3–15 | 0–2% | 5–13% | 1–3 | 0 of 18 |
| | The Kindling of Wrath | 3–15 | 0–1% | 4–10% | 1–3 | 7 of 18 |
| | The Scorched Procession | 3–15 | 0–3% | 6–18% | 2–3 | 0 of 18 |
| | The Wrathful Guard | 3–15 | 0–2% | 5–13% | 2–3 | 0 of 18 |
| | Combined (high threat) | 3–15 | 0–4% | 8–21% | 2–4 | 0 of 18 |
| Ignarok, the Black Hearth | Ignarok | 3–15 | 0–1% | 2–18% | 2–3 | 7 of 18 |
| The Unwanted Present | Gift Mimic | 4–16 | 0% | 1–3% | 1–2 | 18 of 18 |
| The Hoard's Protectors | The Unregistered Inventory | 4–16 | 0% | 0–4% | 1–2 | 18 of 18 |
| | The Unclaimed Collection | 4–16 | 0% | 2–4% | 1–2 | 18 of 18 |
| | The Possessive Gifts | 4–16 | 0% | 3–8% | 1–3 | 11 of 18 |
| | The Greedy Assembly | 4–16 | 0% | 3–8% | 1–3 | 11 of 18 |
| | The Locked Collection | 4–16 | 0% | 4–8% | 1–3 | 9 of 18 |
| | The Unfinished Production Line | 4–16 | 0% | 2–8% | 1–3 | 10 of 18 |
| | The Guarded Storehouse | 4–16 | 0% | 3–8% | 2–3 | 7 of 18 |
| | The Hoard's Protectors | 4–16 | 0% | 3–9% | 2–3 | 9 of 18 |
| | Combined (high threat) | 4–16 | 0–1% | 6–18% | 2–5 | 0 of 18 |
| Gildrath, the Hoarder | Gildrath | 4–16 | 0% | 2–9% | 2–4 | 9 of 18 |
| The Disturbed Spring | Frostbound Nymph | 4–16 | 0% | 0–1% | 1 | 18 of 18 |
| The Frozen Watch | The Frozen Basin | 4–16 | 0% | 1–4% | 1–2 | 18 of 18 |
| | The Forgotten Protector | 4–16 | 0% | 1–4% | 1–2 | 18 of 18 |
| | The Fractured Fellowship | 4–16 | 0% | 0–2% | 1–2 | 18 of 18 |
| | The Waters of Distrust | 4–16 | 0% | 2–6% | 1–3 | 12 of 18 |
| | The Broken Promise | 4–16 | 0% | 1–6% | 1–3 | 14 of 18 |
| | The Silent Reservoir | 4–16 | 0% | 3–9% | 1–3 | 12 of 18 |
| | The Unforgiven | 4–16 | 0% | 2–9% | 2–3 | 11 of 18 |
| | The Frozen Watch | 4–16 | 0% | 3–9% | 1–3 | 9 of 18 |
| | Combined (high threat) | 4–16 | 0% | 4–15% | 2–4 | 5 of 18 |
| Crysalith, the Heartless | Crysalith | 4–16 | 0% | 2–7% | 2–3 | 12 of 18 |
| The Gates of the First Winter | Fallen Star Sentinel | 5–17 | 0% | 0–2% | 1–2 | 18 of 18 |
| The Chamber of Ancient Spirit | Fallen Star Sentinel | 5–17 | 0% | 0–2% | 1–2 | 18 of 18 |
| The Chamber of Primordial Air | Frostwind Specter | 5–17 | 0% | 2–5% | 1 | 17 of 18 |
| The Chamber of the Primordial Flame | Wrath Elemental | 5–17 | 0% | 1–5% | 1–2 | 18 of 18 |
| The Chamber of Ancient Foundations | Avarice Golem | 5–17 | 0% | 1–5% | 1–2 | 17 of 18 |
| The Chamber of Preserved Waters | Frozen Heart Elemental | 5–17 | 0% | 1–4% | 1–2 | 18 of 18 |
| Severance of the Primordial Ward Network | Morvanna | 5–17 | 0% | 2–9% | 2–3 | 9 of 18 |
| The Forsaken Claus | The Forsaken Claus | 6–18 | 0–2% | 5–21% | 3–4 | 0 of 18 |

Reading: single introductory fights and the palace's keepers are light for a full fresh party, as intended for teaching fights and ward chambers; the combined high-threat rooms, the Archives' two hardest rooms, the Sacred Bell Approach and the Forsaken Claus carry the pressure. Combat-only guardian and boss fights end in two to four rounds; restoration and combined play, which this run leaves out, change the route, not the danger.

## Whole campaigns

No hero death and no total party defeat in most groups; ranges over the six presets:

| Recovery | Route | Heroes | No hero death | Total party defeat | Long rests | Short rests | Fights per day | Damage per day (mean) | Damage per day (90th) | Spell slots per day |
|---|---|---|---|---|---|---|---|---|---|---|
| Rules-aligned | Focused | 3 | 100% | 0% | 2.2–4.1 | 0.4–1.3 | 1.4–2.2 | 15–22% | 26–36% | 43–79% |
| Rules-aligned | Focused | 4 | 100% | 0% | 2.1–4.0 | 0.1–0.7 | 1.4–2.2 | 11–16% | 19–26% | 44–77% |
| Rules-aligned | Focused | 5 | 100% | 0% | 2.0–3.8 | 0.0–0.4 | 1.5–2.3 | 8–13% | 14–22% | 39–72% |
| Rules-aligned | Standard | 3 | 99.3–100% | 0% | 4.8–6.0 | 1.4–2.3 | 3.0–3.6 | 34–48% | 59–94% | 32–86% |
| Rules-aligned | Standard | 4 | 100% | 0% | 3.5–5.4 | 0.5–1.9 | 3.3–4.7 | 22–32% | 42–70% | 42–95% |
| Rules-aligned | Standard | 5 | 100% | 0% | 3.7–6.9 | 0.2–1.9 | 2.7–4.5 | 18–29% | 41–52% | 40–83% |
| Rules-aligned | Completionist | 3 | 99.7–100% | 0% | 5.6–8.3 | 2.8–5.1 | 3.7–5.1 | 39–55% | 66–116% | 39–81% |
| Rules-aligned | Completionist | 4 | 100% | 0% | 4.8–7.5 | 0.6–2.3 | 4.0–5.9 | 23–35% | 43–75% | 46–84% |
| Rules-aligned | Completionist | 5 | 100% | 0% | 4.8–9.9 | 0.3–2.8 | 3.1–5.9 | 21–35% | 41–62% | 46–77% |
| Pressing on | Focused | 3–5 | 100% | 0% | 2.0–2.9 | 0.0–0.2 | 1.8–2.3 | 10–27% | 20–51% | 39–101% |
| Pressing on | Standard | 3 | 99.7–100% | 0–0.3% | 3.5–5.1 | 1.2–1.9 | 3.4–4.7 | 45–61% | 76–137% | 43–100% |
| Pressing on | Standard | 4–5 | 99.7–100% | 0% | 2.8–5.0 | 0.2–1.0 | 3.5–5.5 | 23–40% | 51–100% | 51–110% |
| Pressing on | Completionist | 3 | 98.0–100% | 0–0.7% | 4.5–5.8 | 1.7–3.3 | 5.0–6.2 | 48–85% | 82–163% | 47–103% |
| Pressing on | Completionist | 4–5 | 99.3–100% | 0% | 3.3–6.1 | 0.4–1.4 | 4.8–7.8 | 29–52% | 53–113% | 56–108% |

"Damage per day" is the hit points the party lost between two long rests, as a share of its maximum; above 100% means short rests and healing carried it through more than one full set of hit points. "Spell slots per day" can pass 100% because the Wizard's short-rest recovery refills slots.

Party state at initiative (mean hit points over the groups, lowest single campaign, mean spell slots):

| Guardian or boss | Rules-aligned | Pressing on |
|---|---|---|
| Astravex | 92–100%, lowest 78%, slots 64–100% | 83–100%, lowest 61%, slots 53–100% |
| Vaeloria | 95–100%, lowest 85%, slots 77–100% | 83–100%, lowest 70%, slots 60–100% |
| Ignarok | 93–100%, lowest 78%, slots 66–100% | 82–98%, lowest 61%, slots 49–97% |
| Gildrath | 94–100%, lowest 80%, slots 72–100% | 84–100%, lowest 65%, slots 50–100% |
| Crysalith | 94–100%, lowest 79%, slots 70–100% | 85–100%, lowest 70%, slots 47–100% |
| Morvanna | 92–100%, lowest 76%, slots 69–100% | 84–100%, lowest 61%, slots 49–99% |
| The Forsaken Claus | 100% (long rest in the Sanctum) | 100% |

**Where the risk is.** 32,400 campaigns: 4 total party defeats, all under the pressing-on policy with three heroes starting at level 1 or 3; 22 hero deaths (5 rules-aligned, 17 pressing on), all by failed death saving throws, all but one with three heroes. They come after earlier fights have drained the party, in the Fire combined high-threat room (at level 3 and 5), the Restricted Archives (Guardians of Forbidden Knowledge, level 2), the Sacred Bell Approach (level 3) and the Earth and Water combined rooms. The same rooms are in band for a fresh party: the risk is attrition, which the rest advice covers.

## Tactical validation

Checked for every creature: its actions and tactics against its rooms (with the heights now on six maps: the Sanctum's 10-ft. balcony and village stair, the Grand Workshop's and the Starlit Reindeer Barn's 1-ft. platforms, the Underground Passage's and the Crown entrance's 10-ft. stairs, the throne room's 2-ft. dais), its action economy, its legendary resources and its combinations with the creatures it fights beside. Reach and range use the tabletop's rule distance, the longer of the flat distance and the height difference.

| Creature | Finding | Outcome |
|---|---|---|
| Hollow Spirit, Wraith of Despair, Frostwind Specter | Hovering flyers with 5-ft. reach; their notes already keep them within melee reach | No change |
| Weeping Harpy, Ember Imp | Winged flight without hover; perches and fireplaces stay reachable by their map needs | No change |
| Screaming Caroller | Ranged attacker; Countermelody and silence answer it | No change |
| Fallen Star Sentinel | Its telegraphed line works on a stair: the stars are placed on the floor the DM chooses | No change |
| Gift Mimic and Corrupted Nutcracker | The grapple then crush combination is designed and taught (Jammed Mechanism, ally help, one mark per hero) | No change |
| Avarice Golem, Molten Toy Soldier, Wrath Elemental, Frozen Heart Elemental, Ice Revenant, Frostbound Nymph | Ground creatures; their signatures, counters and map needs hold on every map, none of which has heights | No change |
| Astravex | Large, flies and hovers, 10-ft. reach: hovering 10 ft. up he could strike melee heroes who cannot reach him. His legendary actions and Legendary Resistance were kept as plain values and a note, which the tabletop cannot count | Flying-in-melee instruction added; legendary actions and Legendary Resistance made counted fields with the same numbers |
| Vaeloria | The same hovering reach problem (Shiver Note's ceiling rule did not cover it) | Flying-in-melee instruction added |
| Ignarok | Cannot fly; 10-ft. reach on the ground | No change |
| Gildrath | Starts on a 1-ft. platform walked as a ramp: no reach change, no advantage | No change |
| Crysalith | The same on her 1-ft. platform | No change |
| Morvanna | Her 2-ft. dais is walked as a ramp; her 5-ft. staff still reaches a hero below (rule distance 5 ft.); her bastions block sight at every height | No change |
| The Forsaken Claus | Below level 9, or once Air is purified, he cannot teleport; once Water is purified he has no ranged attack; heroes at the back of the Sanctum balcony are out of his 10-ft. reach | DM line added to [[00 Sanctum of the First Star]]: the balcony is not a refuge; he climbs a stair, squeezing under the ordinary rules, and uses his area powers |

Legendary resources by party size are consistent across the five guardians, Morvanna and the Forsaken Claus: none at levels 1–4; 0 / 1 / 1 at 5–10; 1 / 1 / 2 at 11–16; 1 / 2 / 2 at 17–20 (three / four / five heroes), Legendary Resistance 1 at 11–16 and 2 at 17–20. No profile has lair actions. No combination found deals damage that a counter, a save or a step out of an area cannot answer.

## Decisions (design review (2026-12-18))

1. **Difficulty: statistics unchanged.** No boss increase for four or five heroes and no reduction for three. Added to the [[DM Guide]]: for parties of three heroes, strongly recommend a rest before the Restricted Archives or the combined high-threat Fire encounter, particularly if earlier encounters have depleted their resources; resting stays the players' choice.
2. **Flying in melee** (Astravex and Vaeloria): they remain within reach of grounded melee heroes whenever engaging them in melee and never deliberately hover beyond that reach while using their own 10-ft. reach; a tactical instruction, not a limit on flight, hovering, repositioning or height.
3. **The Sanctum balcony** in the Forsaken Claus fight is not a guaranteed refuge (see above). No extra teleportation, ranged attack or movement for him; purifying Air and Water keeps its benefit.
4. **Astravex's legendary resources** are counted fields like the other guardians', with the same numbers. A data normalization, not a balance change.

## Freeze

The 22 profiles carry `"statsFrozen": "2026-12-18"`, and the tabletop's tests pin every statistic the profile engine computes from them, levels 1–20 for three, four and five heroes. A later change to a statistic needs a documented balance issue and a new approval; wording and tactics may still be clarified.

## Balance issue and ruling, 2026-12-23 (owner approved)

**Issue.** In a full playthrough with no DM, four heroes of levels 10, 6, 6 and 6 at full health were all knocked out by the regular creatures at a map entrance, while the Forsaken Claus did about 30 damage to the whole party in his fight: his once-per-fight powers took the place of his strikes.

**Ruling.** The number of creatures is unchanged (each hero's d4, halved, plus the placed guardians).

| | Before (level 7) | After (level 7) |
|---|---|---|
| Regular creatures: HP / AC / attack | 36–51 / 12–15 / +5 | 24 / 13 / +5 |
| Regular creatures: two strikes each | 1d8 + 2 | 1d6 + 1 |
| Regular creatures: saving-throw power | 2d6–3d6, DC 13, everyone in range | 1d6, DC 12, two heroes at the most |
| Forsaken Claus: HP for four heroes | 163 | 220 |
| Forsaken Claus: strikes a turn | 2, or a power instead | 3, and a power with them |
| Forsaken Claus: Aura of Lost Hope | 1d6 | 2d6 |

Levels 9–20 of the regular creatures are unchanged; at levels 1–4 no creature has more than 24 HP. The five guardians and Morvanna are unchanged. The 22 profiles are now marked `"statsFrozen": "2026-12-23"`. The figures are estimates from average damage, not yet proven by another playthrough.

## Levels 8 to 12 smoothed, 2026-12-28 (owner approved for testing)

**Issue.** The ruling above holds the regular creatures down through level 8 and stops there. From level 8 to level 9 their Hit Points doubled or more (24 to 43–61), with +2 to hit, DC +3 and bigger dice at once.

**Change.** All fifteen regular creatures and the Corrupted Elf climb in even steps from the unchanged level 7 row to the unchanged level 13 row:

| Level | Elf HP | Gift Mimic HP | Nutcracker HP | Golem HP | Caroller HP | Attack | DC | Basic damage |
|---|---|---|---|---|---|---|---|---|
| 7 (as before) | 24 | 24 | 24 | 24 | 24 | +5 | 12 | 1d6 + 1 |
| 8 | 28 | 29 | 32 | 33 | 28 | +5 | 12 | 1d6 + 2 |
| 9 | 33 | 35 | 41 | 43 | 34 | +6 | 13 | 1d8 + 2 |
| 10 | 39 | 41 | 50 | 53 | 40 | +6 | 14 | 1d8 + 2 |
| 11 | 46 | 48 | 59 | 62 | 47 | +7 | 14 | 2d6 + 2 |
| 12 | 53 | 55 | 68 | 72 | 55 | +7 | 15 | 2d6 + 3 |
| 13 (as before) | 59 | 62 | 77 | 81 | 60 | +8 | 16 | 2d6 + 3 |

The other eleven, added the same day with the same attack, DC and damage (hit points worked out from the curves above):

| Level | Hollow Spirit, Ember Imp | Frostbound Nymph, Wraith of Despair, Frostwind Specter | Weeping Harpy | Ice Revenant, Molten Toy Soldier, Fallen Star Sentinel | Wrath Elemental, Frozen Heart Elemental |
|---|---|---|---|---|---|
| 7 (as before) | 24 | 24 | 24 | 24 | 24 |
| 8 | 28 | 29 | 29 | 32 | 33 |
| 9 | 34 | 35 | 36 | 41 | 42 |
| 10 | 40 | 41 | 42 | 50 | 52 |
| 11 | 47 | 48 | 49 | 59 | 61 |
| 12 | 55 | 55 | 57 | 68 | 70 |
| 13 (as before) | 60 | 61, 62, 62 | 64 | 77 | 79 |

Two attacks at every one of these levels. Armor Class, saving throws and the dice of the signature powers are unchanged, so those still step up at level 9. The fifteen frozen profiles are marked `"statsFrozen": "2026-12-28"`; the elf was never frozen.

**Simulated fights.** `node tools/winter_level_sweep.js` plays the groups that wait on arrival (each hero's d4, halved; one elf for each hero) for two to six heroes, with the model of the attrition run. Four heroes in the Grand Workshop, tired (60% of their hit points, no spell slots left), 2,000 fights a cell, won / heroes down at the end:

| Level | 7 | 8 | 9 | 10 | 11 | 12 | 13 |
|---|---|---|---|---|---|---|---|
| Before | 96% / 0.4 | 99% / 0.2 | 59% / 2.1 | 63% / 1.9 | 51% / 2.4 | 52% / 2.4 | 54% / 2.3 |
| Smoothed, 1d8 + 2 at level 10 (kept) | 96% / 0.4 | 95% / 0.5 | 83% / 1.1 | 85% / 1.0 | 68% / 1.8 | 57% / 2.2 | 54% / 2.3 |
| Smoothed, 1d10 + 2 at level 10 (rejected as the standard) | 96% / 0.4 | 95% / 0.5 | 83% / 1.1 | 76% / 1.5 | 68% / 1.8 | 57% / 2.2 | 54% / 2.3 |

The same party in the Hall of Silent Bells (Screaming Caroller, Frostwind Specter, Weeping Harpy):

| Level | 7 | 8 | 9 | 10 | 11 | 12 | 13 |
|---|---|---|---|---|---|---|---|
| Before | 97% / 0.4 | 99% / 0.1 | 62% / 2.0 | 68% / 1.8 | 51% / 2.4 | 54% / 2.3 | 55% / 2.2 |
| Smoothed | 97% / 0.4 | 97% / 0.4 | 86% / 1.0 | 84% / 1.1 | 65% / 1.9 | 55% / 2.2 | 55% / 2.2 |

A fresh party wins at least 98% of these fights at every level and size, before and after; the change shows in the hit points it loses. The same limits apply as above: a model, not table play.

## Group sizes, 2026-12-28 (owner approved)

**Issue.** In simulated fights four tired heroes (60% of their hit points, no spell slots) won the fights in the district buildings 87 to 99% of the time at levels 4 to 10, but only 19 to 69% at levels 1 to 3 and 36 to 74% at levels 11 to 20.

**Ruling.** Smaller groups at levels 1 to 3 and 11 to 20. The creatures and their numbers do not change, nor do the guardians. The table of limits is in `../content/README.md`.

| Four tired heroes, fights won | 1 | 2 | 3 | 4 to 10 | 11 | 12 | 13 to 16 | 17 to 20 |
|---|---|---|---|---|---|---|---|---|
| District buildings, before | 19% | 41% | 69% | 87 to 99% | 74% | 60% | 49 to 59% | 36 to 41% |
| District buildings, after | 99% | 91% | 91% | 87 to 99% | 94% | 88% | 83 to 89% | 82 to 87% |
| Fallen Star Sentinels, before | 2% | 9% | 21% | 39 to 97% | 24% | 12% | 10 to 12% | 4 to 8% |
| Fallen Star Sentinels, after | 95% | 100% | 87% | 73 to 97% | 89% | 82% | 78 to 84% | 60 to 70% |

A hero alone, fresh, wins 92% or more of these fights with a DM and all of them without one. Three heroes have the hardest time: tired, 70 to 84% in the district buildings at levels 2 to 5, 9, 10 and 12 to 20.

Each number is from 500 simulated fights for a room (`docs/fight-simulator.md` of the tabletop), with the creature numbers smoothed between levels 8 and 12. The heroes are a model with no magic items, on open ground. A playthrough has not confirmed it yet.
