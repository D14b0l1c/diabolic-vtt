---
visibility: dm-only
type: monster-scaling
---
# Air Creature Scaling

Baseline numbers for the three regular Air creatures of the [[Hall of Silent Bells]]: [[Screaming Caroller]], [[Frostwind Specter]] and [[Weeping Harpy]]. Guardian: [[Vaeloria, the Silent Song]] (scales separately). Relic: [[Bell of Joy]]. Bestiary: [[The Beasts of the Howling Winds]]. Not CR-validated or playtested.

## District identity

Virtue Joy, corrupted to Sorrow. Damage affinities thunder and cold. Combat is about sound, wind, displacement and emotional disruption: movement and positioning rather than the Spirit district's endurance and healing denial. There is deliberately no heavily armored creature like the [[Fallen Star Sentinel]]. Districts can be explored in any order, so Air is not harder just because it was designed second.

## Shared rules

> **Levels 8–12 (2026-12-28).** The regular creatures have smoothed rows at these levels: the level table in each creature's own note wins over the formulas and example rows here.

Everything offensive is the same as [[Spirit Creature Scaling]]: L is the average participating hero level, locked when initiative begins; the same PB, attack modifier (PB + 2 + floor(L/8)), signature DC (10 + PB + floor(L/8)), basic damage bands (1d6+1, 1d8+2, 2d6+3, 2d8+4) and level 5 Multiattack; no party-size change to individual creatures. Each signature keeps its own damage, save, range and countermeasure. The standard DC 12 applies only to countermeasures that call for a check (Anchor the Draft and Answer the Lament don't).

| Statistic | Screaming Caroller | Frostwind Specter | Weeping Harpy |
|---|---|---|---|
| Role | Sonic disruption | Directional displacement | Single-target control |
| Type | Medium humanoid | Medium elemental | Medium monstrosity |
| HP | 8 + 4L | 10 + 4L | 12 + 4L |
| AC | 11 + floor(L/5) | 12 + floor(L/5) | 12 + floor(L/5) |
| Basic attack | Discordant Note (ranged, thunder) | Frostwind Touch (cold) | Raking Talons (slashing) |
| Signature | Discordant Noel | Procession of the Lost Wind | Lament of the Unanswered Bell |
| Countermeasure | Countermelody | Anchor the Draft | Answer the Lament |

The Caroller is the most fragile but attacks at range; the Specter sits in the middle and pushes heroes around; the Harpy has the most HP, flies, and locks down one target. Full stat blocks: [[Screaming Caroller]], [[Frostwind Specter]] and [[Weeping Harpy]], all established 2026-12-10. Map anchor requirements for the Specter are in [[Frostwind Specter - Powers]].

| L | Caroller HP/AC | Specter HP/AC | Harpy HP/AC |
|---|---|---|---|
| 1 | 12/11 | 14/12 | 16/12 |
| 5 | 28/12 | 30/13 | 32/13 |
| 10 | 48/13 | 50/14 | 52/14 |
| 15 | 68/14 | 70/15 | 72/15 |
| 20 | 88/15 | 90/16 | 92/16 |

## Provisional encounter roles

The Hall of Silent Bells rooms are not designed yet, so these are roles, not rooms; fixed rooms, coordinates and final compositions come with the map.

| Role | Threat | 3 heroes | 4 heroes | 5 heroes | Purpose |
|---|---|---|---|---|---|
| The Broken Carol (first corrupted carol) | Low | 1 Caroller | 1 Caroller | 2 Carollers | Sonic damage and Countermelody |
| Ceremonial performance area | Moderate | | | | Cone positioning |
| The Lost Procession (wind-assisted) | Moderate | 1 Caroller, 1 Specter | same | 2 Carollers, 1 Specter | Reaction denial meets forced movement |
| The Unanswered Choir (sorrowful choir) | High | 1 Caroller, 1 Harpy | same | 1 Caroller, 2 Harpies | Sonic pressure plus single-target control |
| Sacred bell approach | High | 1 Caroller, 1 Specter, 1 Harpy | same | 2 Carollers, 1 Specter, 1 Harpy | All three; HP 30+12L / 30+12L / 38+16L |
| Vaeloria | Extreme | | | | Guardian: [[Vaeloria, the Silent Song]] |

**Lost Procession safeguard.** Discordant Noel can deny the reaction a hero needs for Anchor the Draft. That interaction is real, but never combine them so every countermeasure is impossible: the room needs several fixed supports, open movement paths and a chance to suppress the Caroller before the push. Answer the Lament is an action, so Discordant Noel doesn't block it.

## Air district balance review

Established (owner-approved 2026-12-10), Analysis, not playtesting.

| | Caroller | Specter | Harpy |
|---|---|---|---|
| Type | Humanoid | Elemental | Monstrosity |
| Basic attack | Ranged thunder | Melee cold | Melee slashing |
| Speed | 30 ft. | 30 ft., fly 40 ft. (hover) | 20 ft., fly 40 ft. |
| Signature save | Constitution | Strength | Wisdom |
| Signature | 1d6–4d6 thunder, reaction denial | 1d6–4d6 cold, 10-ft. push | Incapacitated, no damage |
| Countermeasure (cost) | Countermelody (action, DC 12) | Anchor the Draft (reaction) | Answer the Lament (action) |
| Strength | Ranged pressure, reaction denial | Mobility, cold resistance, displacement | Incapacitation, flight |
| Weakness | Fragile, can be silenced | Needs heroes off anchors, single use | Damage breaks it; ordinary wings |

The toughness order (Harpy > Specter > Caroller) holds at every level, though cold resistance can make the Specter tougher against some parties. Basic attack output matches the Spirit regulars (expected per action L1 2.65, L5 6.95, L11 10.7, L17 16.5, L20 15.2). Every Air signature is an action, so unlike the Wraith none can attack and use its signature in the same turn. The Lament scales only through its DC, never longer or wider.

### How the controls combine

| First effect | Then | Result |
|---|---|---|
| Discordant Noel | Anchor the Draft | Blocked while reactions are denied |
| Discordant Noel | Answer the Lament, Countermelody | Still possible (actions) |
| Discordant Noel | Lament | Both apply separately |
| Lament | Anchor the Draft | Blocked; the Strength save still happens |
| Lament | Procession or Noel damage | Damage ends the Lament; the push or reaction denial still applies |
| Procession | Answer the Lament, Countermelody | The push may move heroes out of range |

**Highest risk: Discordant Noel, then the Procession.** With an anchor, a +2 Strength save is pushed 20% (L1), 25% (L5), 36% (L11), 56% (L17–20) of the time; after reaction denial it's 45%, 50%, 60%, 75%. Keep this synergy, but mixed rooms must offer other answers: Countermelody, several routes, solid cover, enough anchors, sensible start positions and clearly marked hazards, and never denial plus push into a lethal fall.

**Lament plus push** is threatening but partly self-limiting: the Specter's cold damage (and the Caroller's thunder) frees the lamenting hero. Don't change any creature so the Lament survives damage.

