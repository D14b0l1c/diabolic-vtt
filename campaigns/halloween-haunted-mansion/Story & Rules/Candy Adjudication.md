---
campaign: "[00 Campaign Home](../00%20Campaign%20Home.md)"
type: rules
audience: dm
---
# Candy Adjudication

Use the original tables in [[Tricks-or-Treats]] and the public rules in [[Player's Guide]]. This reference clarifies tracking and resolution without replacing the original effects.

## Established procedure

- Every hero makes one mandatory opening D4 then D20 roll. Odd D4 selects Trick; even selects Treat. No choice of table, voluntary reroll or exchange of result.
- After each successfully cleared lair, eligible participating heroes may decline or accept one sequence, plus explicitly earned bonus opportunities. Decide before rolling the D4. Once accepted, resolve both dice. A merged encounter is one cleared lair for each participating hero, not one candy opportunity per original group or defeated monster.
- Resolve rewards at reunion after Essence reconciliation, resurrection and advancement, before eligible short rests. Heroes dead when the lair was cleared do not retroactively earn rewards through resurrection; follow [[NPC Assistance and Trust]].
- Record a unique reward identifier, hero, source, D4 when applicable, D20, effect and resulting ledger. Correct genuinely invalid rolls without granting an additional reward; retain the first valid result. No Shadeclaw or class reroll of candy dice.
- Candy is held until used. A hero crushes a Trick (bonus action in combat, free outside) to add it to the shared ledger for later encounters, not the current fight. A Treat is eaten (bonus action in combat, free outside) by the rolling hero or by another hero it was handed to within 5 feet; its modifier belongs to the hero who eats it. Unused candy has no effect. See Delivering candy in [[Tricks-or-Treats]].
- Treat modifiers are personal. Trick modifiers are one shared ledger. Every later hostile creature, including unlocked summons and Umbraeth, receives the shared modifiers once after its base scaling. Do not multiply penalties by party size, number of monsters or visits. Exclude Alistair and Shadeclaw.
- Keep all accumulated modifiers across lairs, repeats and rests. No temporary expiry for speed or AC. Restoration is instantaneous when eaten or fed and is used up; it is never a repeatable heal.
- Confirmed death clears the deceased hero's personal Treat ledger (the Treats already eaten), not the shared Trick ledger. Held, unused candy stays with the dead hero; the DM can hand it to living heroes, and it is usable again if the hero is revived. Keep historical reward records and the one-time discovery flag. Revival does not restore erased modifiers. Recompute derived statistics from surviving effects, not from previously modified totals.

## Hidden opening discovery (DM only)

Before the first committed expedition, a question about existing Halloween candy unlocks a one-time reward for all heroes. Do not volunteer it. Each hero rolls a quantity D20 once and then exactly that many Treat D20s. No D4. Each result is a held Treat that takes effect when eaten. This is separate from the mandatory opening sequence, costs no clock time and is independent of trust. Track quantity and resolved results per hero; an interruption resumes the same reward, not a new quantity roll. Mark the discovery claimed once unlocked; no repeat after death or revival.

## Modifier bookkeeping

Maintain raw signed totals separately for STR, DEX, CON, INT, WIS, CHA, speed, AC, attacks and critical range. Store the unmodified character or scaled creature statistics separately. Rebuild effective statistics from these values whenever level or ledger changes; never add a cumulative total to a value that already includes it. Use normal 2014 ability modifiers and applicable proficiency. Do not change the locked expedition level, number of attacks, damage dice or ability unlock level merely because a candy changes an attribute. Explicit scaled monster attack and save DC formulas are separate from ability-derived rolls; apply direct attack penalties to attack rolls once. Do not retroactively change resolved encounters.

## Proposed numerical defaults (approval required)

The original tables do not specify all numerical boundaries. The following are proposed for playtesting, not active replacements until approved. Announce any ruling consistently before the first candy roll.

| Effect | Proposed interpretation |
|---|---|
| Ability score | Bound effective scores to 1–30, retaining raw accumulated totals. Normal class advancement rules are separate. |
| Constitution | Recalculate hero maximum HP using the effective Constitution modifier difference times character level; change current HP by the same difference without reviving a hero at zero. Explicit scaled monster HP remains independent of Constitution. |
| Speed | Each modifier is one foot; minimum zero. Track exact feet even on a five-foot grid; do not round each candy to five feet. Apply to existing movement modes only. |
| AC | Add signed ledger total to normal AC; no extra candy cap proposed, subject to balance review. |
| Attack | Add signed direct modifier once to each attack roll, not damage, save DC or checks. |
| Critical Focus | Expand existing critical range by one natural face per candy, never below natural 2; natural 1 misses and natural 20 retains its normal critical result. |
| Blunders | Narrow existing critical range by one face per Trick, never above natural 20. Against a normal natural-20-only monster, further Blunders have no immediate effect; retain the raw ledger for expanded-range monsters. |
| Expanded critical range | Non-20 expanded critical results require a successful hit under this proposed campaign convention. Do not apply attack bonuses to the natural die face. |
| Restoration | If the receiving hero is alive and at zero HP, restore full current maximum HP immediately and clear death saves; refused for a hero above zero HP, so the candy stays held. A hero at zero HP cannot eat; another hero within 5 feet feeds it with an action in combat, or freely outside combat. No resurrection or repeatable heal. |
| Rotten Trick | Roll D6 once, together with the candy roll: 1 STR, 2 DEX, 3 CON, 4 INT, 5 WIS, 6 CHA. The result is stored on the held candy and shown on its card; when the candy is crushed, record that stat once in the shared ledger, not a new random result for each monster. |

Do not enforce these defaults as approved rules without confirmation. No arbitrary mid-fight removal of earned modifiers.

## Worked cases

- Two heroes roll Trick of the Wrapper, and a third rolls Candy of Protection: each hostile has its scaled AC reduced by two; only the third hero gains one AC.
- A hero declines the next candy opportunity: all earlier modifiers remain.
- Two independent successful lairs in a split round: each eligible participant receives their own opportunity; the shared Trick ledger updates at reunion, not halfway through another group's fight.
- A hero rolls a quantity of 20 in the hidden discovery: resolve exactly twenty Treat results in addition to their mandatory opening sequence.
- A dead hero returns through an Essence sacrifice: prior Treat totals stay erased; other heroes and the shared ledger are unchanged.
- A new summoned hostile enters the final encounter: apply the current shared ledger once to its base statistics.

## Balance and implementation

The hidden quantity roll averages 10.5 Treats per hero. The original D20 table allocates 60 percent to ability scores, 10 percent each to movement, AC and attacks, and 5 percent each to critical focus and restoration. These are expected frequencies, not guaranteed outcomes. Test both discovery and no-discovery parties, repeated modifiers, high group counts and low-level monsters with cumulative Tricks. Preserve raw ledgers for debugging. No new VTT automation or runtime testing is claimed by this document.
