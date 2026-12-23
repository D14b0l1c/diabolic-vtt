---
campaign: "[00 Campaign Home](../00%20Campaign%20Home.md)"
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
# Lair Scaling: dynamic monsters

The approved D4 quantity system supersedes the old one-boss/minion setup. L is the average hero level (1–20, to the nearest whole with halves rounding up, never below 1), excluding NPCs, sampled at expedition start and frozen until reunion. H = ceil(L/2). Joining, leaving or leveling affects the next expedition. Every declared group rolls one D20 destination using [[Monster-List]], then one D4 quantity; sum quantities for matching destinations. Each monster uses full individual stats, regardless of group size. No automatic minions or extra attacks for repeats or merges.

## Individual monster baseline

| L | HP | AC | Attack | Save DC | Damage per hit | Attacks |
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

HP = 15 + 10L; AC = 12 + floor(L/3); attack = 3 + H; DC = 10 + floor(L/2); damage = (1 + floor(L/4))d8 + H. Attacks per Attack action: 1 at L1–4, 2 at L5–10, 3 at L11–20. These are the existing VTT formulas, now authoritative over the inconsistent old table. Skills and saving throws use thematic attributes and proficiency. See [[Dynamic Monster Profiles]]. Zombie overrides baseline HP and AC with 20 + 12L and 8 + floor(L/3); Ghost uses 12 + 8L and 13 + floor(L/3). Witch uses HP 10 + 8L, AC 11 + floor(L/3), DC 11 + floor(L/2), and one attack or spell per action. Grim Reaper uses HP 18 + 11L, DC 11 + floor(L/2), and d10 normal damage dice instead of d8. Other monsters may also override HP, AC, DC and damage dice; use their individual profiles. Special actions replace the Attack action. Use profile-specific damage, regeneration, defenses and unlocks. Default special damage H d10 or 2H d10 for major/recharge effects; replace instant-death effects with damage, never automatic death. Apply shared Tricks after scaling, individually to each hostile creature; personal Treats remain with receiving heroes.

All twenty monster profiles are authored. Use the numerical overrides and ability descriptions in each specific profile as authoritative over baseline values. The baseline table applies only to fields without overrides. All profiles require balance testing, particularly maximum D4 quantities against low-level or solo heroes.

## Summoned allies only
No automatic minion quantity or toughness rolls. Where an unlocked ability explicitly summons an ally, use its stated cap and these normal statistics:

### Summoned ally stats
One stat block for every summoned ally of the campaign: the imp, the bone sentry, the maggot swarm, the wind-up decoy, the crows, the balloon animal, the shadow kitten, the vine, the small troll, an animated toy or object, a risen corpse and the rest. It uses the summoner's locked L and H. Summons unlock at L13 and up, above today's lair levels, so this block is ready for later play; it does not change any level cap.

| | Formula | L = 13 | L = 16 | L = 20 |
|---|---|---|---|---|
| Hit points | 5 × H | 35 | 40 | 50 |
| Armor Class | 11 + L ÷ 4 (round down) | 14 | 15 | 16 |
| Attack | +2 + H to hit, one attack, reach 5 ft. | +9 | +10 | +12 |
| Damage | 1d6 + H, of the summoner's usual type | 1d6+7 | 1d6+8 | 1d6+10 |
| Saving throws and DC | +H to every save; a save it forces uses the summoner's DC | | | |

- Size Small or Medium, speed 30 ft. (a flying swarm or the imp flies 30 ft. instead). It sees as its summoner does.
- It acts right after its summoner in the initiative order, from the round after it appears. No legendary actions, no lair abilities, no Essence, and it cannot summon.
- It keeps only the extra trait its lair names (fire resistance for the imp, no regeneration for the small troll, and so on). Nothing else of the summoner's profile.
- It disappears at 0 hit points, when its summoner falls, or when the fight ends. Only one is active at a time unless the ability says otherwise.
- It counts as a monster for sealed exits: nobody leaves while it stands.
- **Token:** use the game's plain minion token (the default picture of a token added without one) or any spare marker, named for what it is ("Imp", "Bone sentry"). It has no art of its own.