| Hero state | Countermelody | Anchor the Draft | Answer the Lament (as helper) |
|---|---|---|---|
| Unaffected | Yes | Yes, beside an anchor | Yes, beside the ally |
| Reactions denied | Yes | No | Yes |
| Incapacitated | No | No | No |
| Deafened | Yes, if able to vocalize | Yes | Yes, if the ally can hear |
| Can't vocalize | No | Yes | No |
| Grappled or restrained | Yes | Yes, if able to brace | Yes, in range |

### Provisional encounter HP

C = Caroller, F = Specter, H = Harpy. Candidates only, not rooms.

| Encounter | 3–4 heroes | 5 heroes | HP 3–4 / 5 |
|---|---|---|---|
| The Broken Carol | 1C | 2C | 8+4L / 16+8L |
| The Wandering Wind | 1F | 2F | 10+4L / 20+8L |
| The Unanswered Messenger | 1H | 2H | 12+4L / 24+8L |
| The Lost Procession | 1C+1F | 2C+1F | 18+8L / 26+12L |
| The Unanswered Choir | 1C+1H | 1C+2H | 20+8L / 32+12L |
| Windborne Lament | 1F+1H | 1F+2H | 22+8L / 34+12L |
| Combined high-threat | 1C+1F+1H | 2C+1F+1H | 30+12L / 38+16L |

| Encounter | L1 | L5 | L11 | L17 | L20 |
|---|---|---|---|---|---|
| Broken Carol | 12/24 | 28/56 | 52/104 | 76/152 | 88/176 |
| Wandering Wind | 14/28 | 30/60 | 54/108 | 78/156 | 90/180 |
| Unanswered Messenger | 16/32 | 32/64 | 56/112 | 80/160 | 92/184 |
| Lost Procession | 26/38 | 58/86 | 106/158 | 154/230 | 178/266 |
| Unanswered Choir | 28/44 | 60/92 | 108/164 | 156/236 | 180/272 |
| Windborne Lament | 30/46 | 62/94 | 110/166 | 158/238 | 182/274 |
| Combined high-threat | 42/54 | 90/118 | 162/214 | 234/310 | 270/358 |

Excludes hazards, reinforcements and Vaeloria. The combined Air fight has slightly less HP than the Spirit high-threat rooms for three heroes (L1 42 vs 43–45, L20 270 vs 290–292), which suits its stronger control; HP alone doesn't measure difficulty. Against three level 1 heroes (about 10 HP, AC 14) it's 42 enemy HP, three attacks and about 7.95 expected damage per round, like the Spirit high-threat rooms; the difference is interference with the party's responses. Two harpies on different +2-Wisdom heroes both land 20% (L1) to 56% (L17+) of the time.

