---
type: guide
audience: dm
tags:
  - audience/dm
  - campaign/halloween-haunted-mansion
---
# DM Dice and Checks

DM-only reference for the Dice & Checks panel. Read [[Dungeon Master's Guide]], [[00 Start]], [[Lair Scaling]] and the current lair note for full triggers and consequences. This guide does not add rolls or alter campaign rules.

## Entrance — before the first expedition

| When | Dice / check | Resolution |
|---|---|---|
| Mandatory opening candy, each hero | 1d4 then 1d20 | Odd D4 Trick; even Treat. Record held candy from the matching table in [[Tricks-or-Treats]]; a roll does not activate its effect. |
| Hidden reward, only if discovered before first expedition | 1d20 quantity per hero, then that many individual d20 Treat rolls | No D4. Record once; do not volunteer this reward. |
| Rotten Trick result | Random stat roll | Roll D6 once with candy: 1 STR, 2 DEX, 3 CON, 4 INT, 5 WIS, 6 CHA. Record on held candy; see [[Candy Adjudication]]. |
| Talking to Alistair | Roleplay; check only if specified or meaningful uncertainty | Record meaningful trust events under [[NPC Assistance and Trust]]; no automatic roll for every conversation. |

## Before entering each lair

| When | Dice / check | Resolution |
|---|---|---|
| After groups and rollers declared | 1d20 per group | Destination from [[Monster-List]]; the lair's filename number matches. |
| Committed group | 1d4 per group | Number of full-HP monsters; sum matching destinations. |
| Committed group | 1d6 per group | Current lair twist table; identical effects apply once after merging. |
| Rude group | Two separate d6 twist rolls instead | Choose worse applicable effect under trust and repeat rules. |
| Repeat visit | Fresh d4 quantity and d6 twist | If twist repeats, advance to next distinct effect. Familiar trap checks have advantage; add the specified telegraphed hard trap. |

Use the existing expedition generator for ordinary group rolls; do not roll a second set using the generic roller. The current generator does not automatically enforce all trust/repeat procedures; adjudicate those manually. No modifiers, advantage, Inspiration or voluntary rerolls on Devil's Die results. Lock L at highest active hero level; H = ceil(L/2).

## Entering a room — traps, exploration and puzzles

Read the current lair's entrance, encounter setup, twists and repeat sections before requesting a roll. The Dice & Checks panel extracts matching lines from the active room note; full room notes remain authoritative.

| Difficulty | Scaled DC | Default failed damage |
|---|---|---|
| Easy | 10 + floor(L/4) | H d6 |
| Medium | 12 + floor(L/3) | H d8 |
| Hard | 14 + floor(L/2) | H d10 |

Worked values for the levels this campaign can reach (starting levels 1–4 plus up to five milestones). Each cell is DC · failed damage.

| L | H | Easy | Medium | Hard |
|---|---|---|---|---|
| 1 | 1 | 10 · 1d6 | 12 · 1d8 | 14 · 1d10 |
| 2 | 1 | 10 · 1d6 | 12 · 1d8 | 15 · 1d10 |
| 3 | 2 | 10 · 2d6 | 13 · 2d8 | 15 · 2d10 |
| 4 | 2 | 11 · 2d6 | 13 · 2d8 | 16 · 2d10 |
| 5 | 3 | 11 · 3d6 | 13 · 3d8 | 16 · 3d10 |
| 6 | 3 | 11 · 3d6 | 14 · 3d8 | 17 · 3d10 |
| 7 | 4 | 11 · 4d6 | 14 · 4d8 | 17 · 4d10 |
| 8 | 4 | 12 · 4d6 | 14 · 4d8 | 18 · 4d10 |
| 9 | 5 | 12 · 5d6 | 15 · 5d8 | 18 · 5d10 |

In the tabletop, the Scene panel shows the three values for the locked level: tap a DC to use it for a requested roll, or tap the dice to roll the damage in secret.

Use the specific check or save named in the lair. Half damage on a successful save/check only when applicable under the trap's rules; explicit room consequences override the baseline. Do not roll damage before a trigger occurs. Do not ask for repeated rolls for the same action unless the room specifies a repeat trigger. Use passive perception where appropriate. Ordered milestone clues must not be blocked by a successful check requirement.

Example: Vampire Lair dance-floor crossing uses Dexterity (Performance or Acrobatics) against medium DC; on failure H d8 necrotic and pull 10 ft toward the throne. At L4 this is DC13, 2d8 damage. Consult the complete room note for the trigger and repeat crossing.

## Battles — every combat round

| When | Dice / check | Resolution |
|---|---|---|
| Hostilities start | Initiative | Use hero DEX and the campaign creature's specified initiative modifier; earned advantage where applicable. |
| Attack | 1d20 + attack modifier | Compare to target AC; apply valid advantage/disadvantage and critical rules. |
| Hit | Profile or weapon damage dice | Apply damage type, bonuses, resistance, immunity and vulnerability. |
| Critical hit | Double applicable attack damage dice | Flat bonuses not doubled; follow applicable critical features and candy rulings. |
| Monster or spell effect requires save | 1d20 + named save modifier | Use specified profile DC, success/failure effects and duration. |
| Concentration caster takes damage | CON save | DC 10 or half damage taken, rounded down, whichever is higher; check separately for separate damage sources. |
| Recharge ability, if profile specifies | 1d6 at start of creature turn | Use stated recharge threshold; do not assume every ability recharges. |
| Hero starts turn at 0 HP | Death save d20 | 10+ success, natural 1 two failures, natural 20 regain 1 HP; three successes stabilize, three failures death. Apply valid modifiers and campaign effects. |
| Eligible Shadeclaw Protective Instinct | 1d6 + hero proficiency bonus | Reduce incoming damage after ordinary defenses, before HP deduction. |
| Eligible Shadeclaw Dragon's Fortune | Reroll original attack/check/save | Use original modifiers and mode; accept new result before consequences. Not campaign table dice. |

Use each monster's level-gated profile rather than inventing damage or DCs. Baseline normal attack uses 3 + H to hit, damage (1 + floor(L/4))d8 + H, save DC 10 + floor(L/2), unless profile overrides. Apply shared Tricks once per hostile creature. Individual actions and special abilities have their own dice and triggers.

## Clearing a room and reunion

| When | Dice / check | Resolution |
|---|---|---|
| Eligible collector attempts containment | Wisdom saving throw DC 15 | Any living eligible hero in the hall may collect, not only the group that earned the reward. Success bottles; failure absorbs. Voluntary absorption needs no roll. If no eligible collector remains, bottle without a save. Resolve allowed reroll before committing. |
| Optional candy after successful lair | 1d4 then 1d20 per eligible participating hero | Decide before rolling. Record one held candy from the matching table per opportunity; activate it separately under [[Tricks-or-Treats]]. |
| Eligible short rest | Available class Hit Dice + CON modifier | Spend dice, heal up to maximum HP, recover appropriate resources. A stable hero at 0 HP may spend Hit Dice, healing from 0; the rest adds no hit point of its own (ruling, design review 2026-12-15). |
| Newly earned highest milestone | Class HP die or approved fixed average | Apply class advancement; no duplicate milestone or full automatic heal. |

Resolve all groups, recover bodies, reconcile bottles and resurrection, award new milestones/clues, resolve candy and rests, then advance clock once. No separate random roll for milestone clues, resurrection or clock advancement. See [[Essence Collection and Corruption]], [[Campaign Clock and Progression]] and [[Candy Adjudication]].

## Final battle

Use [[Umbraeth Final Encounter]], [[Umbraeth Scaling]] and [[Umbraeth Essence Powers]] for exactly the selected five summoning types. Roll only the attacks, saves, damage, healing and other dice specified by active powers and NPC assistance. Track suppression and phase triggers. Disclose the approved twelve-round dawn deadline before initiative: each completed unresolved final combat round advances the mansion clock by 30 minutes. Use the VTT countdown if available; if running manually, advance it once per completed round, not both ways. Victory during round 12 succeeds before its end-of-round advance; an undefeated Umbraeth at 6 AM triggers the dawn failure ending. Midnight does not restore expended resources. The generic dice panel records rolls, not automatic campaign outcomes.

## Reference and scope

2014 Player's Handbook chapters 7–10 and Dungeon Master's Guide chapter 8 explain ordinary checks and combat adjudication. This campaign reference supplements the original room notes and profiles. Hidden content is DM-only by convention; current VTT role labels are not authentication. The panel is a reference and roller, not automatic encounter adjudication.
