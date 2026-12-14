---
type: guide
audience: dm
tags:
  - audience/dm
  - campaign/halloween-haunted-mansion
---
# Halloween Campaign DM Walkthrough

**DM only — full adventure spoilers.** D&D 5e (2014). Starting levels 1–4. This is the at-the-table walkthrough from arrival to the final ending, for a new or experienced Dungeon Master. It contains the existing approved scene instructions, narration, optional interactions, map staging, checks, twists, combat and completion procedures inline; it is not a new ruleset. Keep it open while you run the campaign. Only the Player's Guide and its compatibility note are player-facing.

The door chapters are a reference directory, not a fixed adventure order: follow the Devil's Die. Run the entrance once, the expedition and reunion loop as needed, then the final encounter or failure ending. Use the relevant chapter again when a door repeats. The source notes linked at each chapter remain authoritative if a discrepancy is discovered. This walkthrough is generated from canonical notes. Do not edit generated chapters by hand; edit their linked sources, then run the repository command below. The shared expedition and reunion procedures above the room chapters govern all rooms: candy is held until used, Essence containment occurs at reunion, and the clock advances once for the whole expedition. Do not interpret shorthand reward descriptions in individual rooms as additional rolls or immediate activation. Use the recorded candy and Essence adjudication. No balance change is authorized by this walkthrough.

**Maintenance:** From the repository root, run `python tools/generate_dm_walkthrough.py` after changes to the canonical room or ending notes or the walkthrough template. Run it with `--check` to verify freshness. The generated guide is checked into the campaign so Obsidian, GitHub and the VTT can read it without a build step.

## A. Before the players join

