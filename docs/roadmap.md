# Roadmap

The path to Diabolic VTT 1.0. Work follows this order:

**VTT engine → Halloween maps → Halloween campaign → APIs → Campaign Creator → release → Christmas campaign.**

An item is ticked only when its acceptance criteria are verified: the regression suite passes and the behaviour has been checked in a browser with a DM and players. Implemented but unverified work stays unticked. The Map Builder's feature scope is frozen at the end of Phase 1; after that, new engine features are added only when a campaign or a failing check needs them.

## Phase 1: complete the VTT engine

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
- [ ] Complete DM and player interface testing.
- [ ] Complete full engine regression testing.
- [ ] Freeze the VTT engine feature scope.

## Phase 2: complete the Halloween map integration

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

## Phase 3: complete the Halloween campaign integration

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

## Phase 4: complete the APIs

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

## Phase 5: complete the Campaign Creator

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

## Phase 6: final release validation

- [ ] Run all automated regression tests.
- [ ] Resolve all test failures.
- [ ] Complete live multiplayer testing.
- [ ] Complete performance and stability testing.
- [ ] Complete browser and mobile compatibility testing.
- [ ] Complete Docker deployment testing.
- [ ] Complete offline and remote connectivity testing.
- [ ] Validate upgrades and backward compatibility.
- [ ] Update the architecture and developer documentation.
- [ ] Finalize the DM and player guides.
- [ ] Finalize the campaign authoring documentation.
- [ ] Update the README and this roadmap.
- [ ] Publish stable API v1.
- [ ] Publish Diabolic VTT v1.0.0.
- [ ] Publish the Halloween Haunted Mansion as the validated showcase campaign.

## Phase 7: begin the next campaign

- [ ] Develop Winter Wonderland: A Not So Silent Night with the completed VTT engine and Campaign Creator.

## Christmas campaign

The Winter Wonderland notes and artwork live in [`campaigns/winter-wonderland/`](../campaigns/winter-wonderland/00%20Campaign%20Home.md). Until Phase 7 they stay notes and art only: no maps, configuration or application changes.
