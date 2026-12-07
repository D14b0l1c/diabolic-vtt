# System Reference Document 5.1 attribution

This work includes material taken from the System Reference Document 5.1 ("SRD 5.1") by Wizards of the Coast LLC and available at https://dnd.wizards.com/resources/systems-reference-document. The SRD 5.1 is licensed under the Creative Commons Attribution 4.0 International License available at https://creativecommons.org/licenses/by/4.0/legalcode.

Diabolic VTT is not affiliated with, endorsed, sponsored, or specifically approved by Wizards of the Coast LLC.

## Source

Use only the official SRD 5.1 document published by Wizards of the Coast as the reference for rules material: https://www.dndbeyond.com/srd (previous releases, version 5.1). Community copies and wikis are not the source of record; check anything taken from them against the official document.

## Where SRD 5.1 material is used

| Path | What comes from the SRD 5.1 |
|---|---|
| `app/engine/*-2014.js` | Ability score rules, the nine races and four subraces, the twelve classes and one subclass each, the Acolyte background and multiclass rules, restated as data |
| `app/client/player.js` | Hit dice, saving throws and starting gear in the new-hero kits |
| `app/client/sheet.js`, `app/client/index.html` | Skill, condition and check names; the standard difficulty ladder and check wording |
| `app/monster-profiles/` | Names of SRD spells, conditions and damage types used by original monsters |
| `campaigns/` | References to the same rules terms inside original campaign writing |

Everything else in this repository is original work: campaign content under the terms in `LICENSE-CONTENT`, software under the MIT License in `LICENSE`. SRD-derived data inside the software stays under CC BY 4.0 with the attribution above.

## What is not included

No text, tables or art from the Player's Handbook, Dungeon Master's Guide or Monster Manual is included, and none may be added. Options that exist only in those books (extra subclasses, subraces, backgrounds, feats, spells and monsters) must stay in private local content (`local-content/`, `books/`), which Git ignores.

Dungeons & Dragons, D&D, Player's Handbook, Dungeon Master's Guide and Monster Manual are trademarks of Wizards of the Coast LLC, used here only to say which rules the game is compatible with.
