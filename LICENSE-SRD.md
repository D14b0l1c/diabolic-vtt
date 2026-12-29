# System Reference Document 5.1 attribution

This work includes material taken from the System Reference Document 5.1 ("SRD 5.1") by Wizards of the Coast LLC and available at https://dnd.wizards.com/resources/systems-reference-document. The SRD 5.1 is licensed under the Creative Commons Attribution 4.0 International License available at https://creativecommons.org/licenses/by/4.0/legalcode.

Diabolic VTT is not affiliated with, endorsed, sponsored, or specifically approved by Wizards of the Coast LLC.

License identifier: CC-BY-4.0.

Changes: the SRD 5.1 PDF is included unmodified. The catalogs next to it are extracted from it and reformatted as data, and the modules listed below restate rules from it as data for software use. These changes are not endorsed by Wizards of the Coast LLC. Keep this attribution, the source and license links and this change notice when redistributing covered material, including when it is embedded in software.

## Source

Use only the official SRD 5.1 document published by Wizards of the Coast as the reference for rules material, from the source link above (version 5.1). Community copies and wikis are not the source of record; check anything taken from them against the official document.

## Where SRD 5.1 material is used

| Path | What comes from the SRD 5.1 |
|---|---|
| `app/catalogs/srd-5.1/` | The official SRD 5.1 PDF, unmodified, and catalogs extracted from it: spells, monsters, magic items, equipment, conditions and the feat, in the SRD's own wording |
| `app/client/lookup.js` | Displays those catalogs |
| `app/engine/*-2014.js` | Ability modifiers, the nine races and four subraces, the twelve classes and one subclass each, the Acolyte background, multiclass rules, class option lists, class starting equipment and spellcasting numbers, restated as data |
| `app/client/player.js` | Hit dice, saving throws and starting gear in the new-hero kits |
| `app/client/sheet.js`, `app/client/index.html` | Skill, condition and check names; the standard difficulty ladder and check wording |
| `app/monster-profiles/` | Names of SRD spells, conditions and damage types used by original monsters; the monsters themselves are under CC BY-NC 4.0 (`LICENSE-CONTENT`) |
| `campaigns/` | References to the same rules terms inside original campaign writing |

Original campaign content is under the terms in `LICENSE-CONTENT` and original software under the MIT License in `LICENSE`. Third-party material keeps its own terms (see `THIRD-PARTY-NOTICES.md`), and `ASSET-LICENSES.md` records the source and license of every image. SRD-derived data inside the software stays under CC BY 4.0 with the attribution above.

## Checked against the official document

The class, race, subclass, multiclass and background data in `app/engine/` was compared with the official SRD 5.1 PDF and matches it. One part of `abilities-2014.js` is not from the SRD: the document does not describe how starting ability scores are generated, so the fixed array, point budget and rolled-score methods in that module are implemented as general game procedures and are not SRD material.

## What is not included

No text, tables or art from the Player's Handbook, Dungeon Master's Guide or Monster Manual is included, and none may be added. Options that exist only in those books (extra subclasses, subraces, backgrounds, feats, spells and monsters) must stay in private local content (`local-content/`, `books/`), which Git ignores.

Dungeons & Dragons, D&D, Player's Handbook, Dungeon Master's Guide and Monster Manual are trademarks of Wizards of the Coast LLC, used here only to say which rules the game is compatible with.
