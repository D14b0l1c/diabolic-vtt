# Declarative effects foundation

The shared module app/engine/effects.js is independent of any campaign. Definitions are data, never executable scripts. Use stable namespaced IDs when integrating the content catalog.

## Supported operations

Additive modifiers, fixed values, minimum and maximum proposals for ability scores, AC, speed, attack, damage and critical threshold; broad roll advantage/disadvantage; damage resistance/immunity/vulnerability metadata; spell, ability and condition grants. A summary returns separate categories, not final combat statistics. Final precedence, stat limits, contextual targeting and damage adjudication belong to the consuming rules engines. Contradictory fixed values or bounds fail explicitly.

Instances identify a target, source, definition and unique application ID. The ledger supports cumulative, unique and replacement stacking by target and group. The incoming definition selects stacking behavior; the future catalog must enforce consistent policies within a group. Replay IDs remain recorded even after removal or a blocked application. Ledger retention, validation of persisted records and concurrency protection are later server work.

Round expiration is based on a caller-provided monotonically advancing round, expiring at application round plus duration. Event expiration/removal supports short rest, long rest, encounter end, death, campaign end, concentration end, unequip and dismissal. Events are dispatched per target and optionally per source. The caller is responsible for dispatching events to every affected target and implementing turn-specific timing. Resources support finite uses and recovery on a short rest, long rest, encounter end or never. Long rest also refreshes short-rest resources. Resource-limited operations are returned separately from passive modifiers; spending a use does not automatically execute an action.

## Conditions (app/engine/conditions-2014.js)

The SRD 5.1 conditions on a token are rules, not only labels. `conditions-2014.js` is a pure module: it reads a token's list of condition names (`poisoned`, `exhaustion 3`) and answers what they do, so nothing is stored beside the list. Taking a condition off the token takes away everything it did, and saved games need no new fields. The server calls it for every d20 roll it makes for a token and for player movement. The DM's own moves are never limited.

| Condition | What the tabletop does |
| --- | --- |
| blinded | Its attack rolls have disadvantage. Attacks against it have advantage. |
| frightened | Disadvantage on its ability checks and attack rolls while the chip is on. The tabletop does not know the source of fear, so the DM takes the chip off when the source is out of sight. |
| grappled | Speed 0. |
| incapacitated | A player's attack roll for it is refused privately. The DM's own roll goes through, with the note "cannot take actions". |
| invisible | Its attack rolls have advantage. Attacks against it have disadvantage. |
| paralyzed, stunned, petrified | Incapacitated and speed 0. Its Strength and Dexterity saves fail automatically. Attacks against it have advantage. A hit from within 5 feet on a paralyzed creature is a critical hit. |
| unconscious | As paralyzed. It also counts as prone for attacks against it, without a prone chip of its own. |
| poisoned | Disadvantage on its attack rolls and ability checks. |
| prone | Its attack rolls have disadvantage. Attacks against it have advantage from within 5 feet and disadvantage from farther away. |
| restrained | Speed 0. Its attack rolls and Dexterity saves have disadvantage. Attacks against it have advantage. |
| exhaustion 1-6 | Each level includes the ones below it. 1: disadvantage on ability checks. 2: speed halved. 3: disadvantage on attack rolls and saving throws. 5: speed 0. |

Initiative is a Dexterity check and death saves are saving throws, so the rows above apply to them too.

The functions:

- `d20({ kind, ability, self, target, near, requested })` combines the roller's choice of advantage or disadvantage with every condition source. Under the 2014 rules, any advantage and any disadvantage cancel to a straight roll, whatever the count. It answers with the mode, the reasons on each side, an automatic failure, "cannot take actions", a critical hit, and `why`. `why` is the plain sentence the chat line shows, for example "disadvantage: poisoned" or "straight roll: advantage (chosen) and disadvantage (poisoned) cancel".
- `speed(conds, base)` answers the speed and the reasons for it. `engine/combat-movement.js` takes the turn's movement allowance from it.
- `kindOf(label)` reads what a roll's label says it is: "Strength save", "Stealth", "Longsword to hit".

The server works out `near` (within 5 feet) from the two tokens and the room's grid. When the room has no usable grid, the distance is not known: prone gives neither advantage nor disadvantage, and the message says so.

The server decides whose roll it is and what kind of roll it is. A player's screen therefore cannot leave a condition out by omitting fields. See the `roll` action in [api.md](api.md). A free roll with a made-up label stays a free roll, as plain dice always were.

These parts stay labels only. Each needs something the tabletop does not track, or a change to the stored sheet that could not be undone cleanly.

- charmed: the tabletop does not know who the charmer is.
- deafened, and the part of blinded where checks that need sight fail: the tabletop cannot tell which checks need sight or hearing.
- exhaustion 4: halving the hit point maximum would change the stored sheet. The intended later form is a derived modifier that can be reversed.
- exhaustion 6: death is the DM's call.
- incapacitated also blocks bonus actions and reactions. The tabletop does not roll these, so nothing enforces it.
- concentrating and bloodied: reminders, not SRD conditions.

Test command: `node --test app/tests/conditions-2014.test.js app/tests/token-conditions.test.js`.

## Campaign integration

The proposed Halloween candy modifiers, Essence abilities and companion powers are examples of consumers, not hardcoded definitions. The campaign decides scope, eligibility, timing, stacking and removal. Do not interpret engine defaults as approval of unresolved campaign rulings. Party-wide effects require explicit target applications and unique IDs. Equipment changes, concentration loss and death must be routed by the server.

Triggered actions, extra damage dice, healing, rerolls, conditional checks, concentration ownership, daily reset policy, per-turn resources, attunement and full action execution remain future work. No campaign changes, UI, persistence or Docker integration are included. Earlier foundation branches are not yet present in the inspected main; reconcile the ability resolver with these summaries during integration.

References for later integration: 2014 Player's Handbook chapters 7–11, Dungeon Master's Guide chapters 7–9 and Monster Manual introduction. Public rules data should use licensed SRD 5.1 content (LICENSE-SRD.md); locally supplied books and private catalogs stay outside public commits.

Test command: node --test app/tests/effects.test.js. Ten tests authored; execution not verified during branch creation.
