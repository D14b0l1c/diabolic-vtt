# System acceptance plan

Phases 11 and 12 of the [roadmap](roadmap.md) end with the whole system checked together: performance and stability, browser and mobile compatibility, offline and remote connectivity, and security. This plan says what is measured, the target each measurement must meet, how it is run, and the results so far. The baselines below were measured on 2026-12-10 on one Windows 11 host (Node 24, loopback network) and recorded in `546d0ce`, on `dev/vtt-system-assurance` from main `f256def` (before the 0.5.0 work on versioning). The fixes recorded later name their own commits. Final verification repeats every section on the release candidate and on the deployment host.

## Running the suites

```sh
node --test --test-concurrency=1 app/tests/performance/*.test.js
node --test --test-concurrency=1 app/tests/security/*.test.js
```

Run them one file at a time (`--test-concurrency=1`) and not while another test run is busy on the same host: run side by side, the timing targets measure the other runs. Each test starts its own server on a free port from 30900 to 30999 with a temporary data folder, never the game's port or data, and removes it afterwards. The two folders are not part of the regression run (`node --test app/tests/*.test.js`), which every change must pass. Both suites are required checks in CI and release gates (see [Continuous integration](#continuous-integration) below). Every measurement is printed as a test diagnostic line starting `baseline`, for example `baseline multiplayer-sync {...}`, so a run's numbers can be compared with the tables below.

A test marked `todo` records a finding that is not fixed yet. It runs and reports, but does not fail the run. Its `todo` text names the finding's id (`todo: "finding S5 is open"`), and the finding stays in the table below until it is fixed. Fixing the finding makes it pass, and then the `todo` mark is removed. A test in these suites is never skipped: `tools/ci/assurance-gate.js` fails CI on a skipped test, on a `todo` that names no open finding and on one whose finding is fixed.

`app/tests/performance/assurance-kit.js` is the shared harness. `probe.js` is loaded into the test server with `--require` so a test can ask the server for its memory after a full garbage collection. A test that starts its server with `clock: true` runs it on a test clock: `probe.js` replaces `Date.now` before `server.js` loads with the real clock plus an offset, and `s.advanceClock(ms)` moves it on, so a time-window limit is tested without waiting out the window. `server.js` is not changed for testing.

## Continuous integration

`.github/workflows/ci.yml` runs on every pull request, every push to main and every night (and by hand), and `release.yml` runs all of it again for a release. The jobs for this plan:

| Job | Command | Blocks |
| --- | --- | --- |
| Security suite | `node --test --test-concurrency=1 app/tests/security/*.test.js` | every merge and every release |
| Performance suite | `node --test --test-concurrency=1 app/tests/performance/*.test.js` | every merge and every release |
| Container smoke test | build the image with the commit, start it on a throwaway volume, `node tools/ci/smoke-health.js --url ... --expect-version <version> --expect-build <commit>` (GET `/api/health` and `/api/version`), then the image's own health check must turn healthy | every merge and every release |
| Assurance gate | `node tools/ci/assurance-gate.js` | every merge: no skipped test, every `todo` names an open finding |
| Release findings | `node tools/ci/assurance-gate.js --release` (in `release.yml`) | a release, while any critical or high finding below is open |
| Endurance | `ENDURANCE_ACTIONS=15000 node --test --test-concurrency=1 app/tests/security/long-session.test.js`, then the memory test and the whole performance suite three times in a row | nothing on its own: it runs nightly and by hand, never on a pull request; a failure is investigated and recorded here as a finding |

Each job writes the commit it tested at the top of its job summary, and the container smoke test checks that the image reports that commit as its build. CI only builds and checks: it never tags, publishes an image, creates a release or deploys (`app/tests/ci-pipeline.test.js` fails a workflow that tries). An unresolved finding is documented in the table below and kept as a `todo` test; it is never skipped to make a run pass.

## Performance and stability

Targets are for one host serving a table of up to eight screens (a DM, six players and a shared table screen) on a LAN. They leave room for a busy shared test host; the measured numbers are well inside them.

