# Release readiness: v0.7.0

The checklist for Diabolic VTT 0.7.0: the Campaign Creator, one container for every campaign, and step-by-step help for fights and turns. It has the form of the [0.6.0 checklist](release-readiness-v0.6.0.md), shortened: each item names its evidence and is marked **PASS** or **OPEN**. The release steps are in [CONTRIBUTING.md](../CONTRIBUTING.md#releases).

- **Date:** 2026-12-17
- **Baseline:** `main` at `4ff6edc6` (Merge dev/verify-070). Its CI run on GitHub succeeded.
- **Where:** a Windows workstation with Node 24.19.0 and Python 3.11.5; the container on a Docker host with its own name, port and volume, never the live game's.
- **The release tree:** the counts were taken with the version set to 0.7.0 and the changelog section dated. This document was written after the runs.

| # | Item | Result | Evidence |
| --- | --- | --- | --- |
| 1 | Full test suite | PASS | 2429 tests: 2427 pass, 0 fail, 2 skipped (the two explained in the [0.6.0 checklist](release-readiness-v0.6.0.md#10-skipped-tests-pass)) |
| 2 | Security suite | PASS | 18 of 18, none skipped |
| 3 | Performance suite and assurance gate | PASS | 11 of 11; `assurance-gate.js --release` passed, no open finding |
| 4 | Upgrade from older saves, backup and restore | PASS | `upgrade-compatibility`, `game-backups`, `game-backups-panel`: 22 of 22, with saves of 0.4.0, 0.5.0 and 0.6.0 |
| 5 | Container build and health check | PASS | The image reports `0.7.0` and its build, turned healthy, listed the three shipped campaigns, resumed a game saved by 0.6.0, started a Winter Wonderland game, and had both games after a restart |
| 6 | Play check in a browser | PASS | 2026-12-17: an evening of Winter Wonderland, a shorter one of Halloween Haunted Mansion and a campaign made in the Creator, with a DM and two players; what it found and was fixed is in the [changelog](../CHANGELOG.md) |
| 7 | Campaign packs and publication tools | PASS | `validate_public.py`: 0 errors and 0 flags for each pack; 91 tools tests, 1 skipped |
| 8 | Version, image name and changelog agree | PASS | `release-version.py check`, `release-check.js v0.7.0` |
| 9 | Real phones and tablets, Firefox and Safari | OPEN | The play check used emulated phone screens of 390 and 360 px in Chrome |
| 10 | Rollback to 0.6.0 | OPEN | Written in the [upgrade guide](upgrade-guide.md#rolling-back-to-060), not exercised |

## Known limits

- The saved games of the 0.6.0 containers are not imported ([upgrade guide](upgrade-guide.md#060-to-070)).
- Casting a concentration spell does not start concentration by itself; the DM does that on the token card.
- A death save can be rolled more than once in a turn from My hero, and healing a hero at full health is accepted and announced.
- In a Create session, the Creator's check does not see a map uploaded since the last save to the library: save first, then check from the dashboard.
- Winter Wonderland's creature balance is not final.
