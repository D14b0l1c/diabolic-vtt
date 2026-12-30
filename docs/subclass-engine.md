# 2014 subclass engine

The module app/engine/subclasses-2014.js includes one SRD 5.1 subclass for each of the twelve core classes. See LICENSE-SRD.md, and the official SRD 5.1 it links. The Player's Handbook chapter 3 is the local reference for additional options.

The resolver takes a class identifier, subclass identifier and individual class level. It returns locked, choice-required or selected status; invalid selections throw. Selected feature labels unlock by class level. These are metadata, not executable effects or automatic spell/proficiency grants.

The catalog factory accepts trusted local definitions, rejects duplicate class/subclass pairs, validates feature levels and permits third-caster classification for fighter and rogue. Companion source identifiers can unlock at a specified class level. No non-SRD subclass definitions, book text or art are included. Local definitions are passed programmatically; loading local files or editing them through a UI is future work. Source-specific rules, subclass spell lists, class resource tracking, subclass choices and actual companion behavior are not implemented.

Beast Master is an example of a locally supplied subclass option; Pact of the Chain is a warlock class feature, not a subclass. Spell-granted familiars, mounts and summons require separate source handling. No companion is added to the hero roster.

The hero builder and [the derived sheet](derive-sheet.md) use this module together with [the class engine](class-engine.md). Tests: `node --test app/tests/subclasses-2014.test.js`.
