# Full system integration: acceptance, 2026-12-18 (Phase 11)

Evidence for the three items of roadmap Phase 11. The roadmap itself is not changed here. Everything below ran on the
branch `dev/integration` on one PC, each server on a test port (30702 to 30707) with a temporary data folder.

## Summary

| Item | State | Evidence |
| --- | --- | --- |
| Every phase works together end to end | Done for what exists; the local DM and player assistants (Phases 8 and 9) are not built yet | `app/tests/integration-end-to-end.test.js`, both campaigns, below |
| Live multiplayer testing is complete | Done: 1 DM and 4 players at once, both campaigns, real pages | Below: 59 steps, 220 latency samples, 0 desyncs |
| Upgrades and backward compatibility are validated | Done: every earlier save fixture, a new 0.7.0 fixture, and a rollback to 0.7.0 with nothing lost; the container image was not built (no Docker on this PC) | `app/tests/upgrade-0.7.0.test.js`, `upgrade-compatibility.test.js`, the rollback check below |

Four bugs were found and fixed, each with a test (below).

## 1. Every phase together

`app/tests/integration-end-to-end.test.js` runs one scenario per shipped campaign, each on a server of its own that mounts both
campaigns (`CONTENT_PACKS_DIR`, as the one container does):

1. **Library and Campaign Creator.** Both campaigns are listed. The DM copies one into the library, opens a Create session and
   adds a goal through the Creator's API that opens by itself (`map:` the start room) and resolves by itself (`defeated:` the
   fight's monster `on` the room with heights). The campaign check passes; Save to library; Start a game of the copy.
2. **Join and heroes.** A DM and four players join with the game's DM key and join code; each player builds a hero with the
   guided builder (fighters and rogues) and plays it. The server derives every number.
3. **The goal opens** on the start map: every player is told its words.
4. **API v1 and the DM assistant.** `GET /api/v1/game/state?view=dm` answers the DM (with `API-Version: 1`) and refuses a
   player (403). `GET /api/local-ai/status` answers the DM (the assistant is off unless configured) and refuses a player; a
   player's `POST /api/local-ai/test` is refused.
5. **The DM's contextual cards** on the start map, by the requests the cards send: a light put out and the room lighting
   reset (`/api/room-light-state`, a player refused), a door locked through the room setup save, and an area's Dexterity save
   asked of one hero (only that hero's player is asked) and answered. The mode switch itself is page code (covered by
   `dm-ui-modes.test.js` and the live pass below).
6. **A room with heights** (Halloween: the Haunted Doll House landing, 10 ft; Winter: the Sanctum balcony, 10 ft): a player
   walks the stairs and is told the ground; the DM's 3D ruler asks the ground under two points (a player refused); the
   fight's monster is put on the ledge, pushed off it (a fall request to the DM alone), the DM applies the fall (prone,
   damage; a player refused); a hero is flown at 20 ft (every screen that sees it gets the height) and landed.
7. **The fight and its "Won when".** The DM's catalog carries the victory (Halloween: the lair note's; Winter: the area
   events'); no player's catalog has it. Initiative rolled, turns moved on; one player's screen drops out mid-fight, the DM
   plays on, the player comes back on the same round and turn, with the order less the hidden creature, and rolls. The monster
   falls to 0 hit points: the goal resolves by itself, once, and players see it done. The fight is ended.
8. **The party ledger.** A thing kept back, a thing shown and taken by a player for their own hero (another player's hero
   refused), coins, a split, experience points, a session note.
9. **Backup and restore** through `/api/v1/game/backups`: what was added after the backup is gone after the restore, and
   every screen has the restored game; a player refused.
10. **Export and import through the library API**: the campaign copy (with its goal) exported as a ZIP, checked
    (`?step=check`) and imported; the import validates. The shipped pack itself (as mounted) exports to a ZIP the import
    takes.
11. **No DM data to a player, in any message.** Every message every player screen was sent, from its hello to the end
    (including the screen that dropped out), is checked for the DM's keys (`areaEvents`, `victory`, `opensWhen`, `doneWhen`,
    `goalAuto`, `trust`, `fall`, `elevation`, `slope`, `regions`, `forms`, `dmKey`, `monsterCombatRolls`, `shownContent`,
    `fought`, `counterplay` and more), hidden tokens, the ground under another hero, secret or DM-only chat lines, and the
    words of a hidden creature, the thing kept back, a DM-only line and both DM keys. A control check first finds each of them
    on the DM's screen, so the check can see them.

Measured (8 runs, all passed after the fixes): Halloween about 12 s, Winter about 31 s (13 s of it moving the 196 MB Winter
pack through export and import). Action to every screen: 50 to 130 ms.