1. Confirm starting levels 1–4, 2014 character sheets, HP, AC, movement, attacks, spells, equipment and tokens. Agree on horror boundaries, a stop word and session breaks. Share only [[Player's Guide]].
2. For physical play, prepare dice, character sheets, markers, the entrance map, [[Tabletop Play Sheets]], the room and creature notes, [[Monster Stat Blocks]], and the candy/Essence tables. A first-time DM should read [[First-Time Dungeon Master Guide]] and rehearse its worked example. If using Diabolic VTT instead, join as DM, use Start for a new game or Join to resume, select Halloween Haunted Mansion and share the join code. Confirm each hero starts at the entrance. Keep this guide DM-only.
3. Initialize the campaign at 7:00 PM, expedition round 0/10, distinct bottled types 0/5, highest awarded milestone 0, clues 0/5, hidden shared trust 0. Prepare the ledger for each hero's held candy, eaten Treats, absorbed types, physical bottles, and the shared crushed Trick ledger. Do not reset a resumed game.
4. Use the printed or saved guide, maps, canonical monster profiles and paper tracking sheets without software. If using the VTT, open Scene > Reference > Halloween Campaign DM Walkthrough; the Map, Characters, Combat and Chat tabs are optional live controls. The numbered room chapters include the exact narration and DM-facing procedures; the linked canonical notes supply profiles and effect definitions.
5. Read the entrance chapter before starting. The DM narrates, asks what the players do, calls for a roll only when a rule or uncertain outcome requires one, describes the result and invites the next decision. Do not require a roll to hear essential instructions or discover an earned clue.

## B. At-table controls and common rules

- L = highest active hero level locked for the expedition (NPCs excluded); H = ceil(L/2). Easy DC = 10 + floor(L/4); medium = 12 + floor(L/3); hard = 14 + floor(L/2). Explicit room/profile DCs override these values. Use the exact check/save and consequences in the room chapter; no invented damage.
- Ask for an ability check when a hero attempts an uncertain task. A saving throw resists an effect. An attack roll meets or exceeds AC to hit. A check or save meets or exceeds its DC to succeed. A natural 20 on an ordinary ability check is not automatic success. Follow the room's actual consequence, including half damage only when specified.
- Combat begins when the scene says it begins or actions provoke hostilities. On paper, write initiative order (heroes d20 + DEX modifier; campaign creatures their specified modifier). If using VTT, use Combat to roll or request initiative. On each turn resolve movement, action, applicable bonus action, reaction, attacks/saves, damage, conditions, concentration and limited uses. Move down the paper initiative list and start the next combat round at the top; if using the VTT, use Next and End only after the encounter resolves. Use a separate tracker for each occupied room. At 0 HP apply ordinary death-save rules, not immediate confirmed death.
- On paper, ask for the named check/save and compare its total to the DC from the room or [[DM Dice and Checks]]. Roll specified damage only when triggered; keep secret rolls DM-only. Optional VTT: Scene > Room-specific checks or Chat dice. For puzzles or hazards use the actual triggers, not a second roll for a result already resolved. The map itself does not grant automatic mechanical effects.
- Use the printed map, tokens, map coordinates and room descriptions for position, cover and light; conceal unseen creatures or information as appropriate. Optional VTT: Map > Play vision, lighting, reveal/hide and See the map as. Move tokens to legal positions only. Never reveal hidden monsters, clues or objects prematurely. Use the existing room configuration; a physically open exit can still be supernaturally sealed.
- Open the matching precomputed locked-level block from [[Monster Stat Blocks]] and the creature note; copy its statistics and unlocked abilities. [[Lair Scaling]] remains the scaling reference. Optional VTT: inspect Characters > Monsters. Build the encounter once at locked L; use full individual HP, not a party-size discount. Only activate explicitly authorized summons and special abilities. Apply existing shared Tricks after scaling and only as applicable to later encounters. Do not count decorative painted figures as combatants.
- Record actual trigger uses, conditions, HP, and counterplay. Where the Story counterplay checklist is present, tick a step only when satisfied; the DM applies its stated effect manually. Where it is absent, track on paper or in the room record. Do not add new steps, rewards or penalties.

## C. The expedition loop (repeat for every door)

1. **Hall:** verify fewer than five distinct bottled types and at least one of the ten slots remains. Ask the heroes to declare groups and rollers before any roll. Evaluate Alistair's trust and earned hints without exposing the score.
2. **Commit:** assign group identifiers and roll physical D20 for destination, D4 for quantity and D6 for twist per original committed group; record each valid result. Optional VTT: Scene > Expedition instead of physical rolling. Never roll a second set. Handle rude-plan and repeated-twist exceptions under the approved rules; record the actual applied twist. Matching doors merge and quantities add, identical twist effects apply once. Determine actual solo aid only after merging.
3. **Enter:** choose the resulting door chapter below, retrieve its map and monster note, place markers as instructed and create one HP record per monster. Confirm the correct room, quantities, locked profile level and hidden status. If using the VTT, Send them in and go there, then Build the encounter; use Party split or Go to room to switch views without moving heroes. Alternate attention fairly; finish every group before reunion.
4. **Play:** read the room's opening (or gentler version). Ask what the heroes do; describe observable features. Follow the room's exploration, trap, puzzle and combat instructions. Award no Essence merely for opening the container. Record the release procedure and all required defeat/return conditions.
5. **Complete:** the supernatural seal blocks exit while monsters remain; use the room's actual completion rules including relevant returns and summons. Award one Essence per successful committed roll, not per monster. Failed groups receive no unearned reward. Resolve body recovery, then return everyone to the hall. Do not advance the clock for individual split groups.
6. **Reunion:** use the entrance chapter's reunion procedure and section E after all groups resolve. Resolve containment, sacrifices, milestones, clues, optional candy and eligible rests, then advance the clock once by 30 minutes. Use the tracker or its manual equivalent, not both.
7. **Transition:** at five distinct bottles after reconciliation follow the Fifth Toll and finale; if midnight arrives without five, resolve midnight failure. If a permitted resurrection before summoning reduces the total below five, resume only if slots remain. Never add an extra expedition or free rest to fill the time.

## D. Door directory

Open the matching numbered chapter in this document. In GitHub or a Markdown viewer with heading navigation, use the chapter links below; in Obsidian use the Outline or these links. In the VTT, use the active room's scene panel as the short runbook and this guide as the complete reference. The canonical notes are linked at the start of every chapter.

{{DOOR_DIRECTORY}}


## E. Reunion decision card

1. Confirm every committed group's outcome and recall or recover bodies. No new roll while a group is unresolved.
2. For each earned Essence choose an eligible living collector. A collector who already absorbed the type is ineligible. Voluntary absorption needs no roll; otherwise DC 15 Wisdom save: success bottles, failure absorbs. If no eligible collector remains, bottle without a save. Keep bottle identity, holder, state and absorbed types separate.
3. Resolve any pre-summoning Alistair resurrection: sacrifice a physical bottle (a spare duplicate may be used); restore the hero at half maximum HP rounded down, minimum 1, after applying pending levels as specified. Confirm the resulting distinct count. Held candy stays; eaten Treats and absorbed powers lost on confirmed death do not return. No Alistair revival during the final battle.
4. Reconcile the current distinct bottled total against the highest previously awarded milestone. Every newly achieved highest milestone grants each hero a level and the next ordered clue; never repeat an old milestone after losing a bottle. Living heroes gain current HP equal to the maximum HP increase, not a full heal. Record pending levels for heroes in stasis. Clues are ordered and not gated by checks or trust.
5. Offer each eligible living participant the optional D4 then D20 candy roll after a successful lair, plus any specifically earned bonus. Odd D4 = Trick, even = Treat. The roll creates held candy. Eat/Crush/Give/Feed only as the authoritative candy procedure permits. Unused candy has no effect. A crushed Trick affects later encounters, not the running fight. Candy of Restoration restores a living hero at 0 HP to full HP when fed as specified, not a confirmed dead hero.
6. Resolve eligible short rests at reunion (not repeated discretionary hall rests). Use available Hit Dice and class recovery. Long rest only between real-world sessions under campaign rules. No mansion time for either granted rest.
7. Advance the shared expedition clock once. Record completion and reward identifiers; on resume do not grant anything twice. If five distinct bottles are present, proceed to the Fifth Toll; otherwise check the midnight limit.

## F. Session pause and recovery

If play stops in the middle of an expedition, preserve the original group rolls, locked L, current room, initiative, HP, conditions, pending return, counterplay and unreconciled rewards. On resume verify them before acting; do not reroll, rebuild a live encounter or reset the clock. Use the saved game rather than Start. Between real-world sessions apply only the approved campaign recovery procedure. Keep personal session notes out of the public repository.

---

{{CHAPTERS}}## Reference desk and maintenance

- [[Dungeon Master's Guide]] — authoritative campaign adjudication and reference.
- [[First-Time Dungeon Master Guide]] — ordinary DM responsibilities and player setup.
- [[DM Dice and Checks]] — roll and DC reference; exact room/profile rules take precedence.
- [[Tricks-or-Treats]] and [[Candy Adjudication]] — full candy tables, activation and numerical adjudication.
- [[Essence]] and [[Essence Collection and Corruption]] — individual absorbed powers, corruption, collection and physical inventories.
- [[Monster Stat Blocks]] — 400 printable, level-specific blocks generated from the same scaling engine as the VTT.
- [[Lair Scaling]] and [[Dynamic Monster Profiles]] — authoritative locked monster statistics and level-gated abilities.
- [[NPC Assistance and Trust]], [[Campaign Clock and Progression]], [[Umbraeth Scaling]], [[Umbraeth Essence Powers]] — detailed mechanics as needed.
- [[Campaign Release Review]] and [[Gameplay Balance Review]] — release gates and playtest matrix.

This walkthrough includes the complete canonical entrance, all twenty door runbooks, and the final encounter and ending procedures as inline text. It does not replace the live monster stat blocks, character sheets, individual power/candy cards or their source rules. Use the recorded campaign rulings; document any separate house-rule deviation. For future revisions edit the linked canonical note, or edit the shared procedure template at tools/templates/halloween-dm-walkthrough.md, then regenerate and commit the result. CI checks that the generated guide exactly matches its sources. Browser and balance validation remain separate from documentation assembly.
