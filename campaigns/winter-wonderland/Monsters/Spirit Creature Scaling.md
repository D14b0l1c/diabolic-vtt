---
visibility: dm-only
type: monster-scaling
---
# Spirit Creature Scaling

Baseline numbers for the three regular Spirit creatures of the [[Archives of Eternal Winter]]: [[Hollow Spirit]], [[Fallen Star Sentinel]] and [[Wraith of Despair]]. The same creature uses the same numbers in every Library room. Full production stat blocks (saving throw proficiencies, senses, languages, condition immunities, traits) are in each creature note (all three established 2026-12-10); [[Astravex, the Hope Eater]] is a guardian and scales separately. Not CR-validated or playtested.

## Scaling inputs

| Input | Meaning |
|---|---|
| L | Average character level of the heroes in the encounter (a campaign tier, not Challenge Rating) |
| P | Number of heroes, 3 to 5 |
| PB | Monster proficiency bonus by L: 1–4 +2, 5–8 +3, 9–12 +4, 13–16 +5, 17–20 +6 |

**Encounter lock.** Set the scaling when initiative is rolled. Maximum HP, AC, attack modifier and save DC stay fixed until the encounter ends; a hero dropping or leaving does not weaken the creatures. Rescale for the next encounter. Review mixed-level parties by hand, since scaling above a hero's level can be harsh on much lower-level companions.

## Shared statistics

> **Levels 8–12 (2026-12-28).** The regular creatures have smoothed rows at these levels: the level table in each creature's own note wins over the formulas and example rows here.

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

- **Hollow Spirit — Lantern of Lost Courage.** Action, 30 ft., one creature; Wisdom save against the signature DC or frightened of the spirit until the end of the target's next turn; once per encounter. *Borrowed Courage:* an ally within 5 ft. of the frightened creature uses an action to return the captured spark and end that fear, no check.
- **Fallen Star Sentinel — Fractured Constellation.** Action: mark two visible floor squares within 30 ft.; at the start of its next turn a 5-ft.-wide line between them deals psychic damage (Dexterity save for half): 1d8 (levels 1–4), 2d8 (5–10), 3d8 (11–16), 4d8 (17–20). Once per encounter; always show both marks. *Broken Oath:* an adjacent creature uses an action and makes a DC 12 Intelligence (History or Arcana) check to erase one mark and cancel the line.
- **Wraith of Despair — Extinguished Recovery.** Reaction, once per round, when a creature within 30 ft. is healed: Wisdom save or the healing drops by the wraith's PB (minimum 0), stored as a visible spark. Only one spark at a time; no new healing is captured while one is unresolved. *Rekindle the Spark:* a creature within 5 ft. uses an action and makes a DC 12 Wisdom (Medicine or Insight) check to return it to its original recipient (alive, within 30 ft.). If the wraith dies holding a spark, the healing returns to that recipient if alive and within 30 ft.

## District balance review

Established (owner-approved 2026-12-10), An arithmetic review of the three regulars together, not playtesting.

**Roles.** Hollow Spirit: fear and isolation, signature is an action, countered by Borrowed Courage (no check). Sentinel: defense and positioning, delayed action, Broken Oath (DC 12 Int). Wraith: healing suppression, reaction, Rekindle the Spark (DC 12 Wis). Toughness runs Sentinel > Wraith > Hollow at every level, and none has general damage resistance. Basic attack output is identical (psychic, slashing, necrotic respectively); expected damage per attack action against sample ACs is L1 2.65, L5 6.95, L11 10.7, L17 16.5, L20 15.2. Countermeasures reward different builds (Intelligence for constellations, Wisdom for sparks) and anyone can use Borrowed Courage.

**Signatures at scale.** Fear DC 12/13/15/18/18, constellation 1d8/2d8/3d8/4d8/4d8, healing cut 2/3/4/6/6 at L1/5/11/17/20. The constellation hurts grouped heroes most; the wraith matters most when someone is at 0 HP; fear deals no damage. Hollow Spirits and Sentinels give up their attack to use a signature; wraiths don't, so enemy count alone understates a room with wraiths.

### Room compositions and combined HP

H = Hollow Spirit, S = Sentinel, W = Wraith. Totals are arithmetic only; each creature keeps its own HP and powers.

