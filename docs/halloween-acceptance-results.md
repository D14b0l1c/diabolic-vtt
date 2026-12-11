# Halloween integration: acceptance results

- Date: 2026-12-10
- Setup: a disposable server from [halloween-test-plan.md](halloween-test-plan.md), Halloween campaign, empty data folder, no DM passphrase. One DM tab and two player tabs on separate origins. Heroes, made with the Quick builder: Corvin Ashby (Player One, Fighter 1) and Wren Hollowell (Player Two, Rogue 1).
- Code tested: `dev/vtt-halloween-integration` with the campaign content of `campaign/halloween-integration`.

## Phase 5: maps

### Summary

| # | Check | Automated | Browser |
| --- | --- | --- | --- |
| 1 | Artwork, all 21 rooms | `halloween-maps`, `shipped-room-setups` | PASS |
| 2 | Grid | `halloween-maps` (grid), `map-grid`, `arrival-rows` | PASS |
| 3 | Walls, doors, windows, passages | `halloween-maps` (doors, walks), `campaign-play-through` | PASS |
| 4 | Light and darkness | `halloween-maps` (light), `room-light-state-play`, `darkness-doors-play` | PASS |
| 5 | Hidden, secret and locked doors | `halloween-maps` (door kinds, hidden Essence), `darkness-doors-play`, `door-kinds`, `player-doors` | PASS |
| 6 | Sealed exits | `lair-sealed-exits`, `lair-exit-seal-play`, `campaign-play-through` | PASS |
| 7 | Terrain and hazards | `halloween-maps` (terrain), `terrain-cost`, `hazard-prompt` | PASS |
| 8 | Arrival | `halloween-maps` (arrival), `arrival-rows`, `campaign-play-through` | PASS |
| 9 | Each hero's view and exploration | `sight-broadcast`, `exploration-persist`, `split-party` | PASS |
| 10 | Room interactions | `campaign-content` (room checks), `room-light-controls` | PASS |
| 11 | The Fifth Toll | `halloween-finale`, `campaign-ledger`, `campaign-ledger-panel` | PASS |
| 12 | The villain's battlefield | `halloween-villain`, `halloween-finale` | PASS |
| 13 | All 21 room setups approved | checks 1 to 10 | PASS (see 13) |

### Evidence

#### 1. Artwork: PASS

Each room setup was drawn over its map picture (walls, low obstacles, doors by kind, windows, lights with their dim radius, terrain, arrival squares and grid lines) and compared with the picture, room by room. In all 21 rooms the walls follow the painted walls, doors sit in painted openings or where the note puts an undrawn door, windows sit on painted windows, lights on painted candles, lamps and glows, and the arrival squares on open floor at the entrance the note names. The engine's room check ("Check this room") was run on every saved setup with its arrival squares and terrain: three rooms had problems it says to fix before vision is used, all fixed in the campaign:

- 00 Start: three pairs of low-wall ends a hair apart at the south stairs (gap). The ends now meet.
- 01 Vampire Lair: a wall shorter than a quarter square at the bottom edge of the picture. Removed.
- 06 Mummy Cursed Tomb: three pairs of wall ends a hair apart at the west urns (gap). The ends now meet.

After the fix every room reads "Room check: Ready to switch vision on" on the DM page. The remaining items are advice (enclosed obstacles, sealed exits that are closed doors), which the check does not count as problems.

#### 2. Grid: PASS

`halloween-maps` reads each lair note's size and checks the squares across and the whole rows down on the picture. In the browser every room's grid lay on the painted floor; the Werewolf Hunting Grounds, the one room with a painted grid, keeps its saved alignment and the drawn grid lies on the painted one.

#### 3. Walls, doors, windows and passages: PASS

`halloween-maps` checks every door the note names (place, kind, open or closed), the window count where the note gives one, and walks the room with the movement engine: the arrival squares join up, and the Essence can be reached from them. With vision on in all 21 rooms, Player One's view in each room showed only what the hero could see from the arrival squares; door markers appeared on the doors in reach.

