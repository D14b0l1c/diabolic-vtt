# Roadmap

The path to Diabolic VTT 1.0, in eleven phases:

| Order | Phase |
| --- | --- |
| 1 | Complete the reusable VTT engine |
| 2 | Complete the shared UI architecture and design |
| 3 | Complete the DM UI |
| 4 | Complete the Player UI |
| 5 | Complete the Halloween map integration |
| 6 | Complete the Halloween campaign integration and guided walkthrough |
| 7 | Finalize API development and integration |
| 8 | Complete the Campaign Creator |
| 9 | Complete full system testing and validation |
| 10 | Release Diabolic VTT v1.0.0 |
| 11 | Begin Winter Wonderland |

An item is ticked only when its acceptance criteria are verified: the regression suite passes and the behaviour has been checked in a browser with a DM and players. Many items are already implemented on main; they stay unticked until that check. This list is the agreed design and its acceptance requirements, not a statement that every item still needs building.

API work continues alongside each phase: every new control goes through server-authoritative actions and documented routes as it is built. Phase 7 finalizes the API rather than starting it. The Map Builder's feature scope is frozen at the end of Phase 1; after that, engine features are added only when a campaign or a failing check needs them.

## Phase 1: complete the reusable VTT engine

- [ ] Resolve all outstanding bugs and regression failures.
- [ ] Complete D&D 5E (2014) rules integration.
- [ ] Verify character creation, leveling and multiclassing.
- [ ] Verify equipment, inventory, spells and character modifiers.
- [ ] Validate combat, initiative, movement and conditions.
- [ ] Finalize dynamic lighting, darkness and visibility.
- [ ] Finalize doors, windows, obstacles and environmental interactions.
- [ ] Validate fog of war and persistent exploration.
- [ ] Validate multiplayer synchronization and split-party management.
- [ ] Validate game persistence, backups and restoration.
- [ ] Complete full engine regression testing.
- [ ] Freeze the VTT engine feature scope.

## Phase 2: complete the shared UI architecture and design

The map is the main workspace; tools are grouped by category and shown only when they are needed.

- [ ] The map is the primary workspace.
- [ ] The DM and player interfaces share one consistent design.
- [ ] Category panels expand and collapse.
- [ ] Side panels can be resized.
- [ ] Controls are context-sensitive.
- [ ] Global search.
- [ ] Keyboard shortcuts.
- [ ] Drag-and-drop interactions.
- [ ] Tooltips and beginner guidance.
- [ ] Desktop, tablet and mobile layouts.
- [ ] Consistent icons, buttons, typography and colours.
- [ ] Interface settings and preferences.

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

- [ ] Every DM category above is in place and works.

### Operating modes

- [ ] Play mode: run the campaign and interact with players.
- [ ] Build mode: create maps, tokens, characters and encounters.
- [ ] Combat mode: focus on initiative, combatants, actions and rounds.
- [ ] Contextual controls when a token, door, light or environmental object is selected.
- [ ] The encounter workspace updates automatically when the lair changes.

### Guided DM experience

A first-time DM can run the campaign without reaching for an outside rulebook.

- [ ] A sequential, ready-to-run campaign walkthrough.
- [ ] Room-specific narration and instructions.
- [ ] An encounter preparation checklist.
- [ ] Monster placement and reveal guidance.
- [ ] When to ask for dice rolls.
- [ ] Automatic DC and difficulty calculations.
- [ ] Guidance for starting combat.
- [ ] Turn-by-turn 5E combat guidance.
- [ ] Room-specific traps, puzzles and interactions.
- [ ] Victory conditions and rewards.
- [ ] Post-combat and departure instructions.
- [ ] Repeat-visit guidance.
- [ ] Campaign-specific mechanics shown only when enabled.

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

- [ ] Every player category above is in place and works.

### Guided player experience

- [ ] A beginner-friendly character creation wizard.
- [ ] An advanced character creation option.
- [ ] Automatic race, class and subclass bonuses.
- [ ] Automatic multiclass validation and progression.
- [ ] Letter or custom-image tokens.
- [ ] Large, clearly labelled action buttons.
- [ ] A simplified character sheet.
- [ ] Automatic dice modifiers.
- [ ] Contextual attack and interaction buttons.
- [ ] Notifications for rolls the DM asks for.
- [ ] Automatic advantage and disadvantage.
- [ ] Clear turn notifications.
- [ ] Action, bonus action, reaction and movement indicators.
- [ ] Health and condition indicators.
- [ ] Guided combat instructions.
- [ ] The map and encounter update without a refresh.
- [ ] Only discovered and authorized campaign information is shown.

## Phase 5: complete the Halloween map integration

