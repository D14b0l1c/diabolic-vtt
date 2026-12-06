---
campaign: "[[00 Campaign Home]]"
type: "rules"
tags:
  - "dnd/rules"
  - "halloween-mansion"
  - "dnd"
  - "dnd/5e"
  - "campaign/halloween-haunted-mansion"
  - "audience/dm"
audience: dm
---
# Lair Scaling: run any lair at any level

Every lair uses the same numbers, whichever monster lives there. The monster keeps its **look, personality and special abilities** from its Monster page. Its **numbers come from this table.**

**L** = level of the **highest-level hero in the campaign** (not Alistair), even if that hero isn't in this lair.
**H** = half of L, rounded up.
**Heroes present** = how many heroes are actually in this lair run (1, 2 or 3).

## Lair boss (the lair's monster)

| L | HP (3 heroes) | AC | Attack | Save DC | Damage per hit | Attacks |
|---|---|---|---|---|---|---|
| 1 | 25 | 12 | +4 | 10 | 1d8+1 | 1 |
| 2 | 35 | 12 | +4 | 11 | 1d8+1 | 1 |
| 3 | 45 | 13 | +5 | 11 | 1d8+2 | 1 |
| 4 | 55 | 13 | +5 | 12 | 2d8+2 | 1 |
| 5 | 65 | 13 | +6 | 12 | 2d8+3 | 2 |
| 6 | 75 | 14 | +6 | 13 | 2d8+3 | 2 |
| 7 | 85 | 14 | +7 | 13 | 2d8+4 | 2 |
| 8 | 95 | 14 | +7 | 14 | 3d8+4 | 2 |
| 9 | 105 | 15 | +8 | 14 | 3d8+5 | 2 |
| 10 | 115 | 15 | +8 | 15 | 3d8+5 | 2 |
| 11 | 125 | 15 | +9 | 15 | 3d8+6 | 3 |
| 12 | 135 | 16 | +9 | 16 | 4d8+6 | 3 |
| 13 | 145 | 16 | +10 | 16 | 4d8+7 | 3 |
| 14 | 155 | 16 | +10 | 17 | 4d8+7 | 3 |
| 15 | 165 | 17 | +11 | 17 | 4d8+8 | 3 |
| 16 | 175 | 17 | +11 | 18 | 5d8+8 | 3 |
| 17 | 185 | 17 | +12 | 18 | 5d8+9 | 3 |
| 18 | 195 | 18 | +12 | 19 | 5d8+9 | 3 |
| 19 | 205 | 18 | +13 | 19 | 5d8+10 | 3 |
| 20 | 215 | 18 | +13 | 20 | 6d8+10 | 3 |
| **formula** | 15 + 10 × L | 12 + L ÷ 3 | 3 + H | 10 + L ÷ 2 | (1 + L ÷ 4)d8 + H | 1 (L1–4) · 2 (L5–10) · 3 (L11+) |

All divisions round **down** (except H, which rounds up).

### The boss's special abilities
Use the abilities on its Monster page, with these swaps:
- **Any save DC** → the Save DC above.
- **Any special damage** (breath, wail, curse, spell) → **H d10**, or **2 × H d10** if it recharges / is once per fight.
- **"Drops to 0 HP" or "dies" effects** → **2 × H d10** damage instead (half on a successful save). No instant death in a lair.
- **Healing / regeneration** → **L** HP per turn (**2 × L** if 3 heroes are present).
- **Spellcasters** cast at level L (spell slots up to level H, max 5th) and pick 3 spells that fit their theme.

## Minions (each lair's own type, see its Encounter setup)

### How many: roll it
| Tier | Roll |
|---|---|
| **T1** (L1–4) | **1d4** |
| **T2** (L5–10) | **1d4 + 2** |
| **T3** (L11+) | **1d6 + 4** |

Then **−1 for each hero missing** from a full party of 3 (minimum 1).

