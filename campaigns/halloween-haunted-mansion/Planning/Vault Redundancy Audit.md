---
type: validation
audience: dm
tags:
  - audience/dm
  - campaign/halloween-haunted-mansion
---
# Vault Redundancy Audit

**DM only.** Audit baseline: review branch commit 275a318e67d8ba1b1c72f40097161ba65aef9b7e, compared with main 9c8183c78859137f6a7edbbcf7eaba37f04dab20. Inventory is a baseline snapshot, not a live count.

## Inventory and confirmed duplication

The untruncated Git tree contains 308 tracked files: 169 Markdown notes (1,787,188 bytes), 110 image assets, 27 JSON files and two Obsidian Base files. No two tracked files have identical blob hashes. All 21 room chapters plus the final encounter and endings (23/23) in the walkthrough exactly match their canonical source text after the documented heading and map transformations. The inline chapter area represents 97.9% of walkthrough characters. All 21 map targets and 72 unique wiki-link file targets in that walkthrough resolve. Anchor behavior and binary image appearance were not tested.

| Folder | Markdown notes | Disposition |
|---|---:|---|
| Root | 2 | Home and README navigation |
| Artwork | 1 | Keep campaign authoring index |
| Characters | 1 | Keep campaign authoring index |
| DM Secrets | 3 | Generated walkthrough; rules reference; beginner training |
| Handouts | 3 | Canonical tables and reward definitions |
| Lairs | 21 | Canonical entrance and encounters; runtime paths |
| Locations | 90 | Navigation layer; consolidation candidates below |
| Maps | 1 | Keep map index |
| Mechanics | 1 | Keep mechanics index |
| Monsters | 20 | Canonical creature notes; runtime catalog |
| NPCs | 2 | NPC definitions |
| Planning | 3 | Historical validation and release records |
| Player Guide | 1 | Standalone spoiler-free guide |
| Story & Rules | 11 | Rule ownership and narrative |
| Storyline | 1 | Keep authoring index |
| Templates | 3 | Session and encounter tracking |
| Villain | 4 | Boss profile, scaling, powers and encounter |
| content | 1 | Runtime data schema reference |

## Authoritative ownership

| Content | Edit here |
|---|---|
| Entrance and room-specific play | [[00 Start]] and the numbered lair notes |
| Narrative and ordered clues | [[Story & Rules/Storyline]] |
| Door selection | [[Monster-List]] |
| Expedition timing and commitment, progression and rests | [[Campaign Clock and Progression]]; [[Dungeon Master's Guide]] for adjudication not yet consolidated |
| Monster scaling and overrides | [[Lair Scaling]], [[Dynamic Monster Profiles]], creature notes and matching machine profiles |
| Candy definitions and activation | [[Tricks-or-Treats]] |
| Candy interpretation | [[Candy Adjudication]] |
| Player Essence definitions and collection | [[Essence]], [[Essence Collection and Corruption]] |
| NPC trust, solo aid, death recall and resurrection | [[NPC Assistance and Trust]]; NPC character notes retain their definitions |
| Dice quick reference | [[DM Dice and Checks]] |
| Final boss scaling and powers | [[Umbraeth Scaling]], [[Umbraeth Essence Powers]] |
| Final battle and endings | [[Umbraeth Final Encounter]], [[Narrative and Endings]] |
| Playtest requirements | [[Gameplay Balance Review]], [[Campaign Release Review]] |

The walkthrough is an at-table publication, not a second rule authority. The player guide intentionally restates player-facing rules without revealing hidden information. Preserve that audience boundary. Do not consolidate by silently changing mechanics or removing an unresolved rule proposal.

## Location wrappers

The 90 location notes include 21 room dashboards, 20 creature wrappers, 20 Essence wrappers, 22 candy wrappers, two NPC wrappers, one Devil's Die wrapper, three indexes and one finale dashboard. The inspected wrappers use transclusions or links, not independent rule definitions. The 65 wrappers are candidates, not approved deletions. Migrate inbound links and individual-card navigation first, and verify Obsidian and publication behavior. If all 65 can safely be eliminated, the baseline Markdown count would fall from 169 to 104 (38.5%), before new maintenance notes. Preserve standardized campaign folders and canonical paths.

## Runtime and publication boundaries

The server reads the numbered lair/map names, monster metadata, the Monster-List door table and the Storyline Alistair clues section. The scene panel parses existing heading structure. The 21 map setups, room-scenes, room-checks, counterplay, candy, rules catalog, theme and 20 external monster profiles are intentional runtime data; do not remove them as duplicate prose. The VTT renderer drops Obsidian embeds and does not assign normal heading IDs; collapsible reference sections exist, but in-document anchors need separate VTT navigation work. The export tool preserves standardized layout and has an explicit housekeeping allowlist; check it before changing planning notes or resource paths.

## Confirmed drift and release status

- Storyline candy descriptions and some death summaries lagged the approved held-versus-used candy model.
- The old Vault Validation report (68 notes) predates the current layout and contains superseded countdown advice.
- Player Essence handouts retain legacy boss descriptions; the scaled boss reference governs the actual finale.
- Repeated advancement and recovery text needs consolidation without losing player-facing information or room-specific exceptions.
- On the baseline PR CI run 49154195390, Node 22/24/26, Halloween integrity, container smoke, performance and security passed. Python publication tests failed: the inspected Linux 3.11 job reports Winter Wonderland unresolved links and a release-version changelog test assertion. Baseline main comparison was not performed. Do not treat these as confirmed Halloween regressions or change another campaign in this cleanup.

## Work order and limits

1. Generate the complete walkthrough deterministically from the existing canonical notes and a maintained shared-procedure template; add a freshness gate.
2. Correct verified stale wording, preserve pending rulings and keep existing paths.
3. Consolidate guide responsibilities and review all cross-document rule repetitions.
4. Check inbound links to all 65 wrapper candidates and migrate them only if navigation is preserved.
5. Re-run publication, link, runtime and browser tests before any deletion or release.

The tree inventory is exhaustive; the content review is targeted. Not every line of all 169 notes, wrapper backlink, heading anchor or image was independently reviewed. No browser playtest was performed for this audit. No artwork, encounter mechanics, scaling or player data is changed by this record.