#### 4. Light and darkness: PASS

The light level of every room matches its note (dark: 01 and 03; bright: 09 and 10; the rest dim), the rooms with no painted light have none, and the named lights in 11, 13 and 19 have the note's bright and dim feet. In the browser, Player One in the dark 01 Vampire Lair saw only the candle-lit spots; in 03 the lit lane below the north opening; in dim rooms what line of sight allowed.

#### 5. Hidden, secret and locked doors: PASS

`halloween-maps` checks that the six darkness-only doors of 01 and the one of 03, the two secret doors of 08 and the one of 15 are where the notes put them, that no other room has a hidden, secret or locked door, and that the Essence behind a hidden door cannot be reached while the door is closed. In the browser, Player One standing in the dark at 03's south gap saw the alcove's darkness-only door with a door marker, opened it, and the open state was saved for the room. On the DM page the two secret doors of 08 show with white-centred markers; the player's page showed neither marker nor the rooms behind them. The Start hall's front door is the only locked door.

#### 6. Sealed exits: PASS

In 08 Goblin Barracks the DM built a Goblin encounter (3 Goblins, hidden). Moving the party to the hall was refused: "The mansion pulls you back. You must defeat the monsters before you can leave." With the three Goblins at 0 hit points the same move worked.

#### 7. Terrain and hazards: PASS

In 04 Zombie Graveyard Player One walked up the south lane into the central grave: "You moved 10 feet (12 feet of movement through difficult terrain); this ground is difficult terrain." On to the dark pit: "You moved 12 feet; this ground is hazardous." The lava of 09 is outside the low walls of the arena and its walkways, so walking heroes cannot enter it, as the note says.

#### 8. Arrival: PASS

`halloween-maps` checks that the arrival squares of every room are on the columns and rows its note names, are not in a hazard and join up. In the browser the party, sent to each of the 21 rooms, stood on those squares (for example 05: column 10, row 3, below the barred doorway; 01: columns 17 and 18, row 33, in the south passage).

#### 9. Each hero's view and exploration: PASS

In the dark 01 Vampire Lair, Wren Hollowell walked up the south passage to row 25 while Corvin Ashby stayed at row 33. Wren's player saw the west parlour's candles and the passage; Corvin's player saw only the south passage. A move into a wall was refused ("A wall is in the way.").

#### 10. Room interactions: PASS

In 04 the DM's room check list offered the room's own checks from `room-checks.json`: Open Graves, Escape grave, Funeral Bell, Costume distraction, Shifting headstone, and Bottle the Essence. In the hall the DM's Room lighting put Light 1 out ("2 of 3 lit. Room lighting updated.") and lit it again. Player One standing at the hall's front door was told "This door is locked." when trying to open it.

#### 11. The Fifth Toll: PASS

The DM rang the toll from the Campaign tracker with five types bottled and the party in 05 Witch Ritual Chamber. After the confirm, every screen (the DM and both players) showed the toll: five bells, the five lights gathering, "The Grandfather Clock strikes midnight.", gone after six seconds or on a click, and not shown again after a reload. The clock read 12:00 AM, both heroes stood in the hall, the monster level was locked, the trust slider was frozen, and the tracker listed the five types. A second toll is refused ("The Fifth Toll has already rung."), also after a server restart.

#### 12. The villain's battlefield: PASS

After the toll Umbraeth stood hidden at the altar on the central rug (columns 16 to 17, rows 15 to 16, just north of the altar token the lair note places at column 16, row 17), on open floor; the players did not see him. The DM's tracker listed his five powers at the summoning tier, read from the campaign's power note (for example "Aura of Dread (Dread): 10-ft aura", "Undying Resilience (Suffering): 1 attempt"). Victory was refused while he stood ("Victory comes when the summoned villain is down.") and offered once he was at 0 hit points.

#### 13. All 21 room setups approved: PASS

