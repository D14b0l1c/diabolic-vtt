# Phase 1 browser acceptance: results

- Date: 2026-12-10
- Commit tested: `aae0012` (Merge dev/vtt-active-effects)
- Setup: a disposable server from [phase-1-test-plan.md](phase-1-test-plan.md), Halloween campaign, empty data folder, no DM passphrase. One DM tab and two player tabs on separate origins. Heroes: Brann Ironvale (Player One) and Mira Quickstep (Player Two).
- Regression suite, run once after the browser checks: 1739 tests, 1737 pass, 0 fail, 2 skipped.

## Summary

| # | Check | Result |
| --- | --- | --- |
| 1 | Character builder | PASS |
| 2 | Equipment and inventory | PASS, with one rules gap (hands) |
| 3 | Spells | PASS |
| 4 | Split party | PASS, with one DM page bug (silent room refusal) |
| 5 | Combat | PASS |
| 6 | Conditions | PASS |
| 7 | Active effects (API) | PASS; no DM page control exists |
| 8 | Lighting | PASS |
| 9 | Doors | PASS for doors and the exit seal; windows, terrain and hazards NOT TESTED |
| 10 | Fog and exploration | PASS |
| 11 | Persistence | PASS |
| 12 | Backups | PASS |

## Evidence

### 1. Character builder: PASS

- Player One, Guided builder: Human Fighter 1, Acolyte, standard array. Human +1 was added to every score (Str 16, Dex 14, Con 15, Int 9, Wis 13, Cha 11). Athletics and Perception chosen; Insight was greyed as already known from the background. Fighting Style: Defense.
- Level 1: 12 hit points. The review page showed the right saves and skills: Str save +6 (trained, +1 from the cloak once attuned), Athletics +5, passive Perception 13.
- Level up to Fighter 2: 20 hit points.
- Multiclass: the class list marked Bard, Paladin, Sorcerer, Warlock and Wizard as "check with your DM" because their ability prerequisites fail. Added Cleric 1 (Life Domain): 27 hit points, hit dice 2d10 + 1d8, no extra skills. The sheet read Fighter 2 / Cleric 1, level 3, and the DM chat said "Brann Ironvale is now level 3: HP 12 → 27".
- Player Two, Quick builder: Rogue 1, 9 hit points, armour class 13.

### 2. Equipment and inventory: PASS

- Starting equipment: chain mail, battleaxe, shield, light crossbow and bolts, dungeoneer's pack. Armour class 19 (16 + 2 shield + 1 Defense).
- Unticking the shield gave armour class 17 and added "Battleaxe (two-handed)" 1d10+3; re-ticking it gave 19 again.
- Cloak of Protection said it does nothing until attuned. After attuning: armour class 20, +1 to all saves, attunement 1 of 3.
- Attacks: Battleaxe +5, 1d8+3; Light crossbow +4, 1d8+2. The sheet noted that chain mail gives disadvantage on Stealth.
- Gap: the battleaxe, the crossbow and the shield can all be marked as held at the same time. Steps: Guided builder, Fighter with starting equipment, tick the battleaxe, the crossbow and the shield as in hand. Expected: a hero has two hands, so one of them should be refused or unticked. Seen: all three stay held and both weapons stay in the attack list.

### 3. Spells: PASS

- Cleric 1 as a multiclass: two 1st-level slots, save DC 11, spell attack +3 (Wisdom), 3 cantrips, 2 prepared spells. Bless and Cure Wounds are listed as always prepared from the domain.
- When the cantrip limit was reached the other cantrips were greyed. Chosen: Guidance, Light, Sacred Flame, Bane, Command.
- The Spells tab listed them. Using a slot showed "1 of 2 left". The hero panel showed "Sacred Flame: target rolls a Dex save, DC 11".

### 4. Split party: PASS (one DM page bug)