### How tough: roll 1d6 for the group
| d6 | Result |
|---|---|
| 1–2 | **Weak:** minion HP halved, attack −2 (they're half-rotted, scared, or hungry) |
| 3–5 | **Normal:** use the table below |
| 6 | **Elite:** one minion is a **champion**: double HP, +2 attack, and it attacks twice |

### Minion stats
| | Formula | L = 4 | L = 8 |
|---|---|---|---|
| HP | 5 × H | 10 | 20 |
| AC | 11 + L ÷ 4 | 12 | 13 |
| Attack | +2 + H | +4 | +6 |
| Damage | 1d6 + H | 1d6+2 | 1d6+4 |

## Encounter builder (2 minutes, before the lair)

Apply the shared cumulative [[Tricks-or-Treats]] penalties to every hostile boss and minion after building their scaled stats. Apply individual Treat bonuses only to the receiving hero. Do not multiply the shared penalties by party size.
1. Find **L** (highest hero level in the campaign), **H**, the tier, and how many heroes are present.
2. **Boss:** copy the L row from the boss table (HP × heroes present ÷ 3).
3. **Minions:** roll **how many** and **how tough** (above); use the lair's minion type.
4. **Lair twist:** roll **1d6** on the lair's own twist table (its *Encounter setup* section).
5. **Trap:** the DC from the trap table. Write it all in a *Lair Run* note.

## Traps and puzzles

| Difficulty | DC | Damage on a fail |
|---|---|---|
| Easy | 10 + L ÷ 4 | H d6 |
| Medium | 12 + L ÷ 3 | H d8 |
| Hard | 14 + L ÷ 2 | H d10 |

Half damage on a success unless the trap says otherwise.

## Together or separately
The **numbers above don't change** with who shows up. Only these do:
- **Boss HP** = table HP × heroes present ÷ 3, rounded up (solo = ⅓, duo = ⅔).
- **Minions:** roll from the minion table (−1 per missing hero, minimum 1).
- **Solo hero:** may call [[Shadeclaw]] once per lair, choosing Winged Distraction (boss disadvantage on next attack), Dragon's Fortune (reroll one attack, ability check or saving throw, including Essence containment; accept new result), or Protective Instinct (reduce incoming damage by 1d6 + hero proficiency bonus, minimum zero). One shared use across all three options. No Devil's Die, candy or encounter-generation rerolls. Simultaneous solo heroes each receive one projection; no trust restriction. See [[Shadeclaw]] for full rules.
- Boss **healing** stays at L per turn for 1–2 heroes.

### Two groups in one lair (both rolled the same door)
- **Boss:** one boss, HP × **all** heroes present ÷ 3, +1 attack per turn.
- **Minions:** **each group rolls its own** count (−1 per hero short of 3, minimum 1) and toughness; add them together.
- **Twist:** each group rolls its own d6; both apply (once if they match).
- **Rewards:** one Essence per roll; one ordered clue only per new unique bottled type.

## After each lair

For simultaneous expeditions, settle new level-ups, clock milestones, ordered clues and candy effects after all committed groups return. Do not change another group's encounter stats mid-fight. Advance the clock 30 minutes per completed expedition round regardless of Essence outcome; allow at most ten expedition rounds. Levels and clues still follow unique bottled milestones.
- The party gains **1 Essence** ([[Essence]]) per cleared roll ; **everyone gains 1 level only per new unique bottled type**, up to five total (see [[Campaign Rules]]). The collector chooses voluntary absorption or attempts containment (DC 15 Wisdom save); apply duplicate limits and record the vial or cumulative hero power and mark.
- The hero(es) who cleared it may take **1 additional Tricks-or-Treats roll sequence (D4 → D20)** each, retaining and stacking previous effects ([[Tricks-or-Treats]]).
- One **short rest** per participating living hero after a cleared lair, unless forfeited; resolve at reunion. **Long rest** only between game nights. Neither advances the clock.

## Worked examples
**Solo level-1 hero while the party's best is level 4** (L = 4, even though the level-4 hero stayed in the hall): the boss uses the **L4 row**: HP 55 ÷ 3 = **19**, AC 13, +5 to hit, 2d8+2 per hit. The level-1 hero has about 10 HP, so one or two hits can drop them. This is intended: **the house wants them to team up.**

**Solo level-4 hero vs Troll Cave** (L = 4, H = 2, 1 hero): Troll HP 55 ÷ 3 = **19**, AC 13, +5 to hit, 1 attack of 2d8+2, regenerates **4** per turn (fire or acid stops it). Minions: roll 1d4, −2 for missing heroes, minimum 1 → usually **1** rat swarm (HP 10, AC 12, +4, 1d6+2). Trap: medium DC 13, 2d8. Can call Shadeclaw once.

**Group of 3 at level 8 vs Demon Inferno Pit** (L = 8, H = 4): Demon HP **95**, AC 14, +7, 2 attacks of 3d8+4. Fire burst (recharge): 2 × 4d10 = **8d10**, Dex DC 14, half on a success. Minions: roll 1d4 + 2 → **3–6 imps** (HP 20, AC 13, +6, 1d6+4); on a 6 for toughness, one is an imp champion.

Failed groups yield no unearned Essence. Resolve all groups before advancing the shared expedition round once. See [[Dungeon Master's Guide]] for confirmed death, recall and resurrection.

## Character advancement and recovery

- Starting characters are levels 1–4. Each newly achieved highest unique bottled Essence milestone (1–5) grants every hero one level, up to five increases. Consumed Essences, duplicates and replacement bottles for previously achieved milestones do not grant levels.
- Apply advancement only after all simultaneous groups resolve and reunite. Follow 2014 class advancement for maximum HP, Hit Dice, proficiency, features and spellcasting. For a living hero, increase current HP by the increase in maximum HP (not a full heal); this does not revive a dead hero. Newly gained spell slots and class abilities are available; previously expended resources remain expended until their normal recovery condition. An increase to a resource's capacity grants the additional capacity, not a refill of spent uses.
- Each participating living hero receives one short rest after a successful lair, unless forfeited. Resolve it at reunion; no extra clock cost. Spend available Hit Dice and recover short-rest resources according to the class rules. No repeated discretionary rests in the hall, including while waiting for midnight.
- A long rest is granted between real-world game sessions, not on demand. It costs no mansion clock time; apply 2014 recovery rules (full HP, spent Hit Dice up to half total, minimum one, and appropriate class resources). These are campaign-specific exceptions to normal rest durations. Dead heroes cannot rest.
- Personal Treats, shared Tricks and absorbed Essence powers persist through rests, subject to their original usage limits. Confirmed death still removes personal Treats, absorbed powers and marks.
- Record pending milestone levels for heroes in Alistair's stasis. Apply them upon resurrection before calculating half maximum HP (rounded down, minimum 1); do not restore lost buffs or grant a second award. 

**Approved Devil's Die edge cases:** Follow [[Dungeon Master's Guide]] for validation, commitment, retreat, merged encounters, noncumulative repeat modifiers (combined maximum +1 boss attack), actual solo eligibility and reunion order. Advance the clock once per expedition round.