Checks 1 to 10 passed for every room, the room check reports no problem anywhere, and the three setups that had problems were fixed on `campaign/halloween-integration`. The approval is recorded in the decisions below.

## Decisions

Each question was put in one paragraph, without names, and the answer was checked against the campaign notes before it was applied. All are owner approved ChatGPT recommendation, 2026-12-10.

| # | Question | Answer | Applied |
| --- | --- | --- | --- |
| D1 | The Fifth Toll: a DM button enabled at five distinct bottled types with no fight running; after a confirm a short skippable overlay on every screen, the clock at midnight, every hero in the hall, monster level and trust locked, the villain placed hidden at the altar; a midnight-failure button when the last round ends with fewer than five types. | Accept, with changes: record the five summoning types permanently, and never let it ring twice, also after a reconnect or a restart. Don't start combat automatically. The DM keeps the narration. The midnight failure is confirmed by the DM. | `fifthToll` and `campaignEnd` (engine/campaign-ledger.js); the toll overlay (client/campaign-ledger-panel.js). |
| D2 | What Phase 6 needs from the app for each item: DM adjudication with the existing tools and notes, or a small feature. | Candy per hero (gained, eaten with its d20, lost at death); an Essence ledger (each Essence, its holder, bottled, absorbed or destroyed; duplicates never count twice); absorbed powers shown and ended when the villain falls; death clears candy and absorbed powers, and the DM controls revival; the villain's card lists the powers of the five summoning types; DM-confirmed endings (victory once the villain is down, midnight failure, final battle failure); the reset clears all of it. Trust stays the secret slider and is frozen at the summoning. Narrative and complex powers stay with the DM. | The campaign ledger, below. |
| D3 | The campaign's art: were any of the monster portraits and tokens, the 21 maps, the two NPCs, the villain or the cover sourced, copied, traced or adapted from someone else's work rather than generated by its own image tool? Every image for this campaign must be its own new image. | No third-party source was identified for any of them. The generation history of every older file cannot be fully verified; the Vampire ballroom map is confirmed as generated. The rule is accepted for all future images, and any image later found to be external is replaced. It recommends a provenance register (file, subject, date, prompt). | No image named, so nothing replaced. The project's chat list was read for the chat where the art was made; none is titled for it. |
| D4 | Are Phases 5 and 6 complete, and are all 21 map configurations approved? (one-paragraph summary of what was verified, fixed and ticked, the shortened browser night, and the suite count) | Complete: Phase 5 13 of 13, Phase 6 17 of 17, all 21 map configurations approved, no known defect. Qualifications that do not block: a continuous multiplayer night belongs in Phase 11; DM adjudication of aid, powers and candy modifiers is within scope; document the two skipped tests (done above); the art provenance rule still applies going forward. Halloween features freeze; later changes are defects, balance and compatibility. | Owner approved ChatGPT recommendation, 2026-12-10 |

The hidden doors of 08 and 15 were not asked about: their notes say the DM reveals the door once the heroes darken it ("Reveal that secret door"), which is what the shipped setups do (`secret`), while 01 and 03 are dark rooms where the engine reveals darkness-only doors itself.

## Phase 6: campaign

### Summary

