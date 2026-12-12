# Architecture and development boundaries

Diabolic VTT is a self-hosted tabletop preview with a working Halloween Haunted Mansion campaign. The development direction is a reusable engine with independently maintained campaign packs. This document distinguishes the existing implementation from the target architecture; it is not a claim that a generic campaign interface already exists.

## Current repository

| Path | Responsibility |
|---|---|
| app/server.js | HTTP server, event stream, actions, catalog, game state and persistence |
| app/client/ | Browser interface, maps, sheets, initiative, dice, story panel and scaling |
| app/monster-profiles/ | Current Halloween monster profile definitions |
| app/tests/ | Automated regression tests |
| campaigns/ | Campaign vaults, notes, maps, tokens and handouts |
| assets/ | Repository presentation assets |
| docs/ | Authoring, deployment and developer guidance |
| docker-compose.yml | Service definitions, campaign mounts and persistent volumes |

The Node 26 LTS container (`node:26.15.0-alpine3.25`, pinned by digest in app/Dockerfile) copies the application and current profiles into /app. The campaign is mounted read-only at /content; saved state and uploads reside in /data. Optional locally supplied rulebooks mount at /books. The browser communicates with the server using HTTP actions and server-sent events. Each campaign service should have an independent content mount, host port and data volume. The application itself runs on Node 22, 24 or 26 (`engines` in app/package.json) with the standard library only; CI tests all three.

## Development boundary

Campaign packs define the setting, narratives, NPCs, encounter content, progression and special rules. The VTT provides reusable primitives for rendering maps, character sheets, dice, combat, inventory, modifiers, persistence and configurable rule execution.

Use separate branches and commits for campaign content and application functionality. If a campaign requests a mechanic that the engine cannot support, document the gap in the campaign workstream and develop the reusable engine capability independently. A campaign-specific deployment profile belongs to deployment configuration; do not bundle it with unrelated application features.

## Target architecture (proposed)

- A versioned campaign manifest describing identity, rules edition, entry location, assets and supported engine capabilities.
- Campaign-owned monster and encounter definitions, validated against documented schemas.
- Configurable encounter selectors, progression objectives, clocks, inventory and modifiers.
- Rule triggers with explicit effects and validation rather than arbitrary executable code in campaign packs.
- A generic state lifecycle with campaign-specific configuration and separate saved game instances.
- A starter campaign and validation tooling to demonstrate that new adventures do not require edits to core engine logic.

Do not move existing content or implement these proposals as part of a documentation-only change. Establish schema compatibility and migration tests before relocating existing profiles or state. Existing campaigns must continue to work.

## Known limitations

The current story panel, monster profiles, expedition logic and villain scaling include Halloween-specific assumptions. A separate content directory alone does not guarantee a playable custom campaign. Manual DM adjudication remains appropriate for mechanics not implemented in the runtime.

By default (trusted-table mode) the preview has no player accounts. The server decides who sent an action, and whether it is the DM, from the sender's event-stream connection (`x-connection`), not from the request body; DM actions from any other screen are refused (403 `DM_REQUIRED`). Joining as the DM is honor-based unless `DM_PASSPHRASE` is set (see [networking](networking.md)). A public repository also exposes DM notes. Do not deploy the service to untrusted users or assume interface visibility protects secrets. See [networking](networking.md) for deployment guidance. Every HTTP route, live event and action type, with who may use it, is listed in the [API contract](api.md).

For a game others could reach, protected mode (`AUTH_MODE=protected`) adds real identities: DM and player sessions, DM-made join codes, server-side checks on every route and on hero ownership. `app/engine/authentication.js` (sign-in and sessions, Node `crypto` only) and `app/engine/authorization.js` (one table of what each route needs) are pure modules; `server.js` applies them in one gate at the top of `route()`. Trust boundaries, the threat model and how to turn it on are in [the security model](security-model.md).

A game started from the [DM dashboard](dm-dashboard.md) has its own DM key and player join code. The server runs one game at a time and binds every path, cache and campaign pack to it (`bindGame` and `useGame` in server.js). The library and game records are in engine/game-library.js and Save to library is in engine/campaign-export.js. In protected mode the signed-in session is the authority instead: a DM session is the DM of every game, and a signed-in player needs no game code.

## Verification

Keep campaign authoring tests separate from application regression tests where practical. Test a second, distinct campaign before claiming the engine is campaign-independent. Verify that independent content and saved-state mounts do not interfere, and retain existing profile and encounter behavior during migration.

See [campaign authoring](campaign-authoring.md) and [contribution workflow](../CONTRIBUTING.md).
