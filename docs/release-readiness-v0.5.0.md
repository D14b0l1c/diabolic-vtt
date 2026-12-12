# Release readiness: v0.5.0

The checklist for Diabolic VTT 0.5.0, the first release checked item by item before it is tagged, with Halloween Haunted Mansion as the reference campaign. Each item names its evidence (a commit or a test run) and is marked **PASS**, **FAIL** or **NEEDS-OWNER**. Nothing here tags, publishes, pushes or deploys: the owner approves the release and makes the tag. The release steps are in [CONTRIBUTING.md](../CONTRIBUTING.md#releases); the version rules in [versioning.md](versioning.md).

- **Date:** 2026-12-12
- **Baseline:** `main` at `9e73a5e` (Merge dev/vtt-halloween-reacceptance), with the release-prep commits of `dev/vtt-release-readiness` on top.
- **Where:** a Windows workstation with Node 24.19.0 and Python 3.11.5, no Docker. Test servers ran on their own ports (30811 and 30812) with throwaway data folders and the shipped Halloween campaign, read only; never the live game.

## Summary

| # | Item | Result | Evidence |
| --- | --- | --- | --- |
| 1 | Owner approves the engine freeze | PASS (owner approved recommendation, 2026-12-12) | Phase 1 "ready for freeze, pending owner approval" in [roadmap.md](roadmap.md) (`559bb6d`); [go-live recheck](#go-live-recheck-on-f591e96) |
| 2 | Expanded Halloween acceptance merged and approved | PASS (owner approved recommendation, 2026-12-12) | `9e73a5e`, [halloween-expanded-acceptance-results.md](halloween-expanded-acceptance-results.md) |
| 3 | All 21 map configurations approved | PASS | Phase 5 rechecks in the expanded results; roadmap ticked in `9e73a5e` |
| 4 | Zombie Graveyard pit and the stair column | PASS (was FAIL) | The edit below, merged in `47a72a2` (`dff8198`); walked again on `f591e96` |
| 5 | One continuous multiplayer night | PASS | Group 10 of the expanded results (`9e73a5e`) |
| 6 | All CI, security and performance gates pass | PASS locally; container job and Node 22 and 26 NEEDS-OWNER (GitHub run) | Test counts, below |
| 7 | The 5 historical saves pass the upgrade check | PASS | `app/tests/upgrade-compatibility.test.js`: 7 of 7 |
| 8 | Backup, restore and container rollback verified | Backup and restore: PASS. Container rollback: NEEDS-OWNER | Tests below; rollback steps in [upgrade-guide.md](upgrade-guide.md#rollback-1) |
| 9 | Protected mode and information isolation verified | PASS | Security and authorization tests; group 10 isolation after restart |
| 10 | Standalone and master-vault publication verified | PASS | `tools/tests`, `validate_public.py` |
| 11 | Skipped tests documented and accepted | Documented: PASS. Accepted: with item 13 | Below |
| 12 | Version, Docker image, CHANGELOG and README in sync | NEEDS-OWNER (the release commit) | In sync at `0.5.0-dev`; the `0.5.0` release commit dry run passes every gate |
| 13 | Owner approves the release and the tag | NEEDS-OWNER | This document |

**Before the tag:** the owner approves items 1, 2 and 13, decides item 4 (the edit below, on a campaign branch), approves deferring the version change to the release commit (item 12), and sees the container job and the Node 22 and 26 jobs pass on GitHub for the release commit (items 6 and 8). Items 1, 2 and 4 are settled since; the gates still open are listed under [Go-live recheck](#go-live-recheck-on-f591e96).

## Go-live recheck on f591e96

Run on 2026-12-12 on `main` at `f591e96` (Merge campaign/winter-wonderland-library), on a Windows workstation with Node 24.19.0: a test server on its own port with a throwaway data folder and the shipped Halloween campaign read only, never the live game; a DM and two players in separate browser origins on a desktop, and the DM and a player in a 390 x 844 touch-emulated phone viewport.

| Check | Result |
| --- | --- |
| Devil's Die | The roll sent one group to door 18; the player's catalog gained only that lair and no monster list. Sending the group in put both heroes on the lair's arrival squares with its exit seal on; the encounter placed 4 hidden monsters, none sent to the player. |
| Candy | A Trick-or-Treat roll showed its card on the player's screen; the player crushed the held Trick from their own panel and the shared Tricks showed it. |
| Essences | Five types bottled, each card shown on every screen; the player could fetch only awarded Essence pictures (an unawarded one answered 404). |
| Fifth Toll and the finale | The toll moved every hero to the hall at midnight with the villain placed hidden and not sent to players; the player's view held no trust or monster level. |
| Dawn | Twelve final rounds gave the dawn ending; a thirteenth step was refused ("The night is over."). |
| Reset | Ledger, die, visits and revealed rooms cleared; the player lost the lair map and the Essence picture again (404). |
| Player information | DM notes, counterplay, candy data, villain notes and unrolled lair maps answered 404 to a player. |
| 21 map configurations | The room-setup status of every room reports a grid, walls, doors and ambient light. Rooms 02, 08 and 14 are drawn inside the picture edge without a closed outer outline in the status check; the walk tests in `halloween-maps` hold for them. |
| Zombie Graveyard pit (item 4) | Walked by the player: columns 15 and 16, rows 7 to 10, no message; the step onto column 17, row 9: "You moved 5 feet; this ground is hazardous." |
| Phone width | DM and player screens load with no script error and no sideways scrolling; the map fills the screen with the Menu button, the DM's Scene tab beside it. |

**Defects found and fixed** on `dev/halloween-golive-fixes`, each with a test that fails without the fix:

1. **Line endings.** On a Windows checkout with CRLF line endings, `sheet-id.test.js` and `repeat-visit-count.test.js` failed (they cut `server.js` and `app.js` at `"\n}\n"`); the game itself was fine, and Linux passes. `.gitattributes` now checks every text file out with LF and keeps pictures and PDFs binary; seven application files stored with CRLF are stored with LF. Test: `line-endings.test.js`.
2. **DM menu header.** With the game title "Halloween Haunted Mansion" the title was squeezed beside the DM's name, join code and Leave, and its words were drawn over them. The header now wraps. Test: `menu-head-title.test.js`.
3. **The clock after the Fifth Toll.** Every clock stopped at 12:00 AM: after the dawn ending the player's Campaign block said 12:00 AM beside "6:00 AM: dawn broke". The player's block, the clock by the room name and the DM's tracker now add 30 minutes for each final round (6:00 AM at dawn). Test: `dawn-clock.test.js`.

**Decisions** (owner approved recommendation, 2026-12-12):

- Item 1, the Phase 1 engine freeze: approved.
- Item 2, the expanded Halloween acceptance results: accepted.
- Item 5: group 10 satisfies the continuous-night gate; no replay is needed.
- Halloween for live play: yes, in this order: merge the three fixes; required CI passes on the merged `main`; Docker build, health check, backup restore and rollback verified on a throwaway container; the live game backed up and its current image kept; the owner authorises the rebuild, made between sessions; saved game, connections and play checked afterwards.
- v0.5.0: not yet. Yes once the three fixes are merged, the freeze is recorded, the release commit sets 0.5.0 and dates the changelog, the Node 22, 24 and 26, security, performance and container jobs are green on that exact commit, Docker build, health check, backup restore and rollback are verified, and the owner makes the tag with the tag's release check passing.

**Counts on the branch** (`dev/halloween-golive-fixes`, three commits on `f591e96`): `node --test app/tests/*.test.js`: 2155 tests, 2153 pass, 0 fail, 2 skipped (item 11). On `f591e96` itself: 2149 tests, 2147 pass, 0 fail, 2 skipped. A checkout of the branch made with `core.autocrlf=true`: 2151 tests (before the clock fix), 2149 pass, 0 fail, 2 skipped. Security suite 18 of 18 and performance suite 11 of 11 (one file at a time, none skipped); `node tools/ci/assurance-gate.js` and `--release`: GATE PASSED both ways (7 findings, none open). Not run here: the container job, Node 22 and 26 (no Docker on this machine; GitHub CI).

## Items

### 1. Engine freeze: PASS (owner approved recommendation, 2026-12-12)

[roadmap.md](roadmap.md) Phase 1: "Ready for freeze, pending owner approval" (closeout of 2026-12-11, `559bb6d` Merge dev/vtt-phase-1-closeout). Findings F1, F2, O3 and C1 are fixed; the scope to freeze is the [2014 rules split](phase-1-acceptance-results.md#the-2014-rules-automated-or-dm-ruled). The checkbox "Freeze the VTT engine feature scope" stays open until the owner signs off.

### 2. Expanded Halloween acceptance: PASS (owner approved recommendation, 2026-12-12)

Merged to `main` in `9e73a5e` (Merge dev/vtt-halloween-reacceptance), after `fa4454f` (Merge campaign/halloween-reacceptance-fixes). All ten groups pass; group 8 carries one minor open note, the Zombie Graveyard pit edge (item 4). Defects 1 to 3 are fixed; defect 4 is item 4. The owner's approval of the results is not recorded yet.

### 3. All 21 map configurations: PASS

The Phase 5 recheck table of [halloween-expanded-acceptance-results.md](halloween-expanded-acceptance-results.md#phase-5-rechecks) passes every item on the redrawn maps, and `9e73a5e` ticks "Approve all 21 map configurations" in the roadmap. The one exception is the Zombie Graveyard pit edge (item 4), recorded there as a minor note. Automated: the campaign integrity job (`campaign-integrity`, `die-numbered-lairs`, `shipped-room-setups`, `halloween-maps`, `halloween-game-concepts`) passed 182 of 182 tests.

### 4. Zombie Graveyard pit: PASS (was FAIL)

The edit below was merged in `47a72a2` (Merge campaign/halloween-zombie-pit, `dff8198`) and walked again on `f591e96`: see [Go-live recheck](#go-live-recheck-on-f591e96). The original finding follows.

The map is a 24 x 24 grid with no calibration (`Size: 24 x 24 squares` in `Lairs/05 Zombie Graveyard.md`). The hazard area "Open grave pit" in `content/map-configs/05-zombie-graveyard.json` runs from x 0.6625 to 0.716667 and y 0.325 to 0.379167: columns 16.9 to 18.2 and rows 7.8 to 9.1 in the note's one-based squares, so its west edge lies a tenth of a square inside column 16, where the painted steps end. A token's whole square counts (`app/engine/terrain.js` checks the footprint, edges included), so a hero standing on column 16 is "on" the pit.

**Walk on a test server** (port 30811, empty data folder, shipped campaign read only): a player token walked by the player, the DM watching.

| Move | Player is told | DM hazard prompt |
| --- | --- | --- |
| Row 9: column 13 to 14, 14 to 15 | nothing | none |
| Row 9: column 15 to 16 (the steps) | "You moved 5 feet; this ground is hazardous." | 1 |
| Column 15, rows 7 to 11 | nothing | none |
| Column 16: row 7 to 8 | "You moved 5 feet; this ground is hazardous." | 1 |

The stair square beside the pit triggers the hazard: **FAIL**.

**The edit** (campaign content; for the owner or a campaign branch, not made here): in `campaigns/halloween-haunted-mansion/content/map-configs/05-zombie-graveyard.json`, area `"label": "Open grave pit"`, change the two west points' `"x": 0.6625` to `"x": 0.666667` (the line between columns 16 and 17):

```json
"points": [{"x": 0.666667, "y": 0.325}, {"x": 0.716667, "y": 0.325}, {"x": 0.716667, "y": 0.379167}, {"x": 0.666667, "y": 0.379167}]
```

Checked the same way on port 30812, with this edit saved as the DM's room setup in the throwaway data folder: no message and no prompt anywhere on columns 15 and 16, and the first step onto column 17, row 9 says "this ground is hazardous" with one DM prompt. The note's own line `Terrain: Open grave pit, column 17, row 9, hazard` still holds, so `halloween-maps.test.js` needs no change.

### 5. One continuous multiplayer night: PASS

Group 10 of [halloween-expanded-acceptance-results.md](halloween-expanded-acceptance-results.md#10-multiplayer-restart-upgrade-and-one-night) (`9e73a5e`): the DM and two players on separate origins played one night from a campaign reset to the finale (opening candy, three expedition rounds with two groups, a merged lair, a repeat visit, a hero fallen and revived, the Fifth Toll, the hall fight, victory with dawn at 5), with three server restarts and a player reload on the way, every screen reconnecting by itself.

### 6. CI, security and performance gates: PASS locally; GitHub run NEEDS-OWNER

Every job command of [.github/workflows/ci.yml](../.github/workflows/ci.yml) was run from the repository root, except the container job (no Docker here). The counts are under [Test counts](#test-counts). Only Node 24 and Python 3.11 were available: Node 22 and 26, Python 3.12 to 3.15 and Windows Python 3.14 run in GitHub CI. The container job (image build, `/api/health`, `/api/version` with the commit, the health check turning healthy) runs on GitHub, and again in `release.yml` on the tag.

### 7. Historical saves: PASS

`node --test app/tests/upgrade-compatibility.test.js`: 7 tests, 7 pass. The five saves in `app/tests/fixtures/saves/` (`v0.4.0.json`, `before-die-rename.json`, `before-die-rename-finale.json`, `before-held-candy.json`, `before-discovered.json`) load with nothing lost, and a 0.4.0 backup is imported, restored and played (`b9853dc`).

### 8. Backup, restore and container rollback: backup and restore PASS, container rollback NEEDS-OWNER

- **Backup and restore** (automated, in the Node suite): `game-backups.test.js` and `game-backups-panel.test.js` (`c357567`), and the 0.4.0 backup import and restore in `upgrade-compatibility.test.js`. Group 10 of the expanded results restarted the server three times, once as an upgrade, with nothing lost.
- **Container rollback:** written down in [upgrade-guide.md](upgrade-guide.md#040-to-050) (0.4.0 to 0.5.0, Upgrade and Rollback): the image the container runs is kept (`diabolic-vtt:0.5.0-dev` stays beside the new `diabolic-vtt:0.5.0`; an image whose name would be reused is tagged `diabolic-vtt:rollback-<version>` first), the named data volume `diabolic-halloween-data` is backed up with a `tar` of the volume and is never removed (`down -v` is never used), and rollback is `stop`, switch to the earlier commit, `up -d --no-build --force-recreate`, then the backup if needed.
- **Not run here:** no Docker on this machine, so the image build, the switch between images and the volume backup and restore were not exercised. They need a Docker host with a throwaway service, volume and port, never the live game.

### 9. Protected mode and information isolation: PASS

- Security suite (`app/tests/security/`, one file at a time): 18 of 18, including the long session, malformed requests, security headers and upload checks.
- In the Node suite: `authentication`, `authorization-matrix`, `sse-authorization`, `action-authority`, `session-security` and `game-state-api` (protected mode: every route, the event stream, a player acting only on their own heroes), and `player-payload`, `card-reveal` and `authorization-matrix` for isolation by what the game revealed (`fd3a5fe`, `9e9e189`).
- In the browser (group 10, `9e73a5e`): after a restart a player was answered 404 for the DM's secrets note, an unawarded Essence card and the counterplay file, and no ledger or counterplay reached a player's state.

### 10. Standalone and master-vault publication: PASS

`python -I -m unittest discover -s tools/tests`: see [Test counts](#test-counts). `test_export_public.py` covers the standalone export of a pack (frozen layout, repeat export changes nothing, private content never exported); `test_master_vault_packs.py` (`7789ab4`) checks each pack on its own and from the master vault root. `python -I tools/validate_public.py campaigns/halloween-haunted-mansion`: CHECKS PASSED, 0 errors, 2 scrub flags (wording flags, not errors).

### 11. Skipped tests: documented (PASS), acceptance with item 13

The Node suite skips 2 tests on this machine; the security and performance suites skip none (the assurance gate forbids it there).

| Test | File | Why it is skipped | Where it runs |
| --- | --- | --- | --- |
| a save that is still waiting is written when the server is told to stop | `app/tests/server-robustness.test.js` | Windows ends a process without a stop signal, so there is nothing to answer | Linux: GitHub CI and the live server's platform |
| in all 21 campaign rooms, with vision never turned on, a player is sent exactly what main sends | `app/tests/vision-runtime-server.test.js` | It compares this branch's server with the one at the merge base, and the merge base already holds this test ("runtime vision is already in ..."), so there is nothing left to compare | On a branch that adds or changes runtime vision |

The publication tests skip 1 on Windows: `test_links_to_elsewhere_are_never_followed` ("this system cannot make symbolic links"); it runs on Linux CI. None of these hides an open finding.

### 12. Version, image, CHANGELOG and README: NEEDS-OWNER

The repository keeps `X.Y.Z-dev` until the tagged release commit: `tools/release-version.py check` and `app/tests/release-metadata.test.js` refuse a release version without a dated changelog section, and a date is only written when the owner tags. Setting `0.5.0` now would either fail those gates or need them weakened, and once merged the live game's next rebuild would be named `diabolic-vtt:0.5.0` with no tag. So this branch:

- folds every `[Unreleased]` entry into `## [0.5.0] - unreleased draft` in [CHANGELOG.md](../CHANGELOG.md), and leaves `[Unreleased]` for later changes;
- completes the 0.4.0 to 0.5.0 section of [upgrade-guide.md](upgrade-guide.md), with upgrade and rollback steps;
- notes the release commit in [versioning.md](versioning.md) and links this checklist from the README and the roadmap;
- leaves `0.5.0-dev` in `app/package.json` and `docker-compose.yml`. Today they agree: `python -I tools/release-version.py check` says "version 0.5.0-dev: package.json, docker-compose.yml, Dockerfile and CHANGELOG.md agree".

(Owner approved recommendation, 2026-12-12: keep `0.5.0-dev` until the release commit; do not relax the version gates. The owner is asked to confirm, as it defers the brief's "0.5.0 everywhere".)

**The live game:** it runs the image `diabolic-vtt:0.5.0-dev` built from `main`. Nothing here changes that name. A rebuild from the release tag makes a second image, `diabolic-vtt:0.5.0`, in the same container (`diabolic-halloween`) on the same named data volume (`diabolic-halloween-data`), and the `0.5.0-dev` image stays for rollback. A server rebuilt from `main` after the release reports the next `-dev` version (CONTRIBUTING step 7).

**The release commit** (on a branch `dev/vtt-release-0.5.0`, CONTRIBUTING steps 1 and 2), exactly:

```diff
 app/package.json
-  "version": "0.5.0-dev",
+  "version": "0.5.0",
 docker-compose.yml
-      args: { APP_VERSION: "0.5.0-dev", GIT_COMMIT: "${DVTT_GIT_COMMIT:-}" }
-    image: diabolic-vtt:0.5.0-dev
+      args: { APP_VERSION: "0.5.0", GIT_COMMIT: "${DVTT_GIT_COMMIT:-}" }
+    image: diabolic-vtt:0.5.0
-      diabolic.version: "0.5.0-dev"
+      diabolic.version: "0.5.0"
 CHANGELOG.md
-## [0.5.0] - unreleased draft
+## [0.5.0] - <the tag date, YYYY-MM-DD>
```

and, in `CHANGELOG.md`, the `[Unreleased]` line naming `0.5.0-dev` and the `[0.5.0]` link at the bottom (to the tag) updated. **Dry run:** that commit, made in a throwaway worktree and never committed, passes `python -I tools/release-version.py check` ("version 0.5.0 ... agree"), `node tools/ci/release-check.js v0.5.0` (3 of 3 ok), the version, release metadata and CI pipeline tests (25 of 25) and the whole Node suite: 2140 pass, 0 fail, 2 skipped on the earlier baseline `559bb6d`; on `9e73a5e`, 2146 pass, 2 skipped and 1 fail, the Essence cards test of `halloween-game-concepts.test.js` failing in its clean-up (`ENOTEMPTY` removing its temporary folder on Windows, not a version check). That file then passed 3 of 3, twice. Watch for it on GitHub: it is a Windows clean-up race, and CI runs the suite on Linux.

### 13. Release and tag: NEEDS-OWNER

The owner approves the release and makes the annotated tag `v0.5.0` on the merged release commit (CONTRIBUTING step 6). Before tagging, run **Release check** by hand (`workflow_dispatch`, version `0.5.0`) on the release branch, or let it run on the tag.

## Release workflow

[.github/workflows/release.yml](../.github/workflows/release.yml) is ready for the tag and does not deploy:

- It runs only on a `v*.*.*` tag or by hand (`workflow_dispatch` with a version), with `contents: read` and `persist-credentials: false`.
- `release-gate` checks the version is SemVer, that `app/package.json` says the same and that `CHANGELOG.md` has a `## [0.5.0]` section (`tools/ci/release-check.js`); the called CI runs `release-version.py check` and the release metadata test, which also require the dated section and no draft.
- It calls the full CI (`ci.yml`; the nightly endurance job does not run for a tag), blocks on any open critical or high finding (`assurance-gate.js --release`), then builds the image with `APP_VERSION` set to the tag's version, starts it on a throwaway container, volume and port and checks `/api/version` reports the version and commit, and removes the container, volume and image.
- It never pushes, logs in to a registry, publishes an image, creates a GitHub release or moves a tag (`app/tests/ci-pipeline.test.js` checks this for every workflow). No change was needed.

## Test counts

Run on `dev/vtt-release-readiness` rebased on `main` `9e73a5e`:

| Command | Result |
| --- | --- |
| `node --test app/tests/*.test.js` | 2149 tests: 2147 pass, 0 fail, 2 skipped (item 11), 0 todo |
| `node --test --test-concurrency=1 app/tests/security/*.test.js` | 18 tests: 18 pass, 0 fail, 0 skipped |
| `node --test --test-concurrency=1 app/tests/performance/*.test.js` | 11 tests: 11 pass, 0 fail, 0 skipped |
| `node tools/ci/assurance-gate.js` and `--release` | GATE PASSED both ways (7 findings, none open) |
| `python -I -m unittest discover -s tools/tests` | 56 tests: OK (1 skipped, item 11) |
| `node tools/ci/smoke-health.js --server --timeout 60` | health ok, version `0.5.0-dev` |
| Campaign integrity: the five test files, `validate_public.py`, `test_export_public.py` | 182 of 182 pass; CHECKS PASSED (0 errors, 2 flags); 30 tests OK (1 skipped) |
| `python -I tools/release-version.py check` | version 0.5.0-dev: package.json, docker-compose.yml, Dockerfile and CHANGELOG.md agree |
| Container build and smoke test | Not run: no Docker on this machine |