| Room | 3 heroes | 4 heroes | 5 heroes | HP (3 / 4 / 5) |
|---|---|---|---|---|
| [[Entrance Courtyard]] | 1H | 1H | 2H | 8+4L / 8+4L / 16+8L |
| [[Hall of Chronicles]] | 1H+1S | 1H+1S | 2H+1S | 20+9L / 20+9L / 28+13L |
| [[Arcane Athenaeum]] | 1H+1W | 1H+1W | 2H+1W | 18+8L / 18+8L / 26+12L |
| [[Bestiary Chambers]] | 1H+1S | 1H+1S | 1H+2S | 20+9L / 20+9L / 32+14L |
| [[Hall of Sacred Relics]] | 1H+1S+1W | 2S+1W | 1H+2S+1W | 30+13L / 34+14L / 42+18L |
| [[Restricted Archives]] | 1S+2W | 2S+1W | 2S+2W | 32+13L / 34+14L / 44+18L |

The five-hero Hall of Sacred Relics total is 42 + 18L (corrects an earlier arithmetic slip; composition unchanged).

| Room | L1 | L5 | L11 | L17 | L20 |
|---|---|---|---|---|---|
| Courtyard | 12/12/24 | 28/28/56 | 52/52/104 | 76/76/152 | 88/88/176 |
| Chronicles | 29/29/41 | 65/65/93 | 119/119/171 | 173/173/249 | 200/200/288 |
| Athenaeum | 26/26/38 | 58/58/86 | 106/106/158 | 154/154/230 | 178/178/266 |
| Bestiary | 29/29/46 | 65/65/102 | 119/119/186 | 173/173/270 | 200/200/312 |
| Relic Hall | 43/48/60 | 95/104/132 | 173/188/240 | 251/272/348 | 290/314/402 |
| Restricted | 45/48/62 | 97/104/134 | 175/188/242 | 253/272/350 | 292/314/404 |

Basic attacks per round if every creature attacks: one per creature at L1–4, two from L5 (Courtyard 1–2, Chronicles/Athenaeum/Bestiary 2–3, Relic Hall and Restricted 3–4 creatures). Excludes opportunity attacks and constellations.

**High-threat rooms.** The Restricted Archives are the harder recovery test (one or two wraiths, manuscript disturbances, one exit) against the Relic Hall (fear with three or five heroes, one wraith, two exits). Both cap at four enemies.

**Level 1, three heroes** (about 10 HP and AC 14 each, a hypothetical party): expected enemy damage per round runs from 2.65 in the Courtyard to 7.95 in the high-threat rooms, enough in theory to wear through 30 party HP in about four rounds with no healing. Real fights differ (enemies fall, signatures replace attacks, damage spreads), but this is the top testing priority, together with the jump at level 5 Multiattack.

**District attrition.** Every default regular encounter, no rests: L1 184/192/271, L5 408/424/603, L11 744/772/1,101, L17 1,080/1,120/1,599, L20 1,248/1,294/1,848 HP for 3/4/5 heroes (excluding conditional Hollow Spirits, the optional Chronicles wraith, hazards and Astravex). The Library is an exploration district with safe bases, retreats, rests and a choice of collections, so the party should never be required to clear every room before Astravex.

**Decisions.** Keep all three regulars' numbers unchanged. Adopt the combined HP tables above. Playtest level 1 three-hero rooms and the level 5 Multiattack step first. Keep optional rooms, safe-base recovery and retreat as core balance features. Challenge Ratings are Calculated in each creature note; campaign-wide resource balance and combat validation are still pending.

## Encounter difficulty (Calculated)

2014 DMG encounter budget: each creature's XP from its calculated Challenge Rating, summed as base XP; the count multiplier (1: ×1, 2: ×1.5, 3–6: ×2) gives adjusted XP, compared with the per-hero thresholds times the party size. Adjusted XP measures difficulty only; awards use base XP. A creature below a quarter of the group's highest CR (when that is at least 1) is flagged for the weaker-creature exception and excluded only if it adds little tactically; none was flagged here. Compositions are the room table above, unchanged; the campaign threat labels stay. Status: Calculated, pending combat validation.

