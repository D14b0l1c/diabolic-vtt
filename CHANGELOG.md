# Changelog

All notable changes to the Diabolic VTT application are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the application follows [Semantic Versioning 2.0.0](https://semver.org/spec/v2.0.0.html); [docs/versioning.md](docs/versioning.md) explains what each version number covers.

Campaign packs have their own versions and notes in their folders under `campaigns/`; they are listed here only where the application changed for them.

## [Unreleased]

Changes on `main` that are not yet in a release. The application version on `main` is `0.5.0-dev`.

### Added

- `app/package.json` is the one source of the application version (`0.5.0-dev`). `GET /api/version` reads it, and the image tag, the image labels and the Compose label are checked against it.
- `GET /api/version` also reports `build`, the commit the image was built from, when the build was given one.
- The image carries the standard OCI labels for its version and source commit, and refuses to build when it is given a release version that is not the one in `app/package.json`.
- Versioning, dependency and upgrade documents: [docs/versioning.md](docs/versioning.md), [docs/dependency-policy.md](docs/dependency-policy.md) and [docs/upgrade-guide.md](docs/upgrade-guide.md). Release steps in [CONTRIBUTING.md](CONTRIBUTING.md).
- `tools/release-version.py` prints the version and checks that every place that names it agrees.
- The OpenAPI description states what its `info.version` means: the description's own revision, `1.0.0`, whose major is the API generation (`/api/v1/`).

### Changed

- A server started from source without `APP_VERSION` reports the version in `app/package.json` (for example `0.5.0-dev`) instead of `dev`.
- `info.version` in `app/openapi.json` is `1.0.0` instead of `1`. API v1 routes and the `"api":"1"` field are unchanged.
- A server started with an `APP_VERSION` that contradicts `app/package.json` still starts, warns on the console and reports the `app/package.json` version.

## [0.5.0] - unreleased draft

The next preview. This section is a draft gathered from the changes merged since 0.4.0; it becomes the release notes when 0.5.0 is tagged, and the `[Unreleased]` entries above move into it.

### Added

- **Rules engine (D&D 5E 2014).** Reusable engine modules for races, classes, subclasses, multiclassing, ability scores, backgrounds, character schema and derived sheets, a content catalog with stable ids and equipment, and a rules catalog. Conditions are enforced in play, active effects change rolls and statistics, and concentration and triggered events run with turn-timed expiry.
- **Free rules at the table.** The SRD 5.1 catalogs with a lookup box that works offline; campaign monsters take precedence over the free-rules ones.
- **Character building.** A DM character builder, multiclass heroes, option lists for class choices and spellcasting, hero preview, and a hero bound to each connection.
- **Map Builder.** Grid alignment by clicking, vision and sight shapes, darkness and fog of war, exploration memory, lights and light presets, carried light, walls that stop movement, one-way walls, doors (several kinds, players can open them), windows, openings cut in walls, room shapes, terrain areas and movement cost, obscured areas, reveal areas, map pins, map drawings, grid styles and a ruler. The editor has multi-select, duplicate, bulk edit, find, selection tools, undo that keeps the selection and local drafts of unsaved drawings.
- **Room setups.** A setup status and lint report for every room, readiness by campaign, revision-checked saves, and a bundle that exports every room setup of a game and imports it into another.
- **Combat and movement.** Movement allowance in combat, Dash, terrain cost, monster combat with the attacker list starting on the acting monster, initiative improvements and a combat tab.
- **DM screen.** Lair group tabs, structured room checks and scenes for every lair, clocks, campaign reset, hazard and saving-throw requests, lair exit seals, stored groups and player initiative.
- **Player screen.** The My hero panel, a built-in token maker that works offline, lettered tokens for heroes without a picture, a knocked-out panel, advantage and long rests, and optional rulebook PDFs under Party > Rulebooks.
- **HTTP API.** `GET /api/health` and `GET /api/version`, a Docker `HEALTHCHECK`, every `/api/<path>` route also under `/api/v1/<path>`, `GET /api/v1/game/state`, saved-game backups and restore for the DM, JSON refusals for actions, and an OpenAPI 3.1 description served at `/api/openapi.json` with a page at `/api/docs`. [docs/api.md](docs/api.md) documents every route and is checked by the tests.
- **Optional local AI for the DM.** DM-only routes to a local Ollama service with a setup walkthrough. Off unless configured.
- **Campaign framework.** Campaign manifest validation, campaign profiles, and publication tools that export a public copy of a campaign vault.
- **Licences.** MIT for the software, CC BY-NC 4.0 for campaign content, and the SRD 5.1 attribution.

### Changed

- DM authority comes from the sender's connection, with an optional DM passphrase; players delete only their own sheets.
- Sheets save only what changed, so an open sheet cannot undo someone else's change.
- Uploaded maps are stored and managed more strictly (names, dimensions and upload transactions are checked).

### Fixed

- Many fixes from table play: the server keeps running and the saved game stays safe after a bad request, sheet saves and level-up, hero switching and turn cues, initiative layout, arrival squares in every lair, repeat-visit counts, grid clearing, note display and the expedition box refresh.

### Known limitations

- Preview for trusted groups only. Anyone who can reach the server can join as DM unless the DM passphrase is set, and the role selector is not authentication. See [docs/networking.md](docs/networking.md).
- Saved games carry no schema version yet; a later change adds one with upgrade steps. Saved games from 0.4.0 load unchanged.
- The Map Builder is complete for the Halloween showcase only after every room has been set up and checked; see [docs/roadmap.md](docs/roadmap.md).
- The optional local AI service image is not yet pinned to a tested release.
- No published images: build the image locally with Docker Compose.

## [0.4.0] - 2026-12-06

Preview. Recorded in the commit history, not tagged.

### Added

- Monster profiles for levels 1 to 20, built at the highest hero level, the Devil's Die (d20 door, d4 quantity, d6 twist per group) and d4 encounters.

## [0.3.0] - 2026-12-06

Preview. Recorded in the commit history, not tagged.

### Added

- The DM screen: sidebar tabs, a per-room initiative tracker, monster hit points and conditions, one-click encounters, the DM Story tab and a room jumper. Players no longer receive hidden tokens or DM-only state.

## [0.2.0] - 2026-12-06

Preview. Recorded in the commit history, not tagged.

### Added

- Rooms for split parties, token moves, the DM monster panel, dice quantity and modifier, secret DM rolls and chat channels.

## [0.1.0] - 2026-12-06

Preview. Recorded in the commit history, not tagged.

### Added

- A playable tabletop in Docker for the Halloween profile: maps and tokens from the campaign pack, uploads, hidden tokens, dice and chat, kept in sync with Server-Sent Events. No dependencies.

The tag `v0.1.0` (2026-12-05) predates this versioning policy and marks the first Halloween Haunted Mansion content pack, not an application release. It stays where it is.

[Unreleased]: https://github.com/D14b0l1c/diabolic-vtt/commits/main
[0.5.0]: https://github.com/D14b0l1c/diabolic-vtt/commits/main
[0.4.0]: https://github.com/D14b0l1c/diabolic-vtt/commit/79a2066
[0.3.0]: https://github.com/D14b0l1c/diabolic-vtt/commit/ea7bd01
[0.2.0]: https://github.com/D14b0l1c/diabolic-vtt/commit/88d2353
[0.1.0]: https://github.com/D14b0l1c/diabolic-vtt/commit/e9b1776
