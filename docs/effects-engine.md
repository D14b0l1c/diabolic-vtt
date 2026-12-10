# Declarative effects foundation

The shared module app/engine/effects.js is independent of any campaign. Definitions are data, never executable scripts. Use stable namespaced IDs when integrating the content catalog.

## Supported operations

Additive modifiers, fixed values, minimum and maximum proposals for ability scores, AC, speed, attack, damage and critical threshold; broad roll advantage/disadvantage; damage resistance/immunity/vulnerability metadata; spell, ability and condition grants. A summary returns separate categories, not final combat statistics. Final precedence, stat limits, contextual targeting and damage adjudication belong to the consuming rules engines. Contradictory fixed values or bounds fail explicitly.

A definition may carry a `name` for display (plain text, 1 to 60 characters); without one its `id` is shown.

Instances identify a target, source, definition and unique application ID. The ledger supports cumulative, unique and replacement stacking by target and group. The incoming definition selects stacking behavior; the future catalog must enforce consistent policies within a group. `applyEffect` answers which instances a replacement took off (`replaced`). Replay IDs remain recorded even after removal or a blocked application. An instance may also keep a `clock` (which round counter it counts on, with `appliedAt`, the round it was put on) and a `note` (`source` and `target` names, `secret`). `restoreLedger` reads a saved ledger back, checking each instance the way `applyEffect` checks a new one and naming what it leaves out.

Round expiration is based on a caller-provided monotonically advancing round, expiring at application round plus duration. With a `clock`, `advanceRound(ledger, round, clock)` expires only the instances counting on that clock, and `rebase` moves an instance to another clock with the rounds it has left. Event expiration/removal supports short rest, long rest, encounter end, death, campaign end, concentration end, unequip and dismissal. Events are dispatched per target and optionally per source. The caller is responsible for dispatching events to every affected target. A duration `{ kind: "turn", at: "start" | "end", of: "source" | "target" }` ends at the start or end of that creature's next turn: the instance keeps `turnOf` (the creature), and `processTurn(ledger, { creature, at })` ends what that turn ends. "Next turn" is the first turn of that creature that begins after the effect was put on, so an `end` instance put on during the creature's own turn lasts through its following turn (`armed` once that turn starts). An effect lasting only to the end of the turn in progress is not supported. An instance may also keep a `link` (the concentration that holds it); `removeLinked(ledger, link)` takes every one off. Resources support finite uses and recovery on a short rest, long rest, encounter end or never. Long rest also refreshes short-rest resources. Resource-limited operations are returned separately from passive modifiers; spending a use does not automatically execute an action.

`applyStat(summary, stat, base)` works a number out under a summary: add, then set, then minimum and maximum. The derived sheet (build effects) and the live table (active effects) both use it. `rollEffects(ledger, target, kind)` answers what a target's passive effects do to one d20 roll: the names giving advantage and disadvantage, and the additions with their names. Initiative counts `check` and `abilityChecks` effects as well as `initiative` ones (initiative is a Dexterity check); a death save counts `save` and `saves` effects.

## Active effects in play

The server (`app/server.js`) keeps one ledger for the game in `state.effects`, saved with the game once an effect has been put on. A game without one is saved exactly as before, and old saved games load unchanged. Each saved instance is checked again when the game loads, at start and on a backup restore; one that fails is left out and the log says so.

