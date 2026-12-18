# Phase 12 test results: regression, performance and security

Results for roadmap Phase 12 and for the Phase 1 item "Complete full engine regression testing", on branch `dev/test-hardening` from main `207ff0a` (after Phase 16D, vision with height). Measured on 2026-12-17 on one desktop host with Node 24.19, on a loopback network, while other test runs were busy on the same host, so every time below is an upper bound. Targets and earlier baselines are in the [system acceptance plan](system-acceptance-plan.md); this page does not tick roadmap items.

## Summary

| Phase 12 item | What was done | Result |
| --- | --- | --- |
| All automated regression tests run | The whole regression suite run four times, the security and performance suites and the assurance gate | The last three full runs on the final commit: 2 535 tests, 2 533 pass, 0 fail, 2 skipped on purpose; security 20 of 20; performance 13 of 13; gate passed |
| All test failures are resolved | The random play-through failure was looked for (20 stress passes) and could not be reproduced; four timing assumptions in the test kits were made robust and the play-through now keeps its whole failure story | No failure open; the random failure is not proven fixed, only made diagnosable (see below) |
| Performance and stability | New `performance/elevation.test.js`: a room with ledges, a ramp, 80 low walls and lights at a height, 44 tokens moving, heroes climbing and flying, and a long session that must level off in memory | Passes; numbers below |
| Browser and mobile compatibility | New `tools/ci/browser-smoke.js`: two desktop browsers of one engine family, headless, at desktop, tablet and phone sizes, DM and player; a hand walk of every room in a desktop browser | 12 of 12 screens pass after one fix (below); browsers of other engines and real devices are still open |
| Offline and remote connectivity | New `connectivity.test.js`: no outside requests in the client or server code, a whole session on a machine with no network, a dropped screen coming back, a server restart mid-session | Passes |
| Security: roles, data isolation, the assistants' permission scopes | New `security/route-sweep.test.js`: every `/api` route on a real protected server, signed out, as a player and as the DM; a strict check that every `/api` route has an explicit row in `engine/authorization.js` | Passes; the assistants of Phases 8 and 9 do not exist yet, their scope tests are listed as open |
| Phase 1: full engine regression, browser check of every room | All 21 Halloween rooms entered in a browser by the DM with two player screens, vision on | Passes; how it was driven is said below |

## Regression runs

`node --test app/tests/*.test.js` from the repository root:

| Run | Commit | Tests | Pass | Fail | Skipped | Time |
| --- | --- | --- | --- | --- | --- | --- |
| 1, before any change | `207ff0a` (main) | 2 524 | 2 522 | 0 | 2 | 6 min 18 s |
| 2 | `7ace3f1` | 2 535 | 2 531 | 2 | 2 | 9 min 56 s |
| 3 | `87590aa` | 2 535 | 2 533 | 0 | 2 | 6 min 54 s |
| 4 | `87590aa` | 2 535 | 2 533 | 0 | 2 | 4 min 01 s |
| 5 | `87590aa` | 2 535 | 2 533 | 0 | 2 | 4 min 33 s |

Run 2 found two failures, both fixed before runs 3 to 5 (see Bugs, item 2). Runs 1 and 2 shared the host with the browser checks and other test runs. Every run included the Halloween and Winter Wonderland play-throughs (21 of 21 Halloween rooms each time).