**The assistants.** The local assistants of Phases 8 and 9 do not exist yet. What exists of the DM side (the
`/api/local-ai/status`, `test` and `pull` routes and the DM's panel, `local-ai-server.test.js`, `local-ai-client.test.js`) is
the DM's alone and answers "off" without a configured provider; no player assistant exists. That part of the item stays open
until those phases are built.

## 2. Live multiplayer

Real pages of this branch's client, each joined through its own `?join=` link: three players and a DM in a headless browser, one
browser context each (its own storage), driven through each page's own `send()`; and a fourth player plus a second DM screen
in tabs of the desktop browser. One server (port 30702), one game at a time, both campaigns in a row.

| Campaign | What was played | Steps | Latency, send to every page (median / p95 / max) | Desyncs | Page errors |
| --- | --- | --- | --- | --- | --- |
| Halloween | The hall, then the whole Vampire Lair: its two Vampires out of hiding, initiative, every hero's turn (move, attack roll, damage, turn done), the Vampires' attacks rolled and resolved, a player's page reloaded mid-fight, both Vampires down, the fight ended, the Essence bottled, candy, loot, back to the hall | 36 | 79 / 147 / 165 ms | 0 | 0 from the app |
| Winter Wonderland | The opening in the Sanctum: Eldrivar's read-aloud, every hero moving, the mission note shown, "Five relics", a player's answer; then the Entrance Courtyard: two Hollow Spirits out of hiding, initiative, the fight to the end | 23 | 114 / 213 / 258 ms | 0 | 0 from the app |

A desync is checked after every step on every player page: the map, every token it has (it exists on the DM's screen, at
the same place, and is not hidden), its own hero's hit points and room, and the fight's round and current turn. The one
request refusal per run was the driver's own mistake (it asked for a monster attack on a hero's turn); the server refused it,
as it should. The desktop tabs (Player Four with a hero of its own, and a DM screen) received all 22 updates of the Winter
run and ended on the same room and fight result as the DM; Player Four's page rolled from its own d20 button in the Vampire
Lair and saw only its own hero in the dark ("A hidden enemy acts"). Starting the second game sent both tabs back to the start
screen, as switching the running game does. No console errors in the desktop tabs.

The live pass found one bug (below: a hero made through the API started at 10 of 12 hit points).

## 3. Upgrades and backward compatibility

- **Earlier saves on today's code.** `upgrade-compatibility.test.js` (the 0.4.0, pre-renumbering, pre-candy, pre-discovered,
  0.5.0 and 0.6.0 fixtures) passes unchanged.
- **0.7.0.** New fixtures `app/tests/fixtures/saves/v0.7.0.json` and `v0.7.0-game.json`, written by the 0.7.0 server (the tag
  `v0.7.0`, run from a throwaway worktree on port 30703 with a temporary data folder) playing a short Winter Wonderland night
  with generic heroes: two built heroes (one wounded), a fight a turn on, the party's list (a thing shown, a thing kept back),
  coins, experience points, a session note, a pin and a sketch. `app/tests/upgrade-0.7.0.test.js`: today's server lists the
  game as it was, refuses a wrong key, resumes it with its key; heroes, wounds, points, tokens, fight, party list, coins,
  notes, pin and sketch are as saved; a player sees the shown thing and never the kept one or the notes; play goes on (the
  fight, a thing taken, flying, a DM-only line by the API fields); the save after playing on still holds everything the old
  save held; the game's record is unchanged but for when it was last played.
- **Rollback to 0.7.0** (by hand, a script on a copy of that 0.7.0 data folder; 26 checks, all passed): today's server
  resumes the 0.7.0 game, adds a thing, moves the fight, flies a hero, writes a chat line, starts a Halloween game, makes a
  custom campaign with a goal that opens and resolves by itself, saves it and starts a game of it. Then 0.7.0 on the same data
  (port 30706): all three games and the custom campaign are listed; the Winter game resumes with everything today's server
  added (the thing, the chat line, the fight, the heroes' hit points) and plays on; the flying height it does not know is
  kept in its save; the Halloween game and the custom game resume; the custom goal is in 0.7.0's Events panel; no error in
  its log. Then today's server once more: the game resumes with the flying height and the thing.
- **The container image** was not built: Docker is not installed on this PC, and the live machine's Docker is not used for
  tests. The image's start is still checked by the continuous integration's container smoke test.

## Bugs found and fixed

| Bug | Found by | Fix | Test |
| --- | --- | --- | --- |
| `chat` and `roll` read only `channel`; the `dmOnly`, `to` and `group` fields API v1 documents were ignored, so a line a program sent to the DM alone went to everybody | the integration test's leak check | the server reads both; a private line whose people cannot be found goes to the DM; `channel` documented (OpenAPI 1.2.0), `docs/api.md` corrected | `chat-channel-fields.test.js` |
| The library export of the Halloween campaign could not be imported (two view files the import refuses, and no `campaign.json`) | the integration test | the export leaves out what an import refuses (and logs it) and gives a pack without `campaign.json` one with every feature on, as a copy of it gets | `campaign-export-roundtrip.test.js` |
| A guided-builder hero sent without hit points started at 10 (10 of 12 for a first-level fighter); a sheet sent again without them was set back to 10 | the live pass | a new built hero starts at its maximum; a sheet in the game keeps its hit points | `character-builder-server.test.js` |
| The test server kit's three-minute lifetime was too short for a scenario that moves the Winter pack several times | the integration test | `server()` takes `lifeMs` | used by the new tests |

## Risks to live play

- **Winter's export is close to the import limit.** The Winter Wonderland ZIP is 196 MB; the import takes at most 200 MB.
  More art in the pack will make its export one the import refuses (`campaign-export-roundtrip.test.js` will say so first).
- **A busy server and kept-alive connections.** Moving a 200 MB campaign keeps the server busy for seconds. In the test, the
  next request from a program on a kept-alive connection was reset about one run in three; the test now sends such requests
  on connections of their own. Browsers retry such a request on a fresh connection; a script should too. Not seen in play.
- **Whole-sheet saves.** A sheet sent without hit points keeps its hit points now; other missing fields still take the plain
  sheet's defaults, as before (the page always sends the whole sheet).
- **The assistants.** Phases 8 and 9 are not built; the integration item stays open for them.

## Commits

On `dev/integration`: the end-to-end scenario with the chat channel and export fixes; the 0.7.0 save fixtures and their test;
the full-hit-points fix; this record. Full suite: `node --test app/tests/*.test.js` 2645 tests, 2643 passed, 2 skipped, 0 failed; `python -I -m pytest -q tools/tests/` 90 passed, 1 skipped.