- **Who.** Only the DM puts effects on (`effectApply`), takes them off (`effectRemove`), sends the events that end them (`effectEvent`) and marks them public or secret (`effectSecret`). A player's request is refused with `DM_REQUIRED`.
- **What players are told.** An effect is public unless the DM made it secret or its token is hidden. A player's screen is sent the names of the public effects on the tokens it can see now (the marks under the tokens; they go when the token leaves its sight or is hidden), and on the hero panel the whole of each public effect on that player's own heroes and companions: what it does in words, the duration, the rounds left and the source (when the source is the DM or a token that screen sees). Nobody else's operations, numbers or durations, and nothing of a secret effect or of one on a hidden token, in the state, in chat or in a roll's reason.
- **Secret effects on rolls.** A secret effect, or one on a hidden token, still counts in full on a roll players read: the dice carry its number and its advantage or disadvantage counts. The reason the line gives never names it. It says the mode rolled ("straight roll" when a secret advantage cancels a poisoned disadvantage, never "disadvantage") and the public effects. A DM-only line names the rest: "🔒 Hero A: Wisdom save: -2 effect Curse (secret, not shown to players)." The same goes for the initiative lines, a player's initiative roll and a check or save the DM asks for. A secret effect that replaces a public one is "replaced by another effect" in the line players read.
- **Target and source.** An effect goes on a token. A token with a sheet is targeted through its sheet, so the effect stays with a hero whose token is put down again. The source is a token (`sourceId`) or the DM. The names of both are kept for when either is gone.
- **Stacking.** As the ledger has it, by target and group: cumulative effects add up, a `unique` one is not put on while its group is there, a `replace` one takes the old one off. A request repeated with the same `instanceId` changes nothing.
- **Rounds.** Each room counts its own rounds. The counter moves on when that room's initiative tracker reaches a round it has not reached before: stepping back and forward again does not count a round twice, and a new fight starts at round 1 again. An effect counts on the room its target stands in. A target that changes room keeps the rounds it has left and counts on its new room. An effect of N rounds put on during round R ends when round R + N begins; one put on outside a fight starts counting when a fight starts there.
- **Turns.** An effect timed on a creature's turn ends at the start or end of that creature's next turn in the room's initiative. A turn starts only when the tracker reaches a creature whose turn has not started yet in the newest round reached, and the turn before it then ends: Previous and then Next again fires nothing twice, and the place reached is saved with the game (`clocks[room].turn`). When a fight starts, the first creature's turn starts. An effect put on in the middle of a fight that had no effects counts from the next turn. The end of the fight ends every turn-timed effect on a token there or waiting for a creature there. The source's turn needs a source token: the DM has no turn.
- **Events.** The end of a fight (`initEnd`) for every token in that room; a long rest on the sheet (`sheetRest`) for that hero; a short rest, a long rest, death or the end of a fight for one token from the DM (`effectEvent`); `dismiss` is the DM taking it off; death, when a creature dies (a monster at 0 hit points, a hero or NPC with three failed death saves), once for each death; the end of a creature's concentration for the effects from it that end on `concentration-end`. A campaign reset ends every effect.
- **Ends.** Every end is said in chat with its reason ("Haste on Hero A has ended: 2 rounds are up.") and the last 50 are kept for the DM with source, target, duration and reason. Reasons: its rounds are up, the start or end of a turn, the event, replaced by another, the concentration holding it ended, the DM took it off, its target left the game, the campaign was reset.
- **Announcements.** To everyone who can see the token; to the DM only when the token is hidden or the effect is secret.

What an active effect changes in play, worked out each time from the ledger, never written into the sheet:

| Operation | What the tabletop does |
| --- | --- |
| `roll-mode` on `attack`, `check`, `save`, `initiative`, `death-save` | Advantage or disadvantage on the rolls the server makes for the token (the `roll` action, monster attacks, the DM's check and save requests, initiative). They count with the conditions' and the roller's own choice, and cancel under the 2014 rules: "straight roll: advantage (effect Foresight) and disadvantage (poisoned) cancel". |
| `add` on `attack`, `saves`, `abilityChecks`, `initiative` | Added to those rolls ("1d20+5" becomes "1d20+5+1"); the chat line says "+1 effect Bless". Initiative also counts `abilityChecks`. The initiative modifier shown in the tracker includes it. |
| `add`, `set`, `minimum`, `maximum` on `ac` | A monster's attack on a hero. By default the hero's sheet AC under its effects. The DM may instead type a base AC (cover, other armor), to which the effects are added once, or a final AC, used as typed with no effect added. The record keeps the AC used, the mode and the reason ("AC 14 from the sheet → 16: effect Shield of Faith", "AC 18 typed as the final AC (effects not added)"), and the DM's chat line ends with it. |
| `add`, `set`, `minimum`, `maximum` on `speed` | The combat movement allowance and the player's move check start from that speed; speed 0 stops a player's move with the effect named. Conditions still apply on top. |

Everything else is refused when the effect is put on, with the reason, so nothing sits on a token doing nothing: ability scores, damage, critical threshold, spell attack and DC, hit point maximum, damage defenses, grants, limited uses, and the `unequip` event. Limited uses and extra damage dice are later work on the same event framework.

The DM's view lists every active effect with its source, target, duration, rounds left and operations, the numbers it changes per token (`ac` and `speed` before and after, each roll's bonus and advantage), and the ended ones with their reasons. See [api.md](api.md) for the fields.

On the DM's page (`app/client/active-effects.js`) the token card has an Effects fold under Conditions: a few presets (Shield of Faith, Shield, Longstrider, advantage or disadvantage on attacks) or any definition as JSON, from the DM or a token in the room, public or secret; each effect on the token with Inspect (source, target, duration, rounds left, what it does, stacking, what else ends it), Make secret or public, and Remove; a short rest, long rest, death or end of the fight for that token; and the effects that ended there with the reason. The Combat tab lists the effects in the room with their rounds left. Monster combat has the three AC modes. A concentration spell is put on as held by its caster's concentration (below). The Shield preset lasts until the start of its target's next turn.