| # | Item | Automated | Browser |
| --- | --- | --- | --- |
| 1 | The Devil's Die | `expedition-*`, `lair-groups`, `campaign-play-through` | PASS |
| 2 | Trick-or-Treat | `campaign-ledger` (candy table), `halloween-finale` | PASS |
| 3 | Candy, consumption and buffs | `campaign-ledger`, `campaign-ledger-panel`, `halloween-finale` | PASS |
| 4 | Monster scaling | `scaling`, `campaign-play-through` | PASS |
| 5 | Encounter generation and merged groups | `lair-groups`, `campaign-play-through` | PASS |
| 6 | Repeat visits | `repeat-visits`, `lair-twists` | PASS |
| 7 | Essence collection, inventory and consumption | `campaign-ledger`, `halloween-finale` | PASS |
| 8 | Essence powers and their end | `campaign-ledger`, `halloween-finale` | PASS |
| 9 | Clock and progression | `campaign-ledger`, `halloween-finale`, `expedition-*` | PASS |
| 10 | NPC aid and trust | `halloween-finale` (trust frozen) | PASS |
| 11 | Death and revival | `campaign-ledger`, `halloween-finale` | PASS |
| 12 | Summoning requirements | `campaign-ledger`, `halloween-finale` | PASS |
| 13 | The villain's combat and Essence powers | `campaign-ledger-panel`, `halloween-villain` | PASS |
| 14 | Endings and failure | `campaign-ledger`, `halloween-finale` | PASS |
| 15 | Campaign reset | `halloween-finale`, `note-display` | PASS |
| 16 | End-to-end playtest | `campaign-play-through`, `halloween-finale` | PASS (shortened night; see 16) |
| 17 | Integration and balance defects | whole suite | PASS |

### Evidence

#### 1. The Devil's Die: PASS

With both heroes in Group 1 the DM rolled: "Group 1 → door 4", with 06 Mummy Cursed Tomb, three Mummies and twist 1 shown only to the DM. Sending the group through the door put both heroes in the lair, and building the encounter placed three hidden Mummies (25 hit points each at L 1). After round 10 the die is refused: "All 10 expedition rounds are played: the Devil's Die is not rolled again."

#### 2. Trick-or-Treat: PASS

In the tracker's Heroes list, "Candy roll" for Corvin Ashby rolled d4 4, d20 11, which is Candy of Charisma, and then d4 2, d20 18, Candy of Power. Every screen was told: "🍬 Corvin Ashby: d4 4, d20 11 → Candy of Charisma." "Hidden Treat" for Wren Hollowell rolled one Treat with no d4 (d20 15, Candy of Protection). Typed dice d4 1, d20 15 gave Trick of the Wrapper, and the tracker showed "Tricks on every monster: -1 AC". A die out of range is refused ("A d4 roll is 1 to 4."). The rows come from `content/candy.json`, which repeats the campaign's tables.

#### 3. Candy, consumption and buffs: PASS

Each hero's Treats are counted and totalled ("2 +1 CHA, +1 to attack"), and so are the shared Tricks. Under Campaign, Player One saw its own hero's line ("Corvin Ashby: 2 candy · carries Dread, Frenzy", from before candy became Trick-or-Treat rolls) and no other hero's. The Treat totals and the shared Tricks in a player's state are checked by `halloween-finale`. A confirmed death took the hero's Treats ("2 Treats ... lost"); the shared Tricks stayed. As decided (D2), the DM applies the bonuses; the tabletop keeps the totals.

#### 4. Monster scaling: PASS

The monsters were built at the locked level: Mummies at 25 hit points, AC 12, +4 to hit, and Skeletons at 18 hit points, AC 13, both at L 1. They match `scaling` and the lair notes' scaling.

#### 5. Encounter generation and merged groups: PASS

With the heroes in Groups 1 and 2, the DM rolled until both groups rolled door 12 (07 Skeleton Bone Crypt). The lair showed both groups. Building it placed one Skeleton per group's d4 (2 in all), and both heroes went in together.

#### 6. Repeat visits: PASS

The party cleared 07 and went back to the hall, then the clock struck round 2. A new lair group then opened 07 again. The visit count went from 1 to 2, and the twist moved from those used before (rows 0 and 1) to a new one (row 2, Skull choir), with four Skeletons.

#### 7. Essence collection, inventory and consumption: PASS

The DM added Essences from the tracker's Essence ledger: Annihilation bottled by nobody; Dread and Frenzy carried by Corvin Ashby; Corruption carried by Wren Hollowell; Decay absorbed by Wren Hollowell. The unique count read 4 and the clue count unlocked 4. Absorbing a type a hero already has is refused. A spare Dread bottle was sacrificed to revive a hero. The ledger showed it as smashed, and the count stayed at 4 because another Dread bottle remained. A game saved before the ledger keeps its bottled types (`campaign-ledger`).

