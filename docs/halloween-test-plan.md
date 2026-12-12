# Halloween integration: test plan

This is the check that every Phase 5 and Phase 6 roadmap item needs before it is ticked: the automated tests named below pass, and the behaviour has been seen in a browser on a disposable server, never on a live game. Results go in [halloween-acceptance-results.md](halloween-acceptance-results.md); the re-acceptance after the redrawn maps is in [halloween-expanded-acceptance-results.md](halloween-expanded-acceptance-results.md).

## Campaign integrity gate (CI)

Art, renumbered lairs, moved folders and publication changes must not silently break play. The required `campaign-integrity` job of `.github/workflows/ci.yml` runs these on every pull request, every push to main and every night; run them yourself from the repository root after any such change:

```sh
node --test app/tests/campaign-integrity.test.js app/tests/die-numbered-lairs.test.js app/tests/shipped-room-setups.test.js app/tests/halloween-maps.test.js app/tests/halloween-game-concepts.test.js
python -I tools/validate_public.py campaigns/halloween-haunted-mansion
python -I -m unittest discover -s tools/tests -p test_export_public.py -v
```

| Check | Where |
| --- | --- |
| All 20 Devil's Die doors (the Monster List's door table) lead to 20 different lairs, each with its note, its map picture (served) and a monster that names it as its lair and has an Essence; each lair note's `door:` agrees with the table | `campaign-integrity`, `die-numbered-lairs` |
| All 21 room setups in `content/map-configs` load, have the file name the server looks for, and name a picture that exists and is served; every room picture has a setup; each setup matches its lair note | `campaign-integrity`, `shipped-room-setups`, `halloween-maps` |
| Every row of `content/candy.json` (Treats and Tricks) has its card `Handouts/images/Candy/<name>.webp`, and the server sends it | `campaign-integrity` |
| Every Essence (one per lair monster) has its card `Handouts/images/Essences/<type>.webp`, sent to the DM, and its section in the Essence handout; a player gets a card only once that type is awarded | `campaign-integrity`, `halloween-game-concepts` |
| Every wiki link, relative link and image in the campaign's notes leads to a file of the folder | `tools/validate_public.py` (errors fail; its flags are printed) |
| A repeat publication writes and removes nothing, a second export replaces the first completely, and the export keeps the frozen structure | `tools/tests/test_export_public.py` |

`campaign-integrity.test.js` adds only what the other files do not check; the others stay where they are and are not duplicated.

## Setup

1. Start a throwaway server from a clean checkout of the commit under test, with its own data folder and the Halloween campaign:

   ```sh
   PORT=30647 DATA_DIR=<empty scratch folder> CONTENT_DIR=campaigns/halloween-haunted-mansion node app/server.js
   ```

2. Open three browser tabs, each on its own origin so each keeps its own identity:
   - DM: `http://localhost:30647`, join as DM.
   - Player One: `http://127.0.0.1:30647`, join as a player and make a hero with the Quick builder.
   - Player Two: `http://[::1]:30647`, the same with a second hero.
3. Use made-up hero and player names. Keep screenshots out of the repository.
4. Switch vision on for all 21 rooms (DM, Map tab, "Switch vision on for this map", or `POST /api/map-configuration` with `{"type":"toggle","url":...,"enabled":true}` for each room).

## Phase 5: maps

Automated: `node --test app/tests/halloween-maps.test.js app/tests/shipped-room-setups.test.js app/tests/lair-sealed-exits.test.js app/tests/campaign-play-through.test.js`. `halloween-maps.test.js` holds, for each of the 21 rooms, the facts its lair note states (size, light level, named lights, windows, every door the note names and its kind, marked terrain, arrival squares, where the Essence lies) and checks the shipped setup against them, including walks with the movement engine.

| # | Check | Steps | Passes when |
| --- | --- | --- | --- |
| 1 | Artwork | Draw each room setup over its map picture (walls, doors by kind, windows, lights, terrain, arrival squares, grid lines) and compare with the picture. | Walls sit on painted walls, doors in painted openings, windows on painted windows, lights on painted light sources, arrival squares on open floor. |
| 2 | Grid | DM: open each room. | The grid has the note's number of squares across and whole rows down; a painted grid lines up with the drawn one. |
| 3 | Walls, doors, windows, passages | Send the party to each room with vision on and look from Player One. | The player sees what the hero's position allows and nothing behind walls or closed doors; door markers show on usable doors. |
| 4 | Light and darkness | Visit the dark rooms (01, 03) and a dim and a bright room. | Dark rooms show only lit areas; dim and bright rooms show what line of sight allows. |
| 5 | Hidden, secret and locked doors | Player One in 03 in the dark at the south gap; DM view of 08. | The darkness-only door shows to the player in darkness and opens; secret doors show only to the DM; the Start hall's front door is locked. |
| 6 | Sealed exits | Build an encounter in a lair and try to move the party out; set the monsters to 0 hit points and try again. | The first move is refused with the seal message; the second works. |
| 7 | Terrain and hazards | Player One walks into the Zombie Graveyard's loose soil and onto the open grave pit. | The player is told about difficult terrain and its cost, and that the ground is hazardous. |
| 8 | Arrival | Send the party to each room. | The heroes stand on the squares the lair note names. |
| 9 | Each hero's view | Player One and Player Two stand in different places in a dark room. | Each player's view follows that player's hero. |
| 10 | Room interactions | DM in a lair: the room check list. | The room's own checks from `room-checks.json` are offered. |
| 11 | Fifth Toll | With five distinct Essences bottled and the party in the hall, the DM rings the Fifth Toll. | Every screen shows the toll; the clock reads midnight; Umbraeth waits hidden at the altar. |
| 12 | Umbraeth's battlefield | DM builds Umbraeth's encounter in the hall. | Umbraeth is placed hidden at the altar on the hall map, on open floor. |