- The DM set Groups 1 and 2, rolled the Devil's Die and sent each group in: Brann to 13 Ghoul Cold Storage (3 ghouls), Mira to 20 Pumpkin-Headed Monster Patch (3 pumpkin monsters). Both encounters were built and placed hidden. The DM page showed a "Party split" box with both rooms.
- Each player tab showed only its own room, and neither showed hidden monsters.
- Public chat is shared by the whole table, so Player Two saw Brann's rolls and effect messages. This matches the current design and is noted only.
- Bug: the DM's room select fails silently. Steps: with Mira in a lair whose monsters are still alive and the exit seal on, open the DM Characters tab and change Mira's Room select to another room. Expected: the refusal ("You must defeat the monsters before you can leave") is shown to the DM. Seen: nothing is shown and the select quietly goes back to the old room. Cause: the select's change handler in `app/client/sheet.js` uses `send` instead of `sendTold`, so the server's refusal is never displayed. The move worked once the DM ticked "Lift exit seal".

### 5. Combat: PASS

- "Ask players to roll initiative": the ghouls rolled privately (15, 10, 4); Player One got a banner and rolled 1d20+2 = 12. The player saw "A hidden enemy acts" for hidden monsters.
- Next turn advanced the order and the round counter moved to round 3.
- Monster attack: Ghoul 2 against Brann, 25 against armour class 20, a critical. 13 damage applied; Brann went from 27 to 14 hit points on the player's panel.
- Player attack: Battleaxe +5, damage 1d8+3 = 5. The DM applied 5 to Ghoul 2 (39 to 34) and revealed it.
- Movement past speed is reported, not stopped: "You have moved 35 of your 30 feet", and movement left shows 0. This is the documented design.
- Note: in the Monster combat panel the attacker list starts on the first monster of the room (Ghoul 1, later Pumpkin-Headed Monster 1), not the monster whose turn it is.
- NOT TESTED: a player's natural 20 followed by the player's damage button (whether the dice are doubled).

### 6. Conditions: PASS

- Poisoned on Ghoul 2: the DM's attack read "(disadvantage, dropped 8) ... (disadvantage: poisoned)".
- Poisoned and grappled on Brann: the player's attack read "(disadvantage: poisoned)"; moving gave "Brann Ironvale cannot move: speed 0 (grappled)."

### 7. Active effects through the API: PASS (no DM page control)

- As the DM connection, `effectApply` Shield of Faith (+2 armour class, 10 rounds) and Bless (+1 attack and saves, 2 rounds) on Brann both returned 200.
- An effect with an "add damage" operation was refused with 400 and a reason. A player connection's `effectApply` got 403 `DM_REQUIRED`.
- Brann's attack then read "(disadvantage: poisoned; +1 effect Bless)". A monster attack used armour class 22 ("20 vs AC 22 · Miss") while the DM's typed target field still said 20.
- When the room reached round 3 the chat said "Bless on Brann Ironvale has ended: 2 rounds are up."
- The DM page has no control to add or remove an effect; this was only possible through the API.

### 8. Lighting: PASS

- In 03 Ghost Haunting Chamber (dark) with vision on, Mira at the south entrance saw only the area lit by the room light near the north opening, cut by line of sight.
- With "Carrying a light: Torch", the corridor and floor around her were lit as well.
- With the room light put out from the DM page, only the torch area stayed lit; areas seen before stayed dimmed.
- With the torch set to none and the room light out, nothing was lit; only the dimmed remembered areas showed.
- "Relight" on the DM page brought the room light back on the player's screen at once.
- Earlier, in the dim Ghoul room, putting out Light 1 made no visible change to the player's view; that room's ambient light is dim, so one light going out may not show. Not counted as evidence either way.

### 9. Doors: PASS for doors and the exit seal; windows, terrain and hazards NOT TESTED

- In 20 Pumpkin-Headed Monster Patch, Mira next to the open south door got an enabled "Close door" marker; the far door's marker was disabled (out of reach). Closing it turned the marker into "Open door"; opening it again turned it back.
- A barrel just north of the south door blocks movement ("A wall is in the way."); stepping around it worked.
- Leaving the lair with living monsters was refused ("You must defeat the monsters before you can leave"). After the DM ticked "Lift exit seal", the move to 03 Ghost Haunting Chamber worked.
- NOT TESTED in the browser: windows, difficult terrain, hazards, locked doors, darkness-only doors.

