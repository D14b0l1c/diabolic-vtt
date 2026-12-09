# Roadmap

The order of work for Diabolic VTT. The reusable Map Builder comes first; its visual capabilities are then applied to
the Halloween Haunted Mansion before the Christmas campaign is developed.

## Phase 1: complete the Map Builder

- Grid alignment and calibration.
- Dynamic lighting and darkness.
- Walls, doors and windows.
- Line of sight and darkvision.
- Interactive environmental editor.
- Individual hero fog of war.
- Persistent exploration history.
- DM preview of individual hero perspectives.

## Phase 2: Haunted Mansion visual integration

Every map is individually inspected and configured from its original artwork. The original campaign artwork is
preserved. All 20 lairs and `00 Start` get their own environmental configuration.

- **Environmental geometry:** the actual walls, passages, doors, windows, obstacles and accessible areas.
- **Unique atmospheric lighting:** ambient darkness, candles, fireplaces, moonlight and supernatural light sources,
  configured map by map.
- **Exploration and visibility:** hero arrival locations, concealed areas, line of sight and individual exploration
  memory.
- **The Fifth Toll and final encounter:** the visual transition of the main entrance from the expedition hub into
  Umbraeth's final battlefield. Any new visual effect needs the campaign owner's approval.

Visual effects for traps, spells, Essence acquisition, monster abilities and encounter-specific atmosphere are also
evaluated, without changing established campaign mechanics.

## Overall development order

1. Complete the Map Builder (current development).
2. Inspect all 21 Haunted Mansion maps.
3. Configure each map individually.
4. Integrate campaign-specific visual effects.
5. Complete the Fifth Toll and Umbraeth visual experience.
6. Test the entire Halloween campaign.
7. Complete the Campaign Creator and import/export.
8. Begin Winter Wonderland: A Not So Silent Night.

The Haunted Mansion becomes the first fully configured showcase campaign for Diabolic VTT, demonstrating what another
DM can accomplish with the Map Builder. Christmas development stays on hold until the Halloween visual integration is
complete.

## Future platform implementations (after Haunted Mansion map completion)

The optional Local LLM setup is an infrastructure increment, not a live inference integration. Finish the maps first. Keep all new capabilities campaign-independent and optional.

1. **API foundation:** audit existing routes and events; backward-compatible /api/v1 contracts, OpenAPI/Swagger, scoped revocable tokens, DM/player authorization, validation, rate limits, audit logs and contract tests. Never expose hidden content or secrets.
2. **Shared assets and Token Builder:** upload, crop, resize, shape, border, transparent export, library, profile association, batch generation and image-processing APIs. Separate artwork from token instance state.
3. **Map Builder API:** uploads, tiles and objects, procedural generation, AI artwork, grid, walls, doors, windows, lights, hazards, spawn points, fog, revisioned draft/validate/publish. AI vision proposes geometry; deterministic validation and DM approval precede publication. Preserve artwork.
4. **AI provider framework:** task-specific text, structured output, vision, images and tools. Support GPT via OpenAI, Claude, Grok, Ollama, LM Studio, vLLM, ComfyUI and custom compatible endpoints based on detected capabilities. Server-side keys, usage budgets and explicit external-data consent.
5. **Local LLM administration:** optional Ollama container, persistent models, [Docker image](https://hub.docker.com/r/ollama/ollama), [model library](https://ollama.com/library), connection and capability checks, list/pull/update/remove models, test inference, hardware/storage monitoring, task assignment. CPU and compatible GPUs. Authorized operators only; no public provider ports. Local-only enforcement with no cloud fallback. Initial downloads may require internet. Optional ComfyUI for artwork; Ollama image generation only when supported by actual platform and API.
6. **AI jobs and Campaign Builder:** persistent cancellable jobs, progress, retry/budget limits, draft campaigns, artwork, map analysis, characters, monsters, encounters and validation. Portable packages omit credentials and model weights. Manual authoring and offline play remain available.
7. **Game and session API:** characters, monster scaling, encounters, combat, dice, movement, vision, saves and events. Deterministic game engine remains authoritative; AI suggests NPC dialogue, narrative, rulings and summaries without silent state changes.
8. **MCP and integrations:** scoped tools over the same API, optional webhooks, explicit DM approval for publishing and live mutations. Review rules and asset licenses; never bundle private rulebooks.

Development gates: separate app and campaign branches, review and regression tests before merge, optional service failures must not interrupt gameplay, no secret commits, no unauthorized campaign mechanic changes. Halloween visual integration remains the immediate priority; Christmas development stays on hold.
