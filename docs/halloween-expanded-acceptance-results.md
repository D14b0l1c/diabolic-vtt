# Halloween expanded re-acceptance: results

The second acceptance of the Halloween campaign, after the 21 maps were redrawn and the expedition, candy, dawn, counterplay and master-vault work merged. The first record, [halloween-acceptance-results.md](halloween-acceptance-results.md), is kept unchanged. The steps are in [halloween-test-plan.md](halloween-test-plan.md).

- **Date:** 2026-12-11
- **Baseline:** main at `559bb6d`, with this branch's fixes on top (last code commit `61bdaf9` on `dev/vtt-halloween-reacceptance`) and the campaign link fixes on `campaign/halloween-reacceptance-fixes`.
- **Where:** a throwaway server on a test port with an empty scratch data folder and the shipped Halloween campaign; never the live game.
- **Browser:** three tabs on separate origins, each with its own identity: the DM, Player One (Test Hero A) and Player Two (Test Hero B).
- **New automated tests:** `app/tests/halloween-reacceptance.test.js` (7 tests) and `tools/tests/test_master_vault_packs.py` (5 tests).

## Summary

| # | Group | Result |
| --- | --- | --- |
| 1 | 21 maps load, with pictures and grids | Pass |
| 2 | Die numbering: 20 outcomes, no early leak | Pass after fix (defect 1) |
| 3 | Held candy matrix | Pass |
| 4 | The 22 candy cards | Pass |
| 5 | The 20 Essence cards and the ledger | Pass |
| 6 | Counterplay, Ghoul tins, repeat visits, merged groups | Pass |
| 7 | Dawn | Pass |
| 8 | Lair playability | Pass, with one minor note (pit edge in the Zombie Graveyard) |
| 9 | Master-vault publication | Pass after fixes (defects 2 and 3) |
| 10 | Multiplayer, restart, upgrade, one night to the finale | Pass |

## Evidence by group

### 1. The 21 maps

- Automated: `halloween-maps`, `shipped-room-setups`, `campaign-integrity` pass.
- Browser, DM: each of the 21 rooms opened from the map list; each showed its picture (the hall at 1254 pixels wide, the lairs at 1024) with the grid on and the lair note's number of squares across (00: 28, 01: 22, 02: 34, 03: 23, 04: 16, 05: 24, 06: 16, 07: 18, 08: 26, 09: 20, 10: 20, 11: 30, 12: 18, 13: 24, 14: 24, 15: 16, 16: 26, 17: 24, 18: 26, 19: 22, 20: 24).
- Artwork: each room setup was drawn over its picture (walls, doors by kind, windows, lights, terrain, arrival squares, grid) and compared by eye: walls on painted walls, doors in painted openings, lights on painted light sources, arrival squares on open floor, in all 21.
- Vision switched on for all 21 rooms; the party was sent to each. Every room check read "Ready to switch vision on"; the heroes stood on their arrival squares; Player One received a sight shape in every room.

### 2. Die numbering

- Automated (`halloween-reacceptance`): before any roll, a player's first state carries no door table, no lair names and no addresses, and lair pictures answer 404 to a player. Rolling until all 20 faces had come up, every outcome led to the lair, map and monster of the DM's door table, with 20 different monsters. After a roll a player learns only the rolled lairs.
- **Defect 1 (fixed):** the public chat lines "The whole party moves to …" and "… is sent to …" named a lair by its full name, whose number is its Devil's Die door ("20 Troll Cave"), so every player learned which door leads where. They now give the lair's title ("Troll Cave"); the DM's own lines keep the number. The new test fails without the fix and passes with it; the one older expectation that named a numbered lair was updated.

### 3. Held candy