- [ ] Visually validate all 21 maps against their original artwork.
- [ ] Verify grid alignment and calibration.
- [ ] Verify walls, doors, windows and accessible passages.
- [ ] Verify environmental lighting and darkness.
- [ ] Verify secret, locked and darkness-only doors.
- [ ] Verify sealed exits and encounter-dependent unlocking.
- [ ] Verify terrain, obstacles and environmental hazards.
- [ ] Verify hero arrival locations.
- [ ] Verify individual hero visibility and exploration.
- [ ] Verify room-specific environmental interactions.
- [ ] Complete the Fifth Toll visual transition.
- [ ] Complete Umbraeth's final battlefield integration.
- [ ] Approve all 21 map configurations.

## Phase 6: complete the Halloween campaign integration and guided walkthrough

- [ ] Validate the Devil's Die mechanics.
- [ ] Validate the Trick-or-Treat mechanics.
- [ ] Validate candy inventory, consumption and buffs.
- [ ] Validate dynamic monster scaling.
- [ ] Validate encounter generation and merged groups.
- [ ] Validate repeat lair visits.
- [ ] Complete Essence collection, inventory and consumption.
- [ ] Validate Essence powers and expiration.
- [ ] Validate campaign clock and progression enforcement.
- [ ] Validate NPC assistance and trust.
- [ ] Validate death and revival.
- [ ] Complete Umbraeth's summoning requirements.
- [ ] Complete Umbraeth's combat and Essence powers.
- [ ] Validate campaign endings and failure conditions.
- [ ] Validate campaign reset.
- [ ] Complete an end-to-end campaign playtest.
- [ ] Resolve campaign integration and balance defects.

## Phase 7: finalize API development and integration

- [ ] Audit all implemented API endpoints and gameplay actions.
- [ ] Finalize API versioning.
- [ ] Standardize request and response schemas.
- [ ] Standardize validation and error responses.
- [ ] Complete authentication and authorization for untrusted deployments.
- [ ] Validate DM and player data isolation.
- [ ] Validate real-time event synchronization.
- [ ] Complete API coverage for all engine capabilities.
- [ ] Complete campaign management APIs.
- [ ] Complete campaign import and export APIs.
- [ ] Create OpenAPI specifications.
- [ ] Complete API integration and security testing.
- [ ] Finalize the API documentation.
- [ ] Every DM control is connected to server-authoritative functionality.
- [ ] Every player control is connected to server-authoritative functionality.
- [ ] Real-time synchronization is verified.
- [ ] Contextual dice requests and responses are verified.
- [ ] Role-specific data isolation is verified.
- [ ] Campaign feature switches are verified.
- [ ] Unused or duplicate controls are removed.
- [ ] UI regression and usability testing is complete.

## Phase 8: complete the Campaign Creator

- [ ] Remove remaining Halloween-specific dependencies from the core engine.
- [ ] Complete campaign manifest integration.
- [ ] Enforce campaign feature switches on the server.
- [ ] Build the campaign creation wizard.
- [ ] Add campaign-specific asset management.
- [ ] Add custom monster and NPC creation.
- [ ] Add custom encounter creation.
- [ ] Make campaign rules and mechanics configurable.
- [ ] Make objectives and progression configurable.
- [ ] Add event triggers, conditions and effects.
- [ ] Integrate the Map Builder into the Campaign Creator.
- [ ] Complete campaign package validation.
- [ ] Complete campaign package import and export.
- [ ] Verify independent campaign saves and configurations.
- [ ] Create a generic starter campaign.
- [ ] Verify that a custom campaign needs no core engine changes.

## Phase 9: complete full system testing and validation

- [ ] Run all automated regression tests.
- [ ] Resolve all test failures.
- [ ] Complete live multiplayer testing.
- [ ] Complete performance and stability testing.
- [ ] Complete browser and mobile compatibility testing.
- [ ] Complete Docker deployment testing.
- [ ] Complete offline and remote connectivity testing.
- [ ] Validate upgrades and backward compatibility.
- [ ] Update the architecture and developer documentation.

## Phase 10: release Diabolic VTT v1.0.0

- [ ] Finalize the DM and player guides.
- [ ] Finalize the campaign authoring documentation.
- [ ] Update the README and this roadmap.
- [ ] Publish stable API v1.
- [ ] Publish Diabolic VTT v1.0.0.
- [ ] Publish the Halloween Haunted Mansion as the validated showcase campaign.

## Phase 11: begin Winter Wonderland

- [ ] Develop Winter Wonderland: A Not So Silent Night with the completed VTT engine and Campaign Creator.

The Winter Wonderland notes and artwork live in [`campaigns/winter-wonderland/`](../campaigns/winter-wonderland/00%20Campaign%20Home.md). Until Phase 11 they stay notes and art only: no maps, configuration or application changes.