## Phase 6: campaign

Automated: `node --test app/tests/campaign-ledger.test.js app/tests/campaign-ledger-panel.test.js app/tests/halloween-finale.test.js app/tests/halloween-villain.test.js` and the expedition, lair group, scaling and repeat-visit tests.

| # | Check | Steps | Passes when |
| --- | --- | --- | --- |
| 1 | Devil's Die | DM rolls with one group, sends it through its door and builds the encounter. | One door per group; the monster, count and twist only on the DM's screen; the heroes in the lair; the monsters placed hidden. |
| 2 | Trick-or-Treat | Heroes list: "Candy roll" with empty dice, with typed dice (d4 odd), and "Hidden Treat". | The roll is announced with its dice and candy; odd d4 is a Trick, even a Treat, no d4 a Treat; the shared Tricks line updates; a die out of range is refused. |
| 3 | Candy and buffs | Look at the tracker and a player's Campaign block. | Each hero's Treats are counted and totalled; a player sees only its own hero's. |
| 4 | Scaling | Build encounters at the locked level. | Hit points, AC, attack and DC match `scaling`. |
| 5 | Merged groups | Two groups that roll the same door. | One lair, one monster per group's d4, both groups go in together. |
| 6 | Repeat visit | Clear a lair, return, open it again. | The visit count goes up and the twist changes. |
| 7 | Essences | Add bottled and absorbed Essences; sacrifice a spare bottle. | The unique count and clues follow; an absorbed type cannot be absorbed again by the same hero; a sacrificed spare does not lower the count. |
| 8 | Essence powers | Death, and the victory. | Absorbed powers fade. |
| 9 | Clock | Set the clock to midnight with fewer than five types. | The Devil's Die is refused; the midnight failure is offered and ends the night. |
| 10 | Trust | Ring the toll, then move the slider. | Trust is frozen. |
| 11 | Death and revival | "Dead", then "Revive" with a sacrificed bottle and by magic. | Treats and powers lost, bottles kept; half hit points on return; no sacrifice after the summoning. |
| 12 | Summoning | Toll with four types, then five. | Refused, then rung once. |
| 13 | The villain | After the toll. | Hidden at the altar; his five powers at the tier on the DM's card. |
| 14 | Endings | Victory, defeat, midnight. | Each refused until its condition holds, then announced and final. |
| 15 | Reset | Reset the campaign. | Ledger, candy, deaths and ending cleared; heroes kept. |
| 16 | Playtest | One night from the first candy roll to an ending. | Nothing is lost on the way. |

## Expanded re-acceptance

Run after the maps are redrawn or the expedition, candy, dawn or publication rules change. Automated:

```sh
node --test app/tests/halloween-reacceptance.test.js app/tests/candy-inventory.test.js app/tests/upgrade-compatibility.test.js
python -I -m unittest discover -s tools/tests -p test_master_vault_packs.py -v
```

| # | Group | Steps | Passes when |
| --- | --- | --- | --- |
| 1 | 21 maps | DM opens every room; draw each setup over its picture; party to every room with vision on. | Each picture loads with its grid and the note's squares across; the setup sits on the painting; the room check says ready. |
| 2 | Die numbering | Roll until all 20 faces have come up; move the party and one hero into rolled lairs. | Each face leads to the DM table's lair; before a roll a player has no table, lair names or pictures; no player line names a lair by its number. |
| 3 | Held candy | Roll, give (beside and far away), eat, crush, fall and revive, Restoration, reconnect, reset. | Tricks are held then crushed into the ledger; Treats are eaten by the eater; give only within 5 ft; nothing doubles on a reconnect or a repeated request; reset clears it all. |
| 4 | Candy cards | Every d20 row of both tables. | 22 candies, each with its card. |
| 5 | Essence cards | Bottle Essences during a night. | Players see a card only once awarded; the count follows the ledger. |
| 6 | Counterplay | Each puzzle lair's checklist, the Ghoul tins, a repeat visit, two groups through one door. | Puzzles complete once; tins count and never complete; a repeat visit starts again; merged groups meet one encounter. |
| 7 | Dawn | Hall initiative after the toll, a fight in another room, steps back, a correction, a restart, round 12. | Only completed hall rounds move dawn, 30 minutes each; signals once; dawn at round 12 by itself; a victory first in round 12 stands; it all survives a restart. |
| 8 | Lair playability | Terrain, hazards, seals, dark and secret doors, room checks, lighting. | As in Phase 5 checks 3 to 10. |
| 9 | Master vault | Validate each pack; resolve every link from the vault root. | No errors; no link resolves into the other pack; bases filter their own folders; templates present; a repeat export writes nothing. |
| 10 | One night | DM and two players from the first candy to victory, with a player reload and a server restart in the middle. | Nothing is lost; every screen agrees. |

At the end run `node --test app/tests/*.test.js` once and record the counts. Stop the server and delete its data folder.
