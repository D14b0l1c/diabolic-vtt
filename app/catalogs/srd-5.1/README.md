# D&D 5E SRD 5.1 catalogs

The tabletop uses these catalogs for D&D 5E (2014) spells, monsters, magic items, equipment, conditions and feats. Each JSON entry points to its source page. Use the PDF to read tables in their original layout.

| Start here | What you'll find |
| --- | --- |
| [SRD 5.1 PDF](SRD_CC_v5.1.pdf) | The official rules reference |
| [Rules catalog guide](../../../docs/rules-catalog.md) | How the tabletop uses catalog entries |
| [SRD license](../../../LICENSE-SRD.md) | Attribution and license for this folder |

## Attribution

This work includes material taken from the System Reference Document 5.1 ("SRD 5.1") by Wizards of the Coast LLC and available at https://dnd.wizards.com/resources/systems-reference-document. The SRD 5.1 is licensed under the Creative Commons Attribution 4.0 International License available at https://creativecommons.org/licenses/by/4.0/legalcode.

The files in this folder are covered by CC BY 4.0. The tabletop software uses the [MIT license](../../../LICENSE).

<details>
<summary>Catalog files and verification</summary>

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

The JSON files were extracted from the PDF and retain the SRD wording. Each entry includes its source `page`. Tables inside descriptions, such as those for Teleport and Reincarnate, appear as running text in the JSON.

From the repository root, check entry counts, data shapes and the IDs the rules engine uses.

```sh
node --test app/tests/srd-catalog.test.js app/tests/catalog-ids.test.js
```

</details>