| Area | Test | Target | Baseline 2026-12-10 |
| --- | --- | --- | --- |
| Multiplayer sync | `multiplayer-sync`: 40 rounds of a DM move, a player's own move and a chat line, timed until all 8 screens have it | p95 at most 150 ms, slowest at most 1 s, state message at most 256 KB | DM move p95 38 ms (max 43), player move p95 39 ms (max 52), chat p95 21 ms; state message 11 KB (30 tokens) |
| Sync order | 30 moves of one token sent at once | every screen ends where the DM does, in the server's order | 30 moves settled on 8 screens in 0.8 s, same order everywhere |
| Map rendering, first load | page, engine bundle, catalog and first event-stream message, 10 loads | p95 at most 1.5 s, first message at most 1 MB | p95 227 ms; page 54 KB, bundle 174 KB (cached by ETag) |
| Map rendering, shipped campaign | the Halloween campaign: first loads as the DM and every room picture | first load as above; every room picture within 2 s on the host | first load p95 117 ms; DM first message 18 KB, catalog 15 KB; 21 rooms, 29.5 MB of pictures, largest 2.8 MB sent in 35 ms |
| Map rendering, runtime vision | 30 moves in a 111-wall room with 34 tokens, 4 players with vision on | p95 at most 250 ms, slowest at most 1.5 s | vision off p95 27 ms; vision on p95 63 ms (max 66); player state 9 KB |
| Concurrent requests | 640 mixed requests (page, bundle, catalog, health, a room picture, chat, moves, token letters) from 16 clients at once, 8 screens connected | all answered correctly; p95 at most 500 ms, slowest at most 3 s; at least 50 a second (the floor), 100 or more on a quiet host (the target) | about 470 a second, p95 79 ms, slowest 123 ms; no connection lost. On the busy shared host: 98 a second, p95 413 ms |
| Memory | heap after a full collection: at start, table set up, after 2 000 actions, after 300 screens came and went | heap at start at most 96 MB; growth at most 32 MB in the session and 8 MB for the screens; resident at most 384 MB | heap 9.0, 10.3, 11.2, 11.2 MB; resident 64 to 78 MB; chat kept to 300 lines; every screen that left is gone |
| Save reliability | an action until it is in `state.json` (20 times); a reader on the file during 600 actions | p95 at most 1 s; no reader ever sees a half-written file | p95 347 ms (the 300 ms save delay); 190 reads during the burst, none partial |
| Save after a crash | server killed outright: after a quiet second, and in the middle of a burst | nothing lost after a quiet second; mid-burst the file is whole and only the newest actions can be missing | after a quiet second nothing lost; mid-burst the file was whole, the 200 burst actions were lost (finding P1) |
| Large game | 200 sheets and 500 tokens (the token limit) | written within 2 s, read back whole, limit enforced | 321 KB written in 382 ms; restart 0.6 s; token 501 refused |
| Steady play | an action every 150 ms for 4 s | the file on disk never more than 2 s behind during sustained activity | was 3.9 s behind (finding P1); fixed in `727e5e8`: a save is written at most a second after the first unsaved action, and this test passes since `e3f26ba` |
| Homebrew imports | `homebrew-imports`: a DM and five players play while 2,000 entries (9.5 MB), a second version of them and 49 MB of rooms are checked and installed; then the server is killed right behind an install | half of all moves within 150 ms, slowest at most 1 s; everything back, nothing twice | 2026-12-28, a cloud machine: half within 15 ms, p95 105 ms, slowest 250 ms ([more](engineering/homebrew-acceptance.md#measured)) |

## Security

| Area | Test | Expected | Result 2026-12-10 |
| --- | --- | --- | --- |
| Malformed actions | `malformed-requests`: all 78 action types, 7 hostile field sets each, as a player and as the DM (1 092 requests) | never a server error; the server keeps running; nothing reaches `Object.prototype`; no refusal is a JavaScript error | no 5xx (204: 417, 200: 35, 400: 283, 403: 357); no refusal leaked an internal JavaScript error |
| Bodies | empty, broken, non-object, 49 000-deep arrays, 15 000-deep objects, `__proto__` and `constructor` keys, 2 MB | refused; a player stays a player | all refused with 400; over 100 kB answered 413 `TOO_LARGE` (S2 fixed) |
| Body limits | every route that reads a body (14 routes, and sign-in in protected mode): declared over its limit, declared 5 GB, sent chunked past its limit, `Expect: 100-continue`, a sender that keeps sending slowly | 413 in the route's own form, before the body is read; nothing kept; the route does not run | all 413; no `100 Continue` for an oversized body; the slow sender is closed after 10 s (S2 fixed) |
| Security headers | `security-headers`: pages, scripts, the style sheet, the API, files, uploads, 400, 403, 404 and 413 answers, the event stream; the pages and client scripts read for inline scripts, handlers and style attributes | `Content-Security-Policy` without `'unsafe-inline'` or `'unsafe-eval'`, `frame-ancestors 'none'`, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy: same-origin` on all; the client needs no inline allowance | all as expected (S3 fixed); see the browser check below |
| Paths | 26 attempts to leave the served folders (encoded, double-encoded, backslash, overlong UTF-8, the private map-configs folder) | nothing outside the served folders is sent | nothing leaked |
| Connections | an oversized header, other methods, 60 half-sent bodies and 20 half-sent headers held open | other screens still answered at once | health answered in 11 to 18 ms with 80 stalled connections; oversized header reset |
| Map uploads | `upload-security`: no DM, wrong types, truncated files, HTML after the PNG end, over 16 000 px, over 64 megapixels, over 20 MB, hostile names | refused; names made harmless; served as an image with `nosniff` | all as expected |
| Token pictures | wrong types, empty, over 5 MB, count limit, hostile names; an HTML or SVG body sent as `image/png`, a picture sent as another picture type (wrong extension), truncated PNG, JPEG, WebP and GIF files, a page after the PNG end, the type matched only inside the header; files in the folder that are not pictures | refused with 400 and not stored; stored under the checked format's extension; sent back byte for byte as that one image type with `nosniff`; other files in `/uploads/` answer 404 | all as expected (S1 fixed) |
| Saved games | list, back up, import, restore and read the game as a player or with no connection; hostile imports; hostile backup ids | 403 for players; imports checked; 10 MB limit; ids cannot leave the folder | all as expected |
| Long session | `long-session`: 1 500 actions with secret rolls, a hidden token, whispers, a group chat and lines to the DM, one screen dropping out 15 times | no private item ever reaches the wrong screen; chat bounded; dropped screens gone | no leak; about 240 actions a second; chat 300; 6 connections left as expected |
| DM passphrase | the right passphrase first; then 300 wrong guesses with `DM_PASSPHRASE` set; then the right passphrase inside the guess limit's window, a minute before it passes and after it (test clock) | the right passphrase works before any guess; no guess becomes the DM and their actions are a player's; after 20 guesses the address is held as a player without checking, the right passphrase included, until the 15-minute window passes, then it works | 2026-12-10: none did; the right passphrase works (finding S4: guesses are not slowed down). 2026-12-11, after the S4 fix: as expected; 279 of the 299 guesses held without checking |

Not covered yet (Phase 12): the two local assistants' permission scopes (Phases 8 and 9). Roles in protected mode (player sign-ins, hero ownership, the DM's routes) are tested in the regression suite (`authorization-matrix`, `session-security`, `sse-authorization`, `authentication`), not yet in these suites.

## Findings

Each finding is fixed on a branch of its own; this plan's branch holds only tests and documentation. Unfixed critical and high findings block Phase 12 acceptance and every release (`node tools/ci/assurance-gate.js --release`, which reads this table: a finding is open until its "Proposed fix" cell starts with "Fixed"). On main today P1, S4, S1, S2, S3 and S5 are fixed; C1 is fixed on `dev/vtt-phase-1-closeout` and G1 on `dev/vtt-game-switch-rollback`. B1, of medium priority, is open; no critical or high finding is.

| Id | Priority | Finding | Risk | Proposed fix |
| --- | --- | --- | --- | --- |
| P1 | Critical | `save()` moves its 300 ms delay later on every action, so during steady play (a token being dragged, a busy combat) nothing is written until the table pauses. Measured: 3.9 s behind after 4 s of an action every 150 ms; a server killed in the middle of a 200-action burst lost all 200. A clean stop (`docker stop`) writes the waiting save, so only a crash or power loss loses play. | A demonstrated loss of play: a crash during a long busy stretch loses that stretch | Fixed in `727e5e8`: a save waits for 300 ms of quiet but never more than 1 s after the first unsaved action (`save-cadence` test, and this suite's steady-play test) |
| S1 | High | `/api/upload` takes a token picture on its `Content-Type` alone (matched anywhere in the header: `text/plain; image/png` passes) and does not check the bytes. Any bytes, a page among them, are stored and sent back as `image/png` from the game's address, without `X-Content-Type-Options: nosniff`, which the map pictures have. Browsers do not run a page sent as an image type, so this is hardening, not a hole. | Low in today's browsers; anyone who can reach the game can store files | Fixed: the `Content-Type` must be a whole accepted media type and the bytes a whole picture of that type (signature and structure), or 400; `/uploads/` sends only picture extensions, typed by extension, with `nosniff` (`upload-security` tests) |
| S2 | Medium | An action body over 100 kB is cut off by closing the connection instead of an answer. Nothing is stored and the server keeps running. | Low: a screen sees a network error instead of a sentence | Fixed: one body reader for every route answers 413 in the route's own form (`TOO_LARGE` in JSON on the API routes), refused from the `Content-Length` before the body is read, nothing kept past the limit, the rest dropped within 25 MB and 10 s (`malformed-requests` tests) |
| S3 | Medium | The app's pages are sent without `Content-Security-Policy`, `X-Frame-Options` or `X-Content-Type-Options`. | Low on a trusted LAN or overlay | Fixed: every answer carries a strict `Content-Security-Policy` (only the app's own scripts and styles, the API docs page's inline style by hash, no style attributes), `X-Frame-Options: DENY` with `frame-ancestors 'none'`, `nosniff` and `Referrer-Policy: same-origin` (`security-headers` tests; the DM's and a player's screens show no policy violation in the browser) |
| S4 | High | Wrong `DM_PASSPHRASE` guesses are not slowed down: 300 took 7 s. | Low with a long passphrase; it crosses LAN HTTP in the clear anyway (see [networking](networking.md)) | Fixed with the guess limit in `4339f7b`: after 20 wrong guesses from one address in 15 minutes that address is connected as a player until the window passes ([security model](security-model.md)) |
| B1 | Medium | `POST /api/v1/game/backups/import` takes any JSON object as a saved game: a campaign's rules file or a homebrew file is stored as a manual backup with no warning, and restoring it empties the table (no heroes, no tokens). A ZIP or a CSV is refused. | Low to medium: it takes the DM's import and restore of the wrong file, and the game as it was is kept as a "before restore" backup | Open: refuse a file that has none of a saved game's own fields, and name the kind of file when it is known. The `workshop-baseline` regression test records today's behaviour and changes with the fix |
| H1 | Medium | A saved hero loaded into a game that does not have its homebrew entries is changed without a word. The id stays in the build, but the item no longer counts (a hero in custom plate goes from AC 18 to 12) and the inventory shows the raw id as a name. When the other game has the same id with other numbers, those are used. | A player finds out in play. Nothing is lost: the hero's own game still has the right numbers | Fixed: a saved hero keeps the numbers of the homebrew it uses inside its build (`carry` in `app/engine/hero-file.js`), and they count before the lists of the game it comes into (`workshop-baseline` test) |
| S5 | Low | `dawnStep` sent by the DM without `by` before the Fifth Toll is refused with a JavaScript error (`Cannot read properties of null (reading 'done')`) instead of a sentence: `CampaignLedger.dawnAdvance` returns nothing there and the action reads it. Nothing changes and the server keeps running. Found by `malformed-requests` on 2026-12-11. | Low: the DM's own action; a screen sees an unhelpful message | Fixed: the server always hands the ledger a step (a missing or odd `by` is none, never the tracker's), so a `dawnStep` before the Fifth Toll is refused with "The dawn countdown starts with the Fifth Toll." and one without `by` or with any `by` but 1 or -1 with "Step the countdown by one round."; a refused step changes nothing and posts no chat line (`malformed-requests` and `halloween-finale` tests) |
| C1 | Low | A page error on the DM's screen from the map editor (see the browser matrix). | Low: nothing visible | Fixed in `ddad63e`: the editor draws nothing until the picture and the grid have a size, and draws on the picture's load or a resize (`door-kinds` test) |
| G1 | Medium | A switch to another game that fails in its last writes is not undone. `useGame` has already put the new game in place when it writes `games/active.json` and then the new game's `game.json`; its way back covers only loading the game. When `active.json` cannot be written, the resume is answered 500 but the new game runs, the screens of the game left stay connected without `gameChanged`, their actions land in the new game, the next change of the board sends them its state, and a restart goes back to the old game. Resuming the new game again answers 200 without writing `active.json` or telling the screens. | Needs a disk fault or a file held open during a switch. No saved data is lost, but play is written into the wrong game, players see a game whose code they never gave, and a restart changes the game | Fixed: writing `active.json` is part of the switch. When binding, loading or writing the other game fails, the game left goes on as it was in memory, no screen is told anything and a disk failure is answered 507 `SAVE_FAILED`; the same request made again makes the whole switch. A new game that could not be started is not kept, a refused switch keeps the save that was waiting, and a failed last-played date is only logged (`game-switch-storage` tests) |

## Browser and mobile matrix

The page is checked by hand with a DM and players for the final verification. The automated smoke check below opens the shipped Halloween campaign on a local test server in a headless browser, joins as the DM and as a player (`/?join=dm&name=...`), and records page errors, layout overflow and drawing frame times; it does not replace the hand check.

Automated smoke check, 2026-12-10 (headless, fresh profile each time, on the busy shared test host, so load times are an upper bound):

| Browser | Screen | DM | Player |
| --- | --- | --- | --- |
| Chrome 158 (Windows) | desktop 1366 x 768 | joins, room picture shown, frames 17.5 ms, no overflow; one page error (finding C1); loaded in 3.0 s | joins, room picture shown, frames 16.7 ms, no errors; loaded in 3.2 s |
| Chrome 158, phone emulation | 390 x 844, touch | joins, picture shown, frames 16.7 ms, no sideways scrolling; finding C1; loaded in 6.1 s | joins, picture shown, frames 16.7 ms, no errors; loaded in 12.6 s (busy host) |
| Edge 158 (Windows) | desktop 1366 x 768 | joins, picture shown, frames 16.7 ms; finding C1; loaded in 1.9 s | joins, no errors, frames 16.7 ms; loaded in 3.4 s (picture not yet shown when checked) |
| Edge 158, phone emulation | 390 x 844, touch | not run (the headless browser did not open its page in two tries; check by hand) | joins, picture shown, frames 16.7 ms, no errors; loaded in 1.9 s |
| Firefox (desktop and Android) | | not yet tested | not yet tested |
| Safari (macOS and iPhone or iPad) | | not yet tested | not yet tested |
| A real Android phone and a tablet on Wi-Fi | | not yet tested | not yet tested |

Finding C1: on the DM's screen the page logs `<circle> attribute r: Expected length, "Infinity"` from `map-editor.js`. A light or handle radius is divided by the editor's zoom before the editor has a size, so the zoom is 0. Nothing visible breaks. Fixed in `ddad63e`: the editor skips drawing until it has a size.

The hand check for each row: join as the DM and as a player, open a room, move a token, roll, use the ruler, open a sheet, chat, rotate a phone or tablet, and reload during play.

## Offline and remote connectivity

| Case | How it is checked | Result 2026-12-10 |
| --- | --- | --- |
| Offline LAN, no internet | the host and screens on one network with the internet unplugged; join, move, roll, upload a token picture, restart the server | Not yet run for this plan. The server needs nothing from the internet once the image is built ([networking](networking.md)); the test servers above run on loopback with no internet use |
| Remote over a private overlay network | one remote player through the overlay and local players on the LAN in one session | Not yet run for this plan |
| Remote on a slow link | a phone on mobile data through the overlay | Not yet run. The largest Halloween room picture is 2.8 MB: about 2.3 s at 10 Mbit/s the first time a room is opened, then cached for 5 minutes; state updates are about 10 to 20 KB each |
| Dropped connection | a screen's network drops and comes back | Automated: `long-session` drops a screen 15 times; it comes back with its own view and nothing private. By hand: not yet run on Wi-Fi |
| Server restart mid-session | the server is restarted while screens are open | Automated: `save-reliability` restarts on the saved game. By hand: screens reconnecting by themselves, not yet run |

## Final verification (Phases 11 and 12)

1. Run the regression suite, then both suites above on the release candidate on a quiet host, and record the `baseline` lines against the tables.
2. Run the same suites on the deployment host (the container's Node and disk), with the same test-only port range and a temporary data folder, never the live game.
3. Fix or accept each finding; remove the `todo` mark from the tests of the fixed ones.
4. Complete the browser and mobile matrix and the connectivity table by hand with a DM and players.
5. Tick the Phase 12 items in the [roadmap](roadmap.md) that these results support.

## Decisions

Owner approved recommendation, 2026-12-10: the targets above are accepted for a family LAN table of up to eight screens, with the concurrent throughput floor at 50 requests a second (100 remains the target) and a two-second limit on how far the saved game may fall behind sustained play. The performance and security suites stay out of the regression run as separate release gates. This branch is tests and documentation only; P1 is fixed first, on its own branch, then S1 and S4, then S2, S3 and C1. A known finding may keep a `todo` test until it is fixed.
