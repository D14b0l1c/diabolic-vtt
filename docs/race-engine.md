# 2014 racial catalog

The standalone app/engine/races-2014.js module uses the SRD 5.1 rules (see LICENSE-SRD.md). It contains nine base races and the four SRD subraces: hill dwarf, high elf, rock gnome and lightfoot halfling.

Reference: https://www.dndbeyond.com/sources/dnd/basic-rules-2014/races and the official SRD 5.1 download at https://www.dndbeyond.com/srd. The Player's Handbook chapter 2 contains additional options. Do not copy non-SRD descriptions or artwork into the public repository.

The resolver combines base and subrace adjustments, requires valid selections for racial choices, and returns independent data for the caller. Base ability scores are not mutated. Effective score limits and creation-method validation belong to the later ability engine. Trait identifiers are metadata, not automated effects. Breath weapon geometry and damage type are represented; level scaling, save DC, recharge, racial spell casting and other trait execution remain future work. High elf cantrip validation depends on a trusted caller-supplied wizard cantrip catalog. Language choices use a fixed standard/exotic list; DM permission for exotic languages and additional languages remain future configuration.

The character schema branch is not present in the main baseline used for this branch. This module is independent of that schema; integrate race selection and chosen options into the structured build in a subsequent branch after both foundations are merged. Local catalog extensions, additional licensed race options, UI, persistence and Docker integration are not implemented here. Existing sheets and campaigns remain unchanged.

Tests: node --test app/tests/races-2014.test.js. These test cases were authored but not executed during this branch's creation.