#### 8. Essence powers and their end: PASS

Absorbed powers are listed per hero in the tracker and to that hero's player. They fade at a confirmed death and at the victory. After the victory the ledger held no absorbed power, and the one that had been absorbed showed as faded.

#### 9. Clock and progression: PASS

At 12:00 AM the Devil's Die button is disabled and the server refuses a roll. With fewer than five types and no summoning the tracker offers "Midnight failure"; confirming it posted "🕛 The twelfth chime falls silent. The altar stays empty." to everyone and closed the night. The ending survived a server restart.

#### 10. NPC aid and trust: PASS

The secret trust slider works as before and is frozen at the summoning: the toll records it, the slider is disabled, and the server ignores a later change (`halloween-finale`). As decided (D2), Alistair's and Shadeclaw's aid stays with the DM and the trust note.

#### 11. Death and revival: PASS

"Dead" (after a confirm) recorded Corvin Ashby's death. The secret chat said "Corvin Ashby is dead: 2 Treats and no absorbed power lost. Bottles stay with the party". Reviving him with "sacrifice Dread" brought him back at 6 of 12 hit points and smashed that bottle. Revival by magic names no bottle. After the summoning, no bottle can be sacrificed (`halloween-finale`).

#### 12. Summoning requirements: PASS

The toll button is disabled below five distinct bottled types, and the server refuses it too ("The summoning needs 5 different bottled Essences; the party has 4."). With more than five types the DM ticks the five to use. It needs no fight running and rings once.

#### 13. The villain's combat and Essence powers: PASS

See Phase 5, check 12: the villain is placed hidden at the altar at the locked level. His card in the tracker lists the five powers at the summoning tier, from the campaign's power note. The fight itself uses the tabletop's ordinary combat. As decided (D2), the DM adjudicates the powers.

#### 14. Endings and failure: PASS

Victory: refused while the villain stood, then confirmed with him at 0 hit points: "🌅 The shadow breaks apart. Dawn comes to the mansion." Midnight failure: see 9. Defeat: refused before the summoning ("Defeat comes in the final fight, or when every hero is dead."), then confirmed after the toll: "🕯 The last light in the hall fades. The clock begins to tick again." After any ending the ledger refuses changes until a reset.

#### 15. Campaign reset: PASS

Resetting after the victory left the campaign at 7:00 PM with no Essences, candy rolls, deaths or ending, and the heroes were kept.

#### 16. End-to-end playtest: PASS (shortened night)

One night was played through with two heroes and a DM on three screens: the opening candy rolls, the Devil's Die, a lair and its encounter, a merged lair, a repeat visit, Essences bottled and absorbed, a death and a revival by sacrifice, the Fifth Toll, the villain at the altar, and the victory. The midnight failure, the defeat and the reset were also checked. The ten rounds were not all played: the clock was moved on. `campaign-play-through` plays every one of the 21 rooms.

#### 17. Integration and balance defects: PASS

Defects found and fixed:

- the three room setups with gaps (Phase 5, check 1);
- two sacrifice choices that read alike ("sacrifice Dread"; each now names who carries it);
- styles that would have broken two style checks.

The scaling, Trick-or-Treat and Essence numbers are the campaign's own. No balance change was made.

## Full suite

`node --test app/tests/*.test.js` on 2026-12-10: 1926 tests, 1924 pass, 0 fail, 2 skipped. The two skips are not Halloween tests: `server-robustness` skips the save-on-stop case on Windows, which cannot signal a process to stop, and `vision-runtime-server` skips its before-and-after comparison because runtime vision is already on the main branch. Neither covers a Phase 5 or Phase 6 item. The campaign tests read `content/candy.json` and the hall's villain spot from `campaign/halloween-integration`, so that branch merges first.
