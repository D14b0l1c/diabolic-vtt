# System Reference Document 5.1 catalogs

This work includes material taken from the System Reference Document 5.1 ("SRD 5.1") by Wizards of the Coast LLC and available at https://dnd.wizards.com/resources/systems-reference-document. The SRD 5.1 is licensed under the Creative Commons Attribution 4.0 International License available at https://creativecommons.org/licenses/by/4.0/legalcode.

Everything in this folder is SRD 5.1 material under CC BY 4.0, not the MIT licence that covers the software.

| File | Contents |
|---|---|
| `SRD_CC_v5.1.pdf` | The official document, unmodified, as downloaded from https://www.dndbeyond.com/srd |
| `spells.json` | 319 spells: level, school, casting time, range, components, duration, class lists, description |
| `monsters.json` | 317 creature and nonplayer character stat blocks |
| `magic-items.json` | 238 magic items. Besides the prose, an entry may carry structured fields, each present only when the item's own text states it outright: `baseItem` (`kind` weapon, armor, shield or ammunition, with catalog `ids`, armor `categories`, `exclude` or the `restriction` as worded), `attunementBy` (`kind` class, race, alignment or spellcaster, with `values`), `bonus` (numbers for `attack`, `damage`, `ac`, `saves`, `abilityChecks`, `spellAttack`, `spellDc`), `bonusChoices` with `bonusTo` and `bonusRarity` for the +1, +2 or +3 entries, `charges` (`max` or a rolled `roll`, and `recharge`), `consumable` |
| `armor.json`, `weapons.json`, `gear.json`, `tools.json` | Equipment tables: 13 armor entries, 37 weapons, 99 gear entries, 35 tools. `gear.json` also has 10 entries with no cost or weight: items the equipment packs or the Acolyte background name that have no row in the Adventuring Gear table |
| `packs.json` | The 7 equipment packs: price and `contents` (`kind`, `id`, `quantity`) pointing at `gear.json` or `tools.json` |
| `mounts-vehicles.json` | 8 mounts and other animals, 14 entries for tack, harness and drawn vehicles, 6 waterborne vehicles |
| `conditions.json` | The 15 conditions |
| `feats.json` | The one feat in the SRD |

The JSON files were extracted from the PDF by script. Wording is the SRD's own; each entry has the PDF `page` it came from. Tables inside a description (for example in Teleport or Reincarnate) are flattened into running text, so check the PDF page for those. Run `node --test app/tests/srd-catalog.test.js app/tests/catalog-ids.test.js` to check counts, shapes and that ids used by the rules engine resolve.
