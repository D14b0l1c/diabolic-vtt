---
campaign: "[00 Campaign Home](../00%20Campaign%20Home.md)"
type: rules
audience: dm
---
# Campaign Clock and Progression

DM-only operational reference for [[Story & Rules/Storyline|Storyline]], [[00 Start]], [[Dungeon Master's Guide]], [[Essence Collection and Corruption]], [[Candy Adjudication]] and [[Umbraeth Final Encounter]]. Preserve the ten expedition rounds and midnight ritual deadline. The separate twelve-round final combat countdown is approved.

## Two distinct clocks

The expedition clock begins at 7:00 PM and advances exactly 30 mansion minutes per fully resolved expedition round. The final battle begins at midnight. Ordinary combat rounds and spell durations use 2014 rules; they are not 30-minute expedition rounds. The separate final countdown advances supernatural mansion time, not ordinary combat or spell durations.

| Completed expeditions | Mansion time | Remaining expedition slots |
|---|---|---|
| 0 | 7:00 PM | 10 |
| 1 | 7:30 PM | 9 |
| 2 | 8:00 PM | 8 |
| 3 | 8:30 PM | 7 |
| 4 | 9:00 PM | 6 |
| 5 | 9:30 PM | 5 |
| 6 | 10:00 PM | 4 |
| 7 | 10:30 PM | 3 |
| 8 | 11:00 PM | 2 |
| 9 | 11:30 PM | 1 |
| 10 | 12:00 AM | 0 |

Clock time before the ritual equals 7 PM plus 30 minutes times the completed-round count, except for the deliberate transition from early completion to midnight. That transition does not create additional completed expeditions.

## Expedition state and transition

1. Hall preparation: confirm at least one surviving hero, fewer than five distinct bottled types, fewer than ten completed rounds, and no active expedition. Record groups and designated rollers.
2. Commitment: lock highest active hero level for all encounters. Record one valid destination and quantity per group, plus twist adjudication. Merge matching doors before determining actual encounter membership. Invalid or duplicate technical rolls create no extra commitment.
3. Active expedition: resolve each committed encounter independently or as a merged encounter. No new expedition while any committed encounter remains unresolved. Keep clock and locked level unchanged. Use separate combat initiative and duration tracking per encounter.
4. Reunion: resolve all successes and failures, recover bodies, collect earned rewards, reconcile bottles and resurrection sacrifices, award new highest ordinal milestones and ordered clues, award held candy and resolve eligible short rests.
5. Close the round exactly once: increment completed rounds and advance 30 mansion minutes. Record outcome and finalization of the round identifier. Reloading a session or retrying an operation must not produce another increment or duplicate rewards.
6. Evaluate transition: all heroes confirmed dead means permanent failure. Otherwise, five or more distinct bottles permits midnight preparation. If fewer than five and ten rounds are complete, permanent failure. Otherwise return to hall preparation.

A failed or mixed-success round consumes the same 30 minutes. Matching destinations do not consume extra time. D20, D4 and D6 rolls are not separate time costs. A committed group cannot voluntarily abandon a lair to reclaim its round slot.

## Early completion and midnight

When the reconciled inventory first contains five distinct types, stop launching expeditions. Allow remaining authorized hall preparation, questions, required clues, transfers and pre-summoning resurrection decisions. No discretionary extra rests, encounters, candy rewards or levels.

If a permitted resurrection sacrifice leaves fewer than five distinct types before the clock advances to midnight, return to the expedition loop only if fewer than ten rounds are completed. A spare bottle of an existing type does not reduce distinct progress. Explain the resulting count before confirming expenditure.

Once preparation is complete, move the clock directly to midnight without fabricating intervening expeditions or granting their rewards. The tenth expedition can supply the fifth type: resolve its full reunion sequence before closing the round, then evaluate summoning at exactly midnight. Never deny the tenth-round reward because its clock advance reaches the deadline.

Select exactly five distinct bottled types from the reconciled inventory, retain physical bottles, lock the final hero level and trust snapshot, and begin the ritual. No additional expedition, Alistair resurrection sacrifice or reopening of the preparation phase after summoning. If the party cannot or will not summon at midnight, resolve the permanent failure ending.

For the narrative return, DM confirmation and entrance-hall staging, use [[00 Start#8b. The Fifth Toll — return with the final Essence]] and [[Umbraeth Final Encounter]]. The toll follows reconciliation; it adds no time, reward or mechanical trigger. The final countdown is approved; midnight itself restores no spent resources.

## Clock-free activity

Opening roleplay, mandatory candy, the hidden opening discovery, optional investigations, reward processing, vial transfers, permitted resurrection, level advancement and earned rests do not separately advance the mansion clock. The one-real-minute indecision procedure concerns commitment, not the fictional clock. Real-world session duration and split-party spotlight time are not mansion time.

One short rest is granted per eligible participating living hero after a successful lair, unless forfeited. Resolve at reunion. Ruling (design review, 2026-12-15): a stable hero at 0 hit points is living, takes this short rest and may spend Hit Dice under the class rules, healing from 0; the rest grants no extra hit point of its own. Long rests occur between real-world sessions only under the established campaign rule, not on demand or by waiting in the hall. Dead heroes cannot rest. Apply standard class recovery with campaign-specific rest timing. Do not treat midnight as an automatic recovery event. Once-per-day absorbed hero Essence powers refresh after the permitted between-session long rest only; see [[Essence Collection and Corruption]].

## Hall escalation

Use the existing descriptions in [[00 Start]] at 8 PM, 9 PM, 10 PM, 11 PM and midnight. These are narrative signals, not automatic damage, forced saves, extra encounters or independent time increments. If early completion skips intermediate clock readings, summarize the escalating atmosphere without manufacturing extra expedition events.

## Final battle and dawn

The established victory requirement is defeat Umbraeth before dawn: won when Umbraeth reaches 0 HP with any applicable Undying Resilience attempt resolved, before the end-of-round clock advance in round 12 (victory during round 12 counts). Dawn with Umbraeth undefeated, or the confirmed death of every hero, is permanent failure; unconsciousness alone is not. Use [[Umbraeth Final Encounter]] for initiative, phases, suppression, trust support and final outcomes. Twelve combat rounds are available from midnight to 6 AM. Advance thirty supernatural mansion minutes at the end of each completed unresolved final round; never increment expedition count. Victory during round twelve before its clock advance succeeds; if undefeated at its end, permanent trapped-souls failure. Disclose the deadline before initiative. Ordinary turns and spell durations remain unchanged; never substitute real-world elapsed time.

## Regression scenarios

| Scenario | Expected result |
|---|---|
| One group clears one lair | One completed round; 30 minutes. |
| Four groups clear different lairs | Four rewards if all succeed; one completed round; 30 minutes. |
| Two groups merge into one lair | Sum quantities; two rewards if both succeed; one clock advance. |
| All committed groups fail but a hero survives | No unearned reward; one clock advance. |
| One group returns before another finishes | No clock advance or next expedition yet. |
| Round 10 yields fifth bottled type | Full reunion, midnight ritual permitted. |
| Round 10 ends with four types | Permanent failure at midnight. |
| Round 4 yields fifth type | Stop expeditions; prepare, then advance directly to midnight; count remains four. |
| Last copy sacrificed before early midnight transition | Resume only if slots remain and fewer than five types. |
| Spare copy sacrificed | Distinct count unchanged; no new milestone. |
| Session resumes during active expedition | Same locked level, committed groups and round identifier. |
| Same finalized round processed again | No second clock advance or reward. |
| Final combat round 12 | Victory before end-of-round advance succeeds; otherwise dawn failure. |

## Tracking and implementation boundary

Record round identifier, phase, completed-round count, clock before/after, committed groups, locked level, each group's status, reunion completion, awarded rewards and milestone flags, and whether the midnight transition occurred. At final summoning record selected types and locked trust and level. Track the approved final clock manually unless runtime support is separately implemented and verified. This is a rules and verification reference, not a claim of newly implemented runtime state transitions.
