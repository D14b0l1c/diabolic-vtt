# Roadmap

The path to Diabolic VTT 1.0, in fifteen phases, followed by engine additions the owner approves after the freeze:

| Order | Phase |
| --- | --- |
| 1 | Complete the reusable VTT engine |
| 2 | Complete the shared UI architecture and design |
| 3 | Complete the DM UI |
| 4 | Complete the Player UI |
| 5 | Complete the Halloween map integration |
| 6 | Complete the Halloween campaign integration and guided walkthrough |
| 7 | Finalize API development and integration |
| 8 | Integrate the DM local AI assistant |
| 9 | Integrate the player local AI assistant |
| 10 | Complete the Campaign Creator |
| 11 | Full system integration |
| 12 | Regression, performance and security testing |
| 13 | Documentation and deployment validation |
| 14 | Release Diabolic VTT v1.0.0 |
| 15 | Winter Wonderland (15A campaign data: every listed item done; 15B playable integration delivered early, as a preview) |
| 16 | Terrain elevation (2.5D): engine first, then Halloween and Winter Wonderland (done) |

**Status, 2026-12-18.** Done: Phases 4, 5, 6, 7, 15 and 16, and Phase 10 except more than one game at once (decided: after 1.0). Nearly done: Phase 1 (full engine regression), Phase 3 (every DM category), Phase 11 (everything but the assistants), Phase 12 (browser and mobile compatibility, the assistants' security scopes) and Phase 13 (done). Phase 14: Diabolic VTT 1.0.0 with API v1 was released on 2026-12-18 (see [CHANGELOG.md](../CHANGELOG.md)); the Halloween showcase item stays open until its table playtest. Open: Phase 2's shared design items and Phases 8 and 9 (the local assistants, not started, planned after 1.0).

**Since 1.0.0.** Work the owner asked for after the release, listed under [After 1.0](#after-10). Every line there is built and tested by the suites; none is in a release yet.

An item is ticked only when its acceptance criteria are verified: the regression suite passes and the behaviour has been checked in a browser with a DM and players. Many items are already implemented on main; they stay unticked until that check. This list is the agreed design and its acceptance requirements, not a statement that every item still needs building.

API work continues alongside each phase: every new control goes through server-authoritative actions and documented routes as it is built. Phase 7 finalizes the API rather than starting it. The Map Builder's feature scope is frozen at the end of Phase 1; after that, engine features are added only when a campaign or a failing check needs them.

## Phase 1: complete the reusable VTT engine

- [x] Resolve all outstanding bugs and regression failures.
- [x] Complete D&D 5E (2014) rules integration.
- [x] Verify character creation, leveling and multiclassing.
- [x] Verify equipment, inventory, spells and character modifiers.
- [x] Validate combat, initiative, movement and conditions.
- [x] Finalize dynamic lighting, darkness and visibility.
- [x] Finalize doors, windows, obstacles and environmental interactions.
- [x] Validate fog of war and persistent exploration.
- [x] Validate multiplayer synchronization and split-party management.
- [x] Validate game persistence, backups and restoration.
- [ ] Complete full engine regression testing.
- [x] Freeze the VTT engine feature scope.

**Ready for freeze, pending owner approval** (closeout of 2026-12-11, `dev/vtt-phase-1-closeout`). The open Phase 1 findings are fixed: F1, F2, O3 and C1. Critical damage, concentration, limited uses, secret effects and the environment passed in the browser. The scope to freeze is the [2014 rules split](phase-1-acceptance-results.md#the-2014-rules-automated-or-dm-ruled): what the engine runs, and what the DM rules on. Four larger gaps are listed there for branches of their own: typed damage with resistance, immunity and vulnerability; action economy tracking; extra damage dice from effects; and short rests with hit dice. Each is DM-ruled until then. The full engine regression item stays open until the every-room browser check of the Halloween re-acceptance. The freeze was approved on 2026-12-12 after the go-live recheck on `f591e96` ([release readiness](release-readiness-v0.5.0.md)).

### Phase 1 automated evidence

The regression suite (`node --test app/tests/*.test.js`) passes with no failures. The tests below prove each item without a browser. The browser check with a DM and two players is recorded in [phase-1-acceptance-results.md](phase-1-acceptance-results.md): the first run on `aae0012` and the recheck of 2026-12-10 on `389b842`. An item is ticked only when its browser check passed with nothing left open.

| Item | Automated evidence | Still open |
| --- | --- | --- |
| Bugs and regressions | Whole suite; `token-conditions.test.js` (two server fixes); `active-effects-server`, `door-kinds` (closeout fixes) | None. The four issues of the first browser run are fixed and passed the browser recheck of 2026-12-10. The recheck found a hero's critical hit did not double the damage dice; the fix is merged in `5e96722` (`player-critical-damage`) and passed again in the closeout of 2026-12-11. The two effect findings of the recheck are fixed in the closeout: a secret effect's number is folded into the roll's own modifier (F1, browser PASS), and public effect names are sent only for tokens in the player's room and the player's own (F2, server test). See [phase-1-acceptance-results.md](phase-1-acceptance-results.md) |
| 5E (2014) rules | `derive-sheet`, `classes-2014`, `races-2014`, `subclasses-2014`, `backgrounds-2014`, `spellcasting-2014`, `class-options-2014`, `effects`, `active-effects-server`, `active-effects-client`, `play-derived-numbers`, `monster-attacks`, `concentration-2014`, `concentration-server`, `limited-use-effects-server` | Token conditions now change rolls and speed (`conditions-2014`, `token-conditions`). Active effects run in play: the DM puts them on tokens, rounds count per room, they end with a reason, are saved with the game, and change rolls, AC and speed (`effects`, `active-effects-server`). Charmed, deafened, the sight and hearing parts of blinded and deafened, exhaustion 4 (hit point maximum) and 6 (death) stay labels only, and so does incapacitated for bonus actions and reactions. The DM puts effects on, inspects, removes and ends them from the token card (presets or JSON, public or secret); players see public effect names on the tokens they can see and their own heroes' effects in full, never a secret one (`active-effects-client`, `player-payload`). A monster's attack takes the sheet AC plus effects, a typed base AC plus effects, or a typed final AC (`monster-attacks`). Concentration runs in play: one casting per creature holding effects on several targets, a Constitution save at DC max(10, half the damage) asked on damage, ended by a failed save, incapacitation, 0 hit points, death or the DM, with the chip set by the server and the spell's name told only to the DM and the creature's player unless the DM names it (`concentration-2014`, `concentration-server`). Effects can end at the start or end of a creature's next turn, fired once per turn reached, and death fires once as an event. Limited-use effects run in play: a bonus die (d4 to d12) for one attack roll, check or save, or a spell or ability use, spent once per request on the roll or after it by the DM or the hero's own player, refused in words when none is left, regained on its rest or the end of a fight, gone with the effect or its concentration, and saved with the game (`effects`, `limited-use-effects-server`). Extra damage dice and campaign modifiers (Candy, Essence) are not run by the engine. The DM effect controls passed the browser recheck of 2026-12-10, and concentration and limited uses passed the closeout browser check of 2026-12-11. What the engine runs and what the DM rules on (the action economy, typed damage and defenses, cover and the rest) is the [2014 rules split](phase-1-acceptance-results.md#the-2014-rules-automated-or-dm-ruled). None open |
| Character creation, leveling, multiclassing | `character-builder-e2e`, `character-builder-server`, `character-builder-client`, `legacy-level`, `multiclass-2014`, `hero-multiclass`, `multiclass-old-sheet` | None. Browser check passed 2026-12-10 |
| Equipment, inventory, spells, modifiers | `character-builder-client` (equipment, attunement, spells, counters), `character-builder-server`, `derive-sheet`, `builder-validation`, `sheet-sync` | None. Browser check passed 2026-12-10, and the two-hands rule passed the recheck the same day: the builder puts away what does not fit, the server refuses such a save, `sheetPatch` cannot change a build's equipment, and a hero saved before the rule loads with the extra weapons carried and a warning (`two-hands`) |
| Combat, initiative, movement, conditions | `initiative-and-flow`, `initiative-request-check`, `stored-groups-and-player-initiative`, `combat-movement`, `dash-allowance`, `movement-remaining`, `player-movement`, `movement`, `monster-attacks`, `token-conditions` (conditions change attack rolls, checks, saves, initiative and monster attacks, and speed 0 stops a player's move; all of this survives a restart), `conditions-2014` (cancellation, automatic failures, exhaustion ladder, removal) | None. Browser check passed 2026-12-10. A hero's critical damage failed the recheck on `389b842` (no dice doubling); the fix passed on `3ae5ec9` and is merged in `5e96722`, with `player-critical-damage` |
| Lighting, darkness, visibility | `vision`, `vision-runtime-server`, `sight-broadcast`, `carried-light-server`, `room-light-state-play`, `darkness-doors-play`, `obscured-areas`, `one-way-walls-play`, `hero-preview-server` | None. Browser check passed 2026-12-10 |
| Doors, windows, obstacles, environment | `door-kinds`, `player-doors`, `player-light-interaction`, `line-properties`, `terrain`, `terrain-cost`, `hazard-prompt`, `hazard-save-request`, `lair-exit-seal-play` | Doors, obstacles, the exit seal, a window drawn in the editor, low walls, difficult terrain, hazards, locked and darkness-only doors passed in the browser (recheck 2026-12-10). The DM marker of a darkness door now follows its live state (O3, fixed in the closeout and browser PASS 2026-12-11, `door-kinds`); difficult terrain and hazards passed again. None open |
| Fog of war and exploration | `exploration`, `exploration-store`, `exploration-persist`, `reveal-areas-server`, `darkness-overlay` | None. Browser check passed 2026-12-10 |
| Multiplayer sync and split party | `sheet-sync`, `connection-hero`, `connect-with-hero`, `action-authority`, `split-party`, `session-status` | None. Browser check passed 2026-12-10, and the DM room select refusal passed the recheck the same day (`dm-room-select`) |
| Persistence, backups, restoration | `game-backups`, `server-robustness`, `api-health`, and the restart cases in the server tests above | None. Browser check passed 2026-12-10 |
| Full engine regression | Whole suite, including `campaign-play-through` (every shipped room); the security and performance suites and the assurance gate | Browser check of every room (the Halloween re-acceptance) |

## Phase 2: complete the shared UI architecture and design

The map is the main workspace; tools are grouped by category and shown only when they are needed.

- [x] The map is the primary workspace.
- [x] The DM and player interfaces share one consistent design.
- [x] Category panels expand and collapse.
- [x] Side panels can be resized.
- [x] Controls are context-sensitive.
- [x] Global search.
- [x] Keyboard shortcuts.
- [x] Drag-and-drop interactions.
- [x] Tooltips and beginner guidance.
- [x] Desktop, tablet and mobile layouts.
- [x] Consistent icons, buttons, typography and colours.
- [x] A start screen with the Diabolic VTT banner: one framed panel with large join buttons, on every screen size.
- [x] Colour themes: a campaign's own colours from `content/theme.json`.
- [x] The banner's colours (crimson, gold, silver-grey, charcoal) as the app's own default everywhere, not only on the join screen.
- [x] Interface settings and preferences.

### Phase 2 evidence

The shared design is written down in [ui-design-system.md](ui-design-system.md) (tokens, components, keys, search scope and
the audit of the screens); each item's criteria, status and browser results are in [ui-acceptance-plan.md](ui-acceptance-plan.md).
Automated: `ui-accessibility`, `shared-panel-behavior`, `global-search-scope`, `ui-settings`, `panel-resize`, `tab-keys`,
`tokens-tab`, `character-filter`, `map-tab-mode`, `combat-tab`, `lookup-index`, `ui-usability`. The start screen and colour
themes: [start-screen-and-themes.md](start-screen-and-themes.md), `join-banner`, `campaign-theme`.

Ticked on 2026-12-12 (second pass): the seven items whose criteria need no touch input, after the automated tests, a DM and two
players in a real browser doing the first-night tasks, and the same game in real 390 and 1024 pixel wide windows (results in
[ui-acceptance-plan.md](ui-acceptance-plan.md), Second pass). Still open: the map as primary workspace, tooltips and beginner
guidance, and the layouts (a real touch tablet and phone), the two consistency items (B3 type sizes, C5 hard-coded shades),
and the banner colours as the app's default. Ticking by the criteria that apply was approved by the owner on 2026-12-12.

Ticked on 2026-12-18: those last six, on the evidence in [shared-ui-acceptance-2026-12-17.md](shared-ui-acceptance-2026-12-17.md)
(the banner's colours in `:root`, one token set for both roles, an eight-step type scale with a 12px floor off the map, the
remaining fixed shades each named in `shared-ui-finish`, tooltips and beginner guidance tested; DM and player screens of three
palettes measured at 1440, 1024 and 390 or 360 pixels wide with touch emulation, the map keeping the biggest share each time)
and the Phase 12 browser smoke ([phase-12-test-results.md](phase-12-test-results.md#browser-and-mobile-compatibility): DM and
player pass at desktop 1366, tablet 820 and phone 390 sizes in two headless browsers). Touch on a real tablet and phone, and
browsers of other engines, were not checked; they stay open under Phase 12, "Browser and mobile compatibility testing".

## Phase 3: complete the DM UI

### Categories

| Category | Tools |
| --- | --- |
| Campaign | Storyline, progression, objectives, clock and campaign mechanics |
| Maps | Map selection, uploads, Map Builder, lighting and visibility |
| Characters | Players, groups, NPCs and monsters |
| Tokens | Token Builder, placement, visibility and management |
| Encounters | Encounter creation, scaling, quantities and rewards |
| Combat | Initiative, rounds, turns, attacks, conditions and movement |
| Dice | Rolls, ability checks, saving throws and player roll requests |
| Items | Equipment, loot, magic items and rewards |
| Inventory | Character inventories and item management |
| Journal | Campaign notes, clues and session records |
| Chat | Player communication and dice results |
| Settings | Game settings, backups, AI providers and configuration |

- [ ] Every DM category above is in place and works. The missing tools are in place: party loot and coins, experience, the goals list and session notes (`party-ledger`, `party-ledger-panel`; browser check passed 2026-12-17, DM and player, also at 390 and 360 px). In the 0.7.0 play check of 2026-12-17 the Campaign, Characters, Tokens, Encounters, Combat, Dice, Journal and Chat tools were used in one evening. Open: the Map Builder with its light tools, the Token Builder, Items and the backups in Settings were not part of that pass, and Settings has no AI providers yet (Phase 8).

### Operating modes

- [x] Play mode: run the campaign and interact with players.
- [x] Build mode: create maps, tokens, characters and encounters.
- [x] Combat mode: focus on initiative, combatants, actions and rounds.
- [x] Contextual controls when a token, door, light or environmental object is selected.
- [x] The encounter workspace updates automatically when the lair changes.

### Guided DM experience

A first-time DM can run the campaign without reaching for an outside rulebook.

- [x] A sequential, ready-to-run campaign walkthrough. Open: the guides were not followed from start to end in one pass. Closed 2026-12-18: see [dm-walkthrough-pass-2026-12-17.md](dm-walkthrough-pass-2026-12-17.md).
- [x] Room-specific narration and instructions. (`campaign-content`, `note-display`, `area-events-every-event`. Browser 2026-12-17: "this room at a glance" in two Halloween rooms, a Winter Wonderland event read aloud to both players.)
- [x] An encounter preparation checklist.
- [x] Monster placement and reveal guidance. (`fight-guide`. Browser 2026-12-17: a Halloween lair built from the Devil's Die, a Winter Wonderland map and a campaign made in the Creator: hidden monsters listed, and how to reveal or remove them.)
- [x] When to ask for dice rolls. (`campaign-content`, `area-events`, `roll-request`. Browser 2026-12-17: a room's list of checks with its triggers, and an event's check, each asked of a player and rolled.)
- [x] Automatic DC and difficulty calculations. (`note-display`, `area-events-every-event`. Browser 2026-12-17: easy, medium and hard DCs with damage dice for the locked level, and a trap's own DC and ability filled in.)
- [x] Guidance for starting combat.
- [x] Turn-by-turn 5E combat guidance.
- [x] Room-specific traps, puzzles and interactions. (`campaign-content`, `note-display`, `roll-request`. Browser 2026-12-17: a lair's toll, tripwires and chest, the chest's save asked of a player and rolled.)
- [x] Victory conditions and rewards. Open: the steps after a fight give the reward and what to write down, but no step says what counts as winning a fight that does not end with every monster down. Closed 2026-12-18: see [dm-walkthrough-pass-2026-12-17.md](dm-walkthrough-pass-2026-12-17.md).
- [x] Post-combat and departure instructions.
- [x] Repeat-visit guidance. (`repeat-visit-count`. Browser 2026-12-17: a lair entered twice: "repeat visit" at its door and in the room's checks.)
- [x] Campaign-specific mechanics shown only when enabled. (`campaign-features`, `fight-guide`. Browser 2026-12-17: a campaign made in the Creator with six of the seven switches off shows no word of them to the DM or a player.)

## Phase 4: complete the Player UI

Simple enough for an elementary-school player to use alone.

### Categories

| Category | Tools |
| --- | --- |
| My hero | Character information, health and abilities |
| Map | Current location, movement and visible interactions |
| Combat | Turn order, attacks, actions and movement |
| Dice | Simple rolls and checks the DM asks for |
| Inventory | Equipment, items and consumables |
| Spells | Available spells and spell slots |
| Campaign | Revealed objectives and progression |
| Journal | Discovered clues and locations |
| Chat | Communication and roll results |
| Settings | Interface preferences |

- [x] Every player category above is in place and works. (Browser 2026-12-17: each used by a player at 390 or 360 px, in two campaigns. Tests: `player-campaign`, `player-movement`, `turn-guide`, `roll-request`, `party-ledger-panel`, `hero-spells`, `player-journal`, `ui-settings`.)

### Guided player experience

- [x] A beginner-friendly character creation wizard. (`hero-spells`, `character-builder-client`. Browser 2026-12-17: the three quick questions on a phone, for a fighter, a wizard and a cleric.)
- [x] An advanced character creation option. (`character-builder-e2e`, `character-builder-client`. Browser 2026-12-17: a Hill Dwarf cleric made in the guided builder at 360 px.)
- [x] Automatic race, class and subclass bonuses. (`derive-sheet`, `races-2014`, `subclasses-2014`. Browser 2026-12-17: the same cleric's abilities, hit points and armor.)
- [x] Automatic multiclass validation and progression. (`multiclass-2014`, `hero-multiclass`, `multiclass-builder-followups`. Browser 2026-12-17: a second class asked for its ability score, and level, hit points and features followed.)
- [x] Letter or custom-image tokens. (`tokens-tab`, `player-payload`. Browser 2026-12-17: letter tokens, and a picture made into a round token on a phone, seen by the DM.)
- [x] Large, clearly labelled action buttons. (`phone-layout`, `ui-usability`. Browser 2026-12-17: the buttons of My hero are 44 px high at 360 px.)
- [x] A simplified character sheet. (`hero-switch-and-cues`, `ui-usability`. Browser 2026-12-17: My hero was enough to play the whole evening.)
- [x] Automatic dice modifiers. (`play-derived-numbers`, `roll-request`. Browser 2026-12-17: attacks, checks, saves and spells.)
- [x] Contextual attack and interaction buttons. (`player-doors`, `hero-spells`, `turn-guide`. Browser 2026-12-17: a hero's own attacks and spells; a door opens only for a hero beside it.)
- [x] Notifications for rolls the DM asks for.
- [x] Automatic advantage and disadvantage. (`token-conditions`, `conditions-2014`. Browser 2026-12-17: a poisoned hero's attack and check rolled with disadvantage, the reason in the chat, and normal again afterwards.)
- [x] Clear turn notifications. (`hero-switch-and-cues`, `turn-guide`. Browser 2026-12-17: the turn banner in three fights.)
- [x] Action, bonus action, reaction and movement indicators.
- [x] Health and condition indicators. (`hero-switch-and-cues`, `token-conditions`. Browser 2026-12-17: the health bar, the red banner at 0, and the condition on the token.)
- [x] Guided combat instructions.
- [x] The map and encounter update without a refresh. (`sheet-sync`, `stored-groups-and-player-initiative`, `split-party`. Browser 2026-12-17: two players and the DM through three fights, room changes and a server restart.)
- [x] Only discovered and authorized campaign information is shown. (`player-payload`, `game-state-api`, `area-events`, `party-ledger`. Browser 2026-12-17: everything two players were sent was searched for hidden loot, notes, untold goals, hidden monsters and DM text; none found.)

## Phase 5: complete the Halloween map integration

- [x] Visually validate all 21 maps against their original artwork.
- [x] Verify grid alignment and calibration.
- [x] Verify walls, doors, windows and accessible passages.
- [x] Verify environmental lighting and darkness.
- [x] Verify secret, locked and darkness-only doors.
- [x] Verify sealed exits and encounter-dependent unlocking.
- [x] Verify terrain, obstacles and environmental hazards.
- [x] Verify hero arrival locations.
- [x] Verify individual hero visibility and exploration.
- [x] Verify room-specific environmental interactions.
- [x] Complete the Fifth Toll visual transition.
- [x] Complete Umbraeth's final battlefield integration.
- [x] Approve all 21 map configurations.

Historical acceptance: all 21 original Halloween map configurations passed automated and multiplayer browser verification on 2026-12-10 (recorded in `50e4f64` on `dev/vtt-halloween-integration`, merged to main in `83f2886`). All 21 maps were then redrawn and set up again on 2026-12-10 and 2026-12-11. The automated room-setup tests pass, but the revised configurations await multiplayer browser revalidation, so the map-dependent items above are open again; each is ticked again when its recheck passes. The original acceptance record is preserved. (Owner approved recommendation, 2026-12-11.) The recheck on the redrawn maps ran on 2026-12-11 and is recorded in [halloween-expanded-acceptance-results.md](halloween-expanded-acceptance-results.md); the items are ticked again one by one as their recheck passed.

### Phase 5 automated evidence

The regression suite passes with no failures. The browser check with a DM and two players on the shipped campaign is recorded in [halloween-acceptance-results.md](halloween-acceptance-results.md), with the steps in [halloween-test-plan.md](halloween-test-plan.md). It was run on the earlier maps (merged in `83f2886`); "Browser check passed 2026-12-10" below refers to that run; the recheck of the redrawn maps on 2026-12-11 is in [halloween-expanded-acceptance-results.md](halloween-expanded-acceptance-results.md).

| Item | Automated evidence | Still open |
| --- | --- | --- |
| Maps against their artwork | `halloween-maps` (all 21 rooms against their lair notes), `shipped-room-setups` | None. Browser recheck passed 2026-12-11 on the redrawn maps |
| Grid and calibration | `halloween-maps` (grid), `map-grid`, `arrival-rows` | None. Browser recheck passed 2026-12-11 on the redrawn maps |
| Walls, doors, windows, passages | `halloween-maps` (doors, walks), `campaign-play-through` | Three rooms had wall gaps, fixed on the campaign branch. None. Browser recheck passed 2026-12-11 on the redrawn maps |
| Lighting and darkness | `halloween-maps` (light), `room-light-state-play`, `darkness-doors-play` | None. Browser recheck passed 2026-12-11 on the redrawn maps |
| Secret, locked and darkness-only doors | `halloween-maps` (door kinds), `darkness-doors-play`, `door-kinds`, `player-doors` | None. Browser recheck passed 2026-12-11 on the redrawn maps |
| Sealed exits | `lair-sealed-exits`, `lair-exit-seal-play`, `campaign-play-through` | None. Browser recheck passed 2026-12-11 on the redrawn maps |
| Terrain, obstacles, hazards | `halloween-maps` (terrain), `terrain-cost`, `hazard-prompt` | None. Browser recheck passed 2026-12-11 on the redrawn maps; the Zombie Graveyard's pit edge no longer reaches the stair column (fixed in `dff8198`, walked again 2026-12-12) |
| Hero arrival | `halloween-maps` (arrival), `arrival-rows`, `campaign-play-through` | None. Browser recheck passed 2026-12-11 on the redrawn maps |
| Each hero's view and exploration | `sight-broadcast`, `exploration-persist`, `split-party` | None. Browser recheck passed 2026-12-11 on the redrawn maps |
| Room interactions | `campaign-content` (room checks), `room-light-controls` | None. Browser recheck passed 2026-12-11 on the redrawn maps |
| The Fifth Toll | `halloween-finale`, `campaign-ledger`, `campaign-ledger-panel` | None. Browser check passed 2026-12-10 |
| Umbraeth's battlefield | `halloween-villain`, `halloween-finale` | None. Browser recheck passed 2026-12-11 on the redrawn maps |
| All 21 configurations approved | The items above | None. The earlier configurations were approved 2026-12-10; the redrawn ones passed every recheck on 2026-12-11 |

## Phase 6: complete the Halloween campaign integration and guided walkthrough

- [x] Validate the Devil's Die mechanics.
- [x] Validate the Trick-or-Treat mechanics.
- [x] Validate candy inventory, consumption and buffs.
- [x] Validate dynamic monster scaling.
- [x] Validate encounter generation and merged groups.
- [x] Validate repeat lair visits.
- [x] Complete Essence collection, inventory and consumption.
- [x] Validate Essence powers and expiration.
- [x] Validate campaign clock and progression enforcement.
- [x] Validate NPC assistance and trust.
- [x] Validate death and revival.
- [x] Complete Umbraeth's summoning requirements.
- [x] Complete Umbraeth's combat and Essence powers.
- [x] Validate campaign endings and failure conditions.
- [x] Validate campaign reset.
- [x] Complete an end-to-end campaign playtest.
- [x] Resolve campaign integration and balance defects.

### Phase 6 automated evidence

The regression suite passes with no failures. The browser check is recorded in [halloween-acceptance-results.md](halloween-acceptance-results.md) (merged to main in `83f2886`); the ticks above are for the campaign mechanics accepted there. Mechanics added to the campaign since then are now on main too (merged in `0c69318`): the candy and Essence card reveal, the dawn countdown after the Fifth Toll with its dawn ending, and the DM's lair counterplay checklist (`card-reveal`, `halloween-game-concepts`, `lair-counterplay`, `campaign-ledger`). Their browser check passed on 2026-12-12 in the go-live recheck on `f591e96` (card reveal, the twelve dawn steps to the dawn ending, and a 13th step refused), recorded in [release-readiness-v0.5.0.md](release-readiness-v0.5.0.md). Where the campaign leaves a ruling to the DM (applying a Treat or Trick, an NPC's aid, the villain's powers in the fight), the tabletop keeps the record and the DM rules, as decided there.

| Item | Automated evidence | Still open |
| --- | --- | --- |
| Devil's Die | `expedition-*`, `lair-groups`, `campaign-play-through` | None. Browser check passed 2026-12-10 |
| Trick-or-Treat | `campaign-ledger` (the campaign's candy table), `halloween-finale` | None. Browser check passed 2026-12-10 |
| Candy inventory, consumption, buffs | `campaign-ledger`, `campaign-ledger-panel`, `halloween-finale` | The DM applies the bonuses and penalties; the tabletop keeps the totals. Browser check passed 2026-12-10 |
| Monster scaling | `scaling`, `campaign-play-through` | None. Browser check passed 2026-12-10 |
| Encounters and merged groups | `lair-groups`, `campaign-play-through` | None. Browser check passed 2026-12-10 |
| Repeat visits | `repeat-visits`, `lair-twists` | None. Browser check passed 2026-12-10 |
| Essence collection, inventory, consumption | `campaign-ledger`, `halloween-finale` | None. Browser check passed 2026-12-10 |
| Essence powers and their end | `campaign-ledger`, `halloween-finale` | None. Browser check passed 2026-12-10 |
| Clock and progression | `campaign-ledger`, `halloween-finale`, `expedition-*` | None. Browser check passed 2026-12-10 |
| NPC aid and trust | `halloween-finale` (trust frozen at the summoning) | The aid itself stays with the DM and the trust note. Browser check passed 2026-12-10 |
| Death and revival | `campaign-ledger`, `halloween-finale` | None. Browser check passed 2026-12-10 |
| Summoning requirements | `campaign-ledger`, `halloween-finale` | None. Browser check passed 2026-12-10 |
| Umbraeth's combat and powers | `campaign-ledger-panel`, `halloween-villain` | The DM runs the powers from the card. Browser check passed 2026-12-10 |
| Endings and failure | `campaign-ledger`, `halloween-finale` | None. Browser check passed 2026-12-10 |
| Campaign reset | `halloween-finale`, `note-display` | None. Browser check passed 2026-12-10 |
| End-to-end playtest | `campaign-play-through` (every room), `halloween-finale` (a full night) | The browser night moved the clock on instead of playing all ten rounds |
| Integration and balance defects | Whole suite | None found open |

## Phase 7: finalize API development and integration

- [x] Audit all implemented API endpoints and gameplay actions. Evidence: [api-acceptance-2026-12-18.md](api-acceptance-2026-12-18.md).
- [x] Finalize API versioning.
- [x] Standardize request and response schemas.
- [x] Standardize validation and error responses.
- [x] Complete authentication and authorization for untrusted deployments: protected mode (`AUTH_MODE=protected`) with DM and player sessions (expiry, revocation, reconnect), DM-made join codes, hero ownership, every HTTP route and the event stream checked on the server, and sign-in limits; trusted-table mode stays the default. See [the security model](security-model.md).
- [x] Validate DM and player data isolation. (`player-payload`, `game-state-api`, `authorization-matrix`, `session-security`. Browser 2026-12-17: live events and `GET /api/v1/game/state` searched in three campaigns; a signed-in player refused the DM's reads and another player's hero.)
- [x] Validate real-time event synchronization. (`sheet-sync`, `sse-authorization`, `sight-broadcast`. Browser 2026-12-17: a DM and two players, with reloads in a fight and reconnecting after a restart.)
- [x] Complete API coverage for all engine capabilities.
- [x] Complete campaign management APIs: list, create, rename, duplicate and delete campaigns, and start, resume, rename, duplicate and delete saved games, for the DM only, with the controls on the DM dashboard ([Managing the library](dm-dashboard.md#managing-the-library); `library-manage`, `game-instances`, `upgrade-compatibility`; browser pass as DM on a desktop and at 390 and 360 px).
- [x] Complete campaign import and export APIs.
- [x] Create OpenAPI specifications. (`openapi`, `api-doc`. Browser 2026-12-17: `/api/docs` draws the 3.1 description.)
- [x] Complete API integration and security testing.
- [x] Finalize the API documentation.
- [x] Every DM control is connected to server-authoritative functionality.
- [x] Every player control is connected to server-authoritative functionality.
- [x] Real-time synchronization is verified. (As "Validate real-time event synchronization" above.)
- [x] Contextual dice requests and responses are verified. (`roll-request`, `area-events`. Browser 2026-12-17: a check from an event and a save from a room's trap: the asked player alone rolls, the result goes back to the DM.)
- [x] Role-specific data isolation is verified. (As "Validate DM and player data isolation" above.)
- [x] Campaign feature switches are verified. (`campaign-creator`, `campaign-features`. Browser 2026-12-17: six switches off: hidden on the screens, and each refused with 409 `FEATURE_OFF`.)
- [x] Unused or duplicate controls are removed.
- [x] UI regression and usability testing is complete.

Already on main, still to be audited and checked before their items are ticked: every `/api/<path>` route also under `/api/v1/<path>`, JSON refusals with a code and a sentence, and [api.md](api.md), which documents every route and is checked by the tests (`openapi`, `api-doc`, `api-v1-alias`, `action-errors`).

## Phase 8: integrate the DM local AI assistant

The DM and player assistants share one local AI layer with two permission scopes, enforced on the server.

That layer runs on the optional `ollama` service, which is pinned to one tested release by tag and digest; the [local AI walkthrough](local-ai-walkthrough.md#server-version) explains how to bump and roll it back.

A context-aware assistant for the DM, not just a chatbot or rules search. It must be campaign-independent: it understands whichever campaign, rulebooks and game state are loaded, with no campaign-specific changes to the assistant. It has read access to everything the DM is allowed to see and changes the game only through the documented VTT APIs, with the DM's approval. The DM stays the final authority.

### VTT awareness

- [ ] Understands every VTT feature and control, and guides the DM in using them.
- [ ] Understands the current map, tokens and environmental setup.
- [ ] Reads character sheets, abilities, inventory and conditions.
- [ ] Understands active encounters, initiative and combat rounds.
- [ ] Understands party make-up, levels and split groups.
- [ ] Reads the game state and session history.
- [ ] Finds setup problems and recommends fixes.

### Campaign awareness

- [ ] Loads the active campaign's content automatically.
- [ ] Understands the storyline, objectives and progression.
- [ ] Understands every lair, encounter, NPC and monster.
- [ ] Understands campaign-specific rules and mechanics.
- [ ] Reads current campaign progression.
- [ ] Tracks discovered and undiscovered information.
- [ ] Recommends encounters and narrative decisions.
- [ ] Writes context-aware narration and NPC dialogue.
- [ ] Helps with unexpected player decisions.
- [ ] Guides the DM through the campaign from start to finish.
- [ ] Adapts automatically when a different campaign is loaded.

### Rulebook integration

Rulebooks the DM owns are attached locally. They are never committed to this repository.

- [ ] Supports locally attached rulebook PDFs.
- [ ] Indexes attached rulebooks automatically.
- [ ] Answers with retrieval from the attached material (RAG).
- [ ] Searches across all attached rulebooks.
- [ ] Can reference the Player's Handbook, Dungeon Master's Guide and Monster Manual when attached.
- [ ] Supports further rulebooks and supplements.
- [ ] Cites the rulebook title and page.
- [ ] Tells official rules, campaign rules and DM house rules apart.
- [ ] Says clearly when the attached material does not support an answer.
- [ ] Copyrighted rulebooks stay local and out of the public repository.

### Live gameplay help

- [ ] Recommends ability checks, saving throws and DCs.
- [ ] Explains combat rules and available actions.
- [ ] Recommends monster tactics from their abilities and the surroundings.
- [ ] Helps with spellcasting and spell effects.
- [ ] Calculates damage, modifiers and conditions.
- [ ] Identifies character abilities that apply.
- [ ] Helps balance encounters.
- [ ] Recommends loot, experience and rewards.
- [ ] Helps with traps, puzzles and environmental interactions.
- [ ] Explains what the DM should do next from the current game state.

### Controlling the VTT

- [ ] Uses the documented VTT APIs.
- [ ] Reads the current game state through read-only tools.
- [ ] Accepts natural-language requests to control the VTT.
- [ ] Creates and places encounters.
- [ ] Creates NPCs and monsters.
- [ ] Asks players for dice rolls.
- [ ] Manages initiative and combat.
- [ ] Applies approved damage, healing and conditions.
- [ ] Adjusts lighting and environmental interactions.
- [ ] Opens, closes, locks and unlocks doors.
- [ ] Manages campaign progression.
- [ ] Previews each proposed change before it runs.
- [ ] Needs the DM's confirmation before changing the game state.
- [ ] Records every action it carries out in an audit log.

### Assistant panel

- [ ] A dedicated collapsible assistant panel, available from every DM workspace.
- [ ] Receives the current workspace context automatically.
- [ ] Keeps conversations for the session.
- [ ] Streams its replies.
- [ ] Shows rulebook and campaign citations.
- [ ] Offers suggested questions for the current context.
- [ ] Gives recommendations the DM can act on.
- [ ] Lets the DM approve or reject each proposed action.
- [ ] Local model choice and configuration.
- [ ] Works without internet when the local model and documents are present.
- [ ] DM-only information is never reachable by players.

### Example requests

| DM asks | The assistant |
| --- | --- |
| What should I do next? | Weighs campaign progression and the game state. |
| What can this monster do? | Reads its profile, current level and unlocked abilities. |
| What can this hero see? | Reads that hero's actual visibility. |
| How does grappling work? | Cites the attached rulebook and page. |
| What happens if this hero dies? | Explains the 5E and campaign rules that apply. |
| Create an encounter for this group. | Weighs the party and proposes an encounter. |
| Put out every candle in this room. | Proposes the matching VTT API action. |
| Help me run Umbraeth's encounter. | Guides the DM through the active campaign's final fight. |
| How do I make a secret door? | Explains the Map Builder controls. |
| Summarize tonight's session. | Summarizes the recorded game events and notes. |

## Phase 9: integrate the player local AI assistant

A personal rules and character assistant. It knows only the rulebooks the DM has authorized for players and the player's own character. It uses the same local AI layer as the DM assistant, under a much narrower permission scope. The server enforces that scope; prompts and hidden controls are not relied on.

### Rulebooks

- [ ] Uses the locally attached rulebooks authorized for players.
- [ ] Answers with retrieval from that material (RAG).
- [ ] Explains 5E rules in beginner-friendly language.
- [ ] Cites the rulebook title and page.
- [ ] Explains combat, actions and saving throws.
- [ ] Explains spells, abilities, equipment and conditions.
- [ ] Tells official rules apart from DM rulings.

### Knowing the player's character

- [ ] Reads the player's selected character automatically.
- [ ] Understands race, class, subclass and background.
- [ ] Understands level and multiclass progression.
- [ ] Understands ability scores, modifiers and proficiencies.
- [ ] Understands spells, spell slots and available abilities.
- [ ] Understands equipment, inventory and magic items.
- [ ] Understands hit points, temporary hit points and conditions.
- [ ] Understands movement, actions, bonus actions and reactions.
- [ ] Understands remaining resources.
- [ ] Updates its context when the character changes.

### Help in play

- [ ] Explains what the character can do on their turn.
- [ ] Recommends actions from the character's capabilities.
- [ ] Explains how to use the character's abilities.
- [ ] Explains which dice to roll and the modifiers.
- [ ] Helps choose spells and equipment.
- [ ] Helps with character creation and levelling.
- [ ] Explains multiclass requirements.
- [ ] Helps players understand their character sheet.
- [ ] Offers beginner and advanced explanations.

### Character builder

The Player's Handbook, attached locally, is the main reference for creation and progression. The assistant recommends and explains. The VTT rules engine validates every choice and calculates every statistic. The assistant never invents options that the rules do not support and never bypasses validation.

| Mode | What happens |
| --- | --- |
| Manual | The player builds the character alone. |
| Guided | The assistant explains each choice as the player makes it. |
| Assisted | The player describes the character they want and the assistant recommends a full build. |

- [ ] Guides players through character creation step by step.
- [ ] Explains races and racial traits.
- [ ] Recommends classes for the player's preferred play style.
- [ ] Explains subclass options and requirements.
- [ ] Helps assign ability scores.
- [ ] Explains backgrounds, proficiencies and languages.
- [ ] Recommends starting equipment and weapons.
- [ ] Helps choose spells and cantrips.
- [ ] Explains alignment, personality traits, ideals, bonds and flaws.
- [ ] Helps write a backstory.
- [ ] Checks choices against the Player's Handbook.
- [ ] Calculates statistics with the VTT rules engine.
- [ ] Helps level up from 1 to 20.
- [ ] Explains eligible feats and ability score improvements.
- [ ] Helps with multiclassing and checks its prerequisites.
- [ ] Finds invalid or incomplete builds.
- [ ] Gives Player's Handbook page references.
- [ ] Previews recommended changes before they are applied.
- [ ] Fills in the character builder with the choices the player approves.
- [ ] Needs DM approval for any exception to the rules.
- [ ] Manual, guided and assisted modes all work.

### Assistant panel

- [ ] A dedicated collapsible panel, available from every player workspace.
- [ ] Suggested questions for the current context.
- [ ] Conversation history that persists.
- [ ] Streamed replies.
- [ ] Rulebook citations.
- [ ] Beginner-friendly explanations.
- [ ] Local models, working offline.
- [ ] Read-only access to the character outside the character builder.
- [ ] Changes only the player's own character, only through the validated character builder API, and only after the player approves them. No other change to the game state.

### What each assistant can reach

| Information | DM assistant | Player assistant |
| --- | --- | --- |
| Attached rulebooks | Yes | Authorized books only |
| Own character sheet | Yes | Yes |
| Other character sheets | Yes | No |
| Own inventory and abilities | Yes | Yes |
| Other players' inventories | Yes | No |
| Campaign storyline | Yes | No |
| Campaign secrets | Yes | No |
| Monster encounter profiles | Yes | No |
| Hidden NPC information | Yes | No |
| Hidden map setups | Yes | No |
| Undiscovered areas | Yes | No |
| Complete game state | Yes | No |
| VTT administrative controls | Yes | No |
| Changes to the game state | With DM approval | Own character, through the builder, with the player's approval |

- [ ] Every row of this table is enforced on the server and covered by tests.

### Example questions

| Player asks | The assistant |
| --- | --- |
| What can I do on my turn? | Explains the character's available actions. |
| What spells can I cast? | Reviews known spells and slots left. |
| How much damage can I do? | Works out the weapon or spell damage. |
| What does my class ability do? | Explains it with a rulebook reference. |
| Can I multiclass into a paladin? | Checks the prerequisites. |
| What should I pick when I level up? | Explains the eligible options. |
| How does a death saving throw work? | Explains the rule. |
| Can I use my bonus action? | Reviews the character's abilities and resources. |

## Phase 10: complete the Campaign Creator

Done means built, covered by `app/tests/campaign-creator.test.js` or `content-packs.test.js`, and walked through in a browser (wizard, a map uploaded, a monster made with a token, two hidden copies placed, Save to library, a game started from it, the campaign exported and imported again). The Creator is described in [campaign-creator.md](campaign-creator.md).

- [x] Remove remaining Halloween-specific dependencies from the core engine. A test fails when an engine file names a shipped campaign, and a campaign built through the Creator plays.
- [x] Complete campaign manifest integration. Settings, features, theme, vision at the start and extra notes are read and written through `campaign.json`.
- [x] Enforce campaign feature switches on the server: essence, candy, the campaign clock, the final progression, the Devil's Die and expedition rolls, lair groups, and doors players open (409 `FEATURE_OFF`, tested, with Halloween unchanged). The lighting, fog and scaling switches change nothing and are no longer offered.
- [x] Build the campaign creation wizard.
- [x] Add campaign-specific asset management: map, token and handout pictures, with size and type limits.
- [x] Add custom monster and NPC creation, with the creature profile their attack buttons roll from.
- [x] Add custom encounter creation: a group of a made creature placed hidden on a map, kept as the campaign's starting tokens.
- [x] Make campaign rules and mechanics configurable. Done: seven feature switches, house rules as text, and an editor for items, magic items, weapons, armor, spells, feats and abilities. Open: races, classes and backgrounds have no form, and no other mechanic can be changed from a campaign (no scripting, by design). Closed 2026-12-18: see [creator-acceptance-2026-12-18.md](creator-acceptance-2026-12-18.md).
- [x] Make objectives and progression configurable. Done: the Goals tab writes goals by chapter, and the DM marks them in the Events panel. The players' screens list the goals the DM has shown. Open, because it needs a new engine concept: goals that open or resolve by themselves. Closed 2026-12-18: see [creator-acceptance-2026-12-18.md](creator-acceptance-2026-12-18.md).
- [x] Add event triggers, conditions and effects, as far as the area-events format goes: trigger, read-aloud, play text, checks, reward.
- [x] Integrate the Map Builder into the Campaign Creator: the Maps tab uploads a map and opens it in the Map Builder; the setup is saved with the campaign.
- [x] Complete campaign package validation (`validatePack`, shown in Check and run on every import).
- [x] Complete campaign package import and export: a ZIP made and read by our own code, hostile archives refused. Open: ZIP64 (over 4 GB) is not supported.
- [x] Verify independent campaign saves and configurations: each game keeps its own saves and pinned copy, and a game of one campaign cannot read another's content (`content-packs.test.js`).
- [x] Create a generic starter campaign (`VTT Engine/Starter Campaign/`).
- [x] Verify that a custom campaign needs no core engine changes: a campaign made and played through the routes, in the tests.

### Campaign library and game instances (DM dashboard)

Campaign templates are kept apart from game instances ([DM dashboard](dm-dashboard.md)). Merged to main in `319a248`, with server tests (`game-instances`, `dm-dashboard-client`); the first six items below are implemented, the seventh in protected mode only, and the last is future work. Each is ticked after its browser check with a DM and players.

- [x] Start: a new game of any library campaign (mounted, prebuilt, custom; nothing hard-coded) with its own id, join code, DM key, fresh state from content/game-start.json, autosave and a pinned copy of the campaign.
- [x] Join: resume a saved game from the list, its id or its join code; DM authority needed, never only the join code.
- [x] Create: a draft custom campaign built in the tabletop's own builders (map upload, Map Builder, monster and NPC sheets, encounter tokens, items) and published with Save to library.
- [x] Template versions: templateVersion and schemaVersion in campaign.json; a template saved later never changes a started game.
- [x] Migration: the existing single game opens as the root game `main` with nothing moved, and the previous image still opens it after rollback.
- [x] Campaign colour themes (campaign.json "theme" or content/theme.json) shown per game; the dashboard keeps the default palette.
- [x] Real DM sessions (HTTP-only cookie) in place of a DM key kept in the browser: in protected mode the DM's signed-in session is the DM of every game ([security model](security-model.md)); trusted-table mode still keeps each game's DM key in the browser.
- [ ] More than one game running at once in one deployment (future; today: one deployment per table that plays at the same hour). Decided: after 1.0; one deployment per table until then.

## Phase 11: full system integration

- [ ] Every phase works together end to end: engine, UI, campaign, API, both assistants and the Campaign Creator. Done for everything except the Phase 8 and 9 assistants, which are not built yet: an end-to-end scenario on both campaigns (`integration-end-to-end.test.js`); see [integration-acceptance-2026-12-18.md](integration-acceptance-2026-12-18.md). Stays open until the assistants are in it.
- [x] Live multiplayer testing is complete. (A DM and four players at once on real pages, both campaigns, 0 desyncs: [integration-acceptance-2026-12-18.md](integration-acceptance-2026-12-18.md#2-live-multiplayer).)
- [x] Upgrades and backward compatibility are validated. (Every earlier save fixture, a new 0.7.0 fixture (`upgrade-0.7.0.test.js`) and a rollback to 0.7.0 with nothing lost: [integration-acceptance-2026-12-18.md](integration-acceptance-2026-12-18.md#3-upgrades-and-backward-compatibility).)

## Phase 12: regression, performance and security testing

Targets, test suites and the first measured baselines are in the [system acceptance plan](system-acceptance-plan.md); its findings are open until fixed or accepted.

- [x] All automated regression tests run. Continuous integration (`.github/workflows/ci.yml`) runs the Node suite on Node 22, 24 and 26, the publication tool tests, the security and performance suites, the assurance gate, the Halloween campaign integrity checks and a container startup smoke test on every pull request (all required), and an endurance run every night, and `.github/workflows/release.yml` verifies a release tag; see [CONTRIBUTING.md](../CONTRIBUTING.md#continuous-integration).
- [x] All test failures are resolved.
- [x] Performance and stability testing is complete.
- [ ] Browser and mobile compatibility testing is complete.
- [x] Offline and remote connectivity testing is complete.
- [ ] Security testing covers roles, data isolation and both assistants' permission scopes.

## Phase 13: documentation and deployment validation

- [x] Docker deployment testing is complete. 2026-12-18: the 1.0.0 candidate image built on the deployment machine and ran on a spare port beside the live game: healthy, `/api/version` reported the build and API v1, and the library listed all three campaigns; the test container, image and checkout were then removed.
- [x] Architecture and developer documentation are updated. (2026-12-18: [architecture](architecture.md), [engine modules](engine-modules.md), [map configuration](map-configuration.md); every file path and module name they give exists.)
- [x] The DM and player guides are final. (2026-12-18: [getting started](getting-started.md), [DM dashboard](dm-dashboard.md), [the DM's modes and map cards](dm-ui-modes.md), the Map Builder guides and the [tabletop reference](tabletop-reference.md), checked against the page's control names.)
- [x] The campaign authoring documentation is final. (2026-12-18: [campaign authoring](campaign-authoring.md#content-field-reference) lists every content field the engine reads, with examples run through the engine; [Campaign Creator](campaign-creator.md); [map configuration](map-configuration.md).)
- [x] The README and this roadmap are updated. (2026-12-18, with the [changelog](../CHANGELOG.md)'s Unreleased section.)

## Phase 14: release Diabolic VTT v1.0.0

Previews before 1.0.0 are numbered 0.Y.Z and released as [versioning.md](versioning.md) and the release steps in [CONTRIBUTING.md](../CONTRIBUTING.md#releases) describe; the latest preview is 0.7.0, which adds the Campaign Creator and runs every campaign in one container. Each preview's release checklist, with the evidence for each item and what waits for the owner, is kept: [release-readiness-v0.7.0.md](release-readiness-v0.7.0.md), [release-readiness-v0.6.0.md](release-readiness-v0.6.0.md) and [release-readiness-v0.5.0.md](release-readiness-v0.5.0.md). Each release is listed in [CHANGELOG.md](../CHANGELOG.md).

- [x] Publish stable API v1. Done 2026-12-18: see [CHANGELOG.md](../CHANGELOG.md#100---2026-12-18).
- [x] Publish Diabolic VTT v1.0.0. Done 2026-12-18: see [CHANGELOG.md](../CHANGELOG.md#100---2026-12-18).
- [ ] Publish the Halloween Haunted Mansion as the validated showcase campaign.

## Phase 15: Winter Wonderland

Phase 15 has two parts. 15A, campaign data, started on 2026-12-12; every item listed below is done (2026-12-18). 15B, playable VTT integration, was planned to follow Phase 14 and was delivered early, as a playable preview ahead of 1.0 (owner approved recommendation, 2026-12-16). Neither closes Phase 14: the preview does not make the application 1.0.

### 15A: campaign design and data

- [x] Magic rules, area events (128 of 128), [campaign lore](../campaigns/winter-wonderland/Storyline/Campaign%20Lore%20-%20Canon%20Reference.md) and adventure running procedures established in the vault.
- [x] Monsters: all 22 creature profiles checked and their 720 Challenge Rating variants calculated; campaign-wide attrition and tactical validation still open, and creature statistics are not frozen. Closed 2026-12-18: see [winter-monster-validation-2026-12-18.md](winter-monster-validation-2026-12-18.md).
- [x] Remaining creature tokens and runtime-sized copies of the concept art. Done: every creature has a token, and the creature cards have runtime-sized copies. A neutral Corrupted Elf token is drawn, and since creatures with forms are known by their identity (2026-12-18) the DM places it in the tabletop.
- [x] Campaign manifest and theme: `campaign.json` and `content/theme.json` are in the pack, merged with the first battle map (the Sanctum of the First Star).

### 15B: playable VTT integration (delivered early, as a preview)

- [x] Winter Wonderland: A Not So Silent Night plays in the tabletop from a new game to an ending: 31 maps (29 battle maps with room setups, two navigation overviews), 128 area events, 23 creature profiles, creatures with forms, the Library and the players' Guide, with the application changes they needed. Evidence: [release-readiness-v0.6.0.md](release-readiness-v0.6.0.md#11-winter-wonderland-pass).
- [x] Rebuild the pack with the Campaign Creator once Phase 10 completes it (the preview was made with the Map Builder and the pack's own `content/` files).

The vault starts at [`00 Campaign Home`](../campaigns/winter-wonderland/00%20Campaign%20Home.md). A host starts Diabolic VTT with `docker compose up -d --build`, opens port 30000 and picks Winter Wonderland under Start ([getting started](getting-started.md#step-4-start-diabolic-vtt)).

## Phase 16: terrain elevation (2.5D)

Approved by the owner on 2026-12-17 as an addition to the frozen engine scope. Maps keep their flat, top-down pictures; the engine learns height. Each position gains a third value, elevation in feet above or below the map's ground. A map with no elevation set behaves exactly as it does today, and saved games and campaign packs load unchanged.

The engine is built first, in the stages below, each on its own branch and merged with the full regression suite. The two campaigns get elevation afterwards, on campaign branches of their own.

### 16A: elevation areas in the Map Builder

- [x] The terrain area tool takes an optional elevation in feet, positive or negative (a ledge, a balcony, a pit), saved with the map and checked on the server.
- [x] Stairs and ramps: an area whose height runs from one edge to another, so tokens change level without climbing.
- [x] The DM sees each area's height on the map; players see the height of the ground they stand on.
- [x] Old maps, saves and packs load without change (no elevation means 0 ft everywhere).

### 16B: token elevation and movement

- [x] Every token has an elevation: the ground under it, or a height the DM or its player sets while flying.
- [x] Moving onto higher or lower ground follows the area: walking on stairs and ramps, climbing a sheer edge at the climbing cost, dropping off an edge.
- [x] Falling asks for the damage by the distance fallen, with the DM's approval.
- [x] Token cards and the map show a token's height when it is not on the ground.

### 16C: the 3D ruler

- [x] The ruler shows horizontal distance, height difference and the 3D distance between two points or tokens.
- [x] Reach and range checks use the 3D distance, with the game's grid distance rule for the flat part.

### 16D: vision, cover and walls with height

- [x] Walls can have an optional height; a creature above a wall's top sees and is seen over it.
- [x] Line of sight and light take elevation into account: a ledge hides what is below its edge, and a token on it sees over low walls.
- [x] Cover between an attacker and a target accounts for height.

### 16E: flying, climbing, falling and spells

- [x] Flying speed and hovering; a flying token that loses its speed falls.
- [x] Climbing speed removes the extra climbing cost.
- [x] Spell ranges and areas of effect (spheres, cones, cylinders, lines) measure in three dimensions.

### 16F: several levels on one map

- [x] Overlapping walkable surfaces such as a bridge over a path or a balcony above a hall, each token on one of them.
- [x] Vision and movement keep the levels apart where they do not connect.

### 16G: campaigns (after the engine)

- [x] Halloween: elevation on the rooms that have stairs, balconies and raised platforms, with a play-through test.
- [x] Winter Wonderland: the Sanctum of the First Star balcony, raised platforms, staircases, underground passages and palace terrain, with a play-through test.
- [x] The Campaign Creator and the Map Builder walkthrough explain elevation to a new DM.

## After 1.0

Built after the release of 1.0.0. The suites cover every line here. A table has not played all of it yet, which is why the larger parts are off until switched on. [CHANGELOG.md](../CHANGELOG.md) says it in full, under Unreleased.

| What | Guide | On or off |
| --- | --- | --- |
| Playing with no DM: fights, exploration, story, level-ups and travel run by the table | [Without a DM](getting-started.md#playing-with-no-dm) | on |
| Character Builder without a game, and as one file that needs no server | [Character Builder](character-builder.md), [one file](character-builder-file.md) | on |
| Hero files, and heroes from a character sheet PDF | [Hero files](hero-files.md), [sheet PDF](sheet-pdf.md) | on |
| The builders as tools of their own: heroes, monsters, homebrew and maps made, kept and saved as files with no game, and added to a campaign or a game | [Library of the builders](builder-library.md), [Homebrew Builder](homebrew-builder.md), [map library](map-library.md) | heroes on; the others off: `BUILDERS` |
| Every action in combat, surprise and shared initiative, for heroes and monsters | [Tabletop reference](tabletop-reference.md) | on, for campaigns of the fifth edition rules |
| Things nobody wrote a rule for: "Try Something Cool" | [Improvised actions](improvised-actions.md) | on |
| Monster scaling, and encounters of any mix of monsters | [Monster scaling](monster-scaling.md) | off: the DM turns it on |
| A fight simulator for campaign makers | [Fight simulator](fight-simulator.md) | a tool beside the server |
| Whole monsters, built, pasted, or read from a PDF or a filled in sheet | [Monster builder](monster-builder.md) | on |
| Maps from a picture, a PDF or a Universal VTT file | [Bring in a map](map-import.md) | on |
| Lighting and surface effects over the map; speed on real tablets and phones is not measured yet | [Lighting and surfaces](map-effects.md) | off: each screen chooses in Settings |
| Backup of the whole installation, checked and tried out | [Back up everything](backup-and-restore.md) | on |
| A server that offers only some tools, or no campaign | [DM dashboard](dm-dashboard.md#choosing-the-tools) | as set |
| Homebrew: checked, installed, chosen for each game, passed on; from a PDF, text or a table | [Workshop](workshop.md), [standard formats](import-formats.md), [acceptance](engineering/homebrew-acceptance.md) | off: `WORKSHOP`, `WORKSHOP_STORE`, `WORKSHOP_CREATORS` |
| Drawn rooms, art kits, region maps, water and empty space, maps made by number | [Drawing a room](map-builder-draw.md), [switching it on](map-builder-release.md) | off: `MAP_BUILDER` or `BUILDERS` |
| Playing from a SQLite database, together with homebrew and drawings; the server can move its games there and back by itself, can keep them in tables, and puts the SRD 5.1, both shipped campaigns and the campaigns made on it there by their 5e categories | [Switching to the database](engineering/switching-to-the-database.md), [the game in rows](engineering/sqlite-foundation.md#the-game-in-rows) | off: `GAME_STORAGE`; for test installations `EXPERIMENTAL_DATABASE`, `EXPERIMENTAL_DATABASE_TABLES` |
| A ready-made image, campaign ZIPs and an installer | [Selected campaigns](selected-campaigns.md), [release downloads](release-downloads.md) | built, not published |

Not built: the local assistants (Phases 8 and 9), and more than one game at once.

## Improvised actions

"Try Something Cool" ([guide](improvised-actions.md)). Improvising an action is an official rule of the SRD 5.1; the button and the suggestions from things on a map are Diabolic VTT's own.

- [x] The player's button, the DM's ruling (approve, change, refuse) and the log.
- [x] Suggestions from things on a map, and play without a DM by rulings that exist.
- [x] Settings, rulings and things in the saved game and in a campaign.
- [x] Things found by themselves in a drawn room (a brazier drawn on the map is offered without the DM placing it).
- [x] Rulings in the Homebrew Builder's library, to share between campaigns.
- [x] How strong a ruling is, beside the hero's own attack, while the DM chooses its numbers.
- [ ] The fight simulator chooses improvised actions in a whole fight.
- [ ] Monsters that use things on the map.
