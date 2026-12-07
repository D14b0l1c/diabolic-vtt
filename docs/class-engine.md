# 2014 class engine

Standalone class catalog based on SRD 5.1, attributed in LICENSE-SRD.md.
References: the official SRD 5.1 download at https://www.dndbeyond.com/srd and https://www.dndbeyond.com/sources/dnd/basic-rules-2014/classes.
Consult the Player's Handbook chapter 3 privately for additional options.

The catalog defines twelve classes, starting armor and weapon proficiency categories, saving throw proficiencies, skill choices, tool grants and choices, Hit Dice and average HP gain, subclass feature levels, ASI levels, spellcasting type and ability. Class progression returns ordered level records with feature labels, ASI and subclass flags. It also returns single-class full/half caster spell slot tables and a separate Pact Magic slot pool.

Feature labels and proficiency categories are metadata. They do not execute effects, resolve equipment, enforce skill choices, calculate final HP, grant subclass benefits, or manage spell use. Class resource scaling, spells known/prepared, cantrips, starting equipment, subclass-specific casting, multiclass proficiencies and combined slots are later work. Single-class half-caster tables must not be substituted for combined multiclass spellcasting.

The inspected main baseline does not yet contain the previous character schema or race engine branches. This module is independent of both and requires later integration. No server, Docker, live UI or campaign modifications are included. Existing saved sheets remain unchanged.

Test command: node --test app/tests/classes-2014.test.js. Eight unit tests authored; execution not verified at branch creation.