### 10. Fog and exploration: PASS

- In the Ghoul room and the Pumpkin room with vision on, the players did not see areas behind walls and crates.
- In the Ghost chamber, areas Mira had seen stayed shown, dimmed, after the light was put out. The DM's state showed exploration saved for all three rooms with vision on.
- After the server restart (check 11), Mira's tab showed the same explored areas.

### 11. Persistence: PASS

- Before the restart: Brann 14 of 27 hit points, grappled and poisoned; Ghoul 2 at 34 and poisoned; Shield of Faith on Brann (ends at round 10); Ghoul room initiative at round 3 with 4 entries; vision on in three rooms; exit seal lifted for the Pumpkin room; exploration for 3 rooms; 31 chat lines.
- The server was stopped (the port stopped answering) and started again with the same data folder. After reloading and rejoining, every item listed above was the same, and Player Two's view showed the Ghost chamber with its explored areas.

### 12. Backups: PASS

- `POST /api/v1/game/backups` created a manual backup.
- An effect "Backup Probe" was then put on Mira through `effectApply` (200).
- On the DM page's Saved-game backups panel the backup was selected and Restore pressed. The page asked "Restore backup ...? The game now being played is backed up first, then replaced on every screen."
- After the restore the effect list had only Shield of Faith on Brann, and the backup list showed a new "before-restore" backup next to the manual one.

## Bugs and gaps found

1. DM room select fails silently when the server refuses the move (check 4). `app/client/sheet.js` uses `send` rather than `sendTold` for the Room select. **Fixed in `c6c7dbc`**; confirmed in the recheck below.
2. A hero can hold two weapons and a shield at once (check 2). **Fixed in `6db6db0`**; confirmed in the recheck below.
3. The DM page has no active-effect controls (check 7). **Fixed in `583390b`**; confirmed in the recheck below.
4. The Monster combat attacker list starts on the room's first monster rather than the monster whose turn it is (check 5). Minor. **Fixed in `24b9c64`**; confirmed in the recheck below.

No app code was changed for this acceptance run.

---

# Phase 1 browser recheck: results

- Date: 2026-12-10
- Commit tested: `389b842` (Merge dev/vtt-monster-turn-attacker). The player critical-damage check was then run again on the fix branch `dev/vtt-player-crit-damage` (`3ae5ec9`, from `5d6a09a`).
- Browser: Chrome, one DM tab (`localhost`) and two player tabs (`127.0.0.1`, `[::1]`), as in [phase-1-test-plan.md](phase-1-test-plan.md).
- Config: disposable server, `PORT=30742`, an empty `DATA_DIR`, `CONTENT_DIR` the Halloween campaign folder, no DM passphrase. Heroes built in the player pages: Torvin Ashguard (Player One; Guided builder, Human Fighter 1, Acolyte, Defense, starting equipment: AC 19, Battleaxe 1d8+3) and Wren Hollowmere (Player Two; Quick Rogue, a hand-filled sheet).
- Regression suite on `389b842`: 1765 tests, 1763 pass, 0 fail, 2 skipped. The suite of the branch carrying this file is in the commit that adds it.

## Recheck summary

| Check | Result |
| --- | --- |
| DM Room select refusal is told and the select resets | PASS |
| Two hands: the builder will not hold more than two hands; AC and attacks follow | PASS |
| Two hands: a whole-sheet save over two hands is refused by the server | PASS |
| Two hands: an older over-full hero loads with the extras carried and nothing lost | PASS |
| Two hands: `sheetPatch` cannot change a build's equipment | PASS (no bypass) |
| Split party: two heroes in two lairs | PASS |
| DM effect controls: apply, inspect, remove, expire from the token card | PASS |
| Public effect names reach players who can see the token | PASS, with one finding (F2) |
| Secret effects never named in payload, chat or roll text | PASS, with one finding (F1) |
| Monster combat attacker follows the turn (`24b9c64`) | PASS |
| Monster attack AC modes: sheet, base override, final override | PASS |
| Windows: see through, block movement | PASS (engine acceptance, window drawn in the editor) |
| Low walls block movement | PASS |
| Difficult terrain cost | PASS |
| Hazards: DM prompt and save | PASS |
| Locked doors: refused, then a valid unlock | PASS |
| Darkness-only doors | PASS, with one observation (O3) |
| Player critical damage doubles dice only (1d8+3 becomes 2d8+3) | FAIL on `389b842` (no critical for heroes); PASS on `3ae5ec9` |
| Persistence across a server restart | PASS |