## Concentration in play

`app/engine/concentration-2014.js` is the 2014 rule as data: `saveDc(damage)` is max(10, half the damage rounded down), `breaker(conds)` names an incapacitating condition, and a table (`begin`, `end`, `damaged`, `resolve`, `restoreTable`) keeps one concentration per creature. The server keeps it in `state.effects.concentration` with the game, and a saved one is checked again on load and on a backup restore.

- **Casting.** Each casting has its own id. `concentrationStart`, or `effectApply` with `concentration: "new"` and the caster as source, starts one; the creature's other concentration ends first, even on the same spell. `effectApply` with the id of the source's casting now adds one more target to it. A request repeated with the same `instanceId` or `concentrationId` changes nothing. A creature that is dead, at 0 hit points or incapacitated cannot start concentrating (refused in words).
- **Ends.** The DM (`concentrationEnd`, or `effectEvent` death), a new casting, a failed Constitution save, an incapacitating condition (incapacitated, paralyzed, petrified, stunned, unconscious), 0 hit points, death, the creature leaving the game. Every effect the casting holds comes off every target, the creature's effects that end on `concentration-end` end, the saves still asked for are cancelled, and each end is said with its reason.
- **Damage.** `sheetHp` damage, the DM's `encounterHP` damage, a confirmed monster attack and the DM lowering a sheetless token's hit points each ask for one Constitution save at DC max(10, half the damage); damage temporary hit points absorb counts. A hero with a player whose concentration is not secret and whose token is not hidden is asked through the requested-save flow (rolled under its conditions and effects); every other save the DM answers on the token card (`concentrationSave`: rolled with a bonus, or passed or failed as rolled at the table). A save keeps the id of the casting it was asked for: a late answer never ends a newer casting. Hit points typed into a sheet (`sheet`, `sheetPatch`) are a correction, not damage: they ask for no save, but a correction to 0 hit points still ends concentration. Death fires once each time a creature dies (a revived creature can die again), and the DM can rule a creature dead from the Effects fold at any time; every end, automatic or the DM's, goes through the same cleanup. These rulings were settled in the design review and approved by the owner.
- **Who is told.** `visibility`: `indicator` (the default) sets the `concentrating` condition on the token for everyone who can see it, and gives the spell's name to the DM and the creature's own player (hero panel and a private line); `named` gives the name to everyone who can see the token; `secret` tells the DM alone, with no chip, and its saves are the DM's. The chip is the server's while a concentration runs (taken off it, it comes back; it goes when the concentration ends); a chip the DM sets on a creature that is not concentrating stays a label.
- **Token card.** The Effects fold shows what the token concentrates on, how many effects it holds, who is told, the saves to answer, and Start or End concentration; the apply form has Held by (not held, a new casting by the source, or the source's casting now). The Combat tab lists the room's concentration.

Test command: `node --test app/tests/effects.test.js app/tests/concentration-2014.test.js app/tests/concentration-server.test.js app/tests/active-effects-server.test.js app/tests/active-effects-client.test.js app/tests/player-payload.test.js app/tests/monster-attacks.test.js app/tests/play-derived-numbers.test.js`.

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
- bloodied: a reminder, not an SRD condition. concentrating: set and cleared by the server while a creature concentrates (see Concentration in play); set by hand on a creature that is not, a label.

Test command: `node --test app/tests/conditions-2014.test.js app/tests/token-conditions.test.js`.

## Campaign integration

The proposed Halloween candy modifiers, Essence abilities and companion powers are examples of consumers, not hardcoded definitions. The campaign decides scope, eligibility, timing, stacking and removal. Do not interpret engine defaults as approval of unresolved campaign rulings. Party-wide effects require explicit target applications and unique IDs. Equipment changes, concentration loss and death must be routed by the server.

Triggered actions, extra damage dice, healing, rerolls, conditional checks, daily reset policy, per-turn resources, attunement and full action execution remain future work. Live play keeps active effects with the saved game (see above); the DM puts them on from the token card; there are no campaign definitions yet. Earlier foundation branches are not yet present in the inspected main; reconcile the ability resolver with these summaries during integration.

References for later integration: 2014 Player's Handbook chapters 7–11, Dungeon Master's Guide chapters 7–9 and Monster Manual introduction. Public rules data should use licensed SRD 5.1 content (LICENSE-SRD.md); locally supplied books and private catalogs stay outside public commits.

Test command: node --test app/tests/effects.test.js.