- Automated (`halloween-reacceptance`, `candy-inventory`): a Trick is held, then crushed into the shared ledger; a Treat is eaten by its holder; giving works within 5 ft only; a fallen hero's candy passes on; Restoration works only on a downed hero; after two reconnects each hero holds the same candies with the same ids; two eat requests sent together for one candy give one success and one refusal, and the Treat counts once; a campaign reset clears held candy, the candy log and the Tricks, and keeps the heroes.
- Browser: Player One gave Candy of Charisma to Test Hero B standing beside her (both screens and the chat agreed) and ate Candy of Power (+1 to attack on her Campaign block); Player Two crushed Trick of the Wrapper, and both players' Campaign blocks then showed "-1 AC" on the monsters of later encounters. Player Two's tab was reloaded after a server restart: the same two candies with the same ids.

### 4. The 22 candy cards

- Automated: every d20 row of both d4 tables gives a candy; all 22 candies can be rolled and each has its card file (`halloween-reacceptance`, `campaign-integrity`).
- Browser: rolled and discovered candies showed their card reveal on the players' screens and the held list with Eat, Crush and Give.

### 5. The 20 Essence cards and the ledger

- Automated: each Essence has its card, sent to the DM, and a player receives a card only once that type is awarded (`campaign-integrity`, `halloween-game-concepts`, `campaign-ledger`).
- Browser: a player asking for an unawarded Essence card got 404. During the night the bottled count on both players' screens rose 0, 2, 3, 5 of 5 as Essences were bottled, and the ledger's unique count matched.

### 6. Counterplay

- Automated (`halloween-reacceptance`): the 8 shipped lair checklists. Steps that need an earlier step are refused until it is ticked; round steps are refused outside a fight; each of the 7 puzzles completes when its note says and the DM is told once; the Ghoul's tins count and never complete; the count is kept per visit and starts again on a repeat visit; players never receive counterplay.
- Merged groups: two groups rolled until both came through the same door; they were told the doors match, went in together and met one encounter with one d4 of monsters per group; a second open was refused.
- Browser: a puzzle step was ticked in the Zombie Graveyard and in the Haunted Stable during play; two groups were merged at the Haunted Stable (5 Headless Horsemen for d4s of 1 and 4); the Zombie Graveyard was opened a second time and its visit count went from 1 to 2 with a new twist.

### 7. Dawn

- Automated (`halloween-reacceptance`): initiative in another room never moves dawn; each completed hall round moves it by 30 minutes, and stepping initiative back and forward does not count a round twice; a manual correction reaches the players; each clock signal is told once, also across a restart; at the twelfth round dawn comes by itself with its message once; the villain down in the twelfth round is a victory and the end of that round does not bring dawn; after dawn a victory and a further step are refused; dawn survives a restart.
- Browser: after the Fifth Toll the hall fight ran to round 4 (dawn 3, 1:30 AM), the server was restarted, and the players' screens still read dawn 3 with the same initiative order; the fight went on to round 6 (dawn 5). Player One's chat held the 1:00 AM and 2:00 AM signals once each.

### 8. Lair playability

- Browser: Zombie Graveyard: walking into the loose soil gave the difficult-terrain message and its cost; walking onto the grave pit said the ground is hazardous; leaving with Zombies standing was refused with the seal message and allowed once they were down; its room checks (Open Graves, Escape grave, Funeral Bell, Costume distraction, Shifting headstone, Bottle the Essence) were offered. Vampire crypt (dark): the two heroes' views differed by where each stood, and the darkness-only door showed to the hero in the dark and opened. Goblin room: the players saw only its two ordinary doors, the DM also the secret one. Hall: the front door is locked; putting a light out and resetting to saved lighting worked.
- **Minor note (not fixed):** the Zombie Graveyard's pit edge reaches about a tenth of a square into the stair column beside it, so the stair square next to the pit also reads as hazardous. A one-line campaign edit; left for the owner.

### 9. Master-vault publication

