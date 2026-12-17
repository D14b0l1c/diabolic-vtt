# Rules engine modules

Modules in `app/engine/`. The server loads `rules-catalog.js` and `build-sheet.js` (and through it the derived-sheet engine), and serves them all to the browser as `/engine/bundle.js`; the Docker image copies the folder. All data in them is System Reference Document 5.1 material (CC BY 4.0, see `LICENSE-SRD.md`) or original structure; options from the printed books belong in private local content.

| Module | Guide | What it does |
|---|---|---|
| `abilities-2014.js` | [ability-engine.md](ability-engine.md) | Standard array, point buy, rolled scores, modifiers, layered permanent and temporary scores |
| `races-2014.js` | [race-engine.md](race-engine.md) | Nine races and four subraces with validated choices |
| `classes-2014.js` | [class-engine.md](class-engine.md) | Twelve classes: hit dice, saves, proficiencies, level progression, spell slots |
| `subclasses-2014.js` | [subclass-engine.md](subclass-engine.md) | One subclass per class, unlock levels, local extensions |
| `multiclass-2014.js` | [multiclass-engine.md](multiclass-engine.md) | Prerequisites and ordered advancement (off by default) |
| `class-options-2014.js` | – | Per-level class resource numbers, option lists with prerequisites (fighting styles, metamagic, invocations, pact boons, lands, hunter options and more), subclass spell lists, choices due per level, starting equipment choices |
| `spellcasting-2014.js` | – | Cantrips and spells known, prepared-spell formulas, single-class and multiclass spell slots, pact magic, save DC and attack bonus, cantrip tiers, ritual rules, class spell lists from the spell catalog |
| `backgrounds-2014.js` | [background-engine.md](background-engine.md) | Acolyte plus custom background definitions |
| `character-build.js` | [character-and-companion-builders.md](character-and-companion-builders.md) | Versioned build records; companion builder proposal |
| `effects.js` | [effects-engine.md](effects-engine.md) | Declarative modifiers with stacking, duration and removal events. The server keeps the game's active effects in it: the DM puts them on tokens, rounds count per room, and they change rolls, AC and speed in play ([active effects in play](effects-engine.md#active-effects-in-play)) |
| `conditions-2014.js` | [effects-engine.md](effects-engine.md#conditions-appengineconditions-2014js) | Server only: the SRD conditions on a token change d20 rolls (advantage, disadvantage, automatic failures, critical hits) and speed. Several sources cancel under the 2014 rules |
| `content-catalog.js` | [content-catalog.md](content-catalog.md) | Registry for core, local and campaign content packs |
| `build-sheet.js` | [derive-sheet.md](derive-sheet.md) | The link between a sheet's optional build record and the engine: build checks, catalogs, derive on save, play-state counters |
| `derive-sheet.js` | [derive-sheet.md](derive-sheet.md) | Full sheet from a build record: hit points, AC, saves, skills, attacks, spellcasting, features, warnings; level-up choices; mapping to the current sheet fields |
| `turn-guide.js` | [api.md](api.md) (`turnGuide`, `turnMark`) | Server only: what a hero in a fight has used of its action, bonus action and reaction, kept on its line of the initiative order |
| `hero-spells.js` | [derive-sheet.md](derive-sheet.md#spells-of-a-quick-made-hero) | Spell slots and spell buttons: what a hero can cast now and what a casting spends; a quick-made hero's spells, read through the derived sheet; the starter spells of each class |
| `legacy-level.js` | [derive-sheet.md](derive-sheet.md) | Server only (not in the bundle): what a level or class change does to a sheet without a build: hit point maximum, current hit points, the quick builder's attack bonuses, and the one-line note |

## Status

- All modules are on `main`. Sentences in the individual guides that say other modules are "not yet merged" or that tests were "not executed" describe the moment each was written.
- `node --test app/tests/*.test.js` runs every module test, the monster profile tests and `client-kits.test.js`. All pass.
- `client-kits.test.js` checks the new-hero kits in `app/client/player.js` against `classes-2014.js`, and the tabletop's trap difficulty table against the Halloween campaign's Lair Scaling rule.

## Checked against the official document

Every class table (hit dice, proficiencies, saving throws, skill lists, features by level, subclass and ability score improvement levels), every race and subrace, the twelve subclasses, the multiclass prerequisites and proficiencies and the Acolyte background were compared with the official SRD 5.1 PDF. No differences were found. Ability score generation methods are not in the SRD (see `LICENSE-SRD.md`).

## SRD catalogs

`app/catalogs/srd-5.1/` holds the official PDF and JSON catalogs extracted from it (319 spells, 317 stat blocks, 238 magic items, equipment tables, 15 conditions, 1 feat). The tabletop serves them at `/srd/`: the PDF appears under Rulebooks for everyone, and the **Find** box at the top of the menu searches the catalogs. Monsters are searchable by the DM only.

## Campaign content comes first

The SRD catalogs are reference material only. A campaign's own monsters, scaling, encounter rules and special mechanics stay in the campaign pack and its profiles, and the tabletop's monster panel, encounter builder and expedition use only those. When the DM looks up an SRD monster that shares a name with a campaign monster, the lookup says so and points to the campaign version.

## How the campaign uses them today

The Halloween Haunted Mansion campaign starts heroes at levels 1 to 4 under the 2014 rules. The tabletop's new-hero steps build a level 1 hero from the class catalog facts. Candy modifiers, Essence powers and the companion are still tracked by the DM; they are the intended first users of `effects.js` and `content-catalog.js`, as campaign content packs. The server now runs active effects in play (`effectApply`), but no campaign definitions exist yet.