| Encounter | Heroes | DMG difficulty by scaling level |
|---|---|---|
| [[Entrance Courtyard]] | 3 | L1–20 below Easy |
| [[Entrance Courtyard]] | 4 | L1–20 below Easy |
| [[Entrance Courtyard]] | 5 | L1–20 below Easy |
| [[Hall of Chronicles]] | 3 | L1 Easy; L2–4 below Easy; L5–6 Easy; L7–20 below Easy |
| [[Hall of Chronicles]] | 4 | L1 Easy; L2–20 below Easy |
| [[Hall of Chronicles]] | 5 | L1 Easy; L2–4 below Easy; L5–6 Easy; L7–20 below Easy |
| [[Arcane Athenaeum]] | 3 | L1 Easy; L2–20 below Easy |
| [[Arcane Athenaeum]] | 4 | L1–20 below Easy |
| [[Arcane Athenaeum]] | 5 | L1 Easy; L2–20 below Easy |
| [[Bestiary Chambers]] | 3 | L1 Easy; L2–4 below Easy; L5–6 Easy; L7–20 below Easy |
| [[Bestiary Chambers]] | 4 | L1 Easy; L2–20 below Easy |
| [[Bestiary Chambers]] | 5 | L1 Medium; L2 Easy; L3–4 below Easy; L5–7 Easy; L8–20 below Easy |
| [[Hall of Sacred Relics]] | 3 | L1 Medium; L2 Easy; L3–4 below Easy; L5 Medium; L6–12 Easy; L13–15 below Easy; L16 Easy; L17 below Easy; L18–19 Easy; L20 below Easy |
| [[Hall of Sacred Relics]] | 4 | L1 Medium; L2 Easy; L3–4 below Easy; L5 Medium; L6–10 Easy; L11–17 below Easy; L18 Easy; L19–20 below Easy |
| [[Hall of Sacred Relics]] | 5 | L1 Medium; L2 Easy; L3–4 below Easy; L5 Medium; L6–10 Easy; L11–17 below Easy; L18 Easy; L19–20 below Easy |
| [[Restricted Archives]] | 3 | L1 Medium; L2 Easy; L3–4 below Easy; L5 Medium; L6–12 Easy; L13–15 below Easy; L16–19 Easy; L20 below Easy |
| [[Restricted Archives]] | 4 | L1 Medium; L2 Easy; L3–4 below Easy; L5 Medium; L6–10 Easy; L11–17 below Easy; L18 Easy; L19–20 below Easy |
| [[Restricted Archives]] | 5 | L1 Medium; L2 Easy; L3–4 below Easy; L5 Medium; L6–10 Easy; L11–17 below Easy; L18 Easy; L19–20 below Easy |
| [[Astravex, the Hope Eater]] (solo) | 3 | L1 Medium; L2 Easy; L3 below Easy; L4 Easy; L5–6 below Easy; L7–11 Easy; L12–16 below Easy; L17–20 Easy |
| [[Astravex, the Hope Eater]] (solo) | 4 | L1–2 Medium; L3 Easy; L4 below Easy; L5 Easy; L6–7 below Easy; L8 Easy; L9–13 below Easy; L14 Easy; L15–16 below Easy; L17–20 Easy |
| [[Astravex, the Hope Eater]] (solo) | 5 | L1 Hard; L2–4 Easy; L5–6 below Easy; L7–8 Easy; L9–11 below Easy; L12 Easy; L13–16 below Easy; L17–18 Easy; L19–20 below Easy |

Totals: below Easy 308, Easy 95, Medium 16, Hard 1, Deadly 0 (of 420). About 96% of variants rate Easy or below, including the high-threat rooms and Astravex: the encounter-difficulty finding in [[Consistency Audit]]. Example: Restricted Archives, three level 1 heroes: Sentinel 50 + two Wraiths 25 each = 100 base XP, ×2 = 200 adjusted, Medium (thresholds 75 / 150 / 225 / 300). The DMG budget doesn't capture environmental objectives, healing interference, overlapping control, counter actions or exploration attrition; the combat tests decide whether the CR method understates these fights or the encounters are light.

## Level 1 placement

Defer the Hall of Sacred Relics and Restricted Archives fights for three level 1 heroes until level 2 (at level 1 they reached 1.6–2.2% defeat and 2.3–2.5% death with established tactics). Introduce single signatures before combined encounters when four or five heroes start at level 1. Areas stay open to exploration, avoidance and later return; creatures attack active threats first; rescue and stabilizing guidance is in the [[DM Guide]]. No statistic changes. Results in [[Combat Validation Record]].
