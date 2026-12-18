# Winter Wonderland monster validation, 2026-12-18

Roadmap Phase 15A, the monsters item: campaign-wide attrition and tactical validation of the 22 creature profiles, then the statistics freeze. The full record, with every table, is the campaign's DM-only Planning note `campaigns/winter-wonderland/Planning/Monster Validation.md`.

## What was run

`node tools/winter_attrition.js` (seed 20261218; `--quick` for a small run, `--json FILE` for every number). It reads the pack's `content/area-events.json` and `content/monster-profiles`, computes each creature with `app/engine/creature-profiles.js` (the tabletop's own numbers), and simulates with seeded dice:

- **972 fight rows**: every composition of the 23 fight events (53, plus one composition the route budget names) at each level a preset meets it, three to five heroes, 1,000 fights each, fresh party.
- **32,400 whole campaigns**: Focused, Standard and Completionist routes, six presets, three to five heroes, two recovery policies, 300 campaigns each, with hit points, Hit Dice, spell slots, short-rest features, withdrawals and replacements carried through.

The heroes, policies and creature behavior are a model (listed in the script's comments and in the Planning note), not table play; guardian and boss rows are combat-only.

## Results

- No fight is deadly or hard at the levels the campaign meets it: 604 rows light, 368 in band; highest total party defeat 0.1%, highest share of fights with a hero death 0.6%.
- Under the recovery rules: no total party defeat, 99.3–100% of campaigns with no hero death. Pressing on with fewer rests: 4 total party defeats in 16,200 campaigns, all three heroes starting at level 1 or 3. Risk comes from attrition before the Fire combined room and the Restricted Archives, not from a single fight.
- Tactical: Astravex and Vaeloria (Large, hovering, 10-ft. reach) could strike from just above a melee hero's reach under the elevation rule distance; the Sanctum balcony could shelter heroes from the Forsaken Claus below level 9; Astravex's legendary actions and Legendary Resistance were not counted fields.

## Changes

Campaign branch `campaign/winter-monster-validation` (design review, 2026-12-18): no statistic changed. Astravex's legendary actions and Legendary Resistance became counted fields with the same numbers; a flying-in-melee instruction for Astravex and Vaeloria; a DM line for the Sanctum balcony; a DM Guide line advising three-hero parties to rest before the two risky rooms; the 22 profiles carry `"statsFrozen": "2026-12-18"`.

App branch `dev/winter-monster-validation`: `tools/winter_attrition.js`; `app/tests/winter-monster-freeze.test.js` pins a digest of every statistic the profile engine computes for the 22 frozen profiles (levels 1–20, three to five heroes), checks Astravex's counters against the guardian pattern and checks the script's coverage and reproducibility. A statistics change now fails that test and needs a documented balance issue and a new approval. Winter has no generated stat blocks; `node tools/generate_monster_stat_blocks.js --check` covers Halloween only and still passes.

## Not covered

The Corrupted Elf (road encounters, proposed design) is outside the validation and not frozen. Restoration objectives, phases, terrain, counters, relic charges and manuscript benefits are not simulated. Creature tokens and art are a separate item.