## Recheck evidence

### DM Room select refusal: PASS

With Wren in 20 Pumpkin patch and its monsters still up, the DM changed Wren's Room select. The DM page showed the toast "The mansion pulls you back. You must defeat the monsters before you can leave.", the line went to the log, the select went back to the hero's room and the hero did not move. Player Two's log also got the line.

### Two hands: PASS

- Builder, Torvin: ticking In hand on the light crossbow showed "A hero has two hands: Battleaxe and Shield are now carried, not held.", AC went from 19 to 17 and the attacks became Crossbow +4 1d8+2. Ticking the battleaxe again put the crossbow away and showed the versatile line 1d10+3; ticking the shield brought AC back to 19 and removed the two-handed line.
- A whole-sheet save from Player One's page with the crossbow held as well was refused with 400 "Character build not saved: a hero has two hands. Untick In hand on Crossbow, light (or on something else held) first."
- Older hero: with the server stopped, the saved game was edited so Torvin's build held battleaxe, shield, light crossbow and a dagger. After a restart the hero loaded with all seven equipment entries kept, and the builder's Equipment step said "A hero has two hands: Crossbow, light, Dagger are carried, not held (in hand: Shield, Battleaxe)", with "No free hand: carried, not held" on the extras.
- `sheetPatch` on a built hero: `build.equipment`, `build` and `build.equipment.2.equipped` were refused with 400 "Unknown sheet field"; `override.hands`, `attacks`, `inventory` and `play.used.equipped` returned 204 but the build's equipment was unchanged and the attacks were worked out again from the build. There is no way around the two-hands rule through `sheetPatch`.

### Split party: PASS

"Send a group in by hand" put Torvin in 13 Ghoul Cold Storage (one hidden Ghoul) and Wren in 20 Pumpkin patch (three hidden monsters). Neither player was sent a hidden monster, and each player page showed its own hero's room. Observation: the expedition box showed both heroes as one group while no group was open.

### DM effect controls: PASS

From the token card the DM put Shield of Faith (public preset), a custom secret effect (attack -1, 2 rounds) and Longstrider (public) on Wren. Inspect showed source, target, duration, rounds left, "-1 to attack rolls", stacking and the instance. Remove asked first, then the chat said "Shield of Faith on Wren Hollowmere has ended: the DM took it off." At round 3 the DM alone got "Gravemark Probe on Wren Hollowmere has ended: 2 rounds are up." The DM page listed the room's active effects.

### Public and secret effects: PASS

- With both heroes in 04 Zombie Graveyard, Player One saw "Longstrider" under Wren's token and Player Two's "Effects on my hero" showed Longstrider +10 ft speed.
- The secret effect's name was in neither player's state, page, log or a raw event-stream read (21382 bytes). The DM got a DM-only line naming it on Wren's attack roll.
- F1: Player Two's roll text read `Rapier to hit 1d20+4-1: [3] = 6`, so the -1 shows in the formula though the effect is not named.
- F2: while Wren was in another room, Player One's state carried "Shield of Faith" for Wren's token (not drawn on the map).

### Monster combat: PASS

