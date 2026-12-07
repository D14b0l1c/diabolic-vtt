# Declarative effects foundation

The shared module app/engine/effects.js is independent of any campaign. Definitions are data, never executable scripts. Use stable namespaced IDs when integrating the content catalog.

## Supported operations

Additive modifiers, fixed values, minimum and maximum proposals for ability scores, AC, speed, attack, damage and critical threshold; broad roll advantage/disadvantage; damage resistance/immunity/vulnerability metadata; spell, ability and condition grants. A summary returns separate categories, not final combat statistics. Final precedence, stat limits, contextual targeting and damage adjudication belong to the consuming rules engines. Contradictory fixed values or bounds fail explicitly.

Instances identify a target, source, definition and unique application ID. The ledger supports cumulative, unique and replacement stacking by target and group. The incoming definition selects stacking behavior; the future catalog must enforce consistent policies within a group. Replay IDs remain recorded even after removal or a blocked application. Ledger retention, validation of persisted records and concurrency protection are later server work.

Round expiration is based on a caller-provided monotonically advancing round, expiring at application round plus duration. Event expiration/removal supports short rest, long rest, encounter end, death, campaign end, concentration end, unequip and dismissal. Events are dispatched per target and optionally per source. The caller is responsible for dispatching events to every affected target and implementing turn-specific timing. Resources support finite uses and recovery on a short rest, long rest, encounter end or never. Long rest also refreshes short-rest resources. Resource-limited operations are returned separately from passive modifiers; spending a use does not automatically execute an action.

## Campaign integration

The proposed Halloween candy modifiers, Essence abilities and companion powers are examples of consumers, not hardcoded definitions. The campaign decides scope, eligibility, timing, stacking and removal. Do not interpret engine defaults as approval of unresolved campaign rulings. Party-wide effects require explicit target applications and unique IDs. Equipment changes, concentration loss and death must be routed by the server.

Triggered actions, extra damage dice, healing, rerolls, conditional checks, concentration ownership, daily reset policy, per-turn resources, attunement and full action execution remain future work. No campaign changes, UI, persistence or Docker integration are included. Earlier foundation branches are not yet present in the inspected main; reconcile the ability resolver with these summaries during integration.

References for later integration: 2014 Player's Handbook chapters 7–11, Dungeon Master's Guide chapters 7–9 and Monster Manual introduction. Public rules data should use licensed SRD 5.1 content (LICENSE-SRD.md); locally supplied books and private catalogs stay outside public commits.

Test command: node --test app/tests/effects.test.js. Ten tests authored; execution not verified during branch creation.
