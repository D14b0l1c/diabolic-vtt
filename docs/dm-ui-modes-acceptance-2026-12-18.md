# DM UI modes: acceptance, 2026-12-18

Evidence for the open Phase 3 items of the [roadmap](roadmap.md) ("Operating modes", and the open note of "Every DM category
above is in place and works"). What the DM sees is described in [dm-ui-modes.md](dm-ui-modes.md). The roadmap itself is
not changed here.

Design rulings (owner approved recommendation, 2026-12-18): 1) the mode switch opens the matching tab and brings that mode's
Scene panel sections to the top, the others below a divider that folds; the Map tab's Play | Build follows it; 2) Combat by
itself on by default, with a setting to switch it off, back to the DM's mode when the fight ends, a mode the DM chooses
during the fight stands, and a marker when it is off; 3) one card for a token, door, light or terrain area, opening a card
changes nothing, Shift+click and Enter on a door marker stay, Reset room lighting asks first, an area offers only the rolls
that apply, area markers never get in the way of tokens; 4) when the room on screen or its lair changes, what was prepared
and not sent is cleared, what was sent and the fight are kept, and the room and lair are named at the top.

## What was built

| Item | Where | Evidence |
| --- | --- | --- |
| Play mode | `app/client/dm-modes.js`, the switch in the dock (`#dmMode`) | Browser, both campaigns: Play opens Chat and brings the tracker, groups, This room, Events, Library and Party to the top |
| Build mode | the same; the Map tab's Play \| Build (`map-tab-mode.js`) follows | Browser: Build opens the Map tab in Build; opening the Map Builder from an area card turns the switch to Build; a lantern placed with the Light tool and saved (Winter Wonderland, Sanctum: 8 to 9 lights) |
| Combat mode | the same | Browser: Combat opens the Combat tab and brings Run this encounter, Monster combat, Ask a hero to roll and Dice and Checks to the top |
| Combat by itself | `DmModes.render` from `renderAll` | Browser (Halloween, Vampire Lair): in Play, Roll initiative for everyone here turned the screen to Combat and the Combat button gold; End the fight turned it back to Play |
| Contextual controls | `app/client/map-cards.js`, `#mapCard`; small hooks in `map-editor.js` and `room-light-controls.js` | Browser, both campaigns: door card (Halloween start door: Unlock, then Open, both took effect), light card (Put out, Relight, Reset room lighting with its question), area card (Blood Waltz dance floor: Ask for a Dexterity save filled in the request and opened the folded section; Edit in the Map Builder opened the editor with the hazard selected; Winter Sanctum's balcony: Raised ground 10 ft, a Strength (Athletics) check); choosing a token closed the map card and opened the token card |
| Workspace follows the room | `DmModes.workspace` | Browser: a typed purpose and DC 19 and a status line in the Start room were cleared on going to the Vampire Lair; the Scene panel read "Room: 02 Vampire Lair · Lair of Vampire" |
| Players get no DM control | `.dm-only` on every new part; every function checks `isDM()` | Browser, a player in the Halloween game: no mode switch, no map card, no door, light or area markers, no Scene panel; `MapCards.open` refused; tabs My hero, Tokens, Chat only |

No server change: the cards use the requests the Map tab already used (the room setup save for doors, `/api/room-light-state`
for lights, the roll request form for areas).

## The open note of "Every DM category above is in place and works"

The note named four tools that were not part of the 0.7.0 play check. Each was used in this pass on a Winter Wonderland
game on the test server (2026-12-18):

| Tool | What was done | Result |
| --- | --- | --- |
| Map Builder with its light tools | Sanctum of the First Star: Build, Edit walls and lights, the Light tool with Lantern, a click on the map, Save | The status went from 8 to 9 lights; after saving, the room lighting list had 9 rows and the new light's card put it out and relit it |
| Token Builder | Tokens tab, Make a token from a picture (a campaign token picture), Use this token, then a click on the new palette entry | The token maker opened; the palette went from 32 to 33 pictures; the new token was placed in the room (3 to 4 tokens) |
| Items | Party, Loot and coins: Potion of healing ×2 with a note, added hidden, then Show to players | Listed as hidden ("1, 1 hidden"), then shown ("1") |
| Backups in Settings | Characters tab, Saved-game backups: Back up now; a light put out; Restore | One backup listed; Restore brought all 9 lights back and kept the game before it as a second backup |

Still open: the providers the note names for Settings belong to Phase 8 and are not there yet. The backups are in the DM's Characters tab, not in
the Settings fold-out.

## Screen sizes

The real browser window is shared and was not resized. A headless check at 1440×900, 1024×768 and 390×844 (DM, Halloween,
Vampire Lair, Combat, the Blood Waltz area card open): the switch and the card are on screen at every size, no sideways
scrolling. The switch's buttons are 25 px high on a desktop and 32 px on a phone; the card is 290 px wide at the map's
bottom left on a desktop and the full width above the Menu button on a phone.

## Tests

`app/tests/dm-ui-modes.test.js` (14 tests): the switch and its markup, the styles use only design tokens, each mode's tab
and sections, the fold and its ways back, the Map tab following, Combat by itself (start, end, the DM's own choice, the
setting off), the workspace clearing, the door, light and area cards and their actions, one card at a time, and players
getting no mode, no workspace, no card and no area markers. Three existing tests were brought up to date: the dock now holds
the DM's switch (`dice-button`, `ruler-panel`: the rest of the dock is still for everyone) and `renderAll` calls the modes
before the Combat tab (`combat-tab`).

Full run on `dev/dm-modes` (rebased on the main of 2026-12-18, after the walkthrough merge): `node --test app/tests/*.test.js`, 2579 tests, 2576 passed, 1 failed, 2 skipped. The one failure was the save-cadence timing test on a loaded machine (2052 ms against a 2000 ms limit); that file alone: 2 tests, 2 passed. Before that rebase: 2574 tests, 2572 passed, 0 failed, 2 skipped.