The two skipped tests are skipped on purpose and say why: a save waiting when the server is told to stop (this host's system ends a process without a stop signal) and a comparison with main of runtime vision that is already on main.

Security suite (`node --test --test-concurrency=1 app/tests/security/*.test.js`): 20 tests, 20 pass. Performance suite (`node --test --test-concurrency=1 app/tests/performance/*.test.js`): 13 tests, 13 pass. Assurance gate: passed, 7 findings, none open.

## The random play-through failure

The laptop gate saw `campaign-play-through.test.js` fail twice at random (rooms 02 and 09); the failure text was not kept.

Looked for: the play-through file run 20 times, four copies side by side at once (five rounds), on the busy host: 20 of 20 passed, 440 room play-throughs. Not reproduced.

What the play-through waits on, and what was changed (test code only):

1. **`until` counted tries, not time** (`darkness-kit.js`): 400 tries of 15 ms were meant as 6 seconds. It now waits by the clock, up to 30 seconds, and says how long it waited. A wait that passes is as fast as before.
2. **A server start had 20 seconds** (`server-test-kit.js`): a Halloween server takes 2.5 to 5 seconds to start on this host when busy; with the whole suite copying campaign packs beside it on a slow disk it can take far longer. A start now has 60 seconds, and a timeout says how long it took.
3. **A DM connection could outlive its server** (`server-test-kit.js`, `assurance-kit.js`): the DM connection a test's actions use was kept per address and dropped only when its stream closed. A later server on the same port (the system hands out ports again, and the assurance kit restarts on the same port) could be sent the old server's connection id: its actions would be refused as a player's. The kept connection is now forgotten when its server stops, and a closing stream removes only its own entry.
4. **The failure text was lost**: a play-through failure now names its room, the step it was in (the DM's screen, the heroes, into the room, the monsters, initiative, vision, leaving, coming back), how long that step and the steps before it took, and the last lines of the server's own output. A passing run prints each room's step times as a test diagnostic.

The nightly endurance job now runs the play-through five times side by side and prints the failure story if one fails. Which of 1 to 3 caused the two failures is not proven.

## Performance and stability

`performance/elevation.test.js`, from the final performance suite run (13 of 13 passed):

| Measurement | Result | Target |
| --- | --- | --- |
| A monster move reaching all 5 screens, room with heights (80 low walls, 6 ledges, a ramp, 2 lights at a height, 44 tokens, vision on): p95 | p95 52 ms, slowest 61 ms | 250 ms p95, 1 500 ms slowest |
| The same room with every height taken out: p95 | p95 38 ms, slowest 40 ms | (comparison) |
| A hero's own climb, step down or flight, answered: p95 | p95 52 ms, slowest 63 ms | 250 ms p95 |
| A player's state message in that room | 16.1 KB | |
| Long session: 3 blocks of 500 actions (monster and hero moves, flights, rolls, chat) in that room | heap 12.7 MB at the start, then 14.2, 14.4, 14.3 MB; growth per block 1.5, 0.2, -0.1 MB; resident 129 MB; 48 to 51 actions a second | first block 32 MB at most, later blocks 8 MB at most, 384 MB resident |

The heights cost: one DM move at a time, 40 monsters and 4 player screens, vision on, measured on its own: 11 ms a move with vision off, 29 ms with vision on in the flat room, 45 ms with heights. Heights make vision about 1.5 times the work.

Under heavy load the same test did miss its target once: while the host's processor was fully busy with about 25 other test processes, the room with heights reached p95 911 ms (flat 385 ms), over the 250 ms target; the long session then ran at only 4 to 8 actions a second, yet its memory still levelled off the same way (14.2, 14.3, 14.3 MB). On a host that is not shared the targets hold with room to spare, but a game host that also runs other heavy work will feel heights first.

## Browser and mobile compatibility

`node tools/ci/browser-smoke.js --browser <path> ...` starts a throwaway server with the Halloween campaign on a test port, makes a hero for each player, and opens the game headless with a fresh profile at three sizes, as the DM and as a player. It records whether the screen joined, the room picture was drawn, the player plays a hero, sideways scrolling, page and console errors, and the time to the drawn picture.

| Browser (desktop) | Desktop 1366 x 768 | Tablet 820 x 1180, touch | Phone 390 x 844, touch |
| --- | --- | --- | --- |
| Browser A, version 159 | DM and player pass (1.0 to 1.4 s) | DM and player pass (1.2 to 1.4 s) | DM and player pass (1.3 s) |
| Browser B, version 159 (same engine family) | DM and player pass (1.0 to 2.1 s) | DM and player pass (1.1 to 1.3 s) | DM and player pass (1.0 to 1.3 s) |

The first run failed every player screen: the player's page asked for the DM's room scenes file and was refused (see Bugs). After the fix all 12 screens pass.

Still open: a browser of another engine on the desktop and on phones and tablets (not installed on this host, and the tool drives only browsers that speak the browser debugging protocol), real phones and tablets on Wi-Fi, and a hand check of each size (rotate, move, roll, ruler, sheet, chat, reload) as the [system acceptance plan](system-acceptance-plan.md#browser-and-mobile-matrix) lists. The desktop browser window used for the room walk could not be resized (it is maximized and shared), so the tablet and phone sizes were checked only headless.

## Offline and remote connectivity

`connectivity.test.js` (in the regression suite):

| Case | How | Result |
| --- | --- | --- |
| No outside requests in the page | the HTML (any `src`, style sheet, picture, frame or form), the style sheets (`url()`, `@import`) and the page's scripts (addresses in code, `fetch`, event streams, imports) are scanned | none; one link a person may click opens the free rules in a new tab, and the DM's assistant panel shows one setup line with an address, which it never asks |
| No outside requests from the server | `server.js`, `version.js` and every engine module are scanned for network modules, `http.request`, `fetch` and outside addresses | none, except the DM's optional assistant, which is off unless its address is set and then makes no request (checked) |
| A session with no network | the server runs with `net-guard.js`, which makes every outgoing connection, name lookup and fetch to another machine fail and writes it down; the page and every file it names, the catalog, rules, API docs, health, version, a DM and two players, 60 moves, rolls and chat lines, vision on, 5 room pictures, the assistant's status | 0 outgoing attempts; the guard itself is tested to refuse and record each kind |
| A dropped screen | Player One's stream is cut; the DM moves Player One's hero, says a line and rolls; the screen reconnects as the browser does | its hello has the move, the line, the roll, its sight and what it explored; a new connection id; its next move is accepted |
| A server restart mid-session | the game is saved, the server stops, every screen sees its stream end, a request while it is down is refused; screens retry every 250 ms until it is back | the DM and both players come back to the same game: positions, chat and each hero's explored map are kept; no connection is left over |

Still open: a real LAN with the internet unplugged, a remote player over an overlay network, a phone on mobile data, and a screen reconnecting by itself in a browser on Wi-Fi.

## Security

| Check | How | Result |
| --- | --- | --- |
| Every `/api` route has an explicit row | `authorization-matrix.test.js`: every `/api` path `server.js` answers (string or the start of a route pattern) must match a row of `engine/authorization.js` `ROUTES`, or be one of four named dashboard routes that are the DM's by the default on purpose (`/api/games`, `/api/games/...`, `/api/games/running`, `/api/join`); a new route fails the test until it has a row. Every `/api` row must still be a route | passes; checked to fail with a made-up route added to `server.js` |
| Roles on a real protected server | `security/route-sweep.test.js`: 62 routes, GET and POST, signed out, as a signed-in player and as the signed-in DM | signed out: 401 for every route that is not public; player: 403 for every DM route and never refused a player route; DM: never 401; no answer 500 |
| Data isolation between players | existing tests, run: `sse-authorization`, `player-payload`, `player-room-isolation`, `action-authority`, `long-session` (1 500 actions; no secret roll, hidden token, whisper or group chat reaches the wrong screen) | pass; in the room walk below no player screen was ever sent one of the 56 hidden monsters |
| Data isolation between games | existing `game-instances` tests: screens of a game left behind cannot act in the next one, join codes and DM keys are per game, protected sessions | pass |
| The assistants' permission scopes | the DM's optional assistant routes (`/api/local-ai/...`): signed out 401, a player 403, the DM allowed in protected mode; on a trusted table a request claiming to be the DM without the DM's connection is refused 403 | pass |

Open: the DM assistant (Phase 8) and the player assistant (Phase 9) are not built. When they are, these need tests: the player assistant answers only from what that player's screen may see (its own hero, revealed rooms, shown handouts, never DM notes or hidden tokens); it cannot act for another player's hero; the DM assistant is the DM's only in both modes; neither reaches anything outside the host; what either is asked is not shown to other players.

## Phase 1: every room in a browser (Halloween re-acceptance)

On a throwaway server (port 30680, a temporary data folder, the shipped Halloween campaign), in a desktop browser (version 159): the DM's screen, and two player screens on separate origins so each kept its own name and hero, Player One with Test Hero A and Player Two with Test Hero B. From the DM's page the DM's own actions were sent by a script in that page (the same requests its buttons send), room after room: open the lair group by hand for both heroes (the hall: the party walks out and back), switch vision on, look at the room, then set the monsters to 0 hit points, end the fight, remove the defeated and walk back to the hall. Each player page recorded, as its own screen received each room, what it showed.

| Rooms | DM screen | Each player screen |
| --- | --- | --- |
| All 21 (00 Start and lairs 01 to 20) | every room picture drawn (1024 px wide, the hall 1254 px); both heroes moved in every lair; the lair's own monsters placed hidden, 1 to 4 a room (56 in all); every action answered 204 or 200 | every room picture drawn and shown as the hero's room; sight and the explored map sent in every room; its hero drawn; no monster sent in any room and none of the 56 hidden monsters ever sent; no page error |

The only console errors on the three pages were from the browser's extension channel, not the page. The clicks themselves (the Devil's Die, the door choice, a move by drag) were not made by hand in this walk; they are covered by the earlier browser checks in [halloween-expanded-acceptance-results.md](halloween-expanded-acceptance-results.md).

## Bugs found and fixed

1. **A room's player line never reached the players, and every player screen logged a refused request.** The player's page fetched `content/room-scenes.json` to show the room's player-facing line, but that file is the DM's (it has the DM's summary, dice and villain spot) and a player is refused it with a 404. All 21 Halloween and 31 Winter Wonderland rooms have a player line. Fix (`0ba6541`): a player's catalog carries the player line of each room it is shown (`server.js` `catalogFor`), and the player's page reads it from there and no longer asks for the file (`client/encounter-controls.js`). The file stays the DM's. Test: `room-scene-player-line.test.js` (fails on the old server).
2. **Test kits** (not the application): the four timing and stale-connection assumptions above, and one more found by the second full run: `auth-kit.js` gave starting a game (which copies the whole campaign pack) the ordinary 20-second request limit, where the other kits give it two minutes. On the busy host the start in `sse-authorization` ("an old key stops at a game switch") took over 20 seconds and failed three times in a row; with the game-start limit it passes. The same run failed `die-numbered-lairs`, which compares the hall in a player's catalog with the DM's: the player's now carries its player line (fix 1), and the test now expects it.

## Commits

- `332749dc` Authorization matrix: every /api route needs an explicit row (Phase 12)
- `3b710b55` Connectivity tests: no outside requests, a session with no network, reconnect after a drop and a restart (Phase 12)
- `f9d0387b` Test kits: wait by the clock, a minute to start, no stale DM connection; play-through keeps its failure story (Phase 12)
- `32da5e3f` Performance: a room with heights, many tokens moving, and a long session that must level off (Phase 12)
- `54318948` Security: sweep every /api route on a protected server as signed out, a player and the DM (Phase 12)
- `6e331c60` CI endurance: the Halloween play-through five times side by side (Phase 12)
- `0ba65419` A room's player line reaches the players; a player's page no longer asks for the DM's room scenes file
- `7ace3f14` Browser smoke check: two desktop browsers headless at desktop, tablet and phone sizes (Phase 12)
- `0a4eb57d` Browser smoke check: browsers are named by path, none built in
- `87590aaa` Tests: a game start in the auth kit gets the game-start timeout; the hall in a player's catalog carries its player line
- this page
