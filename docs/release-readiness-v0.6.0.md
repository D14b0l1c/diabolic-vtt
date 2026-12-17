# Release readiness: v0.6.0

The checklist for Diabolic VTT 0.6.0, the release whose headline is the finished Winter Wonderland campaign, a playable preview beside Halloween Haunted Mansion. It has the form of the [0.5.0 checklist](release-readiness-v0.5.0.md): each item names its evidence (a commit or a test run) and is marked **PASS**, **FAIL** or **NEEDS-OWNER**. Nothing here tags, publishes, pushes, merges or deploys: the owner approves the release and makes the tag. The release steps are in [CONTRIBUTING.md](../CONTRIBUTING.md#releases); the version rules in [versioning.md](versioning.md).

- **Date:** 2026-12-16
- **Baseline:** `main` at `940c54a` (Merge dev/winter-playthrough-fixes), with the commits of `dev/release-0.6.0` on top. The release commit ("Release 0.6.0") is the last one, so it can be dropped if the release is held.
- **Where:** a Windows workstation with Node 24.19.0 and Python 3.11.5, no Docker. Test servers ran on their own ports (30760 to 30762) with throwaway data folders and the shipped campaign packs read only; never a live game.
- **The release tree:** every count below was taken on the tree of the release commit (version 0.6.0, the changelog section dated). This document was written after the runs; it and a one-line link fix in the tabletop reference are the only changes since, and the tests that read the documentation were run again with them in place.

## Summary

| # | Item | Result | Evidence |
| --- | --- | --- | --- |
| 1 | Full test suite on the release tree | PASS | 2325 tests: 2323 pass, 0 fail, 2 skipped; [Test counts](#test-counts) |
| 2 | Security and authorization tests | PASS | Security suite 18 of 18; 78 authorization tests; item 2 |
| 3 | Performance gate | PASS | Performance suite 11 of 11; assurance gate passed both ways |
| 4 | Upgrade from historical saves, including a save made on 0.5.0 | PASS | `upgrade-compatibility.test.js` 8 of 8; the 0.5.0 save in `a7e60f3` |
| 5 | Backup and restore | PASS | `game-backups`, `game-backups-panel`, the backup import in the upgrade tests |
| 6 | Container build, health check and rollback | NEEDS-OWNER | No Docker on this machine; steps in the [upgrade guide](upgrade-guide.md#050-to-060) |
| 7 | GitHub CI on Node 22 and 26, Python 3.12 to 3.15, the container job | NEEDS-OWNER | Only Node 24 and Python 3.11 here |
| 8 | Halloween still plays | PASS | 211 campaign integrity tests, 52 acceptance tests, both generated documents current |
| 9 | Flaky tests investigated | PASS (five causes removed, one bound raised) | `d5b6386`; [item 9](#9-flaky-tests-pass) |
| 10 | Skipped tests listed and explained | PASS | 2 in the Node suite, 1 in the tools tests; item 10 |
| 11 | Winter Wonderland: starts as a new game, 31 maps, 128 area events, 23 creature profiles, three endings | PASS | 96 automated tests, a smoke run here, the playthrough check of 2026-12-16 at `6525000` |
| 12 | Standalone packages and public export, both campaigns | PASS; export from the private vault NEEDS-OWNER | `2699207`; 91 tools tests; item 12 |
| 13 | Documentation agrees with the code | PASS; five status lines under `campaigns/` need a campaign branch | Item 13 |
| 14 | Asset register and licences | PASS | `license-notices.test.js` 6 of 6 |
| 15 | Version, image name, CHANGELOG and README in sync | PASS | `release-version.py check`, `release-check.js v0.6.0`, 25 version tests |
| 16 | Owner approves the release and the tag; going live | NEEDS-OWNER | This document |

**Before the tag,** the owner: approves the release (item 16); sees the Node 22, 24 and 26, Python, security, performance, campaign integrity and container jobs pass on GitHub for the release commit (items 6 and 7); verifies the image build, health check, backup restore and rollback on a throwaway container (item 6); and decides the wording changes under `campaigns/` (item 13), which this branch may not make.

**Decisions taken for this release** (owner approved recommendation, 2026-12-16):

- A second Compose profile, `winter`, ships in 0.6.0: its own container (`diabolic-winter`), port 30002 and data volume (`diabolic-winter-data`), so a host starts Winter Wonderland with one command (`06e1e45`).
- The README and the tabletop reference present Winter Wonderland as a playable preview, and its Player's Guide is no longer called a draft.
- The roadmap records Phase 15B (playable integration) as delivered early, as a preview; Phase 15A (creature balance, remaining art) and Phase 14 (1.0.0) stay open.

## Items

### 1. Full test suite: PASS

`node --test app/tests/*.test.js` on the release tree: 2325 tests, 2323 pass, 0 fail, 0 cancelled, 2 skipped (item 10), 0 todo, in 114 seconds. On the baseline `940c54a` before any change: 2324 tests, 2322 pass, 0 fail, 2 skipped. The one test more is the 0.5.0 save (item 4). The suite was run a second time on the final commit; that result is in the hand-off report, since writing it here would change the commit it describes.

### 2. Security and authorization: PASS

- Security suite (`node --test --test-concurrency=1 app/tests/security/*.test.js`): 18 tests, 18 pass, none skipped (the long session, malformed requests, security headers, upload checks).
- In the Node suite, run on their own: `authentication`, `authorization-matrix`, `sse-authorization`, `action-authority`, `session-security`, `game-state-api`, `player-payload` and `card-reveal`: 78 tests, 78 pass.
- What 0.6.0 added for the DM alone is checked where it was added: area events (`area-events.test.js`: a player is refused the three actions and is sent nothing of the file or the statuses), creature profiles and what a monster token keeps (`creature-profiles`, `winter-monster-profiles`), maps hidden until visited (`unvisited-maps`), pictures a player may not reveal by wearing them, and the campaign's DM-only pictures (`campaign-start-pins-and-dm-pictures`).
- In the smoke run of item 11 a player asked for the 30 maps the table had not reached and was answered 404 for each, and a DM action sent from the player's connection was answered 403 `DM_REQUIRED`.

### 3. Performance gate: PASS

`node --test --test-concurrency=1 app/tests/performance/*.test.js`: 11 tests, 11 pass, none skipped. `node tools/ci/assurance-gate.js` and `--release`: GATE PASSED both ways (7 findings, none open).

### 4. Upgrade from historical saves: PASS

`node --test app/tests/upgrade-compatibility.test.js`: 8 tests, 8 pass. The five earlier saves in `app/tests/fixtures/saves/` load with nothing lost, as in 0.5.0, and a 0.4.0 backup is imported, restored and played.

New for this release (`a7e60f3`): `v0.5.0.json` is a Halloween night written by the real 0.5.0 server. The application and the Halloween pack were taken from the tag `v0.5.0` (`bfb9751`) into a scratch folder, the server was started on its own port with an empty data folder, and a short night was played through its API with generic heroes: two heroes sent through one Devil's Die door, the lair's encounter and its tracker a turn on, a wounded hero, held candy (a Treat and a Trick), the Essence ledger (two bottled, one absorbed), a grid, and the rooms revealed to the players. On this code with today's Halloween pack the test checks that the party, the wounds, the tracker's order, every token's place, the door, the held candy, the ledger and the revealed rooms are as saved; that a player is shown the party's lair and no other; that the game plays on (the tracker moves, the Treat is eaten once and refused a second time); and that nothing of the saved game is lost when it is written again.

### 5. Backup and restore: PASS

`game-backups.test.js`, `game-backups-panel.test.js` and `upgrade-compatibility.test.js` together: 19 tests, 19 pass. They cover making, listing, downloading, importing and restoring a backup, and the restore of a backup made by an older version. The Winter Wonderland smoke run (item 11) stopped its server and started it again on the same data folder: the game, its hero and its chat were there.

### 6. Container build, health check and rollback: NEEDS-OWNER

Not run: this machine has no Docker. It needs a Docker host with a throwaway service, volume and port, never the live game.

- The image build, `/api/health`, `/api/version` with the version and commit, and the health check turning healthy run in the container job of [ci.yml](../.github/workflows/ci.yml) and again in [release.yml](../.github/workflows/release.yml) on the tag. Neither workflow was changed.
- The `winter` service is new and has never been built or started in a container. What is checked here is its text: `version-consistency.test.js` requires each of the two game services to have its own profile, container name, port, read-only campaign mount and named data volume, and the version's three copies to match `app/package.json`; `license-notices.test.js` and `release-version.py check` pass. The owner should start it once on a throwaway host (`docker compose --profile winter up -d --build`) before the tag.
- Upgrade and rollback from 0.5.0 are written down in the [upgrade guide](upgrade-guide.md#050-to-060) and were not exercised.

### 7. GitHub CI on other versions: NEEDS-OWNER

Every job command of ci.yml except the container job was run here from the repository root, on Node 24.19.0 and Python 3.11.5. Node 22 and 26, Python 3.12 to 3.15 and Windows Python 3.14 run in GitHub CI. The branch was not pushed, so no GitHub run exists for it yet.

### 8. Halloween still plays: PASS

- Campaign integrity, the CI job's five files (`campaign-integrity`, `die-numbered-lairs`, `shipped-room-setups`, `halloween-maps`, `halloween-game-concepts`): 211 tests, 211 pass.
- Acceptance (`halloween-reacceptance`, `halloween-finale`, `halloween-villain`, `campaign-play-through`, `candy-inventory`, `campaign-ledger`, `dawn-clock`): 52 tests, 52 pass.
- `python -I tools/validate_public.py campaigns/halloween-haunted-mansion`: CHECKS PASSED (0 errors, 0 flags). `python -I tools/generate_dm_walkthrough.py --check`: current (21 room chapters, finale and endings). `node tools/generate_monster_stat_blocks.js --check`: 400 stat blocks in 20 files and one index verified.
- The Halloween Compose service is unchanged except for the version: same profile, container, port and data volume.
- No browser session was played for this release; the last one is the go-live recheck of the 0.5.0 checklist.

### 9. Flaky tests: PASS

Four tests were known to fail now and then. Each was reproduced or traced by running the whole suite twice at once on this machine while the files in question ran in a loop beside it; a fifth and a sixth cause turned up the same way. The fixes are in `d5b6386`. No assertion was removed or loosened; where a fix touches what a test checks, it checks more.

| Test | Cause | What was done |
| --- | --- | --- |
| The dawn countdown (`halloween-game-concepts.test.js`, and the two dawn tests of `halloween-reacceptance.test.js`) | A real race in the test. It waited until the DM's screen showed the new count, then at once read the player's chat for the signal. The two screens are two connections, and the player's line can arrive a moment later. | Before each such read the test now waits until the player's own connection has everything sent so far (`sync`). The "told once" counts are stronger for it: a second copy still on its way is now counted too. |
| `ENOTEMPTY` when a temporary folder is removed (seen in `halloween-game-concepts` and `candy-inventory`) | A real race in the tests, reproduced three times. Seven Halloween test files removed their data folder in a clean-up step registered before the server's own, so it ran while the server was still running and writing. | The early clean-up is removed from the seven files: the test server already removes the folder after it has stopped. That removal now also retries, for a file another program still holds on Windows. |
| `winter-wonderland-first-session.test.js` timing out under load | Reproduced twice (`TimeoutError`). Starting a game copies the whole pack into the game's folder, about 180 MB: 2.6 seconds on an idle disk, more than the 20 second limit every test request shares when the suite runs beside it. | The request that starts a game has its own limit of two minutes in the four files that start a Winter Wonderland game. Every other request keeps 20 seconds. The same run then took 90 seconds under load and passed. Note: the test server's own lifetime is three minutes, so an even slower machine could still fail here. |
| `character-builder-e2e.test.js` failing once in a gate run | Not reproduced; two races found by reading. The test found a free port, closed it and then started the server on it, so another test file could take the port in between; and the server had five seconds to start. | The server takes a free port itself and reports it, and has twenty seconds to start. The same helper in `builder-validation`, `character-builder-server`, `rules-catalog` and `sheet-sync` is changed the same way. |
| `area-events.test.js` (found here) | A real race, reproduced once: the DM's copy of a requested check was read as soon as the player's screen had it. | The test waits for the DM's copy, and checks once more after everything is sent that the other player has no request. |
| `save-cadence.test.js` (found here) | Two fixed ports: a second run of the suite on the same machine fails with `EADDRINUSE`. | The server takes a free port itself. |

After the fixes the suite was run twice at once again with the six files looping beside it, three times each: no run of the six files failed, and neither full run failed in a changed test. The suite still runs many servers at once: on a much slower machine another time limit may be the next to show.

### 10. Skipped tests: PASS

The Node suite skips 2 tests on this machine, the same two as in 0.5.0; the security and performance suites skip none (the assurance gate forbids it there).

| Test | File | Why it is skipped | Where it runs |
| --- | --- | --- | --- |
| a save that is still waiting is written when the server is told to stop | `app/tests/server-robustness.test.js` | Windows ends a process without a stop signal, so there is nothing to answer | Linux: GitHub CI and the live server's platform |
| in all 21 campaign rooms, with vision never turned on, a player is sent exactly what main sends | `app/tests/vision-runtime-server.test.js` | It compares this branch's server with the one at the merge base, and the merge base already holds runtime vision, so there is nothing left to compare | On a branch that adds or changes runtime vision |

The tools tests skip 1 on Windows: `test_links_to_elsewhere_are_never_followed` ("this system cannot make symbolic links"); it runs on Linux CI. The Winter Wonderland test files carry a skip for a pack without its room setups; the pack has them, and none of those tests is skipped. None of the skips hides an open finding.

### 11. Winter Wonderland: PASS

**Counted in the pack** (`campaigns/winter-wonderland/` at `940c54a`): 31 map pictures in `Lairs/images/`; 29 room setups in `content/map-configs/` (every map but the two navigation overviews, the village and the Archives); 128 events in 9 areas in `content/area-events.json`; 23 creature profiles in `content/monster-profiles/`.

**Automated**, run on their own: the six `winter-*` test files with `area-events`, `creature-forms`, `creature-profiles`, `library-picker`, `vision-at-start`, `unvisited-maps` and `player-guide`: 96 tests, 96 pass. They cover the opening map and its notes, the first session on a running server with a DM and two players, every creature's profile by level, the Corrupted Elf's forms on all ten roads and in the Central Convergence, everything in the pack being reachable in the tabletop, and the players' Guide.

**Smoke run here** (release tree, port 30762, an empty data folder, the pack mounted read only):

| Check | Result |
| --- | --- |
| The library | One campaign, "Winter Wonderland: A Not So Silent Night" |
| A new game started from the library | 201; the DM is sent 31 maps and 23 creatures, and the game begins with 57 tokens placed by the pack |
| Vision at the start | On for 29 maps in the saved game |
| A player joins with a hero | The player's catalog holds one map, the Sanctum of the First Star |
| The player asks for the other 30 map pictures | 404 for each of the 30; the opening map answers 200 |
| A DM action from the player's connection | 403 `DM_REQUIRED` |
| Stop the server, start it on the same data folder | The game, the hero and the chat line are there |

**The playthrough check of 2026-12-16** at `6525000` (Merge dev/asset-inventory-throne-token), made that day before this checklist and not repeated here: all 29 vision maps playable as a player; 619 direct player requests refused, except for the opening map; 23 fights; three endings reached from one save; save and resume. It is cited as that day's check. The three endings are run by the DM from the campaign's final-chapter notes and have no automated test of their own; this checklist rests on that playthrough for them. Three merges followed it on `main` (`b680966`, `c1d11e0`, `940c54a`), all covered by the suite and the smoke run above.

**How a host starts it:** `docker compose --profile winter up -d --build`, then port 30002, **Join as DM**, **Start**. The profile itself waits for item 6.

### 12. Standalone packages and public export: PASS

`python -I -m unittest discover -s tools/tests`: 91 tests, OK, 1 skipped (item 10). Before this branch the tools knew Halloween only as a built-in profile; `2699207` adds the Winter Wonderland profile, a way to name a bundled profile, and the tests for both.

**The standalone deliverable** is what `tools/package_campaign.py` builds: `<out>/<slug>-<audience>/` and, with `--zip`, `<out>/<slug>-<audience>.zip`. Packages are build outputs, written outside the repository and never committed. All four were built here with `--strict` and passed their checks with 0 flags:

| Package | Files | Size | What it holds |
| --- | --- | --- | --- |
| `halloween-haunted-mansion-dm` | 334 | 40.2 MB (ZIP 37.7 MB) | Every file of the pack (332) and the two licence notices in `Licenses/`: the home note, guides, the lairs with their maps, monsters with tokens and stat blocks, the villain, NPCs, handouts, story and rules, templates, runtime `content/` |
| `halloween-haunted-mansion-player` | 28 | 8.6 MB | The two player notes (the Player's Guide and the Campaign Rules), the cover, the 22 candy cards those notes show, a start page, the two notices |
| `winter-wonderland-dm` | 668 | 185.2 MB (ZIP 181.9 MB) | Every file of the pack (666) and the two notices: `campaign.json`, the home note, 200 artwork files, 60 lair files (31 maps), 84 monster files, the Library's 35, 81 location files, 43 DM files, feats, magic, mechanics, relics, storyline, characters, NPCs, the player notes and 59 `content/` files (29 room setups, 23 creature profiles, area events, the opening game, room checks and scenes, the theme) |
| `winter-wonderland-player` | 8 | 3.4 MB | The four player notes (Player Guide, Found Books Record, Knowledge Progression Record, the opening scene handout), the one picture they show, a start page, the two notices |

**What a package leaves out:** rulebook files (the packs hold none, and a PDF is never packaged); the tabletop application (a DM package is the campaign, not the server); anything untracked on the machine that builds it; folders or files named for heroes, sessions, raw sources, rulebooks or secrets, and notes marked private. A player package also leaves out every note that is not marked for players, every map, token and creature picture, and `campaign.json` and `content/`. The Winter Wonderland player package has no cover picture: the pack's `README.md` has no `audience: public` line (item 13).

**Public export** (`tools/export_public.py`, from a private vault into `campaigns/<slug>/`):

- Halloween: the built-in profile, unchanged. Its tests export a vault laid out like the campaign's and require the frozen export byte for byte; 35 export tests pass.
- Winter Wonderland: `--profile winter-wonderland`. Run here on the pack itself as the source, into a scratch folder: 666 files exported, 0 left out, CHECKS PASSED, the result identical to the pack file for file; a second run wrote 0 and removed 0. The tests do the same and also export a vault laid out like the campaign's with heroes, sessions, raw sources, two PDFs, private planning notes and a note marked private beside it: none of them is exported.
- `python -I tools/validate_public.py`: CHECKS PASSED, 0 errors and 0 flags, for each pack.
- **NEEDS-OWNER:** an export from the real private vaults was not run. The vaults are not on this machine, and the scrub file with the real forbidden words is the owner's. The packs in the repository are what earlier exports and campaign branches put there; a dry run of each profile against its vault is the owner's check.

### 13. Documentation: PASS, with five campaign status lines to change

- `api-doc.test.js`, `openapi.test.js`, `release-metadata.test.js`, `license-notices.test.js`, `version-consistency.test.js` and `ci-pipeline.test.js`: 45 tests, 45 pass. They hold [api.md](api.md) and `app/openapi.json` to every route, message and action of the server (the area event and monster actions of this release included), and the versioning, dependency and upgrade documents to the files they describe.
- Updated on this branch (`d0e2ef9`): the README (Winter Wonderland as a playable preview, its start command), [getting started](getting-started.md#winter-wonderland), the [tabletop reference](tabletop-reference.md) (status, the Winter Wonderland section, the roadmap list; two product names of other tabletops removed; a broken link to the README fixed), the [roadmap](roadmap.md) (Phase 15), [campaign authoring](campaign-authoring.md) (the two shipped services; the example port moved to 30003), [campaign publication](campaign-publication.md#winter-wonderland), [versioning](versioning.md) and the [upgrade guide](upgrade-guide.md#050-to-060).
- [campaign-authoring.md](campaign-authoring.md) and [security-model.md](security-model.md) already describe area events, creature profiles, creatures with forms, vision at start and what stays with the DM; they were read against the changelog entries and not changed.
- The repository has no link checker of its own for `docs/`. The relative links of the README, the changelog and every file in `docs/` were checked with a throwaway script: 375 links, none broken except four examples of link syntax.

**Under `campaigns/`, for a campaign branch** (this branch may not change `campaigns/`):

1. `campaigns/winter-wonderland/README.md`, line 5: `**D&D 5e (2014) tabletop campaign · In development**`. It now contradicts the root README. Suggested: `**D&D 5e (2014) campaign · Playable preview**`.
2. The same file, line 11: the link text `Read the draft Player Guide`. Suggested: `Read the Player Guide`.
3. The same file, line 17: `VTT integration is optional for play and remains in development.` Suggested: `Playing in the tabletop is optional: the campaign also runs with paper and dice.` Optional, in the same edit: a front-matter line `audience: public`, so the player package shows the cover picture.
4. `campaigns/00 Campaign Directory.md`, line 4: `Christmas fantasy campaign, in development.` Suggested: `Christmas fantasy campaign, playable preview.`
5. `campaigns/winter-wonderland/00 Campaign Home.md`, line 3 (`status: in development`) and line 9 (`Christmas-themed D&D campaign for Diabolic VTT, in development.`). Suggested: `status: playable preview` and `..., a playable preview.`

### 14. Asset register and licences: PASS

`node --test app/tests/license-notices.test.js`: 6 tests, 6 pass, among them "ASSET-LICENSES.md counts every tracked asset by folder", which compares [ASSET-LICENSES.md](../ASSET-LICENSES.md) with the tracked files under `app`, `assets` and `campaigns`. This branch adds no asset. The licence notices reach the image through the `licenses` build context in both Compose services, and reach every package in `Licenses/`.

### 15. Version, image name, CHANGELOG and README: PASS

The release commit follows the 0.5.0 one (`bfb9751`): `"version": "0.6.0"` in `app/package.json`; the image tag, the `APP_VERSION` build argument and the `diabolic.version` label of both services in `docker-compose.yml`; `## [0.6.0] - 2026-12-16` in [CHANGELOG.md](../CHANGELOG.md) with every entry since 0.5.0 moved into it, an empty `[Unreleased]` above it and the `[0.6.0]` link at the bottom; and the status lines of the tabletop reference and the roadmap.

- `python -I tools/release-version.py check`: "version 0.6.0: package.json, docker-compose.yml, Dockerfile and CHANGELOG.md agree".
- `node tools/ci/release-check.js v0.6.0`: 3 of 3 ok.
- `version-consistency`, `release-metadata` and `ci-pipeline`: 25 tests, 25 pass.
- `node tools/ci/smoke-health.js --server --timeout 60`: health ok, version `0.6.0`.

One difference from the written procedure: `main` carried `0.5.0`, not `0.6.0-dev`, when this branch was made (step 7 of the release steps was not done after 0.5.0), so there was no draft section to rename; the 0.6.0 section was made from `[Unreleased]`. After the tag, step 7 sets `main` to `0.7.0-dev` with an empty draft section. Until then a server built from `main` reports the release version.

### 16. Release, tag and going live: NEEDS-OWNER

The owner approves the release, merges the branch, makes the annotated tag `v0.6.0` on the merged release commit (CONTRIBUTING step 6) and decides when a live game is rebuilt. Before tagging, run **Release check** by hand (`workflow_dispatch`, version `0.6.0`) on the release branch, or let it run on the tag. Nothing was pushed, merged, tagged or published from this branch, and no live game was touched.

## Test counts

Run on the release tree of `dev/release-0.6.0`:

| Command | Result |
| --- | --- |
| `node --test app/tests/*.test.js` | 2325 tests: 2323 pass, 0 fail, 2 skipped (item 10), 0 todo |
| `node --test --test-concurrency=1 app/tests/security/*.test.js` | 18 tests: 18 pass, 0 fail, 0 skipped |
| `node --test --test-concurrency=1 app/tests/performance/*.test.js` | 11 tests: 11 pass, 0 fail, 0 skipped |
| `node tools/ci/assurance-gate.js` and `--release` | GATE PASSED both ways (7 findings, none open) |
| `python -I -m unittest discover -s tools/tests` | 91 tests: OK (1 skipped, item 10) |
| `node tools/ci/smoke-health.js --server --timeout 60` | health ok, version `0.6.0` |
| Campaign integrity: the five test files, `validate_public.py` on both packs, the two `--check` generators, `test_export_public.py` | 211 of 211 pass; CHECKS PASSED twice (0 errors, 0 flags); both current; 35 tests OK (1 skipped) |
| `python -I tools/release-version.py check` | version 0.6.0: package.json, docker-compose.yml, Dockerfile and CHANGELOG.md agree |
| `node tools/ci/release-check.js v0.6.0` | 3 of 3 ok |
| Container build and smoke test | Not run: no Docker on this machine |
