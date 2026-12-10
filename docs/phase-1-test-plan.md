# Phase 1 browser acceptance: test plan

This is the browser check that every Phase 1 roadmap item needs before it is ticked. It runs on a disposable server, never on a live game. Results go in [phase-1-acceptance-results.md](phase-1-acceptance-results.md).

## Setup

1. Start a throwaway server from a clean checkout of the commit under test, with its own data folder and the Halloween campaign:

   ```sh
   PORT=30611 DATA_DIR=<empty scratch folder> CONTENT_DIR=campaigns/halloween-haunted-mansion node app/server.js
   ```

2. Open three browser tabs. Each tab keeps its identity in `localStorage`, so give each one its own origin:
   - DM: `http://localhost:30611`, join as DM.
   - Player One: `http://127.0.0.1:30611`, join as a player.
   - Player Two: `http://[::1]:30611`, join as a player.
3. Use made-up hero and player names. Keep screenshots out of the repository.

## Checks

| # | Check | Steps | Passes when |
| --- | --- | --- | --- |
| 1 | Character builder | Player One: Guided builder, new level 1 hero (race, class, background, ability scores, skills, class options). Level up once. Add a second class. Player Two: Quick builder. | Racial bonuses, saves, skills, hit points and armour class are right at level 1; level up adds hit points and features; the multiclass list flags classes whose prerequisites fail; the new class adds its hit die and features but no extra skills; the DM sees the level change in chat. |
| 2 | Equipment and inventory | Take starting equipment. Untick and re-tick the shield. Attune a magic item. | Armour class follows armour, shield and fighting style; a versatile weapon gains its two-handed attack without a shield; an attunement item does nothing until attuned and then counts against the 3 slots; attacks show the right bonus and damage. |
| 3 | Spells | Give the hero a spellcasting class. Pick cantrips and prepared spells. Use a slot. | Slots, save DC and attack bonus match the class; always-prepared spells are listed; limits grey out extra picks; using a slot lowers the count. |
| 4 | Split party | DM sets two groups, rolls the Devil's Die and sends each group into a different room. Build both encounters. | Each player tab shows only its own room; hidden monsters are not shown to players; the DM sees both rooms. |
| 5 | Combat | DM asks players for initiative. Run turns over several rounds. Make a monster attack and apply damage. Make a player attack and apply damage. Move past speed. | Monsters roll privately; players get a banner and their roll joins the order; turn and round advance; monster attacks compare against armour class and damage reaches the player's panel; movement past speed is reported. |
| 6 | Conditions | Put poisoned on a monster and on a hero; put grappled on a hero and try to move. | The roll is made with disadvantage and the chat names the condition; a grappled hero cannot move and the chat says speed 0 (grappled). |
| 7 | Active effects (API) | As the DM connection, POST `/api/action` with `effectApply` on a hero (armour class, attack and save bonuses, with a round duration). Try an unsupported operation, and try `effectApply` as a player. Advance rounds. | The effect changes the hero's rolls and armour class and the chat says why; the unsupported operation is refused with a reason; the player gets 403 `DM_REQUIRED`; the effect ends with a chat message when its rounds are up. There is no DM page control for this yet. |
| 8 | Lighting | Switch vision on in a dark room. Compare the player's view with the room light lit and put out, and with and without a carried torch. Relight. | Lit areas are visible, unlit areas are dark; a carried torch lights the area around the hero; putting out and relighting the room light changes the player's view at once. |
| 9 | Doors | Walk a hero to a door and use the door marker to close and open it. Try to leave a room with living monsters. Lift the exit seal. | Only a hero in reach can use the door; closing and opening updates the door for everyone; the lair seal refuses to let the hero leave until the DM lifts it. |
| 10 | Fog and exploration | With vision on, move a hero around a room with walls and obstacles. | Areas behind walls and obstacles are hidden; areas seen earlier stay shown, dimmed, after the hero moves away or the light goes out; obstacles block movement. |
| 11 | Persistence | Note the heroes, hit points, conditions, effects, initiative, vision, lifted seals and explored areas. Stop the server, start it again with the same data folder, reload every tab. | Everything noted comes back unchanged. |
| 12 | Backups | DM: back up the game. Change something (for example add an effect). Restore the backup. | The change is undone on every screen, and a before-restore backup of the replaced game is listed. |

### Recheck checks

Added after the first run, for the fixes it led to and the environment cases it left untested. Results are in [phase-1-acceptance-results.md](phase-1-acceptance-results.md).

| # | Check | Steps | Passes when |
| --- | --- | --- | --- |
| 13 | DM room select refusal | With monsters still up in a lair, change a hero's Room select on the DM page. | The DM is told the server's refusal (toast and log), the select goes back to the hero's room and the hero does not move. |
| 14 | Two hands | In the builder, tick In hand on a third hand's worth of weapons. Save a whole sheet over two hands. Stop the server, edit a saved hero to hold too much, start it again and open the builder. Try `sheetPatch` on `build.equipment`. | The builder puts away what does not fit and AC and attacks follow; the server refuses the over-full save; the older hero loads with its extras carried, nothing lost, and a warning; `sheetPatch` cannot change a build's equipment. |
| 15 | DM effect controls and visibility | From the token card: apply a public preset and a custom secret effect, inspect, remove one, let one run out. Look at both player pages, their logs and the raw event stream. | Apply, inspect, remove and expiry work and are told; players see public names on tokens they can see and their own heroes' effects; a secret effect is never named to a player. |
| 16 | Monster combat | Run initiative with several monsters and a hero; step Next and Prev. Attack with each Target AC mode. | The attacker follows the monster whose turn it is and keeps the DM's pick through a hero's turn; sheet AC adds effects, a typed base adds effects, a typed final AC is used as typed. |
| 17 | Environment | Draw a window in the editor and save; switch vision on. Move across a low wall, onto difficult terrain and into a hazard. Lock a door with Shift+click, try it as a player, unlock it. In a dark room with a darkness-only door, compare vision off and on and open the door. | A window lets sight through and stops movement; low walls stop movement; difficult terrain costs double and says so; a hazard tells the DM alone, who can ask for a save; a locked door is refused until unlocked; a darkness-only door is sent only with vision on in the dark, and opens. |
| 18 | Player critical damage | Attack from the hero panel until a natural 20, then roll Damage twice. Tick Critical hit and roll Damage. | After the natural 20 the next damage doubles the dice only (Battleaxe 1d8+3 rolls 2d8+3), the one after is ordinary, and the hand-ticked critical doubles one roll and switches off. |

At the end run `node --test app/tests/*.test.js` once and record the counts. Stop the server and delete its data folder.
