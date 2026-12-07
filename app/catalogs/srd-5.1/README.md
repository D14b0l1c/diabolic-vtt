# System Reference Document 5.1 catalogs

This work includes material taken from the System Reference Document 5.1 ("SRD 5.1") by Wizards of the Coast LLC and available at https://dnd.wizards.com/resources/systems-reference-document. The SRD 5.1 is licensed under the Creative Commons Attribution 4.0 International License available at https://creativecommons.org/licenses/by/4.0/legalcode.

Everything in this folder is SRD 5.1 material under CC BY 4.0, not the MIT licence that covers the software.

| File | Contents |
|---|---|
| `SRD_CC_v5.1.pdf` | The official document, unmodified, as downloaded from https://www.dndbeyond.com/srd |
| `spells.json` | 319 spells: level, school, casting time, range, components, duration, class lists, description |
| `monsters.json` | 317 creature and nonplayer character stat blocks |
| `magic-items.json` | 238 magic items |
| `armor.json`, `weapons.json`, `gear.json`, `tools.json` | Equipment tables: 13 armor entries, 37 weapons, 99 gear entries, 35 tools |
| `conditions.json` | The 15 conditions |
| `feats.json` | The one feat in the SRD |

The JSON files were extracted from the PDF by script. Wording is the SRD's own; each entry has the PDF `page` it came from. Tables inside a description (for example in Teleport or Reincarnate) are flattened into running text, so check the PDF page for those. Run `node --test app/tests/srd-catalog.test.js` to check counts and shapes.
