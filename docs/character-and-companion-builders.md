# Character and companion builders

Rules baseline: 2014 fifth edition. See Player's Handbook chapters 1–6 and 10–11; the Monster Manual introduction describes creature statistics, and the Dungeon Master's Guide chapters 4 and 9 cover supporting characters and custom creatures. Consult locally supplied rulebooks privately. Distribute only original or appropriately licensed content; see LICENSE-SRD.md and the [2014 basic rules](https://www.dndbeyond.com/sources/dnd/basic-rules-2014).

## Character schema phase

app/engine/character-build.js defines an opt-in version 1 build record. It validates structural inputs and derives starting class, total level, per-class levels and proficiency from ordered advancement. Race and background identifiers are placeholders for future catalogs. Subclass identifiers and HP rolls are structural only; class-specific eligibility and die limits are not enforced yet. Base scores are pre-modifier values; effective scores and campaign modifiers remain separate. Manual sheets without a build remain manual. No automatic inference from legacy free text.

This foundation is intentionally not wired into the existing server, Docker image or character editor yet. Do not attach build records to live sheets until persistence, editing and advancement are integrated together; current sheet cleanup would discard unknown fields and bulk level-up would not update advancement. Existing saved games and campaign scaling are unchanged. Run node --test app/tests/character-build.test.js for the new unit tests, and retain existing profile regression tests.

## Companion builder (separate workstream)

Proposed companion record: stable identifier, controller character identifier (nullable for DM-controlled creatures), creature profile identifier, source ruleset, bond/source type, name, token, room, current and maximum HP, temporary HP, abilities, AC, movement modes, senses, defenses, actions, conditions, initiative policy and resource state. Keep base profile and mutable state separate. Support manual custom profiles and properly licensed creature catalogs.

Types and behavior:
- Familiar: source-specific summon and dismissal, communication and action restrictions; 2014 Find Familiar normally prohibits attacking. Explicit feature exceptions belong to the source rules.
- Ranger animal companion: implement 2014 Beast Master eligibility, owner-level scaling and command costs according to the chosen source; do not silently substitute later variants.
- Mount: controlled versus independent initiative and action behavior.
- Summoned creature: duration, concentration and disappearance rules from its source.
- Pet or custom companion: DM-defined capabilities, no automatic class feature benefits.

Companions must not be inserted into the hero sheet array or counted toward hero level, party milestones or campaign rewards by default. Use separate ownership and token associations. The owner may be a multiclass hero; scaling uses the relevant source class level where required. Campaign-specific helpers such as Shadeclaw remain governed by their campaign rules, not automatically converted into permanent pets.

Proposed interface: My Hero > Companions > Add; select source/type and profile, customize permitted fields, review restrictions, then save and place token. Show HP, actions, conditions, control and initiative in a dedicated companion sheet. Keep character and companion builders independent but share generic creature-stat and dice utilities.

## Implementation sequence

1. Character schema and tests (this branch).
2. Race, class, subclass and ability catalogs; multiclass prerequisites and advancement.
3. Spellcasting, equipment and derived statistics.
4. Guided character creation, persistence and legacy migration.
5. Separate companion schema, catalog, ownership, token and initiative integration; source-specific behavior.
6. Player dashboard and regression tests across desktop/mobile and save/reload.

Suggested companion branches: dev/vtt-companion-schema, dev/vtt-companion-engine, dev/vtt-companion-builder. No campaign content changes.
