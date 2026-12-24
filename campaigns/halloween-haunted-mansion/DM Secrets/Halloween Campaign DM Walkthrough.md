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

- L = average hero level locked for the expedition (NPCs excluded); H = ceil(L/2). Easy DC = 10 + floor(L/4); medium = 12 + floor(L/3); hard = 14 + floor(L/2). Explicit room/profile DCs override these values. Use the exact check/save and consequences in the room chapter; no invented damage.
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

- [[#00 — Main Entrance, invitation and reunion|00 — Main Entrance, invitation and reunion]]
- [[#01 Banshee Phantom Courtyard|01 Banshee Phantom Courtyard]]
- [[#02 Vampire Lair|02 Vampire Lair]]
- [[#03 Werewolf Hunting Grounds|03 Werewolf Hunting Grounds]]
- [[#04 Mummy Cursed Tomb|04 Mummy Cursed Tomb]]
- [[#05 Zombie Graveyard|05 Zombie Graveyard]]
- [[#06 Ghost Haunting Chamber|06 Ghost Haunting Chamber]]
- [[#07 Witch Ritual Chamber|07 Witch Ritual Chamber]]
- [[#08 Grim Reaper Crossroad|08 Grim Reaper Crossroad]]
- [[#09 Haunted Doll House|09 Haunted Doll House]]
- [[#10 Headless Horseman Haunted Stable|10 Headless Horseman Haunted Stable]]
- [[#11 Demon Inferno Pit|11 Demon Inferno Pit]]
- [[#12 Skeleton Bone Crypt|12 Skeleton Bone Crypt]]
- [[#13 Frankenstein Lab|13 Frankenstein Lab]]
- [[#14 Ghoul Cold Storage|14 Ghoul Cold Storage]]
- [[#15 Goblin Barracks|15 Goblin Barracks]]
- [[#16 Scarecrow Field|16 Scarecrow Field]]
- [[#17 Sinister Clown Tent|17 Sinister Clown Tent]]
- [[#18 Black Cat Library|18 Black Cat Library]]
- [[#19 Pumpkin-Headed Monster Patch|19 Pumpkin-Headed Monster Patch]]
- [[#20 Troll Cave|20 Troll Cave]]
- [[#Final — The Fifth Toll and Umbraeth|Final — The Fifth Toll and Umbraeth]]
- [[#Campaign endings — read aloud and close|Campaign endings — read aloud and close]]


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

## 00 — Main Entrance, invitation and reunion

Canonical source: [[00 Start]].

**VTT checkpoint:** Select the entrance map, send the heroes here, verify the starting ledger and stage the NPCs. Use the campaign tracker for opening candy, vials, groups, milestones and reunion; keep trust and the hidden reward private.

![00 Start map](../Lairs/images/00%20Start%20map.jpg)

### Scene: Act 1 — The Invitation (DM runbook)

**DM only.** Starting clock: **7:00 PM**. No combat, trap or mandatory puzzle in the entrance hall. This is the recurring hub for all expeditions until five unique bottled Essences are secured. Follow [[Story & Rules/Storyline|Storyline]], [[Campaign Rules]], [[Lair Scaling]], [[Session]] and [[Lair Run]]. Use the entrance hall map: 28 squares across and 28 rows down. Positions in this note are written column, row: column 1 is the left edge, row 1 is the top, north is the top.

#### 1. DM preparation

- Confirm each player's 2014 D&D 5E character, starting level (1–4), sheet and token. Characters are supplied by the players. Ask what Halloween costume each is wearing before the transformation.
- Review the table's horror boundaries and agree a stop word. Use the gentler narration whenever needed.
- Create a Session note. Record starting hero levels, average level L, trust = 0 (secret, shared, clamped −10 to +10), unique bottled Essences = 0/5, expedition rounds = 0/10, Devil's Die rolls tracked separately, clues revealed = 0/5, clock = 7:00 PM, and any candy effects.
- Prepare the entrance hall map and the NPC cards and tokens. Keep monster pages, secret clues and trust on the DM side. Share [[Player's Guide]] as the player-facing handout when Alistair explains the challenge.
- The opening is not counted as a lair, Essence, level-up or Devil's Die roll.

![[Alistair Drevan.jpg|260]] ![[Alistair Drevan token.png|100]]
![[Shadeclaw.jpg|200]] ![[Shadeclaw token.png|80]]

#### 2. Map staging

The map shows the entrance hall from straight above: a dark stone floor with a red rug under an iron chandelier, a short west staircase, portraits and a grandfather clock on the east side, a side table with the candy bowl inside the entry, and the locked double front door at the top of the south stair. Twenty-two carved creature-face doors are set into the walls; twenty of them are the numbered portals. The altar and the Devil's Die are not drawn: place them as tokens.

The floor the heroes can walk on is columns 4–25, rows 5–22, with the entry recess at columns 13–16, rows 23–24. The carved doors, the window and the candelabra along the north wall stand in the walls around it.

| Map area (top of image = north) | Columns, rows | Suggested staging |
|---|---|---|
| Entry | columns 13–16, rows 22–24 | Arrival threshold and eventual exit; place hero tokens just inside the front door: columns 14–16, rows 22–23. |
| Front door | columns 13–16, between rows 24 and 25, at the top of the south stair | Locked by the story. It opens at dawn, if the master is defeated. The stair outside runs down columns 11–18, rows 25–28. |
| Central rug | columns 8–21, rows 6–18 | Main gathering area; open floor around its middle. Place the five-hollow altar and the Devil's Die as tokens at column 14, row 13. The chandelier hangs over columns 13–16, rows 5–8; it is overhead and blocks nothing. |
| West staircase | columns 4–6, rows 8–13 | A short red-carpeted flight against the west wall, climbing north; its foot is open at row 14. Alistair's initial position is at its foot at column 5, row 14, Shadeclaw beside the banister at column 7, row 13. |
| East wall / portrait area | portraits at columns 23–25, rows 5–8, rows 8–11 (the oval) and rows 11–14 | Recurring portrait clues. The Grandfather Clock is drawn below them at columns 24–25, rows 15–18; its face blocks movement. |
| Side table | columns 12–17, rows 20–21 | The TRICK or TREAT bowl is drawn on it at columns 14–15, row 20. The table blocks movement; two carved pumpkins stand at its ends. |
| Carved doors | north wall row 3 at columns 6, 9, 20, 23 and 26; east wall column 27 and west wall column 2, each at rows 6, 10, 13, 17 and 21; south wall row 24 at columns 3, 6, 9, 20 and 23 | The twenty numbered portals, five to a side; the matching portal opens when rolled. Number them with object markers or a door-selection handout. The two corner faces at the north-west (column 3, row 3) and south-east (column 26, row 24) are scenery. |
| North window | columns 13–16, rows 1–4 | A pale arched window in the north wall behind the chandelier chain. Scenery; not a way out. |
| Candelabra | north wall at columns 11 and 18, row 4; floor at column 4, row 18 and column 23, row 18 | Tall candle stands; each lights a small circle. |

Picture check: the read-aloud speaks of dark stone tiles and an iron chandelier, as drawn. The read-aloud puts the butler "on the staircase"; that is the west staircase above. The chandelier lights the floor brightly to 30 feet and dimly beyond; the four candelabra light 5 feet brightly and 10 feet dimly.

Heights: the west staircase (columns 4–6, rows 8–13) rises from the hall floor at its foot to 10 ft at its top; Alistair starts at its foot. Its raised side may block sight from the floor. The stair outside the front door (columns 11–18, rows 25–28) climbs 5 ft to the door.

These are suggested placements. Do not require players to navigate an invented corridor to reach the doors.

#### 3. Opening — Halloween night

> *Read aloud:* Halloween night. Your candy bags are growing heavier, and the houses along the street are beginning to turn off their lights. One house remains at the end of the street. Its porch is dark, its front door stands open, and somewhere inside, a bowl of candy rattles like teeth. A faint light spills across the threshold.
>
> *Turn it down:* A faint light shines from the open doorway, and you hear the rustle of candy wrappers inside.

Ask each player to describe their costume and what they do. Give them a moment to interact before the adventure begins. The premise requires entering the mansion; if someone hesitates, let the others invite them or use an eerie invitation rather than forcing an unannounced action.

##### Play the invitation

> *Optional expanded opening:* Jack-o'-lanterns flicker along the street. Fallen leaves scatter across the pavement as the laughter of trick-or-treaters fades. At the end of the street stands a mansion none of you remember seeing before. Its iron gates stand open; orange light spills from the doorway beside a wooden sign: “One Last Trick or Treat.”

Ask each player what their costume looks like, what they carry and what they do when they see the house. Resolve exploration in conversation; do not require checks or advance the clock. Looking through windows reveals flickering candles but no people; listening reveals ticking and rustling wrappers; calling out draws a distant welcome; knocking makes the door open wider; inspecting the sign reveals apparently fresh carving. A hesitant hero may be invited by companions. Agree on the adventure premise rather than forcing entry or punishing hesitation. The exterior is narrated, not a new map.

Once the group crosses the threshold:

> *Read aloud:* The door slams. The candles flare green. Your skin splits like a costume being torn off, and what crawls out underneath is you, but sharper: steel in your hand, magic in your blood, a heartbeat like a war drum. Above you, an iron chandelier of candles casts long shadows across the dark stone tiles. On the staircase, a tall, pale man in a butler's coat bows. "Welcome, honored guests. We have been expecting you for a very long time."
>
> *Turn it down:* Your costumes shimmer and become real: real armor, real holy symbols, real power. A tall butler bows in greeting.

Pause for each hero to describe their transformation using their chosen class and character sheet. No damage, saving throw, or extra power is imposed by this transformation.

##### Discovering the transformation

Invite each hero to describe one visible sign of their existing character abilities: barbarian—strength; bard—resonant voice or instrument; cleric—divine energy; druid—connection to nature; fighter—weapon familiarity; monk—physical control; paladin—conviction; ranger—awareness; rogue—agility; sorcerer—innate magic; warlock—patron connection; wizard—arcane knowledge. These are optional narrative prompts, not new powers, free spells or additional equipment. Use the actual sheet and starting level; any real ability use follows its ordinary costs. No tutorial fight is required.

#### 4. Meet Alistair and Shadeclaw

Introduce [[Alistair Drevan]] in character: courteous, formal, ancient, careful with the truth. He is a DM-run NPC, not a player character and not included in L.

**Alistair:** "My name is Alistair Drevan. I attend to the affairs of this house. I do apologize for the abrupt arrival. The house has its own peculiar manners."

A tiny dragon, [[Shadeclaw]], emerges beside him, studies the heroes and takes a liking to one. Let that hero respond. Shadeclaw communicates simple impressions telepathically rather than speaking. His affection does not restrict assistance to that hero.

> *Read aloud:* A small dragon glides from behind Alistair's shoulder. An image of a piece of candy enters your mind, accompanied by unmistakable excitement. Alistair sighs. "Shadeclaw. Forgive him, honored guests. He has grown rather lonely in this house."

**First trust test:** Alistair spills a candle and burns his hand; the wound immediately heals with a faint curl of smoke. Ask what the heroes do. Kindness +1 trust; mockery or threats −1. Keep the score private.

> *Turn it down:* A candle splashes hot wax onto his hand. He brushes it away, apparently unharmed.

If attacked in the hall, Alistair simply is not there anymore; trust −1, as in the original scene. Do not start a level-20 NPC battle. He may resume the tour when the heroes are ready.

##### Roleplay the caretaker and familiar

Alistair descends the staircase, adjusts his gloves and bows. Let the players interrupt, ask questions and choose how to respond to the existing candle injury trust test.

| Question | Alistair's answer |
|---|---|
| Where are we? | “You are guests of the mansion. Its hospitality is rather unconventional.” |
| Why did we change? | “The mansion has given substance to the costumes you wore.” |
| Who is the master? | “An ancient inhabitant. His awakening is necessary if you wish to leave.” |
| Can you fight with us? | “My duties prevent me from accompanying you. There are other courtesies I can offer.” |
| Can Shadeclaw come? | “Should you venture alone, I suspect he would insist upon it.” |
| What if we refuse? | “Then I fear you will remain our guests indefinitely.” |

Meaningful respectful introductions or a sincere request for help may earn +1 trust under the existing distinct-interaction rule. Concern for his injury earns the existing +1, not an additional award for the same act. Asking about his past is context-dependent; unsupported accusations alone need not alter trust. Threats, attacks or cruelty toward Shadeclaw follow existing penalties. Never award trust per sentence or repeated request.

Optional checks: Wisdom (Insight) DC 12 reveals concern beneath his composure; Intelligence (Arcana) DC 12 recognizes supernatural healing after the injury; Wisdom (Perception) DC 10 notices glances toward the clock. Failure reveals no additional information and does not block hospitality or required rules.

Shadeclaw accepts offered ordinary candy, approaches an extended hand cautiously, expresses pleasure at gentle affection, and answers questions with simple impressions. If frightened he retreats toward Alistair; if commanded he looks to Alistair; if asked to join he expresses enthusiasm without changing solo eligibility. Wisdom (Animal Handling) DC 10 may calm a nervous Shadeclaw; sincere kindness normally needs no roll. He is intelligent, not a pet to be commanded. Ordinary candy roleplay is not a magical Treat roll and does not grant or consume the hidden discovery reward. His existing aid, recall and sacrifice rules remain unchanged.

#### 5. Tour and player questions

> *Read aloud:* Alistair gestures around the hall. Along the walls, twenty numbered doors bear carved faces of creatures you recognize from Halloween stories. A grandfather clock stands without hands, yet you hear it ticking. On a stone altar lie five empty hollows. A large die carved from bone rests beside them.
>
> *Turn it down:* Twenty mysterious door faces, a silent-looking clock and an unusual altar await your attention.

Use these objects as interactive points; allow inspection without a mandatory roll.

| Object | What Alistair can explain |
|---|---|
| Front door (columns 13–16, between rows 24 and 25) | "It will open at dawn, if you have defeated the master." It is locked until then. |
| Twenty numbered doors | "Each leads to a creature that carries an Essence." |
| Grandfather Clock | "Every expedition round costs half an hour, whether you return with an Essence or not. By midnight, you must summon the master with five different bottled Essences. Destroy him before dawn, or the house will claim you forever." |
| Five-hollow altar | "Five different bottled Essences will wake the master." |
| Devil's Die | "The house chooses its games. You choose your company." |
| Candy bowl | "A little something for the journey. Let the die decide: trick or treat." |
| Portraits | "The house has entertained many guests." Do not disclose who they were. |

**Alistair's central explanation (from [[Story & Rules/Storyline|Storyline]]):**

> "The master of this house sleeps. Wake him, defeat him, and the doors open at dawn. To wake him you need five different bottled Essences, and the creatures behind these doors carry them."

If asked about leaving, his past, the master or the origin of the house, keep the answers limited to what the heroes know. Do not reveal Mara, the bargain, the former guests, the binding, or the true meaning of the Essence marks. Those revelations follow the five ordered clues. Give the player-facing rules now.

##### Optional hall investigations

Let heroes move around the mapped hall and inspect objects in any order. Describe obvious features freely; roll only when uncertainty matters. A failed check provides no extra inference, never damage or a progression block. Essential explanations remain available from Alistair. Checks reveal only information permitted by the current ordered clue milestone; even a natural 20 does not bypass it.

| Object | Optional check | Success |
|---|---|---|
| Front door | Intelligence (Arcana) DC 12 | Recognize the supernatural seal. |
| West staircase | Wisdom (Perception) DC 10 | Notice no accessible escape route. |
| Portraits | Intelligence (Investigation) DC 12 | Notice unsettling similarities or expressions without identifying former guests early. |
| Clock | Intelligence (Investigation) DC 10 | Recognize that its ticking has no visible moving hands. |
| Altar | Intelligence (Arcana) DC 12 | Recognize five magical receptacles. |
| Devil's Die | Intelligence (Arcana) DC 12 | Infer a connection to the numbered portals. |
| Candy bowl | Intelligence (Arcana) DC 10 | Recognize enchanted candy without revealing the hidden discovery. |
| Creature-face doors | Intelligence (Investigation) DC 10 | Identify carvings and numbers; no advance encounter or secret roster disclosure. |
| North window | Intelligence (Investigation) DC 10 | Recognize that it cannot provide an escape. |
| Chandelier | Wisdom (Perception) DC 10 | Notice its flames flicker unnaturally. |

##### Unconventional actions

Forcing the front door or picking its lock cannot overcome the story seal. Broken window glass restores itself; unselected portals remain sealed; the enchanted Devil's Die resists destruction. An uncommitted or premature roll is not a valid expedition. Alistair politely intervenes if someone tries to take the candy bowl and explains its distribution. A deliberately extinguished candle briefly goes dark before relighting; this is opening-hall atmosphere, not a new combat lighting rule. Searching behind portraits or examining the clock grants atmosphere and currently unlocked clues only. Do not use these protections to negate legitimate class abilities elsewhere or alter final encounter mechanics. The entrance has no hostile combat, damaging traps or compulsory puzzles before the final summoning.

#### 5b. Essence collection — Alistair's vials

Alistair provides five empty engraved glass vials (additional vials supplied as needed) as another form of permitted hospitality. This is not trust-gated and does not grant an Essence or consume a Devil's Die roll.

> *Read aloud (Alistair):* "There is one more matter, honored guests. The creatures behind these doors possess Evil Essences. You must return with five different Essences safely bottled. If you consume one, its power is yours, but it cannot wake the master. Should you possess the strength of will to resist their influence, these vessels will contain them. Should you fail, their power will become your own. You may also embrace their power willingly. But I caution you, not every gift comes without a price."

> *Turn it down:* "These five vessels can hold the magic you find. You may keep it safely bottled or accept its power."

Explain the fixed DC 15 Wisdom save for attempted containment, voluntary absorption without a roll, and the one-of-each-type-per-hero limit. Record only unique bottled types in the summoning pool; track every acquisition and its collector, state, buff, mark and corruption stage in the Lair Run note. Do not reveal the true origin of the Essences or the ultimate corruption consequence early. At midnight physical vials and absorbed abilities remain with the heroes; explain the opportunity to smash a filled vial to temporarily suppress the matching boss power. See [[Essence]] and [[Umbraeth Essence Powers]].

Invite the players to inspect the altar and ask about the vessels. Alistair points toward the carved portals: “Within each chamber resides a creature possessing an Essence. Five different Essences safely bottled will awaken the master. These vessels can contain their power, but the Essences may tempt you with gifts of their own.” Explain the immediate choices and the midnight deadline without exposing the deeper corruption story. Physical vials remain with heroes under the existing rules.

#### 6. TRICK or TREAT — opening reward

**DM-only lore — Alistair's loophole:** Bound to Umbraeth, Alistair cannot freely fight the mansion's creatures for the heroes. Hospitality is part of his duties, however. He uses enchanted candy and chance to indirectly help the guests: Treats strengthen individual heroes, while Tricks weaken hostile creatures. He cannot choose the outcome. Do not disclose the binding or the true reason for his help before the appropriate storyline clues.

> *Read aloud (Alistair):* "As caretaker of this establishment, I am permitted to offer certain courtesies to our honored guests. I cannot choose what fortune grants you, but surely there is no harm in offering a little Halloween candy. Shall we allow fate to decide? Trick... or Treat?"
>
> *Turn it down:* "A little Halloween magic for our guests. Let the dice decide your gift."


Each hero makes one mandatory roll sequence before the first lair: **1d4** (1 or 3 = Trick; 2 or 4 = Treat), then **1d20** on the resulting table in [[Tricks-or-Treats]]. No player chooses the table. Candy rolls do not consume Devil's Die rolls.

After each cleared lair, each participating hero may accept or decline another D4 → D20 sequence, plus earned bonus opportunities. A roll grants held candy, not an immediate modifier. Previously activated modifiers remain and stack; only the opportunity to roll resets. Record held candy separately from activated effects. A Treat benefits its eater; a crushed Trick enters the shared ledger for later encounters, including hostile summons and Umbraeth, never the fight already running. Alistair and Shadeclaw are excluded. Use the activation, passing and Restoration procedures in [[Tricks-or-Treats]]. See [[Tricks-or-Treats]] for the authoritative rules.

Give each hero a moment to describe the appearance or flavor of their result. Alistair may explain the candy's effect when used and record the held item before the next hero rolls. Do not suggest asking about brought-in candy. No new roll, item or reward is granted by this narration.

#### 6b. Hidden opening reward — Existing Halloween candy (DM only)

Before the first Devil's Die expedition, if any hero asks Alistair about the Halloween candy they brought into the mansion, unlock this reward for **every hero**, regardless of who asked or the party's trust. Alistair does not volunteer the information.

> Alistair: "Ah, the sweets you brought with you! It appears the mansion has imbued them with a rather unusual enchantment. Allow me to show you."

Each hero rolls **1d20 once for quantity** (1–20 magical Treats), then rolls **one additional d20 per Treat** on the existing Treat table. No D4 is rolled; all results are Treats. Record each result as a held Treat for that hero. Duplicate modifiers stack when eaten. Candy of Restoration is held until fed to a living hero at 0 HP according to [[Tricks-or-Treats]]; it is not a repeatable heal.

This is a one-time party-wide discovery, separate from the mandatory opening D4 → D20 roll. It costs no clock time or Devil's Die slots. Record each hero's quantity, effect rolls and held candy; mark the reward claimed so subsequent questions cannot trigger it again.

#### 7. Launch a lair — repeat this every time

1. Check unique bottled progress and remaining slots (10 minus completed rounds); no new expeditions while five distinct types are bottled or after ten rounds; a pre-midnight resurrection sacrifice that reduces progress below five may reopen remaining expedition slots before the midnight transition. Ask the heroes to declare their plan to Alistair **before** any roll: together or split, who goes with whom, and who rolls.
2. Together: one nominated hero rolls for everyone. Split: one roller per group; solo heroes roll for themselves. All split rolls happen before entry. All simultaneous groups share one remaining round slot. Finish all committed groups before summoning.
3. The first time splitting is suggested, give Alistair's warning:

> "A word of caution, honored guests. The house measures you by your strongest. Whatever waits behind that door was made for the mightiest among you, whether or not the mightiest walks through it. Go alone only if you are ready to die alone."
>
> *Turn it down:* "The house measures you by your strongest. I strongly recommend that you stay together."

4. Evaluate how the plan was communicated; record trust and applicable benefits/penalties. Use the five trust tiers in [[Story & Rules/Storyline|Storyline]]: Devoted +6…+10, Trusted +3…+5, Neutral −2…+2, Distrustful −5…−3, Hostile −10…−6. Score distinct meaningful interactions once; no repeated-request farming. Trusted volunteers one hint, Devoted two, replacing the ordinary polite hint; rude plans suppress hints. Required rules, candy, vials and clues remain available at every tier.

| Behavior | DM response |
|---|---|
| Polite / asks advice | Trust +1; one honest lair hint after the roll. |
| Clever plan | Advantage on initiative for that group. |
| Solo hero | Shadeclaw accompanies them (or projects himself into simultaneous solo lairs). Choose one aid per hero per lair: Winged Distraction, Dragon's Fortune or Protective Instinct. See [[Shadeclaw]] and [[Lair Scaling]]. Not trust-gated. |
| Rude / threatening | Trust −1; no hint; roll the lair twist twice, use worse. |
| Tries to swap, reroll or change plan after rolling | Trust −1; enforce original result; no short rest after that lair. |
| Undecided after one real-time minute | Alistair rolls for everyone as one team. |

5. Roll the Devil's Die (1d20) for each committed group. Record each result in the ten-round expedition ledger. Roll one D4 monster quantity and one D6 twist per committed group (apply the rude-plan and repeat rules where applicable). Open the lair identified by [[Monster-List]]; its filename number is the same as the die result. No swapping, rerolls or backing out.
6. Open the appropriate lair note and create a Lair Run note. Build each monster using the average hero level locked for the expedition (excluding NPCs), H = ceil(L/2), D4 quantity, level-gated profile, twist and trap DC from [[Lair Scaling]]. No group-size HP adjustment.
7. For same-number simultaneous rolls, sum each group's D4 monster quantity and merge identical twist effects; award an Essence per roll; release ordered clues only as new unique bottled types advance progress. For repeat visits use the repeat rules in [[Story & Rules/Storyline|Storyline]]. For different split lairs, alternate every 15–20 minutes on cliffhangers.

> *Read aloud:* The bone die clatters across the altar. A carved face opens its eyes. The numbered door swings open, and the air beyond it pulls you toward the darkness.
>
> *Turn it down:* The matching door glows and opens, revealing the next challenge.

If the number has already been played, the carved face grins. The door locks behind its assigned heroes until every monster there is defeated.

For the first commitment Alistair may say: “Twenty doors. Twenty possibilities. You may face these challenges together or choose separate paths. Once fortune has chosen your destination, the mansion will not permit you to reconsider. Who shall tempt fate first?” Describe the selected creature-face carving awakening and a sound, smell or supernatural sensation from the destination, using the destination's own runbook. For split groups describe each committed portal after the established rolls. No extra choice of destination or reroll is introduced.

#### 8. Returning to the hall — Act 2 hub

For each resolved roll, record the Essence (bottled or absorbed, recipient and mark), the next ordered clue and one level increase for every hero only for each new unique bottled type (maximum five), one optional Tricks-or-Treats roll sequence for each participating hero plus any earned bonus opportunities (retain all previous effects), and short rest unless forfeited. Long rests only between game nights. For split groups, reunite after their lairs and apply all progress, level-ups and candy rewards after reunification. Advance the clock 30 minutes per completed expedition round regardless of Essence outcome, including simultaneous matching rolls (advance once for the entire round). Levels and clues still depend on unique bottled types.

| Completed rounds | Clock | Hall escalation |
|---|---|---|
| 0 | 7:00 PM | The hall is safe for now. |
| 2 | 8:00 PM | Portrait eyes follow the heroes; a painted guest silently screams. |
| 4 | 9:00 PM | The carpet is wet; it is not water. |
| 6 | 10:00 PM | An unopened door is scratched from inside. |
| 8 | 11:00 PM | The heroes hear their own voices calling from the walls. |
| 10 | Midnight | Summon with five distinct bottled types or the mansion claims the heroes forever. |

Gentler alternatives: portraits glance toward the heroes; the rug feels cold and damp; a quiet knock comes from a door; distant echoes repeat the heroes' words.

**Candy on return:** After each cleared lair, Alistair offers the eligible heroes another optional D4 → D20 roll. "Another little courtesy, honored guests? Your previous gifts remain yours. Would you care to test your fortune again?" Declining retains all accumulated effects. Do not condition these offers on trust.

**Alistair on return:** "Welcome back, honored guests. Another half hour gone. May I see what you have brought?"

Allow questions, roleplay and trust moments. Kindness, asking about his past, gentle confrontation with discovered evidence, protecting, rescuing or showing genuine affection to Shadeclaw may earn +1; cruelty, threats, attacking or deliberately endangering Shadeclaw or using him as bait may cost −1. Score distinct interactions once. Do not reveal the numerical score. The fifth clue is the note tucked into the clock; deliver it before the midnight awakening narration. Never tie the clue to a particular door number.

Follow [[Story & Rules/Storyline|Storyline]] for the five ordered revelations and Alistair's responses. Unlock one clue only per newly achieved highest unique bottled milestone; consumed and duplicate Essences do not award clues. The expedition round advances time once regardless of reward outcome. Deliver missed clues automatically, including the clock note at 5/5. Optional investigation and questions cost no clock time; meaningful distinct interactions may earn trust once, never gate required clues. Do not reveal later secrets early.

**Deadline:** The mansion starts at 7:00 PM. Each expedition round costs 30 minutes total, whether the party stays together or splits into simultaneous groups. Each group rolls once; matching destinations still yield one Essence per successful committed group roll. Resolve all groups and reunite survivors before advancing the clock once, including failed rounds. Maximum ten expedition rounds, not ten individual rolls. Stop launching rounds at five unique bottled types or midnight. The tenth round may supply the final type; summon at midnight and defeat Umbraeth before dawn or be trapped forever. No extra expedition rewards while waiting for midnight. Build Umbraeth using [[Umbraeth Scaling]] and [[Umbraeth Essence Powers]], using only the five distinct summoning types and Alistair's trust-dependent participation. Use the existing Act 3 and ending text.

##### Make each return a scene

At reunion, Shadeclaw greets survivors with relief or shares an impression of concern for the injured and fallen. Alistair's manner follows existing trust tiers: Devoted—personally invested; Trusted—warm and encouraging; Neutral—courteous; Distrustful—reserved; Hostile—cold but still provides essential information. This changes narration only, not numerical assistance.

Use the portraits, clock, altar, candy bowl and carved portals as recurring points of interaction. Let heroes discuss newly found evidence, mourn or assist companions, inspect their vials, and decide how to prepare for the next expedition. The altar's five hollows are a visible reminder of progress, not an obligation to surrender bottles. At the existing escalation times, describe watching portraits (8 PM), damp carpet (9 PM), scratching behind a door (10 PM), and echoes of the heroes' own voices (11 PM). These are atmospheric, not extra encounters or checks. Present unlocked clues at their established milestones, and never require a successful investigation to obtain them. Reconcile earned rewards, stasis/resurrection decisions, advancement, rests and the clock in the authoritative round-close order.

#### 8b. The Fifth Toll — return with the final Essence

**Trigger (DM only):** Begin this transition only after every committed group has resolved its encounter and returned or had its outcome and body recovery resolved, and reunion rewards and bottled inventory are reconciled. Five distinct bottled types, not five vials or absorbed powers, qualify. If a group brings a possible fifth type while others remain in lairs, let the candles tremble and Alistair say, "Your companions must return. What comes next concerns you all." This is foreshadowing only: no recall of living heroes from unfinished encounters, ritual, clock advance or new reward.

> *Read aloud:* The chandelier falls still. Every candle leans toward the stone altar, and the handless clock gives one clear toll. The portraits seem to listen. Alistair looks from the five vials to the faces of his guests. "Five. After all these years ... five."
>
> *Turn it down:* The candles flicker, the clock chimes once, and Alistair quietly acknowledges that the party has gathered what it needs.

**Alistair and Shadeclaw:** Keep the trust score private. At Devoted, Alistair shows open relief and concern; at Trusted, quiet hope; at Neutral, solemn courtesy; at Distrustful, terse formality; at Hostile, cold restraint. Essential information and the fifth clue remain available at every tier. Shadeclaw settles near the heroes and shares a simple impression of unease, then reassurance; this is narration, not an aid expenditure or a new effect.

**Preparation and confirmation (DM):**

- Finish the existing reunion checklist: resolve all earned Essences, recovery of bodies, permitted resurrection sacrifices, milestones, ordered clues (including the note in the clock), earned candy opportunities and eligible short rests. Close the expedition once, advancing thirty mansion minutes. The tenth round can supply the fifth type.
- Recheck the reconciled distinct count. If a permitted sacrifice reduces it below five before summoning, follow [[Campaign Clock and Progression]] for remaining slots or permanent failure. Do not launch another expedition while five distinct types remain.
- Allow authorized questions, transfers and preparation only; no extra rewards or discretionary rests. Select exactly five distinct bottled types if more are available. Physical bottles stay with their owners; surviving Treats and absorbed powers remain active within their existing limits; shared Tricks apply to hostile creatures under the established rules.
- Ask the DM to confirm that reunion is complete, the required clues are delivered, five types remain, the party is ready to summon and the final encounter record is prepared. This confirmation is bookkeeping, not a new check or cost.
- Advance directly to midnight if early; do not add completed expeditions or rewards. If the party cannot or will not summon at midnight, use the existing failure ending. Lock the final living hero level and trust at summoning, using [[Umbraeth Final Encounter]].

> *Read aloud — midnight:* The clock strikes twelve. Five echoes rise from the vials toward the altar, and the shadows gather above the central rug. The glass remains in your hands. A figure takes shape where the darkness meets the stone: the master has awakened.
>
> *Turn it down:* At midnight five lights gather above the altar, forming Umbraeth. Your vials remain with you.

The game places Umbraeth on the original entrance map at the summoning: his Large token, hidden, on C14–15 R11–12, immediately north of the altar (C14 R13), not over it; right-click it to reveal him (ruling, design review 2026-12-17). Heroes choose legal distinct starting squares around C10–19 R16–18; adjust positions for accessibility. Alistair and Shadeclaw use suggested narrative markers C5 R14 and C7 R13. See [[Umbraeth Final Encounter]]. Explain the existing bottle suppression tactic and lighting, then begin ordinary initiative, following [[Umbraeth Final Encounter]] for phases, Alistair's trust-dependent participation and Shadeclaw's one final sacrifice. No new mechanical effect is attached to the toll.

**Approved final setup:** disclose the twelve-round supernatural dawn countdown before initiative (30 mansion minutes per completed unresolved final round; dawn at 6 AM). Midnight does not restore expended resources. Once-per-day absorbed Essence powers do not refresh at midnight; they refresh at the permitted between-session long rest (see [[Essence Collection and Corruption]]).

#### 9. DM continuity checklist

- [ ] Character introductions and transformations completed.
- [ ] Alistair and Shadeclaw introduced; first trust test logged.
- [ ] Rules shared; opening candy rolls logged.
- [ ] Plan declared before each roll; no new rolls after 5/5 unique bottled types or ten completed expedition rounds.
- [ ] Lair Run created and encounter numbers logged for each group.
- [ ] Essences, clues, levels, rewards, rest and clock reconciled after return.
- [ ] At five unique bottled Essences, prepare for midnight; at midnight summon or resolve permanent failure.

Size: 28 x 28 squares

### Tokens on this page

| Token | Represents | Layer | GM notes |
|---|---|---|---|
| Alistair Drevan | The host | objects | A new game places his token at column 20, row 18, beside the grandfather clock. To stage his entrance, drag him to column 5, row 14, at the foot of the west stair. |
| Shadeclaw | The pseudodragon guide | objects | A new game places his token at column 21, row 18, beside Alistair. To stage the entrance, drag him to column 7, row 13, beside the banister. A narrative helper: no attacks and no stats in play. |
| Altar | Five-hollow altar | objects | Column 14, row 13. No picture: use any marker. |
| Devil's Die | The bone die | objects | On the altar, column 14, row 13. No picture: use any marker. |
| Umbraeth | The villain | objects | Do not place him yourself. At the midnight summoning the game places his token hidden on the central rug; right-click it to reveal him. |
| TRICK or TREAT | Candy bowl | objects | Follow [[Tricks-or-Treats]] and [[Candy Adjudication]] for the authoritative rolls, persistent modifiers and instantaneous Restoration. |

### Death, recall and resurrection

- Use D&D 5e (2014) death saves: at the start of an unstable hero's turn at 0 HP roll d20; 1 = two failures, 2–9 = one failure, 10–19 = one success, 20 = regain 1 HP. Three successes stabilize; three failures kill. Normal damage-at-zero and massive-damage death rules apply, subject to existing campaign monster scaling. Confirmed death means actual death, not unconsciousness or stabilization.
- On confirmed death immediately remove all personal Treat modifiers, consumed Essence abilities and corruption marks. Retain level, equipment, bottled Essence inventory, unused held candy and shared Trick penalties. The DM may transfer held candy to living heroes. The hidden opening candy conversion cannot be claimed again. Lost consumed types may be absorbed again after revival.
- Shadeclaw automatically recalls a deceased solo hero and their equipment to Alistair in the entrance hall, independent of trust or remaining solo aid. This does not revive the hero. A failed expedition grants no unearned Essence; already acquired bottles are retained. Surviving group members may finish their encounter and bring back fallen companions. If an entire split group dies, recover their bodies to the hall by the same recall as a DM fallback. Other groups continue. If the entire party dies, the mansion claims them forever.
- Alistair preserves dead heroes in magical stasis until the party can sacrifice one bottled Essence per resurrection in the entrance hall. The party chooses the bottle; a duplicate spare can be used. Destroy the bottle permanently, reducing summoning progress only if it was the last bottle of its type. Revive at half maximum HP (round down, minimum 1), with no restored Treat or consumed Essence powers. No additional clock cost. Resolve resurrection before midnight summoning; no resurrection through Alistair during the final battle. Other permitted resurrection magic does not restore lost buffs.
- Level and clue milestones are awarded only once per ordinal progress milestone (1–5), even if a sacrificed bottle later has to be replaced. No level or clue farming. A revived hero may earn new buffs normally.

**Alistair:** "I can restore your life, but I cannot restore the gifts the mansion once bestowed upon you. Death has stripped you of those powers. You must earn them again."

### Character advancement and recovery

- Starting characters are levels 1–4. Each newly achieved highest unique bottled Essence milestone (1–5) grants every hero one level, up to five increases. Consumed Essences, duplicates and replacement bottles for previously achieved milestones do not grant levels.
- Apply advancement only after all simultaneous groups resolve and reunite. Follow 2014 class advancement for maximum HP, Hit Dice, proficiency, features and spellcasting. For a living hero, increase current HP by the increase in maximum HP (not a full heal); this does not revive a dead hero. Newly gained spell slots and class abilities are available; previously expended resources remain expended until their normal recovery condition. An increase to a resource's capacity grants the additional capacity, not a refill of spent uses.
- Each participating living hero receives one short rest after a successful lair, unless forfeited. Resolve it at reunion; no extra clock cost. Spend available Hit Dice and recover short-rest resources according to the class rules. A stable hero at 0 hit points takes this rest and may spend Hit Dice, healing from 0, with no extra hit point from the rest (ruling, design review 2026-12-15; see [[Campaign Clock and Progression]]). No repeated discretionary rests in the hall, including while waiting for midnight.
- A long rest is granted between real-world game sessions, not on demand. It costs no mansion clock time; apply 2014 recovery rules (full HP, spent Hit Dice up to half total, minimum one, and appropriate class resources). These are campaign-specific exceptions to normal rest durations. Dead heroes cannot rest.
- Personal Treats, shared Tricks and absorbed Essence powers persist through rests, subject to their original usage limits. Confirmed death still removes personal Treats, absorbed powers and marks.
- Record pending milestone levels for heroes in Alistair's stasis. Apply them upon resurrection before calculating half maximum HP (rounded down, minimum 1); do not restore lost buffs or grant a second award. 

**Approved Devil's Die edge cases:** Follow [[Dungeon Master's Guide]] for validation, commitment, retreat, merged encounters, repeat trap and twist rules, actual solo eligibility and reunion order. Advance the clock once per expedition round.


See [[Campaign Clock and Progression]] for the round-close sequence and midnight transition.

---

## 01 Banshee Phantom Courtyard

Canonical source: [[01 Banshee Phantom Courtyard]].

**VTT checkpoint:** After the expedition rolls, move the committed group to this map and build once. Use the room-specific checks, monster card and initiative for the actions below. Track any counterplay manually or with the Story checklist. Confirm completion before returning the group to the hall.

**Monster:** [[Banshee]] · **Essence:** Essence of Dread

![01 Banshee Phantom Courtyard map](../Lairs/images/01%20Banshee%20Phantom%20Courtyard%20map.jpg)

![[Banshee.webp|320]] ![[Banshee token.png|120]]

### Scene — DM runbook

**DM only.** D20 result 1 leads here. The map is 22 squares across and 22 rows down. Positions below are given as column, row: column 1 is the left edge, row 1 is the top. North is the top of the map. The courtyard floor is columns 3–20, rows 4–20; the arcade walls round it are solid. Place described props only in accessible locations; they need not be printed on the map.

#### 1. Before opening the door (in the entrance hall)

- Lock L from the average hero level. H = ceil(L/2).
- Roll one D4 of Banshees per declared group. Sum matching destinations. All use locked L, without party-size HP reduction.
- Each group rolls one D6 twist on the table in Encounter setup. Identical effects apply once.
- Work out the medium DC: 12 + floor(L/3).
- **Haunted lantern:** drawn on the map: the paper lantern on its iron post at column 8, row 12, at the west edge of the mosaic. There is a way round it: west along columns 5–6, or east of the mosaic along column 16.
- **Banshees:** not drawn on the map: place the rolled Banshee tokens on reachable stone. The first at column 10, row 13 (on the mosaic beside the central statue), then column 13, row 6 (on the pedestal platform), column 16, row 9 (beside the east tree) and column 15, row 7 (open paving east of the pedestal). The robed statues and the toppled figure are scenery, not Banshees.
- **Lost locket (twist only):** it lies under the haunted lantern at column 8, row 12. No token until it is found.

For merged encounters exceeding four Banshees, distribute the remaining tokens on distinct reachable paving near the mosaic, pedestal and trees. Avoid occupied squares, solid monuments and hero arrival squares; retain every rolled creature at full individual HP. Statues remain scenery.

> *Portal transition:* The Devil's Die settles on one. A woman's carved face opens its eyes, and a distant sob escapes its stone mouth. Cold air spills from the doorway, carrying a sorrowful melody.

Alistair may offer earned hints under the existing trust rules: “Not every sound in that courtyard comes from the dead” (lantern); “Stone may shelter you from sight, but not necessarily from sorrow” (do not promise cover against Wail); “Listen carefully before approaching the lantern” (trap); or “The dead often cling to objects they once cherished” (lost locket twist only). Do not grant additional hints beyond the existing allowance.

#### 2. Reveal the map / Read aloud

Show the map. Put the heroes just inside the south opening, on columns 10–12, rows 19–20. The opening is the gap in the south wall between two stone gateposts (columns 10–13, rows 21–22). It has no physical gate or lock. Both openings are nevertheless supernaturally sealed against departure until the Banshees are cleared (step 6).

> *Read aloud:* The courtyard lies under a motionless Halloween moon. A paper lantern swings without wind, and a tiny voice hums a tune from a forgotten doorstep. The sound becomes a woman's sob. Silver mist gathers into figures.
>
> *Turn it down:* Wind carries a distant song through the courtyard.

> *Optional expanded arrival:* Crumbling stone arches surround an abandoned courtyard. Pale mist curls around leafless trees, broken gravestones and a fallen statue. At its centre, a stone woman bows her head over an intricate mosaic. A lantern swings beside her without wind. Somewhere among the monuments, a woman begins to weep. The sound grows closer.
>
> *Turn it down:* Moonlight illuminates the monuments and a distant voice sings softly.

Allow a brief opportunity to observe, speak or choose a route before hostilities begin, unless the heroes provoke combat. No free movement turn or immunity is granted.

Point out what the heroes see. The moon hangs in the north arch, and the forgotten doorstep is the steps below it.

| Place | Columns, rows | What to say |
|---|---|---|
| South opening and gateposts | opening columns 10–13, rows 21–22; posts at column 9 and column 14, rows 20–22 | Where the heroes stand, just north of it. A low broken wall runs east from the east post (columns 15–17, row 20). A carved jack-o'-lantern sits at column 8, row 20. |
| Paper lantern | column 8, row 12, on its post | It swings without wind beside the mosaic. |
| Funeral urn | columns 6–7, rows 9–10, on its stand | A lidded stone urn. Mention it like any other feature: it matters (step 6), but do not single it out. |
| Central mosaic and statue | mosaic columns 9–15, rows 9–15; statue columns 11–12, rows 11–13 | A carved square panel with a robed statue in the middle. The mist gathers here. |
| North stepped pedestal | steps and platform columns 10–13, rows 5–8; plinth columns 11–12, rows 5–6 | Broad steps rise on three sides to a platform and a square plinth. |
| North arch and its steps | arch columns 10–13, rows 1–2; steps columns 10–13, rows 3–4 | A wide open arch in the north wall with the moon in it: the forgotten doorstep. A pale glow lies on the steps. |
| North statues | column 8, rows 2–4 and column 15, rows 2–4 | Robed statues either side of the arch. |
| Four leafless trees | trunks at column 5, row 6; column 19, row 6; column 18, row 9; column 5, row 17 | Bare white branches overhead. All four stand in round stone beds. |
| West monument row | columns 3–4, rows 7–15 | A leaning tomb marker (rows 7–9), a long low wall (rows 10–13), a tilted pedestal (rows 14–15). |
| East statue | columns 17–20, rows 12–14 | A toppled figure on a round base. |
| Fallen slabs and cracked paving | slabs at columns 15–16, rows 16–17; columns 18–19, rows 18–19; columns 3–4, rows 18–20 | Tilted grave slabs. A broken column stump at column 14, rows 17–18. |

Light: the whole courtyard is dim, like moonlight on white stone.

Ask the heroes what they do.

#### 3. Exploration and roleplay

- **Cover:** trees and monuments can provide cover. The statues, the plinth, the tree trunks, the tomb marker and the gateposts block movement and sight. The low west wall, the tilted pedestal, the gatepost wall, the slabs, the column stump and the urn (columns 6–7, rows 9–10) are low. Branches are overhead and do not block the ground.
- **Cracked paving and fallen slabs:** movement obstacles only where marked, with no automatic damage. If you want marked ground, use the long crack at columns 15–16, rows 10–13 and the rubble beside the column stump at column 13, rows 17–18.
- **Wailing spirits:** atmospheric whispers, not additional combatants.
- **Lost locket (twist only):** when the twist applies, a hero who searches the lantern at column 8, row 12 makes a medium Investigation check. Success reveals a locket tucked beneath it. On a failure it is not found. Do not disclose whose memory it represents before the appropriate campaign clue.

##### Optional investigations

Describe visible features freely. Roll only for uncertain additional discoveries. Easy DC = 10 + floor(L/4); medium DC = 12 + floor(L/3). Failure yields no extra information, not damage or a progression block. These checks do not replace the lantern trap, urn release or twist checks, and cannot reveal later ordered clues.

| Feature | Optional check | Discovery |
|---|---|---|
| Haunted lantern | Intelligence (Arcana), medium | Recognize a psychic disturbance radiating from it. |
| Central statue | Intelligence (Religion), easy | Recognize imagery of mourning. |
| Mosaic | Intelligence (Investigation), easy | Interpret the design as remembrance. |
| Funeral urn | Wisdom (Perception), medium | Hear a faint sob within; this does not release it. |
| Grave markers | Intelligence (Investigation), easy | Find worn memorial inscriptions without identifying former guests early. |
| Fallen statue | Intelligence (Investigation), easy | Notice damage from long ago. |
| North pedestal | Intelligence (Religion), easy | Recognize a ceremonial platform. |
| Moonlit arch | Intelligence (Arcana), medium | Infer its supernatural connection to the mansion. |
| Leafless trees | Wisdom (Perception), easy | Identify useful cover and open routes. |
| Cracked paving | Wisdom (Perception), easy | Identify routes around marked obstacles. |
| Jack-o'-lantern | No check | Its expression seems to change when unobserved; atmosphere only. |

##### Speak with the grieving spirits

The Banshees remain hostile, but may respond briefly before combat or during ordinary conversation. They speak Common and Elvish. Use these responses without exposing later campaign secrets:

| Hero action | Banshee response |
|---|---|
| Calls out | “Why have you come here?” |
| Asks about her grief | “Everything I loved has been taken.” |
| Offers sympathy or comfort | Her expression softens briefly, then her hostility returns. |
| Threatens her | “You will know my sorrow.” |
| Asks how to escape | “No one leaves. Not even the dead.” |
| Asks about the urn | She turns toward it and recoils. |
| Returns the lost locket | Apply the existing twist effect only when active. |

Conversation alone grants no extra mechanical benefit, reward or escape. Every Banshee must still be defeated.

#### 4. Whispering lantern (medium trap)

The haunted lantern is at column 8, row 12.

1. The first time a hero crosses within 5 ft. of it (any square from column 7 to column 9, row 11 to row 13), that hero makes a medium Wisdom save (12 + floor(L/3)).
2. On a failure the hero takes H d8 psychic damage. On a success, half.
3. One trigger per hero.
4. A hero may try to quiet the lantern with a medium Religion or Investigation check. On a success the lantern is quiet. On a failure it is still active.

The heroes may also go round it.

##### Telegraph and adjudicate

> *Read aloud:* The flame turns pale violet. A whisper escapes the lantern in a voice you almost recognize. As you approach, it grows louder.

Show the danger before the hero commits to crossing its existing trigger area. The west and east bypasses remain available. A medium Arcana check may identify the danger but does not quiet the lantern. Religion or Investigation quiets it using the existing check; resolve any triggered saving throw under the existing procedure. Apply spells such as Silence according to their normal rules; silence does not automatically prevent this psychic damage. If a hero attempts to destroy the lantern, adjudicate the object interaction without assuming ordinary damage automatically dispels the enchantment. Do not introduce extra damage or a mandatory disabling puzzle.

#### 5. Combat

Roll initiative when hostilities begin. The Banshees stand where you placed them in step 1.

- Use the rolled Banshees and their level-gated [[Banshee]] profile.
- Wail unlocks at L3, and at most one Banshee uses Wail per round.
- The heroes may quiet the lantern, find the locket when applicable, or fight directly.
- **Grief storm twist only:** cold wind. Ranged attacks have disadvantage in the courtyard.
- **Her lost locket twist only:** returning the locket to one Banshee costs an action. That Banshee cannot take actions until the end of its next turn.
- **The wail comes early twist only:** one Banshee uses Wail in round 1 if L3+; at L1–2 one uses Horrifying Visage instead. Respect the shared Wail limit.

##### Banshee tactics

Use only abilities unlocked at L in [[Banshee]]. At L1–2 use Spectral Touch, Detect Life, Incorporeal Movement and Horrifying Visage; at L3+ consider Wail against clustered living heroes, respecting range, daily use and the one-Wail-per-round encounter cap. At higher levels apply only the profile's unlocked defenses, pursuit, aura and scream. Special actions replace the Attack action; no bonus attacks are granted.

- Against clustered heroes, threaten them with Visage or an available Wail. Against separated heroes, use flight to approach from different directions.
- Move through solid objects as difficult terrain using Incorporeal Movement; never end a turn inside solid matter. Detect Life does not reveal exact positions through total cover.
- Use statues and monuments for applicable cover against attacks. Do not assume cover blocks all supernatural abilities; follow each ability's targeting rules.
- Threaten heroes approaching the urn or retreating from the lantern with existing movement and attacks. At low HP, describe desperation without changing statistics.
- Optional medium Intelligence (Religion) check: identify the campaign Banshee's existing radiant, force and thunder vulnerabilities and resistance to nonmagical weapon damage. Failure does not prevent discovering defenses through ordinary combat feedback.

##### Twist presentation

- **1–2, Grief storm:** Cold winds carry fragments of mournful voices. Ranged attacks have disadvantage as written; melee attacks and saving-throw spells are options, subject to normal rules. Apply ordinary advantage/disadvantage rules.
- **3–4, Her lost locket:** A spirit looks toward the haunted lantern and whispers of something lost. A successful existing search reveals a locket containing a faded, unidentifiable portrait. Do not reveal its identity before the appropriate campaign clue. Returning it takes an action and prevents one Banshee from taking actions until the end of its next turn, as written. The locket is not an ordered clue or additional reward.
- **5–6, The wail comes early:** The sobbing stops and a spirit draws a supernatural breath. Telegraph the danger without granting free movement or changing initiative. Resolve the existing round-one Wail (L3+) or Horrifying Visage (L1–2), within the profile's targeting and use limits.

#### 6. Defeat and Essence of Dread

The Essence is trapped in the funeral urn on its stand at columns 6–7, rows 9–10. Inside is a tear of cold silver light.

- **Release:** a hero next to the urn spends an action, lifts the lid and quiets the wail with a medium Religion or Investigation check. On a failure the wail holds the lid shut; they can try again.
- Heroes can do this at any time during the visit, before, during or after the fight.
- Nobody leaves until all the Banshees are cleared: a hero who goes out through the north arch or the south opening earlier is returned to the nearest open square just inside it (columns 10–13, row 3 at the arch; columns 10–13, row 21 at the south opening). The DM can lift the seal.
- **Won when:** Every rolled monster and active hostile summon is defeated, destroyed, permanently banished or otherwise removed according to its profile, with all applicable return abilities resolved. Temporary control, tactical retreat and releasing the Essence do not count as victory. If you lift the seal and the group leaves before that, the group has failed: no Essence, no candy roll and no short rest.

Award one Essence of Dread per successful committed group roll. Resolve containment at reunion (see [[Essence]]). Preserve the original absorbed power.

##### Discover the silver tear

When the urn is investigated, describe trembling stone, a faint sob and a thread of silver light beneath the lid.

> *On successful release:* The sobbing fades as the lid opens. A single tear of silver light hangs above the urn, carrying the echo of a woman's final cry. Even without touching it, you feel its fear reaching toward you. This is the Essence of Dread.

The release check may be attempted before, during or after combat; failure leaves the lid shut and another attempt is allowed. Releasing the Essence early is not encounter completion and grants no unearned reward. After all Banshees are defeated, award the existing one Essence per successful committed group roll, not per monster. Resolve the fixed DC 15 Wisdom containment save or voluntary absorption at reunion according to [[Essence]].

#### 7. Clue and return

- **Clue:** reveal the next ordered clue only at a new highest unique bottled milestone. It rests on the north pedestal plinth (columns 11–12, rows 5–6), reached from the platform at column 10 or column 13, row 6.
- **Exit:** the lanterns go dark; the passage to the entrance hall reappears through the north arch (columns 10–13, on the line between rows 2 and 3). The arch is open, but it stays sealed until every Banshee falls (step 6).

Return to [[00 Start]].

> *On defeating the final Banshee:* The last spirit dissolves into ribbons of silver mist. For the first time, the courtyard falls silent. The haunted lantern fades and moonlight falls across the central statue. Beyond the north arch, the familiar entrance hall begins to take shape.

The reward follows the cleared lair; releasing the urn's Essence is not a separate condition (ruling, design review 2026-12-15). Reveal the next ordered clue at its earned milestone without requiring an additional check. If the milestone is confirmed only at reunion, deliver the clue then under the existing missed-clue procedure; do not disclose it prematurely.

> *Alistair on return:* “The sorrow of the dead is a terrible thing to carry, honored guests. Consider carefully whether its power is worth embracing.”

Resolve the established reunion sequence, including Essence decisions, earned candy, advancement, eligible rests and the single expedition clock advance once every committed group is resolved.

#### 8. Repeat and simultaneous rolls

- **Matching rolls:** sum matching destinations. Each group rolls one D6 twist; identical effects apply once. A second group may enter by the north arch and its steps.
- **Repeat visits:** roll fresh D4 quantities. If the prior twist effect repeats, advance to the next distinct effect, wrapping to the first. Familiar-trap checks have advantage. No extra attacks or elite minions.
- **Repeat-only hard trap — cracked lantern:** add a telegraphed hard trap. Not drawn on the map: place a second, cracked lantern token on the stone block at column 18, row 4. When touched it releases a shriek: Wisdom save DC 14 + floor(L/2), H d10 psychic, half on a success.
- Follow [[Dungeon Master's Guide]] for reunion, death, rewards and clock.

##### Repeat-visit presentation

> *Read aloud:* The same statues stand beneath the motionless moon, but fresh-looking cracks scar the stone. A second lantern stands near the northern wall. The weeping begins again, and this time the voice seems to recognize you.

The repeat-only cracked lantern is a separate prop at the existing column 18, row 4 location. Describe its fractured frame, leaking pale light and faint shriek before anyone touches it. It can be avoided; use the existing hard Wisdom save and damage only when triggered. Fresh-looking cracks are atmospheric unless already marked as obstacles. Retain fresh quantities, distinct twist substitution, familiar-trap advantage and the existing repeat rules.

### Map — tactical staging

**Encounter identity:** Navigate the monuments and quiet the haunted lantern.

North is the top of the map. Place props and monsters on reachable grid squares; solid terrain blocks movement, and cover applies when it obstructs an attack. Printed scenery is not an extra combatant. These staging notes use the existing scaling, traps, twists, repeat rules, clue milestones and Essence awards, not additional mandatory checks or damage.

| Visible feature | DM staging and interaction |
|---|---|
| South opening (columns 10–13, rows 21–22) and north arch with steps (columns 10–13, rows 1–4) | Entry at the south; the north arch is the alternate entry and the return. |
| Central mosaic (columns 9–15, rows 9–15) and statue (columns 11–12, rows 11–13) | Banshee staging; haunted lantern on its post at the west edge of the mosaic at column 8, row 12, leaving a bypass. |
| North stepped pedestal (columns 10–13, rows 5–8) and statues | The plinth (columns 11–12, rows 5–6) holds the earned clue. Lost locket twist only: the locket is under the one haunted lantern by the mosaic. |
| Leafless trees (in round beds) | Trees and monuments can provide cover. |
| Cracked paving and fallen slabs | Movement obstacles only where marked (columns 15–16, rows 10–13; column 13, rows 17–18), no automatic damage. |
| Funeral urn on its stand (columns 6–7, rows 9–10) | Low; holds the Essence (step 6). |

**Run at the table:** Distribute rolled Banshees near accessible statue squares. Quiet the lantern, find the locket when applicable, or fight directly. Apply the shared Wail cap and the selected twist. Silver tear in the funeral urn (columns 6–7, rows 9–10), released at any time; return through the north arch.

Heights: the north stepped pedestal (columns 9–13, rows 5–7) is a 5 ft dais, reached by a short climb. Its raised edge may obstruct ground-level sight and provide directional cover. The steps under the north arch (columns 10–13, rows 3–4) rise 5 ft to the sealed arch.

### Encounter setup

Build with [[Banshee]] and [[Dynamic Monster Profiles]]. D4 quantity per declared group; sum matching destinations. All use locked L, without party-size HP reduction. Each group rolls one D6 twist; identical effects apply once.

- **Lair twist (roll 1d6):**

| d6 | Twist |
|---|---|
| 1–2 | **Grief storm:** cold wind. Ranged attacks have disadvantage in the courtyard. |
| 3–4 | **Her lost locket:** if a hero finds it (Investigation, medium DC) and returns it, one Banshee hesitates as specified above. |
| 5–6 | **The wail comes early:** one Banshee uses Wail in round 1 if L3+; at L1–2 one uses Horrifying Visage instead. Respect shared Wail limit. |

Size: 22 x 22 squares
Essence: columns 6–7, rows 9–10
Windows: 0

### Tokens on this page

| Token | Represents | Layer | GM notes |
|---|---|---|---|
| Lantern | The haunted lantern | objects | Column 8, row 12. |
| Locket | Lost locket | objects | Lost locket twist only: under the haunted lantern, column 8, row 12. Place it only when a hero finds it. |
| Cracked lantern | Repeat-visit trap | objects | Repeat visits only: column 18, row 4. |

---

## 02 Vampire Lair

Canonical source: [[02 Vampire Lair]].

**VTT checkpoint:** After the expedition rolls, move the committed group to this map and build once. Use the room-specific checks, monster card and initiative for the actions below. Track any counterplay manually or with the Story checklist. Confirm completion before returning the group to the hall.

**Monster:** [[Vampire]] · **Essence:** Essence of Corruption

![02 Vampire Lair map](../Lairs/images/02%20Vampire%20Lair%20map.webp)

### Scene — DM runbook

**DM only.** D20 result 2 leads here. Use [[Story & Rules/Storyline|Storyline]], [[Campaign Rules]], [[Lair Scaling]] and a fresh note from [[Lair Run]]. The room labels below are placements on the map. Positions are written column, row: the map is 34 squares across and 34 rows down, column 1 is the left edge, row 1 is the top, north is the top.

![[Vampire.webp|320]] ![[Vampire token.png|120]]

#### 1. Before opening the door (in the entrance hall)

- Have the heroes declare team/split, group membership and rollers to Alistair **before** rolling the Devil's Die. All split rolls happen together. Ten-round cap: stop new expeditions at five unique bottled types or ten completed expedition rounds. No swapping or rerolls.
- Record clock, Essence count, trust, group plan and whether this is a repeat or simultaneous matching roll.
- Polite/requesting advice: trust +1 and give an honest hint after the roll. Clever plan: advantage on initiative. Rude/threatening: trust −1 and roll the twist twice, choosing the worse. Attempt to change plan after rolling: trust −1 and no short rest after this lair. If undecided for one real-time minute, Alistair rolls for the whole party.
- If the actual encounter begins solo after matching groups merge, send Shadeclaw; the hero may choose one of the three aids in [[Shadeclaw]]. Remind the party of the strongest-hero rule when they first suggest splitting.
- Lock L from the average hero level in the campaign, H = ceil(L/2). Roll one d4 Vampires per independently declared group, adding quantities for matching destinations. Each Vampire uses its full scaled profile, without a party-size HP adjustment. Calculate medium trap DC. Roll the twist before revealing the room. Use the encounter setup below and log results.

> *Read aloud:* The bone die stops on two. The carved vampire face opens its eyes, and a waltz drifts through the opening door. The stone beneath your feet seems to slide forward. The door draws you inside, and a cold seal settles over the doorway behind you.
>
> *Turn it down:* The carved face glows crimson, and distant music welcomes you through the door.

**Alistair's optional earned hint:** "The musicians are rather particular about their sheet music. I wonder what would happen if someone interrupted their performance." Do not give the hint automatically to rude groups.

> *Optional expanded portal transition:* The carved vampire face smiles, revealing elongated fangs. Violins sound beyond the doorway. The scent of roses and candle wax reaches the hall. Alistair adjusts his gloves. “An invitation to dinner, it seems. Exercise caution regarding what is being served.”

Additional earned hints, within the existing trust allowance: “Some secrets are best discovered after the lights go out” (hidden doors); “The lady of the house is particularly fond of her possessions” (personal chambers); “Not every invitation should be accepted” (hostile hospitality; Charm only at L3+). These supplement the existing sheet-music hint, not the number of hints earned.

#### 2. Reveal the map and introduce the hostess

Use the 34 × 34 map. Place the entering group in the south passage, columns 16–18, rows 30–31. The south doorway behind them (columns 16–18, at the end of row 32) stays open, but nobody can leave through it until every Vampire has fallen. Suggested staging (north = top of image):

| Map area | Columns, rows | DM placement / purpose |
|---|---|---|
| South central passage | columns 16–18, rows 26–32 | Entry; place the entering group here. A pale tiled aisle between two stone walls. |
| Central dining hall | columns 12–22, rows 13–25 | Banquet table (columns 16–18, rows 14–21), goblets, first sight of thralled guests. The goblets and guests are not drawn: describe them. Two lit candelabra stand on the table; place a candlestick token on it at column 17, row 17. |
| Hall steps | columns 16–18, rows 11–12 | Three squares wide, between two square pillars. The only way from the dining hall into the ballroom. |
| Round ballroom | columns 12–22, rows 2–11 | Blood Waltz dance floor; use its circular motif (columns 14–20, rows 3–10) as the trap boundary. A lane one or two squares wide runs round the ring inside the walls. |
| Throne | column 13, row 7 | Not drawn on the map: place a token here, against the ballroom's west wall, the side nearest the coffin chamber. |
| Quartet and sheet music | columns 20–21, row 10 | Not drawn on the map: place tokens here, inside the ballroom and outside the ring. Heroes reach them from the hall steps without crossing the dance floor. |
| North-west coffin chamber | columns 2–8, rows 2–10 | Vampire's resting place and letter-lined clue coffin (the big carved coffin at columns 5–7, rows 4–9; DM: it matters, step 6; do not single it out). No visible way in: see the hidden doors in step 3. |
| Urn corridor beside it | columns 9–11, rows 2–10 | A tiled hall with three dark urns. No visible way in. |
| Slab chamber east of the ballroom | columns 23–26, rows 2–10 | One long ribbed slab fills it. No visible way in. |
| Far north-east chamber | columns 27–32, rows 2–10 | A canopied casket (columns 29–30, rows 6–9); suitable coffin/Vampire staging. Steps at columns 29–30, row 11 lead down to the east gallery. |
| West side rooms | parlour columns 3–11, rows 11–14; rug room columns 3–11, rows 15–20; long-table room columns 3–11, rows 21–25 | Exploration. Each opens onto the dining hall: the parlour at rows 13–14, the rug room at row 18, the long-table room at rows 22–23. A narrow service strip (column 2, rows 11–25) runs behind them and opens into the rug room at rows 17–18. |
| East side rooms | wardrobe closet columns 23–25, rows 11–16; nook columns 23–25, rows 17–20; gallery columns 26–31, rows 11–20; lounge columns 23–31, rows 21–25 | Exploration. The nook opens onto the dining hall at rows 18–19 and onto the gallery at row 18. The lounge opens onto the dining hall at rows 22–23. The closet has no visible way in: see the hidden doors in step 3. A narrow strip (column 32, rows 11–25) runs behind the gallery and lounge and opens into the gallery at rows 17–18. |
| South corner rooms | south-west columns 2–8, rows 26–32; south-east columns 25–32, rows 27–32 | Star-carved floors. No visible way in. |
| South antechambers | south-west columns 9–15, rows 26–32; south-east columns 19–24, rows 26–32 | Behind iron rails along the south of the dining hall. A rail gate opens at columns 13–14 and at columns 20–21, between rows 25 and 26. |
| Other outer doors | north stair columns 16–18, row 2; west door column 2, rows 17–18; east door column 32, rows 17–18 | Closed, not locked. The story does not use them, except as another way in for a matching split roll. |
| South passage | columns 16–18, row 32 | Stained-glass return portal appears when every Vampire has fallen. |

Keep access routes consistent with the visible walls and openings. The throne, musicians, goblet and portal can be represented by tokens or described; do not assume they are printed on the map. Reveal rooms as explored. The dining hall is lit only by the two candelabra on the banquet table; the side rooms, the antechambers and the ballroom have wall candles, and the parlour and lounge have fires. Away from them the room is dark: heroes without darkvision need their own light.

> *Read aloud:* A long banquet table waits beneath flickering candles. The silver has tarnished, and dark liquid fills the goblets. Beyond the hall, a circular chamber echoes with a waltz. Dancers in rotted silk turn in slow circles, their throats opened like red smiles, their feet barely touching the floor. A string quartet plays with bows made of finger bones. A pale, elegant woman raises a goblet from her throne near the adjoining coffin chamber. "More guests. And so warm."
>
> *Turn it down:* Pale dancers in old-fashioned gowns turn in slow circles, eyes glassy as if hypnotized. An elegant hostess raises her goblet in greeting.

Ask the heroes what they do. Do not force them to cross the dance floor or start combat immediately.

> *Optional expanded arrival:* You step into a magnificent banquet hall illuminated by flickering candles. Silver goblets surround a long table decorated with crimson fabric and roses. The scent of iron lingers beneath their fragrance. Beyond the banquet, music echoes from a circular ballroom. A pale woman watches from the shadows. “Welcome, my honored guests. You have arrived just in time.”

Let heroes inspect the banquet, converse, explore or respond to the invitation before hostilities begin. Do not grant a free combat turn or require them to accept hospitality.

#### 3. Exploration and roleplay

- Banquet: the goblets contain blood; the guests ignore the heroes until approached or the music is disrupted. No automatic damage for inspecting them.
- Quartet: the dancers move to the same rhythm even when obstructed. A hero observing the music can discover its connection to the dance; use the medium DC if a check is needed.
- Coffin chamber (columns 2–8, rows 2–10): contains the resting coffin and the clue location. The coffin also holds the Essence (step 6). The clue itself follows campaign progression, not the door number.
- Windows: describe shuttered or dark openings; only grant the damaging sunlight shaft if the Dawn Draught twist applies or a hero supplies a legitimate source of sunlight. No window is drawn on the map.
- Hidden doors: six chambers have no visible way in: the coffin chamber, the urn corridor beside it, the east closet, the slab chamber east of the ballroom behind it, and the two south corner rooms. Each has a secret door that shows only in darkness: while any light reaches it, players see plain wall. None is locked. The table below this list says where each one is.
  - The riddle: scratched into the banquet table, beneath a candlestick: *"Bright flame keeps my secrets. Only in darkness can you see the path."* The table is at columns 16–18, rows 14–21; put the candlestick at column 17, row 17. A hero who looks under the candlestick or studies the table finds it; use the easy DC if a check is needed.
  - The answer: when the heroes put out the candles near a hidden door and cover or douse their own lights, a pale outline of a doorway glows on the wall. The map shows the door by itself to a hero who can see that spot (darkvision is not light). It can be opened while it glows. The candles nearest the urn corridor, east closet and south-east corner room doors light those doorways, so put them out first; the other three doorways are already dark.
  - Light again: if any light returns before the door is opened, the outline fades and the wall is plain once more. A door that has been opened stays an ordinary door.
  - Fair play: darkness does not start combat or deal damage by itself. If the table is stuck, give one gentle nudge: the hostess glances at a candle and smiles, or a draught snuffs one candle and a faint line shows on the wall behind it.

**Where the six hidden doors are:**

| Hidden door | Where it is | Reached from | Nearest candle |
|---|---|---|---|
| Urn corridor | south wall of the corridor, columns 10–11, between rows 10 and 11 | the west parlour | column 10, row 12 (lights it) |
| Coffin chamber | east wall of the chamber, between columns 8 and 9, rows 7–8 | the urn corridor, so this is the second door on the way to the coffin | none: already dark |
| East closet | south wall of the closet, columns 24–25, between rows 16 and 17 | the east nook | column 25, row 17 (lights it) |
| Slab chamber east of the ballroom | south wall of the chamber, columns 25–26, between rows 10 and 11 | the east closet, so this is the second door on the way in | none: already dark |
| South-west corner room | east wall of the room, between columns 8 and 9, rows 31–32 | the south-west antechamber | none: already dark |
| South-east corner room | west wall of the room, between columns 24 and 25, rows 28–29 | the south-east antechamber | column 24, row 29 (lights it) |

**Vampire dialogue (use only as appropriate):**

- Greeting: "Come, honored guests. Surely you have time for one dance."
- Asked about the house: "The house provides music, company and refreshments. What more could a guest desire?"
- Asked about the master: "Even the walls have ears. I would not speak that name so freely."
- Asked for the Essence: "You would take my favorite possession? How terribly impolite."
- Feeding Time deal: "A dance, perhaps, before we discuss business?" She may negotiate or stall, but the Essence is awarded only when the encounter is resolved; no additional mandatory bargain mechanic.
- Threatened: "Very well. Let us see how gracefully you dance."

Avoid revealing Mara, the origin of the monsters or Alistair's binding ahead of the appropriate clue.

##### Hostess and social interaction

| Hero action | Hostess response |
|---|---|
| Accepts the invitation | “How delightful. Please, make yourselves comfortable.” |
| Asks what is served | “Something exceptionally fresh.” |
| Asks to dance | “I would be disappointed if you refused.” |
| Asks about coffins | “My private chambers are not intended for guests.” |
| Asks about hidden doors | “Curiosity can be such a dangerous habit.” |
| Requests the Essence | “Surely you would not rob your gracious hostess.” |
| Refuses hospitality | “Such dreadful manners.” |
| Destroys the music | “You have ruined my beautiful evening!” |
| Threatens her | “Then let us dispense with the pleasantries.” |

Optional checks use easy DC 10 + floor(L/4) and medium DC 12 + floor(L/3). Wisdom (Insight), medium: recognize hostility beneath her manners. Charisma (Persuasion), medium: encourage further conversation. Charisma (Deception), medium: conceal immediate intentions. Intelligence (Religion), medium: identify applicable weaknesses in the campaign Vampire profile. Wisdom (Perception), easy: notice the dancers repeating identical movements. Failed checks reveal no extra information or fail to persuade/deceive; do not impose automatic damage or additional traps. Successful social checks cannot force surrender, grant free combat turns, or bypass victory. Ordinary manipulation is not supernatural Charm; that action unlocks at L3 and is not unrestricted mind control.

##### Explore the banquet and individual rooms

Give obvious details freely and allow actions in any order as access permits. Optional checks provide extra atmosphere or useful route information, never later ordered campaign clues. Failure gives no extra discovery; required access mechanics remain unchanged.

| Area | Interaction and discovery |
|---|---|
| Central banquet | Inspect goblets (blood), abandoned place settings, unnaturally preserved roses or the candlestick covering the existing riddle. Guests give fragmented, repetitive replies. Chairs and table provide applicable cover; moving furnishings or extinguishing candles follows ordinary adjudication. No automatic poison or damage for touching objects. |
| West parlour — waiting guests | Books, fireplace, sofa and chairs. Medium Intelligence (Investigation) detects an unnatural draught near the urn-corridor wall; the door itself is still concealed in light. |
| West rug room — abandoned reception | Easy Intelligence (Investigation) notices traces of repeated activity around the crimson rug. Furniture provides applicable cover. No extra rug trap. |
| West dining room — forgotten feast | Inspect place settings to discover signs of an abruptly abandoned meal. No new reward. |
| East sitting nook — private conversation | Observe the hostess, talk or move between banquet and gallery. No special rest benefit. |
| East portrait gallery — faces of the past | Medium Intelligence (Investigation) finds unsettling similarities between painted subjects. Do not identify former guests or reveal later clues. |
| East lounge — drawing room | Examine books, fireplace, furnishings or adjoining passages; use applicable cover. No additional puzzle. |
| West and east antechambers | Open existing rail gates, examine decorated floors and search walls for the established darkness-only doors. |

##### Hidden chambers and darkness puzzle guidance

Retain the six existing secret doors, their locations and lighting conditions above. Heroes can extinguish candles, cover lanterns, move light sources, use appropriate spells or coordinate with heroes who have darkvision (which emits no light). A concealed door appears only when its location receives no light and can be perceived under the existing rules. Once opened it remains an ordinary door. The riddle is discoverable guidance, not a separate mandatory prerequisite if players deduce the solution independently. When stuck, use the existing gentle nudge, such as the hostess glancing at a candle, a draught exposing an outline, or nearby flames flickering; no new automatic effect.

| Hidden area | Gameplay |
|---|---|
| Urn corridor | Examine three funerary urns and search the dark wall for the second door to the main coffin. No additional trap or treasure. |
| Main coffin chamber | Resting coffin, Essence, earned clue and existing repeat Coffin Grasp. |
| East wardrobe | Inspect preserved robes (easy Intelligence (Investigation)) and find the existing route to the slab chamber. |
| Ribbed slab chamber | Secondary designated resting place when assigned before combat. |
| West star chamber | Easy Intelligence (Arcana or Religion) recognizes ritual symbolism in the star-shaped floor. |
| East star chamber | Easy Intelligence (Arcana or Religion) recognizes complementary ritual imagery. |

The star chambers are optional discoveries, not another required puzzle. Neither grants extra powers, summons, damage or Essence. The northwest Essence remains behind its two existing hidden doors.

#### 4. Blood Waltz (medium trap)

The dance floor is the ring at columns 14–20, rows 3–10. The first time a hero crosses the circular dance floor while the music is active, resolve the existing Dexterity (Performance or Acrobatics) check against medium DC (12 + floor(L/3)). On success, the hero passes safely. On failure, a dancer bites for H d8 necrotic and pulls the hero 10 ft toward the throne (stop at solid obstacles). Apply again if a hero leaves and deliberately crosses anew; do not charge a check for every square.

The quartet's sheet music (column 21, row 10) has AC 10 and 5 HP. Destroying it ends the trap and frees the enthralled ballroom dancers. They collapse into dust and whisper thanks. Award the existing +1 Tricks-or-Treats roll (record the bonus separately; suggested recipient is the hero who freed them). Dancers and bats are atmospheric features, not additional automatically generated combatants.

> *Read aloud:* The last note shivers through the room. The dancers stop, their faces briefly clear, and one whispers, "Thank you." They collapse into dust. The hostess rises. "You have ruined my ball."
>
> *Turn it down:* The dancers bow, fade like candle smoke, and the hostess angrily sets down her goblet.

##### Play the Blood Waltz

Telegraph the dancers' synchronized movements and the quartet's supernatural rhythm. Heroes may dance across with the existing Dexterity (Performance) check, evade with Dexterity (Acrobatics), bypass the ring, investigate the music, or destroy its sheet music (AC 10, 5 HP) from the reachable outside lane. Respect the existing crossing and recrossing trigger, damage and pull; do not roll for every square. Adjudicate attacks on individual dancers and magical interference under ordinary rules without adding combatants or automatically disabling the trap. The sheet-music reward is earned once per visit when it is destroyed and the dancers freed; record the single bonus opportunity separately, with the existing suggested recipient. No repeat reward for destroying the same music again.

#### 5. Combat

Roll initiative when hostilities begin (apply any earned advantage). Place the D4 quantity of Vampires on the map, each using the level-gated [[Vampire]] profile. Good squares: the throne (column 13, row 7); the head of the banquet table (column 17, row 13); the east nook (column 24, row 19). At least one must be in plain sight.

- Use movement, Bite and unlocked Charm (L3+) to isolate a target; respect the scaled attack count and repeat-save conditions.
- Radiant damage or holy water suppresses her Regeneration as described in her monster entry. Regeneration unlocks at L5 (L HP per turn), increases to 2L at L19, independently of party size.
- Misty Escape unlocks at L14. If a Vampire reaches 0 HP and can turn to mist, resolve its retreat and designated resting coffin before the lair counts as cleared. Lower-level Vampires are defeated at 0 HP. Designate resting places before combat.
- Use the selected twist below. For Dawn Draught, mark the sunlight square/area before combat (no window is drawn: choose a square on an outer wall, for example column 22, row 6 in the ballroom); describe the beam and apply its H d6 radiant push effect.
- Roleplay beat: she becomes furious if her gown is stained during combat.

> *Read aloud:* The hostess bares her fangs. Wings beat in the darkness, and the candles flicker. "If you refuse to be my guests, then you shall become my feast!"
>
> *Turn it down:* Her smile vanishes as shadows gather and wings rustle overhead.

**DM scaling:** Use the level-gated Vampire profile. Bite healing is capped at L HP per turn cycle; maximum HP reduction cannot lower maximum HP below 1. Do not generate extra combatants except the unlocked, limited Children of the Night ability. Legendary Movement grants no extra attacks.

##### Tactical guidance and weaknesses

For quantities exceeding the three suggested combat positions, including merged groups, place remaining rolled Vampires on distinct accessible paving near the banquet, ballroom and adjoining passages. Keep hero arrival squares and solid furnishings clear; retain full individual HP and at least one initially visible Vampire. Conceal only the already rolled creatures permitted by the selected twist.

Use the level-gated profile, not the historical fixed CR. At L1–2 use normal attacks, grapples and eligible Bite targets (Spider Climb from L2). At L3+ use Charm within its actual range and save conditions; it is not direct mind control. At L5+ use regeneration and unlocked multiattack; apply nonmagical weapon resistance only from L6. At higher levels use only unlocked forms, enhanced Bite, Misty Escape, summons and legendary traits, respecting their action costs and limits.

- Approach clustered heroes along the sides of the banquet table; isolate separated heroes using ordinary movement, grapples and eligible Bite attacks.
- Exploit the active Blood Waltz through legitimate positioning and movement; no extra forced-movement ability is granted.
- Use pillars and furniture for applicable cover; exploit existing darkvision when heroes extinguish lights. Intercept heroes approaching coffins. Reposition away from radiant damage or sunlight when feasible.
- Knowledge checks can reveal the profile's actual weaknesses: sunlight at turn start H d10 radiant and disadvantage on attacks and ability checks while exposed; running water at turn end H d10 acid; radiant damage or holy water suppresses unlocked regeneration at its next start; an incapacitated Vampire in its resting place can be paralyzed by a wooden stake in its heart until removal; invitation restriction applies to residences as written. Do not add garlic, mirrors, ordinary fire or generic symbols as automatic weaknesses.

##### Twist presentation

- **1–2, Feeding Time:** “You are fortunate. I have already dined.” One rolled Vampire begins with L temporary HP and offers a deal. Allow negotiation, deception or questions without bypassing encounter victory or introducing a compulsory bargain.
- **3–4, The Coffins Are Open:** A lid creaks in the darkness. Designate the occupied coffins before combat, telegraph their presence with scratching or movement, and reveal up to two already rolled Vampires one per round in the first two rounds while leaving at least one initially present. No extra monsters.
- **5–6, Dawn Draught:** Mark the supernatural sunlight beam before combat. Players may exploit it through legitimate forced movement; Vampires try to avoid it. Apply H d6 radiant when a creature is pushed into it, separately from the Vampire profile's H d10 radiant start-of-turn sunlight damage. Do not apply damage per square traversed without the applicable trigger. The original artwork has no window; the beam is the existing described/marked twist effect, not a new physical opening.

##### Resting places and Misty Escape

Before combat at relevant levels, assign each Vampire a reachable resting place: the northwest carved coffin, northeast canopied coffin, or ribbed slab as appropriate. If more are required, designate accessible resting-place props before combat; do not invent extra enemies or change map walls. At L1–13, 0 HP defeats the Vampire. At L14+, follow the profile's Misty Escape rules for reaching 0 HP outside its resting place; sunlight or running water prevents escape as specified. Track its retreat, two-hour limit, return to its designated coffin and one-hour recovery at 0 HP under the existing profile. These creature durations are not additional expedition rounds. A stake paralyzes an eligible incapacitated Vampire in its resting place; it does not automatically destroy it. Resolve actual destruction under applicable damage and recovery rules before counting the encounter cleared; do not award Essence merely for paralysis or an unresolved escaping Vampire.

#### 6. Defeat and Essence of Corruption

The Essence is trapped in the big carved coffin in the north-west coffin chamber (columns 5–7, rows 4–9). Inside is a goblet filling with a dark liquid that moves against the tilt of the cup.

- **Release:** a hero beside the coffin spends an action and lifts the coffin lid. If it resists, ask for an easy Athletics check (10 + floor(L/4)); on a failure the lid stays shut and they can try again.
- Heroes can do this at any time during the visit, before, during or after the fight. The coffin chamber lies behind two hidden doors (step 3).
- Nobody leaves until all the Vampires are cleared, including any applicable Misty Escape: a hero who goes through an exit door earlier is returned to the nearest open square just inside it (columns 16–18, row 32 for the south door; column 2, rows 17–18 for the west door; column 32, rows 17–18 for the east door; columns 16–18, row 3 for the north stair). The DM can lift the seal.
- **Won when:** Every rolled monster and active hostile summon is defeated, destroyed, permanently banished or otherwise removed according to its profile, with all applicable return abilities resolved. Temporary control, tactical retreat and releasing the Essence do not count as victory. From L14, a Vampire's Misty Escape and its resting place must be resolved. If you lift the seal and the group leaves before that, the group has failed: no Essence, no candy roll and no short rest.

When the last Vampire falls:

> *Read aloud:* The hostess falls silent. Her fingers loosen around her goblet, and her body dissolves into ash. Somewhere in the dark, a coffin lid creaks.
>
> *Turn it down:* The hostess fades into shadow, and a coffin lid creaks somewhere nearby.

Award one Essence of Corruption per successful committed group roll. Resolve containment at reunion (see [[Essence]]).

Ask who takes the Essence. The collector may voluntarily absorb it without a roll or attempt a DC 15 Wisdom save: success = bottled; failure = absorbed. Follow [[Essence]] for duplicate handling. See [[Essence]]: resistance to necrotic damage and unnaturally pale skin with visible dark veins. Record the recipient, mark, cumulative corruption stage, and bottled/absorbed state. Retain the absorbed ability through rests and the final fight; a filled vial can instead suppress the matching Umbraeth power when smashed as an action. Umbraeth gains the corresponding power only if this type is one of the five unique bottled summoning Essences. Consumed and duplicate Essences do not advance progress or empower him. A hero cannot absorb the same type twice.

##### Discover the crimson goblet

The heroes can discover the darkness riddle or deduce the solution, reveal the west parlour door, enter the urn corridor, reveal its second door and reach the carved coffin. Spend the existing action beside the coffin to lift its lid; if it resists, resolve the existing easy Athletics check, allowing another attempt on failure.

> *On release:* The heavy lid slowly opens. Inside, an ornate silver goblet fills with dark crimson liquid that rises against gravity as though reaching toward your hand. A chill passes through you. This is the Essence of Corruption.

Release may happen before, during or after combat. It is not victory by itself. Ensure every Vampire, including applicable Misty Escape, is resolved before a successful reward; releasing the Essence is not a separate condition (ruling, design review 2026-12-15). Award one Essence per successful committed group roll, not per Vampire. Resolve containment at reunion under the existing DC 15 Wisdom save or voluntary absorption procedure; preserve necrotic resistance, pale skin and dark veins, and all existing corruption and duplicate rules.

#### 7. Clue and return

Give the next clue in [[Story & Rules/Storyline|Storyline]] only when a new unique bottled type advances progress, not by numbered door or raw clear count. The letter-lined coffin (columns 5–7, rows 4–9) is the default clue location. It lies behind two hidden doors: if the heroes have not found the way in, deliver the earned clue at reunion instead. For clue four use the dying words "Trick or treat..." and the dated candy bag; do not use those words on earlier clears. For clue five use the note in the hall clock as specified in the storyline. Ensure the appropriate clue can be found without a mandatory successful check blocking campaign progress.

The return doorway appears at the south end of the passage, columns 16–18, row 32. It stays sealed until every Vampire falls (step 6).

> *Read aloud:* A stained-glass doorway appears at the end of the passage. Beyond it waits the entrance hall. Behind you a single violin note sounds. One of the fallen dancers turns her head and smiles.
>
> *Turn it down:* A faint waltz echoes once more as the return doorway opens.

Return to [[00 Start]]. Award one Essence per cleared roll and one level to every hero only per new unique bottled type (maximum five), one optional Tricks-or-Treats D4 → D20 sequence per participating hero (plus earned trap bonus); retain and stack previous effects, and a short rest unless forfeited. Long rests only between game nights. Record trust/clue/rewards in the Lair Run note. Advance the clock 30 minutes per completed expedition round, regardless of outcome and use the matching hall escalation from [[Story & Rules/Storyline|Storyline]]. At five unique bottled types and after all committed groups return, prepare for midnight; if ten rounds resolve without five types, use the permanent failure ending.

##### End the ball

> *Optional completion narration:* The hostess's goblet falls to the stone floor. The music fades, and shadows withdraw into the walls. At the end of the southern passage, a stained-glass doorway begins to glow. The ball has finally ended.

> *Alistair on return:* “Corruption rarely announces itself as such, honored guests. More often, it arrives dressed as something desirable.”

Deliver only the earned ordered clue, with the existing reunion fallback and special fourth/fifth clue rules. Reconcile Essence, candy (including any earned sheet-music bonus), advancement, resurrection and eligible rests under the authoritative reunion procedure; close the shared expedition round once.

#### 8. Repeat and simultaneous rolls

- **Repeat visit:** Vampires return scarred and remember the heroes. Recalculate L at the next expedition. Roll fresh D4 quantities; no automatic elite minions or extra attacks. Reroll twist; if the same effect repeats, advance to the next distinct effect, wrapping to the first. Old Blood Waltz remains, grant advantage on its check; add a hard trap.
- **Suggested repeat-only hard trap — Coffin Grasp:** as a hero opens the resting coffin, spectral hands reach out; Dexterity save vs hard DC (14 + floor(L/2)), H d10 necrotic on failure, half on success. Telegraphed by scratching inside the coffin. No extra condition.
- **Matching split rolls:** groups enter from different accessible sides (the south passage; the west door at column 2, rows 17–18; the east door at column 32, rows 17–18; the north stair at columns 16–18, row 2) and fight the combined D4 Vampire quantities. Each group rolls its own twist; apply identical effects once. No extra attack or group-size HP modifier. Award one Essence per roll. Clues and levels advance only per new unique bottled type; the clock advances 30 minutes per completed expedition round after all groups return.
- **Different split rolls:** alternate groups every 15–20 minutes, ending on a cliffhanger. Reunite in the hall when the groups finish.

##### Repeat-visit presentation

> *Read aloud:* The familiar waltz echoes through the halls. The candles burn lower, and the banquet appears untouched. “You have returned,” says a familiar voice. “I do hope your manners have improved.”

Let the Vampires remember earlier actions, including disrupted music or discovered passages. Players retain knowledge of the riddle and door locations; if doors are concealed again, the existing darkness condition still applies. Do not require them to rediscover known information. Telegraph the existing suggested Coffin Grasp with scratching beneath the lid before opening it; if triggered, use the existing hard Dexterity save, H d10 necrotic on failure and half on success, no additional condition. Retain fresh D4 quantities, newly locked expedition scaling, familiar Blood Waltz advantage and distinct twist substitution.

### Map — tactical staging

**Encounter identity:** Interrupt the ball, then corner the Vampire.

North is the top of the map. Place props and monsters on reachable grid squares; solid terrain blocks movement, and cover applies when it obstructs an attack. Printed scenery is not an extra combatant. These staging notes use the existing scaling, traps, twists, repeat rules, clue milestones and Essence awards, not additional mandatory checks or damage.

| Visible feature | DM staging and interaction |
|---|---|
| Central banquet table and chairs (columns 16–18, rows 14–21) | Half cover when they obstruct an attack; goblets and guests are placed props. |
| Round ballroom (columns 12–22, rows 2–11) | Blood Waltz boundary (the ring, columns 14–20, rows 3–10); the ballroom has no side-room opening, so place quartet and sheet music inside it at columns 20–21, row 10, reachable from the hall steps. |
| North-west carved coffin (columns 5–7, rows 4–9) | Designated resting coffin, clue and repeat Coffin Grasp. The coffin also holds the Essence (step 6). The ribbed slab (columns 24–25, rows 3–9) and the canopied casket (columns 29–30, rows 6–9) can stage additional coffins. |
| Side chambers and columns | Use visible passages and walls; do not treat patterned side rooms as extra dance floor. Six chambers open only by their hidden doors; see step 3. |
| Southern aisle (columns 16–18, rows 26–32) | Entry and post-victory portal. |

**Run at the table:** Stage the rolled Vampires near the ballroom and banquet; at least one is initially accessible. Players can investigate the quartet, disrupt sheet music, approach the coffin or fight directly. Dawn Draught beam is a marked prop zone only when selected. Essence goblet in the north-west coffin (columns 5–7, rows 4–9), released at any time; clue at designated coffin only when earned; the south passage returns once every Vampire falls.

Heights: the round ballroom floor is 5 ft above the hall, reached by the hall steps (columns 16–18, rows 11–12); the Blood Waltz floor is on it. The raised edge may obstruct ground-level sight and provide directional cover.

### Encounter setup

Build it with [[Vampire]] and [[Dynamic Monster Profiles]].

- **Monster quantity:** one D4 per declared group, sum matching destinations; all Vampires use locked L.
- **Atmosphere:** bloated bats and thralled dancers remain narrative features; no automatic minion rolls.
- **Lair twist (roll 1d6):**

| d6 | Twist |
|---|---|
| 1–2 | **Feeding time:** one Vampire has just fed. It begins with L temporary HP and offers a deal first. |
| 3–4 | **The coffins are open:** up to two already rolled Vampires begin concealed in coffins and emerge one per round for the first two rounds; at least one Vampire is initially present. No additional monsters. |
| 5–6 | **Dawn draught:** a crack in the wall lets in a sliver of moonlight-turned-sunlight. Any creature pushed into it takes H d6 radiant. |

Size: 34 x 34 squares
Essence: columns 5–7, rows 4–9, behind a hidden door
Windows: 0
Terrain: Blood Waltz, column 18, row 7, hazard

### Tokens on this page

| Token | Represents | Layer | GM notes |
|---|---|---|---|
| Throne | The hostess's throne | objects | Column 13, row 7. |
| Quartet | Quartet and sheet music | objects | Columns 20–21, row 10. Sheet music AC 10, 5 HP. |
| Candlestick | Banquet candle over the riddle | objects | Column 17, row 17. |

Use [[Dungeon Master's Guide]] for death, recall and resurrection; a failed expedition grants no unearned Essence and the shared round still advances once.

### Character advancement and recovery

- Starting characters are levels 1–4. Each newly achieved highest unique bottled Essence milestone (1–5) grants every hero one level, up to five increases. Consumed Essences, duplicates and replacement bottles for previously achieved milestones do not grant levels.
- Apply advancement only after all simultaneous groups resolve and reunite. Follow 2014 class advancement for maximum HP, Hit Dice, proficiency, features and spellcasting. For a living hero, increase current HP by the increase in maximum HP (not a full heal); this does not revive a dead hero. Newly gained spell slots and class abilities are available; previously expended resources remain expended until their normal recovery condition. An increase to a resource's capacity grants the additional capacity, not a refill of spent uses.
- Each participating living hero receives one short rest after a successful lair, unless forfeited. Resolve it at reunion; no extra clock cost. Spend available Hit Dice and recover short-rest resources according to the class rules. A stable hero at 0 hit points takes this rest and may spend Hit Dice, healing from 0, with no extra hit point from the rest (ruling, design review 2026-12-15; see [[Campaign Clock and Progression]]). No repeated discretionary rests in the hall, including while waiting for midnight.
- A long rest is granted between real-world game sessions, not on demand. It costs no mansion clock time; apply 2014 recovery rules (full HP, spent Hit Dice up to half total, minimum one, and appropriate class resources). These are campaign-specific exceptions to normal rest durations. Dead heroes cannot rest.
- Personal Treats, shared Tricks and absorbed Essence powers persist through rests, subject to their original usage limits. Confirmed death still removes personal Treats, absorbed powers and marks.
- Record pending milestone levels for heroes in Alistair's stasis. Apply them upon resurrection before calculating half maximum HP (rounded down, minimum 1); do not restore lost buffs or grant a second award. 

**Approved Devil's Die edge cases:** Follow [[Dungeon Master's Guide]] for validation, commitment, retreat, merged encounters, repeat trap and twist rules (Vampire-specific quantity and level progression override legacy boss/minion modifiers), actual solo eligibility and reunion order. Advance the clock once per expedition round.

---

## 03 Werewolf Hunting Grounds

Canonical source: [[03 Werewolf Hunting Grounds]].

**VTT checkpoint:** After the expedition rolls, move the committed group to this map and build once. Use the room-specific checks, monster card and initiative for the actions below. Track any counterplay manually or with the Story checklist. Confirm completion before returning the group to the hall.

**Monster:** [[Werewolf]] · **Essence:** Essence of Frenzy

![03 Werewolf Hunting Grounds map](../Lairs/images/03%20Werewolf%20Hunting%20Grounds%20map.webp)

![[Werewolf.webp|320]] ![[Werewolf token.png|120]]

### Scene — DM runbook

**DM only.** D20 result 3 leads here. Use [[Werewolf]] and [[Dynamic Monster Profiles]] (L = average hero level locked for this expedition; H = ceil(L/2)). Use [[Story & Rules/Storyline|Storyline]], [[Lair Scaling]] and a fresh note from [[Lair Run]].

**Reading the map.** Positions are written column, row. The map is 23 squares across and 23 rows down: column 1 is the left edge, row 1 is the top, north is the top. To check your count: the lodge floor is columns 8–10, rows 6–8, and the blue barrel sits on the line between columns 8 and 9 in row 10. The ground the heroes can use is the clearing inside the trees, roughly columns 2–21, rows 2–20.

#### 1. Before opening the door (in the entrance hall)

- Do: take the group plan and the rollers before the Devil's Die is rolled. Lock L and work out H.
- Do: roll one D4 of [[Werewolf]] per independently declared group; add quantities for matching destinations. All Werewolves use the locked L with no group-size HP discount.
- Do: roll the D6 twist in the encounter setup below before you reveal the room. Work out the easy, medium and hard DCs from [[Lair Scaling]].
- Do: pick the bear-trap squares now and keep them hidden (see step 4).

> *Optional portal transition:* The Devil's Die settles on three. The carved wolf's jaws open and a growl echoes through the hall. Cold air carries the scent of damp earth, pine and iron. A distant howl is answered by another. Alistair warns, “In these woods, you may discover that you are not the hunters.”

Earned hints, within the existing trust allowance: “Predators prefer prey that wanders alone” (teamwork); “The hunters who came before you left more than footprints” (bear traps); “A strong position may be worth more than a strong sword” (lodge); “Silver and flame have discouraged such creatures before” (existing weaknesses). No additional hint allowance.

#### Read aloud

Read this as the door opens.

> *Read aloud:* The door opens onto a forest that cannot possibly fit inside a house, under a moon so big it fills half the sky. The trees are hung with things: torn cloaks, a child's mitten, ribs picked clean and tied up with string like wind chimes. They clatter in the breeze. Somewhere close, something is breathing in your direction. Then a howl, right behind you.
>
> *Turn it down:* "...the trees are hung with torn cloaks and old lanterns that clatter in the wind."

Picture check: the map shows a moonlit night, but nothing hangs in the drawn trees. Tell the players that the cloaks, bones and lanterns are in the branches; the room setup keeps the light dim. If you want the old lanterns on the table, they are not drawn on the map: place a token at column 9, row 10 (lodge steps) and one at column 21, row 16 (on the big south-east crate).

#### 2. Reveal the map and place the heroes

- Do: show the map. Place the heroes on and beside the south dirt path, columns 13–15, rows 19–20.
- Say: there is no door behind them, only the path running south into the trees (columns 13–14, rows 17–21). That path is the way back. Neither path has a physical door or lock, but both are supernaturally sealed against departure until every Werewolf is defeated (step 6).
- The clearing, so you can answer questions:

| Place | Columns, rows | What it is |
|---|---|---|
| Central clearing | columns 4–20, rows 5–20 | Short grass, twigs and small bones. Open ground. The middle (columns 11–18, rows 11–17) has no cover. |
| South path | columns 13–14, rows 17–21 | Hero entry and return. It leaves the clearing through the trees at the bottom edge. |
| Short east spur | columns 14–19, row 17 | A dirt branch off the south path, to the stores. |
| North-east path | column 17, rows 1–9, bending east along row 9 to column 21 | Dirt track from the north edge, through the trees, to the east tree line. The alternate approach. |
| Hunting lodge | columns 8–10, rows 6–8 | A small roofless plank hut, three squares each way, raised a step. Plank walls on its north and west sides block sight and movement. |
| Lodge steps | column 9, rows 9–10 | Plank steps down to the grass. One square wide: a chokepoint. |
| Lodge east deck | columns 11–12, rows 7–8 | A plank deck: the second way up. |
| Yard west of the lodge | columns 5–7, rows 7–10 | Tree stump (column 5, row 7), tilted crate (column 7, row 7), plank pallet (columns 5–6, rows 8–9), broken box (column 6, row 10). Low cover. |
| Blue barrel | columns 8–9, row 10 | Low cover; a loose object. |
| Wrecked cart | columns 7–9, rows 13–15 | Smashed timber in a red patch. Low obstacle. |
| Big red patch | columns 14–16, rows 10–12 | Smaller patches at column 17, row 10 and column 16, row 5. Open ground. |
| Dark furry heap | column 12, rows 12–13 | Scenery. Not a Werewolf. |
| South-east stores | columns 15–21, rows 14–19 | Fallen barrel (columns 18–19, rows 14–15), big X-braced crate (columns 20–21, rows 16–17; DM: it matters, step 6; do not single it out), crate (column 19, rows 18–19), wicker basket (column 15, row 18). Cover. |
| West crate | column 3, row 13 | One crate at the tree line. |
| Tall grass band | rows 3–5 north, columns 2–4 west, columns 19–21 east, rows 19–20 south | Long dark grass and ferns inside the tree ring. |
| Tree ring | around the edge | Solid trunks block movement and sight. The only ways through are the two paths: the south path at the bottom edge and the north-east track at the top edge. The Werewolves slip out from between the trunks at the tree line. |

- Do: place the D4 Werewolves at distinct reachable tree-line squares. Good squares: column 12, row 4 (north grass behind the lodge); column 21, row 9 (where the east path meets the trees); column 3, row 12 (west tree line by the crate); column 6, row 19 (south-west grass). Keep them hidden until they act.
- Players may: look around, talk, or choose a Hunt action (step 4).

> *Optional expanded arrival:* You emerge beneath a pale moon into a clearing ringed by enormous trees. An abandoned hunting lodge stands ahead. Broken crates, barrels and a shattered cart litter the grass. Dark stains mark the ground. A branch snaps somewhere beyond the trees. Then everything becomes silent. You are being watched.
>
> *Turn it down:* A quiet clearing lies ahead, and something rustles among the trees.

Give heroes an opportunity to observe and choose a strategy under the Hunt procedure. For merged encounters exceeding four Werewolves, place additional rolled creatures on distinct reachable tree-line squares, clear of solid trunks and arrival squares. Keep the actual rolled quantities, full HP and hidden starting positions; do not add creatures to fill directions.

#### 3. Exploration and the lodge

- Do: describe the red patches and broken timber. They telegraph which way the hunters went and where bear traps lie. They deal no damage. Debris is scenery.
- **Hunting lodge (clue spot):** a hunting lodge in the clearing, with a trophy wall. On the map it is the small roofless hut at columns 8–10, rows 6–8. No trophies are painted: describe them on the inside of the north wall, columns 9–10, row 6. The clue hangs among the "trophies".
- Players may: climb the steps (column 9, rows 9–10) or the east deck (columns 11–12, rows 7–8) and hold the lodge. No door is drawn and none is needed.
- Players may: use the blue barrel, the crates or the east fallen barrel for cover, or use a loose object as the distraction or lure in step 5.
- **Lost child's mitten (twist 3–4 only):** not drawn on the map: place a token at column 3, row 12, in the tall grass by the west crate. A hero who finds it (Perception, easy DC) can use it to lure one Werewolf into a trap once.

##### Tracking and environmental investigation

Describe visible features freely; optional checks reveal extra information only. Easy DC = 10 + floor(L/4); medium DC = 12 + floor(L/3); hard DC = 14 + floor(L/2). Failure yields no extra discovery or automatic damage; the actual trap and Hunt triggers still apply. These discoveries cannot bypass ordered campaign clues.

| Feature | Optional check | Discovery |
|---|---|---|
| Dirt paths | Wisdom (Survival), easy | Recent tracks leading into the clearing. |
| Bloodstained grass | Wisdom (Survival), medium | General direction of a previous attack. |
| Wrecked cart | Intelligence (Investigation), easy | Signs of powerful claws in the timber. |
| Tree line | Wisdom (Perception), medium | Direction of stalking sounds or likely ambush positions; not automatic detection of every creature. |
| Hunting lodge | Intelligence (Investigation), easy | Its two approaches and useful defensive positions. |
| Broken crates | Intelligence (Investigation), easy | Evidence of a former hunting expedition. |
| Dark furry heap | Intelligence (Nature), medium | Animal remains, not a combatant. Describe it as scenery. |
| Tall grass | Existing hard Wisdom (Perception) trap search | Detect an actual hidden bear trap at the searched location; no duplicate detection check. |
| Southeast stores | Wisdom (Perception), medium | Unusual warmth near the X-braced crate. |
| Werewolf evidence | Intelligence (Nature), medium | Recall applicable weaknesses from the campaign profile. |

##### Hold the lodge

> *Read aloud:* Claw marks overlap old hunting trophies on the wooden wall. Broken antlers hang above discarded equipment. It is difficult to tell whether this place belonged to hunters or eventually became a place where the hunted were collected.

The narrow south steps offer a chokepoint; the east deck remains a second approach. Heroes can guard either, position ranged allies with applicable cover, inspect the trophy wall or search the supply yard. Move and retreat normally, including opportunity attacks where applicable. North and west lodge walls obstruct sight and movement; do not add automatic AC bonuses, invulnerability or high-ground advantage. The trophy wall remains the earned clue location and does not expose later revelations early.

##### Use the terrain

Use the blue barrel, crates, fallen barrel and wrecked cart for applicable cover or obstruction. Loose objects may support the existing distraction or lure procedure; the wicker basket and southeast stores suit the existing Set a Trap action. Bloodstains are evidence, not hazards. Tall grass can conceal traps and support hiding where circumstances permit; it is not automatic concealment or restraint. The open clearing offers exposed movement, and the northeast track remains an alternate entry. Do not add exploding barrels, damage from scenery or new automatic terrain conditions.

#### 4. The Hunt and the bear traps (medium tension)

- Do: before initiative, tell the players the rolled Werewolves are stalking them. Each round before the fight, the heroes choose. Suggest at most two pre-combat rounds for pacing.
  - **Move on:** Stealth, medium DC. On a fail one Werewolf rakes one hero, H d8 slashing, and vanishes.
  - **Set a trap:** Survival or Wisdom check, medium DC. On a success one Werewolf starts the fight restrained for 1 round. The wicker basket (column 15, row 18) and the south-east crates are good places to set it.
- **Bear traps:** snapping-jaw bear traps are hidden in the leaves. They are not drawn on the map: mark them in undergrowth, not on every red patch. Suggested hidden squares: column 3, row 6; column 19, row 13; column 12, row 19.
  - Players may: search. Hard DC Perception to spot a trap.
  - Resolve: a hero who steps on an unspotted trap takes H d10 piercing and is stuck. Strength, medium DC, to pull free.

##### Run the pre-combat Hunt

For each Hunt round, have the participating heroes choose an existing action and nominate a lead hero to make its check. Apply ordinary assistance when appropriate. Moving toward the lodge or another position uses Move On (Dexterity (Stealth), medium); preparing an ambush uses Set a Trap (Wisdom (Survival) or Wisdom, medium). Keep the existing failure damage and successful restraint outcome; do not multiply either by party size. Tracking, listening, inspecting cover and speaking to a creature are optional narrative or investigation actions, not additional mandatory Hunt rolls or free combat turns. Begin initiative when the Hunt ends or an attack begins; retain the suggestion of at most two pre-combat rounds.

##### Telegraph and resolve bear traps

> Disturbed leaves hide a broken chain disappearing into the soil. Something heavy appears to have been concealed here.

Give fair warnings without disclosing every trap square. Use the existing hidden locations, hard Perception detection, H d10 piercing trigger and medium Strength escape check. A stuck hero cannot move out of the trap square until freed; do not automatically impose the full restrained condition or ongoing bleeding. A discovered trap can be avoided. Adjudicate legitimate remote triggering, disarming (an appropriate check if uncertain), and helping a trapped companion under ordinary rules. Use the existing Hunt or mitten procedure when luring a Werewolf; no new automatic monster damage or additional trap reward.

#### 5. Combat

- Do: roll initiative when the Hunt ends or a hero attacks.
- The fight: the rolled **Werewolves**, each using its level-gated profile. Nonmagical nonsilvered weapon resistance unlocks at L6; silver and magical weapons bypass it, and silver or fire suppress regeneration.
- Rule of tension: once per encounter, the first surviving Werewolf to drop below half HP may retreat into accessible trees using its movement and return from a new accessible direction 1 round later; it remains part of the encounter. Use the tree-line gaps listed in step 2: it leaves by one and returns by another.
- Fun beat: a thrown stick may distract one Werewolf (Wisdom save DC 10).
- Wolves remain narrative features, not automatic combat minions. Printed remains are scenery.
- Cover: tree trunks give cover when they stand between attacker and target. No extra terrain penalty.
- Twists: apply the rolled twist from the encounter setup. For "The hunt is on", use tree-line squares on all four sides.

##### Speak with the hunters

Werewolves understand and speak Common in human or hybrid form; in wolf form use growls, posture and movement, not speech.

| Hero action | Response |
|---|---|
| Calls into the forest | “We can smell your fear.” |
| Asks about former hunters | “They believed these woods belonged to them.” |
| Offers a bargain | “Why should a hunter bargain with its prey?” |
| Threatens the pack | “Run, then. Make this interesting.” |
| Asks about the crate | “What lies within these woods belongs to us.” |
| Displays silver | The creature becomes visibly cautious. |
| Attempts to calm it | It studies the hero before resuming hostility. |

Optional medium checks: Wisdom (Insight) recognizes intimidation or isolation tactics; Charisma (Intimidation) prompts a reaction; Charisma (Deception) conceals an immediate intention; Wisdom (Animal Handling) interprets wolf-like posture without controlling the creature. Failure provides no additional insight or fails to influence the creature. Dialogue does not grant free combat turns, automatic control, surrender, or a noncombat victory.

##### Level-dependent predator tactics

Use [[Werewolf]] and only abilities unlocked at L. At L1 use the available form's attacks, keen hearing and smell, and ordinary movement; changing form costs the existing action. Human form uses spear and dialogue; hybrid uses Bite and Claws; wolf uses faster movement and Bite, not speech. Use Predator's Pursuit only from L2, Pack Tactics from L3 and regeneration/multiattack from L5. At L6+ apply the profile's nonmagical nonsilvered weapon resistance; at higher levels use only unlocked Howl, Pounce, Cursed Bite, Moon Frenzy, Relentless Hunter, Alpha Howl and legendary abilities within their stated costs and limits.

Approach exposed heroes from different reachable directions, target separated heroes and threaten both lodge approaches. Use hearing and smell according to the profile rather than automatic detection. Apply Pack Tactics only when its ally condition is met. Avoid visible silver, fire and discovered traps when practical; choose alternate routes rather than ignoring solid obstacles. Silvered and magical weapons bypass unlocked nonmagical resistance; silver and fire suppress regeneration, and contact with silver prevents it. Neither silver nor fire automatically deals double damage. Ordinary weapons are not resisted at L1–5. Cursed Bite unlocks at L10, causes the existing temporary lycanthropic fever (disadvantage on Wisdom checks) with its existing save and removal conditions, and does not permanently transform heroes.

##### The predator retreats

> The wounded creature snarls and slips toward the undergrowth. Branches shake, then fall still. A moment later a low growl comes from another direction.

Once per encounter, the first surviving Werewolf to drop below half HP may use its movement to retreat by an accessible tree-line gap and return from another reachable direction one round later. Respect ordinary movement restrictions and applicable opportunity attacks. It remains part of the encounter; no automatic healing, extra attacks or teleportation through solid obstacles. Apply its existing regeneration normally if unlocked. Heroes can reposition or prepare for its return using ordinary combat rules.

##### Twist presentation

- **1–2, Full moon:** Moonlight intensifies and the creatures' silhouettes change. All rolled Werewolves begin in hybrid form and have advantage on their first attack per round as written. Advantage does not stack; Moon Frenzy still unlocks only at L13.
- **3–4, Lost child's mitten:** A scrap of cloth catches the moonlight at the existing west tree-line location. Use the existing easy Perception search. The Werewolf recognizes the scent and becomes visibly agitated. The found mitten can lure one Werewolf into an actual identified trap once, under the existing twist; it does not create a trap, automatically kill a creature, generate Essence or reveal an ordered clue.
- **5–6, The hunt is on:** Howls answer from different directions. Distribute the actual rolled creatures around accessible tree-line positions; if fewer than four exist, do not invent additional creatures to occupy every direction.

#### 6. Defeat and Essence of Frenzy

The **Essence of Frenzy** is trapped in the big X-braced crate in the south-east stores, columns 20–21, rows 16–17. Inside is a hot red ember, like one lodged in a werewolf's heart.

- **Release:** a hero next to the crate spends an action and pries off the braced lid with a medium Strength check. On a failure the lid holds; they can try again.
- Heroes can do this at any time during the visit, before, during or after the fight.
- Nobody leaves until all the Werewolves are cleared: a hero who goes out along a path earlier is returned to the nearest open square just inside it (column 13, row 20 on the south path; column 17, row 4 on the north-east path). The DM can lift the seal.
- **Won when:** Every rolled monster and active hostile summon is defeated, destroyed, permanently banished or otherwise removed according to its profile, with all applicable return abilities resolved. Temporary control, tactical retreat and releasing the Essence do not count as victory. A Werewolf that retreats into the trees returns one round later and must still be cleared. If you lift the seal and the group leaves before that, the group has failed: no Essence, no candy roll and no short rest.

Award one Essence of Frenzy per successful committed group roll, not per monster. Resolve containment/consumption at reunion.

##### Discover the ember

Describe the X-braced crate as unusually warm, with a faint heartbeat-like sound inside. The hero beside it spends the existing action and makes the medium Strength check; failure leaves it closed and permits another attempt.

> *On release:* The lid breaks free. A glowing red ember hangs inside, pulsing like a heart. Your own heartbeat quickens as you approach. This is the Essence of Frenzy.

Release before, during or after combat is permitted but is not victory, and it is not a separate condition for the reward (ruling, design review 2026-12-15). Ensure every Werewolf, including any temporarily retreating creature, is defeated before awarding one Essence per successful committed group roll. Resolve containment at reunion with the existing DC 15 Wisdom save or voluntary absorption. Preserve the once-per-day failed-attack reroll, sharper teeth and nails, existing corruption and duplicate rules. Do not introduce a new daily recharge interpretation.

#### 7. Clue and return

- Clue: reveal the next ordered clue from [[Story & Rules/Storyline|Storyline]] only for a newly achieved highest unique bottled Essence milestone, after all groups reunite. Consumed, duplicate or replacement Essences do not unlock repeated clues. When earned, it hangs among the trophies in the lodge (columns 9–10, row 6).
- Exits: the moon goes out like a candle, and the forest becomes a hallway. The heroes walk out by the south path (columns 13–14, rows 17–21). It stays sealed until every Werewolf falls (step 6). Cliffhanger: the heroes find **claw marks on the inside of the door** they came through.
- Do: return to [[00 Start]] and follow [[Dungeon Master's Guide]] for death, rewards, rest and milestones.

> *On final defeat:* The last creature collapses, its monstrous form receding into a human figure beneath the moon. The forest falls silent. The distant howls cease, and the moon fades as the southern path becomes the familiar entrance hall.

Retain the claw marks on the inside of the mansion door. Deliver the earned trophy-wall clue without an additional mandatory check; if the milestone is confirmed at reunion, use the existing clue delivery procedure.

> *Alistair on return:* “Frenzy is a dangerous gift, honored guests. It may give you strength to overcome your enemies, but strength without restraint has claimed many who came before you.”

Reconcile the established Essence, clues, candy, advancement, resurrection and eligible rests in reunion order, closing the shared expedition round once.

#### 8. Repeat and simultaneous expeditions

- **Matching groups** combine their D4 quantities and enter the same encounter. A second group may arrive by the north-east path (column 17, row 4). Each original group rolls a twist; apply identical effects once.
- **Repeat visits** reroll quantities and use the next distinct twist if the previous effect repeats (wrap to first). Use familiar-trap advantage and the additional hard trap from the DM Guide; bear traps may serve as that extra hazard on repeat visits only if not already counted. No automatic elite minions or extra attacks.
- Award one Essence per successful committed roll, and advance the clock once per completed expedition round after reunion. Follow [[Dungeon Master's Guide]] for death, rewards, rest and milestones; the Werewolf profile supersedes legacy boss/minion scaling for this lair.

##### Repeat-visit presentation and additional hard hazard

> *Read aloud:* The clearing looks familiar, but fresh-looking claw marks scar the lodge. The broken cart seems to have been dragged deeper into the grass. Something catches your scent; a howl sounds almost like recognition.

These details are atmospheric; do not move existing obstacles. Retain fresh quantities, newly locked level, familiar-trap advantage and distinct twist substitution.

**Hunter's Revenge — concealed snare (repeat only).** Use this as the one existing additional hard trap requirement when the ordinary bear traps have already been counted. If a bear trap instead serves as that additional hazard under the existing repeat rule, do not add this snare as well. Place one hidden prop on accessible grass beside the southwest tree line, away from arrival squares and existing traps. Telegraph a taut rope and disturbed leaves. A hero searching its location may detect it with hard Wisdom (Perception), DC 14 + floor(L/2). A creature crossing the marked armed snare triggers a hard Dexterity saving throw against the same DC: H d10 slashing damage on failure, half on success. No additional condition. A discovered snare can be avoided or adjudicated as an ordinary object. It is not printed on the map. Do not add more than one repeat-only hard hazard.

### Map — tactical staging

**Encounter identity:** Track the predator, set an ambush and use the lodge.

North is the top of the map. Place props and monsters on reachable grid squares; solid terrain blocks movement, and cover applies when it obstructs an attack. Printed scenery is not an extra combatant. These staging notes use the existing scaling, traps, twists, repeat rules, clue milestones and Essence awards, not additional mandatory checks or damage.

| Visible feature | DM staging and interaction |
|---|---|
| South dirt path (columns 13–14, rows 17–21), north-east path (column 17, rows 1–9, then east along row 9 to column 21) | Primary and alternate approach on connected ground. |
| Surrounding tree ring | Solid trunks block movement and give cover when they stand between attacker and target. No extra terrain penalty. |
| North-west lodge (columns 8–10, rows 6–8) and steps (column 9, rows 9–10) | Trophy/clue staging; stairs are a chokepoint. |
| Red patches (largest at columns 14–16, rows 10–12) and broken timber (wrecked cart, columns 7–9, rows 13–15) | Telegraph stalking direction and bear traps; debris is scenery. |
| Blue barrel (columns 8–9, row 10), crates and east barrel (columns 18–19, rows 14–15) | Cover where appropriate; loose object can serve as existing distraction or lure. The big X-braced crate (columns 20–21, rows 16–17) holds the Essence (step 6). |
| Stump, pallet, wicker basket and dark furry heap | Scenery and low cover; the basket (column 15, row 18) suits the "set a trap" choice. |

**Run at the table:** Stage D4 Werewolves at distinct reachable tree-line squares. Offer existing Hunt choices before initiative; suggest at most two precombat rounds for pacing. Mark bear traps in undergrowth, not every bloodstain. A retreating Werewolf returns via another reachable tree edge. Printed remains are scenery. Ember in the big X-braced crate (columns 20–21, rows 16–17), released at any time; clue in lodge; south path returns to hall.

Heights: the lodge and its porch (columns 8–12, rows 6–8) stand 5 ft up, reached by the steps (column 9, rows 9–10). The raised edge may obstruct ground-level sight and provide directional cover.

### Encounter setup

Build it with [[Werewolf]] and [[Dynamic Monster Profiles]].

- **Monster quantity:** one D4 per independently declared group; add quantities for matching destinations. All Werewolves use the locked L with no group-size HP discount.
- **Atmosphere:** wolves remain narrative elements; no automatic additional minion rolls.
- **Lair twist (roll 1d6):**

| d6 | Twist |
|---|---|
| 1–2 | **Full moon:** all Werewolves start in hybrid form; each one's first attack per round has advantage. This does not stack with Pack Tactics or unlock Moon Frenzy early. |
| 3–4 | **Lost child's mitten:** a hero who finds it (Perception, easy DC) can use it to lure one Werewolf into a trap once. |
| 5–6 | **The hunt is on:** the rolled Werewolves surround the heroes using accessible map positions; do not add combatants. |

Size: 23 x 23 squares
Essence: columns 20–21, rows 16–17
Windows: 0

### Tokens on this page

| Token | Represents | Layer | GM notes |
|---|---|---|---|
| Bear trap | Hidden bear traps | objects | Hidden. Column 3, row 6; column 19, row 13; column 12, row 19. |
| Mitten | Lost child's mitten | objects | Mitten twist only. Column 3, row 12. |
| Lantern | Old lanterns (optional) | objects | Column 9, row 10 and column 21, row 16. |

---

## 04 Mummy Cursed Tomb

Canonical source: [[04 Mummy Cursed Tomb]].

**VTT checkpoint:** After the expedition rolls, move the committed group to this map and build once. Use the room-specific checks, monster card and initiative for the actions below. Track any counterplay manually or with the Story checklist. Confirm completion before returning the group to the hall.

**Monster:** [[Mummy]] · **Essence:** Essence of Decay

![04 Mummy Cursed Tomb map](../Lairs/images/04%20Mummy%20Cursed%20Tomb%20map.jpg)

![[Mummy.webp|320]] ![[Mummy token.png|120]]

### Scene — DM runbook

D20 result 4 leads here. The map is 16 squares across and 16 rows down. Follow the numbered steps in order with the map in front of you. Squares are written as column and row: column 1 is the left edge, row 1 is the top, and north is the top. The floor in play is columns 2–14, rows 3–14; the thick carved walls fill the rest. Place props in accessible locations; do not assume they are printed on the map. L is the locked average hero level and H = ceil(L/2).

> *Read aloud:* A carved stone door opens upon a tomb lit by dying orange lanterns. Sand drifts over a faded trick-or-treat bag beside a sealed burial relic. Scratching comes from beneath the linen shrouds. A voice whispers, 'All gifts have a price.'
>
> *Turn it down:* Dry dust drifts across ancient stone.

- **1. Before opening the door:** Finish the dice in the entrance hall before you show the map. Follow the round procedure in [[Dungeon Master's Guide]].
  - Roll one D4 of Mummies per declared group and sum matching destinations. Lock L. No individual HP discount.
  - Roll one D6 twist per group on the table under Encounter setup. Identical effects apply once.
  - Place these tokens before the players see the map. None of them is drawn on the map.
    - Sealed burial relic: place a token at column 6, row 9, in the west lane beside the coffin.
    - Faded trick-or-treat bag: place a token with the relic at column 6, row 9.
    - Linen shrouds: describe them over the urns and the coffin; no token is needed.
- **2. Reveal the map:** Show the map and place the heroes at the top of the south stair, columns 8–9, rows 13–14. Read the read-aloud text, or its "Turn it down" line.
  - The carved stone double door is drawn at the foot of the south stair (columns 8–9, row 15). The heroes have just come through it; it stands open behind them and is not locked.
  - A second carved double door, closed and unlocked, is drawn at the top of the north stair (columns 8–9, row 1). Neither door is physically locked, but both remain supernaturally sealed against departure until every Mummy is defeated (step 6).
  - Point out what the heroes see:
    - The open stone coffin in the middle, columns 7–10, rows 5–11. It blocks walking. The wrapped figure painted inside is scenery, not a monster.
    - A west lane (columns 5–6, rows 5–11; one square wide beside the north-west urns at rows 5–6) and a wider east lane (columns 10–12, rows 5–11).
    - Two clusters of big open urns in the north-west (columns 4–6, rows 5–6) and west (columns 3–5, rows 9–11). A lidded urn stands in the south-west (columns 4–5, rows 12–13).
    - Four canopic jars with animal-head lids on a shelf in the north-east (columns 11–14, rows 3–4). (DM: the west jar, column 11, rows 3–4, matters, step 6; do not single it out.) A gold jackal idol on its own plinth at columns 11–12, rows 5–7. A stone bench by the east wall at column 13, rows 7–9. The urns, jars, idol and bench block walking; heroes can see over the idol and the bench.
    - A round gold seal set in the floor at columns 11–12, rows 10–11, and a tall burial vessel in the south-east at columns 12–13, rows 11–13.
    - Six dying lanterns hanging from wall brackets: column 6, row 3; column 4, row 8; column 13, row 7; column 13, row 11; column 6, row 13; column 11, row 13. The coffin, both stairs and the insides of the urns stay dim.
    - Picture-writing on every wall.
  - Ask the heroes what they do. Do not start combat yet.
- **3. Exploration and roleplay:** Describe the scratching and the whisper again, then let the heroes look around. Looking costs nothing and deals no damage.
  - Hieroglyph walls: they telegraph the curse. A hero can read them from a reachable square beside a wall, such as column 2, row 8 (west wall) or column 14, row 8 (east wall, beside the bench). A medium Religion or Investigation check (DC 12 + floor(L/3)) deciphers the protective hieroglyphs and disarms the seal before anyone touches the relic. On a failure the seal remains.
  - **Consecrated altar:** no altar is drawn on the map. The round floor seal at columns 11–12, rows 10–11 stands in for it, and it is the visible protective seal. The consecrated ground is one accessible square beside it: column 11, row 12. Mummies there cannot use Rotting Presence or Mummy Rot. The heroes discover this with a medium Religion check, or by watching the curse fade as a creature enters the square.
  - Relic and bag: the sealed burial relic and the faded bag sit at column 6, row 9. Touching the relic is step 4.
  - Scarabs and servants are atmosphere only. None is drawn on the map and none is a monster.
  - Do not reveal the trapped guest history early.
- **4. Curse of the Pharaoh (medium trap):** When a hero disturbs the sealed burial relic at column 6, row 9, ask that hero for a medium Wisdom save (DC 12 + floor(L/3)).
  - Skip the save if the heroes disarmed the seal in step 3.
  - Failure: H d8 necrotic. Success: half.
  - Trigger once.
- **5. Combat:** Roll initiative when the Mummies rise or the heroes attack. Use the rolled Mummies and the [[Mummy]] profile.
  - Stage the Mummies on separate squares beside the coffin, the urns and the jars. Use column 11, row 9 (east of the coffin), column 6, row 7 (by the north-west urns) and column 14, row 5 (below the north-east jars). Put a fourth at column 6, row 12.
  - Keep a path open around the coffin. The heroes may decipher the seal or fight directly.
  - Scarabs and servants are atmospheric unless the unlocked Tomb Guardians ability is used.
  - Fire is a reliable weakness at every level.
  - A Mummy standing on the consecrated square (column 11, row 12) cannot use Rotting Presence or Mummy Rot.
  - Apply the rolled twist as written in the table under Encounter setup.
    - Sandstorm: everything beyond 15 ft is heavily obscured.
    - The curse awakes: the treasure props on this map are the relic and bag at column 6, row 9. Trigger once.
    - Sealed tomb: the two stair doors slam shut. They are closed, not locked. Count rounds; after 5 rounds creatures moving on the floor are waist-deep and their speed is halved. No automatic damage or further burial.
- **6. Defeat and Essence of Decay:** The Essence is trapped in the west canopic jar of the north-east row, column 11, rows 3–4. Inside is brittle amber dust.
  - **Release:** a hero next to the jar spends an action to break its wax seal with a medium Religion or Investigation check. On a failure the seal holds; they can try again.
  - Heroes can do this at any time during the visit, before, during or after the fight.
  - Nobody leaves until all the Mummies are cleared: a hero who goes through a stair door earlier is returned to the nearest open square just inside it (columns 8–9, row 14 for the south door; columns 8–9, row 3 for the north door). The DM can lift the seal.
  - **Won when:** Every rolled monster and active hostile summon is defeated, destroyed, permanently banished or otherwise removed according to its profile, with all applicable return abilities resolved. Temporary control, tactical retreat and releasing the Essence do not count as victory. From L7, Undead Fortitude must fail, be bypassed (fire and radiant damage bypass it) or be unavailable. If you lift the seal and the group leaves before that, the group has failed: no Essence, no candy roll and no short rest.
  - Award one Essence of Decay per successful committed group roll. Resolve containment at reunion (see [[Essence]]).
- **7. Clue and return:** Give no new clue without a highest unique bottled milestone. When a clue is earned, it appears beside the central coffin, at column 10, row 12.
  - **Exit:** sand settles into the outline of a doorway to the hall. It forms at the north stair, columns 8–9, rows 1–3, in the second drawn double door. It stays sealed until every Mummy falls (step 6).
  - Do not reveal the trapped guest history early.
  - Return to [[00 Start]] and follow [[Dungeon Master's Guide]] for reunion, rewards and clock.
- **8. Repeat and simultaneous rolls:** Use the Repeat visits section at the end of this note for a second visit.
  - Repeat visit: the marked sarcophagus for the sand blast is not drawn as a sarcophagus. Use the painted burial vessel beside the round seal, columns 12–13, rows 11–13, and mark it with a token.
  - Matching rolls: sum the D4 quantities. Each group rolls its own twist and identical effects apply once. A second group may come down the north stair (columns 8–9, rows 1–3), the alternate approach.

### Expanded gameplay guidance by runbook step

Use these optional scenes alongside the numbered procedure above, not as additional compulsory stages. Keep existing map geometry, props, quantities, damage, saves, twist effects and reward rules. L and H retain their existing meanings.

#### Step 1 — Portal transition and earned advice

> *Optional expanded transition:* The Devil's Die settles on four. A carved pharaoh's eyes open, and sand spills from beneath the doorway. Dry air carries the scent of dust, incense and linen. Alistair brushes a few grains from his sleeve. “The inhabitants of this chamber are rather protective of their possessions. I would advise reading before touching.”

Within the existing trust-dependent hint allowance, Alistair may offer one of these hints as appropriate: “The walls may offer more wisdom than the treasures” (hieroglyphs); “Not every burial relic is intended to be disturbed” (standard curse); “Even the dead have reason to fear fire” (existing vulnerability); “Some ground remains sacred, even within this mansion” (consecrated square). No extra hint allowance.

> *Optional expanded arrival, after placing heroes:* You climb a short stone staircase into a burial chamber. Golden symbols cover the walls. Hanging lanterns cast orange light over weathered stone and scattered sand. An enormous open sarcophagus contains a motionless linen-wrapped figure. Burial urns surround the chamber; four decorated jars stand beneath the northern wall, and a golden jackal watches from its pedestal. A whisper travels through the tomb: “All gifts have a price.”
>
> *Turn it down:* Ancient stone, golden symbols and a faint whisper greet you.

The faded trick-or-treat bag is ordinary-looking atmosphere at this stage. Do not reveal its dated contents, significance, or the trapped guest history before the appropriate ordered clue. The painted burial figure is scenery, never an extra Mummy. Allow exploration before hostilities.

#### Step 3 — Investigation and burial artifacts

Describe obvious features freely. Roll only when an uncertain discovery matters. Easy DC = 10 + floor(L/4); medium DC = 12 + floor(L/3); hard DC = 14 + floor(L/2). Failed optional investigations provide no further information, not automatic damage. The actual curse, release and twist triggers still apply.

| Feature | Optional check | Discovery |
|---|---|---|
| Central sarcophagus | Intelligence (History), easy | Recognize an elaborate ceremonial burial. |
| Wall inscriptions | Existing medium Religion or Investigation | Decipher and disarm the protective seal as in step 3; no second mandatory check. |
| Golden jackal idol | Intelligence (Religion), easy | Recognize symbolic guardianship of the dead; nearby markings suggest examining the floor seal. |
| Four canopic jars | Intelligence (Investigation), medium | Notice the unusual preservation of the westernmost jar's wax seal. This does not release the Essence. |
| Northwest open urns | Intelligence (Investigation), easy | Remnants of ceremonial offerings. |
| Western broken urns | Intelligence (History), easy | Old funerary vessels. |
| Southwest lidded urn | Intelligence (Arcana), medium | Traces of ancient ceremonial magic; no additional hazard or magical reward. |
| Round floor seal | Existing medium Religion | Identify the existing consecrated square; observation also works as in step 3. |
| East stone bench | Intelligence (Investigation), easy | A former ceremonial preparation area. |
| Hanging lanterns | Wisdom (Perception), easy | Flames seem to respond to supernatural activity. |
| Sealed burial relic | Intelligence (Arcana), medium | Recognize that disturbing it may release a curse; does not disarm it. |
| Sand-covered floor | Wisdom (Survival), easy | Identify clear routes around existing obstacles. |

**Hieroglyphs of Protection:** Give a fictional campaign inscription, not a historical translation: “Honor the dead. Disturb not their sacred gifts. Let wisdom silence the curse before greed awakens it.” Heroes may examine the picture-writing from any reachable square adjacent to a wall. The existing successful medium Religion or Investigation check deciphers and disarms the standard protective seal; failure leaves it active. Adjudicate spells and creative approaches by their actual capabilities. No additional symbol-matching sequence, mandatory puzzle or automatic magical bypass.

**Central sarcophagus:** Describe gilded scarabs, ceremonial decoration and surprisingly preserved linen. Heroes may examine the remains, decorations and surrounding props; use the existing west and east routes and cover from the low rim when applicable. The sarcophagus remains a solid movement obstacle. The painted figure does not animate or generate an extra combatant. The earned clue remains beside the coffin at its existing location.

**Golden jackal idol:** Describe its watchful expression and pedestal markings. Respectful speech receives atmospheric narration only. Attempts to move it are ordinary object interactions; do not add a curse, summoned guardian or special reward. Its plinth retains existing movement and sight properties.

**Canopic jars:** From west to east describe jackal-headed, falcon-headed, human-headed and another animal-headed lid, using the artwork as reference. Players may compare lids, markings and seals. The other three vessels contain atmospheric burial materials such as dust, linen fragments or dried herbs; no extra magical treasure, trap or monster. The westernmost jar at column 11, rows 3–4 remains the only designated Essence vessel. No prescribed opening order or required preliminary investigation.

**Consecrated ground:** The golden scarab floor design marks the existing protected square immediately beside it (column 11, row 12), not a room-wide safe area. The existing effect applies to a Mummy occupying that square: suppress Rotting Presence (L9+) and Mummy Rot (L10+). It does not grant heroes general immunity, suppress ordinary fists or Dreadful Glare, or grant a new defensive bonus. Heroes may lure or move a Mummy there through legitimate movement or forced-movement abilities.

#### Step 4 — Telegraph the Curse of the Pharaoh

> The symbols on the sealed relic seem to glow. A whisper repeats: “All gifts have a price.”

Examining without disturbing the relic does not activate the standard trap. Players may leave it alone, decipher the inscriptions to disarm it, or disturb it and resolve the existing medium Wisdom save (H d8 necrotic on failure, half on success, one trigger). Apply legitimate magical effects normally. The burial relic is not the Essence; the actual Essence is in the northern jar.

**Keep the two curses separate:** The standard Curse of the Pharaoh uses medium DC 12 + floor(L/3), deals necrotic damage and can be disarmed by the hieroglyph check. The Curse Awakes twist (3–4 only) uses the scaled monster save DC 10 + floor(L/2), triggers on the first hero touching the designated treasure props (relic or bag), and imposes disadvantage on saves against Mummy abilities on failure until the encounter ends or remove curse resolves it. Track each single trigger independently. Disarming the standard seal does not disarm the separate twist. If one action satisfies both active triggers, resolve both separately. Merely looking does not trigger either.

#### Step 5 — Dialogue and combat

Mummies are ancient guardians with intelligence and speech, not mindless Zombies. Use Common or another language known in life.

| Hero action | Guardian response |
|---|---|
| Greets it | “The living do not belong here.” |
| Asks whose tomb it is | “You stand before those who were promised eternity.” |
| Asks about the curse | “The unworthy shall carry the price of their greed.” |
| Offers to return a relic | “What has been disturbed cannot easily be restored.” |
| Requests the Essence | “You seek power that was sealed for a reason.” |
| Displays fire | “Keep that flame from these sacred remains.” |
| Threatens it | “Then let your bones join those beneath this stone.” |
| Asks about the master | “There are powers older than the names you speak.” |

Optional checks: medium Wisdom (Insight) identifies its protective obsession; medium Charisma (Persuasion) encourages conversation about burial customs; easy Intelligence (History) recognizes ceremonial terminology; medium Charisma (Intimidation) provokes a visible response, not the frightened condition (Mummies are immune). Failure yields no extra information or influence. Dialogue cannot force surrender, award Essence, grant free combat turns or bypass victory. Never disclose future ordered clues.

**Combat tactics:** For merged quantities exceeding four, place remaining rolled Mummies on distinct reachable floor squares beside existing burial features, clear of arrivals and solid objects; retain a route around the coffin. Do not add enemies or reduce individual HP. Use narrow approaches to limit accessible melee positions, guard the jars, engage separated heroes by ordinary movement, and reposition away from fire when possible. Use applicable cover. Multiple Mummies may defend different approaches; avoid the consecrated square when tactically reasonable. At low HP describe desperation without new abilities. The base speed remains 20 ft.; heroes may exploit it. Do not grant movement through solid objects.

Use only level-unlocked abilities from [[Mummy]]. At L1 use Rotting Fist and the existing undead traits; L2 splits fist damage without additional dice; L3 unlocks Dreadful Glare; L5 unlocks multiattack and necrotic immunity; L6 unlocks nonmagical weapon resistance; L7 unlocks Undead Fortitude. At higher levels use only the unlocked presence, rot, glare, sands, guardian and legendary traits, respecting their targeting, action costs, saves and encounter-wide limits. Fire deals double damage at every level; fire and radiant bypass unlocked Undead Fortitude. Poison immunity and frightened immunity apply from L1; paralysis immunity begins at L10. Mummy Rot at L10 temporarily prevents healing on a failed Constitution save under its existing duration; L19 adds the specified nonstacking temporary maximum-HP reduction. No permanent disease, automatic death or permanent HP loss is introduced. Scarabs and servants remain atmospheric except for the explicitly unlocked, limited Tomb Guardians ability.

**Twist presentation:**

- **1–2, Sandstorm:** Sand swirls from the ceiling. Preserve heavy obscuration beyond 15 ft.; use ordinary targeting and visibility rules. Players may use nearby allies, sound, remembered positions or legitimate abilities to navigate. No automatic damage or blanket blinded condition.
- **3–4, The Curse Awakes:** Symbols flare when a designated treasure is touched. Resolve the distinct single-trigger twist save as described in step 4 guidance above; retain the existing duration and remove curse interaction.
- **5–6, Sealed Tomb:** The stair doors slam shut but remain physically unlocked. Track combat rounds under the existing five-round threshold: round 1 sand trickles in; round 2 it accumulates; round 3 the bases of vessels become obscured; round 4 the depth is conspicuous; after five rounds creatures moving on the floor are waist-deep and their speed is halved. Before the threshold there is no extra movement penalty. No automatic suffocation, crushing damage, further burial or timed failure. The supernatural exit seal still applies.

#### Step 6 — Discover the Essence

When the designated jar is examined, describe its intact wax seal and faint amber light beneath the lid. Spend the existing action beside it and resolve the medium Religion or Investigation release check. Failure leaves the seal intact and another attempt is allowed.

> *On release:* The ancient wax seal breaks. Brittle amber dust rises from the vessel against the movement of the surrounding sand. Your fingertips seem dry and unnaturally cold. This is the Essence of Decay.

Release before, during or after combat is permitted but is not victory. Ensure all Mummies are defeated for a successful reward; releasing the Essence is not a separate condition (ruling, design review 2026-12-15). Award one Essence per successful committed group roll, not per creature. Resolve containment at reunion with the existing DC 15 Wisdom save or voluntary absorption. Preserve the +1d4 necrotic damage on attacks, withered/cracked fingers, corruption and duplicate rules in [[Essence]].

#### Step 7 — End the encounter

> *On final defeat:* The last guardian staggers, its ancient wrappings unraveling as it collapses into dry dust. The golden inscriptions fade and the whispers fall silent. Sand gathers at the northern stair, forming the outline of a doorway to the familiar entrance hall.

Deliver the next ordered clue beside the central coffin (column 10, row 12) only at the earned highest unique bottled milestone, without another mandatory check. If the milestone is confirmed at reunion, use the existing clue delivery fallback rather than revealing it prematurely.

> *Alistair on return:* “Decay is inevitable, honored guests. But there is something unsettling about those who learn to wield it. I suggest you choose carefully.”

Reconcile Essence, clues, candy, advancement, resurrection and eligible rests under the established reunion procedure; close the shared expedition round once.

#### Step 8 — Repeat-visit presentation

> The tomb seems unchanged, yet the inscriptions appear darker. Fresh-looking scratches mark the burial vessels. Sand shifts near the southeastern vessel. “You disturb our rest once more,” whispers an ancient voice.

These details are atmospheric; do not alter obstacles. **Wrath of the Entombed** is the thematic name for the existing repeat-only sand blast, not a second trap. Mark the tall southeastern burial vessel at columns 12–13, rows 11–13 as already specified. Telegraph grains escaping beneath the lid, trembling stone and a grinding sound. Opening it triggers the existing hard Dexterity save (DC 14 + floor(L/2)), H d10 bludgeoning on failure, half on success; no additional condition. Players may recognize the warning and avoid the vessel. Retain familiar-trap advantage, fresh quantities, distinct twist substitution and the existing repeat rules. No extra repeat-only hazard.

### Map — tactical staging

**Encounter identity:** Decipher the burial seal and maneuver around the sarcophagus.

North is the top of the map. Place props and monsters on reachable grid squares; solid terrain blocks movement, and cover applies when it obstructs an attack. Printed scenery is not an extra combatant. These staging notes use the existing scaling, traps, twists, repeat rules, clue milestones and Essence awards, not additional mandatory checks or damage.

| Visible feature | DM staging and interaction |
|---|---|
| South stair (columns 8–9, rows 13–15) and north stair (columns 8–9, rows 1–3) | Entry and alternate/return approach. Each ends in a drawn double door; neither is locked. |
| Central open sarcophagus (columns 7–10, rows 5–11) | Place relic token alongside at column 6, row 9; printed mummy is not an extra combatant. |
| Hieroglyph-covered walls (around the floor, columns 2–14, rows 3–14) | Telegraph curse; decipher with existing check from reachable adjacent square, such as column 2, row 8 or column 14, row 8. |
| Northwest and west open urns (columns 4–6, rows 5–6 and columns 3–5, rows 9–11) and northeast canopic jars (columns 11–14, rows 3–4) | Stage rolled Mummies on accessible adjacent squares: column 6, row 7 and column 14, row 5. The west canopic jar at column 11, rows 3–4 holds the Essence (step 6). |
| Southeast circular seal (columns 11–12, rows 10–11) and burial vessel (columns 12–13, rows 11–13) | Consecrated square beside the seal at column 11, row 12. On a repeat visit, place the marked sarcophagus token for the sand blast here, on the burial vessel. |
| Southwest lidded urn (columns 4–5, rows 12–13), jackal idol (columns 11–12, rows 5–7) and east bench (column 13, rows 7–9) | Scenery and obstacles. The urns, jars and vessel are tall and block sight; the idol, bench and coffin rim are low. |
| Six hanging lanterns (column 6, row 3; column 4, row 8; column 13, row 7; column 13, row 11; column 6, row 13; column 11, row 13) | The dying orange lanterns, drawn on wall brackets. |

**Run at the table:** Stage Mummies beside the coffin and urns on separate squares. Keep path around coffin. Players can decipher or fight directly. Apply selected sand twist as written. Amber dust in the west canopic jar (column 11, rows 3–4), released at any time; earned clue by central coffin (column 10, row 12); the sand doorway back to the hall forms at the north stairs (columns 8–9, rows 1–3).

Heights: the north and south stairs (columns 8–9, rows 2–3 and rows 13–14) rise from the tomb floor to 5 ft at their doors; heroes who arrive on the south stair stand partway up it.

### Encounter setup

Use [[Mummy]] and [[Dynamic Monster Profiles]]. One D4 per declared group, sum matching destinations; lock L, no individual HP discount. One D6 twist per group, identical effects once.

- **Lair twist (roll 1d6):**

| d6 | Twist |
|---|---|
| 1–2 | **Sandstorm:** sand pours from the ceiling. Everything beyond 15 ft is heavily obscured. |
| 3–4 | **The curse awakes:** the first hero to touch any treasure makes a scaled Wisdom save or has disadvantage on saves against Mummy abilities until encounter ends or remove curse. Trigger once. |
| 5–6 | **Sealed tomb:** the door slams shut and the room begins filling with sand: after 5 rounds creatures moving on the floor are waist-deep (speed halved); no automatic damage or further burial. |

Size: 16 x 16 squares
Essence: column 11, rows 3–4
Windows: 0

### Tokens on this page

| Token | Represents | Layer | GM notes |
|---|---|---|---|
| Relic | Sealed burial relic | objects | Column 6, row 9, in the west lane beside the coffin. |
| Bag | Faded trick-or-treat bag | objects | With the relic, column 6, row 9. Scenery: it is not the clue bag of the storyline. |
| Vessel | Marked burial vessel | objects | Repeat visits only: the telegraphed sand-blast trap, columns 12–13, rows 11–13. |

### Repeat visits

Roll fresh quantities and twists; repeated effect advances to next distinct effect, wrapping. Familiar trap checks have advantage. Add a telegraphed hard trap: opening a marked sarcophagus releases a sand blast (Dexterity save DC 14 + floor(L/2), H d10 bludgeoning, half on success). The marked sarcophagus is the burial vessel at columns 12–13, rows 11–13. No extra attacks or elite minions. Follow [[Dungeon Master's Guide]] for reunion, rewards and clock.

---

## 05 Zombie Graveyard

Canonical source: [[05 Zombie Graveyard]].

**VTT checkpoint:** After the expedition rolls, move the committed group to this map and build once. Use the room-specific checks, monster card and initiative for the actions below. Track any counterplay manually or with the Story checklist. Confirm completion before returning the group to the hall.

**Monster:** [[Zombie]] · **Essence:** Essence of Suffering

![05 Zombie Graveyard map](../Lairs/images/05%20Zombie%20Graveyard%20map.webp)

![[Zombie.webp|320]] ![[Zombie token.png|120]]

### Scene — DM runbook

**DM only.** D20 result 5 leads here. The map is 24 squares across and 24 rows down. Positions below are written column, row: column 1 is the left edge, row 1 is the top, north is the top. L is the locked average hero level; H = ceil(L/2). Use [[Story & Rules/Storyline|Storyline]], [[Lair Scaling]] and a fresh note from [[Lair Run]]. Place described props in accessible map positions without assuming they are printed on the map.

#### 1. Before opening the door (in the entrance hall)

- Do: take the group plan and the rollers before the Devil's Die is rolled. Lock L and work out H.
- Do: roll one D4 of [[Zombie]] per committed group; add matching quantities, no group-size HP discount.
- Do: one twist roll per group on the D6 table in the encounter setup below, before you reveal the room. Identical effects apply once.
- Do: work out the DCs. Open Graves Perception DC 14 + floor(L/2); escape Strength DC 12 + floor(L/3); bell Athletics DC 10 + floor(L/4).
- Do: place the bell token and choose the hidden pit squares (steps 3 and 4). The heart is in the north-east sarcophagus (step 6).

> *Optional portal transition:* The Devil's Die settles on five. The carved face decays before your eyes, releasing a low groan. Cold rain splashes across the entrance hall; a funeral bell tolls beyond the doorway. Alistair warns, “The dead are particularly persistent here, honored guests. Watch where you step.”

Within the existing trust-dependent hint allowance, Alistair may say: “Even the dead recognize the sound of a funeral bell” (bell); “Disturbed earth is rarely a safe place to stand” (Open Graves); “Do not mistake a fallen creature for a defeated one” (Fortitude); or “Some of these creatures remember more than they understand” (costume interaction). No additional hint allowance.

#### Read aloud

Read this as the heroes climb the south steps.

> *Read aloud:* Cold rain falls beneath an impossible ceiling. A graveyard stretches beneath a bruised sky. Headstones lean in the mud, their names and dates worn away. A muddy hand pushes from the earth and grasps at your ankle. Somewhere in the darkness a funeral bell tolls.
>
> *Turn it down:* Costumed figures wander through the mist.

Picture check: the map shows the graveyard at night in the rain; the room setup keeps the light dim. The funeral bell and the rusted gate are drawn. The costumed figures and the grasping hand are not.

#### 2. Reveal the map and place the heroes

- Do: show the map. Place the heroes at columns 11–14, rows 20–22, on and above the south steps.
- Say: the rusted gate behind them (columns 11–14, row 23) is shut but not locked. It is the way back. The gate and alternate openings are physically unlocked but supernaturally sealed against departure until every Zombie is defeated (step 6).
- The graveyard, so you can answer questions. The ground in play is columns 2–23, rows 3–23; the rest is the outer wall.

| Place | Columns, rows | What it is |
|---|---|---|
| South steps and gate | columns 11–14, rows 21–23 | Shallow steps (rows 21–22) up from the gate. Entry and return. |
| Central court | columns 8–20, rows 8–21 | Paving stones and about a dozen leaning headstones. Each headstone blocks its square but is low: heroes see and shoot over it. Open lanes between cover. |
| Central grave | columns 11–14, rows 11–14 | A large headstone (columns 12–13, rows 11–13) on a mound of loose soil (columns 11–14, rows 13–14). The soil is difficult terrain. |
| Mausoleum (north-west raised tomb) | columns 3–7, rows 3–7 | The raised terrace is the mausoleum, with a low wall all round. A coffin with a carved figure at columns 4–5, rows 4–7; a second coffin at columns 6–7, rows 4–7. The funeral bell hangs in a stone frame at columns 8–9, rows 5–6, beside the top of the stair. |
| Mausoleum stair | columns 8–10, rows 7–9 | A wide flight on the diagonal. Its top is at column 8, row 7; its foot is at columns 9–10, rows 9–10. The only way up: the terrace's low wall is open only here. |
| Old plot | columns 14–17, rows 4–7 | A shadowed corner with five or six old headstones packed close. Lots of cover. |
| North-east sarcophagus | columns 19–22, rows 3–6 | A tilted stone coffin with a slab lid, ringed by rubble. (DM: it matters, step 6; do not single it out.) |
| Small steps and dark pit | steps column 15, row 9; pit columns 16–17, rows 8–9 | The small steps lead down into the pit and nowhere else. The pit is the painted warning for Open Graves and is marked as a hazard. |
| East hollow and rubble | columns 19–22, rows 8–14 | A sunken ring of broken stone with a round carved stone at columns 20–21, rows 11–12. Scenery; open ground. |
| Open grave frame | columns 16–19, rows 16–18 | A stone-bordered plot with loose soil inside (columns 17–18, rows 16–17). Difficult terrain. |
| South-east sarcophagus | columns 19–22, rows 17–21 | A large open stone coffin with no lid. |
| South-west hollow | columns 2–8, rows 16–21 | Behind a low wall; step over it at its east end (column 7, row 17). A coffin slab at columns 4–5, rows 17–20 and a pile of round rocks at columns 7–8, rows 18–20. |
| North opening | columns 12–13, rows 1–2 | A break in the north wall. Alternate approach. |
| West opening | columns 1–2, rows 12–13 | A break in the west wall. Alternate approach. |
| East opening | columns 23–24, rows 12–13 | A break in the east wall. Alternate approach. |

- The three side openings are closed in the room setup and none is locked. Open one when a matching group enters that way.
- The map shows five stone coffins. The notes use two as sarcophagi (north-east and south-east); the two on the terrace carry the inscriptions; the south-west slab is scenery. Black paw prints on the wall top are scenery.
- Do: stage the rolled Zombies in the tomb and headstone lanes. Good squares: column 12, row 14 (central grave); column 18, row 7 (by the old plot); column 6, row 7 (terrace); column 18, row 20 (by the south-east sarcophagus). Keep an approach to the bell and a bypass around marked grave hazards.
- Players may: look around, read headstones, head for the bell, or attack.

> *Optional expanded arrival:* You climb into a rain-soaked graveyard. Lightning illuminates leaning headstones, broken monuments and open stone coffins. Water collects between paving stones, and disturbed earth surrounds several graves. On a raised stone platform, a funeral bell hangs beside two ancient coffins. Something moves between the headstones. A low groan answers another. The graveyard is not empty.
>
> *Turn it down:* Rain falls over old monuments as figures move quietly in the mist.

The grasping hand in the original opening is atmosphere unless an actual Open Graves trigger occurs. Allow observation and route selection under the existing initiative procedure. For merged encounters exceeding four Zombies, place the remaining rolled creatures on distinct reachable squares among the tombs and headstone lanes, avoiding solid scenery and arrival squares. Keep an approach to the bell and a bypass around hazards. Retain every rolled creature at full individual HP.

#### 3. Exploration: the bell and the costumes

- **Funeral Bell:** drawn on the map in a stone frame at columns 8–9, rows 5–6, at the top of the mausoleum stair: place its token at column 9, row 7, just below it.
  - Players may: a hero at the mausoleum may spend an action on Athletics DC 10 + floor(L/4) to ring it.
  - Resolve: one successful activation per encounter: all currently active Zombies are incapacitated and have speed 0 until the end of their respective next turns. Failed checks do not consume the activation. Ringing is separate from the automatic round-three twist; the twist does not override the freeze.
- **Costumes:** one Zombie still wears a battered cardboard robot costume. Give it the central square (column 12, row 15) so everyone sees it.
  - Players may: a hero may use an action to distract it by mimicking a toy robot or offering a harmless costume prop; medium Deception or Performance check.
  - Resolve: success gives that Zombie disadvantage on its next attack before the end of its next turn. One successful distraction per encounter. No mandatory clue or reward.
- **Inscriptions:** the mausoleum and crypt inscriptions are on the two terrace coffins (columns 4–7, rows 4–7). See step 7 for what they may say.

##### Optional environmental investigations

Describe obvious features freely. Easy DC = 10 + floor(L/4); medium DC = 12 + floor(L/3); hard DC = 14 + floor(L/2). Failed optional checks yield no additional information, not automatic damage or combat; actual trap and initiative triggers still apply. Do not reveal future ordered campaign clues.

| Feature | Optional check | Discovery |
|---|---|---|
| Leaning headstones | Intelligence (Investigation), easy | Weathered, deteriorating stone. |
| Central grave | Wisdom (Survival), medium | Evidence of recently disturbed earth; not automatic pit detection. |
| Mausoleum | Intelligence (History), easy | An old ceremonial burial area. |
| Funeral Bell | Intelligence (Religion), medium | A supernatural connection to the undead; not an activation. |
| Old burial plot | Intelligence (Investigation), easy | Worn, largely unreadable inscriptions. |
| Northeast sarcophagus | Wisdom (Perception), medium | A faint heartbeat beneath the lid. |
| Eastern hollow | Intelligence (Religion or Investigation), easy | Ceremonial symbolism on the circular carved stone; no portal or additional Essence. |
| Open grave frame | Existing hard Wisdom (Perception) | Detect an actual concealed pit at its searched location; no duplicate check. |
| Southeast sarcophagus | Intelligence (Investigation), easy | Signs of previous disturbance. |
| Southwest enclosure | Intelligence (Investigation), easy | Identify the protected burial plot and its existing access route. |
| Rusted gate | Intelligence (Arcana), medium | Recognize the supernatural exit seal. |
| Zombie remains | Intelligence (Religion), medium | Recall applicable defenses in the campaign profile. |

##### Funeral Bell and raised mausoleum

> A weathered rope hangs from the bronze bell. As the undead approach, several briefly turn their heads toward it. Something about the sound seems familiar to them.

The normal route to the raised terrace is its diagonal staircase. Heroes may guard the stairs, use applicable cover, protect a bell-ringer, or inspect the two terrace coffins. The southwest enclosure also offers positioning and applicable cover from its existing walls and obstacles, but neither area grants automatic high-ground advantage, invulnerability or a safe rest.

Use the existing action and easy Strength (Athletics) check to ring the bell. Failed attempts do not consume the single successful activation; after success additional ringing has no mechanical effect. Adjudicate legitimate magical or remote interaction by the ability's actual capabilities without automatically waiving the existing activation requirements. Track each affected Zombie: all currently active Zombies are incapacitated and have speed 0 until the end of their respective next turns. Concealed/inactive creatures are not automatically affected. This gives heroes a chance to reposition, attack, assist companions or investigate the Essence coffin, not an automatic victory. It does not release environmental grave restraint. The separate round-three twist cannot move a frozen Zombie.

##### The forgotten costumes

> Fragments of painted cardboard hang from one figure. A broken square helmet suggests a homemade robot costume. The creature tilts its head, then continues toward you.

Assign the costume to one already rolled Zombie at the designated central square (column 12, row 15), replacing its ordinary placement rather than adding a creature. If that Zombie is concealed by Fresh Graves, respect the twist's starting position and reveal the costume when it emerges. Zombies understand languages known in life but cannot speak; use posture, gestures or familiar repeated movements. Players may speak, imitate the robot or present a harmless costume prop. Preserve the existing action, medium Deception or Performance check, single successful distraction and disadvantage on its next attack before the end of its next turn. Other roleplay is atmospheric, not an additional mechanical distraction. Do not disclose the former identity or later clues.

#### 4. Open Graves (hard trap)

- Do: telegraph disturbed earth. Point at the dark pit at columns 16–17, rows 8–9. Concealed pits lie only in disturbed grave ground: mark them, hidden, in the central grave (columns 11–14, rows 13–14) and the open grave frame (column 18, row 17).
- Players may: look for a concealed pit. Perception DC 14 + floor(L/2) to spot one.
- Resolve: falling in deals H d6 bludgeoning and the grasping hands restrain the hero.
  - At the start of each turn the hero may attempt Strength DC 12 + floor(L/3) to escape, ending restraint on success; failure deals H d6 bludgeoning.
  - An adjacent ally may spend an action to attempt the same check to free them.
- Marked loose soil (the central grave and the open grave frame) is difficult terrain. Mud is difficult terrain everywhere only with the Rain of rot twist.
- Avoid extra trap checks for every square.

##### Telegraph and rescue

> Disturbed soil shifts despite the rain. Something like a pale hand briefly appears between the clumps of earth.

Point out the visible dark pit and signs of disturbed grave ground, not every concealed square. Keep the existing hard Perception detection and marked hazard locations. Heroes can bypass detected pits, jump using ordinary movement rules, or assist with a rope or another legitimate method under ordinary adjudication. On falling in, apply H d6 bludgeoning and restrained as written. At the start of each trapped hero's turn they may attempt the existing medium Strength escape check; failure deals H d6 bludgeoning. An adjacent ally may spend an action attempting the same check. Ringing the bell can create a rescue opportunity but does not automatically release the trap's grasping hands. Those hands are environmental effects, not additional Zombies. Avoid repeated checks for every square; marked loose soil remains difficult terrain, with general mud difficult terrain only under Rain of Rot.

#### 5. Combat

- Do: roll initiative when a Zombie reaches a hero or a hero attacks.
- Combat: the D4 Zombies, each a gravedigger variant with the [[Zombie]] profile, including its unique HP and AC. Suffering Burst unlocks only at L7; Fortitude and Rot use the profile's limits. No automatic minions. Rising Dead may add a capped summoned ally at L15+.
- Zombie moves: shuffle down the diagonal lanes between the headstones; crowd the foot of the mausoleum stair (columns 9–10, rows 9–10) to keep heroes from the bell.
- Cover: headstones give cover when they obstruct an attack.
- Twists: apply the rolled twist from the encounter setup.
  - Fresh graves: the one concealed, already rolled Zombie starts in the north-east sarcophagus (columns 20–21, row 5) or the south-east sarcophagus (columns 20–21, rows 18–19).
  - The bell: a Zombie frozen by the bell cannot move, including during the bell twist.

##### Relentless undead tactics

Use [[Zombie]], including its unique HP = 20 + 12L and AC = 8 + floor(L/3), not the generic monster HP/AC formulas. Apply shared Tricks after scaling; no party-size discount. The base speed is 20 ft. Zombies advance persistently through reachable headstone lanes, approach nearby living heroes and crowd the foot of the mausoleum stair as written. They may occupy different lanes without sophisticated coordinated flanking or automatic knowledge of the weakest hero. Use ordinary movement and applicable cover; no passage through solid monuments. Describe injured Zombies continuing to advance until genuinely defeated.

At L1 use Slam, Bite, Undead Fortitude and Undead Nature. From L2 Relentless Hunger may prioritize incapacitated living creatures within 30 ft. not behind total cover, using normal movement and actions; no automatic attacks or death-save exceptions. From L3 Graveyard Grasp uses the existing grapple contest. Multiattack unlocks at L5, necrotic resistance at L6, Suffering Burst at L7. At higher levels apply only the unlocked crawling, infection, grapple damage, Unearthed, summoned ally and legendary abilities within their costs, range and encounter limits. Do not add automatic minions; Rising Dead at L15+ retains its existing capped summoned ally and no Essence reward.

**Undead Fortitude:** When damage reduces a Zombie to 0 HP, radiant damage or a critical hit bypasses Fortitude without spending an attempt. Otherwise, if an attempt remains, use the existing Constitution save DC 5 + damage taken; success leaves 1 HP, failure means defeat. Track attempts per Zombie: one at L1–16, two at L17–19, three at L20. On success narrate fingers moving and the fallen creature pulling itself upright. At L7+ a critical hit may trigger the existing once-per-encounter Suffering Burst even if the Zombie is destroyed; resolve it separately.

**Defenses and infection:** Poison damage immunity and immunity to charmed, exhaustion, frightened and poisoned apply from L1; necrotic resistance from L6 and paralysis immunity from L10. Do not add fire vulnerability, headshot instant kills or permanent infection. Zombie Rot begins at L10 and temporarily prevents healing after its existing failed Constitution save, subject to the profile's duration, repeat saves and removal conditions. Greater Zombie Rot at L19 adds its existing extended duration and necrotic damage. Neither transforms heroes into Zombies.

##### Twist presentation

- **1–2, Rain of rot:** Rain intensifies and mud covers the ground. Apply existing difficult terrain everywhere and the scaled Dexterity save when a creature Dashes through mud, falling prone at the end of its movement on failure. Apply to creatures including Zombies as written; no extra damage.
- **3–4, Fresh graves:** Telegraph scratching or shifting stone without disclosing the exact concealed position prematurely. Conceal one already rolled Zombie in one of the designated sarcophagi, even if it is the only rolled creature. Do not generate a replacement visible enemy. At the start of its first turn it emerges into an accessible adjacent square; randomly select an adjacent hero for the existing scaled Dexterity save or grapple (escape scaled DC). If no hero is adjacent, there is no eligible grapple target. Opening the coffin can reveal the creature's presence, but does not grant it an early twist activation or extra attack.
- **5–6, The bell:** The bell moves of its own accord just before its established start-of-round-three activation. Each active Zombie may move up to its speed toward the nearest living hero, with ordinary opportunity attacks and movement restrictions. No additional attacks. Track this separately from the player-activated bell: a frozen Zombie has speed 0 and cannot move under the twist.

#### 6. Defeat and Essence of Suffering

The Essence is trapped in the north-east stone coffin under its slab lid, columns 19–22, rows 3–6. Inside is a gray beating heart; it continues beating until the Essence is collected.

- **Release:** a hero next to the coffin spends an action and shoves the slab lid off with Athletics DC 10 + floor(L/4) (the easy DC). On a failure the lid grinds but holds; they can try again.
- Heroes can do this at any time during the visit, before, during or after the fight. With the Fresh graves twist, a concealed Zombie may start in this sarcophagus; the heart is still there.
- Nobody leaves until all the Zombies are cleared: a hero who goes out through the gate or an opening earlier is returned to the nearest open square just inside it (columns 11–14, row 22 at the south gate; columns 12–13, row 3 below the north opening; column 2, rows 12–13 inside the west opening; column 23, rows 12–13 inside the east opening). The DM can lift the seal.
- **Won when:** Every rolled monster and active hostile summon is defeated, destroyed, permanently banished or otherwise removed according to its profile, with all applicable return abilities resolved. Temporary control, tactical retreat and releasing the Essence do not count as victory. Undead Fortitude must fail, be bypassed or be unavailable. If you lift the seal and the group leaves before that, the group has failed: no Essence, no candy roll and no short rest.

Award one Essence of Suffering per successful committed group roll, never per monster. Resolve containment at reunion (see [[Essence]]).

##### Discover the gray heart

Describe rainwater running down the northeastern sarcophagus and a rhythmic sound beneath its lid. Spend the existing action beside it and resolve the easy Athletics check to shift the slab; failure allows another attempt.

> *On release:* The heavy slab shifts aside. Inside lies a gray heart that continues beating despite its lifeless appearance. A faint greenish light pulses with each beat. This is the Essence of Suffering.

The heart remains in its designated coffin even if Fresh Graves conceals a Zombie there. Releasing it before, during or after combat is permitted, but early release is not victory. Ensure every Zombie is defeated before a successful reward; releasing the Essence is not a separate condition (ruling, design review 2026-12-15). Award one Essence per successful committed group roll, not per monster. At reunion resolve the existing DC 15 Wisdom containment save or voluntary absorption, retaining advantage on death saving throws, the faint sickly aura and all existing corruption and duplicate rules.

#### 7. Clue and return

- Clues: the mausoleum and crypt inscriptions (terrace coffins, columns 4–7, rows 4–7) are potential delivery locations for the next ordered clue only. Keep identifiable children's names, dates, Drevan names and the 1952 candy bag hidden until the applicable [[Story & Rules/Storyline|Storyline]] milestone. A newly achieved highest unique bottled milestone grants the next clue without a mandatory check. Do not imply extra canon from the concealed inscriptions.
- Exit: a rusted gate opens toward the mansion: the south gate, columns 11–14, row 23. It stays sealed until every Zombie falls (step 6). Digging sounds from inside a grave; a headstone briefly bears a hero's name.
- Do: return to [[00 Start]] and follow [[Dungeon Master's Guide]] for reunion, rewards and the clock.

> *On final defeat:* The final undead figure collapses among the headstones. Its hands stop moving. Rain weakens and distant groans fall silent. The rusted gate opens onto the familiar entrance hall. As you prepare to leave, a nearby headstone briefly bears your own name. When you look again, the inscription is gone.

Preserve the digging sounds and hero-name cliffhanger. Deliver only the earned ordered clue at the terrace coffins without another mandatory investigation; use the established reunion fallback if the milestone is confirmed after returning.

> *Alistair on return:* “Suffering is a curious thing, honored guests. Some endure it. Others become defined by it. I would be cautious about carrying too much of it within yourselves.”

Reconcile the existing Essence, clues, candy, advancement, resurrection and eligible rests in the established reunion order; close the shared expedition round once.

#### 8. Repeat and simultaneous visits

- **Matching destinations:** sum D4 quantities. A second group may enter by the north, west or east opening.
- **Repeat visits:** roll fresh quantities; a repeated twist effect advances to the next distinct effect, wrapping to the first. Familiar trap checks have advantage. The graves rearrange and costumes deteriorate further.
- **Repeat-only hard trap — shifting headstone:** add a telegraphed hard trap: a shifting headstone tips when approached (Dexterity save DC 14 + floor(L/2), H d10 bludgeoning, half on success; once). Use the leaning stone at column 8, row 11.
- No bonus attacks or elite minions. Follow [[Dungeon Master's Guide]] for death, reunion, milestone rewards and the shared 30-minute clock.

##### Repeat-visit presentation

> The rusted gate and bell are familiar, but the graveyard seems more neglected. Costumes hang in torn fragments, fresh-looking cracks mark the headstones, and somewhere beneath the ground you hear digging.

Keep the apparent rearrangement atmospheric; preserve original obstacle positions. **The Weight of the Dead** is the thematic name for the existing repeat-only shifting headstone, not a second trap. Mark the leaning stone at column 8, row 11. Telegraph crumbling earth and a deep grinding sound. The first hero entering a square adjacent to the armed headstone triggers the existing hard Dexterity save (DC 14 + floor(L/2)), H d10 bludgeoning on failure, half on success; once per visit, no additional condition. Heroes may heed the warning and bypass it. Retain fresh quantities, newly locked level, familiar-trap advantage and distinct twist substitution; no additional repeat hazard.

### Map — tactical staging

**Encounter identity:** Navigate graves, rescue allies and control the funeral bell.

North is the top of the map. Place props and monsters on reachable grid squares; solid terrain blocks movement, and cover applies when it obstructs an attack. Printed scenery is not an extra combatant. These staging notes use the existing scaling, traps, twists, repeat rules, clue milestones and Essence awards, not additional mandatory checks or damage.

| Visible feature | DM staging and interaction |
|---|---|
| South steps (columns 11–14, rows 21–22); north (columns 12–13, rows 1–2), east (columns 23–24, rows 12–13) and west (columns 1–2, rows 12–13) openings | Entry and alternate reachable approaches. None is locked. |
| Central headstones (columns 8–20, rows 8–21) | Cover when obstructing attacks; marked loose soil (columns 11–14, rows 13–14 and columns 17–18, rows 16–17) is difficult terrain. |
| North-west raised tomb (columns 3–7, rows 3–7) and its stair (columns 8–10, rows 7–9) | North-west mausoleum staging; the bell is drawn at columns 8–9, rows 5–6, with its token at column 9, row 7. The south-west hollow (columns 2–8, rows 16–21) is behind a low wall; step over it at its east end. |
| North-east (columns 19–22, rows 3–6) and south-east (columns 19–22, rows 17–21) sarcophagi | Fresh graves twist only: the one concealed, already rolled Zombie starts here. The north-east sarcophagus holds the Essence (step 6). |
| Dark pit (columns 16–17, rows 8–9) at the foot of the small steps (column 15, row 9) | Telegraph Open Graves; additional trap squares only in disturbed grave area. |

**Run at the table:** Stage rolled Zombies in tomb and headstone lanes. Keep an approach to bell and a bypass around marked grave hazards. Use existing adjacent rescue and bell freeze; a Zombie frozen by the bell cannot move, including during the bell twist. Heart in the north-east sarcophagus (columns 19–22, rows 3–6), released at any time; clue in mausoleum; south gate returns.

Heights: the north-west raised tomb and its bell porch (columns 3–9, rows 3–7) are 5 ft up, reached by the tomb stair (columns 8–10, rows 7–9). The dark pit (columns 16–17, rows 8–9) is 10 ft deep and stays a hazard; its small steps (column 15, row 9) lead down into it without a fall.

### Encounter setup

Use [[Zombie]] and [[Dynamic Monster Profiles]]. One D4 per committed group; add matching quantities, no group-size HP discount. One twist roll per group; identical effects apply once.

- **Lair twist (roll 1d6):**

| d6 | Twist |
|---|---|
| 1–2 | **Rain of rot:** the ground is mud; difficult terrain everywhere. A creature that Dashes through mud makes a scaled Dexterity save or falls prone at the end of its movement. |
| 3–4 | **Fresh graves:** one already rolled Zombie begins concealed in a grave and emerges into an accessible adjacent square at the start of its first turn. A randomly selected adjacent hero makes a scaled Dexterity save or is grappled by it (escape scaled DC). No additional Zombie. |
| 5–6 | **The bell:** the funeral bell rings on its own at the start of round 3. All active Zombies may move up to their speed toward the nearest living hero without additional attacks; ordinary opportunity attacks apply. A Zombie frozen by the bell cannot move. |

Size: 24 x 24 squares
Essence: columns 19–22, rows 3–6
Windows: 0
Terrain: Open grave pit, column 17, row 9, hazard
Terrain: Loose soil, column 12, row 14, difficult
Terrain: Loose soil, column 18, row 17, difficult

### Tokens on this page

| Token | Represents | Layer | GM notes |
|---|---|---|---|
| Bell | Funeral Bell | objects | Column 9, row 7, below the drawn bell at the top of the mausoleum stair. |
| Pit | Concealed Open Graves | objects | Hidden. Columns 11–14, rows 13–14 and column 18, row 17. |
| Heart | Gray beating heart | objects | Hidden under the slab lid of the north-east sarcophagus. Columns 19–22, rows 3–6. |

---

## 06 Ghost Haunting Chamber

Canonical source: [[06 Ghost Haunting Chamber]].

**VTT checkpoint:** After the expedition rolls, move the committed group to this map and build once. Use the room-specific checks, monster card and initiative for the actions below. Track any counterplay manually or with the Story checklist. Confirm completion before returning the group to the hall.

**Monster:** [[Ghost]] · **Essence:** Essence of Terror

![06 Ghost Haunting Chamber map](../Lairs/images/06%20Ghost%20Haunting%20Chamber%20map.jpg)

![[Ghost.webp|320]] ![[Ghost token.png|120]]

### Scene — DM runbook

**DM only.** D20 result 6 leads here. The map is 16 squares across and 16 rows down. Positions below are written column, row: column 1 is the left edge, row 1 is the top, north is the top. L is locked average hero level; H = ceil(L/2). Use [[Story & Rules/Storyline|Storyline]], [[Lair Scaling]] and a fresh note from [[Lair Run]]. Place props on accessible squares, not necessarily printed on the map.

#### 1. Before opening the door (in the entrance hall)

- Do: take the group plan and the rollers before the Devil's Die is rolled. Lock L and work out H.
- Do: roll one D4 of [[Ghost]] per committed group; sum matching quantities, no group-size discount.
- Do: each group rolls a twist on the D6 table in the encounter setup below, before you reveal the room. Identical effects apply once.
- Do: work out the DCs. Investigation DC 10 + floor(L/4), which is the easy DC.
- Do: place the three favorite objects as hidden tokens (step 3). None of them is drawn on the map.

> *Optional portal transition:* The Devil's Die settles on six. The carved Ghost face becomes translucent. A faint melody and a child's laughter drift through the doorway. The laughter stops. “Will you play with me?” Alistair becomes solemn. “Some inhabitants of this mansion have forgotten that games are supposed to end.”

Within the existing trust-dependent hint allowance, Alistair may offer: “Children often remember their favorite toys” (Hide and Seek); “A familiar melody can be surprisingly comforting” (music box); “Not every doorway wishes to be seen” (hidden alcove); or “Be cautious when something asks to become your friend” (Play with Me at L2+, Possession at L10+). No extra hint allowance.

#### Read aloud

Read this as the heroes step out of the south gap.

> *Read aloud:* A ruined music room that was once a playroom, frozen in time. A broken piano strikes a note by itself; a rocking horse can be heard in the shadows. Your breath fogs. Letters form in frost on the window: G E T O U T. Wallpaper peels by itself. A little voice asks, 'Will you play with me? Forever?'
>
> *Turn it down:* A rocking horse moves without a rider.

Picture check: the toys, the frost letters and the peeling wallpaper are only partly drawn. The frost letters G E T O U T form on the upper east window (column 15, rows 6–8). The rocking horse is drawn at columns 11–12, rows 9–10. The north-west bedroom (columns 1–4, rows 1–5) and the small south-west room (columns 1–4, rows 13–15) are bricked up: walls all round, no way in. They are scenery.

#### 2. Reveal the map and place the heroes

- Do: show the map. Place the heroes in the south gap, columns 8–9, rows 13–15.
- Say: the door at the south end of the gap (columns 8–9, row 16) has closed behind them. It is not locked. Both exits remain supernaturally sealed against departure until every Ghost is cleared (step 6).
- The room, so you can answer questions. The open floor is columns 5–14, rows 2–11.

| Place | Columns, rows | What it is |
|---|---|---|
| South gap | columns 8–9, rows 13–15 | A dark passage between a wall stub (column 7, rows 13–15) and the south-east alcove's west wall. Entry. |
| North opening | columns 8–9, row 1 | A glowing doorway with drawn-back curtains: the closet door back to the hall. Closed, not locked. Its light makes a bright lane down columns 7–10 to about row 6. It is the room's only light: the rest of the chamber is dark. |
| Circular mark | columns 8–9, rows 7–9 | A round carved seal in the floor. The haunting's focal point. |
| Piano and stool | piano columns 5–7, rows 2–4; stool column 6, row 5 | The piano is tall: it blocks sight. |
| Bricked-up rooms | north-west columns 1–4, rows 1–5; south-west columns 1–4, rows 13–15 | Walled off with no way in. Scenery: a ruined bedroom and an empty closet. |
| West recess | columns 2–4, rows 6–8 | A long wooden table (column 3, rows 6–8), a chair (column 2, row 7) and a round plate on the table (column 3, row 7). Walls close it off at the top and at the bottom; it is open to the east. |
| South-west alcove | columns 2–4, rows 9–12 | Shelves on the west wall (column 2, rows 9–12) and a painted spirit at columns 3–4, rows 9–12. Open to the east. |
| Loose chairs | column 5, row 7; columns 5–6, rows 10–11 | Low obstacles. |
| South-west desk | columns 5–7, rows 12–13 | A stone-topped desk with a fallen chair beside it (column 6, row 14). A hiding spot underneath. |
| North-east corner | columns 10–15, rows 2–4 | Shelf cabinet on the north wall (columns 11–13, rows 2–3), wicker hamper (column 10, row 3), round pot (column 12, row 3), big tilted dresser (columns 13–15, rows 2–4). Tall cover. |
| East wall | columns 14–15, rows 6–8 | A second painted spirit beside the upper east window (column 15, rows 6–8). |
| East stairs | columns 13–15, rows 8–10 | A short slanted flight against the east wall. Low. The stairs do not lead to another floor. |
| Frosted east window | column 15, rows 10–11 | Beside the south-east alcove, below the stairs. |
| South-east alcove | columns 10–15, rows 12–15 | A walled room with no visible way in: a toy crate (columns 10–11, rows 13–14; DM: it matters, step 6; do not single it out), a big round stone and a barrel. See the hidden alcove in step 3. |

Heights: the east stairs (columns 13–15, rows 8–10) rise 5 ft toward the east wall.

- The map shows two windows, both in the east wall (column 15, rows 6–8 and rows 10–11). Heroes see through them and cannot climb through them.
- The two painted spirits are scenery, not extra Ghosts.
- Do: place the rolled Ghosts near the painted spirits on open squares. Good squares: column 4, row 10 (south-west); column 11, row 7 (east); column 7, row 6 (by the piano); column 8, row 8 (the circular mark).
- Players may: look around, answer the little voice, search, or attack. No mandatory puzzle gate.

> *Optional expanded arrival:* You enter a ruined playroom beneath an unnatural violet glow. A piano stands against the northern wall. Scattered chairs and forgotten toys litter the dusty floor. A rocking horse moves without a rider. Frost spreads across the upper eastern window, spelling GET OUT. A little voice whispers, “You're here! I was beginning to think nobody wanted to play.”
>
> *Turn it down:* A quiet melody drifts across an abandoned playroom.

Allow observation and conversation before combat under established initiative triggers. For merged encounters exceeding four Ghosts, place remaining rolled creatures on distinct accessible open squares near the piano, shelves, seal or eastern furniture. Keep arrivals and routes clear; retain full individual HP. The painted spirits are scenery, not enemies.

#### 3. Exploration: Hide and Seek

- **Hide and Seek:** find three favorite objects: music box, faceless doll, hidden drawing beneath fallen furniture. They are not drawn on the map: place a hidden token for each.
  - Music box: column 7, row 5, beside the piano.
  - Faceless doll: column 4, row 7, near the west table.
  - Hidden drawing: column 6, row 13, beneath the south-west desk. The map shows an upright desk with a fallen chair beside it: the drawing is under the desk.
- Players may: search for an object. Each discovery uses Investigation DC 10 + floor(L/4). Resolve one attempt per object per hero. The party may stop searching and begin combat at any time.
- Resolve: a success finds the object. Each incorrect guess or failed check triggers flying furniture: see step 4.
- Resolve: finding all three before combat grants each participating hero advantage on their first attack in that encounter.
- **Music box:** once discovered, a hero may use an action to play its familiar tune once per encounter. One chosen Ghost within 30 ft. (6 squares) that hears it cannot take actions or reactions until end of its next turn. If possessing, it releases its host immediately. The tune does not disclose any clue early.
- **Hidden alcove:** the south-east alcove has no visible way in; its secret door shows only in darkness and looks like plain wall in any light. The door is in the alcove's west wall, facing the south gap: the wall on the line between column 9 and column 10, rows 13–14.
  - The riddle: frost letters on the frosted window near it (east wall, column 15, rows 10–11) read: *"Only in darkness can you see the path."*
  - The answer: when the heroes put out every light near the alcove and cover or douse their own, a pale doorway glows on the wall. The map shows the door by itself to a hero who can see that spot (darkvision is not light); it can be opened while it glows. The glow of the north opening does not reach this corner, so only the heroes' own lights matter.
  - Light again: if light returns before it is opened, the doorway fades. Once opened it stays an ordinary door. It is not locked.
  - Fair play: darkness alone does not trigger Lights Out or an attack, and deals no damage. If the table is stuck, give one gentle nudge: a hero's light gutters for a moment and a faint line shows on the wall by the south gap.
  - Inside: a toy crate (columns 10–11, rows 13–14), a big round stone (columns 12–13, rows 13–14) and a barrel (column 14, rows 13–14). The toy crate matters (step 6); do not single it out.
- **Other objects:** the rocking horse indicates nearby spectral activity; light can counter Lights Out. Toys are environmental props unless animated by Living Playthings. The Ghost cheats at games and protests when called a cheater. Drawings and music-box paper can deliver the next ordered clue only; no premature names, dates or revelations.

##### Optional environmental investigations

Describe obvious features freely. Easy DC = 10 + floor(L/4); medium DC = 12 + floor(L/3). Optional checks reveal extra information, not additional rewards or automatic Hide and Seek success. Failure yields no further information unless the action is a committed Hide and Seek attempt, which uses its existing trap procedure.

| Feature | Optional check | Discovery |
|---|---|---|
| Piano | Intelligence (Investigation), easy | Notes sound without anyone touching the keys. |
| Piano melody | Charisma (Performance), easy | A repeating children's tune; reproducing it is atmospheric, not a music-box activation. |
| West recessed table | Intelligence (Investigation), easy | Evidence of an abandoned play area. |
| Bookshelf | Intelligence (Investigation), easy | Worn children's books and forgotten toys. |
| Stone-topped desk | Intelligence (Investigation), easy | Signs something was hidden underneath. |
| Central circular seal | Intelligence (Arcana), medium | The haunting's focal point. |
| Rocking horse | Wisdom (Perception), easy | Movement corresponds with spectral activity. |
| Northeast dresser | Intelligence (Investigation), easy | Deteriorating children's belongings. |
| Wicker hamper | Intelligence (Investigation), easy | Harmless cloth and costume fragments. |
| East staircase | Intelligence (Investigation), easy | It leads nowhere. |
| Lower frosted east window | Intelligence (Investigation), easy, if uncertain | Existing darkness riddle; give readable lettering freely when examined. |
| Spectral manifestations | Intelligence (Religion), medium | Recall applicable campaign Ghost defenses and weaknesses. |

The floor seal may shimmer as spirits approach, but grants no sanctuary, summoning ritual or damaging effect. The north-west bedroom and south-west closet remain inaccessible scenery; do not invent passages or encounters. Keep all names, dates and former identities restricted to earned ordered clues.

##### Run Hide and Seek

> “Let's play Hide and Seek! I've hidden my favorite things. Find them before I find you. But no cheating!”

Offer environmental hints: a faint melody beside the piano (music box, column 7, row 5); the Ghost glances toward the recessed west table (faceless doll, column 4, row 7); a corner of old paper protrudes beneath the desk (drawing, column 6, row 13). Adapt hints to documented repeat-visit positions. These guide searches, not automatic discoveries.

Track the three objects separately and each hero's one attempt per object. Resolve the existing easy Investigation check for a committed search. Each incorrect committed guess or failed check triggers Flying Furniture; ordinary questions and inspections do not. If all three are found before combat, each participating hero gains advantage on their first attack. Heroes may stop searching and fight whenever they choose. No mandatory game gate, extra candy or automatic surrender.

##### Music-box counterplay

> The box plays a gentle tune. The Ghost's expression changes from anger to confusion. “I remember that song...”

Once found, use the existing one-action, once-per-encounter activation targeting one Ghost within 30 ft. that hears it. It cannot take actions or reactions until the end of its next turn; it can still move. If possessing, it immediately releases its host. Track the single use across the encounter. Heroes can save it for rescue, interrupt a threatening spirit, reposition or approach the Essence. It does not immobilize, destroy or affect every Ghost; reproducing the melody elsewhere does not duplicate the effect. Do not automatically destroy the box or reveal the Ghost's identity.

##### Hidden toy alcove

Preserve the darkness-only secret door between columns 9 and 10, rows 13–14. The lower east window carries the existing riddle; the upper carries GET OUT. Heroes may deduce the answer independently. North-door illumination does not reach the secret door. Extinguish, cover or move nearby personal light sources using legitimate actions; darkvision emits no light. Once revealed in darkness, the door can be opened; afterwards it remains an ordinary unlocked door. If light returns before opening, the outline fades. Darkness alone is harmless and does not trigger Lights Out. If stuck, use the existing single gentle nudge: a light gutters, briefly exposing the outline; alternatively the Ghost protests, “You're not supposed to look there.” No new mandatory check or puzzle. The crate, round stone and barrel remain inside.

#### 4. Flying furniture (easy trap)

- Do: when a hero guesses wrong or fails a Hide and Seek check, a loose chair flies at that hero. The chairs at column 5, row 7 and columns 5–6, rows 10–11 are the natural missiles.
- Resolve: Dexterity save at easy DC, H d6 bludgeoning, half on success.

##### Telegraph Flying Furniture

> “No! That's not where I hid it!” A nearby chair lifts from the floor and flies toward you.

Resolve each incorrect committed Hide and Seek guess or failed search with the existing easy Dexterity save, H d6 bludgeoning on failure, half on success. Casual questions, visible scenery and unrelated optional checks are not guesses. Track the existing per-object per-hero attempts. This environmental trap is distinct from the L3+ Poltergeist combat action; neither grants an additional free combat attack.

#### 5. Combat

- Do: roll initiative when a Ghost attacks, a hero attacks, or the party chooses to stop searching and fight.
- Combat: use D4 Ghosts, each with the locked [[Ghost]] profile, unique HP and AC. Only unlocked abilities apply. Possession L10+, maximum one concurrent across the encounter; player agency restored by repeated saves, duration cap or exorcism. No automatic toys or other minions.
- Ghost moves: drift through the wall ledges and the piano so heroes lose sight of it; stay out of the bright north lane and fight from the dark south-west.
- Players may: play the music box from the middle of the room (column 7, row 8), where almost the whole room is within 30 ft.; stand in the north light lane if the lights go out.
- Twists: apply the rolled twist from the encounter setup. For Playtime, mark the designated haunted toy by the west furniture: not drawn on the map, place a token at column 4, row 6.

##### Ghost dialogue and roleplay

| Hero action | Ghost response |
|---|---|
| Greets the Ghost | “You came to play with me!” |
| Asks its name | “I don't remember. Do you?” |
| Asks what happened | “Everyone went away.” |
| Finds the music box | “That's mine! Can you play it?” |
| Finds the doll | “She doesn't talk much anymore.” |
| Finds the drawing | “I made that a long time ago.” |
| Refuses to play | “But everybody leaves!” |
| Accuses it of cheating | “I'm not cheating! You're playing wrong!” |
| Asks to leave | “You can stay forever. Wouldn't that be better?” |
| Threatens it | “You're being mean!” |

Optional medium Wisdom (Insight) recognizes loneliness; medium Charisma (Persuasion) encourages conversation about toys; easy Charisma (Performance) entertains it with a familiar song or gesture; medium Charisma (Deception) conceals immediate intentions. Failure yields no additional information or influence. Dialogue provides atmosphere, not surrender, free turns, extra candy or noncombat victory. Respect initiative once hostilities begin and ordered clue restrictions.

##### Level-dependent combat tactics and defenses

Use [[Ghost]], including unique HP = 12 + 8L and AC = 13 + floor(L/3), not generic formulas. Retain full individual HP, shared Trick modifiers, fly 40 ft. (hover) and only unlocked abilities. Drift around or through the piano and wall ledges, approach separated heroes and prefer darker positions when useful. Do not grant attacks through total cover or automatic disappearance. Incorporeal Movement treats creatures and objects as difficult terrain; ending inside an object deals the existing 1d10 force damage and displaces the Ghost as specified. The supernatural exit seal prevents encounter escape; inaccessible rooms remain scenery rather than unreachable combat arenas. At L7+ Etherealness retains its once-per-encounter action and automatic return at the start of the next turn.

At L1 use Withering Touch and existing traits; L2 unlocks Play with Me; L3 Poltergeist; L5 multiattack; L6 Phantom Chill; L7 Etherealness; L9 You're It!; L10 Possession; L13 Living Playthings; L14 Spectral Grasp; L15 Terrifying Shriek; L17 Legendary Resistance; L18 Flicker; L19 Forgotten Memories; L20 Forever Playtime. Follow all profile action costs, recharge, saves, targeting, immunity and encounter-wide limits. No new attacks or automatic toys.

Haunting Weaknesses impose disadvantage on attacks against a creature visibly presenting a holy symbol, and on attack rolls and ability checks in actual sunlight. The violet north-door glow is illumination, not established sunlight. Poison immunity applies at L1, cold immunity at L5, necrotic immunity at L6, acid/fire/lightning/thunder resistance at L8 and nonmagical bludgeoning/piercing/slashing resistance at L10. Charmed, exhaustion, frightened, grappled, poisoned, prone and restrained immunity apply from L1; paralysis and petrification immunity at L10. No extra vulnerabilities. React to a discovered music box without automatically destroying it; describe desperation at low HP without altering statistics.

##### Supernatural combat games

- **Play with Me (L2):** On a failed scaled Wisdom save, the visible target within 30 ft. uses up to half available movement on its next turn toward a visible haunted toy by a safe route. No forced movement into known damaging hazards; no effect without a safe route. One application per target per round.
- **You're It! (L9):** Narrate the mark as supernatural tag. Preserve its bonus action, range, duration, pursuit movement and one-mark encounter limit. Transfer only through the specified action touching a willing ally or touch attack; no extra damage or stacked speed.
- **Living Playthings (L13):** Animate one nearby unattended haunted toy only via the existing action and the [[Lair Scaling#Summoned ally stats|shared summoned-ally stats]]. One active summoned toy across the encounter, no recursive summons or extra Essence.
- **Forgotten Memories (L19):** Invite a player to describe a harmless familiar memory rather than inventing personal history. Apply only the existing illusion's range, area, save, reaction and attack penalties and once-per-encounter limit; no premature clue.

##### Possession and player agency

Possession is locked below L10. At L10+ a visible humanoid within 5 ft. makes the scaled Charisma save; initial success grants immunity for the encounter. On failure the Ghost disappears into the aware but incapacitated host for up to one minute. Explain the effect and let the player make their own end-of-turn Charisma saves. On the host's turn the Ghost may use the host's movement and one specified melee attack (scaled attack bonus, H d6 bludgeoning); never use class features, spell slots or intentional self-harm. The Ghost cannot be directly targeted while possessing except by applicable expulsion or turning effects.

End Possession on successful repeated save, duration expiry, host reaching 0 HP, Ghost voluntarily ending it as a bonus action, applicable Turn Undead/exorcism, or the existing music-box counterplay when the possessing Ghost hears it within range. Reappear in accessible unoccupied space within 5 ft. The released hero is immune for the encounter. Track one concurrent Possession across all Ghosts; respect recharge 6, changing to 5–6 only at L20. No extra control or extended duration.

##### Twist presentation

- **1–2, Lights out:** The north doorway's glow fails. Apply normal darkness and darkvision until legitimate light is produced. Heroes may relight, coordinate or remain in darkness to search for the alcove. No extra damage or automatic attack.
- **3–4, She wants a friend:** “You look nice. Will you stay with me?” One Ghost prioritizes a visible hero for its first available Play with Me at L2+ or Possession at L10+, respecting profile limits. At L1 it approaches and asks to play; no extra action.
- **5–6, Playtime:** Toys sing in distorted voices. Mark the designated haunted toy at column 4, row 6. A hero starting a turn adjacent makes the existing scaled Wisdom save or dances in place with speed 0 until the start of their next turn. At most one save per hero per turn across toys. A hero may spend an action silencing or moving the toy away. Not every toy is hazardous; speed 0 is not incapacitation, restraint or a prohibition on attacks.

#### 6. Defeat and Essence of Terror

The Essence is trapped in the toy crate in the hidden south-east alcove, columns 10–11, rows 13–14, behind the secret door (step 3). Inside is a snow globe that holds the Ghosts' final scream; shaking it makes creatures within 10 ft. shiver narratively.

- **Release:** a hero next to the crate spends an action and opens it with an Investigation check, DC 10 + floor(L/4) (the easy DC). On a failure the lid sticks; they can try again.
- Heroes can do this at any time during the visit, before, during or after the fight.
- Nobody leaves until all the Ghosts are cleared: a hero who goes out through the north opening or the south door earlier is returned to the nearest open square just inside it (column 8, row 2 below the north opening; columns 8–9, row 15 in the south gap). The DM can lift the seal.
- **Won when:** Every rolled monster and active hostile summon is defeated, destroyed, permanently banished or otherwise removed according to its profile, with all applicable return abilities resolved. Temporary control, tactical retreat and releasing the Essence do not count as victory. Ending a Possession or Etherealness does not defeat a Ghost, and a possessed hero is never a foe. If you lift the seal and the group leaves before that, the group has failed: no Essence, no candy roll and no short rest.

Award one Essence of Terror per successful committed group roll, not per monster. Resolve containment at reunion (see [[Essence]]).

##### Discover the snow globe

> The hidden passage opens into a forgotten storage room. A worn teddy bear rests in a crate of abandoned toys. Beneath them, something catches the light: a snow globe containing a miniature figure surrounded by mist.

Use the existing darkness-door procedure, then spend an action beside the crate (columns 10–11, rows 13–14) and make the easy Investigation release check. Failure leaves the lid stuck; another attempt is allowed.

> *On release:* The mist swirls and a silent scream seems briefly audible. The tiny figure vanishes. This is the Essence of Terror.

Shaking the globe makes creatures within 10 ft. shiver narratively, not take damage, become frightened or activate Fear. Release before, during or after combat is permitted but is not victory, and it is not a separate condition for the reward (ruling, design review 2026-12-15). Ensure every Ghost is cleared before awarding one Essence per successful committed group roll. Resolve containment at reunion with the existing DC 15 Wisdom save or voluntary absorption; retain the once-per-day Fear power, ghostly shimmer around the shadow, corruption and duplicate rules.

#### 7. Clue and return

- Clue: reveal the next ordered clue only on a new highest unique bottled milestone. It arrives through the drawing or the music-box paper.
- Exit: the closet opens onto the mansion hall: the glowing north opening, columns 8–9, row 1. It stays sealed until every Ghost falls (step 6). The rocking horse continues to rock after departure, audible down the corridor.
- Do: return to [[00 Start]] and follow [[Dungeon Master's Guide]] for reunion, rewards and the clock.

> *On final defeat:* The final Ghost pauses. “Is the game over?” Before you can answer, the spirit fades. The piano plays one final note and the northern curtains draw apart, revealing the entrance hall.
>
> *Closing cliffhanger:* As you leave, the rocking horse begins moving again. Back and forth. A familiar voice whispers, “Come back soon.”

Reveal only the earned ordered clue through the drawing or music-box paper without another mandatory check. If the milestone is confirmed at reunion, use the established clue fallback.

> *Alistair on return:* “Some fears never truly leave us, honored guests. They merely learn to wait.”

His reaction is atmospheric, not a revelation of his relationship with the mansion. Reconcile Essence, clues, candy, advancement, resurrection and eligible rests in established reunion order; close the shared expedition round once.

#### 8. Repeat and simultaneous visits

- **Matching destinations:** sum matching D4 quantities. Every group enters by the south gap.
- **Repeat visits:** roll fresh quantities. Furniture and favorite object placements rearrange within accessible squares. Ghosts remember previous games; the rocking horse moves before the door opens. A repeated twist effect advances to the next distinct effect, wrapping. Familiar trap checks have advantage.
- **Repeat-only hard trap — haunted jack-in-the-box:** add one telegraphed hard trap. Not drawn on the map: place a token at column 11, row 4, near the north-east cabinet. It springs open (Wisdom save DC 14 + floor(L/2), H d10 psychic, half on success; once).
- No bonus attacks or elite minions. Follow [[Dungeon Master's Guide]] for death, reunion, milestones and shared clock.

##### Repeat-visit presentation

> Before the door opens, the familiar rocking horse sounds. “You came back!” The toys seem to have changed places. “This time, I'm hiding them somewhere better.”

Retain existing repeat rearrangement of movable furniture and favorite-object props on accessible squares. Record new positions before revealing the encounter, update search hints, and preserve permanent walls, major printed furniture, hidden doorway and original artwork. No additional obstacles or altered permanent geometry. Fresh quantities, locked level, familiar-trap advantage and distinct twist substitution remain unchanged.

**One Last Surprise** is the thematic name for the existing repeat-only haunted jack-in-the-box, not a second trap. Place its token at column 11, row 4, near the cabinet. Telegraph a slowly turning handle and distorted melody. A hero deliberately opening the armed box or operating its handle triggers its existing hard Wisdom save (DC 14 + floor(L/2)): H d10 psychic on failure, half on success. One activation per visit; no additional condition. Ordinary observation or walking nearby does not trigger it. Heroes can heed the warning and leave it alone. No extra repeat hazard.

### Map — tactical staging

**Encounter identity:** Search the haunted furniture and interrupt the Ghost's play.

North is the top of the map. Place props and monsters on reachable grid squares; solid terrain blocks movement, and cover applies when it obstructs an attack. Printed scenery is not an extra combatant. These staging notes use the existing scaling, traps, twists, repeat rules, clue milestones and Essence awards, not additional mandatory checks or damage.

| Visible feature | DM staging and interaction |
|---|---|
| South gap (columns 8–9, rows 13–15), glowing north opening (columns 8–9, row 1) | Enter by the south gap. The closet door back to the hall is the glowing north opening. Neither is locked. |
| North-west piano and stool (columns 5–7, rows 2–5) | Place music box token beside furniture (column 7, row 5). |
| West recessed table (column 3, rows 6–8), south-west desk (columns 5–7, rows 12–13) | Place doll near west table (column 4, row 7) and drawing beneath south-west desk (column 6, row 13), adapting the described fallen furniture to what is drawn. |
| North-east cabinet (columns 11–13, rows 2–3), east stairs (columns 13–15, rows 8–10) | Spots for the repeat-visit jack-in-the-box (column 11, row 4) and spare search props; the stairs do not lead to another floor. |
| Central circular mark (columns 8–9, rows 7–9) and scattered chairs | Haunting focal point; debris/cover as appropriate. |
| Printed spectral figures (columns 3–4, rows 9–12 and columns 14–15, rows 6–8) | Scenery, not extra Ghosts. |
| South-east alcove (columns 10–15, rows 12–15) | Walled room behind the secret door; see step 3. The toy crate inside (columns 10–11, rows 13–14) holds the Essence (step 6). |

**Run at the table:** Place rolled Ghosts near printed spectral figures on open squares. Use existing Hide and Seek checks and music-box counterplay; no compulsory puzzle. For Playtime mark the designated haunted toy by the west furniture. Snow globe in the toy crate in the hidden south-east alcove (columns 10–11, rows 13–14), released at any time; clue via drawing or music box only at earned milestone.

### Encounter setup

Use [[Ghost]] and [[Dynamic Monster Profiles]]. One D4 per committed group, sum matching quantities, no group-size discount. Each group rolls a twist; identical effects apply once.

- **Lair twist (roll 1d6):**

| d6 | Twist |
|---|---|
| 1–2 | **Lights out:** the north opening's glow fails and the room goes fully dark. Normal darkness applies until light is produced; darkvision works according to 2014 rules. |
| 3–4 | **She wants a friend:** one Ghost prioritizes a visible hero for its first available Play with Me (L2+) or Possession (L10+) action, respecting range, saves, recharge and immunity. At L1 it approaches and asks to play; no extra action. |
| 5–6 | **Playtime:** the toys sing. Any hero starting their turn adjacent to a designated haunted toy makes a scaled Wisdom save or dances in place (speed 0) until start of their next turn. At most one save per turn across toys; a hero may use an action to silence or move a toy away. |

Size: 16 x 16 squares
Essence: columns 10–11, rows 13–14, behind a hidden door
Windows: 2

### Tokens on this page

| Token | Represents | Layer | GM notes |
|---|---|---|---|
| Music box | Favorite object | objects | Hidden. Column 7, row 5. |
| Doll | Faceless doll | objects | Hidden. Column 4, row 7. |
| Drawing | Hidden drawing | objects | Hidden. Column 6, row 13. |
| Rocking horse | Rocking horse (optional) | objects | Drawn on the map at columns 11–12, rows 9–10; a token is only needed to move it. |
| Snow globe | Essence of Terror | objects | Hidden in the toy crate. Columns 10–11, rows 13–14. |

---

## 07 Witch Ritual Chamber

Canonical source: [[07 Witch Ritual Chamber]].

**VTT checkpoint:** After the expedition rolls, move the committed group to this map and build once. Use the room-specific checks, monster card and initiative for the actions below. Track any counterplay manually or with the Story checklist. Confirm completion before returning the group to the hall.

**Monster:** [[Witch]] · **Essence:** Essence of Witchcraft

![07 Witch Ritual Chamber map](../Lairs/images/07%20Witch%20Ritual%20Chamber%20map.jpg)

![[Witch.webp|320]] ![[Witch token.png|120]]

### Scene — DM runbook

**DM only.** D20 result 7 leads here. The map is 18 squares across and 18 rows down. Positions below are written column, row: column 1 is the left edge, row 1 is the top, north is the top. L locked average hero level; H = ceil(L/2). Use [[Story & Rules/Storyline|Storyline]], [[Lair Scaling]] and a fresh note from [[Lair Run]]. Place props on accessible squares; do not assume printed positions.

#### 1. Before opening the door (in the entrance hall)

- Do: take the group plan and the rollers before the Devil's Die is rolled. Lock L and work out H.
- Do: roll one D4 of [[Witch]] per committed group; sum matching quantities. No party-size reduction.
- Do: each group rolls one twist on the D6 table in the encounter setup below, before you reveal the room. Identical effects apply once.
- Do: work out the DCs. Ingredient Arcana or Nature DC 12 + floor(L/3), which is the medium DC. Cauldron AC 12, HP 10 + 2L.
- Do: place the cauldron token on the drawn cauldron and the three ingredient tokens (steps 2 and 3). The ingredients are not drawn on the map.

> *Optional portal transition:* The Devil's Die settles on seven. The carved Witch laughs. Green smoke escapes beneath the doorway, carrying the scent of herbs, burnt sugar and something unpleasantly sweet. Alistair steps back. “I would recommend declining anything she offers you to eat.”

Within the existing trust-dependent hint allowance, Alistair may offer: “A Witch is only as powerful as the magic protecting her” (ward); “Recipes are sometimes written to confuse the uninitiated” (ingredient interpretation); “Her books may prove more useful than your weapons” (recipe); “If her protections trouble you, consider their source” (cauldron); or “Never allow her to make something in your likeness” (Voodoo Effigy at L9+). No extra hint allowance.

#### Read aloud

Read this as the heroes come down the north steps.

> *Read aloud:* A stone ritual chamber glows around a pentagram altar; beside it bubbles a green cauldron. A little rubber duck bobs among herbs and mysterious ingredients. A pickled hand waves from a shelf. The Witch smiles: 'Fresh ingredients. Toes first, I think.'
>
> *Turn it down:* Labeled ingredients bubble beside a cauldron.

Picture check: the cauldron, the shelves of jars, the pickled hand, the toad and the brooms are drawn; the rubber duck is not: it bobs in the cauldron token. The hand, the toad and the brooms sit on the shelves of the walled south-east store (columns 14–17, rows 12–17), which has no way in: describe them glimpsed through a gap in its stones. The little iron gate at the foot of the south niche (columns 9–10, rows 16–18) belongs to the shrine; it is not a way out.

#### 2. Reveal the map and place the heroes

- Do: show the map. Place the heroes on the north steps, columns 8–10, rows 3–4.
- Say: the barred doorway behind them (columns 8–10, on the line between rows 2 and 3) has swung shut. It is closed, not locked, but remains supernaturally sealed against departure until every Witch is cleared (step 6).
- The chamber, so you can answer questions. The floor in play is columns 2–16, rows 2–16.

| Place | Columns, rows | What it is |
|---|---|---|
| North barred doorway and steps | door columns 8–10, row 2; steps columns 8–10, rows 3–4 | Entry. Three squares wide. |
| Pentagram altar | columns 8–11, rows 6–10 | A dark eight-sided slab with a chalk star. Low: heroes see over it. |
| Chalk circle | columns 6–13, rows 5–11 | A white ring around the altar. Open floor. |
| Cauldron | columns 8–10, rows 10–11 | A big iron cauldron of green brew, drawn below the altar inside the chalk circle. Place the cauldron token on it (column 9, row 11). The return trapdoor is beneath it (not drawn). |
| South table | columns 7–12, rows 13–14 | A long stone table with two open books (columns 8–9, row 13 and columns 10–11, row 13). Low obstacle. |
| West slab steps | columns 2–5, rows 8–10 | Long stone slabs rising toward the west grate. One candle at column 3, row 9. |
| West grate | column 1, rows 8–10 | Barred, like a window into darkness. Heroes can see through it. Not an entrance. |
| East grate | column 17, rows 8–10 | Barred, like a window into darkness. Heroes can see through it. Not an entrance. |
| East pedestals | column 13, rows 8–9 and column 15, rows 8–9 | A skull and a pale crystal globe on round stands. (DM: the crystal globe at column 15, rows 8–9 matters, step 6; do not single it out.) |
| Ring stands | column 5, rows 5–6; column 13, rows 5–6; column 5, rows 11–12 | Three round dark stands, each with lit candles. |
| East stain | columns 12–13, row 11 | A dark red patch beside the cauldron. Deals no damage. |
| Candle corners | north-west columns 2–5, rows 2–5; north-east columns 14–17, rows 2–5; south-west alcove columns 2–4, rows 13–17 | Candles, skulls, jars and bones. Bright light and clutter. The south-west alcove is walled, open at its north-east corner (column 4, row 13). |
| South-east store | columns 14–17, rows 12–17 | A walled store with no way in: shelves of jars, the pickled hand, the toad in a jar and two brooms. Scenery. |
| South niche | columns 9–10, rows 16–17 | A small hooded figure in the wall behind a little iron gate. Not a door. |

- Light: the candles in the four corners are lit. The altar, the table and the north steps are dim.
- Do: stage the Witches around the altar and workspace. Good squares: column 11, row 11 (beside the cauldron); column 6, row 8 (west side); column 14, row 7 (by the east pedestals); column 9, row 5 if there is a fourth. Preserve access to the books and the cauldron.
- Players may: talk to the Witch, read the books, look for ingredients, go for the cauldron, or attack.

> *Optional expanded arrival:* You descend into a chamber illuminated by dozens of candles. A pentagram marks an octagonal stone altar, surrounded by chalk symbols. Below it, a black iron cauldron bubbles with green liquid. Shelves overflow with strange jars and dried herbs. Two open spellbooks rest on a nearby table. A Witch turns toward you. “Oh, wonderful! Fresh ingredients have arrived. Toes first, I think.”
>
> *Turn it down:* A Witch tends a bubbling cauldron beside labeled ingredients.

Allow observation, conversation and investigation before hostilities under the existing initiative rules. For merged encounters exceeding four Witches, place remaining rolled creatures on distinct reachable open floor near the workspace and perimeter, clear of arrival squares, solid props and essential approaches to books, ingredients, cauldron and globe. Retain full individual HP; no extra creatures.

#### 3. Exploration: the Recipe

- **The Recipe:** the spellbook on the south table (columns 8–9, row 13) lists 'Eye of newt, tooth of child, hair of the one who smiles the wild.'
- Do: use harmless labeled prop substitutes; do not require harming a creature. They are not drawn on the map: place a token for each.
  - Newt-shaped bead: column 4, row 4 (north-west candle corner).
  - Tooth-shaped candy: column 16, row 4 (north-east candle corner).
  - Ribbon from a smiling mask: column 4, row 12 (at the mouth of the south-west alcove).
- Players may: identify each using Arcana or Nature DC 12 + floor(L/3), or correct interpretation without a roll. Then carry it to the cauldron and add it. One interaction action per attempt in combat.
- Resolve: adding three correct props removes the ward from every Witch.
- **Effigies:** place a visible doll when Voodoo Effigy succeeds; the linked hero can identify the tether without a check. Use the profile's object AC and HP.
- Brooms, jars, three-eyed toad and waving hand are atmospheric unless Double, Double animates an object. Cursed Confection never changes the permanent Tricks-or-Treats ledger.

##### Optional environmental investigations

Describe obvious features and readable text freely. Easy DC = 10 + floor(L/4); medium DC = 12 + floor(L/3); hard DC = 14 + floor(L/2). Failed optional checks provide no further information, not automatic damage. These discoveries do not replace ingredient identification, disabling or Essence release checks; keep ordered clue restrictions.

| Feature | Optional check | Discovery |
|---|---|---|
| Pentagram altar | Intelligence (Arcana), medium | Its connection to the ritual ward. |
| Chalk circle | Intelligence (Arcana), easy | Protective magical symbolism. |
| Cauldron | Intelligence (Arcana), medium | The source of the Witches' spell-save protection. |
| Western recipe book | Intelligence (Investigation), easy if uncertain | Existing ingredient riddle; give readable text freely. |
| Eastern spellbook | Intelligence (Arcana), easy | Ritual notation, not extra spells or treasure. |
| Northwest supplies | Intelligence (Nature), easy | Ordinary herbs and harmless prop substitutes. |
| Northeast supplies | Intelligence (Investigation), easy | Confectionery and labeled containers. |
| Southwest alcove | Wisdom (Perception), easy | Discarded fabric and decorative ribbons. |
| Skull pedestal | Intelligence (Religion), easy | Ceremonial symbolism. |
| Crystal globe | Intelligence (Arcana), medium | A magical binding; does not release the Essence. |
| Southern shrine | Intelligence (Religion), easy | Ceremonial imagery behind the gate. |
| East stain | Intelligence (Investigation), easy | Old stain; no inherent damage. |
| Sealed southeast store | Wisdom (Perception), easy | Waving hand, toad and brooms glimpsed through the existing gap. |

##### Run the recipe

Read the existing riddle verbatim: “Eye of newt, tooth of child, hair of the one who smiles the wild.” Give environmental hints: glass beads among dried herbs (newt-shaped bead, C4 R4); oddly shaped sweets (tooth-shaped candy, C16 R4); a discarded smiling mask with ribbon (C4 R12). These are harmless placed props, never require harming creatures, and do not consume the permanent candy ledger. Players can deduce the correct interpretation without a roll or use the existing medium Arcana or Nature identification check. Track each correct prop added to the cauldron separately; any order works. Carry props to the cauldron and use the existing one interaction action per attempt in combat. Failed identification alone does not trigger an eruption.

When all three are added, describe the protective threads of light fading. The ward is removed from every Witch, but the cauldron remains active. The recipe is optional: heroes may disable or destroy the cauldron instead, or fight without removing the ward. No additional Essence or automatic victory.

##### Ritual workspace and scenery

Describe green light threading between altar, chalk circle and brew. Examining symbols may explain the ward; stepping inside the circle does not automatically harm or impose conditions. Erasing chalk or attacking the altar is ordinary object adjudication, not a new automatic ward-removal procedure. Use the low altar and south table for cover only where they obstruct attacks. The western book contains the recipe and earned family-tree clue; the eastern book contains atmospheric ritual notation. Neither gives extra spells, slots or items. Conceal family-tree names and marginalia until the earned milestone.

Candles may be manipulated under ordinary lighting rules. West steps provide positioning, not automatic high-ground advantage. The side grates permit sight through bars but are not exits. The southwest alcove is accessible through its existing opening; the southeast store is not. The gated shrine is scenery, not a passage. The rubber duck is a placed atmospheric cauldron prop. The hand, toad and brooms are scenery unless an existing unlocked animation ability affects an eligible accessible object; no additional combatants or encounters from scenery.

#### 4. Wrong ingredients and the cauldron (medium trap)

- **Wrong ingredient:** it erupts within 10 ft. (2 squares) of the cauldron; medium Dexterity save, H d8 acid on failure, half on success. A failed attempt does not block completion or combat.
- **Cauldron:** AC 12, HP 10 + 2L, immune to poison and psychic.
  - Players may: attack it. Damage to 0 disables it, stops the ward, spill hazards and Cauldron of Misfortune.
  - Players may: alternatively an adjacent hero may spend an action on a medium Arcana or Athletics check to safely disable it; failure triggers one recipe eruption.
  - One Witch may spend an action drinking a potion once per encounter, restoring L HP if the cauldron is active. This is not automatic regeneration.

##### Telegraph and distinguish the cauldron options

> The brew bubbles violently as the ingredient approaches. The Witch smiles. “Are you quite certain that belongs in there?”

Only adding a wrong ingredient to the active cauldron or failing the existing safe-disable check triggers the standard eruption: creatures within 10 ft. make the medium Dexterity save, H d8 acid on failure, half on success. Looking at a wrong ingredient or failing identification does not trigger damage. Heroes can reposition before an attempt using ordinary movement and actions.

| Effect | Complete recipe | Disable or destroy cauldron |
|---|---|---|
| Remove ward from all Witches | Yes | Yes |
| Stop Bubbling Over and recipe eruptions | No | Yes |
| End Cauldron of Misfortune | No | Yes |
| Prevent cauldron-dependent potion healing | No | Yes |
| Block Essence release or return trapdoor | No | No |

For safe disabling, an adjacent hero spends an action and makes the existing medium Arcana or Athletics check; failure triggers one eruption. Alternatively attack the cauldron (AC 12, HP 10 + 2L, immune to poison and psychic); 0 HP disables it. Track active/disabled state independently from ward state. One Witch may spend an action drinking a potion once per encounter, restoring L HP while the cauldron is active; no automatic regeneration. The standard eruption, initiative-20 spill and L15 cursed zone remain distinct effects.

#### 5. Combat

- Do: roll initiative when hostilities begin.
- Combat: D4 Witches, locked [[Witch]] profile, restricted spells, one spell or attack per action. No automatic minions. Enforce shared control and Counterspell limits. The cauldron ward provides counterplay; breaking it does not award extra Essence.
- Witch moves: keep the altar between themselves and the heroes; back into the candle corners.
- Cover: nothing in the room is tall. The altar and the table give cover only when they obstruct an attack.
- Twists: apply the rolled twist from the encounter setup. For Bubbling over, mark the spill line on the east stain and open floor: columns 12–14, row 11. The stain alone does not deal damage.

##### Witch dialogue and bargains

| Hero action | Witch response |
|---|---|
| Greets her | “Such polite ingredients!” |
| Asks about the cauldron | “A little of this, a little of that, and a great deal of magic.” |
| Asks about the recipe | “Surely someone here knows how to read.” |
| Requests the Essence | “Knowledge always comes with a price.” |
| Offers a bargain | “And what are you willing to give me?” |
| Finds a correct ingredient | “Clever little thing, aren't you?” |
| Adds a wrong ingredient | “Oh dear. That was expensive.” |
| Removes the ward | “You've ruined my protections!” |
| Attacks the cauldron | “Leave my beautiful brew alone!” |
| Asks about the hand | “It used to be much more helpful.” |
| Threatens her | “Let's see how brave you are without your magic.” |

Optional medium Wisdom (Insight) identifies deceptive intentions; medium Charisma (Persuasion) encourages recipe discussion; medium Charisma (Deception) conceals immediate intentions; easy Charisma (Performance) engages her theatrical behavior; medium Intelligence (Arcana) identifies applicable ward limitations. Failed checks yield no extra information or influence. Bargains are narrative deception, not new contracts, permanent curses, soul exchanges, sacrifices, rewards or alternate victory. No free combat turns or premature ordered clues.

##### Level-dependent tactics and spell budget

Use [[Witch]]: HP = 10 + 8L; AC = 11 + floor(L/3); attack bonus = 3 + H; spell save DC = 11 + floor(L/2); normal damage = (1 + floor(L/4))d8 + H. Apply shared Tricks after scaling. Each Witch retains full HP, speed 30 ft., one attack or spell per action at every level; no automatic multiattack. Keep the altar between attackers and the Witch where it offers cover, back toward candle corners, target isolated heroes, protect the workspace through legal actions and use Chill Touch against healing when appropriate. Do not interrupt recipe actions for free or grant extra attacks. When leveled uses run out, use cantrips, claws and unlocked non-spell abilities. Charmed immunity at L1, poison resistance L5, necrotic resistance L7, frightened immunity L9.

| L | Maximum spell level | Leveled uses per Witch |
|---|---|---|
| L1–2 | 1 | 2 |
| L3–4 | 2 | 3 |
| L5–6 | 3 | 4 |
| L7–8 | 4 | 4 |
| L9–12 | 5 | 5 |
| L13–16 | 5 | 6 |
| L17–20 | 5 | 7 |

Track a separate remaining-use counter and concentration effect for each Witch. Both the spell's unlock and maximum spell level must be satisfied. Cantrips and non-spell abilities do not spend leveled uses. All leveled casts including reactions spend one use, at base level only. No bonus-action spell in addition to another leveled spell. Use the profile's 2014 spell rules, scaled attack/DC, damage caps (H d10 per affected creature per turn, 2H d10 for applicable once-per-encounter major effects, or smaller original dice), explicit Hex rule and nonstacking same-name zones. Only one active hard-control spell or ability across the encounter; no second until it ends. Save-based ongoing control lasts at most one minute with repeat saves at the end of each target's turn, including Polymorph and Dominate Person. Preserve the Polymorph beast CR 1 maximum and other profile restrictions. At most one Counterspell across all Witches per round. No instant death or unapproved spells.

At L1 use claws, Chill Touch, minor cantrips, ward and eligible spells; L2 Cursed Confection (no candy ledger change); L3 Hex and Witch Bolt; L5 Mirror Image, Hold Person and Invisibility; L6 Curse of Weakness; L7 Witch's Flight and Fly; L9 Voodoo Effigy; L10 Counterspell; L11 Fear, Polymorph and Phantasmal Killer; L13 Double, Double; L14 Nightmare Touch; L15 Cauldron of Misfortune and Cloudkill; L17 Cursed Resistance; L18 Legendary Flight; L19 Coven of Shadows and Dominate Person; L20 Mistress of Witchcraft. Respect profile range, saves, concentration, action costs, recharge and shared limits.

##### Tangible magical counterplay

**Voodoo Effigy (L9):** Once per encounter, link a doll within reach to a visible hero within 60 ft. on a failed scaled Wisdom save. Place a visible doll token (AC 10, HP 5 + H); the linked hero identifies the tether without a check. Later actions require the caster within 60 ft. of both doll and hero, using the existing scaled Wisdom save (H d8 psychic, half on success). Destroying the doll, remove curse, caster defeat or encounter end breaks the link. Moving out of applicable range prevents subsequent damage while the requirement is unmet, not automatic permanent unlinking. One active effigy across all Witches.

**Witch's Flight (L7):** Bonus action, recharge 5–6, spectral broom fly speed 60 ft. for up to one minute; no reactivation while active. Respect chamber boundaries and movement; Fly spell separately costs a use.

**Counterspell (L10):** Reaction, base third level, costs one leveled use; one across Witches per round.

**Double, Double (L13):** Use existing action and the [[Lair Scaling#Summoned ally stats|shared summoned-ally stats]] to animate one eligible unattended accessible chamber object, such as a jar or broom prop. One active summoned object across the encounter, no recursive summons or Essence; no access through the sealed store.

**Cauldron of Misfortune (L15):** Once per encounter while within 30 ft. of active cauldron, use an action to create a marked 15-ft-radius zone centered within 30 ft., concentration up to one minute. On first entry on a turn or starting a turn there, scaled Constitution save, H d8 poison on failure, half on success. One exposure per turn across Witch zones and one such zone per encounter. Heroes may leave the area, break concentration or disable the cauldron, which ends the zone. Completing the recipe alone does not end it.

**Cursed Resistance (L17):** At 0 HP use the existing trait to remain at 1 HP and teleport to accessible unoccupied space within 30 ft., or remain in place if none. Once per encounter per Witch, twice at L20. Resolve before counting defeat. Legendary Flight (L18) is movement only, with flight requiring active flight; Coven of Shadows (L19) retains its shared round limit or lone-Witch temporary HP option. Do not grant extra attacks or spells.

##### Twist presentation

- **1–2, Bubbling over:** Telegraph rising brew and mark the existing spill line at columns 12–14, row 11. On initiative 20 resolve the existing 10-ft line and scaled Dexterity save, H d6 acid on failure, half on success. The stain alone is harmless. Disabling the cauldron stops spills; the recipe alone does not.
- **3–4, Hexed:** “You're particularly interesting. I think I'll start with you.” At L3+ one Witch starts with Hex on the highest-Charisma hero if within normal range and concentration requirements. Deduct one leveled use from that Witch before combat. At L1–2 use only the harmless illusory omen.
- **5–6, Recipe card:** Correct labels and recipe are visible among the books; no identification checks. All three props still must be added to remove the ward. The Witch knows the heroes saw the recipe. No automatic ward removal.

#### 6. Defeat and Essence of Witchcraft

The Essence is trapped in the crystal globe on its stand by the east pedestals, column 15, rows 8–9. Inside is purple smoke in a jar that resembles a screaming face.

- **Release:** a hero next to the globe spends an action on a medium Arcana check to undo its binding, then breaks the globe. On a failure the glass will not crack; they can try again.
- Heroes can do this at any time during the visit, before, during or after the fight.
- Nobody leaves until all the Witches are cleared: a hero who goes up through the north doorway earlier is returned to the nearest open square just inside it, columns 8–10, row 3; a hero who drops through the trapdoor earlier is returned to the nearest open square beside it, column 11, row 11. The DM can lift the seal.
- **Won when:** Every rolled monster and active hostile summon is defeated, destroyed, permanently banished or otherwise removed according to its profile, with all applicable return abilities resolved. Temporary control, tactical retreat and releasing the Essence do not count as victory. Cursed Resistance must be resolved where it is unlocked. If you lift the seal and the group leaves before that, the group has failed: no Essence, no candy roll and no short rest.

Award one Essence of Witchcraft per successful committed group roll. Resolve containment at reunion (see [[Essence]]).

##### Discover the crystal globe

> Purple smoke swirls inside a pale globe on the eastern pedestal, occasionally forming the outline of a screaming face. Tiny sparks travel across the glass.

Use the existing action beside the globe at column 15, rows 8–9 and medium Arcana release check. On failure the glass remains intact; another attempt is allowed.

> *On release:* The globe cracks, revealing the jar of swirling purple smoke. Arcane symbols seem to form within it. For a moment, unfamiliar magic seems understandable. This is the Essence of Witchcraft.

Release before, during or after combat is permitted but does not constitute victory. Ensure every Witch is cleared (including applicable Cursed Resistance) before a successful reward; releasing the Essence is not a separate condition (ruling, design review 2026-12-15). Award one Essence per successful committed group roll, not per Witch. Resolve the existing DC 15 Wisdom containment save or voluntary absorption at reunion. Preserve learning one additional spell from any school, first level or lower, and eyes sparkling with arcane energy. Do not infer unlimited castings, extra slots or unrestricted spellcasting; defer unresolved casting-resource interpretation to authoritative [[Essence]] rules.

#### 7. Clue and return

- Clue: the spellbook family tree (south table, columns 8–9, row 13) can deliver the next ordered clue only at the appropriate highest unique bottled milestone; conceal names and marginalia until then. Never reveal former guests or Alistair's history prematurely.
- Exit: the trapdoor beneath the cauldron (column 9, row 11) returns to the hall whether the cauldron is active or disabled. It is not drawn on the map. It stays sealed until every Witch falls (step 6). The pickled hand slips out and follows unnoticed as a narrative beat, not a hostile token.
- Do: return to [[00 Start]] and follow [[Dungeon Master's Guide]] for reunion, rewards and the clock.

> *On final defeat:* The last Witch staggers. “My beautiful magic...” The candles flicker and the chamber falls silent. Beneath the cauldron, the outline of a hidden trapdoor appears, leading to the familiar entrance hall.

The return trapdoor remains at column 9, row 11, available after all Witches fall whether the cauldron is active or disabled. Allow the established return without an extra mandatory movement puzzle. The pickled hand slips out and follows unnoticed as the existing narrative cliffhanger, not a hostile token. Deliver the earned ordered clue through the western spellbook family tree only at the applicable milestone, without another mandatory check; use the existing reunion fallback if confirmed after returning.

> *Alistair on return:* “Knowledge can be a wonderful gift, honored guests. Unfortunately, knowledge and wisdom are not always the same thing. Be certain you understand what you are choosing.”

Reconcile Essence, clues, candy, advancement, resurrection and eligible rests under the established reunion order; close the shared expedition round once.

#### 8. Repeat and simultaneous visits

- **Matching destinations:** sum matching D4 quantities. Every group enters by the north doorway; it is the only way in.
- **Repeat visits:** roll fresh quantities; a repeated twist effect advances to the next distinct effect, wrapping. Ingredients change places and labels become misleading, but clues remain fair. Familiar trap checks have advantage.
- **Repeat-only hard trap — Cursed Ingredient Cabinet:** add one telegraphed hard trap. Not drawn on the map: place a token at column 12, row 12, beside the walled south-east store. Its protective seal warns of the eruption (Dexterity save DC 14 + floor(L/2), H d10 acid, half on success; once).
- No bonus attacks or elite minions. Follow [[Dungeon Master's Guide]] for death, reunion, milestones and clock.

##### Repeat-visit presentation

> The Witch looks up from her cauldron. “Back again? How delightful.” Several ingredient containers have been rearranged. “I do hope you weren't planning to use the same recipe.”

The recipe remains unchanged. Rearrange the three placed ingredient props on accessible squares, document their positions before revealing the room, and adapt hints to misleading labels while keeping physical clues fair. Do not alter permanent artwork or move essential fixed objectives. Retain fresh quantities, familiar-trap advantage and distinct twist substitution.

**Forbidden Ingredients** is the thematic name for the existing repeat-only Cursed Ingredient Cabinet, not a second trap. Place its token at column 12, row 12 outside the inaccessible southeast store. Telegraph a glowing protective seal and green liquid seeping around its doors. A hero deliberately opening the armed cabinet or breaking its seal triggers the existing hard Dexterity save (DC 14 + floor(L/2)), H d10 acid on failure, half on success. Once per visit; no extra condition. Ordinary observation or passing nearby does not trigger it. Heroes may avoid it. No additional repeat hazard.

### Map — tactical staging

**Encounter identity:** Break the ritual ward through ingredients or the cauldron.

North is the top of the map. Place props and monsters on reachable grid squares; solid terrain blocks movement, and cover applies when it obstructs an attack. Printed scenery is not an extra combatant. These staging notes use the existing scaling, traps, twists, repeat rules, clue milestones and Essence awards, not additional mandatory checks or damage.

| Visible feature | DM staging and interaction |
|---|---|
| North barred doorway (columns 8–10, row 2) and steps (columns 8–10, rows 3–4) | Entry. Closed, not locked. The west and east grates (column 1 and column 17, rows 8–10) are barred and are not entrances. |
| Central octagonal pentagram altar (columns 8–11, rows 6–10) | The cauldron is drawn below it (columns 8–10, rows 10–11): place the cauldron token on it at column 9, row 11. |
| South table and open books (columns 7–12, rows 13–14) | Recipe and clue; place labeled ingredients near table/perimeter. |
| Perimeter candles, skulls and jars (the corners) | Lighting and atmosphere; place repeat cabinet token beside the walled south-east store (column 12, row 12). |
| East bloodstain and open floor (columns 12–13, row 11) | Mark spill line here when Bubbling Over applies; stain alone does not deal damage. |
| West slab steps (columns 2–5, rows 8–10) | Raised stone slabs; scenery. |
| East pedestals (column 13, rows 8–9 and column 15, rows 8–9) | The crystal globe at column 15, rows 8–9 holds the Essence (step 6). |

**Run at the table:** Stage Witches around altar/workspace; preserve access to books and cauldron. The heroes can work out the recipe, roll the ingredient checks or disable the cauldron, as the scene describes. Effigies use tokens. Essence jar in the crystal globe by the east pedestals (column 15, rows 8–9), released at any time; the return trapdoor opens beneath the cauldron token once every Witch falls; no additional attacks from scenery.

Heights: the north entry steps (columns 8–10, rows 3–4) and the west slab steps (columns 2–5, rows 8–10) rise 5 ft; the central pentagram altar (columns 8–11, rows 6–9) is a 3 ft dais that a Medium creature can see over.

### Encounter setup

Use [[Witch]] and [[Dynamic Monster Profiles]]. One D4 per committed group; sum matching quantities. No party-size reduction. Each group rolls one twist; identical effects apply once.

- **Lair twist (roll 1d6):**

| d6 | Twist |
|---|---|
| 1–2 | **Bubbling over:** on initiative 20, active cauldron spills in one telegraphed 10-ft line; scaled Dexterity save, H d6 acid on failure, half on success. Disabled cauldron stops spills. |
| 3–4 | **Hexed:** one Witch starts with Hex on highest-Charisma hero if L3+, within normal range and concentration; consumes one spell use. At L1–2 harmless illusory omen instead. |
| 5–6 | **Recipe card:** correct ingredient labels and recipe visible; no identification checks, still requires adding ingredients. Witch knows heroes saw it. |

Size: 18 x 18 squares
Essence: column 15, rows 8–9
Windows: 2

### Tokens on this page

| Token | Represents | Layer | GM notes |
|---|---|---|---|
| Cauldron | Green cauldron and return trapdoor | objects | Column 9, row 11, on the drawn cauldron. |
| Ingredient | Bead, candy and ribbon | objects | Column 4, row 4; column 16, row 4; column 4, row 12. |
| Jar | Essence of Witchcraft | objects | Inside the crystal globe, column 15, rows 8–9; place it when the globe is broken. |

---

## 08 Grim Reaper Crossroad

Canonical source: [[08 Grim Reaper Crossroad]].

**VTT checkpoint:** After the expedition rolls, move the committed group to this map and build once. Use the room-specific checks, monster card and initiative for the actions below. Track any counterplay manually or with the Story checklist. Confirm completion before returning the group to the hall.

**Monster:** [[Grim Reaper]] · **Essence:** Essence of Mortality

![08 Grim Reaper Crossroad map](../Lairs/images/08%20Grim%20Reaper%20Crossroad%20map.jpg)

![[Grim Reaper.webp|320]] ![[Grim Reaper token.png|120]]

### Scene — DM runbook

**DM only.** D20 result 8 leads here. The map is 26 squares across and 26 rows down. Positions below are given as column, row: column 1 is the left edge, row 1 is the top. North is the top of the map.

#### 1. Before opening the door (in the entrance hall)

- Lock L from the average hero level. H = ceil(L/2).
- Roll one D4 of Reapers per committed group. Sum matching quantities. There is no group-size discount.
- Each group rolls one twist on the table in Encounter setup. Identical effects apply once.
- Work out the medium DC: 12 + floor(L/3).
- Place the props before the heroes see the room:
  - **Hourglass:** drawn on the map: it stands at the centre of the round dial, columns 13–14, rows 11–14. Place a token at column 13, row 13.
  - **Three seals:** not drawn on the map: place tokens at column 8, row 7 (north-west court, below the tall headstone), column 18, row 6 (north-east court, below the headstone) and column 8, row 21 (south-west court, beside the two urns).
  - **Consecrated stones:** drawn on the map: the circle of light on the flat slab at column 20, row 19, beside the standing headstone in the south-east court.
  - **Road markers:** no signs are drawn on the map. Label the four roads yourself (step 2).

> *Optional portal transition:* The Devil's Die settles on eight. The carved Reaper lowers its scythe. A bell tolls beyond the doorway, followed by the quiet movement of falling sand. Alistair stops smiling. “Time is a valuable thing, honored guests. I suggest you do not allow him to convince you that yours has already expired.”

Within the existing trust-dependent hint allowance, Alistair may offer: “Even death cannot endure certain kinds of light” (radiant vulnerability); “The hourglass measures more than sand, but less than eternity” or “Three bindings hold the passing moments together” (active Hourglass twist only); “Some ground remains sacred even to death itself” (consecrated square); or “A fallen companion is not necessarily a lost companion” (rescue). No extra hint allowance.

#### 2. Reveal the map / Read aloud

Show the map. Put the heroes at the bottom of the south road, columns 12–14, rows 25–26. They arrive through the open doorway at the south road end (columns 12–15, bottom edge of row 26). It is not physically locked and does not lock behind them, but the supernatural exit seal remains until every Reaper is cleared (step 6).

> *Read aloud:* Four roads stretch into darkness beneath a moon like a broken clock face. An enormous hourglass stands at their intersection. Each falling grain whispers a name. A cloaked figure steps forward, dragging a scythe across the stones. 'The house has borrowed your time. I have come to collect it.'
>
> *Turn it down:* Four roads vanish into moonlit fog.

Then tell the players what their heroes see, and name the roads:

| Place | Columns, rows | What to say |
|---|---|---|
| South road, Road of Return | columns 12–15, rows 18–26 | Where the heroes stand. A carved jack-o'-lantern grins at column 15, row 23. |
| North road, Road of Memory | columns 12–15, rows 1–8 | Runs off into darkness. |
| East road, Road of Regret | columns 19–26, rows 12–15 | Runs off into darkness. |
| West road, Road of Forgotten | columns 1–8, rows 12–15 | Runs off into darkness. |
| Round stone dial | columns 9–18, rows 9–17 | The crossing. Its rings and spokes look like a broken clock face, under a moon half lost in cloud. |
| Hourglass | columns 13–14, rows 11–14 | Towers over the crossing. It is visible, but its sand only counts down with the Hourglass twist. |
| Four stairs | columns 9–10 or 16–18, rows 9–10 or 16–18 | One beside each corner of the dial. Each is the way into a walled graveyard court. |
| Four courts | north-west (columns 3–10, rows 4–10), north-east (columns 17–24, rows 4–10), south-west (columns 3–10, rows 17–23), south-east (columns 17–24, rows 17–23) | Dead trees, headstones and urns behind low stone walls. In the north-west court a lone urn stands at column 4, rows 7–8 (DM: it matters, step 6; do not single it out). Two urns stand in the south-west court at column 9, row 20 and column 9, row 22. A tipped-over headstone lies in the south-east court at columns 18–19, rows 21–22, and a slab with a glowing circle at columns 19–21, rows 19–20. |

Heights: the four graveyard courts stand 3 ft above the roads, each reached by its own stair.

The north, east and west roads are closed at the map edge: nobody leaves that way. The low court walls block movement but not sight, so heroes on a road can see into the courts. To enter a court a creature must use its stair.

Ask the heroes what they do. Do not start combat until hostilities begin.

> *Optional expanded arrival:* Four stone roads stretch into moonlit darkness. Dead trees rise behind graveyard walls. Lanterns flicker despite the absence of wind. An enormous hourglass stands upon a circular stone dial. A carved pumpkin glows beside the road behind you. Across the intersection, a cloaked figure raises its head and drags a scythe across the stones. “The house has borrowed your time. I have come to collect it.”
>
> *Turn it down:* Four roads vanish into moonlit fog.

Allow conversation, investigation and route selection before hostilities, under the existing initiative trigger.

#### 3. Exploration and roleplay

- **Four roads:** tell the players the names: north Memory, east Regret, west Forgotten, south Return. Whispers and drifting souls are atmospheric, not automatic combatants. Do not invent personal history or reveal ordered campaign secrets.
- **A friendly soul:** only when the Friendly face twist applies, a lost soul offers one tactical hint about radiant damage, the hourglass or the consecrated stones. Invite the player to describe a familiar harmless figure, or use an anonymous soul. It is not a combatant and gives no extra reward.
- **Consecrated stones (column 20, row 19):** one 5-ft square with a visible glowing protective circle, beside the standing headstone at columns 21–22, rows 16–18 in the south-east court. The rest of the slab and the fallen stone at columns 18–19, rows 21–22 are plain scenery. A hero who studies the square makes a medium Religion check (DC 12 + floor(L/3)), or simply observes it if you prefer. On a success, tell them: Reapers standing there lose Aura of Dread and cannot use Reaping Soul or The Last Grain. On a failure it is not identified.
- **Cover:** the four tree trunks (column 5, row 6; column 23, rows 7–8; columns 4–5, rows 21–22; column 23, rows 22–23) and the three standing headstones (columns 7–9, rows 4–6; columns 18–19, rows 3–5; columns 21–22, rows 16–18) block movement and sight. The hourglass, the urns (column 4, row 8; column 9, rows 20 and 22), the fallen stone (columns 18–19, rows 21–22) and the court walls are low: they block movement, but heroes see and shoot over them.
- **Light:** the map is dim. The lanterns on the court posts and the jack-o'-lantern each give a little light (bright 5 ft, dim 10 ft).

##### The roads and courts

| Road | Atmosphere and optional character interaction |
|---|---|
| North — Memory | Faint voices recall happy moments. Invite a player to describe a harmless pleasant memory. |
| East — Regret | Whispers suggest alternate choices. Invite a player to describe a decision their character might reconsider. |
| West — Forgotten | Voices fade before their words can be understood. Invite a player to describe something their character wishes to remember. |
| South — Return | The familiar jack-o'-lantern glows through fog. Invite a player to describe what motivates escape. |

Participation is optional. Do not invent traumatic personal histories, deceased loved ones or unearned campaign revelations. Roads have no new mechanical effects. North, east and west remain closed at map edges; only the south road returns to the mansion.

Name the existing courts thematically without adding destinations or changing geometry:

| Court | Existing features and purpose |
|---|---|
| Northwest — Court of Memory | Dead tree, headstone, first seal, lone Essence urn. |
| Northeast — Court of Regret | Dead tree, headstone, second seal and applicable cover. |
| Southwest — Court of Forgotten | Dead tree, two ordinary burial urns and third seal. |
| Southeast — Court of Return | Standing and fallen headstones, dead tree, consecrated square and earned clue. No fourth seal. |

Use the existing stairs for court access and preserve impassable low walls, tall obstacles, cover and lighting. Lanterns and the pumpkin are ordinary illumination, not radiant damage. Ambient whispers, fog and drifting souls do not grant extra concealment, attacks or combatants.

##### Optional environmental investigations

Describe obvious features freely. Easy DC = 10 + floor(L/4); medium DC = 12 + floor(L/3); hard DC = 14 + floor(L/2). Failed optional checks give no additional information, damage or countdown advancement. Do not disclose ordered clues early.

| Feature | Optional check | Discovery |
|---|---|---|
| Central dial | Intelligence (Investigation), easy | Markings resemble a supernatural clock. |
| Hourglass | Intelligence (Arcana), medium | Recognize its magical function if the twist is active; otherwise no active countdown. |
| Dead trees | Intelligence (Nature), easy | Unnaturally lifeless wood. |
| Northwest headstone | Intelligence (Religion), easy | Funerary symbolism. |
| Northeast headstone | Intelligence (Investigation), easy | Worn, unreadable inscriptions. |
| Northwest urn | Intelligence (Arcana), medium | Faint magical presence; not an Essence release. |
| Southwest urns | Intelligence (Investigation), easy | Ordinary burial remains. |
| Consecrated circle | Existing medium Religion or direct observation | Identify existing suppression effect; no duplicate check. |
| Fallen headstone | Intelligence (History), easy | Old burial monument. |
| Lanterns | Wisdom (Perception), easy | Lit paths and darker areas. |
| Jack-o'-lantern | Intelligence (Investigation), easy | Familiar Halloween decoration. |
| Spectral voices | Intelligence (Religion), medium | Manifestations, not extra combatants. |
| Reaper | Intelligence (Religion), medium | Applicable profile weaknesses and defenses. |

##### Consecrated stones

> The glowing circle remains untouched by darkness. Its markings emit a gentle white light. As the Reaper approaches, its shadow seems to recoil.

The existing consecrated square is column 20, row 19 only. A Large Reaper counts as occupying it if any square of its legal footprint overlaps that square. While it does, suppress Aura of Dread (L6), Reaping Soul (L15) and The Last Grain (L19). A hero standing there is not automatically protected; no healing, AC bonus, immunity or suppression of other attacks. Heroes may lure or legitimately shove a Reaper onto it using normal size and forced-movement rules. The effect ends when the Reaper leaves the square.

##### Reaper dialogue

The Reaper speaks all languages and has telepathy 120 ft. Use its interest in mortality and borrowed time without revealing the mansion's secrets.

| Hero action | Reaper response |
|---|---|
| Greets it | “All living things greet me eventually.” |
| Asks whether they are dead | “Not yet.” |
| Asks about the mansion | “It has taken something that does not belong to it.” |
| Asks about Alistair | “Some debts cannot be settled with words.” |
| Requests passage | “Every road has a destination.” |
| Asks about the hourglass | “A measure of borrowed moments.” |
| Attempts a bargain | “You possess very little that time has not already claimed.” |
| Heals a companion | “A moment reclaimed. Nothing more.” |
| Disrupts a seal | “You interfere with forces you scarcely understand.” |
| Destroys the hourglass | “You have broken a vessel. Not the passage of time.” |
| Threatens it | “I have heard those words countless times.” |

Optional medium Wisdom (Insight) recognizes its interest in stolen time; medium Intelligence (Religion) understands its supernatural nature; medium Charisma (Persuasion) encourages discussion of its duties; medium Charisma (Deception) conceals immediate intentions; easy Intelligence (History) recognizes symbolic depictions of death. Failure gives no additional information or influence. No automatic surrender, extra Essence, permanent bargains, free turns or early revelations about Umbraeth or Alistair.

##### A Friendly Face (twist only)

> A pale figure emerges beside a lantern. Unlike the Reaper, it carries no weapon. “You still have time. Do not waste it.”

Give one relevant tactical hint: “Bring light that darkness cannot endure” (radiant damage); “Break the glass, or undo what binds it” (only if Hourglass twist is also active); or “There is still sacred ground here. Lead him toward it” (consecrated square). Use an anonymous soul or a harmless familiar figure voluntarily supplied by a player. No fabricated personal loss, summoned ally, additional combatant or reward.

#### 4. The Sands of Mortality (Hourglass twist only)

Run this step only if the Hourglass twist was rolled. Otherwise the hourglass is visible but does nothing.

1. When combat starts, tell the players ten glowing grains hang in the hourglass. Remove one at the end of each combat round.
2. The heroes can stop the countdown in two ways:
   - **Disrupt the three seals** at column 8, row 7; column 18, row 6; and column 8, row 21. Each seal takes one action from an adjacent hero and a medium Arcana or Religion check (DC 12 + floor(L/3)). On a failure the seal remains. Three disrupted seals stop the countdown.
   - **Destroy the hourglass** (AC 12, HP 10 + 2L, immune to poison and psychic).
3. If the grains reach zero, each conscious living hero makes a scaled Wisdom save or is frightened of the nearest visible Reaper until the end of their next turn. If no Reaper is visible, there is no effect. Resolve this once.

No automatic failed death saves. No campaign clock change.

##### Run the ten-round countdown

Only with the Hourglass twist, start at ten glowing grains when combat begins; remove one at the end of each combat round. Track remaining grains, each disrupted seal, hourglass HP, and whether expiration has already resolved. No local countdown during precombat investigation. If a legal precombat disruption or destruction is completed under step 4, retain that state when combat starts.

| Grains remaining | Optional narration |
|---|---|
| 10 | Ten glowing grains hang within the glass. |
| 8 or 9 | Each falling grain seems to whisper a name. |
| 6 or 7 | “Time moves quickly.” |
| 4 or 5 | Shadows lengthen across the dial. |
| 2 or 3 | Voices become increasingly quiet. |
| 1 | “One final moment remains.” |
| 0 | The last grain falls; resolve expiration once. |

The narration adds no intermediate penalties. At zero, apply the existing scaled Wisdom save (Reaper DC 11 + floor(L/2)) to conscious living heroes, frightening a failing hero of their nearest visible Reaper until end of next turn. No visible Reaper means no effect. Expiration never repeats, even if the glass remains intact. No automatic death, failed death saves or Grandfather Clock change.

##### Three thematic seals and alternate solution

| Seal | Symbol | Existing location |
|---|---|---|
| Memory | Spiral | Northwest, column 8, row 7 |
| Regret | Scales | Northeast, column 18, row 6 |
| Forgotten | Broken circle | Southwest, column 8, row 21 |

> A faint symbol pulses against the stone. Pale threads of light extend toward the central hourglass.

When the twist is active, an adjacent hero spends one action and makes the existing medium Arcana or Religion check to disrupt a seal. Any order is valid; failure leaves it active and another attempt is permitted. Three successful disruptions stop the countdown. No fourth seal, sacrifice, mandatory personal confession or separate puzzle gate.

Alternatively destroy the active hourglass using existing object statistics: AC 12, HP 10 + 2L, immune to poison and psychic. At 0 HP the countdown stops.

> The glass shatters and luminous sand vanishes before touching the ground. The Reaper turns toward you. “You cannot stop time forever.”

Neither solution damages Reapers, removes their other abilities, grants Essence or changes the mansion clock. When the twist is inactive, the hourglass is scenery without an active countdown or required objective.

#### 5. Combat

Roll initiative when hostilities begin. Place the rolled Reapers on the dial ring and the roads: the first at column 13, row 9 (the dial's north edge), then column 7, row 13 (west road) and column 20, row 14 (east road), and a fourth at column 14, row 5 (north road).

- Use the D4 Reapers at the locked [[Grim Reaper]] profile, including the custom d10 scythe damage and radiant vulnerability.
- No automatic lost-soul minions. Observe all shared caps and normal death-save rules.
- Spectral Soul Cage chains can be broken per the profile.
- A Reaper standing on the consecrated square (column 20, row 19) loses Aura of Dread and cannot use Reaping Soul or The Last Grain.
- **Crossroads twist only:** mark one road square on each road: column 14, row 4; column 22, row 14; column 5, row 14; column 13, row 22. Once per round across all Reapers, one Reaper standing on a marked road may use a bonus action to teleport to an accessible unoccupied marked road square within 60 ft. No extra attack.
- Keep the stairs into the courts open. Teleport only to legal marked road squares.

##### Tactical combat and scaling

Use [[Grim Reaper]] at the locked profile: HP = 18 + 11L, AC = 12 + floor(L/3), attack = 3 + H, DC = 11 + floor(L/2), scythe damage = (1 + floor(L/4))d10 + H. Apply shared Tricks after scaling. One attack L1–4, two L5–10, three L11–20; special actions replace Attack action. Full individual HP, no group-size discount. Large undead, walk 40 ft., darkvision 120 ft., flight 60 ft. (hover) unlocked L7, truesight 60 ft. unlocked L15.

Use the dial and roads to contest movement; exploit 10-ft reach, legal stair approaches and applicable cover. Pursue separated heroes, target visible enemies with unlocked ranged powers, and use applicable area abilities against clustered targets. Reposition intelligently against radiant attacks and avoid the consecrated square when practical. React to rescue attempts through legal actions only. Multiple Reapers may contest different roads without exceeding shared caps. No automatic lost-soul minions.

For merged quantities beyond the four listed placements, assign distinct legal 2-by-2 footprints on connected roads and the dial, clear of solid obstacles, hero arrivals and essential stair approaches. Adjust the listed token anchors if needed so the entire footprint is legal. Do not overlap occupied squares or permanently block access to essential props. Respect normal size, squeezing and movement rules, and existing map barriers. If the available area cannot fit every rolled creature at once, stage remaining rolled Reapers at legal road positions as space opens, without bonus attacks or free turns; retain full quantities and HP and do not declare victory while any remain to enter.

**Death's Scythe (L1):** Magical melee, reach 10 ft. Split total rolled damage into slashing rounded up and necrotic rounded down (e.g. 17 becomes 9 slashing and 8 necrotic). Apply each type's resistance, vulnerability or immunity separately. No instant execution or special death-save penalty.

**Defenses:** Radiant vulnerability at all levels; cold and poison damage resistance L5; necrotic resistance L7; psychic damage immunity L9; nonmagical bludgeoning, piercing and slashing resistance L10. Charmed, exhaustion, frightened and poisoned condition immunity at L1; paralyzed immunity L13; stunned immunity L15. No additional silver, fire or holy-symbol vulnerability. Ordinary lantern light is not radiant damage.

##### Soul Cage and companion rescue

> Pale chains rise from the stones and form a spectral cage. “Your time belongs to you no longer.”

At L3+ use the existing action against one visible enemy within 30 ft.: scaled Dexterity save or restrained until end of its next turn. The target may spend an action repeating the save; an adjacent ally may spend an action making a medium Athletics or Arcana check to break the chains. One active cage across the encounter. No automatic damage, Essence consumption or soul removal. Apply normal restrained rules and allow legitimate rescue and healing.

##### Level-dependent mortality abilities

Use only unlocked profile abilities and their stated costs, ranges, durations and limits:

- L1 The Final Toll: senses living creatures at 0 HP within 60 ft. on same plane unless behind total cover; no automatic attack, damage or failed death save.
- L2 Marked for Death: bonus action once per encounter, one visible living enemy within 60 ft., up to three rounds, location known on same plane within 60 ft., +10 ft. movement while pursuing. One active mark across encounter; ends when target or marker defeated. No execution.
- L5 Multiattack; L6 Aura of Dread: enemies starting within 10 ft. make scaled Wisdom save or frightened until start of next turn; one save per turn across Reapers, success grants immunity to this aura for encounter. Suppressed on consecrated ground.
- L7 Ethereal Jaunt: bonus action recharge 5–6, Border Ethereal movement using remaining movement up to current speed, return at start of next turn to accessible unoccupied space. No attacks after shifting that turn or interaction with Material Plane while shifted. No escape from encounter through sealed edges.
- L9 Stolen Seconds: action, visible hero within 30 ft., scaled Wisdom save or half speed and no reactions until end of next turn, nonstacking; no mansion clock advancement.
- L10 Soul Rend: action recharge 6, visible enemy within 30 ft., scaled Constitution save; H d10 necrotic and paralysis until end of next turn on failure, half damage and no paralysis on success. One active Soul Rend paralysis across encounter.
- L11 Greater Multiattack; L13 Necrotic Fog: action once per encounter, heavily obscured 20-ft-radius fog within 60 ft. up to three rounds. Enemies first entering on a turn or starting there make scaled Constitution save, H d6 necrotic half on success. One exposure per turn and one active fog across encounter.
- L14 Deathly Wail: action recharge 5–6, enemies within 30 ft. who hear it make scaled Wisdom save; H d10 psychic and frightened until end of next turn on failure, half damage/no fear on success. One Wail across Reapers per round.
- L15 Reaping Soul: action once per encounter per Reaper, visible living target with at least 1 HP within 60 ft., scaled Charisma save, 2H d10 necrotic on failure, half on success. One activation across Reapers per round. Suppressed on consecrated ground. No automatic reduction to 0 HP, instant death or resistance bypass.
- L17 Legendary Resistance once per day; L18 Misty Escape: once per round at end of another creature's turn, move up to 30 ft. using current movement mode without opportunity attacks. No additional attack or spell.
- L19 The Last Grain: action once per encounter per Reaper, living unconscious creature at 0 HP within 10 ft., regain L HP. No damage, failed death save or automatic death for target. One activation across Reapers per round; suppressed on consecrated ground.
- L20 Master of the Final Hour: Legendary Resistance twice per day, Stolen Seconds may target up to two visible heroes within range with separate saves, nonstacking. Other limits unchanged.

Normal death and dying rules remain in effect. Preserve opportunities to heal, stabilize and rescue companions. Do not infer automatic execution, forced death-save failures or campaign time costs from ability names.

##### Crossroads mobility (twist only)

| Marker | Column, row |
|---|---|
| North — Memory | 14, 4 |
| East — Regret | 22, 14 |
| West — Forgotten | 5, 14 |
| South — Return | 13, 22 |

Once per round across all Reapers, an eligible Reaper occupying a marker may use a bonus action to teleport to another marked road square within 60 ft. Use the table's normal grid-distance convention between markers; do not treat all four as automatically in range. With standard 5-ft diagonals, north–south is 90 ft. and east–west is 85 ft., so neither direct opposite-road pair is legal. Treat each marker as an anchor within the Large footprint; the complete destination footprint must be accessible and unoccupied. No additional attack, arbitrary unmarked destination, or teleport outside the encounter. This does not grant Ethereal Jaunt or Misty Escape below their unlock levels.

##### Track the three existing twists

- **1–2, The Hourglass:** local ten-round countdown and existing two solutions; expiration once, no death-save or mansion-clock cost.
- **3–4, A Friendly Face:** one relevant tactical hint from a noncombatant soul; no extra reward.
- **5–6, Crossroads:** legal marker teleportation, one bonus-action use across Reapers per round.

Different rolled twists may coexist in merged encounters; identical effects apply once. Track each separately. No twist silently unlocks a level-gated ability.

#### 6. Defeat and Essence of Mortality

The Essence is trapped in the lone urn in the north-west court, column 4, rows 7–8. Inside is a black grain suspended in a miniature spectral hourglass.

- **Release:** a hero next to the urn spends an action and tips out the ashes with a medium Arcana or Religion check (DC 12 + floor(L/3)). On a failure the ashes cling to the urn; they can try again.
- Heroes can do this at any time during the visit, before, during or after the fight.
- Nobody leaves until all the Reapers are cleared: a hero who goes out through the south road doorway earlier is returned to the nearest open square just inside it, columns 12–15, row 26. The DM can lift the seal.
- **Won when:** Every rolled monster and active hostile summon is defeated, destroyed, permanently banished or otherwise removed according to its profile, with all applicable return abilities resolved. Temporary control, tactical retreat and releasing the Essence do not count as victory. Misty Escape is movement, not a return: it adds nothing to clear. If you lift the seal and the group leaves before that, the group has failed: no Essence, no candy roll and no short rest.

Award one Essence of Mortality per successful committed group roll, not per monster. Resolve containment at reunion (see [[Essence]]).

##### Discover the miniature hourglass

> A solitary urn rests beneath the dead tree. It feels unnaturally cold. A faint ticking comes from within; beneath the ashes you glimpse a miniature spectral hourglass.

Use the northwest court's stair approach and existing adjacent action at the lone urn (column 4, rows 7–8). Make the medium Arcana or Religion release check. On failure the ashes cling to the urn; retry permitted.

> *On release:* The ashes spill into the mist. A single black grain hangs motionless inside a miniature hourglass. For a moment, the surrounding sounds seem to stop. This is the Essence of Mortality.

The miniature hourglass is distinct from the central object. Release before, during or after combat is permitted, but is not victory. Ensure all rolled Reapers are cleared for a successful reward; releasing the Essence is not a separate condition (ruling, design review 2026-12-15). Award one Essence per successful committed group roll, not per creature. Resolve the existing DC 15 Wisdom containment save or voluntary absorption at reunion. Preserve the once-per-day reaction to stabilize a dying creature within 30 ft. and subtle black mist corruption mark. Stabilization does not heal, resurrect or automatically restore consciousness; retain authoritative [[Essence]] rules.

#### 7. Clue and return

- **Clue:** ordered clues follow the highest unique bottled milestones only. When a clue is earned, it is found at the standing headstone in the south-east court (columns 21–22, row 18).
- **Exit:** the Road of Return (south road, columns 12–15, row 26) opens to the hall. It stays sealed until every Reaper falls (step 6). The other roads fade. A distant voice counts down to midnight; this is purely narrative.

Return to [[00 Start]].

> *On final defeat:* The final Reaper lowers its scythe. “Your time has not yet come.” Its cloak dissolves into the mist. The southern lanterns brighten as the other roads fade, leaving the way back to the entrance hall.
>
> *Closing cliffhanger:* A distant voice counts, “Ten... nine... eight...” The pumpkin flickers. “Midnight approaches.”

The closing countdown is narrative only. No additional campaign clock advancement. Reveal the next ordered clue at the standing southeast headstone (columns 21–22, row 18) only at the earned highest unique bottled milestone, without an extra mandatory check. Use the established reunion fallback if the milestone is confirmed after returning.

> *Alistair on return:* “Time is perhaps the only thing none of us can truly possess, honored guests. And yet this house seems determined to steal it.”

Reconcile Essence, candy, clues, advancement, resurrection and eligible rests in established reunion order; close the shared expedition round once.

#### 8. Repeat and simultaneous rolls

- **Matching rolls:** sum matching D4 quantities. Each group rolls one twist; identical effects apply once.
- **Repeat visits:** roll fresh quantities. A repeated twist effect advances to the next distinct effect, wrapping. Road signs bear the heroes' names and souls remember prior encounters. Familiar trap checks have advantage.
- **Repeat-only hard trap — Chains of the Departed:** add one telegraphed hard trap. Chains rise from a marked road: use the west road, columns 6–7, rows 13–14. Dexterity save DC 14 + floor(L/2); H d10 necrotic, half on a success; a failed save also restrains until the end of the hero's next turn. Once. No bonus attacks or elite minions.
- Follow [[Dungeon Master's Guide]] for death, reunion, milestones and the shared clock.

##### Repeat-visit presentation

> The familiar crossroads emerge from the mist. Lanterns flicker. This time the road signs bear your names. “You have returned,” says the Reaper. “Few receive so many borrowed moments.”

Use current heroes' names only; no premature former guest identities. Preserve fixed artwork, terrain and essential objective locations, fresh quantities, familiar-trap advantage and distinct twist substitution.

**Chains of the Departed:** the existing repeat-only trap remains one armed region on the west road, columns 6–7, rows 13–14. Telegraph rattling stones and chains scraping beneath the fog. The first hero entering the armed region triggers its hard Dexterity save (DC 14 + floor(L/2)): H d10 necrotic and restrained until end of the hero's next turn on failure; half damage and no restraint on success. One activation across the four squares, not four independent traps. Heroes may heed the warning and bypass the area. No extra hazard or bonus attack.

### Map — tactical staging

**Encounter identity:** Contest road mobility and disrupt the hourglass.

North is the top of the map. Place props and monsters on reachable grid squares; solid terrain blocks movement, and cover applies when it obstructs an attack. Printed scenery is not an extra combatant. These staging notes use the existing scaling, traps, twists, repeat rules, clue milestones and Essence awards, not additional mandatory checks or damage.

| Visible feature | DM staging and interaction |
|---|---|
| Four cardinal roads, each four squares wide | North Memory (columns 12–15, rows 1–8), east Regret (columns 19–26, rows 12–15), west Forgotten (columns 1–8, rows 12–15), south Return (columns 12–15, rows 18–26); south entry at row 26. |
| Central circular dial (columns 9–18, rows 9–17) and hourglass (columns 13–14, rows 11–14) | The hourglass is drawn at the centre; token at column 13, row 13. |
| Four stairways beside the dial | Connected approaches into the corner courts; the only way through the low walls. Preserve the walls. |
| Dead trees and headstones | Seals at column 8, row 7 (north-west court), column 18, row 6 (north-east court) and column 8, row 21 (south-west court); cover where appropriate. The lone urn in the north-west court (column 4, rows 7–8) holds the Essence (step 6). |
| South-east court standing headstone (columns 21–22, rows 16–18) | Consecrated square beside it: the glowing circle at column 20, row 19. |

**Run at the table:** Stage rolled Reapers on the ring and connected roads. Keep routes from the courts open; teleport only to legal marked road squares. The countdown only activates with the Hourglass twist; use the existing disruption or destruction. Black grain in the lone north-west urn (column 4, rows 7–8), released at any time; the clue, when earned, at the south-east headstone (columns 21–22, row 18). On a repeat visit, Chains of the Departed rise from one marked road (west road, columns 6–7, rows 13–14); the south Road of Return leads to the hall.

### Encounter setup

Use [[Grim Reaper]] and [[Dynamic Monster Profiles]]. One D4 per committed group; sum matching quantities; no group-size discount. Each group rolls one twist; identical effects apply once.

- **Lair twist (roll 1d6):**

| d6 | Twist |
|---|---|
| 1–2 | **The hourglass:** activate the ten-round Sands of Mortality puzzle above. No death-save penalty or extra clock cost. |
| 3–4 | **A friendly face:** a lost soul offers one tactical hint about radiant damage, the hourglass or consecrated stones. Player may suggest a familiar figure; otherwise anonymous. No combatant or extra reward. |
| 5–6 | **Crossroads:** once per round across Reapers, one Reaper standing on a marked road may use a bonus action to teleport to an accessible unoccupied marked road square within 60 ft. No extra attack. |

Size: 26 x 26 squares
Essence: column 4, rows 7–8
Windows: 0

### Tokens on this page

| Token | Represents | Layer | GM notes |
|---|---|---|---|
| Hourglass | The great hourglass | objects | Column 13, row 13, on the drawn hourglass. |
| Seal | Three seals | objects | Column 8, row 7; column 18, row 6; column 8, row 21. |
| Consecrated stones | Glowing protective circle | objects | Drawn on the map at column 20, row 19; a token is only needed as a reminder. |

---

## 09 Haunted Doll House

Canonical source: [[09 Haunted Doll House]].

**VTT checkpoint:** After the expedition rolls, move the committed group to this map and build once. Use the room-specific checks, monster card and initiative for the actions below. Track any counterplay manually or with the Story checklist. Confirm completion before returning the group to the hall.

**Monster:** [[Haunted Doll]] · **Essence:** Essence of Madness

![09 Haunted Doll House map](../Lairs/images/09%20Haunted%20Doll%20House%20map.jpg)

![[Haunted Doll.webp|320]] ![[Haunted Doll token.png|120]]

### Scene — DM runbook

**DM only.** D20 result 9 leads here; the map is 20 squares across and 20 rows down. Positions below are given as column, row: column 1 is the left edge, row 1 is the top. North is the top of the map. Only the wooden floor is walkable: columns 3–18, rows 4–18. The walls, door and windows are painted around it, outside the floor. Place props in accessible positions; they are not necessarily printed on the map.

#### 1. Before opening the door (in the entrance hall)

- Lock L from the average hero level. H = ceil(L/2).
- Roll one D4 of [[Haunted Doll]] per committed group. Sum matching destinations. Each Doll has full individual HP. No automatic minions.
- Each group rolls a D6 on the twist table in Encounter setup. Identical twist effects apply once.
- Work out the medium DC: 12 + floor(L/3).
- Assign the rolled Dolls to printed dolls, on distinct reachable squares: first the doll on the stair landing (column 4, row 6), then the doll by the east wall (column 17, row 8), the north-east doll (column 18, row 5) and the doll west of the door (column 8, row 5).
- Place one empty-vessel token per rolled Doll, plus one reserve per Doll at L20. Each vessel has AC 10 and HP 5. Put them on other printed dolls: column 13, row 5; column 15, row 5; the heap of doll heads at column 16, row 6. If you need more, put tokens beside the fallen chairs at column 7, row 17; column 14, row 17; column 6, row 15; and column 15, row 15. Every other printed doll is inert scenery.
- **Music box:** not drawn on the map: place a token at column 4, row 13, on the edge of the west sideboard. A hero reaches it from column 5, row 13.
- **Three thread points:** not drawn on the map: place tokens at column 14, row 6 (the north doll row), column 17, row 12 (beside the east cabinet) and column 8, row 14 (the south-west corner of the rug).

> *Optional portal transition:* The Devil's Die settles on nine. The carved doll's face turns toward you, its painted smile widening. Porcelain taps against wood beyond the doorway. Alistair straightens his coat. “I would advise against accepting an invitation to tea. Particularly from someone who considers you part of their collection.”

Within the existing trust-dependent hint allowance, Alistair may offer: “Not every doll in that room is alive” (active Dolls and vessels); “A puppet is only as obedient as the strings that guide it” (shared tether); “Sometimes the music is what keeps the performance going” (music box); “Porcelain tends to break rather violently” (Porcelain Shatter); or “Keep an eye on the toys, honored guests” (Don't Blink at L2+). No additional hint allowance.

#### 2. Reveal the map / Read aloud

Show the map. Put the heroes just inside the north door, on columns 10–12, rows 5–6, between the door and the rug. The miniature front door is in the north wall, at columns 10–11 on the top edge of row 4. It stands open. It is not locked and does not lock behind them.

> *Read aloud:* A miniature tea set waits on a table in the middle of a worn rug. Porcelain dolls stand along the walls and beside the staircase, every painted face turned toward you. The chairs lie tipped over, all but one, which waits upright at the table. Above you, a voice whispers, 'Sit still. You will be our favorite toy.'
>
> *Turn it down:* Porcelain dolls turn toward an empty chair.

Tell the players that in this room their heroes are doll-sized: the dolls are nearly as big as the chairs. Then point out what they see:

| Place | Columns, rows | What to say |
|---|---|---|
| North door | columns 10–11, top edge of row 4 | The way in and the way back. |
| North doll row | columns 8–18, rows 4–9 | Dolls on both sides of the door, and a heap of small doll heads and rags at columns 15–17, rows 6–7. |
| North-west staircase | columns 3–7, rows 4–7 | A flight with a banister, and a doll on the landing. Its south side is a low drop edge (columns 3–7, between rows 7 and 8); heroes get onto the stairs from their foot at column 8, rows 6–7. It leads nowhere: there is no second floor. |
| Central rug and tea table | rug columns 8–13, rows 7–14; table columns 10–11, rows 9–12 | The tea set, with a porcelain teapot at column 11, row 11 (DM: it matters, step 6; do not single it out). |
| Upright chair | columns 12–13, rows 10–11 | The one chair still standing, drawn up to the table. |
| West sideboard | columns 3–4, rows 11–14 | A dresser set with plates. |
| East cabinet | columns 18–19, rows 10–14 | A tall carved cabinet with little dolls behind its glass and drawers below. |
| Jack-o'-lantern | column 6, rows 10–11 | A carved pumpkin grinning on the bare floor. |
| South floor | columns 3–18, rows 15–18 | Two big chairs tipped over, at columns 3–6, rows 16–18 and columns 16–18, rows 16–18. Two small chairs lie at columns 7–8, rows 15–16 and columns 13–14, rows 15–16. |
| Windows | north wall above columns 4–6; west wall beside rows 9–12; south wall below columns 9–12 | Sight only. None is an exit; the south window is not an exit. |

Light: the room is dim. The four-candle sconce on the north wall lights the floor around column 14, row 4 (bright for 15 ft, dim to 45 ft). The jack-o'-lantern gives a little light (bright 5 ft, dim 10 ft). The south-east corner is the darkest part.

Ask the heroes what they do.

> *Optional expanded arrival:* You step through the doorway and immediately sense that something is wrong. Furniture towers around you. Porcelain dolls line the walls beneath flickering candles. A tea set rests on a faded floral rug. One chair remains upright, waiting for a guest. Somewhere above, a childlike voice whispers, “Sit still. You will be our favorite toy.”

The miniature scale is narrative: preserve mechanical creature size categories, character statistics, equipment, reach, spell ranges, carrying capacity, speed and the established five-foot grid. No shrinking save or permanent transformation. Allow observation and conversation before hostilities under the existing initiative rule. The north door is physically unlocked but supernaturally sealed against departure until all Dolls are cleared; windows are not exits.

#### 3. Exploration and roleplay

- **Printed dolls:** they are inert unless you assigned a rolled Doll or an empty vessel to them in step 1. As scenery each is a low obstacle.
- **Furniture:** the east cabinet is tall and blocks movement and sight. The sideboard, tea table, upright chair, tipped chairs, small chairs, banister and the drop edge along the south side of the stairs are low: they block movement, but heroes see and shoot over them, and they give cover where they obstruct an attack.
- **Staircase:** the stairs and railing give cover where appropriate. Do not invent a second floor.
- **Threads:** a hero who inspects the dolls or the air above them makes a medium Arcana or Investigation check. Success identifies the threads and shows the three thread points (column 14, row 6; column 17, row 12; column 8, row 14). On a failure they are not identified.
- **Music box:** a hero who searches the room makes a medium Perception check. Success locates the shared music box at column 4, row 13 on the west sideboard. On a failure it is not located.
- No premature guest identities or storyline revelations.

##### Optional environmental investigation

Describe obvious features freely. Easy DC = 10 + floor(L/4); medium DC = 12 + floor(L/3); hard DC = 14 + floor(L/2). The scaled Doll DC is 11 + floor(L/2). Failed optional checks provide no further information, not damage or automatic hostility. Existing discovery checks are not duplicated.

| Feature | Optional check | Discovery |
|---|---|---|
| Motionless Doll | Existing Investigation against scaled Doll DC | Identify an active Doll through False Innocence. |
| Air above dolls | Existing medium Arcana or Investigation | Identify the three thread points. |
| West sideboard | Existing medium Perception | Locate music box. |
| Tea set | Intelligence (Investigation), easy | Recently disturbed porcelain. |
| Teapot | Intelligence (Arcana), medium | Magical binding on lid, not release. |
| Upright chair | Intelligence (Investigation), easy | Deliberately positioned for a guest. |
| Doll-head heap | Intelligence (Investigation), easy | Broken porcelain bodies and fabric. |
| Eastern cabinet | Intelligence (Investigation), easy | Displayed dolls and drawers; no early clue. |
| Staircase | Intelligence (Investigation), easy | Leads nowhere. |
| Overturned chairs | Wisdom (Perception), easy | Accessible lanes and cover. |
| Jack-o'-lantern | Intelligence (Investigation), easy | Ordinary Halloween decoration. |
| Windows | Wisdom (Perception), easy | Supernatural darkness outside; not exits. |
| Spectral threads | Intelligence (Religion), medium | Undead magical manipulation; not automatic thread discovery. |

**False Innocence:** Distinguish rolled active Dolls, designated empty vessels and inert scenery in DM notes. A motionless active Doll appears ordinary until identified by the existing Investigation check or revealed by movement or attack. Narrate tightening fingers or shifting eyes on discovery. Failure does not grant a free attack; use ordinary initiative and surprise rules. Empty vessels are objects and other printed dolls are inert low obstacles, never additional combatants.

**Map-specific interactions:** Reach the northwest stairs from column 8, rows 6–7, respecting the banister and low drop edge. Use applicable cover, not automatic high-ground advantage. The east cabinet is tall and blocks sight and movement; its displayed dolls and reachable drawers may be inspected, but contain no additional enemies or hidden dungeon. Keep the ordered clue at its established interaction point. Other furniture is low and blocks movement while permitting sight and applicable cover as specified. Preserve the existing candle and pumpkin lighting. No invented upper floor or window passage. The tea set, cups and saucers are atmospheric; do not add a poison, charm or damage effect for drinking imaginary tea.

#### 4. Cut the Strings (puzzle / counterplay)

Once the heroes have found the threads (step 3), tell them the dolls share one tether. Below level 7 the tether is dormant: describe it, but no Doll transfers. From level 7, while it holds, a defeated Doll can transfer to an empty vessel (Soulbound). The heroes can end that in three ways:

1. **Sever the threads.** Three distinct medium Sleight of Hand or Arcana successes, one action each, one at each thread point (column 14, row 6; column 17, row 12; column 8, row 14). On a failure that thread remains.
2. **Destroy the music box** at column 4, row 13 (AC 12, HP 10 + 2L).
3. **Consecrate the music box** with holy water or appropriate magic.

Any of the three disables all Soulbound transfers.

Vessels: one empty vessel per rolled Doll, plus one reserve per Doll at L20, each AC 10, HP 5. A consecrated or destroyed vessel is unavailable.

##### The three thread points

> Thin strands of spectral energy become visible above the dolls, all connected to the same unseen force.

Give the existing thread tokens thematic names only:

| Thread | Location |
|---|---|
| Obedience | Column 14, row 6 |
| Control | Column 17, row 12 |
| Attachment | Column 8, row 14 |

Use the existing discovery check, then one action and successful medium Sleight of Hand or Arcana check at each distinct point. Any order; failed severing leaves that thread intact and retry is possible. Track the three successes. On the final success narrate a hundred violin strings snapping and empty bodies trembling. Alternatively destroy the shared music box (AC 12, HP 10 + 2L) or consecrate it. All three solutions disable Soulbound only, not ordinary attacks, every string-themed ability or the separate Essence lid binding.

> A faint melody comes from among the plates on the western sideboard. The music box turns without winding; each time the melody repeats, the surrounding dolls twitch.

The box is a placed token at column 4, row 13, reachable from column 5, row 13. An adjacent hero may spend an action applying holy water to consecrate it, or resolve appropriate magic under normal casting, targeting and resource rules. No extra compulsory check or save. This box does not duplicate the Ghost chamber's action-denial music box.

##### Empty vessels and Soulbound

Track each vessel as available, destroyed, consecrated or consumed. One per rolled Doll, with one additional reserve per Doll at L20, AC 10 and HP 5. Preserve the existing placement list. Soulbound is locked below L7 despite vessels being present; at L1–6 explain the tether as dormant rather than promising resurrection. The puzzle is optional and not a victory gate.

At L7+ on destruction, after resolving applicable Porcelain Shatter at the original location, an eligible Doll can transfer to an available vessel within 30 ft. only while the shared tether remains intact. Consume the vessel and return the same Doll at H HP, retaining its identity and encounter-use counters. Once per Doll per encounter, twice at L20 if eligible vessels remain. Destroyed or consecrated vessels are unavailable. No new rolled creature, refreshed limited abilities or extra Essence.

> The porcelain body breaks. A pale strand escapes the remains and travels toward a motionless doll. Its eyes open: the same presence has found another body.

**Porcelain Shatter:** On the first destruction of each active Doll at any level, creatures within 5 ft. of its original location make the scaled Dexterity save, H d4 piercing on failure, half on success. Resolve once even after transfer. Empty vessel destruction never triggers it. Telegraph cracking porcelain; ranged attacks and positioning are legitimate counterplay.

##### Tea table and existing Tea Party twist

> The porcelain tea set seems freshly prepared. The upright chair waits for a guest.

The designated seats remain C12 R11, C9 R11, C12 R12 and C11 R13; treat them as existing interaction positions rather than permission to walk through solid furniture. Only when Tea Party is active, a hero may spend an action sitting once per visit to gain immunity to targeted Doll attacks until the start of their next turn, ending early if they attack. When protection ends, including early termination, resolve the existing scaled Strength save; failure restrains until the end of the hero's next turn. Track protection and restraint separately. The effect does not heal, grant a rest, block area effects, Porcelain Shatter or environmental hazards. Without the twist, seating is atmospheric.

#### 5. Combat

Roll initiative when hostilities begin. The rolled Dolls stand where you assigned them in step 1.

- D4 [[Haunted Doll]] per committed group; sum matching destinations, full individual HP, no automatic minions.
- Use unlocked profile abilities only. Special actions replace the Attack action.
- **Dollhouse twist only:** place up to three destructible toy wall segments (AC 12, HP 15) at columns 9–10, row 7; column 14, rows 12–13; and columns 6–7, row 14. They leave an accessible route from the door to the table.
- **Tea party twist only:** the seats are the upright chair (column 12, row 11) and the squares beside the table at column 9, row 11; column 12, row 12; and column 11, row 13. Once per hero, spending an action sitting grants immunity to targeted Doll attacks until the start of the hero's next turn, ending early if the hero attacks. Then the hero makes a scaled Strength save or is restrained until the end of their next turn.
- **Strings twist only:** on initiative 20, one hero makes a scaled Wisdom save or moves 10 ft. along safe accessible ground. No forced hazards.

##### The puppet show: roleplay and tactics

The profile does not specify languages or telepathy. Present the following as eerie room whispers, creaking mechanisms or expressive gestures, not a new communication ability. Give individual rolled Dolls distinct theatrical mannerisms: a hostess gestures toward the tea table; a watcher stares from the landing; a collector points toward the cabinet; a broken toy tilts its head. These are personalities, not separate stat blocks.

| Hero action | Atmospheric response |
|---|---|
| Greets the dolls | “A new toy for the collection.” |
| Examines the threads | “Don't touch our strings.” |
| Approaches the music box | A doll turns sharply toward the sideboard. |
| Refuses tea | “But we set a place for you.” |
| Destroys a vessel | Nearby dolls turn their heads toward the broken porcelain. |
| Severs the final thread | “Who will make us dance now?” |

Optional medium Wisdom (Insight) recognizes manipulative behavior; easy Charisma (Performance) imitates the dolls' theatrical gestures; medium Intelligence (Religion) identifies the undead nature. No automatic surrender, stun, advantage, free attacks or early guest identities.

Use [[Haunted Doll]]: HP = 8 + 7L, AC = 14 + floor(L/3), attack = 3 + H, DC = 11 + floor(L/2), Spectral Hand = (1 + floor(L/4))d6 + H necrotic, melee reach 5 ft. Small undead, speed 25 ft., darkvision 60 ft. One attack L1–4, two L5–10, three L11–20; special actions replace Attack action. Apply shared Tricks after scaling; each rolled Doll has full HP. Use the landing, chair cover and cabinet's broken sight lines to maneuver, without moving through solid obstacles. Contest the music box and thread points using legal actions only. For merged quantities beyond four, place remaining Dolls and required vessels at distinct accessible squares, maintaining paths to objectives. Record exact positions before revealing the map; do not add enemies from scenery or reduce quantities.

Radiant vulnerability and doubled holy-water damage apply from L1 (do not multiply the same vulnerability twice). Charmed, exhaustion, frightened and poisoned condition immunity at L1; cold resistance L5, necrotic resistance L6, poison damage resistance L8, Magic Resistance L10, paralysis immunity L12. No unlisted damage immunity.

- L2 Don't Blink: reaction when a hero within 30 ft. ends their turn unable to see the Doll; move 10 ft. without opportunity attacks. Adjudicate sight openly; looking away narratively does not automatically trigger it. Respect reaction limits.
- L3 Pull the Strings: visible hero within 30 ft., scaled Wisdom save or move up to 10 ft. along safe accessible ground. One forced movement per hero per round; track together with Strings twist to avoid repeated forced movement. At L20 up to two heroes, separate saves. No forced hazards.
- L6 Evil Presence: enemies starting within 10 ft. make scaled Wisdom save or frightened until start of next turn; one save per turn across Dolls, success grants encounter immunity.
- L7 Soulbound: use existing vessel and tether guidance above.
- L9 Curse of the Doll: action recharge 5–6, visible target within 30 ft., Charisma save; H d6 psychic and disadvantage on next attack before end of next turn on failure, half damage/no curse on success; nonstacking.
- L13 Dollmaker's Workshop: once per encounter animate one unattended non-vessel toy with the [[Lair Scaling#Summoned ally stats|shared summoned-ally stats]]; one active summoned ally across encounter, no recursive summon or Essence.
- L14 Mirror Marionette: visible hero within 30 ft., Charisma save or disadvantage on next attack and no reactions until end of next turn. An ally within reach can spend an action severing strings; nonstacking.
- L15 Puppet Possession: action recharge 6, humanoid within 5 ft., Charisma save. On failure control movement and one ordinary melee attack (scaled attack, H d6 bludgeoning) on the hero's next turn only. No resource expenditure or intentional self-harm. Explain the limits and keep the player involved in resolving their turn. Ends at end of that turn, adjacent ally action severing strings, or remove curse. One active possession across encounter; target immune after successful save or effect ends. This is not the Ghost's one-minute Possession.
- L17 Legendary Resistance once per day, twice at L20; L18 Strings Unseen once per round move up to speed without opportunity attacks, no attack; L19 Living Dollhouse once per encounter places up to three temporary 5-ft wall segments within 30 ft., AC 12 HP 15, lasting three rounds, never occupying creature squares and leaving accessible routes. Separate from environmental toy-wall twist. L20 retains two Soulbound transfers if vessels remain; no additional uses beyond profile.

##### Existing twists

- **1–2, Dollhouse:** Toy walls rise into place like miniature stage scenery. Mark up to three existing segments (C9–10 R7, C14 R12–13, C6–7 R14), AC 12 HP 15. Leave an accessible route from entry to table and do not place over creatures. Heroes can detour or destroy them. No extra damage or automatic capture.
- **3–4, Tea Party:** Cups rattle and a chair beckons. Use the existing once-per-hero protection and subsequent Strength save described above.
- **5–6, Strings:** On initiative 20, describe threads pulling taut above one hero. Resolve the existing scaled Wisdom save or 10-ft movement along safe accessible ground. Never force entry into a known damaging hazard, solid obstacle or inaccessible square. If no safe route is available, do not force movement. No additional attack or damage.

Track distinct twists separately; identical effects apply once. No twist unlocks a higher-level monster ability.

#### 6. Defeat and Essence of Madness

The Essence is trapped in the porcelain teapot on the tea table, column 11, row 11. Inside is a cracked porcelain heart containing a tiny moving marionette.

- **Release:** a hero beside the table spends an action and cuts the doll threads tying the lid down with a medium Sleight of Hand or Arcana check. On a failure the threads hold; they can try again.
- Heroes can do this at any time during the visit, before, during or after the fight.
- Nobody leaves until all the Dolls are cleared: a hero who goes out through the north door earlier is returned to the nearest open square just inside it, columns 10–11, row 4. The DM can lift the seal.
- **Won when:** Every rolled monster and active hostile summon is defeated, destroyed, permanently banished or otherwise removed according to its profile, with all applicable return abilities resolved. Temporary control, tactical retreat and releasing the Essence do not count as victory. Every Soulbound transfer must be resolved or disabled. If you lift the seal and the group leaves before that, the group has failed: no Essence, no candy roll and no short rest.

Award one Essence of Madness per successful committed group roll. Resolve containment at reunion (see [[Essence]]).

##### Discover the porcelain heart

> The teapot lid rattles. Thin threads hold it shut despite the movement within. Through a crack in the porcelain, you glimpse a tiny marionette moving inside a fractured heart.

From a legal adjacent interaction square, spend the existing action and make the medium Sleight of Hand or Arcana release check. Failure leaves the lid bound; retry permitted. Cutting the shared tether does not substitute for this separate lid interaction.

> *On release:* The last thread parts. Inside rests a cracked porcelain heart containing a tiny moving marionette. For a moment its motions seem to mirror your own. This is the Essence of Madness.

Release before, during or after combat is permitted; require all rolled Dolls cleared including valid Soulbound transfers, applicable surviving summoned enemies before successful reward; releasing the Essence is not a separate condition (ruling, design review 2026-12-15). One Essence per successful committed group roll, not per vessel or monster. At reunion retain DC 15 Wisdom containment or voluntary absorption, psychic damage resistance and eyes occasionally shifting unnaturally. Resistance does not grant immunity to frightened or charmed.

#### 7. Clue and return

- **Clue:** an appropriate prop may deliver the next ordered clue only upon a new highest unique bottled milestone. Use the east cabinet: the hero finds it from column 17, row 12. No premature guest identities or storyline revelations.
- **Exit:** the miniature front door in the north wall (columns 10–11, top edge of row 4) opens to the hall. It stays sealed until every Doll falls (step 6).

Return to [[00 Start]].

> *On final defeat:* The final porcelain body falls silent. The tea cups stop rattling and the threads fade into darkness. The miniature front door opens onto the familiar entrance hall. Behind you, the upright chair creaks as though someone has taken your place.

The closing movement is atmospheric, not another active enemy. Deliver only the earned ordered clue at the east cabinet from C17 R12; no extra mandatory check. Use existing reunion fallback if the milestone is confirmed after return.

> *Alistair on return:* “There is a difference between holding the strings and believing you hold them, honored guests. I would remember that.”

Resolve Essence, candy, ordered clues, advancement, resurrection and eligible rests in established reunion order; close the shared expedition round once.

#### 8. Repeat and simultaneous rolls

- **Matching rolls:** sum matching destinations. Each group rolls D6; identical twist effects apply once.
- **Repeat visits:** roll fresh D4 quantities. A repeated twist effect advances to the next distinct effect, wrapping. Familiar trap checks have advantage. Monsters remember the heroes and props rearrange. No extra attacks or automatic elite minions.
- **Repeat-only hard trap — Marionette's Snare:** add one telegraphed hard trap. Descending threads fall over the south half of the rug, away from the door (columns 9–12, rows 12–14). Dexterity save DC 14 + floor(L/2); H d10 piercing damage and restrained until the end of the hero's next turn on a failure, half damage on a success; once.
- Follow [[Dungeon Master's Guide]] for death, reunion and clock.

##### Repeat presentation

> The dolls seem to have changed places. A porcelain cup turns slowly upon its saucer. Above the rug, fine threads descend through the violet light.

Rearrange movable props and vessel tokens on accessible squares, record positions and update clues before revealing the map. Preserve permanent artwork, geometry, fixed objectives, fresh quantities, familiar-trap advantage and distinct twist substitution.

**Marionette's Snare:** existing repeat-only hazard across the southern rug, C9–12 R12–14. Telegraph descending threads and taut strands before entry. Only the first hero entering an accessible square of the armed region triggers the single hard Dexterity save (DC 14 + floor(L/2)); H d10 piercing and restrained until end of their next turn on failure, half damage and no restraint on success. One activation across the entire region; solid table squares remain inaccessible. Heroes can bypass the marked area. No additional repeat hazard.

### Map — tactical staging

**Encounter identity:** Cut the shared tether before dolls transfer to spare bodies.

North is the top of the map. Place props and monsters on reachable grid squares; solid terrain blocks movement, and cover applies when it obstructs an attack. Printed scenery is not an extra combatant. These staging notes use the existing scaling, traps, twists, repeat rules, clue milestones and Essence awards, not additional mandatory checks or damage.

| Visible feature | DM staging and interaction |
|---|---|
| North door (columns 10–11, top edge of row 4) | Entry and return; the south window (below columns 9–12) is not an exit. |
| North-west staircase and railing (columns 3–7, rows 4–7) | Cover where appropriate; no invented second floor. |
| Central rug (columns 8–13, rows 7–14) and tea table (columns 10–11, rows 9–12) | Tea Party interaction at reachable adjacent seats: column 12, row 11; column 9, row 11; column 12, row 12; column 11, row 13. The porcelain teapot on the table at column 11, row 11 holds the Essence (step 6). |
| West sideboard (columns 3–4, rows 11–14) and east cabinet (columns 18–19, rows 10–14) | Music box token at the accessible west sideboard edge, column 4, row 13; clue at the cabinet, reached from column 17, row 12. |
| Printed dolls along the walls and by the staircase, and scattered chairs | Assign rolled Dolls and empty-vessel tokens to distinct accessible squares (step 1); other printed figures inert. |

**Run at the table:** Mark three thread interaction points at the north doll row (column 14, row 6), east cabinet (column 17, row 12) and rug edge (column 8, row 14); use the existing Cut the Strings or box counterplay and exact vessel limits. Dollhouse walls leave a path to entry and table; Strings moves only on safe ground. Repeat snare over the rug, away from the door (columns 9–12, rows 12–14). Heart Essence in the porcelain teapot on the tea table (column 11, row 11), released at any time; the north door returns.

Heights: the north-west staircase landing (columns 2–4, rows 4–6) is 10 ft up, reached by the staircase (columns 5–7, rows 4–7); its railings stop movement but not sight.

### Encounter setup

Each group rolls D6; identical twist effects apply once.

| D6 | Twist |
|---|---|
| 1–2 | Dollhouse: place up to three destructible toy wall segments, AC12 HP15, leaving an accessible route. |
| 3–4 | Tea party: once per hero, spending an action sitting grants immunity to targeted Doll attacks until start of next turn, ending early if hero attacks; then scaled Strength save or restrained until end of next turn. |
| 5–6 | Strings: initiative 20, one hero makes scaled Wisdom save or moves 10 ft. along safe accessible ground; no forced hazards. |

Size: 20 x 20 squares
Essence: column 11, row 11
Windows: 3

---

## 10 Headless Horseman Haunted Stable

Canonical source: [[10 Headless Horseman Haunted Stable]].

**VTT checkpoint:** After the expedition rolls, move the committed group to this map and build once. Use the room-specific checks, monster card and initiative for the actions below. Track any counterplay manually or with the Story checklist. Confirm completion before returning the group to the hall.

**Monster:** [[Headless Horseman]] · **Essence:** Essence of Despair

![10 Headless Horseman Haunted Stable map](../Lairs/images/10%20Headless%20Horseman%20Haunted%20Stable%20map.jpg)

![[Headless Horseman.webp|320]] ![[Headless Horseman token.png|120]]

### Scene — DM runbook

**DM only.** D20 result 10 leads here. The map is 20 squares across and 20 rows down. Positions below are given as column, row: column 1 is the left edge, row 1 is the top. North is the top of the map. The stable fills columns 2–19, rows 2–18; column 1 is the cobbles and steps outside. Place props in accessible positions; they are not necessarily printed on the map.

#### 1. Before opening the door (in the entrance hall)

- Lock L from the average hero level. H = ceil(L/2).
- Roll one D4 of [[Headless Horseman]] per committed group. Sum matching destinations. Each rider has full individual HP. No automatic minions.
- Each group rolls a D6 on the twist table in Encounter setup. Identical twist effects apply once.
- Work out the medium DC: 12 + floor(L/3).
- **Riders:** not drawn on the map: place the rolled rider tokens in the aisle. The first at column 11, row 11 (beside the jack-o'-lantern), then column 17, row 11 (east end of the aisle), column 12, row 9 (in front of the tack room) and column 15, row 12 (in front of the south-east stall gate).
- **The ghost horses are scenery.** The eight pale horses drawn in the stalls (three north-west, one north-east, four south-west) are apparitions, not monsters and not staging cues: no token goes on them and they never act. The riders are only the tokens you place.
- **Carved lantern:** drawn on the map: the jack-o'-lantern on the aisle planks at column 11, row 10.
- **Three horse-name plaques:** not drawn on the map: place tokens at column 4, row 8 (the broken gate of the north-west stall), column 4, row 13 (the swung gate of the south-west stall) and column 15, row 8 (the gate of the north-east stall).
- **Bridle:** drawn on the map among the harness on the tack room pegs; place a token at column 10, row 4.
- **Consecrated threshold:** not drawn on the map: mark columns 9–10, row 8, the mouth of the tack room where it opens onto the aisle.

> *Optional portal transition:* The Devil's Die settles on ten. The carved rider raises its axe. Galloping hooves grow louder beyond the doorway. Alistair steps aside. “He has spent a very long time searching for something he lost. I suggest you keep a firm hold of your own head.”

Within the existing trust-dependent hint allowance, Alistair may offer: “Even a rider must sometimes leave his horse behind” (mounted counterplay, L6+); “Every horse once answered to a name” (plaques); “An empty stall may still have an owner” (bridle); “Do not stand where the hooves are headed” (charge lanes); or “Sacred ground can interrupt even the most determined pursuit” (threshold). No extra hint allowance.

#### 2. Reveal the map / Read aloud

Show the map. The heroes climb the stone steps outside the west wall (column 1, rows 10–11) and come in through the open stable doorway (column 2, rows 10–12). It is not physically locked and does not lock behind them, but the supernatural exit seal remains until all riders are cleared (step 6). Put the heroes on the aisle just inside, columns 3–4, rows 10–11.

> *Read aloud:* Stalls rattle with invisible hooves; ghostly horse shapes stand in the moonlight. A headless rider turns toward you as a lantern carved into a grinning face rolls across the hay.
>
> *Turn it down:* Hooves echo from an apparently empty stable.

Point out what the heroes see:

| Place | Columns, rows | What to say |
|---|---|---|
| West end of the aisle | columns 3–4, rows 10–11 | Where the heroes stand. |
| Central aisle | columns 3–19, rows 8–13 | The wide plank floor through the middle of the stable. A carved jack-o'-lantern grins at column 11, row 10. Fallen planks lie at columns 13–15, rows 9–10. A low hitching rail runs along columns 15–19, row 9, and a low workbench with a horseshoe and a lantern stands at columns 8–10, row 12. |
| North-west stall | columns 2–7, rows 2–7 | Three pale ghost horses in a warm golden glow from the barred window. Its gate hangs broken and open at columns 4–6, on the aisle side. |
| Tack room | columns 9–13, rows 2–8 | Open to the aisle. Harness and bridles hang on pegs along its north wall (columns 9–12, rows 3–4) beside a hanging rope net (column 13, rows 3–5) and a lantern (column 9, row 4). A barrel, a coiled rope, a chest and a crate stand on the floor (rows 5–6). |
| North-east stall | columns 14–19, rows 2–7 | Cold blue moonbeams and a ghost horse. Closed off by a slatted fence along the aisle; its gate is at columns 15–16, closed but not locked. A tangled harness lies in the straw at columns 17–18, rows 5–6 (it matters, step 6). |
| South-west stall | columns 2–7, rows 14–18 | Four ghost horses. Its gate is swung open at columns 4–6, on the aisle side. |
| South store | columns 9–13, rows 14–18 | Open to the aisle. Crates, a hay bin, a barrel and sacks. A dead end. |
| South-east hay stall | columns 14–19, rows 14–18 | No horses: the empty stall. Heaps of hay at columns 16–19, rows 15–18. Closed off by a slatted fence along the aisle; its gate is at columns 15–16, closed but not locked. |

The barred windows in the north wall (above columns 5–6, 11–12 and 17–18) let light in; nobody fits through. The solid plank walls between the stalls, the tack room and the store block movement and sight. The slatted fences and gates block movement but not sight.

Light: the stable is dim. The moonbeam is bright around column 17, row 4 (bright 10 ft, dim 20 ft). The north-west window glows around column 6, row 3 (bright 10 ft, dim 25 ft). The tack room window gives a little light around column 12, row 2 (bright 5 ft, dim 15 ft).

Ask the heroes what they do.

> *Optional expanded arrival:* Pale horses stand beneath barred windows, translucent bodies illuminated by golden light and cold moonbeams. Harnesses hang in the tack room. A broken gate swings on its hinges. A carved pumpkin grins in the aisle. Invisible hooves strike the floor. A headless figure raises its axe. “Where is it?”

Allow observation, route selection and conversation before hostilities; roll initiative under the existing trigger.

#### 3. Exploration and roleplay

- **Printed horses:** they are apparitions and scenery (see step 1). They are not additional mount combatants and do not mark where riders stand.
- **Plaques:** a hero who reads a plaque makes a medium Investigation or Animal Handling check. Success identifies that horse's name. On a failure it is not identified. The plaques are at column 4, row 8; column 4, row 13; and column 15, row 8.
- **Tack:** harness hangs in the tack room and lies in the north-east stall (columns 17–18, rows 5–6). The bridle that matters for the puzzle is the one on the tack room pegs at column 10, row 4. The tangled harness in the north-east stall holds the Essence (step 6).
- **Cover:** the solid plank walls block movement and sight. The fences, gates, hitching rail and workbench are low: half cover where they obstruct an attack. Crates give cover for one hero. The fallen planks give no cover.
- No premature guest identities or storyline revelations.

##### Optional investigations and stall identities

Describe obvious features freely. Easy DC = 10 + floor(L/4); medium DC = 12 + floor(L/3); hard DC = 14 + floor(L/2). Failed optional checks give no additional information, not damage. No separate first-visit trap.

| Feature | Optional check | Discovery |
|---|---|---|
| Ghost horses | Intelligence (Religion), easy | Spectral scenery, not physical mounts. |
| Plaques | Existing medium Investigation or Animal Handling | Identify each horse's name. |
| Hanging bridles | Wisdom (Animal Handling), easy | Differences between harnesses. |
| Matching bridle | Intelligence (Investigation), easy | Markings correspond to plaques; not a mandatory extra check. |
| Workbench horseshoe | Intelligence (History), easy | Ordinary stable equipment. |
| Broken northwest gate | Intelligence (Investigation), easy | Previous damage. |
| Consecrated threshold | Intelligence (Religion), medium | Existing suppression properties. |
| Moonlit harness | Intelligence (Arcana), medium | Supernatural energy; not Essence release. |
| Empty hay stall | Wisdom (Survival), easy | Prepared for another horse. |
| Rope net | Intelligence (Investigation), easy | Ordinary storage equipment. |
| Fallen planks | Wisdom (Perception), easy | Clear movement lanes. |
| Carved pumpkin | Intelligence (Investigation), easy | Halloween decoration. |

The northwest stall contains three ghost horses and Ember's plaque; northeast contains Moonshadow's plaque, a ghost horse and the tangled Essence harness; southwest contains four ghost horses and Thunder's plaque; southeast is the empty bridle destination and Burning Stable area. Tack room contains the bridle, threshold and earned clue; south store offers applicable crate cover but is a dead end. The aisle is the mounted combat arena. All eight painted horses are scenery; they may react atmospherically to Animal Handling but never act, become mounts or grant extra combatants. Preserve solid partitions, barred windows, low fences and normal gate access. Lanterns and moonlight are not radiant damage. The carved pumpkin is scenery, not a required objective.

#### 4. The Lost Bridle (puzzle / counterplay)

The heroes have three ways to blunt the riders. Tell the players about each one when their heroes look for it.

1. **Hang the bridle.** First identify all three horse-name plaques (step 3). Then a hero carries the matching bridle from column 10, row 4 to the empty stall and hangs it on the south-east stall gate, standing at column 15 or 16, row 13 (one action). All riders lose mounted movement until the end of their next turns. Once per encounter.
2. **Open a marked stall gate.** Mark the south-east stall gate (columns 15–16, north side of row 14). A hero beside it makes a medium Athletics check. Success swings it open to create half cover; leave the route open. On a failure the gate remains.
3. **Use the consecrated threshold** at columns 9–10, row 8. It suppresses Fear Aura and Phantom Charge while a rider stands there.

##### Run the Lost Bridle

| Plaque | Symbol | Existing position |
|---|---|---|
| Ember | Sun | C4 R8, northwest |
| Moonshadow | Crescent | C15 R8, northeast |
| Thunder | Lightning | C4 R13, southwest |

These fictional horse names and symbols do not reveal former guests. Use the existing medium Investigation or Animal Handling check for each plaque; track three successes, retry failed identification as appropriate. The matching bridle at C10 R4 bears all three symbols. No fourth plaque or extra mandatory matching check. After all three names are identified, carry the bridle to the empty southeast gate, standing at C15 or C16 R13, and spend the existing action hanging it.

> A distant horse neighs. Spectral hooves fall silent and the rider's mount begins fading. “You dare interfere with my pursuit?”

Once per encounter, all riders lose mounted movement until the end of their respective next turns. Below L6 the mount ability is locked; the puzzle grants no artificial speed penalty. Preserve ordinary walking speed and existing pursuit modifiers. Do not treat the bridle as automatic victory or an extra reward.

At the southeast gate, an adjacent hero uses the existing medium Athletics check to swing it open, providing half cover where it obstructs an attack while leaving the route open. Failure leaves it in place. This gate is distinct from the repeat-only northeast trap. Ordinary cover does not automatically negate all charges.

The consecrated threshold occupies C9–10 R8. A Large rider counts as standing there when its legal footprint overlaps either square. Suppress only Phantom Charge (L7) and Fear Aura (L10) while occupied; no healing, immunity or suppression of ordinary axe attacks. Apply normal size and movement rules when heroes lure or move a rider there.

#### 5. Combat

Roll initiative when hostilities begin. The riders stand where you placed them in step 1.

- D4 [[Headless Horseman]] per committed group; sum matching destinations, full individual HP, no automatic minions.
- Use unlocked profile abilities only. Special actions replace the Attack action.
- **The ride twist only:** on initiative 20, telegraph one reachable 30-ft lane that crosses no walls. Use row 11 from column 12 to column 17 (east half of the aisle) or row 10 from column 3 to column 8 (west half of the aisle). On the next initiative 20, spectral hoofprints rush through it: Dexterity save or H d8 bludgeoning and prone; half damage and no prone on a success. Repeat with a different lane.
- **Looking for a head twist only:** one rider prioritizes a visible hero chosen by costume or distinctive mask. No extra attacks or soul capture.
- **Burning stable twist only:** mark the hay heaps at columns 16–19, rows 15–18; the south-east stall is the marked stall. Smoke lightly obscures the room. After three rounds it heavily obscures the marked stall. An adjacent hero's action and a medium Athletics or Survival check extinguishes the fire; on a failure the fire remains. No escalating automatic damage.

##### Roleplay and combat tactics

The Horseman speaks Common and Infernal. Use the following dialogue without premature storyline revelations.

| Hero action | Response |
|---|---|
| Greets rider | “Stand aside.” |
| Asks what it seeks | “What was taken from me.” |
| Shows a mask | “That face... let me see it.” |
| Reads plaque | “Those names are not yours to speak.” |
| Retrieves bridle | “Return it to me.” |
| Offers help | “Many have offered. None have returned.” |
| Asks about mansion | “My road always leads back here.” |
| Uses radiant magic | “Keep that light away.” |
| Dismounts rider | “I will pursue you on foot if I must.” |
| Requests passage | “There is no escape from the hunt.” |

Optional medium Wisdom (Insight) recognizes obsessive pursuit; medium Charisma (Persuasion) encourages conversation; easy Wisdom (Animal Handling) interprets spectral horse gestures. No surrender, additional rewards, free actions or compulsory bargains.

Use [[Headless Horseman]]: HP = 16 + 10L, AC = 13 + floor(L/3), attack = 3 + H, save DC = 10 + floor(L/2), normal damage = (1 + floor(L/4))d8 + H. Large undead, base speed 40 ft., darkvision 120 ft. One attack L1–4, two L5–10, three L11–20; special actions replace Attack action. Apply shared Tricks after scaling, full individual HP. Contest open lanes, use Throwing Head against distant targets when unlocked, protect the tack room through legal actions, pursue separated heroes and reposition against radiant attacks. No movement through solid walls. For merged encounters beyond four riders, assign distinct legal Large footprints in connected accessible spaces, keeping arrival and essential objective approaches usable. If exceptionally crowded, stage remaining rolled riders as legal space becomes available; no bonus attacks or turns, no reduced quantities or HP, no victory while riders remain to enter. Respect normal squeezing and cover rules.

Cursed Axe: 5-ft melee, split total damage into slashing rounded up and necrotic rounded down. Throwing Head (L3): ranged 30/90 ft., split normal damage into bludgeoning rounded up and psychic rounded down, head returns at end of attack. Apply defenses to each component separately. The carved pumpkin is not the thrown head. No instant death, decapitation, soul capture or special death-save penalty.

Radiant vulnerability and poison damage immunity at all levels; charmed, exhaustion, frightened and poisoned condition immunity. Cold resistance L5, necrotic resistance L10, psychic immunity and nonmagical weapon resistance L15, paralysis immunity L17. No unlisted defenses.

##### Level-gated abilities and mounted counterplay

- L2 Revenant's Vengeance: once per encounter mark attacker within 60 ft. for three rounds; knows direction on same plane, +10 ft. movement while pursuing, one mark per rider.
- L3 Throwing Head; L5 Multiattack (two axe/head attacks); L6 Spectral Rider: bonus action once per encounter summon integrated steed, mounted speed 60 ft. No separate mount HP, turn, attack or Essence. Radiant hit or bridle temporarily dismisses the mount until end of next turn as specified; track each rider's mounted state and summon use, restore temporary state when duration ends without granting extra summons.
- L7 Phantom Charge: action recharge 5–6 (4–6 at L20), mounted move up to speed in accessible lane, one target within reach makes scaled Dexterity save; H d10 slashing and prone on failure, half/no prone on success. Suppressed on threshold; do not grant extra attacks or hit every creature along route. No illegal path through walls or occupied terrain.
- L9 Dullahan's Curse: visible enemy within 30 ft., Wisdom save or disadvantage on next attack and ability check before end of next turn. No permanent curse or death trigger.
- L10 Fear Aura: enemies starting within 10 ft. make Wisdom save or frightened until start of next turn; one save per turn across riders, success grants encounter immunity to aura. Suppressed on threshold.
- L11 Greater Multiattack; L13 Deathly Fog: action once per encounter, heavily obscured 15-ft radius within 30 ft. for two rounds, one active fog across encounter.
- L14 Terrifying Visage: enemy within 30 ft., Wisdom save or frightened until end of next turn, failure by 5 also speed 0. No paralysis.
- L15 Galloping Specters: action recharge 6, 30-ft line Dexterity save, H d10 necrotic and prone on failure, half/no prone on success; one use across riders per round. Separate from Ride twist and Phantom Charge.
- L17 Legendary Resistance once/day, twice at L20; L18 Relentless Ride once per round move half current speed without opportunity attacks, no attack; L19 Despairing Strike once per turn on axe hit, Wisdom save or no reactions until end of next turn, nonstacking. L20 improves Phantom Charge recharge and Legendary Resistance only.

##### Existing twist presentation

**1–2, The Ride:** On initiative 20 mark one existing 30-ft lane: east C12–17 R11 or west C3–8 R10. Describe spectral hoofprints and approaching hooves; resolve at next initiative 20, scaled Dexterity save (DC 10 + floor(L/2)), H d8 bludgeoning and prone on failure, half/no prone on success. Then telegraph a different reachable lane. If no legal alternate exists, do not invent a path through solid terrain. One exposure per resolution, not per square. This environmental effect is independent of level-gated mount abilities.

**3–4, Looking for a Head:** One rider prioritizes a visible hero by distinctive costume or mask. “That face... could it be mine?” Ordinary targeting and attacks only; no additional damage, compulsory costume change or soul capture.

**5–6, Burning Stable:** Mark southeast hay C16–19 R15–18. Smoke lightly obscures the room, and after three completed rounds heavily obscures only the marked stall. Describe growing smoke without extra penalties. An adjacent hero spends an action and makes the existing medium Athletics or Survival check to extinguish; failure leaves fire active, success removes fire-generated obscuration. No spreading damage, suffocation, collapse or escalating automatic fire damage. Track separately from Deathly Fog.

Distinct twists coexist; identical effects apply once.

#### 6. Defeat and Essence of Despair

The Essence is trapped in the tangled harness in the moonlit north-east stall, columns 17–18, rows 5–6, reached through the stall gate at columns 15–16. Inside is a spectral riding spur filled with cold blue flame.

- **Release:** a hero next to the harness spends an action and makes a medium Animal Handling or Investigation check to untangle the spur. On a failure it stays tangled; they can try again.
- Heroes can do this at any time during the visit, before, during or after the fight.
- Nobody leaves until all the riders are cleared: a hero who goes out through the west doorway earlier is returned to the nearest open square just inside it, column 3, rows 10–11. The DM can lift the seal.
- **Won when:** Every rolled monster and active hostile summon is defeated, destroyed, permanently banished or otherwise removed according to its profile, with all applicable return abilities resolved. Temporary control, tactical retreat and releasing the Essence do not count as victory. Every rolled rider must be cleared; the spectral steed is part of its rider, not a separate foe. If you lift the seal and the group leaves before that, the group has failed: no Essence, no candy roll and no short rest.

Award one Essence of Despair per successful committed group roll. Resolve containment at reunion (see [[Essence]]).

##### Discover the spectral spur

> Beneath the cold moonlight a tangled harness lies abandoned in the straw. Something glows between the straps: a riding spur filled with pale blue flame. A distant voice sighs.

Reach the northeast stall through its existing unlocked gate. Adjacent to the harness at C17–18 R5–6, spend one action and make the existing medium Animal Handling or Investigation check. Failure leaves it tangled; retry permitted.

> *On release:* The straps fall away and blue flame curls around the spur. This is the Essence of Despair.

Release before, during or after combat; all rolled riders must be cleared for successful reward; releasing the Essence is not a separate condition (ruling, design review 2026-12-15). One Essence per successful committed group roll, never per rider or steed. At reunion retain DC 15 Wisdom containment or voluntary absorption, once-per-day power to frighten an enemy for one minute and voice echoing with sorrow. No new targeting or saving throw requirement; defer to authoritative [[Essence]] rules.

#### 7. Clue and return

- **Clue:** an appropriate prop may deliver the next ordered clue only upon a new highest unique bottled milestone. Use the tack room, column 11, row 7. No premature guest identities or storyline revelations.
- **Exit:** the stable doorway at the west steps (column 2, rows 10–12) opens to the hall. It stays sealed until every rider falls (step 6).

Return to [[00 Start]].

> *On final defeat:* The last rider lowers its axe. Spectral hooves fall silent, and the ghost horses fade into the moonlight. The carved pumpkin flickers. Beyond the western doorway comes one final gallop, then the familiar entrance hall appears.

Reveal only the earned ordered clue at tack room C11 R7, without another mandatory check; use reunion fallback if milestone confirmed after return.

> *Alistair on return:* “Despair can turn even the most determined soul into a prisoner of its own pursuits, honored guests. Remember what you are searching for, lest you forget why you began.”

Reconcile Essence, candy, clues, advancement, resurrection and eligible rests under established reunion order; close the shared expedition round once.

#### 8. Repeat and simultaneous rolls

- **Matching rolls:** sum matching destinations. Each group rolls D6; identical twist effects apply once.
- **Repeat visits:** roll fresh D4 quantities. A repeated twist effect advances to the next distinct effect, wrapping. Familiar trap checks have advantage. Monsters remember the heroes and props rearrange. No extra attacks or automatic elite minions.
- **Repeat-only hard trap — Falling Stall Gate:** add one telegraphed hard trap, marked separately from the gate in step 4: use the north-east stall gate at columns 15–16, on the aisle side. Dexterity save DC 14 + floor(L/2); H d10 bludgeoning damage and prone on a failure, half damage on a success; once.
- Follow [[Dungeon Master's Guide]] for death, reunion and clock.

##### Repeat presentation

> The familiar horses stand motionless beneath the windows. Several harnesses have changed places. “You cannot outrun me forever.”

Rearrange movable props only on reachable squares; retain fixed objectives and record any moved props and hints. Preserve fresh quantities, familiar-trap advantage, distinct twist substitution and original artwork.

**The Last Gallop** is the thematic name for existing Falling Stall Gate, not a second trap. At the northeast gate C15–16 on the aisle side, telegraph uneven hinges, creaking wood and broken nails. First deliberate opening or attempted passage through the armed gate triggers the existing hard Dexterity save (DC 14 + floor(L/2)), H d10 bludgeoning and prone on failure, half damage/no prone on success. One activation per visit, not per square. Ordinary observation does not trigger it. Leave the existing stall approach usable after activation so Essence remains accessible. Distinguish this from the southeast gate counterplay.

### Map — tactical staging

**Encounter identity:** Interrupt charge lanes and recover the bridle.

North is the top of the map. Place props and monsters on reachable grid squares; solid terrain blocks movement, and cover applies when it obstructs an attack. Printed scenery is not an extra combatant. These staging notes use the existing scaling, traps, twists, repeat rules, clue milestones and Essence awards, not additional mandatory checks or damage.

| Visible feature | DM staging and interaction |
|---|---|
| West steps (column 1, rows 10–11) and the doorway at column 2 | Entry and return. |
| North-west stall (columns 2–7, rows 2–7), south-west stall (columns 2–7, rows 14–18) and north-east moonlit stall (columns 14–19, rows 2–7) | Three plaque tokens by the stall gates: column 4, row 8; column 4, row 13; column 15, row 8. The south-east hay stall (columns 14–19, rows 14–18; no horses printed) is the empty stall for the bridle; printed horses are scenery, not monsters or staging cues. |
| Central aisle (columns 3–19, rows 8–13) | Reachable 30-ft Ride lanes that cross no walls: row 11, columns 12–17; row 10, columns 3–8. |
| Stall gates and partitions | Use the existing gate interaction at the south-east stall gate (columns 15–16) to create half cover, leaving the route open. |
| Hay, tack and the store | Bridle on the tack room pegs at column 10, row 4; hay at columns 16–19, rows 15–18 for the fire twist; north-east gate (columns 15–16) for the repeat trap; the tangled harness in the north-east stall (columns 17–18, rows 5–6) holds the Essence (step 6). The south store is a dead end. |

**Run at the table:** Stage Riders in clear aisles. Players may recover the bridle or fight from cover; the consecrated threshold is at columns 9–10, row 8, at the mouth of the tack room. Printed horses are scenery, not additional mount combatants. Essence spur in the tangled north-east harness (columns 17–18, rows 5–6), released at any time; the clue, when earned, in the tack room (column 11, row 7); return via the entry.

### Encounter setup

Each group rolls D6; identical twist effects apply once.

| D6 | Twist |
|---|---|
| 1–2 | The ride: initiative 20 telegraph one 30-ft lane; next initiative 20 spectral hoofprints rush through it, Dexterity save or H d8 bludgeoning and prone, half damage and no prone on success; repeat with a different lane. |
| 3–4 | Looking for a head: one rider prioritizes a visible hero chosen by costume or distinctive mask; no extra attacks or soul capture. |
| 5–6 | Burning stable: smoke lightly obscures room; after three rounds heavily obscures one marked stall. Adjacent action and medium Athletics or Survival check extinguishes fire; no escalating automatic damage. |

Size: 20 x 20 squares
Essence: columns 17–18, rows 5–6
Windows: 3

---

## 11 Demon Inferno Pit

Canonical source: [[11 Demon Inferno Pit]].

**VTT checkpoint:** After the expedition rolls, move the committed group to this map and build once. Use the room-specific checks, monster card and initiative for the actions below. Track any counterplay manually or with the Story checklist. Confirm completion before returning the group to the hall.

**Monster:** [[Demon]] · **Essence:** Essence of Annihilation

![11 Demon Inferno Pit map](../Lairs/images/11%20Demon%20Inferno%20Pit%20map.jpg)

![[Demon.webp|320]] ![[Demon token.png|120]]

### Scene — DM runbook

D20 result 11. The map is 30 squares across and 30 rows down. Follow the numbered steps in order with the map in front of you. Squares are written as column and row: column 1 is the left edge, row 1 is the top, and north is the top. A walled stone arena fills columns 8–23, rows 10–21, on a lake of lava; two stone arms cross the lava to doors at the west and east edges. Place props in accessible positions, not necessarily printed on map. L is locked average hero level, H = ceil(L/2).

> *Read aloud:* A pit of red lantern fire lights a ring of cracked stone. A horned silhouette offers a bargain: 'One little gift, and you need never fear the flames.'
>
> *Turn it down:* Embers rise through a cavern of glowing stone.

- **1. Before opening the door:** Finish the dice in the entrance hall before you show the map. Follow the round procedure in [[Dungeon Master's Guide]].
  - Roll D4 [[Demon]] per committed group; sum matching destinations, full individual HP, no automatic minions.
  - Each group rolls D6 on the twist table under Encounter setup; identical twist effects apply once.
  - Mark seals and safe ground before initiative. None of these is drawn as a prop, so place tokens before the players see the map.
    - Seal 1: column 11, row 7, on the glowing floor glyph in the north-west chamber.
    - Seal 2: column 20, row 7, on the matching glyph in the north-east chamber.
    - Seal 3: column 16, row 24, on the ring glyph in the south central recess.
    - Consecrated platform: columns 6–7, row 15, at the inner end of the west arm.
    - Lava surge twist only: one 10-ft square at a time, for example columns 13–14, rows 19–20 or columns 20–21, rows 15–16.
- **2. Reveal the map:** Show the map and place the heroes in single file on the west stone arm, columns 4–7, row 15. Read the read-aloud text, or its "Turn it down" line.
  - Tell the players where the picture differs from the words. The "pit" is the lake of lava around the stone. The "ring of cracked stone" is a square walled arena. The "red lantern fire" is fire bowls and glowing wall vents; no lanterns are drawn.
  - Point out what the heroes see:
    - West arm: a stone walkway along row 15, columns 3–7, with lava on both sides. Its west end (inside column 3) is a gothic door in the rock, drawn on the map; it stands open in the room setup but stays sealed until the fight is won (step 6).
    - East arm: the same along row 15, columns 24–28, ending at a matching gothic door (inside column 28), closed and unlocked. This is the alternate entry.
    - Central stone arena: columns 8–23, rows 10–21, inside a low stone parapet that does not block sight. Open flagstones with glowing cracks.
    - Glowing star in a ring: columns 14–17, rows 14–17, centred where columns 15 and 16 meet rows 15 and 16. This is the pentagram. It is not automatically damaging.
    - North-west chamber: columns 9–12, rows 5–9, with three glowing vents in its north wall (row 5) and a glyph on the floor (columns 10–11, row 7). North-east chamber: columns 19–22, rows 5–9, the same, glyph at columns 20–21, row 7. Both are walled in tall stone and open south into the arena.
    - North corridor: column 15, rows 7–9, between the chambers. It is a dead end at the lava.
    - Southern recesses, all opening north from the arena: south-west (columns 9–11, rows 22–25), south central (columns 13–17, rows 22–25, with a ring glyph at column 16, row 24) and south-east (columns 19–21, rows 22–25).
    - Fire bowls: columns 9–10, rows 10–11 (the large one in the north-west corner; it matters, step 6); column 14, row 10; column 18, row 10; column 8, row 13; column 8, row 17. Each blocks its square.
    - Boulders: a heap at columns 20–22, rows 11–14; loose rocks at column 11, row 16 and columns 10–11, rows 19–20.
    - Broken low walls: columns 17–19, rows 12–13; columns 10–12, rows 18–19; columns 19–21, rows 17–19.
    - Four plank walkways out over the lava, two west (columns 3–6, rows 8–10 and rows 20–22) and two east (columns 25–28, the same rows), not joined to anything. Lava separates them from the arms and the arena: heroes cannot walk to them, but flying, jumping-by-magic or teleported creatures can stand there. The Dungeon Master moves those creatures there by hand; the room setup marks the lava round them as a hazard.
    - A rune circle floating in the lava at columns 4–7, rows 24–26. It is scenery, like the lava falls along the north edge and the banners on the rock.
  - Announce terrain rulings before play: the lava is impassable to ordinary walking; the plank walkways can only be reached by flying or teleporting. Neither door is physically locked, but both remain supernaturally sealed against departure until all Demons are cleared.
  - The room is brightly lit by the lava. Nothing is truly dark.
  - Ask the heroes what they do. Do not start combat yet.
- **3. Exploration and roleplay:** Speak as the horned silhouette on the star, columns 15–16, rows 15–16. It repeats its offer: 'One little gift, and you need never fear the flames.'
  - Soul bargain twist only: one willing hero may offer a harmless lock of hair for +2 attack until encounter ends; Demons gain advantage on saves against that hero. Disclose both effects. No obligation, permanent price or candy ledger change.
  - Without that twist the offer is only talk. No hero gains or loses anything.
  - Consecrated platform (columns 6–7, row 15): it halves Demon attack/spell damage while standing on it and suppresses aura. Tell a hero who steps on it that the heat fades.
  - Cracks, vents and rocks give cover where appropriate. The glowing cracks are decoration. Do not add extra lava pulses.
- **4. Seal the Furnace (puzzle):** Three marked infernal seals on accessible stone: column 11, row 7; column 20, row 7; column 16, row 24. The heroes may disable seals or fight directly.
  - A hero at a seal spends an action and makes a medium Arcana or Religion check. One action per seal.
  - Success: that seal is done. Completing all extinguishes fiery aura and lava surge hazards for encounter.
  - Failure: each failed attempt triggers H d8 fire to creatures within 5 ft. of the attempted seal (including the interacting hero), medium Dexterity save half. Telegraph the affected area before the attempt.
- **5. Combat:** Roll initiative when the heroes refuse the bargain, touch a seal or attack. Use unlocked profile abilities only; special actions replace Attack action.
  - Place rolled Demons on central stone and connected recesses. Use the star (columns 15–16, rows 15–16), the mouth of the north-west chamber (column 10, row 9) and the mouth of the north-east chamber (column 21, row 9). Put a fourth at column 15, row 21, in front of the south central recess.
  - A hero on the consecrated platform (columns 6–7, row 15) takes half damage from Demon attacks and spells, and the aura is suppressed there.
  - Apply the rolled twist as written in the table under Encounter setup.
    - Lava surge: at initiative 20 mark one accessible 10-ft square, for example columns 13–14, rows 19–20. At the next initiative 20 creatures there make the save. One zone at a time.
    - The pit breathes: no pit is drawn in the floor. The marked pit is the lava around the arena and the arms. A creature that falls in is lifted to an accessible edge and takes H d6 fire (Dexterity save half), no instant death.
    - Soul bargain: see step 3.
- **6. Defeat and Essence of Annihilation:** The Essence is trapped in the large fire bowl in the north-west corner of the arena, columns 9–10, rows 10–11. Inside is a coal glowing beneath a glass-black shell.
  - Release: from a square next to the bowl, a hero spends an action raking the coal out and makes a medium Arcana or Religion check. Failure: the interacting hero takes H d8 fire damage, medium Dexterity save for half; the hero can try again.
  - Heroes can do this at any time during the visit, before, during or after the fight.
  - Nobody leaves until all the Demons are cleared: a hero who goes through an arm door earlier is returned to the nearest open square just inside it (column 4, row 15 for the west door; column 27, row 15 for the east door). The DM can lift the seal.
  - **Won when:** Every rolled monster and active hostile summon is defeated, destroyed, permanently banished or otherwise removed according to its profile, with all applicable return abilities resolved. Temporary control, tactical retreat and releasing the Essence do not count as victory. No bargain or surrender ends the fight. If you lift the seal and the group leaves before that, the group has failed: no Essence, no candy roll and no short rest.
  - One Essence of Annihilation per successful committed group roll.
  - Resolve containment at reunion.
- **7. Clue and return:** An appropriate prop may deliver the next ordered clue only upon new highest unique bottled milestone. No premature guest identities or storyline revelations.
  - When a clue is earned, place it at a seal. The south central recess (column 16, row 24) is the easiest to reach.
  - **Exit:** obsidian arch opens to hall. It is the gothic door at the west end of the west arm (column 3, row 15), the way the heroes came in. It stays sealed until every Demon falls (step 6).
  - Return to [[00 Start]] and follow [[Dungeon Master's Guide]] for reunion, rewards and clock.
- **8. Repeat and simultaneous rolls:** Use the Repeat visits section at the end of this note for a second visit.
  - Repeat visit: the Infernal Seal trap goes in a northern alcove, separate from the three puzzle seals. Use the north corridor, column 15, row 7.
  - Matching rolls: sum the D4 quantities; each group rolls its own twist and identical effects apply once. A second group enters on the east arm, columns 24–27, row 15.

### Expanded gameplay guidance

#### Arrival and earned hints

> The Devil's Die settles on eleven. The carved Demon's eyes ignite. Heat radiates from the doorway. Alistair steps aside. “The most dangerous bargains, honored guests, are often the ones that appear to cost you nothing.”

Within the existing trust-dependent hint allowance, Alistair may offer: “Even infernal creatures fear certain kinds of light” (radiant vulnerability); “Three seals feed the furnace” (puzzle); “Not every glowing symbol is dangerous” (decorative cracks and pentagram); “There is sacred ground beyond the doorway” (platform); or “Understand both sides of a bargain before accepting it” (Soul Bargain). No extra hints.

> *Optional expanded arrival:* You emerge upon a narrow stone bridge over molten lava. A stone fortress rises beyond it, red banners hanging from its walls. Glowing symbols mark several chambers. At the center, a pentagram burns beneath a horned figure. A clawed hand extends toward you. A voice enters your thoughts: “One little gift, and you need never fear the flames.”

Allow observation and conversation under the existing initiative triggers. The actual arena is square, not a circular pit. Use the existing turn-it-down narration as needed.

#### Investigation and individual locations

Easy DC = 10 + floor(L/4); medium DC = 12 + floor(L/3); hard DC = 14 + floor(L/2). Describe visible features freely. Failed optional checks give no additional information, not damage or automatic hostilities. They do not replace committed seal or Essence checks.

| Feature | Optional check | Discovery |
|---|---|---|
| Pentagram | Intelligence (Arcana), easy | Infernal symbolism, no automatic damage. |
| Northwest glyph | Intelligence (Arcana), medium | Furnace binding. |
| Northeast glyph | Intelligence (Religion), medium | Infernal binding. |
| Southern glyph | Intelligence (Arcana), medium | Third binding. |
| Consecrated platform | Intelligence (Religion), medium | Existing protection. |
| Cracks | Intelligence (Investigation), easy | Stable stone, decorative glow. |
| Fire bowls | Intelligence (Arcana), easy | Magical flames. |
| Northern vents | Intelligence (Investigation), easy | Atmospheric heat. |
| Boulders | Wisdom (Perception), easy | Potential cover. |
| Broken walls | Intelligence (Investigation), easy | Protected firing positions. |
| Isolated platforms | Wisdom (Perception), easy | No connected path; legitimate flight or teleportation needed. |
| Floating lava rune | Intelligence (Arcana), medium | Distant ceremonial symbol, not a seal. |
| Demon | Intelligence (Religion), medium | Applicable profile defenses and weaknesses. |

West arm is the entry and protective approach; east arm is alternate entry. Central pentagram is the main combat and roleplay area. Twin northern chambers contain seals; central north corridor is a dead end and repeat hazard. Southwest and southeast recesses provide repositioning, not new rooms. South central recess contains third seal and preferred earned clue. Northwest large fire bowl contains Essence; other bowls, banners, vents and lava falls are scenery or existing obstacles. Plank platforms are disconnected tactical positions only, not additional dungeons. Preserve tall walls, low parapets, cover and existing bright lighting.

#### Seal the Furnace

| Seal | Symbol | Existing location |
|---|---|---|
| Flame | Flame | C11 R7 |
| Wrath | Horned face | C20 R7 |
| Ruin | Four-point star | C16 R24 |

These are thematic identities for existing tokens. At a seal use the existing action and medium Arcana or Religion check; any order, track three successes. Failure leaves seal active and retry is permitted.

> The seal pulses. Heat rises around it, warning anyone within five feet.

**Infernal Backlash:** Each failed committed attempt affects creatures within 5 ft. of the attempted seal, H d8 fire, medium Dexterity save half. Examination alone is harmless. This clarifies the previously unspecified nearby radius.

> The final seal fractures. Threads of flame withdraw from the Demon. “You would extinguish my furnace?”

All three disabled suppress Fiery Aura and Lava Surge for the encounter, including a pending surge. They do not remove lava, other fire attacks, Hellfire Eruption, ordinary attacks or the Essence. No partial mechanical benefit, extra reward or mandatory puzzle gate.

#### Protective platform and lava

At C6–7 R15 a hero occupying the consecrated platform takes half damage from Demon attacks and spells and Fiery Aura is suppressed there. Describe fading heat. No universal immunity, healing or protection against unrelated environmental hazards, repeat traps or seal backlash. Do not let Demons destroy the platform. Large creatures approaching the narrow arm obey ordinary squeezing and footprint rules.

Lava is impassable to ordinary walking; connected stone is safe except for explicitly triggered hazards. Low parapets block movement but not sight; tall walls obstruct both. Bowls occupy squares; no additional contact damage. Only legitimate flight, teleportation or applicable magical movement reaches isolated platforms. The floating rune remains scenery.

**Lava falls (approved clarification):** Whether or not The Pit Breathes is active, a creature that accidentally falls into marked lava is lifted to the nearest legal accessible edge and takes H d6 fire, scaled Dexterity save (DC 11 + floor(L/2)) for half. Resolve once per fall, not per square; normal damage defenses and death rules apply. No automatic death, continuing damage or deliberate walking across lava. Only the actual Pit Breath twist grants +10 ft. flying speed to creatures already able to fly. The Demon has no flying speed. Do not invent an inaccessible landing position; choose an unoccupied legal space with the creature's appropriate footprint.

#### Dialogue and voluntary bargain

The Demon speaks Abyssal and Infernal and has telepathy 120 ft.

| Hero action | Response |
|---|---|
| Greets it | “Welcome to my furnace.” |
| Asks about flames | “Everything burns eventually.” |
| Requests passage | “Freedom is never free.” |
| Asks about mansion | “Even destruction has its master.” |
| Refuses offer | “Then you have chosen the fire.” |
| Accepts offer | “A little gift. Such a small price.” |
| Examines seal | “Leave what you do not understand.” |
| Disables seal | “You dare diminish my power?” |
| Uses radiant magic | “Extinguish that wretched light!” |
| Discovers Essence | “You would steal annihilation itself?” |

Optional medium Wisdom (Insight) recognizes manipulation; medium Charisma (Persuasion) encourages discussion of seals; medium Charisma (Deception) conceals immediate intentions. No surrender, free actions, additional rewards or premature storyline revelations.

Only with Soul Bargain, disclose both effects before the choice: one willing hero offers a harmless lock of hair for +2 attack until encounter end; Demons gain advantage on saves against that hero. Track both on the same hero. No other price, actual soul transfer, permanent contract, candy or Essence change. Without twist, offer is atmospheric only. Refusal triggers existing initiative procedure; do not coerce acceptance.

#### Combat staging and scaling

Use [[Demon]]: HP = 16 + 10L, AC = 12 + floor(L/3), attack = 3 + H, save DC = 11 + floor(L/2), damage = (1 + floor(L/4))d8 + H. Large fiend, speed 30 ft., darkvision 120 ft., no flight. One attack L1–4, two L5–10, three L11–20; special actions replace Attack action. Apply shared Tricks after scaling; full individual HP. Contest stone lanes and seals, use applicable cover against radiant attacks, pressure isolated heroes and use eligible areas against clustered targets. React only through legal actions. After seals are disabled, continue ordinary and remaining unlocked abilities.

For merged encounters exceeding four, place each additional rolled Demon on a distinct accessible Large footprint, avoiding arrivals, solid obstacles and essential objective access. Adjust listed anchors as needed. In exceptional crowding, stage remaining rolled Demons as legal space opens, preserving full quantities and HP without free attacks or turns; no victory while any remain to enter. No automatic minions.

Radiant vulnerability and poison damage immunity at all levels; charmed, frightened and poisoned condition immunity. Fire resistance L5, cold/lightning resistance L9, nonmagical weapon resistance and Magic Resistance L10. No fire immunity or additional defenses. At L14 Demonic Resilience uses reaction once per round to reduce incoming damage by H (minimum zero) except radiant or psychic.

#### Level-gated infernal abilities

- L1 Claws (slashing) and Bite (piercing), reach 5 ft.; Infernal Nature retains existing consecrated-ground interaction.
- L2 Ember Spit: action, visible enemy within 30 ft., scaled Dexterity save, H d6 fire half on success.
- L3 Corrupting Presence: action, enemy within 30 ft., Wisdom save or frightened until end of next turn; no permanent corruption.
- L5 Multiattack; L6 Infernal Flail: action recharge 5–6, 10-ft melee scaled normal damage split bludgeoning (rounded up) and fire (rounded down), Strength save or prone on hit. Apply defenses separately; no extra attack.
- L7 Fiery Aura: bonus action once per encounter, three rounds (five at L20), enemies starting within 10 ft. Constitution save, H d4 fire half on success, one exposure per turn across Demons. Suppressed by seals or consecrated ground. Below L7 flames are atmospheric.
- L9 Infernal Rage: bonus action once per encounter for two rounds, advantage on first attack each turn, +10 ft. speed, must approach nearest visible creature; no bonus damage.
- L10 Magic Resistance: advantage on saves against spells; L11 Greater Multiattack.
- L13 Hellfire Blast: action recharge 6 (5–6 at L20), 30-ft line, Dexterity save, 2H d10 fire half on success, one activation across Demons per round.
- L14 Demonic Resilience as above; L15 Summon Imp: action once per encounter, one active summoned ally across encounter, the [[Lair Scaling#Summoned ally stats|shared summoned-ally stats]] and fire resistance; no recursive summon or Essence.
- L17 Legendary Resistance once/day, twice at L20; L18 Infernal Stride once per round move up to speed without opportunity attacks, no additional attack.
- L19 Hellfire Eruption: action once per encounter, mark 15-ft-radius area within 60 ft.; at start of activating Demon's next turn resolve Dexterity save, 2H d10 fire half on success. One active marker across Demons. Telegraph glowing stone and warn heroes to move clear. Separate from Lava Surge; seals do not suppress it. If the activating Demon is defeated before its next turn, there is no next turn to resolve its eruption.
- L20 Lord of the Furnace modifies only stated Legendary Resistance, Hellfire Blast recharge and aura duration.

#### Existing D6 twists

Use scaled Demon DC 11 + floor(L/2) for the previously unspecified Lava Surge and Pit Breath Dexterity saves. Track distinct effects independently; identical effects apply once.

- **1–2, Lava Surge:** On initiative 20 mark one accessible 10-ft square, e.g. C13–14 R19–20 or C20–21 R15–16, checking solid obstacles and valid floor first. Describe glowing cracks and rising heat. Resolve at next initiative 20, Dexterity save H d10 fire half on success. One marked zone at a time, no extra pulses or repeated per-square damage. Completing all three seals cancels the pending zone and stops future surges.
- **3–4, The Pit Breathes:** Heat lifts creatures already flying, granting +10 ft. flying speed. Use the lava-fall rule above; no automatic death or newly unlocked flight.
- **5–6, Soul Bargain:** One disclosed voluntary tradeoff as above; no extra reward.

#### Essence discovery and return

> Beneath the large fire bowl's flames lies a glass-black coal, its orange center glowing. The flames seem drawn toward it.

Adjacent to the bowl at C9–10 R10–11, spend the existing action and make medium Arcana or Religion check. Failure affects the interacting hero, H d8 fire, medium Dexterity save half; retry permitted. Distinguish this from seal backlash.

> The coal emerges and surrounding flames recoil. Something within its shell continues burning. This is the Essence of Annihilation.

Release before, during or after combat, but require all rolled Demons and applicable active summoned enemies cleared for successful reward; releasing the Essence is not a separate condition (ruling, design review 2026-12-15). One Essence per successful committed group roll, never per creature. At reunion preserve DC 15 Wisdom containment or voluntary absorption, once-per-day extra 2d6 fire damage on an attack and faint embers around hands; original [[Essence]] rules apply.

> *On final defeat:* The final Demon collapses into drifting embers. The pentagram fades. Across the western bridge the obsidian doorway opens. “Everything burns... eventually.”

Lava remains; no collapse or escape countdown. Reveal the earned ordered clue at a seal, preferably C16 R24, only at the applicable new highest unique bottled milestone without an additional mandatory check. Use established reunion fallback if milestone confirmed after return.

> *Alistair on return:* “Destruction is remarkably easy, honored guests. Creation requires considerably more patience. I hope you remember the difference.”

Reconcile Essence, candy, clues, advancement, resurrection and eligible rests in established reunion order; close shared expedition round once.

#### Repeat presentation

> The fortress emerges from the flames once more. The seals burn brighter. “You have tasted destruction. And yet you return for more.”

Keep fixed objectives and original artwork; rearrange only eligible movable props on reachable squares, recording positions before reveal. Preserve fresh quantities, familiar-trap advantage and distinct twist substitution.

**Mark of Damnation** is the thematic name of the existing repeat-only Infernal Seal, not another puzzle seal. At C15 R7 in the north corridor, telegraph an erratically pulsing rune and rising heat. First hero entering the designated armed square triggers hard Dexterity save (DC 14 + floor(L/2)), H d10 fire half on success, once per visit. Observation is harmless; heroes may bypass it. No new trap or mandatory objective.

### Map — tactical staging

**Encounter identity:** Cross safe stone and disable infernal seals.

North is the top of the map. Place props and monsters on reachable grid squares; solid terrain blocks movement, and cover applies when it obstructs an attack. Printed scenery is not an extra combatant. These staging notes use the existing scaling, traps, twists, repeat rules, clue milestones and Essence awards, not additional mandatory checks or damage.

| Visible feature | DM staging and interaction |
|---|---|
| Central stone arena (columns 8–23, rows 10–21) and glowing pentagram (the star, columns 14–17, rows 14–17) | Main arena; pentagram is not automatically damaging. |
| North twin chambers (columns 9–12 and 19–22, rows 5–9) and southern recesses (rows 22–25) | Place three seal tokens on the northwest, northeast and southern central glyphs: column 11, row 7; column 20, row 7; column 16, row 24. |
| Cracks, vents and rocks (fire bowls, boulders and low walls listed in step 2) | Cover where appropriate; mark one surge area only when twist applies. The large fire bowl at columns 9–10, rows 10–11 holds the Essence (step 6). |
| Outer lava and plank walkways (columns 3–6 and 25–28, rows 8–10 and 20–22) | Lava impassable to ordinary walking; flyers and teleporters may use the walled plank walkways; use the existing Pit Breath rescue/damage rule when active; otherwise use the same lava-fall recovery and damage procedure without the flight-speed bonus, as described below. |
| East/west connected stone arms (row 15, columns 3–7 and 24–28) | Entry/alternate entry; mark the consecrated platform at the inner end of the west arm, columns 6–7, row 15. Each arm ends at a drawn gothic door: the west one open (the way in), the east one closed and unlocked. |

**Run at the table:** Place rolled Demons on central stone and connected recesses. Mark seals and safe ground before initiative. Heroes can disable seals or fight directly. Do not add extra lava pulses. Coal Essence in the large fire bowl (columns 9–10, rows 10–11), released at any time; the clue, when earned, at a seal (column 16, row 24). On a repeat visit the Infernal Seal trap goes in the north corridor (column 15, row 7), separate from the three puzzle seals. The obsidian arch back to the hall is the gothic door at the west end of the entry arm (column 3, row 15).

### Encounter setup

Each group rolls D6; identical twist effects apply once.

| D6 | Twist |
|---|---|
| 1–2 | Lava surge: telegraph one accessible 10-ft square on initiative 20; next initiative 20 creatures there Dexterity save, H d10 fire, half on success; one zone at a time. |
| 3–4 | The pit breathes: flying creatures gain 10 ft. speed; a creature falling into marked pit is lifted to accessible edge, takes H d6 fire (Dexterity save half), no instant death. |
| 5–6 | Soul bargain: one willing hero may offer a harmless lock of hair for +2 attack until encounter ends; Demons gain advantage on saves against that hero. Disclose both effects; no obligation, permanent price or candy ledger change. |

Size: 30 x 30 squares
Essence: columns 9–10, rows 10–11
Windows: 0
Terrain: Lava, column 15, row 2, hazard
Terrain: Lava, column 4, row 13, hazard
Terrain: Lava, column 27, row 18, hazard
Terrain: Lava, column 15, row 28, hazard

### Repeat visits

Roll fresh D4 quantities. Repeated twist effect advances to next distinct effect, wrapping. Familiar trap checks have advantage; add one telegraphed hard trap: Infernal Seal: marked stone erupts; Dexterity save, fire damage. DC 14 + floor(L/2), H d10 damage, half on success; once. Mark the stone in the north corridor, column 15, row 7. Monsters remember the heroes, props rearrange, no extra attacks or automatic elite minions. Follow [[Dungeon Master's Guide]] for death, reunion and clock.

---

## 12 Skeleton Bone Crypt

Canonical source: [[12 Skeleton Bone Crypt]].

**VTT checkpoint:** After the expedition rolls, move the committed group to this map and build once. Use the room-specific checks, monster card and initiative for the actions below. Track any counterplay manually or with the Story checklist. Confirm completion before returning the group to the hall.

**Monster:** [[Skeleton]] · **Essence:** Essence of Undeath

![12 Skeleton Bone Crypt map](../Lairs/images/12%20Skeleton%20Bone%20Crypt%20map.webp)

![[Skeleton.webp|320]] ![[Skeleton token.png|120]]

### Scene — DM runbook

D20 result 12. The map is 18 squares across and 18 rows down; every position in this note uses that grid. Squares are written as column and row: column 1 is the left edge, row 1 is the top, and north is the top. Follow the steps in order with the map in front of you. Place props in accessible positions, not necessarily printed on map. L is locked average hero level, H = ceil(L/2).

**Step 1. Before opening the door.** Finish the dice in the entrance hall before you show the map. Follow the round procedure in [[Dungeon Master's Guide]].

1. Roll D4 Skeletons per committed group and sum matching destinations.
2. Each group rolls D6 on the twist table under Encounter setup. Identical twist effects apply once.
3. Place the puzzle tokens before the players see the map. None of them is drawn on the map.
   - Three niche marks with matching symbols: place tokens at column 8, row 9; column 11, row 11; and column 11, row 7 (the east foot of the altar steps).
   - Three loose nameplates, fallen from the carved tablets: place tokens on the west bone bank at column 8, row 8; on the east bone bank at column 11, row 8; and on the aisle floor by the dagger at column 10, row 13.
   - Skull choir twist only: place the choir object in the north central recess, columns 9–10, rows 3–4.
   - Bone rain twist only: choose one side of the aisle for the collapse from the bone heaps behind the rail, columns 8–9, rows 10–11 (west) or columns 10–11, rows 10–11 (east).

**Step 2. Reveal the map.** Show the map and place the heroes at the top of the south stairs, columns 9–10, rows 15–16. Read the read-aloud text below, or its "Turn it down" line. Then point out what the heroes see and ask what they do.

- South stairs: columns 9–10, rows 15–17. A skull-carved arch with a double door is drawn at their foot (columns 9–10, row 18). The heroes have just come through it; it stands open behind them. The southern door is physically unlocked but supernaturally sealed against departure until every rolled Skeleton is cleared, including pending reconstruction. The northern architectural door is solid wall, not an exit.
- Central aisle: columns 9–10, rows 8–14. It is the only clean floor, 10 ft wide, and it widens to columns 7–12 at row 14. A sword lies at column 9, rows 10–11 and a dagger at column 10, row 12.
- Bone banks: columns 8 and 11, rows 8–13. Low heaps of bones with seated skeletons, between the aisle and the rails. These are the low partitions.
- Stone blocks: tall blocks stand along both sides of the aisle in columns 7 and 12, at rows 4–8, 9–10, 11–12 and 13–14. They block sight and movement. Low stone rails join them along both sides of the aisle: heroes can see and shoot over the rails but not walk through. There is no gap: everything beyond the rails is scenery.
- Altar: broad steps at columns 8–11, row 7, and a carved slab at columns 9–10, rows 5–6. A painted skeleton sits behind it in the north central recess, columns 9–10, rows 3–4. It matters (Step 6); do not single it out to the players.
- Sealed north door with a round seal: columns 9–10, rows 1–2. It is solid wall in the room setup, not an exit.
- Side bays: sunken pits heaped with skulls and bones behind the rails, north-west (columns 4–6, rows 4–6), north-east (columns 13–15, rows 4–6), west (columns 4–6, rows 9–13) and east (columns 13–15, rows 9–13). Stone ledges with three carved tablets each divide them at columns 4–6, rows 7–8 and columns 13–15, rows 7–8. A paved walk runs below them at row 14 and bone racks stand beside the stairs; all of it is behind the rails and is scenery.
- Wall niches with painted skeletons: column 2 and column 17, down both side walls. They are in the wall and cannot be entered. The same goes for the two arches with standing skeletons at the top (columns 4–7 and 12–15, rows 1–3) and the two bone heaps either side of the stairs (columns 3–5 and 14–16, rows 16–17): they are behind solid stone, and rolled Skeletons can climb out of them when the fight starts. Every other painted skeleton is scenery; the seated one behind the altar is not (Step 6).
- Old shields: a cross shield at column 7, rows 15–16 and a round shield at column 13, row 15, on the bone racks beside the stairs. The paper masks are not drawn on the map: describe them hanging from these shields.
- Bone key and lock: not drawn on the map. Describe a key turning in the round seal of the north door, columns 9–10, rows 1–2. That is only a sound and a shadow: the real bone key is the Essence, inside the painted skeleton behind the altar (Step 6).
- Light: no torch or candle is drawn and the room setup has no lights. The crypt is dim.

> *Read aloud:* Rows of empty skulls turn as you enter. Paper masks hang from old shields. A bone key turns in a lock by itself, and the sentries raise their weapons.
>
> *Turn it down:* Loose bones rattle in a silent crypt.

- **Puzzle / counterplay:** Steps 3 and 4, exploration and the puzzle. Let the heroes look around before or during the fight; looking costs nothing.
  - The Nameless Choir: three loose nameplates match three marked empty niches by symbol, not actual guest names.
  - Where they are: no painted niche is empty or marked, so the marks are tokens on niche fronts the heroes can reach from the aisle: column 8, row 9; column 11, row 11; column 11, row 7. The nameplates are tokens at column 8, row 8; column 11, row 8; and column 10, row 13.
  - What a hero does: carry a nameplate to a marked niche front and spend an action there. Ask for a medium Investigation or Religion check. One action per match. On a failure there is no match.
  - Result: three matches silence Skull Choir and prevent twist reassembly; no mandatory clue gate.
  - Bludgeoning damage visibly shatters bones.
  - This crypt has no separate trap on a first visit. The rolled twist supplies the hazard; see Fight.
- **Fight:** D4 [[Skeleton]] per committed group; sum matching destinations, full individual HP, no automatic minions. Use unlocked profile abilities only; special actions replace Attack action.
  - Step 5, combat. Roll initiative when the sentries raise their weapons or the heroes attack.
  - Place the rolled Skeletons in the aisle and on the bone banks. One may start beside the altar slab, column 8, row 6. Put the others on the bone banks at column 8, row 10; column 11, row 9; column 8, row 12; column 11, row 13.
  - Printed skeletons and the bone pits behind the rails are scenery, except the seated skeleton behind the altar (see Essence).
  - The bone banks (columns 8 and 11, rows 8–13) and the altar slab (columns 9–10, rows 5–6) are low and give cover when they obstruct an attack. The stone blocks in columns 7 and 12 block sight.
  - Players can match plates, destroy the choir, scatter remains or fight normally.
  - Apply the rolled twist as written in the table under Encounter setup.
    - Bone rain: the marked 10-ft area is on the chosen side of the aisle, columns 8–9, rows 10–11 or columns 10–11, rows 10–11, where the heaps behind the rail spill over. Telegraph the danger first.
    - Reassembly: mark the square where the first rolled Skeleton is destroyed. A hero scatters the bones with an action from an adjacent square.
    - Skull choir: the choir object stands in the north central recess, columns 9–10, rows 3–4. It affects verbal spellcasters who start within 10 ft, which reaches the altar slab and the top of the steps.
- **Essence:** a small bone key that rattles without being touched, trapped in the ribcage of the painted skeleton seated behind the altar in the north central recess, columns 9–10, rows 3–4. One Essence of Undeath per successful committed group roll; resolve containment at reunion.
  - Step 6, defeat and Essence. Heroes can release it at any time during the visit, before, during or after the fight.
  - Release: a hero scatters the skeleton's bones with one action from a square next to it. The bone key is what they find in its ribcage.
  - Nobody leaves until all the Skeletons are cleared: a hero who goes through the south door earlier is returned to the nearest open square just inside it, on the stairs at columns 9–10, row 17. The DM can lift the seal.
  - **Won when:** Every rolled monster and active hostile summon is defeated, destroyed, permanently banished or otherwise removed according to its profile, with all applicable return abilities resolved. Temporary control, tactical retreat and releasing the Essence do not count as victory. Undead Fortitude and any pending Reassembly, twist returns included, must be resolved. If you lift the seal and the group leaves before that, the group has failed: no Essence, no candy roll and no short rest.
- **Clue:** an appropriate prop may deliver the next ordered clue only upon new highest unique bottled milestone. No premature guest identities or storyline revelations.
  - Step 7, clue and return. When a clue is earned, place it on the altar slab, columns 9–10, row 5.
- **Exit:** bone-key arch opens to hall.

  - Sealed until every Skeleton falls; anyone who goes through earlier is returned to the nearest open square just inside the door. The DM can lift the seal.
  - The arch is drawn at the foot of the south stairs, columns 9–10, row 18: a skull-carved arch over an unlocked double door.
  - Return to [[00 Start]] and follow [[Dungeon Master's Guide]] for reunion, rewards and clock.
  - Step 8, repeat and simultaneous rolls: see Repeat visits at the end of this note. Matching groups sum their D4 quantities and fight together; each group rolls its own twist.

### Expanded gameplay guidance by runbook step

Use these optional scenes alongside the existing runbook. D20 result **12** leads here. Preserve all existing map boundaries, rolled quantities, unique statistics, twist effects, clue order and rewards.

#### Step 1 — Portal transition and earned advice

> *Optional portal transition:* The Devil's Die settles on twelve. The carved skull begins rattling; metal scrapes against stone beyond the doorway. Somewhere in the darkness, a key turns. Alistair remarks, “Even the dead deserve to be remembered, honored guests. Unfortunately, some have forgotten who they once were.”

Within the existing trust-dependent hint allowance, Alistair may offer: “Even forgotten names once belonged to someone” (Nameless Choir); “A hammer may serve you better than a sword” (bludgeoning vulnerability); “Bones scattered are more troublesome to put back together” (reconstruction); “The narrowest passage may become your greatest defense” (aisle); or “Not every door is intended to open” (sealed north architecture). No extra hint allowance.

#### Step 2 — Arrival and investigation

> *Optional expanded arrival:* You ascend into a crypt filled with countless bones. Skeletal figures stand within carved niches. Paper Halloween masks hang from old shields, their cheerful expressions contrasting with the darkness. At the far end, a ceremonial altar stands beneath an enormous sealed doorway. Somewhere a key turns. Several skulls rotate toward you. The sentries begin raising their weapons.
>
> *Turn it down:* Loose bones rattle among old stone monuments.

Let heroes observe and declare initial actions. Roll initiative when sentries raise their weapons or heroes attack, as established. After initiative, respect normal turn and action costs. No free puzzle or attack turns.

Describe obvious features freely. Easy DC = 10 + floor(L/4); medium DC = 12 + floor(L/3); hard DC = 14 + floor(L/2). Failed optional checks provide no further information, not automatic damage. There is no separate first-visit trap; active twists retain their own triggers.

| Feature | Optional check | Discovery |
|---|---|---|
| Wall skeleton niches | Intelligence (Religion), easy | Ceremonial burial arrangements; observe from accessible positions only. |
| Carved tablets | Intelligence (Investigation), easy | Repeating symbolic patterns. |
| Loose nameplates | Intelligence (Investigation), easy | Correspondence with marked niche symbols; not automatic puzzle success. |
| Bone banks | Wisdom (Medicine), easy | Remains of numerous individuals. |
| Discarded sword | Intelligence (Investigation), easy | Worn blade. |
| Discarded dagger | Intelligence (Investigation), easy | Signs of previous use and the nearby loose plate. |
| Ancient shields | Intelligence (History), easy | Ceremonial defensive imagery. |
| Paper masks | Intelligence (Investigation), easy | Familiar, ordinary Halloween costume materials. |
| Northern altar | Intelligence (Religion), medium | Funerary purpose. |
| Sealed northern door | Intelligence (Arcana), medium | The apparent lock is not an ordinary escape mechanism. |
| Skeletal sentries | Intelligence (Religion), medium | Applicable weaknesses and defenses from the campaign profile. |
| Stone rails | Wisdom (Perception), easy | Accessible movement routes and firing lanes. |

The reachable printed sword and dagger are ordinary nonmagical objects. Examine or retrieve them under normal equipment, proficiency and object-interaction rules; no automatic magical items, candy or additional permanent rewards. The shields, racks, burial pits and wall niches beyond the solid barriers remain scenery; do not create an access route through the rails.

> Two old shields bear faded paper masks. One resembles a cheerful pumpkin, the other a grinning skull. Their painted smiles seem strangely out of place among the bones.

The masks are atmospheric, not another puzzle or reward. Keep identifiable guest names, dates and future storyline details concealed until the applicable ordered clue.

#### Steps 3–4 — The Nameless Choir

Give the existing three placed nameplates and matching niche-front tokens distinct fictional symbols and titles, not actual former guest identities.

| Nameplate | Starting token | Matching niche front |
|---|---|---|
| Guardian — Shield | Column 8, row 8 | Column 11, row 7 |
| Keeper — Flame | Column 11, row 8 | Column 8, row 9 |
| Wanderer — Star | Column 10, row 13 | Column 11, row 11 |

> Three names forgotten, three places bare. Return what was lost to those waiting there. Let the guardian rest, let the keeper sleep. Let the wanderer find the peace we keep.

The inscription is a thematic hint, not an extra riddle gate. Describe the matching symbols when inspected. A hero carries a plate to its corresponding accessible niche front and spends one action making the existing medium Investigation or Religion check. Success locks that plate in place; failure leaves it unmatched and another attempt is possible. Track three matches separately. No additional damage or trap for a wrong match or failed check.

> The final nameplate slides into place. A quiet vibration travels through the crypt, and for a moment the endless rattling of bones falls silent.

All three matches silence the environmental Skull Choir twist and prevent twist-based Reassembly, including pending twist reconstruction. They do not automatically defeat Skeletons, remove ordinary attacks, grant additional Essence, disable the L13 monster Skull Choir action, or disable the separate L14 Reassemble trait. Heroes may ignore the puzzle and fight normally.

#### Step 5 — Silent sentries and tactical combat

Skeletons understand Common but cannot speak. Use gestures rather than dialogue:

| Hero action | Sentry response |
|---|---|
| Greets it | Tilts its skull toward the speaker. |
| Asks its identity | Fingers briefly touch its empty ribcage. |
| Shows a nameplate | Turns toward a marked niche. |
| Displays a mask | Briefly appears to recognize it. |
| Requests passage | Raises its weapon across the aisle. |
| Threatens it | Grips its weapon more firmly. |
| Restores a plate | Nearby bones briefly stop rattling. |
| Displays a hammer | Raises its defensive posture. |

Optional medium Wisdom (Insight) recognizes repetitive protective behavior; medium Intelligence (Religion) understands the burial connection; easy Charisma (Performance) attracts attention through a familiar gesture; easy Intelligence (History) recognizes ceremonial military behavior. These are narrative discoveries, not automatic stun, advantage, surrender or free combat turns.

**Hold the aisle:** The central clean aisle is columns 9–10, rows 8–14, 10 ft. wide, widening at row 14 as described in the original map. Use front-line melee sentries and Shortbow attacks from accessible positions behind them. Heroes may hold a defensive line, retreat toward the stairs, position ranged allies behind defenders, use the altar and low bone banks for applicable cover, or move onto reachable bone-bank squares under existing terrain rules. Intervening creatures may provide normal cover. The tall blocks obstruct sight and movement; low rails remain impassable, and side pits are scenery. Do not grant automatic formation bonuses, extra attacks or new flanking rules. Forced movement obeys existing accessible boundaries.

For merged encounters beyond the listed placements, use distinct reachable squares along the bone banks, central aisle, altar approaches and widened southern floor; keep arrival spaces and access to puzzle props and altar usable. Never place multiple creatures in the same occupied square or add enemies in inaccessible scenery. If space is insufficient, stage remaining rolled Skeletons entering reachable squares from the existing bone heaps as space opens; retain every rolled creature and its full HP, and do not declare victory while any remain to enter. Emergence does not grant free attacks or turns. Printed figures are not additional combatants; the seated Essence container is an interactive object.

**Existing profile:** HP = 10 + 8L; AC = 13 + floor(L/3); attack bonus = 3 + H; save DC = 10 + floor(L/2); sword damage = (1 + floor(L/4))d8 + H slashing; Shortbow uses d6 instead of d8, piercing, range 80/320 ft. Speed 30 ft.; darkvision 60 ft. Apply shared Tricks after scaling, no group-size discount. One attack at L1–4, two at L5–10, three at L11–20; special actions replace Attack action.

Skeletons defend the altar and accessible lanes with greater discipline than Zombies. Use swords at close range, bows along open sight lines and ordinary movement to reposition against bludgeoning weapons. Do not give free attacks for matching nameplates or other environmental actions. At all levels bludgeoning vulnerability doubles applicable damage; poison damage immunity and exhaustion/poisoned condition immunity remain. L6 grants advantage on saves against turning; L10 grants resistance to nonmagical piercing and slashing without removing bludgeoning vulnerability. No silver or fire vulnerability, automatic holy-symbol destruction or other unlisted defense.

**Level-gated tactical abilities:**

- L2 Rattle Signal: bonus action, once per round across Skeletons; ally within 30 ft. may move 5 ft. using its reaction, no attack.
- L3 Shield of Scraps: reaction once per round to add 2 AC against one visible incoming attack; no stacking.
- L5 Multiattack; L6 Unholy Resilience; L7 Undead Fortitude; L11 Greater Multiattack: retain existing profile thresholds and restrictions.
- L9 Bone Barricade: once per encounter create one 5-ft half-cover bone pile within reach, AC 10, HP 5 + H. It is an object, not a combatant or an automatically impassable wall.
- L13 Skull Choir: existing monster action, once per encounter; enemies within 15 ft. make scaled Wisdom saves or become frightened until end of their next turn, at most one activation across Skeletons per round. Distinct from environmental choir.
- L14 Reassemble: use existing failed-Fortitude trigger, counterplay and shared reconstruction limit below.
- L15 Bone Guard: existing once-per-encounter action, one active summoned sentry across encounter using the [[Lair Scaling#Summoned ally stats|shared summoned-ally stats]]. No reassembly, recursive summoning or additional Essence.
- L17 Legendary Resistance once per day; L18 March of Bones once per round, movement up to half speed without opportunity attacks, no extra attacks; L19 Splintering Strike once per turn on sword hit, scaled Dexterity save or speed reduced 10 ft. until end of next turn, nonstacking; L20 Nameless Legion increases Legendary Resistance to twice per day and Fortitude to twice per encounter, but not reassembly. Follow all profile costs and limits.

##### Undead Fortitude and reconstruction

At 0 HP, apply unlocked L7 Undead Fortitude only if an attempt remains and the finishing damage is not radiant, bludgeoning or a critical hit. Constitution save DC 5 + damage taken; success leaves 1 HP, failure proceeds to destruction and applicable reconstruction. Track one Fortitude attempt per Skeleton at L7–19, two at L20; none below L7. Bypassed saves are not failed saves. Profile-based L14 Reassemble requires an actual failed Fortitude save, not a bypass. The environmental twist has its own trigger.

> The sentry collapses into a pile of bones. Its weapon falls silent. Then individual bones begin scraping across the stone toward one another.

Mark the remains and their scheduled return at the end of the next round when a valid reconstruction effect triggers. The twist selects the first destroyed rolled Skeleton once; profile-based Reassemble is separate but shares the same one-reassembly-per-Skeleton limit. If both apply to the same destruction, track both applicable counterplay routes without granting two returns; resolve at most one return at H HP. Track a reconstruction already used by that Skeleton; no recursive returns or extra Essence. Do not count pending remains as cleared until the applicable return is prevented or resolved.

| Counterplay | Twist Reassembly | L14 Reassemble |
|---|---|---|
| Adjacent action scattering remains | Prevents | Prevents |
| Radiant damage to remains | Prevents | Prevents |
| Bludgeoning damage to remains | Not independently listed | Prevents |
| Three completed nameplate matches | Prevents | Not independently listed |

Scattering the Essence container is a separate interaction from scattering combatant remains. A summoned Bone Guard never reconstructs.

##### Twist presentation and counterplay

Use scaled save DC 10 + floor(L/2) for the environmental Bone Rain Dexterity and Skull Choir Constitution saves. These clarify previously unspecified DCs without changing damage or timing. Track different rolled twists independently; identical effects apply once.

- **1–2, Bone Rain:** After a loud impact, describe dust falling and bones shifting over the rail. Telegraph the chosen 10-ft area (west columns 8–9, rows 10–11, or east columns 10–11, rows 10–11) before collapse at the next initiative 20, once per round as written. Affected creatures make the scaled Dexterity save, H d6 bludgeoning on failure, half on success. Heroes may move clear before resolution. No additional Skeletons, permanent obstruction or repeated per-square damage.
- **3–4, Reassembly:** Mark the first destroyed rolled Skeleton's remains and narrate reconstruction; use the existing return at H HP at end of next round unless counterplay prevents it. Use the distinctions above.
- **5–6, Skull Choir:** Place a distinct choir object in the northern recess (columns 9–10, rows 3–4), AC 12, HP 10 + 2L. Its discordant chant affects verbal spellcasters starting their turn within 10 ft., scaled Constitution save or disadvantage on their next spell attack before end of next turn. This does not prevent spellcasting, impose disadvantage on target saving throws, remove slots or automatically break concentration. Stay outside its range, complete the three nameplate matches or destroy the object. Track separately from the L13 frightened-condition monster action and seated Essence container; disabling the environmental choir does not remove that monster action.

#### Step 6 — Discover the bone key

> Behind the altar sits a motionless skeleton. Unlike the sentries, it makes no attempt to rise. A faint rattling comes from its ribcage. Between the bones lies a small key.

Use the accessible approaches around the altar to reach a square adjacent to the seated skeleton at columns 9–10, rows 3–4. Spend the existing one action scattering its bones. No ability check is required; this is the designated Essence container, not a rolled enemy or the choir object.

> *On release:* The bones scatter. An ivory-colored key rattles against the stone without being touched, pale energy flickering across its surface. This is the Essence of Undeath.

Release before, during or after combat is permitted but is not victory. Ensure every rolled Skeleton and applicable active hostile summoned sentry is cleared and pending reconstruction resolved before a successful reward; releasing the Essence is not a separate condition (ruling, design review 2026-12-15). Award one Essence per successful committed group roll, never per creature. At reunion use the existing DC 15 Wisdom containment save or voluntary absorption. Preserve poison damage resistance (not automatic poisoned-condition immunity), bones crackling with energy, corruption and duplicate rules.

#### Step 7 — Northern seal and return

> A circular golden seal occupies the northern door. A key seems to turn within it, but there is no usable keyhole.

Heroes may inspect the markings; ordinary lockpicking or forcing does not create an exit. Presenting the bone key may cause an atmospheric glow only; it does not consume the Essence, unlock another dungeon or alter the solid architectural barrier. The actual return is the skull-carved south arch at columns 9–10, row 18.

> *On final defeat:* The final sentry's bones scatter across the stone. The surrounding skulls turn away. From the foot of the southern stair comes the familiar sound of a key turning. The skull-carved arch glows, revealing the entrance hall.

Do not declare victory until applicable pending reconstruction and surviving enemies are cleared. Reveal the next ordered clue on the altar slab (columns 9–10, row 5) only at the earned highest unique bottled milestone, without another mandatory check. Use the established reunion fallback if confirmed after returning.

> *Alistair on return:* “To be forgotten is perhaps a fate worse than death, honored guests. Though I suspect the mansion remembers every one of us.”

Reconcile Essence, clues, candy, advancement, resurrection and eligible rests in the established reunion order; close the shared expedition round once.

#### Step 8 — Repeat-visit presentation

> The same endless rows of Skeletons surround the crypt, but the loose nameplates no longer lie where you remember them. Somewhere ahead, bones snap together. The sentries seem to recognize your return.

Rearrange movable puzzle tokens only on reachable squares, record new positions before revealing the map, and maintain fair matching symbols. Do not move permanent walls, rails, printed tablets, altar or the designated Essence location. Preserve fresh quantities, familiar-trap advantage and distinct twist substitution.

**Grasp of the Forgotten** is the thematic name for the existing repeat-only Bone Lock, not a second trap. Choose one accessible armed square at a marked niche or the foot of the altar steps (columns 9–10, row 8) before revealing the encounter. Telegraph loose curved bones shifting into a jaw and rattling beneath the floor. Entering the designated armed square triggers the existing hard Dexterity save (DC 14 + floor(L/2)), H d10 piercing on failure and speed 0 until end of next turn; half damage on success without speed reduction. One activation per visit. Speed 0 is not the restrained condition. Heroes may heed the warning and avoid that square. No additional repeat hazard.

### Map — tactical staging

**Encounter identity:** Name the nameless and hold the aisle.

North is the top of the map. Place props and monsters on reachable grid squares; solid terrain blocks movement, and cover applies when it obstructs an attack. Printed scenery is not an extra combatant. These staging notes use the existing scaling, traps, twists, repeat rules, clue milestones and Essence awards, not additional mandatory checks or damage.

| Visible feature | DM staging and interaction |
|---|---|
| South stairs (columns 9–10, rows 15–17) and central aisle (columns 9–10, rows 8–14) | Entry/main battle lane; low partitions (the bone banks in columns 8 and 11, rows 8–13) give cover as appropriate. |
| North stepped altar (steps at columns 8–11, row 7; slab at columns 9–10, rows 5–6) and circle (the round seal on the north door, columns 9–10, rows 1–2) | One rolled Skeleton can start here, at column 8, row 6; earned clue on the slab. |
| Side niches with printed skeletons (columns 2 and 17, in the walls) | The painted niches cannot be reached. Mark three reachable niche fronts with matching symbols at column 8, row 9; column 11, row 11; column 11, row 7, and place nameplate tokens at column 8, row 8; column 11, row 8; column 10, row 13. |
| Bone pits behind the rails (columns 4–6 and 13–15, rows 4–6 and 9–13) and the carved tablets (rows 7–8) | Scenery; Bone Rain spills from a chosen side onto columns 8–9, rows 10–11 or columns 10–11, rows 10–11. |
| North central recess with the seated painted skeleton (columns 9–10, rows 3–4) | The skeleton holds the Essence (Step 6). Skull choir twist only: mark the choir object with its existing AC/HP. |
| Tall stone blocks (columns 7 and 12, rows 4–8, 9–10, 11–12 and 13–14) | Block sight and movement; low rails join them with no gap, so the bays stay out of reach. |

**Run at the table:** Place rolled Skeletons in the aisle and on the bone banks; printed skeletons remain scenery except the seated one behind the altar, which holds the Essence. Players can match plates, destroy choir, scatter remains or fight normally. Repeat Bone Lock at marked niche or altar (use the foot of the altar steps, columns 9–10, row 8); the bone-key arch back to the hall is at the foot of the south steps (columns 9–10, row 18).

Heights: the north altar dais (columns 8–11, rows 4–6) is 5 ft up, reached by its steps (row 7); the south entry stairs (columns 9–10, rows 15–17) rise 5 ft toward the door, so heroes who arrive there stand partway up.

### Encounter setup

Each group rolls D6; identical twist effects apply once.

| D6 | Twist |
|---|---|
| 1–2 | Bone rain: once per round after a loud impact (DM telegraphs danger), a marked 10-ft area collapses at next initiative 20; scaled Dexterity save (DC 10 + floor(L/2)), H d6 bludgeoning, half on success. |
| 3–4 | Reassembly: one destroyed rolled Skeleton returns once with H HP at end of next round unless bones scattered with adjacent action, radiant damage dealt to remains, or puzzle solved; no new monster or Essence. |
| 5–6 | Skull choir: verbal spellcasters starting within 10 ft. of choir make scaled Constitution save (DC 10 + floor(L/2)) or suffer disadvantage on next spell attack before end of next turn; no spell-slot loss; silence choir by puzzle or AC12 HP10+2L. |

Size: 18 x 18 squares
Essence: columns 9–10, rows 3–4
Windows: 0

### Repeat visits

Roll fresh D4 quantities. Repeated twist effect advances to next distinct effect, wrapping. Familiar trap checks have advantage; add one telegraphed hard trap: Bone Lock: concealed bone jaws; Dexterity save, piercing damage and speed 0 until end of next turn on failure. DC 14 + floor(L/2), H d10 damage, half on success; once. Place Bone Lock at a marked niche or at the foot of the altar steps, columns 9–10, row 8. Monsters remember the heroes, props rearrange, no extra attacks or automatic elite minions. Follow [[Dungeon Master's Guide]] for death, reunion and clock.

---

## 13 Frankenstein Lab

Canonical source: [[13 Frankenstein Lab]].

**VTT checkpoint:** After the expedition rolls, move the committed group to this map and build once. Use the room-specific checks, monster card and initiative for the actions below. Track any counterplay manually or with the Story checklist. Confirm completion before returning the group to the hall.

**Monster:** [[Frankenstein's Monster]] · **Essence:** Essence of Malice

![13 Frankenstein Lab map](../Lairs/images/13%20Frankenstein%20Lab%20map.jpg)

![[Frankenstein's Monster.webp|320]] ![[Frankenstein's Monster token.png|120]]

### Scene — DM runbook

D20 result 13. The map is 24 squares across and 24 rows down. Follow the numbered steps in order with the map in front of you. Squares are written as column and row: column 1 is the left edge, row 1 is the top, and north is the top. The laboratory floor is columns 2–23, rows 2–23, inside riveted iron walls. Place props in accessible positions, not necessarily printed on map. L is locked average hero level, H = ceil(L/2).

> *Read aloud:* Lightning flashes across a laboratory. A cracked Halloween mask lies on an operating table beside a note reading 'Not finished.' Behind the machinery, straps creak and something heavy stirs.
>
> *Turn it down:* Instruments flicker and a shape stirs under a sheet.

- **1. Before opening the door:** Finish the dice in the entrance hall before you show the map. Follow the round procedure in [[Dungeon Master's Guide]].
  - Roll D4 [[Frankenstein's Monster]] per committed group; sum matching destinations, full individual HP, no automatic minions.
  - Each group rolls D6 on the twist table under Encounter setup; identical twist effects apply once.
  - The switches, trough, coil, mask and note are all drawn on the map. Mark them for yourself before the players see it:
    - Switch 1: the lever console at column 5, rows 4–5, beside the north-west tank.
    - Switch 2: the lever console at column 20, rows 4–5, beside the north-east tank.
    - Switch 3: the lever console at column 20, rows 20–21, beside the south-east tank.
    - Shallow water trough: columns 5–6, rows 21–22, beside the south-west tank.
    - Coil hazard: columns 11–14, rows 7–10, round the sparking coil in the middle of the north half.
    - Cracked Halloween mask and the note reading 'Not finished': on the small table at columns 20–22, rows 15–17 (the mask at column 21, row 16).
- **2. Reveal the map:** Show the map and place the heroes just inside the south opening, columns 12–13, rows 21–22. Read the read-aloud text, or its "Turn it down" line.
  - Lightning is not drawn as a flash; the sparking coil and cold white light stand in for it. Describe the flashes yourself. The room is brightly lit and the four tanks glow blue-green.
  - The stitched giant drawn strapped to the north-east slab (columns 14–17, rows 4–9) is a staging cue, not a Monster already placed: put the first rolled Monster's token on it (step 5). Until then it is a still body under straps. The other three slabs hold sheet-covered shapes that are scenery.
  - Point out what the heroes see:
    - South opening: columns 11–14, rows 23–24, a gap in the south wall between two iron pillars. It has no door.
    - South aisle: columns 11–14, rows 13–22, open floor from the opening up to the central console.
    - Two glowing canisters beside the opening: columns 8–9 and columns 16–17, rows 21–23.
    - Body slabs, south: columns 8–10 and columns 15–17, rows 13–18, each with a sheet-covered shape.
    - Central console: a bank of tall cabinets with gauges at columns 9–16, rows 10–12. It blocks movement and sight across the middle of the room.
    - Body slabs, north: columns 8–11, rows 4–9 (a sheet-covered shape) and columns 14–17, rows 4–9 (the strapped giant).
    - Sparking coil: columns 12–13, rows 7–10, between the north slabs. A thick cable drops to it from the north gate. It blocks its squares.
    - North barred steel gate: columns 11–14, row 2, set back in the north wall between two wall lamps. It is closed and unlocked.
    - Wall shelves of jars and books with drawers below, tall: west (columns 2–6, rows 11–13) and east (columns 19–23, rows 11–13).
    - Four glowing corner tanks: north-west (columns 2–4, rows 2–5; a copper heart floats inside it, and it matters, step 6), north-east (columns 21–23, rows 2–5), south-west (columns 2–4, rows 18–22) and south-east (columns 21–23, rows 18–22). Glass: they block movement but not sight. The other three hold pale floating specimens.
    - Strapped cots against the walls: west (columns 2–5, rows 7–8) and east (columns 20–23, rows 7–8).
    - Steel drums at columns 6–7, rows 3–4. A round floor drain at columns 6–7, rows 9–10. A machine of pipes and gears at columns 3–6, rows 15–18.
    - Two blue drums at column 19, rows 15–17, beside the mask table.
  - All painted bodies and specimens are inert, except the heart in the north-west tank (step 6). The strapped giant is only a place for a token (see above). No door in the laboratory is physically locked; both openings remain supernaturally sealed against departure until all Monsters are cleared.
  - Ask the heroes what they do. Do not start combat yet.
- **3. Exploration and roleplay:** Describe straps creaking and something heavy stirring behind the central console; the giant on its slab is out of sight from the entry. Let the heroes look around.
  - Mask and note: on the small table at columns 20–22, rows 15–17. A hero reaches it across open floor from the south aisle.
  - Metal cabinet banks block movement and give cover where appropriate; leave aisles open.
  - Shallow water trough (columns 5–6, rows 21–22): a marked shallow water trough imposes disadvantage on the Monster's attacks/checks while it stands there. Tell the players the water is there when a hero looks at the south-west tank.
  - Coil hazard (columns 11–14, rows 7–10): describe sparks dropping from the coil. It matters for the Power surge twist and for step 4.
- **4. Complete the Circuit (puzzle):** Three marked switches must be grounded with separate medium Arcana or Investigation actions. The switches are the lever consoles at column 5, rows 4–5; column 20, rows 4–5; and column 20, rows 20–21. Players may ground three switches or fight directly around cabinets.
  - A hero at a switch spends an action and makes the check.
  - Success: that switch is grounded. All three grounded switches disable coil hazards (including pending Power Surge and repeat Overloaded Coil), Lightning Absorption and the circuit-dependent Electric Surge until encounter ends.
  - Failure: the interacting hero takes H d8 lightning, medium Dexterity save half. The switch remains ungrounded; retry permitted.
- **5. Combat:** Roll initiative when the Monster rises from the slab or the heroes attack. Use unlocked profile abilities only; special actions replace Attack action.
  - Stage the first rolled Monster on the strapped giant on the north-east slab, columns 14–17, rows 4–9. It is out of sight from the entry, behind the central console.
  - Stage further rolled Monsters beside the west cot at column 6, row 7 and beside the east cot at column 19, row 7.
  - The trough and switches work exactly as steps 3 and 4 describe.
  - Apply the rolled twist as written in the table under Encounter setup.
    - Power surge: at initiative 20 telegraph one metal-armored creature or the marked coil-adjacent square at column 12, row 6. At the next initiative 20 the target makes the save. Grounding the circuit stops surges.
    - Not quite finished: one already rolled Monster starts strapped to the north-east slab (columns 14–17, rows 4–9), where the giant is drawn, and uses its first action to break free. No additional creature.
    - It's alive!: one already rolled Monster begins dormant on the same slab and activates at start of round two. It remains targetable before awakening. No new Monster.
- **6. Defeat and Essence of Malice:** The Essence is trapped in the heart inside the north-west glowing tank, columns 2–4, rows 2–5. It is a copper heart pulsing with blue electricity.
  - Release: ground switch 1 (column 5, rows 4–5) with the step 4 action and medium Arcana or Investigation check (failure: H d8 lightning, medium Dexterity save half), then a hero next to the tank lifts the copper heart out.
  - Heroes can do this at any time during the visit, before, during or after the fight.
  - Nobody leaves until all the Monsters are cleared: a hero who goes through the north door or out the south opening earlier is returned to the nearest open square just inside it (columns 12–13, row 3 below the north gate; columns 12–13, row 22 at the south opening). The DM can lift the seal.
  - **Won when:** Every rolled monster and active hostile summon is defeated, destroyed, permanently banished or otherwise removed according to its profile, with all applicable return abilities resolved. Temporary control, tactical retreat and releasing the Essence do not count as victory. Ordinary regeneration cannot bring the Monster back from 0 hit points. If you lift the seal and the group leaves before that, the group has failed: no Essence, no candy roll and no short rest.
  - One Essence of Malice per successful committed group roll.
  - Resolve containment at reunion.
- **7. Clue and return:** An appropriate prop may deliver the next ordered clue only upon new highest unique bottled milestone. No premature guest identities or storyline revelations.
  - When a clue is earned, place it with the mask and note on the small table at columns 20–22, rows 15–17.
  - **Exit:** steel laboratory doors open to the hall. They are the north barred steel gate, columns 11–14, row 2. It is closed, not locked, and sealed until every Monster falls (step 6).
  - Return to [[00 Start]] and follow [[Dungeon Master's Guide]] for reunion, rewards and clock.
- **8. Repeat and simultaneous rolls:** Use the Repeat visits section at the end of this note for a second visit.
  - Repeat visit: mark the Overloaded Coil at column 12, row 6, just north of the coil between the north slabs.
  - Matching rolls: sum the D4 quantities; each group rolls its own twist and identical effects apply once. The south opening is the only entry, so the groups arrive together in the south aisle.

### Expanded gameplay guidance

#### Arrival and earned hints

> The Devil's Die settles on thirteen. Blue electricity travels across the carved face. Machinery starts beyond the door, followed by a heavy metallic heartbeat. Alistair remarks, “Creating life is one thing, honored guests. Accepting responsibility for what you create is another.”

Within the existing trust-dependent hint allowance: “Three switches sustain the experiment”; “Lightning may strengthen what you intend to destroy” (L7+); “Fire is particularly unpleasant to things held together by stitches”; “Even the strongest creation may struggle in the water”; or “Perhaps it is searching for a face it remembers.” No additional hint allowance.

> *Optional expanded arrival:* Four enormous glass tanks glow with cold blue light. Gauges twitch and cables pulse along the walls. Three operating tables hold motionless shapes beneath white sheets. Beyond the central machinery, leather straps creak. A heavy heartbeat breaks the silence.

Do not reveal the first rolled Monster to heroes whose sight is obstructed by the central console. Describe sounds rather than unseen movement. Allow exploration before the existing initiative trigger.

#### Optional investigations and laboratory features

Easy DC = 10 + floor(L/4); medium DC = 12 + floor(L/3); hard DC = 14 + floor(L/2). Describe obvious features and the readable “Not finished” note freely. Failed optional checks yield no further information or automatic damage. No additional mandatory checks.

| Feature | Optional check | Discovery |
|---|---|---|
| Northwest tank | Intelligence (Arcana), medium | Copper heart connected to Switch 1. |
| Northeast tank | Wisdom (Medicine), easy | Inert suspended specimen. |
| Southwest tank | Intelligence (Investigation), easy | Adjacent water trough. |
| Southeast tank | Intelligence (Arcana), easy | Connection to Switch 3. |
| Lever consoles | Intelligence (Investigation), easy | Grounding controls. |
| Central gauges | Intelligence (Arcana), medium | Three connected systems. |
| Coil | Intelligence (Arcana), medium | Electrical instability. |
| Operating slabs | Wisdom (Medicine), easy | Experimental construction. |
| Restraints | Intelligence (Investigation), easy | How the giant was secured. |
| Mask and note | Intelligence (Investigation), easy | Cracked Halloween mask; no early clue. |
| Pipes and gears | Intelligence (Investigation), easy | Experimental machinery. |
| Drain | Wisdom (Perception), easy | Floor drain and movement lanes. |
| Shelves | Wisdom (Medicine), easy | Preserved materials. |
| Monster | Intelligence (Arcana), medium | Applicable Construct traits and weaknesses. |

Name the four tanks Heart Chamber (NW), Reanimation Chamber (NE), Immersion Chamber (SW), Power Chamber (SE). These labels are atmospheric. Three specimens and all unassigned printed bodies remain inert; breaking a tank or lifting a sheet does not spawn enemies, flood the room or grant Essence. The northwest heart alone is the designated reward. Preserve the tall console and shelves as sight/movement barriers, glass tanks as movement barriers without sight obstruction, and applicable equipment cover. Drums and canisters are not explosives; drain is not a secret exit. Ordinary object interactions do not replace grounding.

#### Complete the Circuit

| Switch | Narrative identity | Existing location |
|---|---|---|
| 1 | Heart Circuit | C5 R4–5 |
| 2 | Reanimation Circuit | C20 R4–5 |
| 3 | Power Circuit | C20 R20–21 |

Ground each with the existing adjacent action and medium Arcana or Investigation check. Any order; track successes individually. Switch 1 alone unlocks heart removal. All three disable Lightning Absorption, Electric Surge and coil hazards, including pending Power Surge and Overloaded Coil, for the encounter. Partial grounding does not suppress absorption or ordinary attacks. Completing the circuit does not suppress Stitched Regeneration.

**Electrical Backlash:** Before attempting, describe vibrating lever, blue sparks and rising whine. On failure only the interacting hero makes the existing medium Dexterity save, H d8 lightning on failure, half on success. Retry permitted. Examination alone is harmless.

> The final switch locks into position. Electricity races through the cables one last time. The coil stops sparking and gauges drop to zero. The giant turns toward the machinery and groans.

#### Water and healing counterplay

The shallow trough occupies C5–6 R21–22. A Large Monster counts as standing in water when any legal footprint square overlaps the trough; disadvantage on attacks and ability checks, not saves. Heroes may lure or legally force it there using ordinary size and movement rules. No automatic lightning damage, regeneration suppression or hero resistance.

At L6 Stitched Regeneration heals L HP at start of turn if at least 1 HP remains; L19 increases to 2L. Fire or radiant damage since last turn suppresses the next regeneration. At L7 Lightning Absorption converts lightning damage to healing up to L HP total per Monster per round while circuit active. Track each remaining allowance; excess lightning neither heals nor deals damage while absorption operates. Once fully grounded, lightning deals normal damage. Neither trait resurrects defeated Monsters; cap healing at maximum HP. Track the two traits independently.

#### Mask and silent roleplay

> A cracked Halloween mask rests beside a handwritten note: “Not finished.” Beyond the machinery, the giant reaches toward the table.

The Monster understands its creator's language but cannot speak. Use gestures, groans and physical expressions, not invented speech or telepathy. Showing or offering the mask elicits an uncertain reaching hand; hiding it prompts searching gestures; reading the note draws silent attention; mimicking its expression prompts a tilted head. Optional medium Wisdom (Insight) recognizes confusion and fixation on familiar faces. No automatic stun, surrender, free turns, advantage or early identity revelation. Keep the mask and note at the eastern table (C20–22 R15–17; mask C21 R16).

#### Combat and staging

Use [[Frankenstein's Monster]]: HP = 20 + 12L, AC = 12 + floor(L/3), attack = 3 + H, DC = 10 + floor(L/2), Slam = (1 + floor(L/4))d10 + H bludgeoning, reach 5 ft. Large Construct, speed 30 ft., darkvision 60 ft. One attack L1–4, two L5–10, three L11–20; special actions replace Attack action. Full individual HP, shared Tricks after scaling. Fire vulnerability, poison damage immunity, immunity to form alteration and charmed, exhaustion, frightened and poisoned conditions at L1. Cold resistance L5, necrotic immunity L7, paralysis immunity L10. Construct, not undead; no automatic Turn Undead effect.

Contest switches through ordinary actions, pursue through side aisles, reposition against fire attacks, avoid trough where practical, grapple isolated heroes and use eligible Roar against clusters. Respect equipment and sight barriers. Use the printed northeast slab as the designated starting exception for the first rolled creature; thereafter move onto legal floor. Additional creatures require distinct legal Large footprints near cots or accessible aisles, not overlapping arrival or blocking all objective routes. If exceptional merged quantities cannot fit, stage remaining rolled creatures as legal space opens, preserving full HP and quantities, no free attacks or turns and no victory while any remain to enter.

- L2 Grasping Strike replaces one slam with normal 2014 grapple contest; one grapple per Monster. L10 Crushing Grip also restrains the grappled creature; Monster attacks only that creature while maintaining grip. Escape contest, incapacitation or legitimate separation can end grapple; no automatic crushing damage, suffocation or ally interaction escape.
- L3 Unnatural Vitality gives advantage on saves against maximum-HP reduction, not damage immunity.
- L5 Multiattack; L6 regeneration and L7 absorption as above.
- L9 Enraged: after losing at least 2H HP in one turn, eligible bonus action once per encounter; two rounds (three at L20), advantage on first attack each turn, +10 ft. speed, no reactions, approach nearest visible enemy. No extra damage or immediate off-turn bonus action.
- L11 Greater Multiattack; one slam may be replaced by grapple.
- L13 Thunderous Roar: action recharge 6, enemies within 15 ft., scaled Constitution save, H d10 thunder and stunned until end of next turn on failure, half/no stun on success; one activation across Monsters per round.
- L14 Brutal Charge: action, move up to speed along legal path, one target within reach makes Strength save, H d10 bludgeoning and prone on failure, half/no prone success. No extra attack.
- L15 Electric Surge: action once per encounter while circuit active, one target within 30 ft., scaled Dexterity save, 2H d10 lightning half on success; one activation across Monsters per round.
- L17 Legendary Resistance once/day, twice at L20; L18 Staggering Advance once per round move half speed without opportunity attacks, no attack; L19 Reinforced Stitches increases regeneration to 2L with same restrictions; L20 Unfinished Creation increases rage duration and Legendary Resistance only.

#### Existing twists

**1–2, Power Surge:** Initiative 20 telegraph one metal-armored creature or C12 R6. Track the chosen creature (not all armored heroes) or square. Next initiative 20 resolve scaled Dexterity save (DC 10 + floor(L/2)), H d6 lightning half on success. Leaving a marked square avoids it; a creature-targeted surge follows its selected target. Cancel pending and future surges on complete grounding. No automatic damage for merely walking near coil.

**3–4, Not Quite Finished:** One rolled Monster is strapped; first action breaks free, no free attack.

**5–6, It's Alive!:** One rolled Monster dormant until start of round two, targetable before activation. No extra creature. If both awakening twists occur in merged groups, assign them to separate rolled Monsters, using the northeast slab for one and a legal accessible staging position beside another operating slab for the other. Record assignments before reveal; do not convert inert scenery to extra combatants. Distinct twists coexist, identical effects once.

#### Essence and return

> A copper heart floats within the northwest tank. Blue electricity travels across its surface, and every pulse makes the gauges twitch.

Ground Switch 1 using existing action/check and backlash, then lift heart from adjacent accessible square at tank C2–4 R2–5. No additional release check. Other two switches remain optional. Release before, during or after combat; require all rolled Monsters cleared for successful reward; releasing the Essence is not a separate condition (ruling, design review 2026-12-15). One Essence per successful committed group roll.

> The copper heart emerges. Its mechanical heartbeat grows stronger for a moment. This is the Essence of Malice.

At reunion preserve DC 15 Wisdom containment or voluntary absorption, advantage on all Strength checks (not attacks or saving throws), and overgrown or strained muscles. Follow authoritative [[Essence]] rules.

> *On final defeat:* The final giant collapses, fingers reaching weakly toward the mask. The gauges tick in silence. The northern barred gate opens onto the familiar entrance hall.

Reveal the earned ordered clue at the mask and note table only at the new highest unique bottled milestone; no mandatory extra check. Use reunion fallback if milestone confirmed after return. Both entry and return remain sealed until clear; north gate is designated return.

> *Alistair on return:* “Strength can accomplish extraordinary things, honored guests. But strength without purpose can become a terrible burden. Perhaps its creator never understood that.”

Resolve Essence, candy, clues, advancement, resurrection and eligible rests in established reunion order; close shared expedition round once.

#### Repeat presentation

> The laboratory awakens again. Instruments have changed places. The note still rests beside the mask. Not finished.

Rearrange eligible movable props only, recording locations and preserving fixed objectives and artwork. Retain fresh quantities, familiar-trap advantage and distinct twist substitution.

**The Final Experiment** is the thematic name of existing Overloaded Coil, not an additional hazard. Mark C12 R6 and telegraph irregular humming, sparks and red gauges. First hero entering the armed square triggers hard Dexterity save (DC 14 + floor(L/2)), H d10 lightning and no reactions until end of next turn on failure, half/no penalty on success. One activation per visit. All three grounded switches disarm it. Track independently from Power Surge even when both use the same square; no extra hazard or mandatory activation.

### Map — tactical staging

**Encounter identity:** Ground the circuit and fight through equipment aisles.

North is the top of the map. Place props and monsters on reachable grid squares; solid terrain blocks movement, and cover applies when it obstructs an attack. Printed scenery is not an extra combatant. These staging notes use the existing scaling, traps, twists, repeat rules, clue milestones and Essence awards, not additional mandatory checks or damage.

| Visible feature | DM staging and interaction |
|---|---|
| South opening (columns 11–14, rows 23–24) and north barred gate (columns 11–14, row 2) | The south opening is the entry; the north steel gate is the return. It is closed and unlocked. |
| Four glowing corner tanks (columns 2–4 and 21–23, rows 2–5 and rows 18–22) | The switches are the lever consoles beside the northwest, northeast and southeast tanks (column 5, rows 4–5; column 20, rows 4–5; column 20, rows 20–21); the drawn trough beside the southwest tank is the shallow water trough (columns 5–6, rows 21–22). The heart in the northwest tank holds the Essence (step 6). |
| North operating slabs (columns 8–11 and 14–17, rows 4–9) and the sparking coil (columns 12–13, rows 7–10) | The drawn strapped giant is a staging cue: the first rolled Monster's token goes on it, strapped or dormant when the twist says so; the coil hazard is columns 11–14, rows 7–10. |
| Central console and wall shelves (listed in step 2) | Block movement and give cover where appropriate; leave aisles open. |
| Wall shelves and work surfaces | Place mask/note/clue on reachable table (the small table at columns 20–22, rows 15–17); printed specimens are inert, except the heart in the northwest tank. |

**Run at the table:** Players may ground three switches or fight directly around cabinets; the trough and switches work exactly as the scene describes. Repeat coil trap near the coil (column 12, row 6). Copper heart in the northwest tank (columns 2–4, rows 2–5), released through switch 1 at any time; north steel gate returns (columns 11–14, row 2).

Heights: the central console is 4 ft high: a Medium creature can see over it, and it may still give cover depending on the angle.

### Encounter setup

Each group rolls D6; identical twist effects apply once. Scaled save DC uses profile; medium DC 12 + floor(L/3), easy DC 10 + floor(L/4).

| D6 | Twist |
|---|---|
| 1–2 | Power surge: telegraph one metal-armored creature or marked coil-adjacent square at initiative 20; next initiative 20 Dexterity save H d6 lightning, half. Grounding circuit stops surges. |
| 3–4 | Not quite finished: one already rolled Monster starts strapped to table and uses first action to break free; no additional creature. |
| 5–6 | It's alive!: one already rolled Monster begins dormant at table and activates at start of round two; remains targetable before awakening. No new Monster. |

Size: 24 x 24 squares
Essence: columns 2–4, rows 2–5
Windows: 0

### Repeat visits

Roll fresh D4 quantities. Repeated twist effect advances to next distinct effect, wrapping. Familiar trap checks have advantage; add one telegraphed hard trap: Overloaded Coil: Dexterity save, lightning damage; on failure no reactions until end of next turn. DC 14 + floor(L/2), H d10 damage, half on success; once. Mark it at column 12, row 6, beside the coil. Monsters remember heroes, props rearrange; no extra attacks or automatic elite minions. Follow [[Dungeon Master's Guide]] for death, reunion and clock.

---

## 14 Ghoul Cold Storage

Canonical source: [[14 Ghoul Cold Storage]].

**VTT checkpoint:** After the expedition rolls, move the committed group to this map and build once. Use the room-specific checks, monster card and initiative for the actions below. Track any counterplay manually or with the Story checklist. Confirm completion before returning the group to the hall.

**Monster:** [[Ghoul]] · **Essence:** Essence of Torment

![14 Ghoul Cold Storage map](../Lairs/images/14%20Ghoul%20Cold%20Storage%20map.webp)

![[Ghoul.webp|320]] ![[Ghoul token.png|120]]

### Scene — DM runbook

**DM only.** D20 result 14 leads here. The map is 24 squares across and 24 rows down. Positions below are given as column, row: column 1 is the left edge, row 1 is the top. North is the top of the map. The floor is columns 5–20, rows 5–22, plus the door passage at columns 12–13, rows 1–4. The drawer banks and stone outside it are the walls; nobody walks there. Place props in accessible positions; they are not necessarily printed on the map.

#### 1. Before opening the door (in the entrance hall)

- Lock L from the average hero level. H = ceil(L/2).
- Roll one D4 of [[Ghoul]] per committed group. Sum matching destinations. Each Ghoul has full individual HP. No automatic minions.
- Each group rolls a D6 on the twist table in Encounter setup. Identical twist effects apply once.
- Work out the DCs: medium 12 + floor(L/3), easy 10 + floor(L/4). The scaled save DC uses the profile.
- The picture is a morgue laid for a feast. The covered dishes are drawn on the slab; the hooks and chains are not drawn: describe them.
- **Ghouls:** not drawn on the map: place the rolled Ghoul tokens on the open floor around the slab, like guests at a table. The first at column 13, row 8 (the head of the slab, facing the door), then column 10, row 13 and column 16, row 13 (either side), and column 13, row 20 (the foot).
- **Banquet table:** the sheet-covered slab at columns 11–14, rows 9–18, with covered dishes and candles drawn at its north end.
- **Three marked pantry tins:** place tokens on the north-west work surface (the lidded pot drawn at column 8, rows 4–5; reached from column 8, row 7), in the middle open drawer of the west drawer bank (reached from column 7, row 14) and on the south-east chest (reached from column 17, row 22).
- **Freezer switch:** drawn on the map: the lever on the south station, the small steel stand at columns 10–11, rows 20–22. Place the token at column 11, row 21.

#### 2. Reveal the map / Read aloud

Show the map. The heroes come in through the frosted door at the north of the room (columns 12–13, row 4). It stands open. It is physically unlocked and does not lock behind them, but the supernatural exit seal remains until all Ghouls are cleared. Put the heroes on the clear tile just inside, on columns 11–14, rows 5–6. Groups that arrive together start on separate squares by the door.

> *Read aloud:* Frost coats steel drawers and trays of tools along every wall. Hooks sway overhead on rattling chains. In the middle of the tiled floor a long table draped in a white sheet is set as if for a feast, and the covered dishes scrape against their lids. A hungry figure whispers, 'Just one more bite.'
>
> *Turn it down:* Frost covers the doors and a distant scrape echoes.

Point out what the heroes see:

| Place | Columns, rows | What to say |
|---|---|---|
| North door and passage | columns 12–13, rows 1–4 | The way in and the way back. Cold light spills from it. |
| Door apron | columns 9–16, rows 5–8 | Clear tile where the heroes stand. |
| Banquet table (the central slab) | columns 11–14, rows 9–18 | A long table under a white sheet, with covered dishes and lit candles at its north end. It splits the floor into a west lane and an east lane. (DM: the frozen south end of the sheet, columns 11–14, rows 16–18, matters, step 6; do not single it out.) |
| West lane | columns 5–10, rows 7–20 | Clear tile, about five squares wide. |
| East lane | columns 15–20, rows 5–20 | Clear tile, about five squares wide. |
| South floor | columns 9–17, rows 19–22 | Clear tile below the slab. A carved jack-o'-lantern glows at column 16, row 22. |
| West and east drawer banks | along column 4 and column 21, rows 5–22 | Tall racks of steel drawers. They are the side walls of the room. Three open drawers stick out into the west lane at columns 5–6, rows 8–10, rows 13–14 and rows 17–19. |
| North-west work surface | columns 5–8, rows 4–6 | A counter with an instrument tray and a lidded pot. |
| South station | columns 10–11, rows 20–22 | A small steel stand with a lever. |
| South-west instrument table | columns 5–9, rows 21–22 | A large tray of tools. |
| South-east chest | columns 18–20, rows 21–22 | An open chest of long rods. |

Light: the room is dim. The doorway glows around columns 12–13, row 5 (bright 15 ft, dim 30 ft). The candles on the table (column 11 and column 14, row 11) and the jack-o'-lantern (column 16, row 22) each give a little light (bright 5 ft, dim 10 ft). The south corners are the gloomiest.

Softer description: no bodies are drawn. For young players call the drawers "freezer drawers" and leave it at that.

Ask the heroes what they do.

#### 3. Exploration and roleplay

- **Drawers and cabinets:** the east and west specimen drawers and cabinets block movement and give cover as appropriate.
- **Low furniture:** the slab, the work surface, the open drawers, the south station, the instrument table and the chest are low. They block movement and can be seen over.
- **Finding the tins:** a hero who searches a work surface makes a medium Investigation or Survival check. Success finds the marked pantry tin there (north-west work surface, west-middle open drawer or south-east chest). On a failure it is not found.
- No premature guest identities or storyline revelations.

#### 4. The Empty Feast (puzzle / counterplay)

1. A hero who holds a tin places it on the banquet table as an action, from any square beside the slab (columns 11–14, rows 9–18).
2. One Ghoul per round may be distracted by a tin. It spends its next action feeding rather than attacking.
3. Each tin is used once.

**Freezer switch** (matters only with the Freezer burn twist): a hero beside the south station (token at column 11, row 21) makes a medium Athletics or Arcana check. Success disables the switch and ends freezer burn. On a failure the switch remains.

#### 5. Combat

Roll initiative when hostilities begin. The Ghouls stand where you placed them in step 1.

- D4 [[Ghoul]] per committed group; sum matching destinations, full individual HP, no automatic minions.
- Use unlocked profile abilities only. Special actions replace the Attack action.
- Players may use tins, disable the freezer when relevant, or fight normally.
- **Meat hooks twist only:** designate three hanging-curtain segments as total cover, beside cabinet ends and leaving a path. Not drawn on the map: place tokens at columns 6–8, row 8; columns 18–20, row 7; and columns 18–19, row 19. A creature can move one aside with an adjacent action.
- **Freezer burn twist only:** every third round, conscious heroes make a Constitution save against the easy DC or have their speed reduced by 10 ft. until the end of their next turn. No persistent exhaustion. Disable the freezer to end it.
- **Hungry twist only:** once, at the start of round one, all Ghouls spend their first action fighting over an unattended illusory feast. They may still move normally.

#### 6. Defeat and Essence of Torment

The Essence is trapped under the frozen sheet on the central slab, at its frozen south end, columns 11–14, rows 16–18. Inside is a frost-covered silver banquet fork.

- **Release:** a hero beside that end of the slab spends an action and tears back the frozen sheet with a medium Athletics or Arcana check. On a failure the sheet stays frozen to the steel; they can try again.
- Heroes can do this at any time during the visit, before, during or after the fight.
- Nobody leaves until all the Ghouls are cleared: a hero who goes out through the north door earlier is returned to the nearest open square just inside it, columns 12–13, row 5. The DM can lift the seal.
- **Won when:** Every rolled monster and active hostile summon is defeated, destroyed, permanently banished or otherwise removed according to its profile, with all applicable return abilities resolved. Temporary control, tactical retreat and releasing the Essence do not count as victory. Undead Fortitude must fail, be bypassed or be unavailable where it is unlocked. If you lift the seal and the group leaves before that, the group has failed: no Essence, no candy roll and no short rest.

Award one Essence of Torment per successful committed group roll. Resolve containment at reunion (see [[Essence]]).

#### 7. Clue and return

- **Clue:** an appropriate prop may deliver the next ordered clue only upon a new highest unique bottled milestone. Use the south station (column 11, row 21). No premature guest identities or storyline revelations.
- **Exit:** the frosted door at the north of the room (columns 12–13, row 4) opens to the hall. It stays sealed until every Ghoul falls (step 6).

Return to [[00 Start]].

#### 8. Repeat and simultaneous rolls

- **Matching rolls:** sum matching destinations. Each group rolls D6; identical twist effects apply once. Groups that arrive together start on separate squares by the door.
- **Repeat visits:** roll fresh D4 quantities. A repeated twist effect advances to the next distinct effect, wrapping. Familiar trap checks have advantage. Monsters remember the heroes and props rearrange. No extra attacks or automatic elite minions.
- **Repeat-only hard trap — Swinging Hook:** add one telegraphed hard trap beside a cabinet: use column 5, row 12, by the west drawer bank. Dexterity save DC 14 + floor(L/2); H d10 piercing damage, half on a success; a failed save also pulls the target 5 ft. to safe ground; once.
- Follow [[Dungeon Master's Guide]] for death, reunion and clock.

### Expanded gameplay guidance

#### Arrival and earned hints

> The Devil's Die settles on fourteen. Frost spreads across the carved Ghoul's face. Silverware scrapes against porcelain beyond the doorway. “Just one more bite...” Alistair adjusts his gloves. “Some appetites, honored guests, cannot be satisfied. I would strongly recommend that you decline the dinner invitation.”

Within the existing trust-dependent hint allowance: “A hungry creature is remarkably easy to distract” (tins); “The table separates more than the dinner guests” (lanes); “Cold may slow you, but there is machinery keeping it that way” (active Freezer Burn only); “Do not allow a companion to become isolated” (control abilities, where unlocked); or “Something beneath the tablecloth has been preserved for a very long time” (Essence, when appropriate). No extra hints.

> *Optional expanded arrival:* Steel drawers line a chamber filled with freezing mist, several hanging open. Covered silver dishes wait beneath flickering candles on a long frozen table. A gaunt figure taps its claws against a serving lid. “More guests... more food.”

Use the original softer freezer-room description for younger players. Allow investigation and conversation before hostilities. Do not single out the hidden Essence before appropriate examination.

#### Optional environmental investigations

Easy DC = 10 + floor(L/4), medium = 12 + floor(L/3), hard = 14 + floor(L/2). Describe obvious features freely. Failed optional checks give no further information, not damage or automatic hostility. Existing tin searches and release checks are not duplicated.

| Feature | Optional check | Discovery |
|---|---|---|
| Covered dishes | Intelligence (Investigation), easy | Feast remnants and any designated healing rations. |
| Northwest work surface | Existing medium Investigation or Survival | First pantry tin. |
| First open drawer | Intelligence (Investigation), easy | Ordinary frozen storage. |
| Middle open drawer | Existing medium Investigation or Survival | Second pantry tin. |
| Third open drawer | Intelligence (Investigation), easy | Frost-covered storage. |
| East drawer bank | Wisdom (Perception), easy | Solid boundary, no passage. |
| Instrument tray | Wisdom (Medicine), easy | Ordinary steel instruments. |
| Southeast chest | Existing medium Investigation or Survival | Third pantry tin. |
| Freezer lever | Intelligence (Arcana), easy | Refrigeration control, mechanically relevant only with twist. |
| Frozen southern sheet | Intelligence (Investigation), medium | Metallic object under ice, not release. |
| Jack-o'-lantern | Intelligence (Investigation), easy | Ordinary Halloween decoration. |
| Mist | Intelligence (Nature), easy | Unnaturally cold chamber. |
| Ghoul | Intelligence (Religion), medium | Applicable profile traits and weaknesses. |

The northwest work surface, middle open drawer and southeast chest offer the three tin searches. Other open drawers are ordinary low obstacles; east and west banks are solid walls. Instrument tray and chest hold ordinary tools; no additional rewards, monsters or secret tunnels. Preserve dim lighting, north door glow, candles and pumpkin. Hooks and chains are described or placed tokens, not printed features. No automatic cold damage or extra concealment from atmospheric mist.

#### The Empty Feast

| Tin label | Existing access square |
|---|---|
| Savory Stew | Northwest work surface, C8 R7 |
| Sweet Preserves | West middle drawer, C7 R14 |
| Spiced Rations | Southeast chest, C17 R22 |

These fictional labels have identical mechanics, not separate buffs or candy. Use existing medium Investigation or Survival search; failure does not find tin, a subsequent legitimate search may be attempted. Track hidden, recovered, placed and consumed tins. A hero holding a tin spends one action placing it beside the slab from an accessible square. Select one living rolled Ghoul able to reach the table for the distraction; one selection across Ghouls per round, one use per tin. It spends its next available action feeding instead of attacking; movement and legal reactions remain. No free feeding attack or healing.

> The Ghoul's head snaps toward the tin. Its claws withdraw. “Mine!”

Do not consume a tin to deny an action already committed to Hungry: apply the distraction to the selected Ghoul's next available action instead. Do not stack several pending tins on the same creature. Track the selected Ghoul and round; if no eligible target is available, allow the hero to retain the tin rather than waste the action effect. Tins are optional counterplay, not a victory requirement.

**Savage Hunger rations:** At L3+ place one separate unattended healing ration per rolled Ghoul under the existing covered dishes, recording their accessible interaction locations and remaining quantities. Multiple rations may share a dish. They are distinct from the three player distraction tins and the illusory Hungry feast. A Ghoul must be within reach, spend its existing Savage Hunger action and consume one available ration to heal L HP (2L at L19), capped at maximum HP. Once per Ghoul per encounter, no attack during the action. Heroes may remove or secure rations using normal object interactions and action costs as appropriate; no free candy or permanent reward. No healing from tins or the illusory feast. Below L3 the dishes are atmospheric.

#### Banquet lanes and roleplay

The slab (C11–14 R9–18) and low furniture block movement but not sight; grant cover only when actually obstructing an attack. Do not treat them as total cover. Use east and west lanes, north apron and southern crossing to reposition, block accessible squares or retreat around the table. Respect open drawer obstacles, ordinary opportunity attacks and available movement. Do not add automatic flanking, slipping or climbing shortcuts through solid terrain.

The Ghoul speaks Common. Use dialogue centered on insatiable hunger and possessiveness.

| Hero action | Response |
|---|---|
| Greets it | “A guest! Sit... sit.” |
| Asks about feast | “It never fills me.” |
| Opens dish | “That one is mine!” |
| Offers food | “More. Give me more.” |
| Refuses to eat | “Then what are you here for?” |
| Finds tin | “I can smell it.” |
| Distracts another | “Don't share with him!” |
| Asks about mansion | “Always hungry. Always waiting.” |
| Discovers fork | “My last bite!” |
| Requests passage | “Nobody leaves before dinner.” |

Optional medium Wisdom (Insight) recognizes obsessive hunger; medium Charisma (Persuasion) encourages conversation about feast; medium Charisma (Deception) conceals immediate intentions. No extra action denial, surrender, free attacks, reward or premature storyline revelation.

#### Combat and staging

Use [[Ghoul]]: Medium Undead, HP = 12 + 9L, AC = 12 + floor(L/3), attack = 3 + H, DC = 10 + floor(L/2), damage = (1 + floor(L/4))d8 + H. Speed 30 ft., darkvision 60 ft., advantage on smell-based Perception; no air, food, drink or sleep needed. Bite piercing and Claws slashing, reach 5 ft. One attack L1–4, two L5–10, three L11–20; special actions replace Attack action. Apply shared Tricks after scaling; full individual HP. Poison damage immunity and charmed, exhaustion and poisoned condition immunity at all levels; necrotic resistance L5, cold resistance L19. No inherent damage vulnerabilities or frightened immunity. Radiant bypasses Fortitude but does not double damage.

Use the existing four placements and distinct accessible squares along lanes for additional rolled Ghouls, preserving arrival and objective access. If exceptionally crowded, stage remaining rolled creatures as legal space opens, retaining quantities and full HP, without free attacks or turns. No victory while any remain to enter. Pursue isolated active threats, use unlocked movement abilities on legal paths, heal when appropriate, contest Essence through ordinary actions and exploit eligible control abilities. Do not automatically target unconscious heroes.

- L2 Numbing Claw: once per turn on claw hit against living target, scaled Constitution save or no reactions until start of next turn, nonstacking.
- L3 Savage Hunger as above; L5 Multiattack; L6 Ravenous Leap action moves up to speed toward visible living enemy, one melee attack if in reach, no bonus attack or movement through slab.
- L7 Undead Fortitude: at 0 HP Constitution save DC 5 + damage, success leaves 1 HP; radiant or critical hit bypass. One attempt per Ghoul per encounter, two at L20. Resolve before declaring defeat.
- L9 Foul Stench: enemies starting within 5 ft. Constitution save or poisoned until start of next turn; one save per turn across Ghouls.
- L10 Paralyzing Claw: once per turn after claw hit on non-undead target, Constitution save or paralyzed until end of next turn; one active paralysis across encounter, successful save grants encounter immunity to paralysis. Separate from Numbing Claw; track both durations. Describe stiffening muscles; normal paralysis, healing and applicable condition removal, no extra feeding attack or permanent effect.
- L11 Greater Multiattack; L13 Rising Hands action recharge 5–6, 10-ft square within 30 ft., Dexterity save or restrained until end of next turn; target or adjacent ally action to escape with scaled Strength check. One active zone; no extra combatants, damage or permanent obstruction.
- L14 Feast of Torment: once per turn bite against frightened living target heals H HP, limited to damage dealt and missing HP. Verify target is actually frightened from a legitimate effect; the Ghoul does not automatically inflict fear.
- L15 Maggot Swarm: action once per encounter, the [[Lair Scaling#Summoned ally stats|shared summoned-ally stats]], one active ally across encounter, no recursion or Essence.
- L17 Legendary Resistance once/day, twice at L20; L18 Ravenous Pursuit once per round move half speed toward visible living creature without opportunity attacks, no extra attack; L19 Frozen Hunger heals 2L via Savage Hunger and grants cold resistance; L20 Never Sated increases Fortitude and Legendary Resistance allowances only.

#### Existing D6 twists

**1–2, Meat Hooks:** Describe rattling chains and frost-covered hanging curtains. Mark existing segments C6–8 R8, C18–20 R7 and C18–19 R19, keeping routes accessible and respecting solid scenery. Total cover only where segment intervenes. Adjacent creature spends one action moving it aside; remains displaced until deliberately repositioned with another action. No contact damage, automatic restraint or new trap. Track each curtain separately.

**3–4, Freezer Burn:** At end of completed combat rounds 3, 6, 9 and so on, conscious heroes make easy Constitution save (DC 10 + floor(L/4)) or speed reduced by 10 ft. until end of their next turn, minimum zero. Telegraph frost and increasing refrigeration noise. A hero beside lever C11 R21 spends one action and makes existing medium Athletics or Arcana check; failure leaves active, retry permitted. Success ends current freezer speed penalties and prevents future pulses. No persistent exhaustion, cold damage or campaign-clock effect. Lever has no mechanical hazard to disable without this twist.

**5–6, Hungry:** At start of round one all rolled Ghouls are committed to spending their first action fighting over the unattended illusory feast. Normal movement remains available. No healing, damage or extra rations. A tin distraction applies to next available action instead of duplicating Hungry's committed action. Heroes may exploit the first-round opening.

Distinct twists coexist, identical effects apply once. No twist unlocks higher-level abilities.

#### Essence and completion

> At the southern end of the slab, the sheet is frozen against steel. On closer examination, something silver glimmers beneath the ice. A faint whisper: “Never enough...”

Beside C11–14 R16–18 spend the existing action and make medium Athletics or Arcana check to tear back the sheet; failure leaves frozen, retry permitted. No extra damage.

> The sheet tears away. A frost-covered silver banquet fork lies beneath it. For a moment the whispers cease. This is the Essence of Torment.

Release before, during or after combat; all rolled Ghouls (including resolved Fortitude) and applicable active summoned enemies must be cleared for successful reward; releasing the Essence is not a separate condition (ruling, design review 2026-12-15). One Essence per successful committed group roll. At reunion preserve DC 15 Wisdom containment or voluntary absorption, advantage on saving throws against becoming frightened, resistance to necrotic damage and dark circles under eyes; no immunity to fear, paralysis, psychic damage or other emotions. Follow authoritative [[Essence]] rules.

> *On final defeat:* The last Ghoul falls beside the banquet. “Just... one... more...” The dishes fall silent. The frosted northern doorway glows, revealing the familiar entrance hall.

Reveal the next ordered clue at the south station C11 R21 only at the new highest unique bottled milestone; no additional check or freezer disabling requirement. Use reunion fallback if milestone confirmed after return. The north doorway remains supernaturally sealed until clear despite being physically open.

> *Alistair on return:* “There is a considerable difference between wanting something and needing it, honored guests. Some creatures spend eternity discovering that distinction.”

Reconcile Essence, candy, clues, advancement, resurrection and eligible rests in established reunion order; close the shared expedition round once.

#### Repeat presentation

> The table has been set again. Several dishes have changed places. The Ghouls turn toward you. “Back for seconds?”

Rearrange only movable tin props on accessible squares, recording revised positions and hints. Preserve three tins, search requirements, healing-ration allocation, fixed lever, Essence and clue locations, artwork, fresh quantities, familiar-trap advantage and distinct twist substitution.

**The Butcher's Reach** is the thematic name for existing repeat-only Swinging Hook, not another trap. At C5 R12 telegraph rattling chain and swinging hook. First hero entering armed square triggers hard Dexterity save (DC 14 + floor(L/2)), H d10 piercing and 5-ft pull to accessible unoccupied safe ground on failure, half damage and no pull on success. If no safe square exists, apply damage without forced movement. One activation per visit. No impalement, grapple, restraint or additional damage. Separate from Meat Hooks curtains.

### Map — tactical staging

**Encounter identity:** Use the room's cover and the pantry tins to distract the Ghouls.

North is the top of the map. Place props and monsters on reachable grid squares; solid terrain blocks movement, and cover applies when it obstructs an attack. Printed scenery is not an extra combatant. These staging notes use the existing scaling, traps, twists, repeat rules, clue milestones and Essence awards, not additional mandatory checks or damage.

| Visible feature | DM staging and interaction |
|---|---|
| North open door (columns 12–13, row 4) | Entry and return; groups that arrive together start on separate squares by the door (columns 11–14, rows 5–6). |
| Central covered slab (columns 11–14, rows 9–18) | The banquet table; the feast is drawn on it. The frozen sheet at its south end (columns 11–14, rows 16–18) holds the Essence (step 6). |
| East and west specimen drawers and cabinets (along columns 4 and 21) | Block movement and give cover as appropriate. |
| Open drawers and instrument trays | Three marked pantry-tin props by accessible work surfaces: north-west (from column 8, row 7), west-middle (from column 7, row 14) and south-east (from column 17, row 22). |
| South instrument stations (stand at columns 10–11, rows 20–22; tray table at columns 5–9, rows 21–22; chest at columns 18–20, rows 21–22) | The freezer switch is the lever on the stand, column 11, row 21; hanging-curtain tokens beside cabinet ends only for the Meat Hooks twist, leaving a path. |

**Run at the table:** The picture is a morgue laid for a feast: the hooks and tins are props you place and describe. Stage Ghouls on the open floor around the slab. Players use tins, disable the freezer when relevant, or fight normally. Mark the repeat hook beside a cabinet (column 5, row 12). Fork Essence under the frozen sheet at the south end of the slab, released at any time; clue at the south station; the north door returns.

### Encounter setup

Each group rolls D6; identical twist effects apply once. Scaled save DC uses profile; medium DC 12 + floor(L/3), easy DC 10 + floor(L/4).

| D6 | Twist |
|---|---|
| 1–2 | Meat hooks: designate three hanging-curtain segments as total cover; creatures can move them aside with adjacent action. |
| 3–4 | Freezer burn: every third round conscious heroes Constitution save easy DC or speed reduced 10 ft. until end of next turn; no persistent exhaustion. Disable freezer to end. |
| 5–6 | Hungry: once at start of round one all Ghouls spend their first action fighting over an unattended illusory feast; may still move normally. |

Size: 24 x 24 squares
Essence: columns 11–14, rows 16–18
Windows: 0

---

## 15 Goblin Barracks

Canonical source: [[15 Goblin Barracks]].

**VTT checkpoint:** After the expedition rolls, move the committed group to this map and build once. Use the room-specific checks, monster card and initiative for the actions below. Track any counterplay manually or with the Story checklist. Confirm completion before returning the group to the hall.

**Monster:** [[Goblin]] · **Essence:** Essence of Trickery

![15 Goblin Barracks map](../Lairs/images/15%20Goblin%20Barracks%20map.webp)

![[Goblin.webp|320]] ![[Goblin token.png|120]]

### Scene — DM runbook

D20 result 15. The map is 16 squares across and 16 rows down. Follow the numbered steps in order with the map in front of you. Squares are written as column and row: column 1 is the left edge, row 1 is the top, and north is the top. The hut fills columns 2–15, rows 2–14; outside it is dark paving. Place props in accessible positions, not necessarily printed on map. L is locked average hero level, H = ceil(L/2).

> *Read aloud:* Candy wrappers carpet a cramped barracks. A sign reads 'NO TRICKS WITHOUT PAYMENT.' A tiny goblin peeks over a barricade and pulls a string attached to a bell.
>
> *Turn it down:* Small voices argue over a pile of trinkets.

- **1. Before opening the door:** Finish the dice in the entrance hall before you show the map. Follow the round procedure in [[Dungeon Master's Guide]].
  - Roll D4 [[Goblin]] per committed group; sum matching destinations, full individual HP, no automatic minions.
  - Each group rolls D6 on the twist table under Encounter setup; identical twist effects apply once.
  - Place these tokens before the players see the map. None of them is drawn on the map.
    - Sign 'NO TRICKS WITHOUT PAYMENT': place a token at column 10, row 5, in front of the north-east shelves.
    - Candy sack 1: place a token at column 5, row 9, at the foot of the west bed.
    - Candy sack 2: place a token at column 7, row 4, by the north-west supplies.
    - Candy sack 3: place a token at column 10, row 6. Alarm bell: place a token at column 11, row 6, by the shelves and the stair base.
    - Booby-trapped barracks twist only: two tripwires, at column 6, row 12 (among the pots near the south-west supplies) and column 11, row 11 (at the mouth of the south-east room, by the broken ladder). Columns 8–9 stay clear as the safe path.
- **2. Reveal the map:** Show the map and place the heroes just inside the south gap, columns 8–9, rows 13–14. Read the read-aloud text, or its "Turn it down" line.
  - Candy wrappers, the sign, the barricade and the bell are not drawn on the map. Describe the wrappers among the straw. The barricade is the central table. The sign and bell are the tokens from step 1.
  - Point out what the heroes see:
    - South gap: columns 8–9, bottom edge of row 14. It is an open doorway and the way they came in.
    - North alley gap: columns 8–9, row 2. It is also open. Keep a walkable route between the two gaps.
    - Central table set on the diagonal: columns 7–9, rows 7–10, with chairs around it and a bowl of sweets at column 8, row 6.
    - Pots and a cauldron at columns 6–7, rows 10–14, and straw heaps at columns 9–10, rows 10–14. A path one or two squares wide runs north between them.
    - West bed: columns 3–4, rows 6–9.
    - North-west supplies: columns 6–8, rows 3–5.
    - North-east shelves with a lit lamp: columns 9–11, rows 2–4. The lamp is at column 10, row 3.
    - Wooden stairs climbing north-east: columns 11–13, rows 6–8. At their top is a closed, unlocked door into the north-east room (columns 12–13, on the line between rows 5 and 6). The north-east room is columns 12–15, rows 2–5.
    - Hay pile at columns 12–15, rows 8–10 and a hamper at column 14, rows 6–7.
    - South-east room: columns 11–15, rows 11–14, open on its north side at columns 11–12. A broken ladder lies across its floor.
    - Plain timber wall in the north-west and south-west corners. The heroes see no way into those corners. See Hidden doors in step 3.
  - No door in the barracks is physically locked. Both exterior gaps remain supernaturally sealed against departure until all Goblins are cleared (step 6).
  - Ask the heroes what they do. Do not start combat yet unless the Ambush twist says so.
- **3. Exploration and roleplay:** Play the tiny goblin behind the table. It rings the bell and demands payment. Let the heroes look around, talk or sneak.
  - The alarm strings are harmless decoys. Do not add damaging alarms.
  - Central table and chairs give half cover when blocking attacks; adjacent clutter may be difficult terrain.
  - Hidden doors: the north-west room (columns 2–5, rows 2–5) and the south-west room (columns 2–5, rows 10–14) have no visible way in. Each has a secret door that looks like plain wall while any light shines on it.
    - North-west secret door: on the wall between columns 5 and 6, rows 4–5, just below the rope coil.
    - South-west secret door: on the wall between columns 5 and 6, row 12, behind the pots.
    - The riddle: scrawled in tiny letters on the back of the 'NO TRICKS WITHOUT PAYMENT' sign (column 10, row 5): *"Only in darkness can you see the path."* A hero who turns the sign over or studies it finds the riddle; use the easy DC if a check is needed.
    - The answer: when the heroes put out the lights near a hidden door and cover or douse their own lights, a pale outline of a doorway glows on the wall. Reveal that secret door. It can be opened while it glows. The nearest light to the north-west door is the shelf lamp at column 10, row 3. No lamp stands near the south-west door, so the heroes only need to douse their own lights there.
    - Light again: if any light returns before the door is opened, the outline fades and the wall is plain once more. A door that has been opened stays an ordinary door.
    - Fair play: darkness does not start combat or deal damage by itself. If the table is stuck, give one gentle nudge: a goblin giggles and puffs at the shelf lamp, it gutters for a moment, and a faint line shows on the wall below the rope coil.
    - Inside the north-west room: sacks, straw and a small glowing lamp at column 3, row 5. Inside the south-west room: barrels, crates, bottles and a chest at column 4, row 13. The chest matters (step 6).
- **4. The Candy Toll (puzzle):** Three marked candy sacks are tied to harmless decoy alarm strings. Tell the players the sacks are at column 5, row 9; column 7, row 4; and column 10, row 6, with the bell at column 11, row 6.
  - A hero who inspects the sacks makes a medium Investigation check. Success reveals the safe sack. Failure: not revealed.
  - A hero who works on an alarm string makes a medium Sleight of Hand check. Success disarms the alarm. Failure: the alarm remains.
  - Offering ordinary prop candy or a clever riddle with medium Persuasion distracts one Goblin until end of next turn, once per encounter.
  - No permanent candy ledger changes.
- **5. Combat:** Roll initiative when the heroes attack or the Goblins spring out. Use unlocked profile abilities only; special actions replace Attack action.
  - Stage rolled Goblins behind furniture or partitions. Use column 9, row 7 (behind the table); column 11, row 7 (under the stairs, near the stair base); column 14, row 8 (behind the hay pile); column 9, row 5 (in front of the shelves); column 7, row 10 (behind the pots).
  - Apply the rolled twist as written in the table under Encounter setup.
    - Ambush: the staging squares above are the designated cover. Goblins roll initiative with advantage. Adjudicate surprise normally; no automatic first turn.
    - Candy hoard: one hero may spend an action offering ordinary prop candy. The central table (columns 7–9, rows 7–10) is a good place to throw it.
    - Booby-trapped barracks: the two tripwires are at column 6, row 12 and column 11, row 11. Medium Perception detects each. Keep columns 8–9 as the safe path.
- **6. Defeat and Essence of Trickery:** The Essence is trapped in the chest in the hidden south-west room, column 4, row 13, behind the darkness-riddle door (step 3). Inside is a tiny pouch that appears empty until opened.
  - Release: open the chest. On a repeat visit it is the Spring-loaded Candy Chest (Repeat visits), so opening it springs that trap too if still armed.
  - Heroes can do this at any time during the visit, before, during or after the fight.
  - Nobody leaves until all the Goblins are cleared: a hero who goes out through a gap earlier is returned to the nearest open square just inside it (columns 8–9, row 14 for the south gap; columns 8–9, row 2 for the north gap). The DM can lift the seal.
  - **Won when:** Every rolled monster and active hostile summon is defeated, destroyed, permanently banished or otherwise removed according to its profile, with all applicable return abilities resolved. Temporary control, tactical retreat and releasing the Essence do not count as victory. A Goblin distracted by candy or a riddle is not defeated. If you lift the seal and the group leaves before that, the group has failed: no Essence, no candy roll and no short rest.
  - One Essence of Trickery per successful committed group roll.
  - Resolve containment at reunion.
- **7. Clue and return:** An appropriate prop may deliver the next ordered clue only upon new highest unique bottled milestone. No premature guest identities or storyline revelations.
  - When a clue is earned, place it in storage the heroes can reach without a check: the south-east room, column 13, row 12. Do not put it behind a hidden door.
  - **Exit:** painted barracks hatch opens to hall. The hatch is not drawn on the map: it is the open south gap, columns 8–9, bottom edge of row 14. It stays sealed until every Goblin falls (step 6).
  - Return to [[00 Start]] and follow [[Dungeon Master's Guide]] for reunion, rewards and clock.
- **8. Repeat and simultaneous rolls:** Use the Repeat visits section at the end of this note for a second visit.
  - Repeat visit: the Spring-loaded Candy Chest is the painted chest in the south-west supplies, column 4, row 13. It is inside the hidden south-west room, so the heroes meet it only if they open that room.
  - Matching rolls: sum the D4 quantities; each group rolls its own twist and identical effects apply once. A second group may enter by the north alley gap, columns 8–9, row 2.

### Expanded gameplay guidance

#### Arrival and earned hints

> The Devil's Die settles on fifteen. The carved Goblin's grin widens. A bell rings beyond the doorway, followed by muffled laughter. Alistair sighs. “Greed and cleverness make a particularly troublesome combination, honored guests. I suggest you count your candy before entering.”

Within the existing trust-dependent hint allowance: “Sometimes you must stop looking to begin seeing” (darkness riddle); “Not every alarm is as dangerous as it sounds” (decoy strings); “A clever answer may be worth more than a handful of candy” (Candy Toll); “Small creatures make excellent use of small spaces” (mobility); or “Look carefully before opening gifts that were not intended for you” (repeat chest only). No extra hints.

> *Optional expanded arrival:* Torn green banners hang over wooden walls. Candy glitters among the straw. A diagonal table forms a makeshift barricade. A hand-painted sign reads NO TRICKS WITHOUT PAYMENT. A tiny Goblin peeks over the table, rings a bell and shouts, “Customers! Pay the toll! No refunds!”

Use original softer narration if appropriate. Allow exploration, conversation and sneaking before hostilities unless Ambush triggers combat. The speaking Goblin is one of the rolled creatures, never an extra enemy.

#### Optional investigations and room identities

Easy DC = 10 + floor(L/4); medium = 12 + floor(L/3); hard = 14 + floor(L/2). Describe obvious features freely; failed optional checks yield no additional information, not damage or automatic hostility. Do not duplicate established puzzle checks.

| Feature | Optional check | Discovery |
|---|---|---|
| Payment sign | Intelligence (Investigation), easy if needed | Existing riddle on reverse; freely reveal when turned over. |
| Candy sacks | Existing medium Investigation | Identify safe sack. |
| Alarm strings | Existing medium Sleight of Hand | Disarm selected string. |
| Shelf lamp | Intelligence (Investigation), easy | Light reaches northwest doorway. |
| Northwest supplies | Intelligence (Investigation), easy | Ordinary sacks and rope. |
| Central table | Wisdom (Perception), easy | Cover and movement lanes. |
| West bed | Intelligence (Investigation), easy | Bedding and nearby sack. |
| Cauldron and pots | Intelligence (Nature), easy | Ordinary cooking ingredients. |
| Hay | Wisdom (Perception), easy | Potential concealment where applicable. |
| Stairs | Intelligence (Investigation), easy | Accessible quarters. |
| Broken ladder | Intelligence (Investigation), easy | Damaged equipment, not an exit. |
| Banners | Intelligence (History), easy | Goblin territorial markings. |
| Southwest chest | Intelligence (Investigation), easy | Ordinary chest, or repeat warning. |
| Goblin | Wisdom (Insight), medium | Greed and deceptive bargaining. |

The existing northwest hidden room (C2–5 R2–5) is the **Smuggler's Pantry**, with sacks, crates, straw and lamp; southwest hidden room (C2–5 R10–14) is the **Trickster's Vault**, containing the Essence chest. Northeast **Goblin Quarters** (C12–15 R2–5) are reached by the existing staircase and unlocked door. Southeast **Abandoned Workshop** (C11–15 R11–14) contains broken timber, ladder and earned clue. Names are atmospheric, not additional rooms or objectives. No extra enemies, loot, secret tunnels or damaging cauldron effects.

#### Only in Darkness

The reverse of the sign C10 R5 reads “Only in darkness can you see the path.” Turning the sign over reveals it without a mandatory roll. The northwest door lies between C5–6 R4–5 below the rope; the southwest door lies between C5–6 R12 behind the pots.

Require actual darkness at the relevant doorway, not merely dim light. Darkvision does not emit light. Extinguish or cover any light reaching that doorway, including magical and carried sources; the shelf lamp C10 R3 is relevant to northwest, and the closed wall blocks the northwest room's internal lamp. Southwest has no nearby fixed lamp. For this local puzzle treat the area without illuminating sources as dark despite the general dim ambient setting. Preserve ordinary vision rules elsewhere.

> The lantern goes dark. A pale green outline emerges between wooden beams.

Reveal the door and allow opening while the outline is visible. If light returns before opening, it fades again. Once opened, it remains an ordinary unlocked door even after illumination returns. No additional key or check. Heroes who discover the solution independently need not read the sign. Preserve the existing gentle nudge if stuck. Darkness alone causes no damage or hostility. Northwest exploration is optional; southwest grants access to the Essence.

#### Candy Toll and harmless alarms

| Sack label | Original position |
|---|---|
| The Honest Sack | C5 R9 |
| The Lucky Sack | C7 R4 |
| The Grand Prize | C10 R6 |

Labels are deceptive and confer no separate powers. Before reveal, privately choose the safe sack randomly (e.g. D6 1–2 first, 3–4 second, 5–6 third). Record each string's state. Existing medium Investigation identifies the safe sack; medium Sleight of Hand disarms a selected string. Failure reveals nothing or leaves string armed, respectively. The safe sack opens silently; an unsafe sack with intact string rings the harmless bell at C11 R6; a disarmed sack opens silently. No damage, reinforcements, extra initiative advantage or automatic surprise. Contents are ordinary props, not persistent candy rewards.

Use the existing medium Persuasion check for offering ordinary prop candy or a clever riddle. On success, once per encounter, one selected Goblin spends its next available action examining the offering or considering the riddle rather than attacking, ending the distraction by end of that turn. Movement and legal reactions remain. In combat spend an action making the offer; outside combat track the next available action if combat begins. No automatic surrender or incapacitation. Do not assign the effect to an already committed Candy Hoard action; choose an eligible target or defer to its next available action. No stacking multiple pending distractions on one action. No permanent candy ledger change.

#### Roleplay and riddles

Goblins speak Common and Goblin. Give already rolled creatures differing personalities (salesperson, riddle enthusiast, lookout, prankster), without separate statistics.

| Hero action | Response |
|---|---|
| Greets Goblin | “Welcome to the finest candy establishment in the mansion!” |
| Asks price | “More than you've got!” |
| Offers candy | “Payment accepted. Probably.” |
| Offers riddle | “Oh! I know riddles. Ask me an easy one.” |
| Questions sign | “Rules are rules. Especially when I write them.” |
| Opens decoy | “Ha! Got you!” |
| Finds safe sack | “That's cheating!” |
| Discovers door | “Who turned out the lights?” |
| Asks about chest | “Nothing in there. Absolutely nothing.” |
| Refuses payment | “Then you get the deluxe trick package!” |

Optional riddles: What has teeth but never bites? (comb); what grows as you take away? (hole); what has keys but opens no doors? (piano); what belongs to you but others use more? (name); what can you break without touching? (promise). Accept player-created riddles. These support existing Persuasion, not additional mandatory puzzles, automatic success, extra rewards or uses. No premature storyline revelations.

#### Combat and staging

Use [[Goblin]]: Small Humanoid (Goblinoid), HP = 8 + 7L, AC = 13 + floor(L/3), attack = 3 + H, DC = 10 + floor(L/2), damage = (1 + floor(L/4))d6 + H. Speed 30 ft., darkvision 60 ft. No inherent damage resistances, immunities, vulnerabilities or condition immunities. Rusty Blade 5-ft melee slashing; Candy Sling 30/90-ft ranged bludgeoning, ordinary ammunition. One attack L1–4, two L5–10, three L11–20; special actions replace Attack action. Full individual HP, shared Tricks after scaling.

Use existing staging anchors C9 R7, C11 R7, C14 R8, C9 R5 and C7 R10, adjusting to adjacent accessible floor when furniture occupies an anchor. Additional rolled Goblins occupy distinct reachable squares, keeping entry and objective approaches accessible. If exceptional merged quantities cannot fit, stage remaining rolled creatures as legal space becomes available, retaining full quantities and HP with no free attacks or turns. No victory while any remain to enter. Do not invent hidden-room enemies. Preserve the north–south route, with C8–9 free of environmental wires; detour around actual table footprint.

Use sling attacks from cover, reposition when threatened, contest chest approaches through legal actions, use tripwires on accessible routes and eligible area attacks against clusters. Central table and chairs grant half cover when obstructing attacks; clutter may be difficult terrain. Full partitions and closed doors block sight and movement. No automatic hidden status behind furniture.

- L1 Nimble Escape: bonus action Disengage OR Hide, not both; ordinary Stealth, Perception and sight requirements. No automatic attack advantage.
- L2 Pocket Sand: action once per encounter, visible target within 5 ft., scaled Dexterity save or blinded until end of next turn.
- L3 Tripwire Tinkerer: action places visible wire in adjacent empty square; first enemy crossing makes Dexterity save or prone, one active per Goblin. Consume wire on triggering; no damage. Separate from environmental net traps. L19 Master Prankster may restrain instead until target spends action succeeding on scaled Strength check; one active stronger variant across encounter. Track ordinary wires, stronger variant and environmental nets separately.
- L5 Multiattack; L6 Stolen Candy: bonus action once per encounter consumes own ordinary candy for H temporary HP, normal nonstacking temporary HP rules, no player inventory change.
- L7 Decoy Sack: reaction once per encounter when targeted by visible attack, impose disadvantage, not automatic miss.
- L9 Sneaky Strike: once per turn hit with advantage adds H damage, no extra attack; nearby ally alone does not qualify.
- L10 Vanishing Trick: action once per encounter (twice L20), invisible until end of next turn, ends on attack or spell, concentration. Invisible is not automatically hidden; legitimate sound and detection still apply, no movement through walls.
- L11 Greater Multiattack; L13 Prank Grenade: action recharge 5–6, 10-ft radius within 30 ft., scaled Dexterity save, H d8 thunder half on success, one activation across Goblins per round. Describe magical prank pop, no extra fire, blindness, deafness, smoke or destruction.
- L14 Switcheroo: bonus action once per encounter, swap with willing Goblin within 15 ft. via accessible route, legal endpoints, no opportunity attacks. No teleport through closed doors or solid furniture.
- L15 Wind-up Decoy: action once per encounter, one mechanical ally with the [[Lair Scaling#Summoned ally stats|shared summoned-ally stats]], one active across encounter, no recursion or Essence.
- L17 Legendary Resistance once/day (twice L20); L18 Scurry once per round move half speed without opportunity attacks, no extra attack; L19 stronger tripwire as above; L20 King of Tricks modifies only Legendary Resistance and Vanishing Trick uses.

#### Existing D6 twists

**1–2, Ambush:** Stage behind actual applicable cover, roll initiative with advantage. Adjudicate surprise normally. No automatic first turn, free attack or extra Goblin.

**3–4, Candy Hoard:** Once per encounter one hero spends action offering ordinary prop candy; select up to ceil(total rolled Goblins/2) eligible surviving Goblins. Each spends next available action collecting it, retaining legal movement and reactions. Track separately from Candy Toll and avoid duplicate committed actions. No persistent candy change or healing.

**5–6, Booby-trapped Barracks:** Two hidden environmental net wires at C6 R12 and C11 R11 on reachable routes; if furniture occupies the precise square, place at nearest accessible approach while preserving safe routes, including southwest door access. Medium Wisdom (Perception) detects each. Detected wires may be bypassed or disarmed by adjacent action and medium Sleight of Hand check; failure leaves armed. First crossing each armed wire triggers scaled Dexterity save (DC 10 + floor(L/2)); failure restrains by net. Target or adjacent ally spends action making scaled Strength check to free target. Each wire activates once, no damage or permanent obstruction. Track detected, armed, triggered/disarmed and restrained target independently. Keep C8–9 clear of environmental wires, routing around actual furniture. Do not confuse nets with harmless sack strings or level-gated monster wires.

Distinct twists coexist; identical effects apply once.

#### Essence and completion

> Beyond the southwest doorway, barrels, bottles and crates crowd a small room. A chest bears a crooked label: “Definitely Empty.”

Discover and open the southwest secret door using darkness. Open chest C4 R13 from accessible adjacent position; no additional release check. On repeat, resolve the armed chest trap first. Opening reveals a tiny apparently empty pouch; opening the pouch reveals its fleeting shadow and a mischievous laugh. This is the Essence of Trickery.

Release before, during or after combat. All rolled Goblins and applicable active summoned enemies must be cleared for successful reward; releasing the Essence is not a separate condition (ruling, design review 2026-12-15). One Essence per successful committed group roll. At reunion preserve DC 15 Wisdom containment or voluntary absorption, cast Invisibility once/day and mischievous grin. Use authoritative [[Essence]] and applicable spell rules; no permanent invisibility or automatic stealth.

> *On final defeat:* The final Goblin drops its weapon. The alarm bell rings one last time. A painted wooden hatch appears within the southern doorway, opening onto the familiar hall.

Reveal the earned ordered clue at southeast storage C13 R12 only at new highest unique bottled milestone, without additional check or hidden-door requirement. Use reunion fallback if milestone confirmed after return. Both exterior gaps remain supernaturally sealed until clear; south hatch is designated return.

> *Alistair on return:* “Trickery is an interesting talent, honored guests. It is often more useful to convince someone that you have nothing than to show them everything you possess. Do try not to become too convincing.”

Resolve Essence, candy, clues, advancement, resurrection and eligible rests in established reunion order; close shared expedition round once.

#### Repeat presentation

> The candy sacks have changed places. The payment sign now says RETURNING CUSTOMERS PAY DOUBLE. A Goblin laughs. “We remember you!”

Price is narrative only. Preserve original riddle on reverse, fixed doors, lamps, chest and clue. Rearrange eligible movable sacks on reachable squares, record positions and randomly designate safe sack again. Retain fresh quantities, familiar-trap advantage and distinct twist substitution.

**Prank Chest** is the thematic name for existing repeat-only Spring-loaded Candy Chest at C4 R13, not another trap. Telegraph rattling lid, protruding wrappers and faint ticking. Allow examination and legitimate disarming using ordinary trap rules; no additional mandatory check. If armed, first opening triggers hard Dexterity save (DC 14 + floor(L/2)), H d10 bludgeoning and prone on failure, half/no prone on success. One activation per visit. Trap never destroys Essence, permanently locks chest or blocks progression.

### Map — tactical staging

**Encounter identity:** Use cramped cover and the candy toll to outwit ambushers.

North is the top of the map. Place props and monsters on reachable grid squares; solid terrain blocks movement, and cover applies when it obstructs an attack. Printed scenery is not an extra combatant. These staging notes use the existing scaling, traps, twists, repeat rules, clue milestones and Essence awards, not additional mandatory checks or damage.

| Visible feature | DM staging and interaction |
|---|---|
| South gap (columns 8–9, row 14) and north alley (columns 8–9, row 2) | Entry/alternate entry; maintain connected route. Both doorways are open. |
| Central table and chairs (columns 7–9, rows 7–10) | Half cover when blocking attacks; adjacent clutter may be difficult terrain. |
| West bed (columns 3–4, rows 6–9) and northwest supplies (columns 6–8, rows 3–5) | Place two candy sacks near accessible furnishings: column 5, row 9 and column 7, row 4. |
| Northeast shelves (columns 9–11, rows 2–4) and stairs (columns 11–13, rows 6–8) | Third sack (column 10, row 6), alarm bell prop (column 11, row 6) and Goblin staging near stair base (column 11, row 7). |
| Southwest supplies (pots at columns 6–7, rows 10–14) and southeast broken ladder (columns 11–15, rows 11–14) | Place two tripwires on reachable routes only for selected twist, at column 6, row 12 and column 11, row 11; retain safe path along columns 8–9. |
| North-west room (columns 2–5, rows 2–5) and south-west room (columns 2–5, rows 10–14) | Closed rooms behind secret doors on the wall between columns 5 and 6, at rows 4–5 and at row 12. Plain wall until found in darkness. The south-west chest (column 4, row 13) holds the Essence (step 6). |
| North-east room (columns 12–15, rows 2–5) | Reached by the stairs through a closed, unlocked door at columns 12–13, between rows 5 and 6. |

**Run at the table:** Stage rolled Goblins behind furniture or partitions. Existing alarm checks and prop-candy bargaining apply; do not add damaging alarms. Repeat chest in southwest supplies (column 4, row 13); pouch Essence in the south-west chest (column 4, row 13), clue in storage (column 13, row 12); south hatch returns (columns 8–9, row 14).

Heights: the north-east room (columns 12–15, rows 2–5) is a loft 10 ft up, reached by the stairs (columns 11–13, rows 6–8); its door at the top can be reached from the stairs and from inside.

### Encounter setup

Each group rolls D6; identical twist effects apply once. Scaled save DC uses profile; medium DC 12 + floor(L/3), easy DC 10 + floor(L/4).

| D6 | Twist |
|---|---|
| 1–2 | Ambush: Goblins begin behind designated cover and roll initiative with advantage; normal surprise adjudication, no automatic first turn. |
| 3–4 | Candy hoard: one hero may spend action offering ordinary prop candy; up to half the rolled Goblins (round up) spend next action collecting it, once per encounter. |
| 5–6 | Booby-trapped barracks: designate two tripwires, medium Perception detects each; crossing triggers Dexterity save or restrained by net; adjacent action Strength check scaled DC to escape. |

Size: 16 x 16 squares
Essence: column 4, row 13, behind a hidden door
Windows: 0

### Repeat visits

Roll fresh D4 quantities. Repeated twist effect advances to next distinct effect, wrapping. Familiar trap checks have advantage; add one telegraphed hard trap: Spring-loaded Candy Chest: Dexterity save, bludgeoning damage; prone on failure. DC 14 + floor(L/2), H d10 damage, half on success; once. The chest is at column 4, row 13, in the south-west room. Monsters remember heroes, props rearrange; no extra attacks or automatic elite minions. Follow [[Dungeon Master's Guide]] for death, reunion and clock.

---

## 16 Scarecrow Field

Canonical source: [[16 Scarecrow Field]].

**VTT checkpoint:** After the expedition rolls, move the committed group to this map and build once. Use the room-specific checks, monster card and initiative for the actions below. Track any counterplay manually or with the Story checklist. Confirm completion before returning the group to the hall.

**Monster:** [[Scarecrow]] · **Essence:** Essence of Fear

![16 Scarecrow Field map](../Lairs/images/16%20Scarecrow%20Field%20map.jpg)

![[Scarecrow.webp|320]] ![[Scarecrow token.png|120]]

### Scene — DM runbook

**DM only.** D20 result 16 leads here. The map is 26 squares across and 26 rows tall. Positions below are written column, row: column 1 is the left edge, row 1 is the top, north is the top. L is locked average hero level, H = ceil(L/2). Use [[Story & Rules/Storyline|Storyline]], [[Lair Scaling]] and a fresh note from [[Lair Run]]. Place props in accessible positions; most are not printed on the map.

#### 1. Before opening the door (in the entrance hall)

- Do: take the group plan and the rollers before the Devil's Die is rolled. Lock L and work out H. Note whether this is a repeat visit or a matching split roll.
- Do: roll one D4 of [[Scarecrow]] per committed group; sum matching destinations. Each uses its full individual HP. No automatic minions.
- Do: each group rolls the D6 twist in the encounter setup below before you reveal the room. Identical twist effects apply once.
- Do: work out the DCs. Medium DC 12 + floor(L/3), easy DC 10 + floor(L/4). The scaled save DC comes from the Scarecrow profile.
- Do: put three lantern tokens on the three unlit lanterns drawn on the map (see step 3 for the squares).

#### Read aloud

Read this as the heroes step through the south gate.

> *Read aloud:* A cornfield stretches beneath an impossible harvest moon. Every scarecrow wears a different Halloween mask. When you look away, the nearest one changes position.
>
> *Turn it down:* Straw figures sway although the wind is still.

Picture check: the harvest moon hangs over the north fence, and the nine painted scarecrows wear nine different masks.

#### 2. Reveal the map and place the heroes

- Do: show the map. Place the heroes on the dirt lane just inside the south gate, columns 13–14, rows 22–23.
- Say: the south gate behind them (columns 13–15, row 25) stands open. One broken gate leaf has fallen just inside it by the east post, columns 15–16, rows 23–24. It is low: heroes see over it and go round it. This gate is the way in and the way back. It is physically unlocked; both exterior gates remain supernaturally sealed against departure until all Scarecrows are cleared (step 6).
- The field, so you can answer questions:

| Place | Columns, rows | What it is |
|---|---|---|
| South gate and lane | columns 13–15, rows 21–25 | Entry and return. A carved jack-o'-lantern glows outside the west post. |
| Central clearing | columns 8–22, rows 6–20 | Packed dirt. Nine painted scarecrows stand here. Open ground. |
| West shed | columns 1–6, rows 9–16 | Plank walls. Block movement and sight. The floor is drawn, but the room setup hides it from the players until the hidden door is open. |
| Shed porch | columns 7–8, rows 12–15 | Plank deck with a low rail on its north and south edges. |
| Corn | all round the clearing | Dense standing corn. Blocks movement and sight. No extra terrain penalty. |
| South-west broken fence | columns 9–11, rows 19–20 | A fallen fence panel. Low: heroes see over it and go round it. |
| North-east broken fence | columns 19–23, rows 5–8 | A collapsed fence and a heap of fallen planks. Low: heroes see over it and go round it. |
| North gap | columns 13–15, rows 2–5 | A dirt lane up to a closed fence gate (rows 1–2). Unlocked, and nothing lies beyond it. It stays closed unless you choose to open it. |

- Players may: look around, ask about the figures, walk into the clearing, or head for a lantern. Do not start combat until a hero or a Scarecrow acts.
- Resolve: the painted scarecrows are decoys. Only rolled Scarecrows get tokens. Place them in the clearing in line with the painted figures; good squares are column 14, row 13; column 13, row 10; column 18, row 13; column 16, row 18. At least one must be reachable.
- The corn is thick on every side. In the middle of the west side the shed takes its place.

#### 3. Exploration: the Lantern Trail and the shed

- Do: tell the players there are safe paths through the field and that old lanterns hang along them.
- **The Lantern Trail.** Three unlit lanterns are drawn on the map: place a token at each square.
  - Porch lantern: column 9, row 11, on its post at the corner of the shed porch.
  - South-west lantern: column 12, row 20, at the fallen fence panel.
  - North-east lantern: column 20, row 7, at the collapsed fence, beside the fallen plank heap.
- Players may: look for a lantern. Medium Survival or Investigation locates one (Investigation uses Intelligence). On a failure it is not located.
- Players may: light or uncover a located lantern. This takes one action each.
- Resolve: a lit lantern reveals living Scarecrows within 15 ft. (3 squares) and suppresses Terrifying Glare against heroes beside it. Ordinary light works. No fire spreads unless the Burning field twist applies.
- The Lantern Trail is a choice. The heroes may use it to reveal threats or fight directly.
- **Hidden door.** The shed has one secret door, on its east wall where the porch meets it: the line between column 6 and column 7, rows 13–14. Players see plain plank wall.
  - The riddle: cut into the porch rail at column 8, row 12: *"Only in darkness can you see the path."* A hero who studies the porch finds it; use the easy DC if a check is needed.
  - The answer: when the heroes put out the lights near the door (the porch lantern, if it is lit) and cover or douse their own, a pale doorway glows on the shed wall. Reveal the secret door. It can be opened while it glows.
  - Light again: if any light returns before the door is opened, the doorway fades and the wall is plain once more. A door that has been opened stays an ordinary door. It is not locked.
  - Fair play: darkness alone never starts combat or deals damage. If the table is stuck, give one gentle nudge: a cloud crosses the moon and a faint line shows on the shed wall behind the porch.
  - Inside: a bare plank room with straw sacks in the south-east corner (columns 5–6, rows 15–16; DM: they matter, step 6; do not single them out).

#### 4. Trap

A first visit has no trap. The only trap is the Harvest Tripline, on repeat visits: see step 8. The Burning field hazard exists only when that twist is rolled: see the encounter setup.

#### 5. Combat

- Do: roll initiative when a hero attacks or a Scarecrow moves or attacks.
- Fight: D4 [[Scarecrow]] per committed group; sum matching destinations, full individual HP, no automatic minions. Use unlocked profile abilities only; special actions replace the Attack action.
- Scarecrow moves: stand still among the decoys until a hero walks past, then strike. Keep to the unlit middle (columns 13–18, rows 11–15), which is more than 3 squares from every lantern. Fall back behind the north-east broken fence.
- Players may: stand beside a lit lantern to shut off Terrifying Glare, use the low fences as barriers, or count the figures and watch for one that moved.
- Cover: corn and fences are obstacles and give cover when they obstruct an attack. Painted scarecrows are scenery, not extra combatants.
- Twists: apply the rolled twist from the encounter setup.
  - Corn maze: start the heroes on connected squares in the gate lane, columns 13–14, rows 21–23, within 15 ft. of each other.
  - Harvest moon: put each rolled Scarecrow right beside a painted figure.
  - Burning field: mark three connected crop squares at the east crop edge, away from the gate: column 22, rows 9, 10 and 11.

#### 6. Defeat and Essence of Fear

The Essence is trapped in the straw sacks in the hidden shed, columns 5–6, rows 15–16, behind the darkness door (step 3). Inside one sack is a black button sewn to a bundle of whispering straw.

- **Release:** once a hero reaches the shed, they cut the whispering sack open with one action. No check.
- Heroes can do this at any time during the visit, before, during or after the fight.
- Nobody leaves until all the Scarecrows are cleared: a hero who goes out through a gate earlier is returned to the nearest open square just inside it (columns 13–15, row 24 for the south gate; columns 13–15, row 3 for the north gap). The DM can lift the seal.
- **Won when:** Every rolled monster and active hostile summon is defeated, destroyed, permanently banished or otherwise removed according to its profile, with all applicable return abilities resolved. Temporary control, tactical retreat and releasing the Essence do not count as victory. From L19, Straw Rebirth must be resolved unless fire damage prevented it. If you lift the seal and the group leaves before that, the group has failed: no Essence, no candy roll and no short rest.

Award one Essence of Fear per successful committed group roll. Resolve containment at reunion (see [[Essence]]).

#### 7. Clue and return

- Clue: an appropriate prop may deliver the next ordered clue only upon a new highest unique bottled milestone. No premature guest identities or storyline revelations. When earned, the clue is at the shed: put it on the porch, columns 7–8, rows 13–14, so no check and no hidden door stands in the way.
- Exit: the lantern-lit field gate opens to the hall. This is the south gate, columns 13–15, row 25; the jack-o'-lantern beside it is drawn at column 11, row 26. It stays sealed until every Scarecrow falls (step 6).
- Do: return to [[00 Start]] and follow [[Dungeon Master's Guide]] for reunion, rewards and the clock.

#### 8. Repeat and simultaneous rolls

- **Repeat visit:** roll fresh D4 quantities. A repeated twist effect advances to the next distinct effect, wrapping. Familiar trap checks have advantage. Monsters remember the heroes and props rearrange; no extra attacks or automatic elite minions.
- **Repeat-only hard trap — Harvest Tripline:** add one telegraphed hard trap at the south-west broken fence, columns 10–12, row 19. Dexterity save, DC 14 + floor(L/2). Failure: H d10 slashing damage and prone. Success: half damage. Once.
- **Matching split rolls:** sum the D4 quantities. Each group rolls its own twist; identical effects apply once. Corn maze does not forcibly split groups.
- Follow [[Dungeon Master's Guide]] for death, reunion and clock.

### Expanded gameplay guidance

#### Arrival and earned hints

> The Devil's Die settles on sixteen. The carved Scarecrow's head tilts. Dry straw rustles beyond the doorway although there is no wind. Alistair remarks, “Fear has a remarkable way of convincing us that ordinary things are extraordinary, honored guests. Of course, occasionally it is correct.”

Within the existing trust-dependent hint allowance: “Count the figures before you look away” (decoys); “A little light can make a considerable difference” (lanterns); “Even fear has something it fears” (fire vulnerability); “Darkness sometimes reveals what light conceals” (shed); or “Stand together when you cannot trust your surroundings” (control abilities). No extra hints.

> *Optional expanded arrival:* Golden corn surrounds a broad clearing beneath an enormous orange harvest moon. Nine masked scarecrows stand motionless among fallen leaves. Three old lanterns remain unlit. A crow cries from the northern fence. Everything falls silent. One straw figure seems to be looking directly at you.

Use the original softer narration if appropriate. Do not start combat during narration; roll initiative when a hero attacks or a living Scarecrow moves or attacks.

#### Masked figures and optional investigations

Use descriptive names for the nine printed figures: Pumpkin (northwest), Owl (north-central), Skull (upper-middle), Devil (east-middle), Jester (west-middle), Witch (lower-middle), Pale Mask (east), Jack-o'-lantern (south-central), Black Cat (southeast). These labels describe scenery, not stat blocks. Privately record rolled creatures' positions relative to decoys; only rolled creatures receive combat tokens. Printed figures and fence crows remain inert scenery. Attacking or investigating them never creates an additional enemy.

Easy DC = 10 + floor(L/4); medium = 12 + floor(L/3); hard = 14 + floor(L/2). Describe obvious features freely. Failed optional checks give no additional information, not damage or hostility. Do not duplicate existing discovery checks.

| Feature | Optional check | Discovery |
|---|---|---|
| Motionless figure | Existing Investigation, scaled DC | Identify active Scarecrow. |
| Masks | Intelligence (Investigation), easy | Distinguish individual figures. |
| Corn edge | Wisdom (Survival), easy | Accessible clearing routes. |
| Lantern | Existing medium Survival or Investigation | Locate usable lantern. |
| Porch rail | Intelligence (Investigation), easy if needed | Darkness riddle. |
| Southwest fence | Wisdom (Perception), easy | Cover and movement obstacle. |
| Northeast planks | Intelligence (Investigation), easy | Accessible routes around debris. |
| Shed wall | Intelligence (Investigation), easy | Plain planks while illuminated. |
| North gate | Intelligence (Investigation), easy | Closed unlocked dead end. |
| Moon | Intelligence (Arcana), easy | Supernatural illumination. |
| Leaves | Wisdom (Survival), easy | Disturbed ground consistent with movement. |
| Straw sacks | Intelligence (Investigation), easy | Storage; whispering sack on examination. |
| Scarecrow | Intelligence (Arcana), medium | Applicable Construct traits and weaknesses. |

The southern lane is entry/return; central clearing is combat and observation; shed porch holds lantern, riddle and clue; shed contains Essence; southwest fence holds lantern and repeat trap; northeast fence holds lantern and cover; east crop edge is the twist hazard. North gate has no further destination. Dense corn blocks movement and sight; low fences and broken gate leaf block movement but not sight, with applicable cover. No new tunnels, additional rooms, crow attacks or extra terrain penalties.

#### Lantern Trail

| Narrative lantern name | Existing square |
|---|---|
| Vigilance | Porch C9 R11 |
| Courage | Southwest C12 R20 |
| Resolve | Northeast C20 R7 |

All three have identical mechanics. Use existing medium Survival or Intelligence (Investigation) to locate each; then reach it and spend one action lighting or uncovering it. Track located and lit states separately. A lit puzzle lantern reveals living Scarecrows within 15 ft., respecting sight barriers; only heroes adjacent to it receive protection against Terrifying Glare (L7+). No damage, universal fear immunity or protection throughout the full revelation radius. Ordinary lighting works; illumination is not fire damage.

> Golden light spreads across the clearing. One straw figure casts a strangely moving shadow.

False Appearance (L1) is broken by movement, attack, lantern revelation or successful Investigation (DC 11 + floor(L/2)). Once identified, a creature remains identified when leaving light or standing still in view; legitimate hiding may conceal its position again. Harvest Camouflage (L6) grants advantage on Stealth in crops or among props, not automatic invisibility. Respect ordinary hiding requirements and accessible terrain.

#### Hidden shed: Only in darkness

The porch rail C8 R12 bears “Only in darkness can you see the path.” Reveal on examination, using easy check only if needed. The doorway is on the line between C6–7 R13–14. Treat its recessed position as locally dark when porch lantern and all other nearby light reaching it are extinguished, covered or blocked; ambient supernatural moonlight remains dim elsewhere. Darkvision emits no light. This preserves the existing solution rather than requiring heroes to extinguish the moon.

> A pale outline appears between the wooden planks.

Open while the outline is visible; light returning before opening conceals it again. Once open, it stays an ordinary unlocked door and the porch lantern may be relit. No mandatory extra check or key; independent discovery is valid. Darkness alone does not start combat or deal damage. Preserve the existing gentle cloud-over-moon hint if stuck. The porch clue remains accessible without opening the shed.

#### Roleplay

Scarecrows speak Common; use rare unsettling statements from rolled creatures, not extra speaking enemies.

| Hero action | Response |
|---|---|
| Greets field | “We have been waiting.” |
| Counts figures | “Count again.” |
| Examines mask | “Which face frightens you?” |
| Lights lantern | “You cannot light every shadow.” |
| Asks about shed | “Nothing grows there anymore.” |
| Uses fire | “Keep the flame away.” |
| Becomes frightened | “Now you understand.” |
| Discovers door | “Darkness sees what you cannot.” |
| Finds Essence | “Fear belongs to the harvest.” |
| Requests passage | “The field remembers everyone.” |

Optional medium Wisdom (Insight) recognizes intimidation and isolation; medium Charisma (Persuasion) encourages conversation; medium Deception or Performance supports misdirection. No surrender, free attacks, automatic immunity, additional reward or premature storyline revelation.

#### Combat and staging

Use [[Scarecrow]]: Medium Construct, HP = 12 + 9L, AC = 11 + floor(L/3), attack = 3 + H, DC = 11 + floor(L/2), claw = (1 + floor(L/4))d8 + H slashing, reach 5 ft., speed 30 ft., darkvision 60 ft. One attack L1–4, two L5–10, three L11–20; special actions replace Attack action. Shared Tricks after scaling, full individual HP. Fire vulnerability; charmed, frightened, poisoned and exhaustion condition immunity. No inherent poison damage immunity, radiant vulnerability or Turn Undead susceptibility. L10 Woven Body adds nonmagical bludgeoning/piercing/slashing resistance and paralysis immunity.

Use existing staging anchors C14 R13, C13 R10, C18 R13 and C16 R18, adjusting to distinct accessible squares near decoys as needed. Additional rolled creatures occupy legal squares, preserving arrival and objective routes. For exceptional crowding stage remaining rolled creatures as legal space opens, preserving quantity and full HP, no free turns or attacks and no victory while any remain to enter. Do not assign combat statistics to printed scenery.

Remain motionless until acting, contest the unlit central clearing, reposition against fire, pressure isolated active threats, use eligible fear effects and retreat behind low northeast fences. Contest shed access using ordinary legal actions. Do not automatically target unconscious heroes or move through solid boundaries.

- L2 Rustling Straw: bonus action once per encounter, move 10 ft. through legitimate accessible crop-cover positions or crop-edge squares without opportunity attacks; no passage through impassable corn perimeter, shed walls or other solid obstacles.
- L3 Frightful Gaze: action, visible enemy within 30 ft., scaled Wisdom save or frightened until end of next turn; success grants encounter immunity to this gaze. L5 Multiattack; L6 Harvest Camouflage as above.
- L7 Terrifying Glare: action recharge 5–6 (4–6 at L20), target within 30 ft., scaled Wisdom save or paralyzed until end of next turn; one active paralysis across encounter, success grants encounter immunity to this glare. Track separately from Frightful Gaze. Suppressed against heroes adjacent to lit puzzle lantern. Moving an already paralyzed hero beside lantern prevents new targeting but does not end existing paralysis. Use normal condition duration, companion protection, legitimate movement and applicable condition-removal magic.
- L9 Straw Snare: action, target within 10 ft., Dexterity save or restrained until end of next turn; affected target may spend action on scaled Strength check to escape. No additional damage, suffocation or creatures.
- L10 Woven Body; L11 Greater Multiattack; L13 Crow Swarm action once per encounter using the [[Lair Scaling#Summoned ally stats|shared summoned-ally stats]], one active across encounter, no recursion or Essence.
- L14 Harvest Moon (monster trait): once per turn first hit against frightened target adds H psychic damage. Verify target is frightened; no extra attack. Distinct from same-named environmental twist.
- L15 Field of Terror: action once per encounter, enemies within 15 ft. Wisdom save, H d8 psychic and frightened until end of next turn on failure, half/no fear on success; one activation across Scarecrows per round.
- L17 Legendary Resistance once/day, twice L20; L18 Silent Stalker once per round move half speed without opportunity attacks, no attack.
- L19 Straw Rebirth: once per creature per encounter on destruction not caused by fire damage, return with H HP in adjacent accessible unoccupied square. If no legal adjacent square exists, remains defeated. Retain identity and limited-ability counters; no extra Essence or refreshed resistance. Describe straw drawing together and mask rising. Resolve before confirming defeat.
- L20 Lord of the Harvest Field improves Legendary Resistance and Glare recharge only; shared control limits unchanged.

#### Existing D6 twists

**1–2, Corn Maze:** Heroes choose distinct connected starting squares C13–14 R21–23 within 15 ft. of each other. For larger groups expand to nearest connected accessible positions while preserving cohesion where physically possible. No overlapping tokens, involuntary separation, new maze or movement through dense corn.

**3–4, Harvest Moon (environmental twist):** Stage rolled Scarecrows immediately beside ordinary printed figures on legal squares. Reveal by movement, attack, lantern or successful scaled Investigation. Track independently from L14 damage trait; twist never unlocks that trait early. No additional creatures.

**5–6, Burning Field:** Mark C22 R9–11 at east crop edge, away from gate. First fire damage during active twist ignites one designated square (e.g. middle R10); describe rising smoke and flame. On initiative 20 spread to one adjacent marked square, maximum three burning squares. Entering or starting turn in a burning square triggers scaled Dexterity save (DC 11 + floor(L/2)), H d6 fire half on success, once per turn across hazard. Adjacent creature may spend action extinguishing one square. If all extinguished, hazard ends; initial trigger occurs only once. Ordinary lantern lighting is not fire damage. Keep hazard confined to marked crop edge; no opening paths through corn, spreading beyond region, shed destruction, blocked exit or campaign countdown. Apply ordinary damage defenses, including Scarecrow fire vulnerability. Outside active twist, no environmental spread.

Distinct twists coexist; identical effects apply once.

#### Essence and completion

> Inside the bare plank shed, one straw sack rustles. A faint whisper asks, “Are you afraid?”

Discover and open shed door using existing darkness puzzle. Reach sacks C5–6 R15–16 and spend one action cutting open whispering sack; no additional check.

> Among the straw lies a small black button sewn into a tightly bound bundle. The whispering ceases. This is the Essence of Fear.

Release before, during or after combat. Clear all rolled Scarecrows including eligible Straw Rebirth and applicable active summoned enemies for successful reward; releasing the Essence is not a separate condition (ruling, design review 2026-12-15). One Essence per successful committed group roll. At reunion preserve DC 15 Wisdom containment or voluntary absorption, immunity to the frightened condition and supernatural fear effects, and slightly rigid, lifeless features. Follow authoritative [[Essence]] rules; do not extend to all psychic damage, unrelated restraint or paralysis. Essence of Torment no longer grants frightened immunity: it gives advantage on saves against becoming frightened and necrotic resistance, so the two Essences no longer overlap.

> *On final defeat:* The last living Scarecrow collapses. Its mask falls among the leaves. The remaining straw figures stand perfectly still. The jack-o'-lantern by the south gate glows, revealing the familiar entrance hall.

Reveal only earned ordered clue at shed porch C7–8 R13–14 on new highest unique bottled milestone; no hidden-door requirement or additional check. Use reunion fallback if milestone confirmed after return. Both exterior gates remain supernaturally sealed until clear; south gate designated return.

> *Alistair on return:* “Fear is quite useful, honored guests. It warns us when something deserves our attention. The danger comes when we allow it to decide everything for us.”

Resolve Essence, candy, clues, advancement, resurrection and eligible rests in established reunion order; close shared expedition round once.

#### Repeat presentation

> The nine masked figures stand beneath the harvest moon again. Several movable objects have changed places. “Did you count us last time?”

Preserve fixed artwork, lantern positions, shed door, Essence and clue; rearrange eligible movable props and rolled creature tokens only, recording locations. Retain fresh quantities, familiar-trap advantage and distinct twist substitution.

**The Reaper's Harvest** is the thematic name for existing repeat-only Harvest Tripline, not an additional trap. Mark C10–12 R19 at southwest fallen fence. Telegraph taut line, moving straw and metallic glint. First hero entering an accessible armed square triggers hard Dexterity save (DC 14 + floor(L/2)), H d10 slashing and prone on failure, half/no prone on success. One activation across entire region, not per square. Ordinary detection, bypass and legitimate disarming allowed. Preserve safe routes and familiar-trap advantage.

### Map — tactical staging

**Encounter identity:** Expose living scarecrows among decoys and maintain a clear path.

North is the top of the map. Place props and monsters on reachable grid squares; solid terrain blocks movement, and cover applies when it obstructs an attack. Printed scenery is not an extra combatant. These staging notes use the existing scaling, traps, twists, repeat rules, clue milestones and Essence awards, not additional mandatory checks or damage.

| Visible feature | DM staging and interaction |
|---|---|
| South gate (columns 13–15, row 25) | Entry and return. The north gap (columns 13–15, row 2) is a closed, unlocked gate that stays shut unless you choose to open it. |
| Central clearing and printed scarecrows (columns 8–22, rows 6–20) | Decoys by default; only rolled Scarecrows receive tokens. |
| Dense corn on every side | Corn and fences are obstacles; no extra terrain penalty. |
| West shed porch (columns 7–8, rows 12–15) and south-west broken fence (columns 9–11, rows 19–20) | First lantern at column 9, row 11; second at column 12, row 20. |
| North-east broken fence (columns 19–23, rows 5–8) and east crop edge | Third lantern at column 20, row 7; mark up to three connected burning crop squares only with the active twist, away from the sole exit: column 22, rows 9, 10 and 11. |
| Shed east wall (between columns 6 and 7, rows 13–14) | Secret door; see step 3. The straw sacks inside the shed (columns 5–6, rows 15–16) hold the Essence (step 6). |

**Run at the table:** Use Lantern Trail to reveal threats or fight directly. Corn Maze does not forcibly split groups. Apply existing fire-spread cap and extinguishing rules. Repeat tripline at the south-west broken fence. Button Essence in the straw sacks in the hidden shed (columns 5–6, rows 15–16), released at any time; the clue, when earned, at the shed porch; south gate returns.

### Encounter setup

Each group rolls D6; identical twist effects apply once. Scaled save DC uses profile; medium DC 12 + floor(L/3), easy DC 10 + floor(L/4).

| D6 | Twist |
|---|---|
| 1–2 | Corn maze: designate accessible starting squares within 15 ft. of each other, with paths between; heroes choose positions, no involuntary party split. |
| 3–4 | Harvest moon: rolled Scarecrows start among ordinary props, revealed by movement, attack, lantern light or successful Investigation against scaled DC. |
| 5–6 | Burning field: first fire damage ignites one marked 5-ft crop square; at initiative 20 spreads to one adjacent marked square, maximum three burning squares. Enter/start there Dexterity save H d6 fire half once per turn; adjacent action extinguishes one square. |

Size: 26 x 26 squares
Essence: columns 5–6, rows 15–16, behind a hidden door
Windows: 0

### Tokens on this page

| Token | Represents | Layer | GM notes |
|---|---|---|---|
| Lantern | Porch lantern | objects | Column 9, row 11. Unlit at the start. |
| Lantern | South-west lantern | objects | Column 12, row 20. Unlit at the start. |
| Lantern | North-east lantern | objects | Column 20, row 7. Unlit at the start. |

---

## 17 Sinister Clown Tent

Canonical source: [[17 Sinister Clown Tent]].

**VTT checkpoint:** After the expedition rolls, move the committed group to this map and build once. Use the room-specific checks, monster card and initiative for the actions below. Track any counterplay manually or with the Story checklist. Confirm completion before returning the group to the hall.

**Monster:** [[Sinister Clown]] · **Essence:** Essence of Deception

![17 Sinister Clown Tent map](../Lairs/images/17%20Sinister%20Clown%20Tent%20map.jpg)

![[Sinister Clown.webp|320]] ![[Sinister Clown token.png|120]]

### Scene — DM runbook

D20 result 17. The map is 24 squares across and 24 rows down. Follow the numbered steps in order with the map in front of you. Squares are written as column and row: column 1 is the left edge, row 1 is the top, and north is the top. The floor in play is roughly columns 2–23, rows 4–22; striped canvas walls it in. Place props in accessible positions, not necessarily printed on map. L is locked average hero level, H = ceil(L/2).

> *Read aloud:* String lights and one swinging spotlight show a cracked floor, a huge clown face and a raised stage. Painted smiles stare from the canvas. A balloon animal bows, and a clown announces, 'For my next trick, I make your courage disappear!'
>
> *Turn it down:* A spotlight sweeps across an empty ring.

- **1. Before opening the door:** Finish the dice in the entrance hall before you show the map. Follow the round procedure in [[Dungeon Master's Guide]].
  - Roll D4 [[Sinister Clown]] per committed group; sum matching destinations, full individual HP, no automatic minions.
  - Each group rolls D6 on the twist table under Encounter setup; identical twist effects apply once.
  - Place these tokens before the players see the map. None of them is drawn on the map.
    - Stage control 1: column 20, row 10, at the base of the north-east stairs.
    - Stage control 2: column 5, row 14, beside the west wagon wheel.
    - Stage control 3: column 5, row 16, beside the south-west booth, next to the gap in its rail.
    - Balloon animal: column 12, row 14, on the edge of the blue stain in front of the heroes.
    - Mark gas, mirror or trapeze props only for the selected twist.
      - Laughing gas: two 5-ft gas squares near the central stain, at column 11, row 9 and column 14, row 12.
      - Funhouse mirrors: three illusion tokens beside one Clown. They are not extra Clowns.
      - Big top: two trapeze endpoints, at column 14, row 8 in the clearing and column 19, row 6 on the north-east platform.
- **2. Reveal the map:** Show the map and place the heroes just inside the south steps, columns 11–13, rows 20–21. Read the read-aloud text, or its "Turn it down" line.
  - The swinging spotlight is not drawn on the map. Describe its beam sweeping over the ring. The "raised stage" is the platform and stair in the north-east.
  - Point out what the heroes see:
    - South steps: stone steps at columns 11–13, rows 23–24. The doorway at the top of them (columns 11–13, row 23) is open.
    - North striped curtain: columns 10–15, rows 1–4, where the two big swags meet. The room setup has a closed, unlocked door there at columns 11–14, row 4.
    - Central ring: cracked floor at columns 8–17, rows 7–16. It is the dimmest part of the tent.
    - Blue clown-face stain: columns 8–16, rows 7–14, with a laughing face at columns 11–14, rows 9–13.
    - Giant cracked clown mask lying face-up: columns 5–8, rows 5–8. A low obstacle (DM: it matters, step 6; do not single it out).
    - North-east platform with side rails: columns 18–21, rows 5–7, with a stair at columns 18–19, rows 8–9. Heroes can climb the stair onto the platform.
    - North prop pile of trunks: columns 15–16, rows 4–6, beside some juggling pins. Tall enough to hide behind.
    - West side: a big drum (columns 3–4, rows 9–11), a spiral disc lying flat (columns 4–6, rows 11–13), a wagon wheel and two barrels (columns 2–5, rows 13–15).
    - A crate pile against the east wall: columns 21–23, rows 12–15.
    - The drum, the wheel, the barrels and the crates are low: they block movement, but heroes see and shoot over them.
    - South-west booth: columns 2–8, rows 17–21, behind a thin rail. Its only gap is at columns 5–6, on the line between rows 16 and 17.
    - South-east booth: columns 17–23, rows 17–21, with a rail on its north side and an open west side at rows 17–18.
    - A striped ball at column 8, row 15. A round floor grate: columns 10–11, rows 15–16. A carved jack-o'-lantern glows at column 15, row 19.
    - String lights on every side.
  - Booth partitions block movement and provide cover when obstructing attacks. A hero can see over the rails.
  - No door in the tent is physically locked. Both exterior openings remain supernaturally sealed against departure until all rolled Clowns are cleared (step 6).
  - Ask the heroes what they do. Do not start combat yet.
- **3. Exploration and roleplay:** Play the clown as a showman. The balloon animal bows at column 12, row 14. Let the heroes look around.
  - The oversized north-west mask (columns 5–8, rows 5–8) is not a stage control and does not join the fight, but it matters (step 6).
  - The stage controls are hidden among the props. Finding them is step 4.
  - Heroes may fight directly instead.
- **4. The Last Laugh (puzzle):** Locate three marked stage controls using medium Investigation or Performance. They are at column 20, row 10; column 5, row 14; and column 5, row 16.
  - A hero who searches near a control makes the check. Use Charisma for Performance. Success: the control is located. Failure: not located.
  - Each requires an action to switch off.
  - A hero may instead destroy each control (AC12 HP5+H).
  - Completing all stops environmental mirror and gas hazards, removes active illusory duplicates harmlessly, prevents further Mirror Act and disables False Finale. The independent L9 Laughing Gas action remains available.
- **5. Combat:** Roll initiative when the clown finishes his announcement or the heroes attack. Use unlocked profile abilities only; special actions replace Attack action.
  - Stage only rolled Clowns on reachable squares around the central blue stain. Use column 13, row 8; column 15, row 10; and column 11, row 11. A fourth can stand on the platform at column 20, row 6.
  - Apply the rolled twist as written in the table under Encounter setup.
    - Funhouse mirrors: one Clown begins with three illusory images. Illusion tokens are not extra Clowns. Stage controls disable images.
    - Laughing gas: at initiative 20 telegraph the two gas squares, column 11, row 9 and column 14, row 12. Controls vent gas.
    - Big top: the trapeze endpoints are column 14, row 8 and column 19, row 6. A swing does not cross walls.
- **6. Defeat and Essence of Deception:** The Essence is trapped in the giant clown mask lying face-up at columns 5–8, rows 5–8. Inside is a tiny cracked comedy mask.
  - Release: a hero next to the giant mask spends an action to make it laugh, with a medium Performance or Investigation check. On a success its mouth drops the small mask. On a failure it keeps its painted grin; they can try again.
  - Heroes can do this at any time during the visit, before, during or after the fight.
  - Nobody leaves until all the Clowns are cleared: a hero who goes through the north curtain or the south doorway earlier is returned to the nearest open square just inside it (columns 11–14, row 5 below the north curtain; columns 11–13, row 22 at the south steps). The DM can lift the seal.
  - **Won when:** Every rolled monster and active hostile summon is defeated, destroyed, permanently banished or otherwise removed according to its profile, with all applicable return abilities resolved. Temporary control, tactical retreat and releasing the Essence do not count as victory. From L19, False Finale must be resolved or disabled through the stage controls. If you lift the seal and the group leaves before that, the group has failed: no Essence, no candy roll and no short rest.
  - One Essence of Deception per successful committed group roll.
  - Resolve containment at reunion.
- **7. Clue and return:** An appropriate prop may deliver the next ordered clue only upon new highest unique bottled milestone. No premature guest identities or storyline revelations.
  - When a clue is earned, place it at a booth. Use the south-east booth, column 18, row 19.
  - **Exit:** striped canvas curtain opens to hall. It is the north curtain, columns 11–14, row 4, an unlocked door in the room setup. It stays sealed until every Clown falls (step 6).
  - Return to [[00 Start]] and follow [[Dungeon Master's Guide]] for reunion, rewards and clock.
- **8. Repeat and simultaneous rolls:** Use the Repeat visits section at the end of this note for a second visit.
  - Repeat visit: mark the Spring-loaded Spotlight by the south string lights at column 15, row 21. The spotlight is not drawn on the map: place a token.
  - Matching rolls: sum the D4 quantities; each group rolls its own twist and identical effects apply once. The south steps are the only entry, so the groups arrive together.

### Expanded gameplay guidance

#### Arrival and earned hints

> The Devil's Die settles on seventeen. The carved Clown's smile stretches wider. Applause and a carnival drum echo beyond the doorway. Alistair adjusts his coat. “Never trust a performer who refuses to explain how the audience was selected.”

Within the existing trust-dependent hint allowance: “Every performance has someone controlling the stage” (controls); “Not every performer you see is actually there” (images); “Laughter is not always a sign of happiness” (fear and gas); “Sometimes the best way to ruin a joke is to understand it” (mask); or “Every show must eventually come to an end” (False Finale, L19+). No extra hints.

> *Optional expanded arrival:* Golden string lights illuminate a cracked carnival floor. A giant smiling mask lies to one side and a blue laughing face marks the ring. Empty booths wait along the southern wall. A drum rolls. A clown bows. “Ladies and gentlemen! Welcome to the greatest show in the mansion! For tonight's performance, I shall require a few volunteers.”

Use the original turn-it-down narration when appropriate. The speaking Clown is one of the rolled creatures. Allow observation and conversation during the introduction; initiative begins when its announcement finishes or heroes attack.

#### Optional investigations and carnival locations

Easy DC = 10 + floor(L/4); medium = 12 + floor(L/3); hard = 14 + floor(L/2). Describe visible features freely. Failed optional checks give no additional information, not damage or automatic hostility. Existing control discovery and mask release checks are not duplicated.

| Feature | Optional check | Discovery |
|---|---|---|
| Blue face stain | Intelligence (Arcana), easy | Supernatural decoration. |
| Giant mask | Intelligence (Investigation), easy | Moving mouth mechanism, not Essence release. |
| Raised stage | Wisdom (Perception), easy | Stair access and defensive position. |
| Stage controls | Existing medium Investigation or Charisma (Performance) | Locate selected control. |
| Juggling trunks | Intelligence (Investigation), easy | Ordinary theatrical props. |
| Drum | Charisma (Performance), easy | Functional instrument. |
| Spiral disc | Intelligence (Investigation), easy | Decoration, not a portal. |
| Wagon wheel | Intelligence (Investigation), easy | Stage equipment. |
| Balloon animal | Intelligence (Arcana), easy | Inert prop unless animated. |
| Floor grate | Intelligence (Investigation), easy | Ordinary grate, no accessible tunnel. |
| Southwest booth | Intelligence (Investigation), easy | Carnival supplies and nearby control. |
| Southeast booth | Intelligence (Investigation), easy | Ordinary booth; no premature clue. |
| String lights | Intelligence (Arcana), easy | Existing illumination. |
| Clown | Wisdom (Insight), medium | Manipulative performance. |

Name southwest booth Backstage Workshop and southeast booth Prize Booth for narration only. Preserve their rail gaps, low obstacle cover, central ring, tall north trunks, accessible northeast stairs/platform and ordinary perimeter lights. The floor stain, giant mask, spiral disc, striped ball and grate are scenery except stated interactions. No additional candy games, gambling, secret exits or automatic enemies. Balloon animal, spotlight, controls, mirrors and trapeze are placed or narrated props, not permanent artwork.

#### The Last Laugh

| Control | Narrative label | Existing location |
|---|---|---|
| 1 | Illusion Control | C20 R10, stage base |
| 2 | Effects Control | C5 R14, wagon wheel |
| 3 | Finale Control | C5 R16, southwest booth |

Place controls on reachable squares beside the stated features; if an anchor overlaps solid furniture, use its nearest accessible approach and record before reveal. Locate each using existing medium Investigation or Charisma (Performance); failure leaves hidden. Once located, spend one action switching it off or destroy it using AC 12, HP 5 + H. Track hidden, found, off and destroyed separately. All three must be off/destroyed; labels do not grant partial suppression. No repair or reset during encounter.

> The final stage control goes dark. Illusory performers flicker and disappear. Machinery winds down. “Who told you that you could touch the equipment?”

All three completed cancel active environmental mirrors and gas, remove Mirror Act images harmlessly, prevent new Mirror Act and disable L19 False Finale. Independent L9 Laughing Gas, Deadly Balloon, Grand Finale, ordinary illumination and Big Top remain available when otherwise applicable. No shatter damage from dismissed images. Puzzle is optional and does not gate Essence release or clue delivery.

#### Performance and dialogue

Act I: welcome and introduce show. Act II: invite a joke, imitation, trick or volunteer. Act III: reveal audience is part of the show. Act IV: finish announcement and use existing initiative trigger. Keep brief; players may refuse, investigate or interrupt by attacking. No compulsory participation, free turns or mechanical reward for performing.

Clowns speak Common and Infernal.

| Hero action | Response |
|---|---|
| Greets Clown | “Finally! An audience that still has a pulse!” |
| Asks about show | “A little laughter, a little terror, something for everyone!” |
| Volunteers | “Excellent! Such confidence!” |
| Tells joke | “Not bad. Perhaps you should be wearing the costume.” |
| Examines control | “No peeking backstage!” |
| Disables control | “That wasn't part of the act!” |
| Destroys image | “Oh dear! You've spoiled the illusion!” |
| Uses radiant magic | “Who turned on the house lights?” |
| Approaches mask | “That face belongs to me!” |
| Requests passage | “Nobody leaves before the finale!” |

Optional medium Insight recognizes manipulation; Persuasion encourages discussion; Performance supports theatrical interaction. No surrender, automatic attack advantage, extra rewards or premature storyline revelation.

#### Combat and staging

Use [[Sinister Clown]]: existing Medium Humanoid (Fiend) classification, HP = 10 + 8L, AC = 13 + floor(L/3), attack = 3 + H, DC = 11 + floor(L/2), damage = (1 + floor(L/4))d6 + H. Speed 30 ft., darkvision 60 ft. One attack L1–4, two L5–10, three L11–20; special actions replace Attack action. Shared Tricks after scaling, full individual HP. Radiant vulnerability, charmed/frightened immunity; psychic resistance L5, necrotic resistance L10. No inherent poison immunity or other unlisted defenses.

Stage existing rolled creatures at C13 R8, C15 R10, C11 R11 and C20 R6. Additional rolled Clowns occupy distinct accessible ring/stage positions. Expand south arrivals C11–13 R20–21 into nearby accessible squares as needed, avoiding overlap and keeping objective paths. If exceptionally crowded, stage remaining rolled creatures as legal space opens, full quantity and HP, no free attacks or turns; no victory while any remain to enter. No extra enemies from scenery or images.

Use ranged attacks against distant threats, contest controls through legal actions, use eligible area abilities against clusters, reposition behind cover against radiant attacks. Stage C18–21 R5–7 is reached by stairs C18–19 R8–9. Rails and low furniture block movement, not sight; cover only when obstructing attack. Tall trunks block sight. Elevation does not automatically grant attack advantage. Respect normal movement, sight and hiding requirements.

- L1 Slash 5-ft melee slashing; Deadly Balloon 30-ft ranged single-target necrotic, no additional explosion or area damage.
- L2 Twisted Reflexes bonus action Disengage OR Hide; moving behind cover does not automatically hide.
- L3 Evil Laughter: action, enemies hearing it within 15 ft., scaled Wisdom save or frightened until end of next turn; success grants encounter immunity, one activation across Clowns per round.
- L5 Multiattack and psychic resistance; L6 Chaotic Trickster advantage on first attack each turn against target frightened or charmed by that Clown. Track source; unrelated fear does not qualify, no extra damage/attack.
- L7 Mirror Act action once per encounter, three duplicates as 2014 Mirror Image for one minute; see below.
- L9 Laughing Gas action recharge 5–6 (4–6 at L20), enemies within 15 ft. Constitution save, H d6 psychic and poisoned until end of next turn on failure, half/no poison success; one activation across Clowns per round. Independent of environmental gas; track durations without stacking condition penalties. No incapacitation or suffocation.
- L10 necrotic resistance; L11 Greater Multiattack.
- L13 Balloon Menagerie action once per encounter, the [[Lair Scaling#Summoned ally stats|shared summoned-ally stats]], one active across encounter. Prefer accessible existing balloon prop C12 R14 as representation. Ordinary prop otherwise inert; no recursion or Essence.
- L14 Wrong Punchline reaction once per encounter when hit, before damage force reroll and retain lower result per profile, no stacking or retroactive damage reversal.
- L15 Grand Finale action once per encounter, enemies within 15 ft. Dexterity save, 2H d10 thunder and prone on failure, half/no prone success. One activation across Clowns per round. Narrate thunderous confetti burst; instantaneous, no delayed damage, debris hazard or structural collapse.
- L17 Legendary Resistance once/day, twice L20; L18 Curtain Call once per round move up to half speed without opportunity attacks, no extra attack.
- L19 False Finale once per encounter at 0 HP if controls unsolved, burst into confetti and return with H HP in accessible unoccupied square within 15 ft. If no legal square exists, remains defeated. Retain identity and used ability counters, no additional reward or refreshed resistance. No damage-type bypass specified; resolve before declaring victory.
- L20 Ringmaster of Deception modifies gas recharge and Legendary Resistance only.

#### Mirror adjudication

Both environmental Funhouse Mirrors and Mirror Act use 2014 Mirror Image. When an eligible attack targets protected Clown, roll D20: three duplicates redirect on 6+, two on 8+, one on 11+. Duplicate AC = 10 + Clown Dexterity modifier; hit destroys one duplicate, miss leaves it. Apply ordinary Mirror Image limitations for creatures unable to see or unaffected by illusion. Images do not occupy independent combat squares, have turns, HP or independently selectable targets. Visual tokens are trackers only. No more than three simultaneous images per Clown; Mirror Act may be used after environmental images are gone if unsolved controls and use remains. Track environmental versus ability-generated images separately. Mirror Act lasts one minute and never causes shatter damage.

#### Existing D6 twists

**1–2, Funhouse Mirrors:** One rolled Clown starts with three environmental duplicates. When an attack destroys one, resolve adjacent creatures around protected Clown's occupied square making scaled Dexterity save (DC 11 + floor(L/2)), H d4 piercing half on success. Dismissal by controls is harmless. No extra creatures or damage from ordinary Mirror Act images.

**3–4, Laughing Gas:** First initiative 20 telegraph C11 R9 and C14 R12, two 5-ft squares; next initiative 20 activate them. Thereafter creatures entering or starting there make scaled Constitution save (DC 11 + floor(L/2)) or poisoned until end of next turn, one save per turn across hazard. No damage, incapacitation, expanding clouds or suffocation. All controls completed cancel pending and active gas squares, prevent future exposure; already inflicted conditions retain stated duration. Independent L9 action remains available.

**5–6, Big Top:** Mark C14 R8 and C19 R6 as trapeze endpoints. Any eligible creature at endpoint can spend sufficient remaining movement to swing up to 30 ft. along accessible route to other legal endpoint; easy Dexterity (Acrobatics) check, failure lands prone at nearest safe accessible square. No crossing walls, occupied landing, free movement, extra attack, automatic opportunity-attack immunity or additional fall damage. Exists only with twist; controls do not disable it.

Distinct twists coexist, identical effects apply once. Environmental twists do not unlock level-gated abilities.

#### Essence and completion

> The oversized mask's painted smile twitches. A faint voice whispers, “Make me laugh.”

Beside giant mask C5–8 R5–8, spend existing action and medium Performance or Investigation check. Allow joke, imitation, dance or investigation of mouth mechanism; player need not personally perform a funny joke. Failure leaves grin unchanged, retry permitted. No additional puzzle, mandatory joke or control completion.

> The mask bursts into laughter. Its mouth drops a tiny cracked comedy mask. This is the Essence of Deception.

Release before, during or after combat; all rolled Clowns including eligible False Finale and applicable active summoned enemies cleared for successful reward; releasing the Essence is not a separate condition (ruling, design review 2026-12-15). One Essence per successful committed group roll. At reunion preserve DC 15 Wisdom containment or voluntary absorption, Deception proficiency if not already proficient, unnervingly wide smile. No expertise, doubled proficiency or automatic check success. Flag lack of added benefit for already proficient heroes for campaign-wide audit; preserve authoritative [[Essence]].

> *On final defeat:* The last Clown attempts a bow. “You've been... a wonderful audience...” Confetti drifts across the silent ring. The north curtain parts, revealing the familiar entrance hall.

Reveal next earned ordered clue at southeast Prize Booth C18 R19 only on new highest unique bottled milestone, no additional check or stage puzzle. Use reunion fallback if milestone confirmed after return. Both exterior openings sealed until clear; north curtain designated return.

> *Alistair on return:* “Deception is a remarkable art, honored guests. The greatest performers can convince an audience to believe almost anything. The difficulty is remembering which parts of the performance were true.”

Resolve Essence, candy, clues, advancement, resurrection and eligible rests in established reunion order; close shared expedition round once.

#### Repeat presentation

> Carnival lights flicker. Several props have changed places. “Returning guests! Wonderful! We've prepared an entirely new ending.”

Rearrange eligible movable props and rolled tokens only, record locations, preserve fixed artwork, controls, giant mask and clue. Retain fresh quantities, familiar-trap advantage and distinct twist substitution.

**The Fatal Spotlight** is the thematic name for existing repeat-only Spring-loaded Spotlight, not a second trap. Mark C15 R21; telegraph turning lens, brief flash and mechanical click. First hero entering armed square triggers hard Dexterity save (DC 14 + floor(L/2)), H d10 radiant and blinded until end of next turn on failure, half/no blindness success. One activation per visit. Ordinary detection, bypass and legitimate disarming permitted. Separate from decorative spotlight and ordinary illumination; stage controls do not disarm this independent trap.

### Map — tactical staging

**Encounter identity:** Disable stage controls to defeat the performance's tricks.

North is the top of the map. Place props and monsters on reachable grid squares; solid terrain blocks movement, and cover applies when it obstructs an attack. Printed scenery is not an extra combatant. These staging notes use the existing scaling, traps, twists, repeat rules, clue milestones and Essence awards, not additional mandatory checks or damage.

| Visible feature | DM staging and interaction |
|---|---|
| South steps (columns 11–13, rows 23–24) and north striped curtain (columns 11–14, row 4) | Enter by the south steps; the striped curtain at the north is the way back to the hall. |
| Central blue clown-face stain (columns 8–16, rows 7–14) and northwest oversized mask (columns 5–8, rows 5–8) | Stage rolled Clowns near center (column 13, row 8; column 15, row 10; column 11, row 11); the mask holds the Essence (step 6). |
| Northeast stairs/platform (columns 18–19, rows 8–9 and columns 18–21, rows 5–7) | First stage-control token at reachable stair base, column 20, row 10. |
| West wheel (columns 2–5, rows 13–15) and southwest booth (columns 2–8, rows 17–21) | Second and third controls beside reachable features, at column 5, row 14 and column 5, row 16. |
| Southeast booth (columns 17–23, rows 17–21) and string lights | Mark gas/mirror/trapeze props only for selected twist; partitions block movement. |

**Run at the table:** Players may disable/destroy controls or fight. Gas markers go near central stain (column 11, row 9 and column 14, row 12); illusion tokens are not extra Clowns. For Big Top choose two reachable swing endpoints in clearing/platform without crossing walls (column 14, row 8 and column 19, row 6). Repeat spotlight by string lights (column 15, row 21). Tiny comedy-mask Essence in the giant clown mask (columns 5–8, rows 5–8), released at any time; the clue, when earned, at a booth (column 18, row 19).

Heights: the north-east stage platform (columns 18–21, rows 5–7) is 5 ft up, reached by its stairs (columns 18–19, rows 8–9). The prop trunk by the north curtain is 4 ft high: a Medium creature can see over it.

### Encounter setup

Each group rolls D6; identical twist effects apply once. Scaled save DC uses profile; medium DC 12 + floor(L/3), easy DC 10 + floor(L/4).

| D6 | Twist |
|---|---|
| 1–2 | Funhouse mirrors: one Clown begins with three illusory images, using 2014 Mirror Image targeting and duplicate AC; destroyed image showers adjacent creatures (Dexterity save H d4 piercing half). Stage controls disable images. |
| 3–4 | Laughing gas: telegraph two 5-ft gas squares at initiative 20; creatures entering or starting there Constitution save or poisoned until end of next turn; one save per turn, no incapacitation. Controls vent gas. |
| 5–6 | Big top: a creature at trapeze can spend movement to swing up to 30 ft. between accessible points, easy Acrobatics check or lands prone at nearest safe square. |

Size: 24 x 24 squares
Essence: columns 5–8, rows 5–8
Windows: 0

### Repeat visits

Roll fresh D4 quantities. Repeated twist effect advances to next distinct effect, wrapping. Familiar trap checks have advantage; add one telegraphed hard trap: Spring-loaded Spotlight: Dexterity save, radiant damage; failed save also blinds until end of next turn. DC 14 + floor(L/2), H d10 damage, half on success; once. Mark it at column 15, row 21, by the south string lights. Monsters remember heroes, props rearrange; no extra attacks or automatic elite minions. Follow [[Dungeon Master's Guide]] for death, reunion and clock.

---

## 18 Black Cat Library

Canonical source: [[18 Black Cat Library]].

**VTT checkpoint:** After the expedition rolls, move the committed group to this map and build once. Use the room-specific checks, monster card and initiative for the actions below. Track any counterplay manually or with the Story checklist. Confirm completion before returning the group to the hall.

**Monster:** [[Black Cat]] · **Essence:** Essence of Mischief

![18 Black Cat Library map](../Lairs/images/18%20Black%20Cat%20Library%20map.jpg)

![[Black Cat.webp|320]] ![[Black Cat token.png|120]]

### Scene — DM runbook

D20 result 18. The map is 26 squares across and 26 rows down. Follow the numbered steps in order with the map in front of you. Squares are written as column and row: column 1 is the left edge, row 1 is the top, and north is the top. The floor in play is columns 3–24, rows 6–23; wall bookcases and stone surround it. Place props in accessible positions, not necessarily printed on map. L is locked average hero level, H = ceil(L/2).

> *Read aloud:* Books turn their own pages beneath a crooked ladder. A black cat crosses your path, then another reflection crosses in the opposite direction. A book falls open to a page titled 'Nine Lives.'
>
> *Turn it down:* Books turn their own pages as a cat watches.

- **1. Before opening the door:** Finish the dice in the entrance hall before you show the map. Follow the round procedure in [[Dungeon Master's Guide]].
  - Roll D4 [[Black Cat]] per committed group; sum matching destinations, full individual HP, no automatic minions.
  - Each group rolls D6 on the twist table under Encounter setup; identical twist effects apply once.
  - Place these tokens before the players see the map. None of them is drawn on the map.
    - Horseshoe: column 6, row 8, on the north-west reading desk.
    - Silver bell: column 11, row 8, on the middle-left northern desk.
    - Unbroken mirror: column 21, row 8, on the north-east desk.
    - Marked reading desk for the three props: the east middle-row desk; mark it at column 19, row 14.
    - Toppling shelves twist only: one 10-ft square near a shelf end, one marker at a time. Good squares: columns 10–11, rows 18–19; columns 16–17, rows 18–19; columns 19–20, rows 17–18.
- **2. Reveal the map:** Show the map and place the heroes on the clear floor just inside the south stairs, columns 12–14, rows 21–22. Read the read-aloud text, or its "Turn it down" line.
  - The book titled 'Nine Lives' is not drawn as such. Use the fallen open book painted beside the heroes at column 16, row 21.
  - The crooked ladder is drawn: two ladders lean on the north-east bookcase at columns 21–24, rows 3–6.
  - Four cat-shaped shadows are painted on the floor. Say clearly that these are only shadows. Only the cat tokens you place are real.
  - Point out what the heroes see:
    - South stairs: columns 13–14, rows 25–26, dropping off the bottom edge. The doorway at their top (columns 12–15, row 24) is open.
    - North luminous arch: columns 12–15, rows 1–5, with the moon behind it. It is barred. Light and sight pass through; creatures do not. It is the one strong light in the room and throws long beams down the floor. Candles on the six desks and a jack-o'-lantern (column 11, row 20) give small pools of light.
    - Four northern reading desks, all on rows 8–9: columns 5–7, columns 9–12, columns 15–17 and columns 20–22. A chair stands at each.
    - Central long bookcase: columns 13–14, rows 10–18. It splits the middle of the room in two.
    - Middle-row desks: west at columns 7–10, rows 14–15 and east at columns 17–20, rows 14–15.
    - Four southern freestanding shelves, all on rows 18–23: columns 5–6, columns 8–9, columns 18–19 and columns 21–22. They make five lanes. The heroes stand in the widest, columns 10–17.
    - Three bookcases that stand out from the side walls: west at columns 3–5, rows 11–13 and columns 3–5, rows 15–17; east at columns 22–24, rows 13–15. They make dark hiding pockets. (DM: the west bookcase at columns 3–5, rows 11–13 matters, step 6; do not single it out.)
    - Wall bookcases on the north, west and east sides.
  - The bookcases block movement and provide cover where they obstruct attacks. Reading desks are obstacles; keep the surrounding aisles open.
  - The south doorway is physically unlocked but supernaturally sealed against departure until all Cats are cleared. The northern arch remains barred and is not an exit.
  - Ask the heroes what they do. Do not start combat yet.
- **3. Exploration and roleplay:** Describe pages turning and a cat watching from a shelf. Let the heroes look around.
  - Printed cat shadows are scenery and impose no penalty. No extra penalty for crossing them.
  - The reflection that crosses the other way is not drawn on the map. Describe it; it does nothing.
  - The page titled 'Nine Lives' (column 16, row 21) is a hint. It points to the puzzle in step 4.
- **4. Reverse the Omen (puzzle):** Find a horseshoe, silver bell and unbroken mirror using medium Investigation or Perception. They are at column 6, row 8; column 11, row 8; and column 21, row 8. Heroes may fight directly instead.
  - A hero who searches a desk makes the check. Use Wisdom for Perception. Success: the prop is found. Failure: not found.
  - Place them on marked reading desk (one action per object). The marked desk is the east middle-row desk, column 19, row 14.
  - Completion disables Nine Lives and bad-luck twist for encounter, including the additional return granted by the Nine lives twist.
  - Each item is a harmless prop, not an extra reward.
- **5. Combat:** Roll initiative when a real Cat pounces or the heroes attack. Use unlocked profile abilities only; special actions replace Attack action.
  - Stage only rolled Black Cats on clear aisle squares. Use column 11, row 12; column 17, row 12; column 8, row 7; and column 20, row 20.
  - Existing reroll/return limits apply.
  - Apply the rolled twist as written in the table under Encounter setup.
    - Bad luck: no ground effect. Ends when puzzle solved.
    - Toppling shelves: at initiative 20 mark one of the squares from step 1. At the next initiative 20 creatures in it make the save. One marker at a time; keep a bypass open.
    - Nine lives: choose one rolled Cat and start it furthest away, at column 4, row 6 in the north-west corner.
- **6. Defeat and Essence of Mischief:** The Essence is trapped in the west side bookcase at columns 3–5, rows 11–13. Inside is a tiny black paw print suspended in silver mist.
  - Release: a hero next to that bookcase spends an action and pulls the right book with a medium Investigation or Perception check. Use Wisdom for Perception. On a success the shelf swings open. On a failure the book will not move; they can try again.
  - Heroes can do this at any time during the visit, before, during or after the fight.
  - Nobody leaves until all the Cats are cleared: a hero who goes through the south doorway or the bookcase passage earlier is returned to the nearest open square just inside it (columns 13–14, row 24 at the south doorway; column 17, row 22 beside the bookcase passage). The DM can lift the seal.
  - **Won when:** Every rolled monster and active hostile summon is defeated, destroyed, permanently banished or otherwise removed according to its profile, with all applicable return abilities resolved. Temporary control, tactical retreat and releasing the Essence do not count as victory. Every Nine Lives return must be resolved or bypassed. If you lift the seal and the group leaves before that, the group has failed: no Essence, no candy roll and no short rest.
  - One Essence of Mischief per successful committed group roll.
  - Resolve containment at reunion.
- **7. Clue and return:** An appropriate prop may deliver the next ordered clue only upon new highest unique bottled milestone. No premature guest identities or storyline revelations.
  - When a clue is earned, place it on the west middle-row desk, column 9, row 14.
  - **Exit:** bookcase passage opens to hall. The passage is not drawn on the map: place a token at column 18, row 23, at the south end of the nearest shelf east of the south stairs. It stays sealed until every Cat falls (step 6).
  - Return to [[00 Start]] and follow [[Dungeon Master's Guide]] for reunion, rewards and clock.
- **8. Repeat and simultaneous rolls:** Use the Repeat visits section at the end of this note for a second visit.
  - Repeat visit: mark the Cursed Ladder at column 22, row 7, at the foot of the ladders painted on the north-east bookcase.
  - Matching rolls: sum the D4 quantities; each group rolls its own twist and identical effects apply once. The south stairs are the only entry, so the groups arrive together.

Heights: the south stairs (columns 13–14, rows 25–26) climb 5 ft to the doorway.

### Expanded gameplay guidance

#### Arrival and earned hints

> The Devil's Die settles on eighteen. The carved Black Cat's eyes glow violet. A silver bell rings beyond the doorway. Alistair glances down. “Superstition is generally harmless, honored guests. Unfortunately, this mansion has a habit of making superstition rather inconvenient.”

Within the existing trust-dependent hint allowance: “Three symbols of good fortune may undo one terrible omen” (puzzle); “Not every shadow belongs to something alive” (scenery); “There is a reason people speak of nine lives” (when returns apply); “Even the darkest shadow cannot hide everywhere” (Shadowstep); or “Some books conceal more than words” (Essence, when appropriate). No extra hints.

> *Optional expanded arrival:* Violet moonlight streams through a barred arch. Candles flicker on six reading desks. Four cat-shaped shadows stretch across the floor. A black cat watches from the darkness. A fallen book turns its own pages, opening to “Nine Lives.”

Use original softer narration when appropriate. Allow exploration and nonverbal interaction before a real Cat pounces or a hero attacks. Only rolled Cats act; painted shadows and the opposite-moving reflection remain harmless scenery.

#### Optional investigations and library locations

Easy DC = 10 + floor(L/4); medium = 12 + floor(L/3); hard = 14 + floor(L/2). Describe obvious features freely. Failed optional checks give no additional information, not damage, hostility or bad luck. Do not duplicate required prop or Essence checks.

| Feature | Optional check | Discovery |
|---|---|---|
| Fallen book C16 R21 | Investigation, easy if needed | Nine Lives hint; readable verse freely available. |
| Northwest desk | Existing medium Investigation or Wisdom (Perception) | Horseshoe. |
| Middle-left north desk | Existing medium Investigation or Wisdom (Perception) | Silver bell. |
| Middle-right north desk | History, easy | Ordinary superstition research. |
| Northeast desk | Existing medium Investigation or Wisdom (Perception) | Unbroken mirror. |
| East middle desk | Arcana, easy | Marked assembly location. |
| West middle desk | Investigation, easy | Ordinary reading material, no early clue. |
| Painted shadows | Arcana, easy | Harmless scenery. |
| Central shelf | Perception, easy | Sight barriers and alternate routes. |
| Side shelves | Investigation, easy | Possible recesses; no automatic Essence release. |
| Northeast ladders | Investigation, easy | Ordinary ladders or repeat warning. |
| Barred arch | Arcana, easy | Strong supernatural light. |
| Cat | Nature or Arcana, medium | Applicable profile traits and weaknesses. |

Four northern desks hold existing objects or ordinary research; east middle desk assembles omen; west middle desk holds earned clue. Central shelf divides sight and movement; four southern shelves form five lanes; projecting side shelves provide hiding pockets. Preserve solid bookcase geometry, low desk obstacles and applicable cover. North arch passes light and sight but not creatures. Northeast ladders permit legitimate climbing, not extra destinations. No new tunnels, loot tables or creatures. Essence compartment and return passage are separate.

#### Reverse the Omen

| Object | Narrative meaning | Existing location |
|---|---|---|
| Horseshoe | Fortune | C6 R8 |
| Silver bell | Protection | C11 R8 |
| Unbroken mirror | Restoration | C21 R8 |

The fallen Nine Lives book at C16 R21 contains this optional fictional verse:

> Fortune hangs above the door,  
> Silver rings to guard once more.  
> Let no broken image lie,  
> And even nine lives say goodbye.

Reveal freely to a hero able to read it; no mandatory roll or prerequisite if independently solved. Search each designated desk with existing medium Investigation or Wisdom (Perception). Failure leaves prop undiscovered; subsequent legitimate search permitted. Track hidden, recovered and placed. From accessible adjacent square spend one action per object placing it on east marked desk C19 R14, in any order. Harmless props, not individual buffs or rewards.

> The bell rings without being touched. Violet light crosses the mirror. The Cats recoil as their shadows briefly disappear.

All three placed suppress ordinary Nine Lives, additional twist return and environmental Bad Luck until encounter ends. Cross Your Path and L14 Bad Luck Aura remain independent. No partial benefit, automatic defeat or mandatory puzzle gate.

#### Illumination and nonverbal roleplay

Preserve configured dim ambient, north arch 30-ft bright/60-ft dim light and six desk candles plus jack-o'-lantern each 5-ft bright/10-ft dim. Apply actual sight barriers and table lighting conventions. Legitimate light-producing equipment and spells can restrict Shadowstep destinations; bright light is not damage or universal disadvantage and does not suppress Nine Lives.

The Cat understands Common but cannot speak. It tilts its head at greetings, cautiously approaches offered food, flicks its tail at Nine Lives, hisses at horseshoe, turns toward bell, watches mirror, seeks darker positions when illuminated, recoils at completed omen and scratches books near the Essence. Optional medium Animal Handling or Insight interprets behavior, not automatic taming of a Monstrosity. No speech, invented telepathy, surrender, free actions, rewards or premature storyline revelations.

#### Combat and staging

Use [[Black Cat]]: Small Monstrosity, HP = 6 + 6L, AC = 14 + floor(L/3), attack = 3 + H, DC = 10 + floor(L/2), Claw = (1 + floor(L/4))d6 + H slashing, reach 5 ft. Speed 40 ft., climb 30 ft., darkvision 120 ft., advantage on smell-based Perception. One attack L1–4, two L5–10, three L11–20; special actions replace Attack action. Full individual HP; shared Tricks after scaling. Fire vulnerability and charmed immunity at all levels; cold resistance L5, thunder immunity L9, lightning immunity L10. No other inherent damage or condition immunities; not Beast or Undead.

Use existing anchors C11 R12, C17 R12, C8 R7 and C20 R20. Nine Lives twist selection replaces one anchor with C4 R6. Additional rolled Cats occupy distinct accessible aisle squares; expand south arrivals C12–14 R21–22 as needed, preserving routes and no overlap. If exceptionally crowded, stage remaining rolled creatures as legal space opens, retaining full HP and quantities, no free attacks/turns and no victory while any remain to enter. No enemies from shadows or reflections.

Use separate aisles, pursue isolated active threats, contest assembly desk through legal actions, retreat from fire, exploit hiding and eligible Shadowstep. Climbing uses existing climb speed on legitimate surfaces, not passage through solid shelves or an invented overhead layer. Cover only when actually obstructing an attack. Do not automatically target unconscious heroes.

- L1 Claw and Keen Smell; Nimble Escape bonus action Disengage OR Hide, ordinary hiding requirements.
- L2 Cross Your Path reaction once per encounter before one visible enemy attack within 10 ft., impose disadvantage. No death saves or campaign dice.
- L3 Shadowstep bonus action recharge 5–6 (4–6 L20), teleport to visible unoccupied legal dim/dark square within 20 ft. No free attack; competes with Nimble Escape. Tall shelves may block destination sight.
- L5 Multiattack, cold resistance and first Nine Lives use. L6 Ghostly Swipe action, enemies within 5 ft. Dexterity save H d6 necrotic half on success, one activation across Cats per round.
- L7 Unlucky Footfall action, one enemy within 30 ft. Wisdom save or speed reduced 10 ft. and no reactions until end of next turn. Same-ability penalties do not stack; minimum speed zero. No cursed floor squares.
- L9 thunder immunity; L10 lightning immunity; L11 Greater Multiattack and second total Nine Lives use.
- L13 Shadow Kitten action once per encounter, the [[Lair Scaling#Summoned ally stats|shared summoned-ally stats]], one active across encounter, no Nine Lives, recursion or Essence.
- L14 Bad Luck Aura once per round across Cats, enemy starting within 10 ft. Wisdom save or disadvantage on next attack before end of turn. No death/campaign dice. Track separately from Cross Your Path and environmental reroll; ordinary nonstacking disadvantage.
- L15 third total Nine Lives use; L17 Legendary Resistance once/day (twice L20); L18 Midnight Leap once per round move half speed without opportunity attacks, no extra attack.
- L19 Stolen Fortune reaction once per encounter after enemy misses Cat, H temporary HP, normal nonstacking rules. No actual healing or theft of hero resources.
- L20 improves Shadowstep recharge and Legendary Resistance only; Nine Lives remains three plus possible twist.

#### Nine Lives adjudication

| Locked level | Base returns per Cat | Selected twist Cat |
|---|---|---|
| L1–4 | 0 | 1 |
| L5–10 | 1 | 2 |
| L11–14 | 2 | 3 |
| L15–20 | 3 | 4 |

At destruction, eligible Cat returns to 1 HP, not full HP. Track consumed returns individually; thresholds are total allowances, not cumulative additions. Fatal fire damage bypasses both base and twist returns, including L1–4. Completed omen disables all remaining returns. Returned Cat retains identity and consumed ability counters, no refreshed resistance or extra Essence. Resolve every eligible return before confirming victory.

#### Existing D6 twists

**1–2, Bad Luck:** Track first eligible successful attack per hero. DM may require one reroll before damage, retaining lower result; consume allowance even if still hits. Natural 20 excluded and does not consume allowance; death saves and campaign dice excluded. No repeated rerolls or additional disadvantage stacking. Completing omen cancels unused allowances only, not resolved damage. Independent L2 reaction and L14 aura remain.

**3–4, Toppling Shelves:** On initiative 20 telegraph one accessible 10-ft square near shelf end, suggested C10–11 R18–19, C16–17 R18–19 or C19–20 R17–18. Verify floor; adjust marker to nearby accessible 2-by-2 area if overlapping solid shelves, preserve bypass. Describe creaking shelf and sliding books. At next initiative 20 creatures occupying zone make scaled Dexterity save (DC 10 + floor(L/2)), H d6 bludgeoning and prone on failure, half/no prone success. One marker at a time; resolve then mark next if continuing. Momentary tilting and falling books, not permanent geometry changes, room collapse or blocked objectives. Omen does not suppress this hazard.

**5–6, Nine Lives:** Choose one rolled Cat and stage at C4 R6; add one return as table above, including single return at low levels. Fatal fire bypass and omen suppression apply. No extra creature.

Distinct twists coexist, identical effects apply once.

#### Essence and completion

> On closer examination, an old volume moves slightly. Its cover bears a tiny black paw impression. Scratching comes from behind the shelf.

Do not single out the west shelf before investigation. Beside C3–5 R11–13 spend existing action and medium Investigation or Wisdom (Perception) to pull correct book. Failure leaves book fixed, retry permitted.

> The shelf shifts, revealing a black paw print suspended in silver mist. It briefly vanishes and reappears. This is the Essence of Mischief.

The recess is a compartment, not an exit. Release before, during or after combat; all rolled Cats including eligible returns and applicable active summoned enemies cleared for successful reward; releasing the Essence is not a separate condition (ruling, design review 2026-12-15). One Essence per successful committed group roll. At reunion preserve DC 15 Wisdom containment or voluntary absorption, advantage on Sleight of Hand checks and subtle cat-like pupils. No automatic theft or advantage on all Dexterity checks/saves. Follow authoritative [[Essence]].

> *On final defeat:* The last Cat dissolves into violet mist. Four painted shadows remain motionless. The bell rings once. Near the southern stairs a bookcase slides aside, revealing the familiar hall.

Earned ordered clue at west middle desk C9 R14 only upon new highest unique bottled milestone, no additional check or omen requirement. Use reunion fallback if milestone confirmed after return. South doorway and separate return token C18 R23 remain supernaturally sealed until clear; north arch never an exit. Preserve original early-departure return positions and DM override.

> *Alistair on return:* “Luck is a rather unreliable companion, honored guests. One moment it guides your footsteps, and the next it leads you directly into trouble. Perhaps the wiser course is to learn when not to depend upon it.”

Resolve Essence, candy, clues, advancement, resurrection and eligible rests in established reunion order; close shared expedition round once.

#### Repeat presentation

> The violet moon shines again. Several books have changed places. A black cat crosses your path and looks back. Somewhere a bell rings.

Rearrange eligible movable props on accessible positions, record revised locations and retain search requirements. Preserve fixed artwork, assembly desk, Essence shelf, clue and return passage, fresh quantities, familiar-trap advantage and distinct twist substitution.

**The Thirteenth Step** is the thematic name of existing repeat-only Cursed Ladder, not another trap. Mark C22 R7; telegraph shifting ladder, creaking rungs and loose support. First hero entering armed square triggers hard Dexterity save (DC 14 + floor(L/2)), H d10 bludgeoning and prone on failure, half/no prone success. One activation per visit. Ordinary detection, bypass and legitimate disarming permitted. No permanent obstruction to mirror or other objectives.

### Map — tactical staging

**Encounter identity:** Reverse the omen while navigating bookcase lanes.

North is the top of the map. Place props and monsters on reachable grid squares; solid terrain blocks movement, and cover applies when it obstructs an attack. Printed scenery is not an extra combatant. These staging notes use the existing scaling, traps, twists, repeat rules, clue milestones and Essence awards, not additional mandatory checks or damage.

| Visible feature | DM staging and interaction |
|---|---|
| South stairs (columns 13–14, rows 24–26) and north luminous arch (columns 12–15, rows 1–5) | Enter by the south stairs. The north arch is barred. |
| Central long shelf (columns 13–14, rows 10–18) and southern freestanding shelves (columns 5–6, 8–9, 18–19 and 21–22, rows 18–23) | Solid obstacles and cover; mark reachable Toppling Shelves zone near shelf ends (columns 10–11, rows 18–19; columns 16–17, rows 18–19; or columns 19–20, rows 17–18). |
| Four northern reading desks (rows 8–9; columns 5–7, 9–12, 15–17 and 20–22) | Place horseshoe, bell and mirror props at northwest, middle-left and northeast desks: column 6, row 8; column 11, row 8; column 21, row 8. |
| Middle-row desks (west at columns 7–10, rows 14–15; east at columns 17–20, rows 14–15) | Clue location (west, column 9, row 14) and marked Reverse the Omen assembly desk (east, column 19, row 14). |
| Printed cat shadows and wall bookcases | Printed cat shadows are scenery; only rolled Cats act; place ladder prop for repeat trap at column 22, row 7. |
| Side bookcases (columns 3–5, rows 11–13; columns 3–5, rows 15–17; columns 22–24, rows 13–15) | Tall obstacles standing out from the west and east walls; they block movement and sight. The west bookcase at columns 3–5, rows 11–13 holds the Essence (step 6). |

**Run at the table:** Stage Cats on clear aisle squares. Heroes collect props or hunt around shelves. Existing reroll/return limits apply; no extra penalty for crossing printed cat shadows. Paw-print Essence in the west side bookcase (columns 3–5, rows 11–13), released at any time; return bookcase portal near south stairs (column 18, row 23).

### Encounter setup

Each group rolls D6; identical twist effects apply once. Scaled save DC uses profile; medium DC 12 + floor(L/3), easy DC 10 + floor(L/4).

| D6 | Twist |
|---|---|
| 1–2 | Bad luck: first successful attack roll by each hero may be rerolled once, keeping lower result, except natural 20, death saves and campaign dice. Ends when puzzle solved. |
| 3–4 | Toppling shelves: mark a 10-ft square on initiative 20; at next initiative 20 Dexterity save H d6 bludgeoning half, prone on failure. One marker at a time. |
| 5–6 | Nine lives: one chosen rolled Cat gains one additional Nine Lives use if unlocked; at L1–4 may instead return once at 1 HP. Puzzle disables this return too. |

Size: 26 x 26 squares
Essence: columns 3–5, rows 11–13
Windows: 1

### Repeat visits

Roll fresh D4 quantities. Repeated twist effect advances to next distinct effect, wrapping. Familiar trap checks have advantage; add one telegraphed hard trap: Cursed Ladder: Dexterity save, bludgeoning damage; prone on failure. DC 14 + floor(L/2), H d10 damage, half on success; once. Mark it at column 22, row 7, at the foot of the painted ladders. Monsters remember heroes, props rearrange; no extra attacks or automatic elite minions. Follow [[Dungeon Master's Guide]] for death, reunion and clock.

---

## 19 Pumpkin-Headed Monster Patch

Canonical source: [[19 Pumpkin-Headed Monster Patch]].

**VTT checkpoint:** After the expedition rolls, move the committed group to this map and build once. Use the room-specific checks, monster card and initiative for the actions below. Track any counterplay manually or with the Story checklist. Confirm completion before returning the group to the hall.

**Monster:** [[Pumpkin-Headed Monster]] · **Essence:** Essence of Harvest

![19 Pumpkin-Headed Monster Patch map](../Lairs/images/19%20Pumpkin-Headed%20Monster%20Patch%20map.jpg)

![[Pumpkin-Headed Monster.webp|320]] ![[Pumpkin-Headed Monster token.png|120]]

### Scene — DM runbook

**DM only.** D20 result 19 leads here; the map is 22 squares across and 22 rows down. Positions below are given as column, row: column 1 is the left edge, row 1 is the top. North is the top of the map. The room is a fenced pumpkin patch under a moon; the fence is the edge of the room. The ground inside is columns 3–20, rows 4–18. Pumpkins crowd the corners and sides; the clear floor is the middle, columns 7–15, rows 7–16. Place props in accessible positions; they are not necessarily printed on the map.

#### 1. Before opening the door (in the entrance hall)

- Lock L from the average hero level. H = ceil(L/2).
- Roll one D4 of [[Pumpkin-Headed Monster]] per committed group. Sum matching destinations. Each Monster has full individual HP. No automatic minions.
- Each group rolls a D6 on the twist table in Encounter setup. Identical twist effects apply once.
- Work out the medium DC: 12 + floor(L/3). The scaled save DC uses the profile.
- **Monsters:** not drawn on the map: place the rolled Monster tokens on open floor near the lanterns, at column 11, row 9; column 13, row 12; column 14, row 9; and column 8, row 12. The scarecrow (columns 8–11, rows 6–10) is scenery, not a Monster.
- **Three lantern roots:** drawn on the map as three glowing clumps of roots. Place a token for each. Six giant pumpkins glow on the map; only these three have roots:
  - North-west root at column 6, row 8, trailing from the north-west giant pumpkin (columns 3–4, rows 4–5).
  - North-east root at column 14, row 7, spreading from under the wooden stair platform that stands between it and the north-east giant pumpkin (columns 19–20, rows 4–5).
  - South-east root at column 17, row 12, beside the inner south-east giant pumpkin (columns 14–15, rows 12–14). The corner pumpkin at columns 19–21, rows 17–18 has no root.
- **Twist props:** see step 5.

#### 2. Reveal the map / Read aloud

Show the map. Put the heroes just inside the south plank threshold, on columns 10–12, rows 17–18. The threshold is the plank path through the gap in the south fence, columns 10–13, rows 19–21. It stands open. It is physically unlocked and does not lock behind them; both exterior openings remain supernaturally sealed against departure until all Monsters are cleared (step 6).

> *Read aloud:* Jack-o'-lanterns line a path through twisted vines. Each lantern smiles until you pass, then turns to watch. Something tall shifts among the tangled vines.
>
> *Turn it down:* Lanterns turn to follow the passing heroes.

The "path" is the plank lane that leads north from the threshold into the clear middle of the patch. Point out what the heroes see:

| Place | Columns, rows | What to say |
|---|---|---|
| South plank threshold | columns 10–13, rows 19–21 | The way in, between two stone gateposts. |
| Central floor | columns 7–15, rows 7–16 | Bare earth, fallen leaves and thin vines. The dimmest part of the patch. |
| Harvest arch | columns 10–13, rows 1–4 | A vine-covered arch in the north fence, with light blazing through its boards. Its door is closed but not locked. |
| Six giant jack-o'-lanterns | columns 3–4, rows 4–5; columns 19–20, rows 4–5; columns 3–4, rows 10–12; columns 14–15, rows 12–14; columns 3–4, rows 17–18; columns 19–21, rows 17–18 | Each one turns to watch. Each sheds bright light for 15 ft and dim light to 45 ft. (DM: the inner south-east one, columns 14–15, rows 12–14, matters, step 6; do not single it out.) |
| Three clumps of roots | column 6, row 8; column 14, row 7; column 17, row 12 | Twisted roots, faintly glowing. (DM: do not say what they are until a hero finds out, step 3.) |
| Scarecrow | columns 8–11, rows 6–10 | A ragged scarecrow with a small carved pumpkin for a head, on a post at column 9, row 10. |
| North-east stair and platform | stairs columns 16–17, rows 7–8; platform columns 16–18, rows 4–6 | A railed wooden stair. Step on at its foot, columns 16–17, row 9. There is no upper room. |
| West pallet and crate | pallet columns 3–5, rows 13–15; crate columns 3–4, rows 14–16 | Low cover. |
| Two barrels | columns 19–20, rows 12–14; columns 15–16, rows 18–19 | Big upright barrels. |
| Pumpkin heaps | columns 5–8, rows 4–5; columns 3–4, rows 7–9; columns 18–20, rows 9–12; columns 5–8, rows 17–18 | Plain pumpkins, piled knee-high. |
| Loose pumpkins | column 7, row 11; columns 12–13, row 11; column 9, row 14 | Lying on the open floor. Low: they block movement, but heroes see and shoot over them. |

Ask the heroes what they do.

#### 3. Exploration and roleplay

- **Pumpkin heaps:** the heaps round the edge are solid terrain and block movement, but heroes see and shoot over them. The printed pumpkins and the scarecrow are not combatants; all but the inner south-east giant jack-o'-lantern (step 6) are scenery.
- **Cover:** the six giant pumpkins and the two big barrels are tall and block sight. The west pallet, the crate, the stair rails, the scarecrow's post, the pumpkin heaps and the loose pumpkins on the floor (step 2) are low; they give cover where they block an attack.
- **Vines:** keep the central lane navigable. Vines are difficult terrain only when a twist says so.
- **Finding the roots:** a hero who searches near a glowing pumpkin makes a medium Nature or Investigation check. Success locates that lantern root (column 6, row 8; column 14, row 7; or column 17, row 12): the hero sees that it feeds the lantern. On a failure it is not located.
- No premature guest identities or storyline revelations.

#### 4. Extinguish the Harvest (puzzle / counterplay)

Once a root is found, a hero can deal with it in two ways:

1. **Sever it.** An adjacent hero spends an action and makes a medium Athletics or Nature check. Success severs the root. On a failure the root remains.
2. **Attack it.** Each lantern root has AC 10 and HP 5 + H. Fire damage to roots works normally.

When all three roots are severed, Pumpkin Regeneration (including Undying Harvest) and the environmental The Patch Grows vine hazard are suppressed for the encounter. Independent monster abilities remain available. Fighting the Monsters directly remains possible.

#### 5. Combat

Roll initiative when hostilities begin. The Monsters stand where you placed them in step 1.

- D4 [[Pumpkin-Headed Monster]] per committed group; sum matching destinations, full individual HP, no automatic minions.
- Use unlocked profile abilities only. Special actions replace the Attack action.
- The stair (foot at columns 16–17, row 9) is the only way onto the platform, which looks over the north-east root.
- **Rotting patch twist only:** the designated rotten squares are columns 10–12, rows 13–16 and columns 10–11, rows 11–12. They are not drawn on the map: mark them. They are difficult terrain; smell-dependent Perception is at disadvantage within them.
- **Carving night twist only:** one carved pumpkin bears a hero's likeness (AC 10, HP 10). Use the scarecrow's carved head at column 10, row 7, reached from column 10, row 8. That hero makes a Wisdom save at the start of their turn or has disadvantage on their next save against Pumpkin abilities before the end of the turn. Destroy the pumpkin to end it. One active effigy.
- **The patch grows twist only:** on initiative 20, mark one empty 5-ft square on the central floor (columns 7–15, rows 7–16). On the next initiative 20, vines make it difficult terrain for two rounds; creatures there make a Strength save or are restrained until the end of their next turn. One active zone, no extra monsters.

#### 6. Defeat and Essence of Harvest

The Essence is trapped in the inner south-east giant jack-o'-lantern, columns 14–15, rows 12–14. Inside is a glowing black pumpkin seed.

- **Release:** a hero next to the pumpkin (for example column 13, row 13) spends an action and carves it open with a medium Athletics or Nature check. On a failure the rind holds; they can try again.
- Heroes can do this at any time during the visit, before, during or after the fight.
- Nobody leaves until all the Monsters are cleared: a hero who goes out through the harvest arch or the south threshold earlier is returned to the nearest open square just inside it (columns 11–12, row 5 for the arch; columns 11–12, row 21 for the threshold). The DM can lift the seal.
- **Won when:** Every rolled monster and active hostile summon is defeated, destroyed, permanently banished or otherwise removed according to its profile, with all applicable return abilities resolved. Temporary control, tactical retreat and releasing the Essence do not count as victory. Its regeneration follows its profile: it never brings the Monster back from 0 hit points. If you lift the seal and the group leaves before that, the group has failed: no Essence, no candy roll and no short rest.

Award one Essence of Harvest per successful committed group roll. Resolve containment at reunion (see [[Essence]]).

#### 7. Clue and return

- **Clue:** an appropriate prop may deliver the next ordered clue only upon a new highest unique bottled milestone. Use the west crate (columns 3–4, rows 14–16), reached from a legal adjacent square, such as column 5, row 16 if clear. No premature guest identities or storyline revelations.
- **Exit:** the harvest arch (columns 10–13, rows 1–4) opens to the hall. It stays sealed until every Monster falls (step 6).

Return to [[00 Start]].

#### 8. Repeat and simultaneous rolls

- **Matching rolls:** sum matching destinations. Each group rolls D6; identical twist effects apply once. A second group may enter by the harvest arch where accessible.
- **Repeat visits:** roll fresh D4 quantities. A repeated twist effect advances to the next distinct effect, wrapping. Familiar trap checks have advantage. Monsters remember the heroes and props rearrange. No extra attacks or automatic elite minions.
- **Repeat-only hard trap — Bursting Jack-o'-Lantern:** add one telegraphed hard trap at a carved pumpkin that is not the effigy: use the west giant jack-o'-lantern (columns 3–4, rows 10–12). Dexterity save DC 14 + floor(L/2); H d10 fire damage, half on a success; once. No extra monsters.
- Follow [[Dungeon Master's Guide]] for death, reunion and clock.

### Expanded gameplay guidance

#### Arrival and earned hints

> The Devil's Die settles on nineteen. Orange light spills through the carved pumpkin's eyes. Roots seem to move beneath the doorway. Alistair steps back. “Every harvest begins with a seed, honored guests. Unfortunately, not everything that grows deserves to be cultivated.”

Within the existing trust-dependent hint allowance: “The fruit is not always the source of its strength” (roots); “A harvest cannot survive forever without its roots” (puzzle); “Fire and dry vegetation are rarely good companions” (fire vulnerability); “Not every pumpkin is meant to be carved” (Essence or repeat trap, as appropriate); or “The ground itself may become your enemy” (active vine hazards). No extra hints.

> *Optional expanded arrival:* Six enormous jack-o'-lanterns illuminate tangled vines inside a wooden fence. Their smiles seem to follow you. A ragged scarecrow stands motionless beneath the harvest moon. Three root clusters glow faintly. A pumpkin-headed figure rises from the clearing, its body twisting like living vines.

Use the original softer narration when appropriate. Do not reveal the Essence's location or the roots' function before examination. Only rolled Monsters act. Allow exploration and preparation; roll initiative when hostilities begin.

#### Optional environmental investigations

Easy DC = 10 + floor(L/4); medium = 12 + floor(L/3); hard = 14 + floor(L/2). Describe obvious features freely. Failed optional checks give no additional information, not damage, hostility or new creatures. Do not duplicate established discovery or release checks.

| Feature | Optional check | Discovery |
|---|---|---|
| Glowing roots | Existing medium Nature or Investigation | Identify root sustaining a lantern. |
| Giant pumpkins | Nature, easy | Supernatural illumination. |
| Scarecrow | Investigation, easy | Inert scenery, except active effigy. |
| Platform | Perception, easy | Stair access and elevated position. |
| Harvest arch | Arcana, easy | Supernatural doorway and illumination. |
| West pallet | Investigation, easy | Ordinary wooden cover. |
| West crate | Investigation, easy | Harvest supplies; no premature clue. |
| Barrels | Investigation, easy | Ordinary storage. |
| Pumpkin heaps | Nature, easy | Inert pumpkins. |
| Ground vines | Survival, easy | Navigable clearing routes. |
| Inner southeast pumpkin | Investigation, easy | Unusual rind, not automatic Essence release. |
| Monster | Nature or Arcana, medium | Applicable Plant traits and weaknesses. |

#### Extinguish the Harvest

| Narrative identity | Existing root square | Associated giant pumpkin |
|---|---|---|
| Root of Growth | C6 R8 | Northwest C3–4 R4–5 |
| Root of Vitality | C14 R7 | Northeast C19–20 R4–5, via platform |
| Root of Renewal | C17 R12 | Inner southeast C14–15 R12–14 |

Names are atmospheric; all three retain identical mechanics. Only these three of six giant pumpkins have puzzle roots. Use existing medium Nature or Investigation to identify each root; failed checks leave it unidentified, with legitimate retries permitted. After identification, adjacent hero spends action and medium Athletics or Nature to sever it, or targets it with legal attacks (AC 10, HP 5 + H). Failure leaves root intact; track each root's HP independently. Fire damage works normally against roots, not doubled by Monster vulnerability. Any order; no extra reward or partial suppression.

> The final glowing root breaks. Orange light escapes from the soil. The vines become motionless and the Monsters recoil, their carved faces still glowing.

All three severed suppress Pumpkin Regeneration and L19 Undying Harvest, cancel pending and active The Patch Grows zones and end restraint caused by that environmental hazard. Independent L7 Vine Entangle, L13 Seedling Servant, L18 Rootwalk, other Monster abilities, Rotting Patch and Carving Night remain available when applicable. Preserve existing configured illumination; only root glow fades narratively. No root repair during encounter, automatic defeat, mandatory puzzle completion or extra damage.

#### Patch locations and lighting

Six giant pumpkins: northwest and northeast feed designated roots; inner southeast is Essence objective beside third root; west is repeat-trap location; southwest and far southeast are atmospheric lights. The scarecrow is scenery and active Carving Night effigy only when rolled. West pallet/crate provide low cover and earned clue; platform is an elevated combat position; clearing is the main battlefield. South threshold is entry; north arch is designated return and alternate matching-group entry where accessible. No new tunnels, upper room, treasure tables or automatic pumpkin explosions.

Existing dim ambient and seven fixed lights (six giant pumpkins and harvest arch) use 15-ft bright / 45-ft dim ranges. Apply sight barriers and table lighting conventions. Root destruction does not change light radii. No extra illumination penalty, spreading fire or damage from merely approaching pumpkins.

#### Nonverbal roleplay

The Monster understands Common but cannot speak. It turns its carved face toward greetings, extends vines toward examined roots, grimaces as heroes approach roots, recoils at severing, withdraws from fire, tilts its head at scarecrow inspection, protects the Essence pumpkin through legal actions and flickers when an effigy is destroyed. Optional medium Insight or Nature recognizes protective instincts. No invented speech, telepathy, surrender, free attacks, extra rewards or premature storyline revelations.

#### Combat and staging

Use [[Pumpkin-Headed Monster]]: Medium Plant, HP = 17 + 10L, AC = 12 + floor(L/3), attack = 3 + H, DC = 10 + floor(L/2), Claw = (1 + floor(L/4))d8 + H slashing, reach 5 ft., speed 30 ft., darkvision 60 ft. One attack L1–4, two L5–10, three L11–20; special actions replace Attack action. Shared Tricks after scaling; full individual HP. Fire vulnerability, poison damage immunity and charmed/frightened/poisoned condition immunity. L10 adds necrotic immunity and nonmagical weapon resistance. No inherent cold resistance, radiant vulnerability or Undead/Construct/Fiend classification.

Use existing staging anchors C11 R9, C13 R12, C14 R9 and C8 R12, adjusting to nearby distinct legal squares if scenery obstructs. Additional rolled Monsters use accessible clearing squares, preserving root access, arrival routes and objective paths. Expand arrival positions as needed without overlap. If exceptionally crowded, stage remaining rolled creatures as legal space opens, retaining full quantities and HP, no free attacks or turns and no victory while any remain to enter. Printed scarecrow and pumpkins never add combatants.

Contest roots and Essence with ordinary actions, reposition away from fire, use eligible area abilities against clusters and pressure isolated active threats. Do not automatically target unconscious heroes. Giant pumpkins/barrels block sight and movement; low obstacles grant applicable cover, not automatic total cover. Thin vines are ordinary terrain unless twist specifies otherwise. Preserve central bypasses. Platform C16–18 R4–6 reached via stairs C16–17 R7–8 from foot C16–17 R9. Normal movement, sight, range and cover; no automatic elevation advantage, extra upper room or encounter.

#### Unlocked abilities and counterplay

- L1 Claw and Cursed Harvest as above.
- L2 Pumpkin Bomb action, 10-ft radius within 30 ft., Dexterity save H d6 fire half on success; one activation across Monsters per round. No separate impact damage or automatic spreading fire. Apply normal damage rules to eligible creatures under profile targeting.
- L3 Fearful Gaze action, visible enemy within 30 ft., Wisdom save or frightened until end of next turn; success grants encounter immunity. Narrate glowing carved eyes. No paralysis or extra psychic damage.
- L5 Multiattack.
- L6 Pumpkin Regeneration heals L HP at start of turn while at least 1 HP remains; fire damage since previous turn suppresses next regeneration, all roots severed suppresses for encounter. Track per Monster and cap at maximum HP. At L19 Undying Harvest increases healing to 2L with same restrictions; cannot resurrect at 0 HP.
- L7 Vine Entangle action recharge 5–6 (4–6 at L20), 10-ft radius within 30 ft., Strength save or restrained until end of next turn; target or adjacent ally may spend action making scaled Strength check to escape. One active zone across Monsters. Track independently from environmental vines; no automatic difficult terrain, additional damage, suffocation or creatures. Overlapping restraint does not stack penalties; track durations and applicable escape independently.
- L9 Rotten Aura: enemy starting within 5 ft. Constitution save or poisoned until start of next turn; one save per turn across Monsters.
- L10 Hardened Rind adds necrotic immunity and nonmagical weapon resistance; L11 Greater Multiattack.
- L13 Seedling Servant action once per encounter, summon one vine ally using the [[Lair Scaling#Summoned ally stats|shared summoned-ally stats]], one active across encounter, no recursion or Essence. Printed vegetation otherwise inert.
- L14 Lantern Flare action recharge 6, enemies within 15 ft. Constitution save H d8 fire and blinded until end of next turn on failure, half/no blindness on success; one activation across Monsters per round. No persistent blindness, ignited clothing or extra environmental damage.
- L15 Harvest Reaper action once per encounter, 15-ft radius within 30 ft., Dexterity save 2H d10 slashing half on success; one activation across Monsters per round. Narrate vines sweeping outward; instantaneous, no ongoing bleeding or permanent geometry changes.
- L17 Legendary Resistance once/day, twice L20.
- L18 Rootwalk once per round move half speed through accessible vegetation without opportunity attacks. Respect difficult terrain and solid fences, heaps, giant pumpkins, barrels and other barriers. No teleportation or free attack.
- L19 Undying Harvest improves regeneration only; L20 King of the Pumpkin Patch improves Vine Entangle recharge and Legendary Resistance only.

#### Existing D6 twists

**1–2, Rotting Patch:** Mark C10–12 R13–16 and C10–11 R11–12, accessible floor only, excluding solid scenery. Normal difficult terrain and disadvantage on smell-dependent Perception within area. Preserve bypasses. No poison damage, disease, exhaustion or automatic poisoned condition. Root completion does not remove rot.

**3–4, Carving Night:** Use scarecrow carved head C10 R7, reached from C10 R8 if clear. Select one participating hero and record; describe carved face taking their likeness. Object AC 10, HP 10. Selected hero at start of turn makes scaled Wisdom save (DC 10 + floor(L/2)); failure imposes disadvantage on next save against Pumpkin Monster abilities before end of that turn. Destroying effigy ends curse and unused disadvantage. No direct damage to linked hero when effigy is struck; no stacking, additional effigies or penalty to campaign dice. Separate from roots, Essence pumpkin and repeat trap.

**5–6, The Patch Grows:** Initiative 20 mark one empty accessible 5-ft square in C7–15 R7–16; describe roots gathering. Next initiative 20 activate; creatures occupying square make scaled Strength save (DC 10 + floor(L/2)) or restrained until end of next turn. Square remains difficult terrain for two rounds, expiring after two further initiative-20 counts. Later entry costs movement but does not trigger repeated restraint saves. One environmental zone at a time; after expiry may mark another at a subsequent initiative 20. All roots severed cancels pending/active zone, associated restraint and future activations. Separate from L7 Vine Entangle. No added creatures or damage.

Distinct twists coexist; identical effects apply once. Environmental twists do not unlock level-gated abilities.

#### Essence and completion

> On examination, one enormous pumpkin pulses with unusual light. Its rind is thick; something dark moves behind its carved face.

Do not single out this pumpkin before investigation. Beside inner southeast giant pumpkin C14–15 R12–14 (e.g. accessible C13 R13), spend existing action and medium Athletics or Nature to carve it open. Failure leaves rind intact; retry permitted. No additional riddle or root-puzzle requirement.

> The rind gives way, revealing one black pumpkin seed glowing faintly orange. This is the Essence of Harvest.

Release before, during or after combat. All rolled Monsters and applicable active summoned enemies cleared for successful reward; releasing the Essence is not a separate condition (ruling, design review 2026-12-15). One Essence per successful committed group roll. At reunion preserve DC 15 Wisdom containment or voluntary absorption, critical hits deal one additional damage die, orange skin tint and pumpkin-spice scent. Follow authoritative [[Essence]]. For single-die attacks apply one additional applicable die after normal critical-hit dice (e.g. d8 weapon crit = 3d8 plus applicable modifiers); do not multiply flat modifiers or introduce another critical multiplier. Flag mixed-die selection for campaign-wide consistency review, without independently rebalancing Essence.

> *On final defeat:* The last Monster unravels into motionless vines. Its carved eyes fade. The surrounding pumpkins stop turning. Boards covering the northern harvest arch shift aside, revealing the familiar entrance hall.

Regeneration cannot return a Monster from 0 HP. Reveal next earned ordered clue at west crate C3–4 R14–16 only on new highest unique bottled milestone, reached from legal adjacent floor (e.g. C5 R16 if clear, not overlapping crate). No extra check or root requirement. Use reunion fallback if milestone confirmed after return. Both exterior openings remain supernaturally sealed until clear; preserve existing early-departure return positions, alternate group entry and DM override. North arch is designated return.

> *Alistair on return:* “A harvest is usually the reward for patience and careful preparation, honored guests. One must simply remember to consider what has been planted.”

Resolve Essence, candy, clues, advancement, resurrection and eligible rests in established reunion order; close shared expedition round once.

#### Repeat presentation

> The harvest arch glows again. Several loose pumpkins have changed places. The carved faces turn toward you as the roots begin moving beneath the soil. The corrupted harvest has returned.

Rearrange eligible movable props and rolled tokens only; record locations, preserve fixed artwork, roots, giant pumpkins, platform, Essence and clue. Retain fresh quantities, familiar-trap advantage and distinct twist substitution.

**The Rotten Harvest** is the thematic name for existing repeat-only Bursting Jack-o'-Lantern, not another trap. West giant pumpkin C3–4 R10–12, distinct from effigy and Essence. Before reveal designate one legal accessible adjacent armed square (e.g. C5 R11 if clear); telegraph rattling, orange smoke and cracking rind. First hero entering armed square makes hard Dexterity save (DC 14 + floor(L/2)), H d10 fire half on success. One activation per visit, no additional area damage, spreading fire or new Monsters. Ordinary detection, bypass and legitimate disarming allowed; preserve familiar-trap advantage and safe objective access.

### Map — tactical staging

**Encounter identity:** Sever the glowing roots in the fenced pumpkin patch.

North is the top of the map. Place props and monsters on reachable grid squares; solid terrain blocks movement, and cover applies when it obstructs an attack. Printed scenery is not an extra combatant. These staging notes use the existing scaling, traps, twists, repeat rules, clue milestones and Essence awards, not additional mandatory checks or damage.

| Visible feature | DM staging and interaction |
|---|---|
| South plank threshold (columns 10–13, rows 19–21) and harvest arch (columns 10–13, rows 1–4) | Entry at the south; the harvest arch is the return, and alternate entry where accessible. |
| Large glowing north-west (columns 3–4, rows 4–5), north-east (columns 19–20, rows 4–5) and inner south-east (columns 14–15, rows 12–14) pumpkins | Three drawn lantern roots on reachable floor: column 6, row 8; column 14, row 7; column 17, row 12. The inner south-east pumpkin holds the Essence (step 6). Other pumpkins are scenery. |
| North-east wooden stair (columns 16–17, rows 7–8) and platform (columns 16–18, rows 4–6) | Beside the north-east root; no invented upper room. |
| Central earth and tangled vines (columns 7–15, rows 7–16) | Keep a navigable lane; vines are difficult terrain only when a twist says so. |
| West pallet and crate (columns 3–5, rows 13–16), barrels (columns 19–20, rows 12–14; columns 15–16, rows 18–19) and scarecrow (columns 8–11, rows 6–10) | Cover where they block an attack; the scarecrow's carved head at column 10, row 7 for the effigy and a different carved pumpkin, the west giant (columns 3–4, rows 10–12), for the repeat burst. |

**Run at the table:** Stage rolled Monsters on open floor near lanterns. Players identify and sever or attack roots using existing rules; fighting directly remains possible. Use the active vine zone or effigy only as written. Seed Essence in the inner south-east giant jack-o'-lantern (columns 14–15, rows 12–14), released at any time; clue at the accessible west crate (columns 3–4, rows 14–16); the harvest arch returns.

Heights: the north-east wooden platform (columns 16–18, rows 4–5) is 5 ft up, reached by its stair (columns 16–17, rows 6–8). The two barrels are 4 ft high: a Medium creature can see over them.

### Encounter setup

Each group rolls D6; identical twist effects apply once. Scaled save DC uses profile; medium DC 12 + floor(L/3), easy DC 10 + floor(L/4).

| D6 | Twist |
|---|---|
| 1–2 | Rotting patch: designated rotten squares are difficult terrain; smell-dependent Perception at disadvantage within them. |
| 3–4 | Carving night: one carved pumpkin bears a hero's likeness, AC10 HP10. Hero Wisdom save at start of turn or disadvantage on next save against Pumpkin abilities before end of turn; destroy pumpkin to end. One active effigy. |
| 5–6 | The patch grows: initiative 20 mark one empty 5-ft square; next initiative 20 vines make it difficult terrain for two rounds; creatures there Strength save or restrained until end of next turn. One active zone, no extra monsters. |

Size: 22 x 22 squares
Essence: columns 14–15, rows 12–14
Windows: 0

---

## 20 Troll Cave

Canonical source: [[20 Troll Cave]].

**VTT checkpoint:** After the expedition rolls, move the committed group to this map and build once. Use the room-specific checks, monster card and initiative for the actions below. Track any counterplay manually or with the Story checklist. Confirm completion before returning the group to the hall.

**Monster:** [[Troll]] · **Essence:** Essence of Regeneration

![20 Troll Cave map](../Lairs/images/20%20Troll%20Cave%20map.jpg)

![[Troll.webp|320]] ![[Troll token.png|120]]

### Scene — DM runbook

**DM only.** D20 result 20 leads here. The map is 24 squares across and 24 rows down. Positions below are given as column, row: column 1 is the left edge, row 1 is the top. North is the top of the map. The open cave floor is roughly columns 3–22, rows 4–22, ringed by solid boulders. Place props in accessible positions; they are not necessarily printed on the map.

#### 1. Before opening the door (in the entrance hall)

- Lock L from the average hero level. H = ceil(L/2).
- Roll one D4 of [[Troll]] per committed group. Sum matching destinations. Each Troll has full individual HP. No automatic minions.
- Each group rolls a D6 on the twist table in Encounter setup. Identical twist effects apply once.
- Work out the DCs: medium 12 + floor(L/3), easy 10 + floor(L/4). The scaled save DC uses the profile.
- **Trolls:** not drawn on the map: place the rolled Troll tokens near the straw beds and boulder lanes. The first at column 10, row 8 (in front of the northern shelter), then column 21, row 13 (east straw bed), column 13, row 19 (central straw bed) and column 7, row 10 (north-west bone yard). They are large: keep them out of one-square gaps.
- **Stew pot:** drawn on the map: the bubbling black pot on its fire at columns 12–14, rows 8–10. The small clay pot at column 18, rows 18–19 is not the stew pot, but it matters (step 6).
- **Candy buckets:** drawn beside the stew pot at columns 15–17, rows 9–10.
- **Three sour ingredient jars:** not drawn on the map: place tokens at column 10, row 7 (beside the shelter's west post), column 20, row 10 (the foot of the ramp) and column 20, row 20 (beside the south-east crate).

#### 2. Reveal the map / Read aloud

Show the map. The heroes come in through the stone cave mouth in the west wall (column 2, rows 14–15). It is physically open and does not lock behind them; departure remains supernaturally sealed until all Trolls are cleared (step 6). They walk down the stone steps (columns 3–5, rows 14–16). Put the heroes on the open dirt just east of the foot of the steps, on columns 6–8, rows 15–16.

> *Read aloud:* A damp cave smells of burnt sugar. Broken candy buckets sit beside a bubbling stew pot. A huge figure grumbles, 'My treats. All mine.' At L2 or above, describe it scratching a wound that closes before your eyes.
>
> *Turn it down:* Heavy footsteps echo beyond the cavern bend.

Point out what the heroes see:

| Place | Columns, rows | What to say |
|---|---|---|
| Cave mouth and stone steps | mouth column 2, rows 14–15; steps columns 3–5, rows 14–16 | The way in and the way back. Flat stone slabs running down to the floor, in a green glow. A carved jack-o'-lantern grins at column 7, row 14. |
| Big boulders | columns 8–10, rows 10–13 and columns 15–18, rows 14–16 | Two tall rocks in the middle of the floor. Wide lanes run round both. |
| North-west bone yard | columns 4–9, rows 5–10 | Big loose bones, a rib cage and one boulder (columns 4–6, rows 7–9). |
| Northern straw shelter | columns 10–17, rows 2–6 | A lean-to roofed with shaggy straw on wooden posts, with a lantern and a straw bed inside. Its south side is open. |
| Stew pot and candy buckets | pot columns 12–14, rows 8–10; buckets columns 15–17, rows 9–10 | The pot bubbles green over its fire. Candy spills from two broken buckets. |
| Central floor | columns 6–19, rows 11–17 | The open middle. |
| North-east wooden ramp | columns 19–22, rows 4–9 | A plank deck with side rails. Step on at its south foot (columns 19–22, row 9). There is no upper floor. |
| East straw bed | columns 19–23, rows 12–15 | A straw heap with a ragged blanket. |
| Central straw bed | columns 11–15, rows 18–22 | A big straw heap with a ragged blanket. |
| South-west bone scatter | columns 4–7, rows 19–21 | Loose bones. |
| South-east crate | columns 21–23, rows 18–20 | An open wooden crate. A log pile lies south of it (columns 20–22, rows 20–22). A small clay pot stands to its west at column 18, rows 18–19 (DM: it matters, step 6; do not single it out). |

Light: the cave is dim. The stew fire glows around column 13, row 10 (bright 10 ft, dim 20 ft). The shelter lantern (column 11, row 4) and the jack-o'-lantern (column 7, row 14) each give a little light (bright 5 ft, dim 10 ft), and the cave mouth glows (column 2, row 15; bright 5 ft, dim 15 ft).

Ask the heroes what they do.

#### 3. Exploration and roleplay

- **Boulders:** the rock ring, the two big boulders and the bone yard boulder are solid. They block movement and sight, and provide cover where appropriate.
- **Low cover:** the crate, the log pile, the stew pot, the candy buckets, the ramp's west rail and the edges of the steps are low.
- **Printed remains:** the bones are inert scenery.
- **Finding the jars:** a hero who searches near the shelter, the ramp or the crate makes a medium Survival or Investigation check. Success finds the harmless sour ingredient jar there (column 10, row 7; column 20, row 10; or column 20, row 20). On a failure it is not found.
- No premature guest identities or storyline revelations.

#### 4. Sour Stew (puzzle / counterplay)

1. A hero carries a found jar to the stew pot at columns 12–14, rows 8–10 and adds it, using one action for each jar.
2. When all three jars are in, the pot is complete. An adjacent hero can tip it once, as an action, onto one Troll within 5 ft. of the pot.
3. That Troll makes a Dexterity save: H d6 acid damage, half on a success. Its regeneration is suppressed on its next turn.

Ordinary fire and acid remain alternatives against regeneration. Sour Stew and Troll Stew share one cauldron and one tipping use; completed sour preparation replaces the twist's fire damage with acid. See expanded guidance.

#### 5. Combat

Roll initiative when hostilities begin. The Trolls stand where you placed them in step 1.

- D4 [[Troll]] per committed group; sum matching destinations, full individual HP, no automatic minions.
- Use unlocked profile abilities only. Special actions replace the Attack action.
- **Bone pile twist only:** the designated bone-covered ground is the north-west bone yard (columns 4–9, rows 5–10), the central straw bed (columns 11–15, rows 18–22; describe bones in the straw) and the south-west bone scatter (columns 4–7, rows 19–21). It is difficult terrain; Stealth checks involving movement there are at disadvantage.
- **No fire here twist only:** nonmagical flames require a medium Survival check when lit in the damp cave, or they extinguish. Magical fire is unaffected. The stew fire, the lantern and the jack-o'-lantern are already lit and stay lit.
- **Troll stew twist only:** the pot at columns 12–14, rows 8–10 is already hot. An adjacent action tips it once onto one Troll within 5 ft.: Dexterity save, H d6 fire, half on a success. Any damage suppresses its next regeneration.

#### 6. Defeat and Essence of Regeneration

The Essence is trapped in the small clay pot at column 18, rows 18–19. Inside is a green stone that slowly repairs its own cracks.

- **Release:** a hero next to the pot smashes it with an action or attack. Its cracks heal at once unless the blow deals fire or acid damage (a torch or a spell).
- Heroes can do this at any time during the visit, before, during or after the fight.
- Nobody leaves until all the Trolls are cleared: a hero who goes out through the cave mouth earlier is returned to the nearest open square just inside it, at the top of the stone steps (column 3, rows 14–15). The DM can lift the seal.
- **Won when:** Every rolled monster and active hostile summon is defeated, destroyed, permanently banished or otherwise removed according to its profile, with all applicable return abilities resolved. Temporary control, tactical retreat and releasing the Essence do not count as victory. From L9, Refuse to Die must be resolved; ordinary regeneration alone cannot bring a Troll back. If you lift the seal and the group leaves before that, the group has failed: no Essence, no candy roll and no short rest.

Award one Essence of Regeneration per successful committed group roll. Resolve containment at reunion (see [[Essence]]).

#### 7. Clue and return

- **Clue:** an appropriate prop may deliver the next ordered clue only upon a new highest unique bottled milestone. Use the south-east crate (columns 21–23, rows 18–20), reached from column 20, row 18. No premature guest identities or storyline revelations.
- **Exit:** up the stone steps; the stone cave mouth (column 2, rows 14–15) opens to the hall. It stays sealed until every Troll falls (step 6).

Return to [[00 Start]].

#### 8. Repeat and simultaneous rolls

- **Matching rolls:** sum matching destinations. Each group rolls D6; identical twist effects apply once.
- **Repeat visits:** roll fresh D4 quantities. A repeated twist effect advances to the next distinct effect, wrapping. Familiar trap checks have advantage. Monsters remember the heroes and props rearrange. No extra attacks or automatic elite minions.
- **Repeat-only hard trap — Falling Stalactite:** add one telegraphed hard trap at a marked cave edge. Mark columns 8–10, row 20, just north of the green rock spikes drawn at the south edge. Dexterity save DC 14 + floor(L/2); H d10 bludgeoning damage and prone on a failure, half damage on a success; once.
- Follow [[Dungeon Master's Guide]] for death, reunion and clock.

### Expanded gameplay guidance

#### Arrival and earned hints

> The Devil's Die settles on twenty. Green light spreads across the carved Troll's face. A heavy thud shakes the doorway. Alistair wrinkles his nose. “Some creatures are remarkably difficult to persuade to remain defeated, honored guests. This particular inhabitant is especially stubborn.”

Within the existing trust-dependent hint allowance: “A little sourness may ruin an otherwise excellent meal” (Sour Stew); “Fire and acid have rather permanent consequences for certain creatures” (weaknesses); “Large creatures cannot follow you everywhere” (lanes); “Not every cooking pot contains dinner” (Essence, when appropriate); or “Do not mistake a fallen creature for a defeated one” (Refuse to Die, L9+). No extra hints.

> *Optional expanded arrival:* Green light reflects from moss-covered walls. Bones lie around enormous boulders. A black cauldron bubbles over an orange fire beside overturned candy buckets. A massive figure looks up. “My candy. You bring more?”

Use original softer narration when appropriate. Describe healing wounds only at L2+; at L1 use threatening appearance without regeneration. The speaker is one rolled Troll. Allow exploration, conversation and preparation before hostilities; roll initiative when hostilities begin.

#### Optional investigations and cave locations

Easy DC = 10 + floor(L/4); medium = 12 + floor(L/3); hard = 14 + floor(L/2). Describe visible features freely. Failed optional checks give no additional information, not damage, hostility or new creatures. Do not duplicate established jar discovery checks.

| Feature | Optional check | Discovery |
|---|---|---|
| Bubbling stew | Nature, easy | Supernatural mixture of candy and ingredients. |
| Northern shelter | Existing medium Survival or Investigation | First sour ingredient. |
| Northeast ramp | Existing medium Survival or Investigation | Second sour ingredient. |
| Southeast crate | Existing medium Survival or Investigation | Third sour ingredient. |
| Candy buckets | Investigation, easy | Ordinary Halloween candy props. |
| Boulders | Perception, easy | Narrow passages and wider lanes. |
| Northern straw bed | Survival, easy | Troll sleeping area. |
| East straw bed | Investigation, easy | Ordinary bedding. |
| Southern straw bed | Investigation, easy | Bedding or active Bone Pile terrain. |
| Bone yard | Medicine, easy | Old inert remains. |
| Log pile | Nature, easy | Ordinary wood, potential legitimate fire-bearing object. |
| Small clay pot | Investigation, easy | Self-repairing cracks. |
| Green glow | Arcana, easy | Supernatural illumination. |
| Troll | Nature, medium | Applicable Giant traits and weaknesses. |

The northern shelter holds a bed and first ingredient; northeast ramp holds second ingredient and elevated position; southeast crate holds third ingredient and earned clue. Central cauldron is puzzle counterplay; candy buckets are atmosphere, not automatic campaign candy or treat rolls. Central boulders divide routes; northwest bone yard and southern bone scatter are inert remains. Eastern and southern beds are staging scenery. Small clay pot is separate Essence objective; log pile is ordinary wood/cover. West cave mouth is the only entry and return. No new tunnels, upper floor, extra treasure or enemies.

#### Sour Stew

| Narrative ingredient | Existing token location |
|---|---|
| Sour Apple Extract | C10 R7, shelter west post |
| Bitterroot Brine | C20 R10, ramp foot |
| Black Lemon Syrup | C20 R20, southeast crate approach |

Harmless fictional props, not separate powers or recipes. Locate each with existing medium Survival or Investigation; failure leaves it hidden, legitimate retries permitted. If an anchor overlaps an obstacle, place jar on nearest accessible floor beside feature and record before reveal. Carry to stew pot C12–14 R8–10; adjacent hero spends one action per jar adding it, any order. Track hidden, recovered and added states independently.

> The final sour ingredient disappears beneath the bubbling stew. The liquid turns brilliant yellow. “Who ruin dinner?”

No free movement or forced approach from narration. Once all three added, adjacent hero spends action tipping pot onto one Troll within 5 ft. of pot, scaled Dexterity save (DC 10 + floor(L/2)), H d6 acid damage half on success, suppress its next regeneration. Apply fire/acid vulnerability to resulting damage. No splash to other creatures.

#### Shared cauldron adjudication

| Pot state | Special tipping effect |
|---|---|
| Ordinary, unsoured | Unavailable |
| Troll Stew twist, unsoured | H d6 fire |
| All three ingredients added | H d6 acid, replacing twist fire |
| Already tipped | Unavailable |

One shared tipping use per encounter, not one per mechanic. Track intact/upright, ingredients added and tipped states. Completing sour preparation or tipping disables L15 Devour Stew for all Trolls; no refilling or resetting during encounter. Ordinary Devour Stew consumes personal allowance, not entire pot. The underlying fire remains lit. Puzzle optional; ordinary fire/acid remain effective. Sour jars individually grant no combat damage or buffs.

#### Roleplay

Trolls speak Giant and rudimentary Common. Use short possessive statements from rolled creatures only.

| Hero action | Response |
|---|---|
| Greets Troll | “Who you?” |
| Asks about candy | “Mine. All mine.” |
| Offers ordinary candy | “More treats?” |
| Approaches cauldron | “No touch dinner!” |
| Finds jar | “That smells bad.” |
| Adds ingredient | “What you doing?” |
| Completes puzzle | “You ruin food!” |
| Uses fire | “No fire! Bad fire!” |
| Uses acid | “Burns! Stop!” |
| Examines clay pot | “Mine too!” |
| Requests passage | “You stay. Troll hungry.” |

Optional medium Insight recognizes hunger/possessiveness; Persuasion or Deception supports ordinary bargaining or misdirection. No automatic surrender, extra action denial, free attacks, permanent candy deductions or premature storyline revelations.

#### Combat and Large creature staging

Use [[Troll]]: Large Giant, HP = 20 + 12L, AC = 11 + floor(L/3), attack = 3 + H, DC = 10 + floor(L/2), damage = (1 + floor(L/4))d10 + H. Speed 30 ft., darkvision 60 ft., advantage on smell-based Perception. One attack L1–4, two L5–10, three L11–20; special actions replace Attack action. Full individual HP; shared Tricks after scaling. Fire and acid vulnerability, no inherent damage immunities/resistances or condition immunities. L10 grants advantage on saves against exhaustion and forced movement, not blanket immunity or advantage on all Strength checks.

Use existing anchors C10 R8, C21 R13, C13 R19 and C7 R10. Verify legal 2-by-2 footprints, adjusting to nearest legal floor if anchor overlaps solid terrain. Keep Trolls out of one-square gaps as the runbook specifies. Additional rolled Trolls occupy distinct accessible Large footprints; expand hero arrivals near C6–8 R15–16 without overlap. Preserve entry, jar, pot and Essence access. If exceptionally crowded, stage remaining rolled Trolls as legal space opens, retaining full quantities/HP, no free attacks/turns and no victory while any remain to enter. No extra enemies from scenery.

Defend stew and ingredients through legal actions, pursue active threats along wide lanes, reposition against fire/acid, use Bone Throw at range when unlocked and Crushing Grip against isolated targets. Do not automatically target unconscious heroes. Boulders/walls block sight and movement; low objects grant cover only when obstructing attacks. Ramp C19–22 R4–9 reached from south foot R9 where footprint fits; normal movement/range/cover, no automatic elevation advantage or upper room.

#### Regeneration and Refuse to Die

| Locked level | Start-of-turn healing while HP at least 1 | Return allowance |
|---|---|---|
| L1 | None | 0 |
| L2–4 | H | 0 |
| L5–8 | L | 0 |
| L9–18 | L | 1 |
| L19 | 2L | 1 |
| L20 | 2L | 2 |

Track HP and fire/acid or stew suppression individually, capped at maximum HP. Any positive fire/acid damage since previous turn suppresses next regeneration; clear that interval after start-of-turn resolution. Tipped stew affects only selected Troll, not whole encounter. Ordinary regeneration never returns a creature from 0 HP; L19 only improves healing.

L9 Refuse to Die: at 0 HP, if fatal damage not fire/acid, regeneration not suppressed and allowance remains, mark pending return at start of next turn. Downed Troll remains targetable but cannot act or react. Fire/acid damage while downed prevents pending return. Otherwise returns at 1 HP, retaining identity and consumed abilities. No full HP restoration, extra Essence or refreshed Legendary Resistance. Resolve pending return instead of ordinary start-of-turn healing at that same instant; track per creature. L20 permits two returns total. Confirm no eligible pending returns before victory.

> The Troll collapses. Its fingers twitch and wounds begin drawing together. The creature is not finished.

#### Unlocked abilities

- L1 Claw (5-ft melee slashing), Bite (5-ft melee piercing), Keen Smell as above.
- L2 Regeneration; L3 Sweeping Claw action targets one enemy within 5 ft., Strength save H d8 slashing and prone on failure, half/no prone success. Not area damage or extra Bite.
- L5 Multiattack and improved regeneration.
- L6 Crushing Grip replaces one claw with normal 2014 grapple contest; one held target. Grappled is not restrained; no added crushing damage or suffocation. Normal escape contest, separation and incapacitation rules apply. Remaining attacks only as legally available.
- L7 Bone Throw action one enemy within 30 ft., Dexterity save H d8 bludgeoning half on success; no prone. Existing bones serve as narrative ammunition, not extra creatures or mandatory ammunition ledger.
- L9 Refuse to Die as above; L10 Cave Endurance; L11 Greater Multiattack.
- L13 Trollspawn action once per encounter, one active small Troll ally across encounter, the [[Lair Scaling#Summoned ally stats|shared summoned-ally stats]], no regeneration, recursive summons or Essence.
- L14 Rampaging Charge action moves up to speed along legal route, then one reachable target Strength save H d10 bludgeoning and prone on failure, half/no prone on success. Respect solid boulders and legal Large footprints; no free Attack action afterward.
- L15 Devour Stew action once per Troll per encounter while adjacent to intact unsoured upright pot, heal L HP capped at missing HP. Separate from ordinary regeneration; fire/acid suppression does not independently disable it. Sour puzzle or tipped pot disables all uses. Consumes action and personal allowance, not entire pot.
- L17 Legendary Resistance once/day; L18 Lumbering Pursuit once per round moves half speed without opportunity attacks, respecting terrain/footprint, no extra attack.
- L19 Unending Regeneration improves healing only; L20 Indestructible Appetite increases Legendary Resistance to twice/day and Refuse to Die to twice/encounter; fire/acid bypass remains.

#### Existing D6 twists and lighting

**1–2, Bone Pile:** Mark C4–9 R5–10, C11–15 R18–22 and C4–7 R19–21; exclude solid rock/wall squares. Normal difficult terrain and disadvantage on Stealth involving movement within marked ground only. Large Trolls do not ignore costs. No automatic noise attacks, damage or skeletons; preserve bypasses.

**3–4, No Fire Here:** Newly lit nonmagical flames require medium Survival check at ignition; failure extinguishes, legitimate retry permitted. No repeated per-round checks. Magical fire and acid unaffected. Existing stew fire, shelter lantern and jack-o'-lantern remain lit; legitimate use of existing fire source permitted, newly lit torch still checks. Preserve a usable fire/acid route to Essence.

**5–6, Troll Stew:** Existing hot pot can be tipped as adjacent action once onto one Troll within 5 ft., scaled Dexterity save H d6 fire half on success; positive damage suppresses its next regeneration. Shared cauldron rule above; sour completion replaces fire with acid, never two tipping uses.

Distinct twists coexist; identical effects apply once. Preserve dim ambient and configured lights: stew fire 10-ft bright/20-ft dim, shelter lantern and jack-o'-lantern 5-ft bright/10-ft dim, cave mouth 5-ft bright/15-ft dim. Apply sight barriers. Tipping does not extinguish stew fire. Green entrance glow is illumination, not damaging fire or acid.

#### Essence and completion

> On examination, the small clay pot develops a thin crack that closes before your eyes.

Do not single out the pot before investigation. At C18 R18–19, adjacent hero spends action or applicable attack breaking it. Ordinary blow repairs immediately; fire or acid damage breaks permanently. No extra mandatory check. Allow legitimate fire-bearing object or existing available fire source to provide required fire damage under ordinary interaction rules (including carrying an existing burning object if practical); no specific spell or new guaranteed magic item required. Newly ignited nonmagical flames still follow active twist. Do not treat harmless sour jars as damaging acid. Preserve distinction from large cauldron.

> The clay pot breaks and its fragments remain scattered. Inside lies a green stone whose cracks slowly disappear. This is the Essence of Regeneration.

Release before, during or after combat. Clear all rolled Trolls, pending returns and applicable active summoned enemies for successful reward; releasing the Essence is not a separate condition (ruling, design review 2026-12-15). One Essence per successful committed group roll. At reunion preserve DC 15 Wisdom containment or voluntary absorption, bonus action once/day to regenerate 1d4 HP at start of each turn for one minute while at least 1 HP; faint green tint and small cuts closing. Follow authoritative [[Essence]]; no resurrection, Refuse to Die or inherited damage vulnerabilities.

> *On final defeat:* The last Troll collapses. The cavern falls still. This time it does not rise. Green light spreads across the western steps, revealing the familiar entrance hall.

Resolve all pending returns before victory. Reveal next earned ordered clue at southeast crate C21–23 R18–20 from C20 R18 if clear, only on new highest unique bottled milestone. No Sour Stew requirement or additional check. Use reunion fallback if milestone confirmed after return. West cave mouth remains supernaturally sealed until clear; preserve existing return positions and DM override.

> *Alistair on return:* “Persistence is an admirable quality, honored guests. Although there are occasions when refusing to accept an ending becomes rather unwise.”

Resolve Essence, candy, clues, advancement, resurrection and eligible rests in established reunion order; close shared expedition round once. Door 20 completion does not automatically summon Umbraeth; follow established campaign trigger.

#### Repeat presentation

> Fresh candy lies beside the cauldron. Several containers have changed places. “You again! No ruining dinner this time!”

Rearrange eligible movable props and jar tokens on reachable floor, record locations and retain discovery requirements. Preserve fixed artwork, cauldron, Essence pot, clue and entrance. Fresh quantities, familiar-trap advantage and distinct twist substitution remain.

**The Cavern's Revenge** is the thematic name for existing repeat-only Falling Stalactite, not another trap. Mark C8–10 R20 at south edge. Telegraph falling fragments, shifting stalactite and cracked base. First hero entering accessible armed square triggers hard Dexterity save (DC 14 + floor(L/2)), H d10 bludgeoning and prone on failure, half/no prone success. One activation across region, not each square. Ordinary detection, bypass and legitimate disarming permitted; preserve familiar-trap advantage and safe routes. No cave collapse, permanent obstruction or extra monsters.

### Map — tactical staging

**Encounter identity:** Use shelter and stew to counter regeneration.

North is the top of the map. Place props and monsters on reachable grid squares; solid terrain blocks movement, and cover applies when it obstructs an attack. Printed scenery is not an extra combatant. These staging notes use the existing scaling, traps, twists, repeat rules, clue milestones and Essence awards, not additional mandatory checks or damage.

| Visible feature | DM staging and interaction |
|---|---|
| West stone steps (columns 3–5, rows 14–16) and cave mouth (column 2, rows 14–15) | Entry and return. |
| Boulders (columns 8–10, rows 10–13; columns 15–18, rows 14–16; columns 4–6, rows 7–9) | Solid rocks block movement and provide cover where appropriate. |
| Northern straw shelter (columns 10–17, rows 2–6) and stew pot (columns 12–14, rows 8–10) | The pot is drawn; first sour jar at column 10, row 7. |
| North-east wooden ramp (columns 19–22, rows 4–9) and south-east crate (columns 21–23, rows 18–20) | The other two jars beside accessible features: column 20, row 10 and column 20, row 20; no invented upper floor. The small clay pot at column 18, rows 18–19 holds the Essence (step 6). |
| Bones and straw piles | Mark Bone Pile difficult terrain when the twist applies (columns 4–9, rows 5–10; columns 11–15, rows 18–22; columns 4–7, rows 19–21); printed remains are inert. |

**Run at the table:** Stage Trolls near straw beds and boulder lanes. The pot is tipped as the scene and the Troll stew twist describe; ordinary fire and acid still work against regeneration, as the puzzle says. Telegraph the repeat stalactite at the marked cave edge (columns 8–10, row 20). Green stone in the small clay pot (column 18, rows 18–19), released at any time; clue at the south-east crate; west return.

Heights: the north-east wooden ramp (columns 19–22, rows 3–8) rises from the cave floor at its south end to 10 ft at its north end; the west stone steps (columns 3–5, rows 14–16) rise 5 ft toward the cave mouth.

### Encounter setup

Each group rolls D6; identical twist effects apply once. Scaled save DC uses profile; medium DC 12 + floor(L/3), easy DC 10 + floor(L/4).

| D6 | Twist |
|---|---|
| 1–2 | Bone pile: designated bone-covered ground difficult terrain; Stealth checks involving movement there at disadvantage. |
| 3–4 | No fire here: nonmagical flames require medium Survival check when lit in damp cave or extinguish; magical fire unaffected. |
| 5–6 | Troll stew: pot already hot; adjacent action tips it once onto one Troll within 5 ft., Dexterity save H d6 fire half; any damage suppresses next regeneration. |

Size: 24 x 24 squares
Essence: column 18, rows 18–19
Windows: 0

---

## Final — The Fifth Toll and Umbraeth

Canonical source: [[Umbraeth Final Encounter]].

**VTT checkpoint:** Return all resolved groups to the entrance. Confirm five distinct bottled types and the ritual decision. Use the tracker to prepare the Fifth Toll, select the five summoning types and verify Umbraeth's token, locked level, trust and the dawn tracker. Use the monster profile and [[Umbraeth Scaling]] and [[Umbraeth Essence Powers]] for the actual numbers and selected powers. Reveal him at the altar, stage the heroes, then start initiative. Do not double-advance the clock. Resolve any pending return before confirming victory.

DM-only runbook. Use [[Umbraeth Scaling]], [[Umbraeth Essence Powers]], [[Story & Rules/Storyline|Storyline]], [[Alistair Drevan]] and [[Shadeclaw]]. This procedure supersedes contradictory legacy final combat mechanics, not ordinary lair rules.

### Midnight preparation

Dungeon Master guidance: a short finale is expected and fine for a fresh, full party; Umbraeth's hit points and the dawn countdown do not change. If the fifth bottle arrives late in a session, plan the session break around the existing long rest and start this encounter at the next session. This is the first thing to recheck in live play.

- Resolve the final expedition, body recovery, resurrection sacrifices, milestones, clues, candy and eligible short rests before the midnight ritual, including the full tenth-round reunion. Five distinct bottled types are required at summoning. If fewer, permanent trapped-souls ending. If more, party selects exactly five. No extra expeditions or free rest after objective reached.
- Record selected types and bottle counts, absorbed powers, shared Tricks and surviving personal Treats, average hero level L, H, trust snapshot and Shadeclaw availability. Lock L and trust. Do not count NPCs. Apply shared Tricks once to boss and any hostile summon.
- Build base HP, AC, damage, saves and resources from [[Umbraeth Scaling]]. Prepare five named power cards (active/suppressed, expiry and limited uses). Record actual damage dealt and healing spent per round. No bonus HP or abilities for duplicate or consumed Essences.
- Place heroes and Umbraeth on accessible positions on existing hall map; ensure reachable routes, describe dim light and any safe bright areas before initiative. Alistair and Shadeclaw are narrative support, not extra unrestricted combatants. Allow heroes to inspect the five manifested powers and know the bottle tactic.

### The Fifth Toll — transition into the entrance battle

Follow [[00 Start#8b. The Fifth Toll — return with the final Essence]] after all committed groups are resolved and reunion rewards are reconciled. An early returning group may hear Alistair ask them to wait; no living hero is pulled from an unfinished lair. The toll is narrative only. After the final round closes once, verify five distinct bottled types remain and the DM explicitly confirms preparation and the party's ritual decision. Advance directly to midnight if early, lock the existing level and trust snapshot at summoning, and manifest Umbraeth at the altar on the original 00 Start entrance map. Retain the physical vials and all surviving effects under their existing rules. Describe the five manifested motifs, explain suppression and begin initiative only after staging. Do not create a separate battlefield or an additional ritual check.

**Approved final setup:** use the staging below, the twelve-round supernatural dawn deadline, and preserve spent resources at midnight. Midnight does not recharge once-per-day absorbed hero Essence powers; they refresh at the permitted between-session long rest, under [[Essence Collection and Corruption]].

### Expanded final battle staging and preparation

Use the original 28-by-28 entrance hall map; no new arena or artwork. C/R are one-based columns/rows. Umbraeth occupies C14–15 R11–12, immediately north of the five-hollow altar at C14 R13, not over it: that is where the game places his token, hidden, at the summoning (ruling, design review 2026-12-17). Heroes choose distinct accessible squares in C10–19 R16–18 or nearby legal floor, without overlapping the boss, objects or each other. Alistair at C5 R14 and Shadeclaw at C7 R13 are narrative support markers. Verify footprints and allow nearby legal adjustments before initiative. Ruling (design review, 2026-12-15): this is the intended opening; he starts under the chandelier's bright light, so Shroud of Shadow ([[Umbraeth Scaling]]) does not apply until he stands in dim light or darkness, and he is not moved to dim floor. The stairs, portraits, clock C24–25 R15–18, candy table C12–17 R20–21 and locked south exit retain their existing geometry. The twenty portals are inactive; no further expedition or escape route. Chandelier overhead does not block movement. Preserve dim ambient, chandelier 30-ft bright/60-ft dim and four candelabra 5-ft bright/10-ft dim. No automatic extinguishing or damaging light.

After all groups reconcile, deliver any earned missing clues in order, including the fifth note at the clock. Allow final questions about Alistair, Mara, the contract and former guests without additional checks or trust gates; do not invent Mara's fate. Keep trust private.

The toll and midnight boxes below narrate the same two moments as the boxes in [[00 Start#8b. The Fifth Toll — return with the final Essence]]. Read each moment once, from either note.

> The chandelier stops swaying. Every candle leans toward the altar. The clock tolls. Alistair looks at the vials. “Five. After all these years... five.”

If any committed group remains unresolved, this is foreshadowing only. Complete body recovery, resurrection sacrifices, milestones, candy and eligible rests; close the round once. If fewer than five distinct types remain, resume expeditions only when remaining slots permit. Otherwise select exactly five, record physical bottle ownership/counts, surviving absorbed powers, personal Treats, shared Tricks, living hero levels, trust and Shadeclaw. Record actual current/max HP, spent class and Essence resources; no automatic recharge, extra rest or candy at midnight. Advance directly to midnight if early. DM confirmation is bookkeeping, not a new check. Lock average hero level L and H, trust and five types; apply shared Tricks once to boss and each hostile summon, not NPCs.

> The clock strikes twelve. Five streams rise from the vials above the altar, leaving the glass in your hands. A towering shadow forms beneath the chandelier. “Every guest leaves something behind. Tonight, you have brought me five.”

Use only selected motifs from [[Narrative and Endings]], existing boss artwork/token, and authoritative scaled powers, never legacy high-level handout numbers. Explain each selected power's observable danger and bottle tactic before initiative. Essential information is available at every trust tier.

> Alistair: “He has taken their echoes, not their substance. Break one, and for a brief moment the power it represents will abandon him. Choose your moment carefully.”

A hero holding a filled selected-type vial spends one action to smash it; permanently decrement that bottle and immediately end matching dependent effects. Track expiry through end of Umbraeth's next turn, including if smashed during his turn (expiry is the following boss turn). Re-smashing refreshes, never stacks; no reset of uses, refund of damage/healing, change to five types or undoing summoning. Different types may be suppressed together. No Arcana check; nonselected bottles do not suppress powers.

### Three narrative phases, one HP pool

| Phase | Trigger | Read aloud / effect |
|---|---|---|
| Manifestation | Summoning | Five echoes rise from the altar; describe a visual motif for each selected Essence. All five powers active. |
| Fracture | First time below half max HP | The shadow cracks and trapped voices emerge. Trigger Trusted/Neutral light revelation and Neutral aid as applicable. No HP reset, extra action or new power. |
| Final hour | First time at or below one-quarter max HP | The walls tremble, portraits whisper, and the five echoes flicker. Narrative only; no extra damage, automatic attack or new ability. |

Optional dialogue: Manifestation — “You believed you were collecting the means to escape.” Fracture — “You think these walls are stone? Listen to them.” Final Hour — “The house remembers. The house will not let you go.” Use gentler imagery when requested.

Thresholds trigger only once even if he heals above them. If one hit crosses two thresholds resolve both in order. If final defeat occurs on the crossing, resolve victory rather than adding combat actions. Returning to 1 HP through Undying Resilience does not reset phases.

### Round procedure

1. Start combat round: reset empowered-hit, exposure and healing budgets; record round number. Resolve initiative normally. At initiative 20, losing ties, resolve any previous Harvest circles and place new ones if that power is active. No other free lair attack.
2. Alistair acts at initiative 10, losing ties; use the trust rules below. Heroes act on their own initiative, including smashing selected-type bottles as actions. Suppression ends dependent effects immediately and remains through end of Umbraeth's next turn.
3. At Umbraeth's turn start resolve pending Night's Grasp, then regeneration and other start effects; restore legendary budget, roll eligible recharge dice. One normal action, legal bonus action, movement. End turn expire suppressed powers whose timer is due; do not reset spent uses.
4. At end of another creature's turn, he may spend legendary budget as specified in scaling note. No additional summon or special Essence action. Ordinary initiative and death-save rules apply; Shadeclaw may interrupt a qualifying damage event.
5. At end of each completed round, check the encounter outcome. Do not advance the expedition clock or grant expedition rewards or extra rests. Advance the supernatural clock as specified below only if the encounter is still unresolved. See [[Campaign Clock and Progression]].

### Dawn deadline (approved)

Dawn is fixed at 6:00 AM mansion time. Twelve final combat rounds are available from midnight; the mansion consumes 30 minutes at the end of each completed final round, even though combat movement and spell durations use ordinary 2014 rounds. Victory during round 12, before its end-of-round clock advance, succeeds. If the boss is undefeated when that advance reaches 6:00 AM, trapped-souls ending. No real-world timer or waiting for players. Disclose the twelve-round deadline before initiative. The VTT runs this countdown when the summoning room's initiative advances to a new round; for a manual fight, step the countdown once per completed unresolved round. Do not also advance it manually when initiative already advanced it. Numerical balance and a full continuous multiplayer playtest remain separate release checks.

### Tactical reference

Use the current post-Trick statistics from [[Umbraeth Scaling]], not a second recalculation. Normal starting levels 1–4 plus five milestones give final L6–9 (T2), base HP 110–155. No secret HP or damage adjustments. One normal action, legal bonus action and movement; special actions replace claws. Claw reach 10 ft., 15 ft. only with active Mortality. Large footprint applies to movement and teleportation. Shroud applies to the first attack against him each round only if in dim/dark and unsuppressed at that attack; track first attack even in bright light. Radiant damage, light spells and Alistair suppress as written. Ordinary illumination restricts Shadow Step destinations, not damage. Shadow Step requires visible dim/dark origin and destination within 30 ft., legal Large footprint, no exit. Spectral Terror phasing never permits leaving arena. Fear at L1–2 unlocks one-target Dread Gaze until end of target's next turn; normal repeat saves at L5+.

Night's Grasp: clearly mark fixed visible point within 60 ft.; resolve occupants at next boss turn start, Dexterity save, damage and restraint as scaled. Do not move marker to follow heroes. Target or adjacent ally spends action on Strength or Dexterity check versus boss DC to free target. Remove on defeat. Recharge only on subsequent turns after resolution. Harvest: initiative 20 resolve previous nonoverlapping circles then mark new ones if active; each radius 10 ft., within 60 ft. Use legal visible warning zones and preserve retreat opportunities where possible. Grasp is independent of Essence exposure cap; no extra hazard damage.

Legendary budget replenishes at boss turn start; legendary attack limit resets at combat round start. Spend at most one option at end of another creature's turn. Move half speed or Shadow Step costs one; single claw costs two at T2/T3, maximum one legendary attack per combat round, never against lone conscious hero. No extra Essence action. Track empowered hit across all claws, aura/hazard damage exposure separately per hero, hard control target and per-round healing. Use only one active summoned undead, no recursive summons. Copies use 2014 Mirror Image: with three copies redirect on d20 6+, two on 8+, one on 11+; duplicate AC 10 + current Dex modifier (tier fallback per power note), hit destroys copy, no independent actions or positions. Suppression removes copies, restoration does not recreate them automatically.

| Selected type | Counterplay |
|---|---|
| Dread | Leave aura, Wisdom save, suppression. |
| Corruption | Necrotic resistance, suppress before empowered hit. |
| Frenzy | Protect wounded heroes, suppress critical healing. |
| Decay | Constitution save or suppress before healing. |
| Suffering | Radiant finishing damage, critical hit or suppression. |
| Terror | Charisma save, applicable protection/expulsion, suppression. |
| Witchcraft | Spread out, applicable cover, suppress spell-save advantage. |
| Mortality | Respect extended reach or suppress. |
| Madness | Leave aura, psychic resistance or suppression. |
| Despair | Charisma save, teamwork or suppression. |
| Annihilation | Spread out, saves and applicable resistances. |
| Undeath | Defeat summon or suppress to dismiss. |
| Malice | Ranged attacks, lightning resistance or suppression. |
| Torment | Constitution save, condition protection or suppression. |
| Trickery | Mirror Image adjudication or suppression. |
| Fear | Fear immunity, Wisdom save or suppression. |
| Deception | Intelligence save, psychic resistance or suppression. |
| Mischief | Attack outside aura or suppress. |
| Harvest | Leave warning circles or suppress before eruption. |
| Regeneration | Fire/acid or suppression before boss turn start. |

Per round one empowered hit, one qualifying damaging aura/hazard exposure per hero, healing cap L/2L/3L by tier (T1/T2/T3), capped at missing HP and individual effect limits. Track actual healing in order, not requested amount; Undying Resilience return is separate. One hard-control target at a time; lone conscious hero gets existing half-speed/no-reactions substitute for possession/paralysis/incapacitation. Conditions do not stack; no instant death or extra attacks on unconscious heroes. All limits remain in [[Umbraeth Essence Powers]].

### Alistair's trust snapshot

| Trust | Participation |
|---|---|
| Devoted +6…+10 | One support each round from start; once per fight a second different support in same round. Light weakness revealed at start. |
| Trusted +3…+5 | One support each round from start; light weakness revealed first time below half HP. |
| Neutral −2…+2 | No aid before first time below half HP; then one support each round and light revelation. |
| Distrustful −5…−3 | One compelled Eldritch Blast in round 1, then collapses. |
| Hostile −10…−6 | One compelled Eldritch Blast in each of rounds 1–2, then collapses. |

Support choices: free one hero from Night's Grasp; end one frightened condition; suppress Shroud of Shadow until end of Umbraeth's next turn. Choose one useful effect at his initiative; if no useful target, skip. Extra Devoted aid is different and spent only when used. Light revelation: radiant damage against Umbraeth doubles from trigger until same initiative in following round (at combat start until start of round 2); does not stack with itself. Compelled blast +7 to hit, H d10 force against a conscious hero; no additional attacks, full warlock stat block or independent spellcasting. If no conscious hero remains, skip blast. No final resurrection through Alistair.

Optional dialogue: Devoted — “You have given this house hope.” Trusted — “I shall help wherever the binding permits.” Neutral before Fracture — “There are limits to what I am permitted to do”; afterward — “The binding weakens. Now, honored guests!” Distrustful — “I warned you that the house would demand its price.” Hostile — “I am bound to obey.” No extra mechanical aid. At initiative 10 use only listed support/blast; no full NPC spell list, multiple beams or Agonizing Blast. Light revelation doubles radiant damage for the existing one-round window; no stacking or permanent vulnerability.

### Shadeclaw

Once per final fight, independent of trust, when damage would reduce a living hero with at least 1 HP to 0, Shadeclaw intervenes and hero remains at 1 HP. This is not healing and ignores Rotting Touch. No failed death saves caused by that prevented drop; other effects of the hit still apply. Shadeclaw vanishes, returns at dawn only on victory. No independent attacks, extra solo aid or repeated sacrifice.

> Shadeclaw darts between the hero and the shadow. An image of a warm hearth and a handful of candy fills their thoughts. When the light fades, he is gone. The hero is still standing.

Record the single encounter-wide use, not one per hero. No further solo aids, independent attacks or resurrection.

### Defeat and endings

At 0 HP first resolve active Undying Resilience if applicable. Radiant damage or critical hit bypasses without spending an attempt; suppression also prevents the attempt. Otherwise spend one available attempt on Constitution save DC 5 + damage taken; available Legendary Resistance may convert a failed save, spending that resource too. Success leaves 1 HP and retains phase flags and spent resources. If no return occurs, Umbraeth is defeated. Remove pending hazards, summoned allies, possession and curses. No post-defeat legendary actions or clock advance. All confirmed hero deaths use ordinary death rules; if all heroes die first, permanent failure. Surviving heroes may use permitted normal magic, but no Alistair sacrifice after summoning. Follow [[Story & Rules/Storyline|Storyline]] for released souls, fading marks, Alistair's trust-dependent ending and dawn awakening. Do not expose secret endings in Player's Guide.

At the end of each completed unresolved round, advance 30 mansion minutes. Narrative signals: round 2 (1 AM) candles flicker; 4 (2 AM) portraits tremble; 6 (3 AM) voices echo; 8 (4 AM) window color changes; 10 (5 AM) warn dawn approaches; 11 (5:30 AM) announce final round. At end of round 12 (6 AM) undefeated boss means permanent failure. Victory during round 12 before its clock advance succeeds. No real-time deadline, extra damage, checks or movement/spell duration changes. Use normal six-second combat rounds. Check confirmed total death separately from unconsciousness/stabilization; no final Alistair resurrection or standard-lair reward.

### DM record

- Locked L/H/tier; base/current HP, AC, attack, DC, legendary uses/resistance; trust; Shadeclaw used.
- Five selected types, bottles by type, active/suppressed expiry, limited uses, pending hazards, copies, summons.
- Combat round; empowered hit used; per-hero exposure; healing budget spent; hard-control target; phase flags.
- Final clock; outcome and surviving heroes.

VTT v0.4 computes base statistics. This runbook, cross-power budgets, suppression, phase flags, NPC actions and final clock are DM-adjudicated unless implemented separately. No runtime automation or balance testing is claimed.

---

## Campaign endings — read aloud and close

Canonical source: [[Narrative and Endings]].

**VTT checkpoint:** Verify the ending condition in the tracker before confirming it. Read the matching ending below, reconcile the final ledger, save the game and record any unresolved balance observations. Never reset a completed night merely to show another ending.

DM-only companion to [[Story & Rules/Storyline|Storyline]], [[00 Start]] and [[Umbraeth Final Encounter]]. Preserve original lore and encounter mechanics. The following optional narration supplies transitions and fallback clue props, not new rewards or mandatory checks.

### Revelation gates

Use the highest reconciled unique bottled milestone, capped at five, not the door number or number of kills. Deliver each clue once in order at reunion. A replacement bottle does not repeat a previously awarded milestone. If several milestones are achieved together, deliver all newly earned clues in sequence. Do not announce an identity or date before its gate. Atmospheric hints may precede the revelation but must not confirm it.

| Milestone | Required clue | Information available afterward |
|---|---|---|
| 1 | Drevan family portrait, 250 years old | Alistair was the family's son. |
| 2 | Diary about Mara's fever and the cellar voice | He bargained to save his sister. |
| 3 | Blood contract requiring five evils | His binding and need for the heroes. |
| 4 | Child's voice saying "Trick or treat..." and candy bag dated 1952 | Former guests became monsters; marks foreshadow the heroes' fate. |
| 5 | Note inside Grandfather Clock | His fear of failure and indirect assistance throughout the night. |

Do not invent a specific fate for Mara beyond the established bargain and Alistair's hope of reunion. Do not add required checks, trust gates or another expedition to obtain missed clues. The childlike props and voices already present in lairs are foreshadowing, not proof of the guests' origin. Before milestone four, avoid explicit confirmation. If containment and sacrifices are settled only at reunion, use a recovered object or an echo of the defeated creature there. Deliver clue five at the hall clock regardless of the destination.

### Lair narration and fallback props

The existing lair scenes take priority. The numbered column is the Devil's Die result, which is also the lair's filename number. Use the optional prop only to carry the next eligible clue (1–4), or recover it to the hall. The actual clue content remains the canonical portrait, diary, contract or candy bag. These props confer no new mechanical benefit.

| D20 | Lair | Optional clue location | Gentler atmosphere |
|---|---|---|---|
| 1 | Banshee Phantom Courtyard | Beneath a lantern or beside a recovered locket | Wind carries a distant song through the courtyard. |
| 2 | Vampire Lair | Letter-lined coffin | Pale dancers circle a candlelit chamber. |
| 3 | Werewolf Hunting Grounds | Hunting lodge trophy wall | Old lanterns sway under an enormous moon. |
| 4 | Mummy Cursed Tomb | Loose wrapping or chamber recess | Dry dust drifts across ancient stone. |
| 5 | Zombie Graveyard | Mausoleum or crypt inscription | Costumed figures wander through the mist. |
| 6 | Ghost Haunting Chamber | Drawing or music-box paper | A rocking horse moves without a rider. |
| 7 | Witch Ritual Chamber | Spellbook or concealed marginalia | Labeled ingredients bubble beside a cauldron. |
| 8 | Grim Reaper Crossroad | At the standing headstone in the south-east court | Four roads vanish into moonlit fog. |
| 9 | Haunted Doll House | In the east cabinet | Porcelain dolls turn toward an empty chair. |
| 10 | Headless Horseman Haunted Stable | Folded paper in the tack room | Hooves echo from an apparently empty stable. |
| 11 | Demon Inferno Pit | A sheltered recess away from the flames | Embers rise through a cavern of glowing stone. |
| 12 | Skeleton Bone Crypt | On the altar slab | Loose bones rattle in a silent crypt. |
| 13 | Frankenstein Lab | A laboratory notebook | Instruments flicker and a shape stirs under a sheet. |
| 14 | Ghoul Cold Storage | A tag at the south station | Frost covers the doors and a distant scrape echoes. |
| 15 | Goblin Barracks | A misplaced satchel | Small voices argue over a pile of trinkets. |
| 16 | Scarecrow Field | A folded scrap on the shed porch | Straw figures sway although the wind is still. |
| 17 | Sinister Clown Tent | In the south-east prize booth | A spotlight sweeps across an empty ring. |
| 18 | Black Cat Library | A loose page between books | Books turn their own pages as a cat watches. |
| 19 | Pumpkin-Headed Monster Patch | On the west crate | Lanterns turn to follow the passing heroes. |
| 20 | Troll Cave | Beneath an abandoned bundle | Heavy footsteps echo beyond the cavern bend. |

On repeated visits describe one visible sign of recognition, such as a scar or an altered greeting. Do not add combatants, damage or penalties beyond approved repeat rules. For merged destinations narrate simultaneous arrivals without changing group membership or reward quantities.

### Umbraeth's manifestation

Describe only the five selected bottled types as empowered motifs, not every type collected or absorbed. These optional images do not add abilities or change existing art.

| Essence | Motif |
|---|---|
| Dread | A hollow chorus whispers behind his eyes. |
| Corruption | Dark crimson veins flicker under his shadow. |
| Frenzy | His claws twitch with restless energy. |
| Decay | Dust falls from cracked, ancient bindings. |
| Suffering | His silhouette struggles to remain upright, then reforms. |
| Terror | His outline blurs like a reflection in mist. |
| Witchcraft | Arcane symbols orbit his crown. |
| Mortality | A spectral blade glimmers along his arm. |
| Madness | Reflections of his face move out of sync. |
| Despair | A mournful echo follows his voice. |
| Annihilation | Embers rise from his shoulders. |
| Undeath | Bone-shaped shadows gather at his feet. |
| Malice | Brief sparks trace his limbs. |
| Torment | A hungry whisper emerges from the dark. |
| Trickery | False silhouettes split from his outline. |
| Fear | His gaze resembles a lantern in an empty field. |
| Deception | A painted smile flashes across his face. |
| Mischief | Catlike eyes appear in his shadow. |
| Harvest | A twisted vine and orange glow frame his crown. |
| Regeneration | Cracks in his silhouette briefly close. |

Use the original summoning narration first. At the first threshold below half HP, describe the trapped voices becoming audible; apply only the existing trust effects. At or below one-quarter HP, describe the mansion trembling. No extra attack, HP pool or newly unlocked power. When a selected bottle is smashed, briefly describe its matching motif fading; follow the actual suppression rules.

Optional dialogue:
- Manifestation: "Every guest leaves something behind. Tonight, you have brought me five."
- Fracture: "You think these walls are stone? Listen to them."
- Final hour: "The house remembers. The house will not let you go."

### Outcome decision

Use the existing final encounter victory test, including active Undying Resilience. Confirmed total party death, failure to summon at midnight, or failure to defeat Umbraeth before dawn ends the campaign permanently. Apply the approved twelve-round dawn countdown in [[Umbraeth Final Encounter]]. Resolve victory or confirmed total death before advancing the final clock; victory in round twelve before its end-of-round advance succeeds.

#### Victory

> The shadow breaks apart. From every crack in the mansion, lights drift upward like lanterns released into the sky. The voices that once cried from the walls are laughing now. The marks on your hands fade. For the first time tonight, the house is silent.

At Trusted or Devoted, Alistair ages 250 years in a heartbeat, smiles and says, "Mara, I'm coming." He leaves dust and his gold pocket watch. At Neutral, Distrustful or Hostile, he walks out into the sunrise without speaking. Use the trust snapshot at summoning; do not add a final dialogue check.

At dawn surviving heroes wake on the porch of a burnt-out ruin in their costumes, with full candy bags and an empty vial or harmless shard. Shadeclaw returns if he sacrificed himself. Absorbed benefits and corruption marks fade; one harmless trace may remain. Do not turn this epilogue into an automatic resurrection of confirmed dead heroes, a new reward roll or a mechanical item grant beyond established rules. Invite each surviving hero to describe one memory or harmless trace.

#### Midnight failure (insufficient distinct bottles)

> The twelfth chime falls silent. The altar remains empty of the power it needs. The doors disappear one by one, and the portraits turn toward you. When the clock begins ticking again, the hall looks as it did when you arrived. Only now, your faces are on the walls.

#### Final battle failure or total party death

> The last light in the hall fades. The mansion settles into silence, then the clock begins to tick again. It is seven o'clock. The front door opens to another group of Halloween guests. From the wall, a familiar portrait watches them enter.

These are alternate presentations of the established permanent trapped-souls ending. Do not grant a retry, extra expedition, free resurrection or continued player control as monsters. The new guests are a sequel hook only. Preserve prior deaths; no additional mechanical consequences are introduced by the narration.

### Expanded ending runbook

The boxes in this runbook are longer versions of the short boxes under Outcome decision. For each outcome read one version, not both. Longer version for victory: Liberation, Alistair's fate, Shadeclaw, then Dawn awakening. For a failure: the matching Midnight failure, Dawn failure or Confirmed total party death box, then the Eternal portrait closing scene. Finish with the Final DM record.

#### Outcome order

Resolve events chronologically. During expeditions, complete eligible death recovery and full reunion before checking the midnight bottle requirement; never grant an eleventh expedition. At midnight fewer than five distinct bottled types, or failure to summon, means permanent entrapment. During the finale, resolve ordinary damage, death, Shadeclaw and eligible Undying Resilience (including Legendary Resistance) before declaring victory or advancing the clock. Confirmed total party death before victory ends the campaign; unconsciousness or stabilization alone does not. Victory during round twelve before its final advance succeeds; undefeated Umbraeth at 6 AM means permanent failure. No additional victory roll, ritual check, surprise attack or extension.

#### Liberation

> Umbraeth staggers. His five manifestations flicker and disappear. Cracks spread across his enormous shadow. Hundreds of voices emerge. His claws dissolve before finding their mark. From the portraits, carved doors and cracks in the stone, glowing figures rise. Children in costumes from decades long past smile. For the first time in centuries, the mansion echoes with the laughter of children finally going home.

After confirmed victory remove pending hazards, summons, possession and dependent curses. The twenty doors become motionless, portraits empty, unnatural clock ticking ceases, altar and Devil's Die lose their glow, chandelier burns normally, and enchanted candy energy dissipates. Morning light reaches the northern window and the front door opens at dawn. These are narrative transformations, not additional objectives or mechanical effects.

Use a few familiar costume echoes from completed encounters: Banshee song becoming laughter; Vampire cape; Werewolf mask; Mummy bandage; Zombie torn costume; Ghost sheet; Witch pointed hat; Grim Reaper costume scythe; Haunted Doll porcelain doll; Headless Horseman pumpkin helmet; Demon costume horns; Skeleton painted suit; Frankenstein green makeup; Ghoul forgotten candy bag; Goblin pointed ears; Scarecrow straw sleeves; Sinister Clown face paint; Black Cat ears; Pumpkin-Headed Monster carved pumpkin; Troll oversized mask. These are optional visual echoes, not newly established named identities or dates.

#### Alistair's fate

Use locked summoning trust, without a final check or adjustment.

**Trusted or Devoted:**

> Alistair's hands tremble. His hair turns white and his shoulders lower as the years return to him. For the first time he appears at peace. “Two hundred and fifty years... Thank you, honored guests. Mara, I'm coming.” He fades into dust, leaving a gold pocket watch.

The existing watch is a nonmagical narrative keepsake. Survivors decide who keeps it; no time manipulation or other powers. Mara's fate remains unconfirmed.

**Neutral, Distrustful or Hostile:**

> Alistair straightens his coat, looks toward the empty portraits and walks silently through the front door into the sunrise.

No second battle, betrayal or compulsory confrontation.

#### Shadeclaw and fallen companions

If Shadeclaw sacrificed himself, he returns at dawn on victory:

> A familiar feeling enters your thoughts: warmth, safety, candy. A small shape emerges from the morning mist. Shadeclaw folds his wings and looks toward your candy bags.

If sacrifice unused, optional farewell:

> Shadeclaw settles beside you. He looks toward Alistair, then back at the heroes. A feeling of gratitude enters your thoughts.

Leave his later destination open; no automatic familiar ownership. Failure grants no guaranteed return or rescue.

Conscious, stable unconscious and unstable living heroes remain survivors; resolve ordinary death saves, stabilization and permitted aid as applicable. Confirmed dead heroes are not revived by victory. Previously resurrected living heroes participate normally. No new Alistair resurrection opportunity after summoning. Allow optional remembrance of fallen companions without defining their afterlife.

#### Personal transformations and campaign closure

Use each survivor's actual absorbed types and corruption marks from [[Essence]] and [[Essence Collection and Corruption]], not all collected or summoned types. Describe each fading mark; allow one harmless cosmetic trace chosen from their actual marks, or none. All absorbed Essence mechanical powers expire on victory. At campaign conclusion end personal Treat modifiers and shared Trick penalties; preserve the completed record of ordinary advancement, character equipment and prior decisions. Remaining bottles provide only harmless evidence in the victory epilogue, not continuing magical inventory. These campaign-end effects do not alter combat or create an early reset. Failure remains terminal; no exported benefits for trapped characters. No extra reward rolls, XP, milestone levels or equipment grants.

#### Dawn awakening

> You awaken to the warmth of sunlight. The cold stone floor and carved doors are gone. You are on the porch of a burnt-out ruin, wearing your Halloween costumes. Beside each of you rests a full candy bag. Inside is a small piece of glass: an empty Essence vial, or a harmless shard. You remember everything. Halloween night is over.

Costumes and harmless props are epilogue imagery, not deletion of recorded character equipment. No transformation roll.

Invite each surviving player to describe their first observation, strongest memory, physical evidence, optional harmless trace, words to companions and what they do when leaving. No compulsory answers, checks or additional rewards.

#### Midnight failure

> The clock strikes twelve. Empty hollows remain in the altar. Alistair opens his mouth but no words emerge. The carved doors disappear. Reflections appear in the empty portrait frames. When the clock begins ticking again, you can no longer move.

Use only after full final expedition reconciliation and inability to summon; no emergency replacement bottle, extra containment attempt or additional expedition.

#### Dawn failure

> The first morning light appears behind the window. Then the grandfather clock strikes six. Umbraeth straightens. “You were so close.” The light disappears. Every candle goes out. The portraits turn toward you.

Use after twelve completed unresolved final rounds. No extra turn or extension.

#### Confirmed total party death

> The final light disappears. The mansion falls silent. New portraits appear along the walls, their occupants wearing familiar costumes. The clock begins ticking again.

Use when all heroes have confirmed deaths under existing rules, not merely unconsciousness. Preserve prior deaths.

#### Eternal portrait closing scene

> It is seven o'clock. Halloween night. The front door opens. Another group of trick-or-treaters enters. A familiar voice welcomes them: “Welcome, honored guests. We have been expecting you for a very long time.” From the portraits you watch them enter. No sound escapes. The Devil's Die waits upon the altar.

All failure presentations lead to permanent entrapment. This sequel hook is not a retry or continued player control.

#### Final DM record

Record outcome and reason, expedition rounds, final combat rounds and clock, starting heroes, surviving and confirmed dead heroes, locked final level and trust (if summoned), five selected types, delivered clues, Shadeclaw sacrifice/return, each surviving hero's fading marks and optional trace, keepsakes, memorable decisions and unresolved playtest observations. Mark the run concluded; no additional expedition rewards or clock changes.

### Safety and tracking

Offer the gentler scene description whenever requested. No change to a mechanic is required to soften narration. Avoid revealing the whole DM reference or unused endings to players. Record clue delivery, final selected types, trust snapshot, outcome reason, surviving and confirmed dead heroes, and Shadeclaw's sacrifice status. This note adds optional dialogue and staging only; no runtime automation or playtesting is claimed.

---

## Reference desk and maintenance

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