## Encounter builder
1. Declare groups and rollers; lock L. Record each D20 and D4 separately.
2. Merge matching destinations, add quantities, and retain each group's twist roll. Identical effects apply once.
3. Build each monster from its level-gated profile. Apply shared Tricks; assign individual HP and track independently.
4. Resolve the lair trap and twists. Repeat visits roll fresh quantities; if a twist effect repeats, move to the next distinct effect, wrapping. Familiar trap checks have advantage; add one telegraphed hard trap. No elite minions or bonus attacks from repeats/merges.
5. Shadeclaw's one selectable aid applies only if the actual merged encounter begins solo; Winged Distraction affects one chosen hostile monster's next attack. Body recall remains independent. See [[Shadeclaw]].

## Traps and puzzles

| Difficulty | DC | Damage on a fail |
|---|---|---|
| Easy | 10 + L ÷ 4 | H d6 |
| Medium | 12 + L ÷ 3 | H d8 |
| Hard | 14 + L ÷ 2 | H d10 |

Half damage on a success unless the trap says otherwise.

## After each lair

For simultaneous expeditions, settle new level-ups, clock milestones, ordered clues and held candy rewards after all committed groups return. Do not change another group's encounter stats mid-fight. Advance the clock 30 minutes per completed expedition round regardless of Essence outcome; allow at most ten expedition rounds. Levels and clues still follow unique bottled milestones.
- The party gains **1 Essence** ([[Essence]]) per cleared roll ; **everyone gains 1 level only per new unique bottled type**, up to five total (see [[Campaign Rules]]). The collector chooses voluntary absorption or attempts containment (DC 15 Wisdom save); apply duplicate limits and record the vial or cumulative hero power and mark.
- The hero(es) who cleared it may take **1 additional Tricks-or-Treats roll sequence (D4 → D20)** each, retaining and stacking previous effects ([[Tricks-or-Treats]]).
- One **short rest** per participating living hero after a cleared lair, unless forfeited; resolve at reunion. **Long rest** only between game nights. Neither advances the clock.

## Worked example
At L4, a group of two rolls D20=2 and D4=3; a solo rolls D20=2 and D4=2. Five Vampires share the existing Vampire Lair; each has 55 HP, AC13, +5 attack, DC12, 2d8+2 damage and one attack per Attack action. Only abilities unlocked through L4 apply. Two successful committed group rolls yield two Essences of Corruption, not five. The shared round advances 30 minutes once. There is no solo aid after merging.

## Character advancement and recovery

- Starting characters are levels 1–4. Each newly achieved highest unique bottled Essence milestone (1–5) grants every hero one level, up to five increases. Consumed Essences, duplicates and replacement bottles for previously achieved milestones do not grant levels.
- Apply advancement only after all simultaneous groups resolve and reunite. Follow 2014 class advancement for maximum HP, Hit Dice, proficiency, features and spellcasting. For a living hero, increase current HP by the increase in maximum HP (not a full heal); this does not revive a dead hero. Newly gained spell slots and class abilities are available; previously expended resources remain expended until their normal recovery condition. An increase to a resource's capacity grants the additional capacity, not a refill of spent uses.
- Each participating living hero receives one short rest after a successful lair, unless forfeited. Resolve it at reunion; no extra clock cost. Spend available Hit Dice and recover short-rest resources according to the class rules. A stable hero at 0 hit points takes this rest and may spend Hit Dice, healing from 0, with no extra hit point from the rest (ruling, design review 2026-12-15; see [[Campaign Clock and Progression]]). No repeated discretionary rests in the hall, including while waiting for midnight.
- A long rest is granted between real-world game sessions, not on demand. It costs no mansion clock time; apply 2014 recovery rules (full HP, spent Hit Dice up to half total, minimum one, and appropriate class resources). These are campaign-specific exceptions to normal rest durations. Dead heroes cannot rest.
- Personal Treats, shared Tricks and absorbed Essence powers persist through rests, subject to their original usage limits. Confirmed death removes eaten Treat modifiers, absorbed powers and marks; unused candy remains held.
- Record pending milestone levels for heroes in Alistair's stasis. Apply them upon resurrection before calculating half maximum HP (rounded down, minimum 1); do not restore lost buffs or grant a second award. 

Follow [[Dungeon Master's Guide]] for validation, commitment, retreat, actual solo eligibility and reunion order.

See [[Gameplay Balance Review]] for analytical pressure estimates, collection probabilities and the pending playtest matrix. No numerical balance changes are authorized by that review.
