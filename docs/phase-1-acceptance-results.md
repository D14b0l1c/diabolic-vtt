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

1. DM room select fails silently when the server refuses the move (check 4). `app/client/sheet.js` uses `send` rather than `sendTold` for the Room select.
2. A hero can hold two weapons and a shield at once (check 2).
3. The DM page has no active-effect controls (check 7).
4. The Monster combat attacker list starts on the room's first monster rather than the monster whose turn it is (check 5). Minor.

No app code was changed for this acceptance run.