- Attacker (`24b9c64`): initiative PHM3 21, Wren 15, PHM1 5, PHM2 4. The attacker started on PHM3 (the list's first entry is PHM1), stayed on PHM3 through Wren's turn and moved to PHM1 on PHM1's turn. A DM pick of PHM2 was kept across state updates. In round 2, Next and Prev moved it with the turn and kept it through the hero's turn. Hidden monsters could be chosen.
- AC modes against Wren with Shield of Faith on: sheet "8 vs AC 15 (AC 13 from the sheet → 15: effect Shield of Faith)"; base 10 "12 vs AC 12 (AC 10 typed as the base → 12: effect Shield of Faith) · Hit"; final 10 "16 vs AC 10 (AC 10 typed as the final AC (effects not added)) · Hit".

### Environment: PASS

- Window: in the editor the DM drew a window across the middle of 04 Zombie Graveyard and saved (the saved setup listed "1 window"). With vision on, Torvin north of it was sent a monster placed south of it, and not one placed beyond the outer wall; Torvin's move straight through the window was refused with "A wall is in the way." This is an engine check on a room setup in the test data folder: no campaign file was changed.
- Low walls (`blocksSight: false` headstones) also refused movement.
- Difficult terrain: Torvin's move onto loose soil said "You moved 56 feet (67 feet of movement through difficult terrain); this ground is difficult terrain."
- Hazard: Wren entering the open grave pit was told "You moved 12 feet; this ground is hazardous." with no hazard name. The DM alone got "Wren Hollowmere entered a hazard: Open grave pit. Call for a save if you wish." with Ask for save. Dexterity DC 12 brought Player Two a "Dexterity saving throw · Roll: 1d20+4" request; the result reached the DM privately.
- Locked door: the DM Shift+clicked the south gate of 04 ("Door 1 is closed and locked."). Torvin, standing at it, was refused with "This door is locked." After the DM Shift+clicked again ("Door 1 is closed.") the player opened it and was offered Close door.
- Darkness-only door, 03 Ghost Haunting Chamber (dark): with vision off Player Two was sent only the two ordinary doors. With vision on the darkness door was sent with its outline and Wren's token in reach, and Player Two opened it; the saved game recorded it open. O3: after it opened, the door was no longer drawn for the player (it is an ordinary door in an unlit spot now), and the DM marker still read "Door 2 (shows only in darkness) is closed".

### Player critical damage: FAIL on `389b842`, PASS on `3ae5ec9`

- On `389b842` the hero panel's Damage button always rolled the plain expression: there was no critical hit for heroes.
- On `3ae5ec9`: Torvin attacked until a natural 20 ("Battleaxe to hit 1d20+5: [20] = 25"). The next Damage rolled "Battleaxe damage · critical hit: damage dice doubled 2d8+3: [1, 2] = 6" and the one after it an ordinary "1d8+3: [2] = 5". With Critical hit ticked by hand, Damage rolled 2d8+3 and the toggle went off. The seeded server test `app/tests/player-critical-damage.test.js` checks the same.

### Persistence: PASS

After the server was stopped and started again on the same data folder, both heroes were there in 03 Ghost Haunting Chamber with the edited equipment, and the drawn window was still in the saved room setup. The darkness door state was not checked after the restart.

## Skipped tests

The suite skips two tests on this machine, the same two as the first run:

1. `server-robustness.test.js`, "a save that is still waiting is written when the server is told to stop": skipped on Windows, where a process is ended without a stop signal to answer.
2. `vision-runtime-server.test.js`, "in all 21 campaign rooms, with vision never turned on, a player is sent exactly what main sends": it compares against the commit before runtime vision. Its merge base already contains runtime vision, so there is no older baseline to compare with (it also skips without git).

## Failed, blocked and untested

- Failed: player critical damage on `389b842`. Fixed on `dev/vtt-player-crit-damage` (`3ae5ec9`), not merged yet.
- Blocked: none.
- Untested: a manual Critical hit control on the DM page (the automatic critical works from any page's hero sheet roll, since the server applies it); a light reaching a darkness door; the darkness door state after a restart.

## Findings for follow-up

- F1: a secret effect's number shows in the player's roll formula (`1d20+4-1`). Recommended: fold it into the total shown to the player (`1d20+3`) and keep the breakdown in the DM-only line.
- F2: public effect names are sent for tokens in other rooms. Recommended: send them only for tokens the player may see in the current room, plus the player's own heroes and companions.
- O3: after a darkness door is opened, the DM marker label still says it is closed.