- Automated (`tools/tests/test_master_vault_packs.py`): both packs pass `validate_public.py` on their own; from the master vault root every wiki link resolves only inside its own pack; each pack's `.base` files filter only their own folders, which exist; each pack has its templates. `test_export_public.py` shows a repeat export writes and removes nothing; `test_campaign_layout_standard.py` guards the layout.
- **Defect 2 (fixed, tool):** `validate_public.py` ignored front-matter aliases, so Winter Wonderland on its own reported 43 broken links that open fine in the vault (`[[Astravex]]`). Aliases now answer to a link: 0 errors on both packs.
- **Defect 3 (fixed, campaign branch):** from the master vault root, 91 links were ambiguous across the packs (Halloween's `[[00 Campaign Home]]` and `[[Storyline]]`, one of each in Winter Wonderland) and could open the other campaign's note. They now use relative or folder-qualified links; no file was renamed. The from-root test fails without these commits, so `campaign/halloween-reacceptance-fixes` merges before (or with) this branch.

### 10. Multiplayer, restart, upgrade and one night

- Browser: the DM and two players in separate tabs with separate identities. The server was restarted three times during the run, once from main's code to this branch's rebased code (an upgrade); every tab reconnected by itself and kept heroes, positions, vision in all 21 rooms, held candy and the clock. Player isolation after a restart: the DM's secrets note, an unawarded Essence card and the counterplay file answered 404 to a player, and no ledger or counterplay reached a player's state.
- One night, from a campaign reset: opening candy; three expedition rounds with two groups (rounds of two lairs, one merged lair, two lairs again), each with its encounter, initiative, a counterplay step, monsters down and the Essence bottled; a repeat visit; a hero struck down, fallen, and revived by magic at half hit points; a restart and a player reload; the Fifth Toll with five types (every screen showed the toll; Umbraeth hidden at the altar; both heroes in the hall); the hall fight; victory refused while Umbraeth stood and accepted once he was down, with dawn at 5. A final campaign reset cleared the ledger, candy, Tricks and ending and kept both heroes.

## Phase 5 rechecks

| Item | Result |
| --- | --- |
| Maps against their artwork | Pass (group 1) |
| Grid and calibration | Pass (group 1) |
| Walls, doors, windows, passages | Pass (groups 1 and 8) |
| Lighting and darkness | Pass (groups 1 and 8) |
| Secret, locked and darkness-only doors | Pass (group 8) |
| Sealed exits | Pass (group 8) |
| Terrain and hazards | Pass, with the pit-edge note (group 8) |
| Hero arrival | Pass (group 1) |
| Each hero's view and exploration | Pass (groups 1 and 8) |
| Room interactions | Pass (group 8) |
| Umbraeth's battlefield | Pass (group 10, `halloween-villain`) |
| All 21 configurations approved | Pass: every item above passed on the redrawn maps |

## Defects

1. Fixed: public chat lines told players a lair's Devil's Die door (`app/server.js`).
2. Fixed: `tools/validate_public.py` ignored front-matter aliases.
3. Fixed on the campaign branch: 91 ambiguous links across the packs from the master vault root.
4. Open, minor: the Zombie Graveyard's pit edge marks the stair square beside it as hazardous.

## Risks to live play

- The two campaign link commits change many handouts; a player clicking the Campaign Home link in a handout reaches a DM note and gets 404, as before when it was plain text.
- On Windows a server stopped by force does not save its last moments; the live game runs on Linux, where stopping saves.

## Test counts

Recorded on `dev/vtt-halloween-reacceptance` rebased on main `559bb6d`, last code commit `61bdaf9`:

| Suite | Result |
| --- | --- |
| `node --test app/tests/*.test.js` | 2149 tests: 2147 pass, 0 fail, 2 skipped |
| Security (`--test-concurrency=1`) | 18 tests: 18 pass, 0 fail |
| Performance (`--test-concurrency=1`) | 11 tests: 11 pass, 0 fail |
| `node tools/ci/assurance-gate.js` | GATE PASSED (7 findings, none open) |
| `python -I -m unittest discover -s tools/tests` | This branch alone: 56 tests, 1 failure (the from-root link test, which needs the campaign branch). With `campaign/halloween-reacceptance-fixes` merged in: 56 tests OK (1 skipped) |

Merge `campaign/halloween-reacceptance-fixes` first; the from-root test then passes on this branch.