### Safeguards

Introduce each signature on its own where possible; combine them without removing every answer; keep reaction denial's effect on anchors; incapacitation keeps movement and saves; damage always ends the Lament; avoid several harpies against small parties; keep flyers engageable by melee heroes; keep the anchor minimums; telegraph drops with alternatives; write any real magical silence into the room; guarantee every counter without the manuscript; keep retreat routes open. The goal isn't to remove dangerous combinations but to let heroes see them coming and respond.

**Test first:** three level 1 heroes against the combined fight; the level 5 Multiattack step; reaction denial then the push; two harpies against a small party; Lament then area damage timing; pushes near drops; concentration-heavy parties against the Lament. Then cold-focused parties against Specters, melee parties against flyers, and hearing and silence rules.

**Decisions.** Keep all three Air formulas. Keep the reaction denial and anchor interaction. Keep damage ending the Lament when other Air creatures hit its target. Adopt these safeguards and test priorities. All Air compositions stay provisional until the map. The main Air risk is combined control, not HP or damage, and that should guide the Hall of Silent Bells rooms.

## Encounter difficulty (Calculated)

2014 DMG encounter budget, as for Spirit ([[Spirit Creature Scaling]]): XP from each creature's calculated Challenge Rating, the count multiplier for adjusted XP, and the per-hero thresholds times the party size. The compositions are the candidates above, unchanged and still provisional until the map; the weaker-creature flag never triggered; campaign threat labels stay. Status: Calculated, pending combat validation.

| Encounter | Heroes | DMG difficulty by scaling level |
|---|---|---|
| The Broken Carol | 3 | L1–20 below Easy |
| The Broken Carol | 4 | L1–20 below Easy |
| The Broken Carol | 5 | L1–20 below Easy |
| The Wandering Wind | 3 | L1–20 below Easy |
| The Wandering Wind | 4 | L1–20 below Easy |
| The Wandering Wind | 5 | L1–20 below Easy |
| The Unanswered Messenger | 3 | L1–20 below Easy |
| The Unanswered Messenger | 4 | L1–20 below Easy |
| The Unanswered Messenger | 5 | L1–20 below Easy |
| The Lost Procession | 3 | L1 Easy; L2–20 below Easy |
| The Lost Procession | 4 | L1–20 below Easy |
| The Lost Procession | 5 | L1 Easy; L2–20 below Easy |
| The Unanswered Choir | 3 | L1 Easy; L2–20 below Easy |
| The Unanswered Choir | 4 | L1–20 below Easy |
| The Unanswered Choir | 5 | L1 Easy; L2–20 below Easy |
| Windborne Lament | 3 | L1 Easy; L2–20 below Easy |
| Windborne Lament | 4 | L1–20 below Easy |
| Windborne Lament | 5 | L1 Easy; L2–20 below Easy |
| Combined high-threat | 3 | L1 Medium; L2 Easy; L3–4 below Easy; L5–7 Easy; L8 below Easy; L9–11 Easy; L12–15 below Easy; L16 Easy; L17–18 below Easy; L19 Easy; L20 below Easy |
| Combined high-threat | 4 | L1 Easy; L2–4 below Easy; L5–6 Easy; L7–8 below Easy; L9–10 Easy; L11–20 below Easy |
| Combined high-threat | 5 | L1 Easy; L2–4 below Easy; L5–6 Easy; L7–8 below Easy; L9–10 Easy; L11–20 below Easy |
| [[Vaeloria, the Silent Song]] (solo) | 3 | L1–2 Easy; L3–6 below Easy; L7 Easy; L8–9 below Easy; L10 Easy; L11–13 below Easy; L14 Easy; L15–16 below Easy; L17–20 Easy |
| [[Vaeloria, the Silent Song]] (solo) | 4 | L1 Medium; L2 Easy; L3–4 below Easy; L5 Easy; L6–7 below Easy; L8 Easy; L9–16 below Easy; L17–20 Easy |
| [[Vaeloria, the Silent Song]] (solo) | 5 | L1 Easy; L2 below Easy; L3 Easy; L4–6 below Easy; L7–8 Easy; L9–16 below Easy; L17–18 Easy; L19–20 below Easy |

Totals: below Easy 431, Easy 47, Medium 2, Hard 0, Deadly 0 (of 480). This district shares the encounter-difficulty finding in [[Consistency Audit]]: the DMG budget rates almost every encounter Easy or below; combat tests decide whether the CR method understates these fights or they are light.

## Level 1 placement

Defer the Combined high-threat encounter for three level 1 heroes until level 2; at level 1 the five-hero version still reached 1.45% death. Introduce single signatures before combined encounters when four or five heroes start at level 1. Areas stay open to exploration, avoidance and later return; creatures attack active threats first; rescue and stabilizing guidance is in the [[DM Guide]]. No statistic changes. Results in [[Combat Validation Record]].
