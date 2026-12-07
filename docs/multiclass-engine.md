# 2014 multiclass engine

Reference: https://www.dndbeyond.com/sources/dnd/basic-rules-2014/customization-options and Player's Handbook chapter 6. SRD attribution in LICENSE-SRD.md.

The standalone resolver accepts ordered level entries with classId, optional hpRoll and trusted abilitiesBefore snapshots on first entry into an additional class. Multiclassing is disabled by default. When enabled, entering a new class checks the prerequisites of existing classes and the incoming class using effective scores before advancement. Missing snapshots are validation issues, not automatically inferred from final scores. Returning to an already held class does not grant starting proficiencies again. The all-existing-classes check is a conservative interpretation for histories with three or more classes; confirm table adjudication during integration.

Summaries provide total character level, starting class, per-class levels, proficiency bonus, mixed Hit Dice and later-class proficiency grant metadata. The initial class's complete grants are supplied by the separate class engine. Skill/tool choices, duplicate proficiencies and granted subclass proficiencies need subsequent resolution. The base HP helper uses the starting class maximum die, subsequent rolled or fixed-average HP, and a supplied Constitution modifier. It excludes racial, feat, subclass and campaign modifiers. Base attack counts use the largest ordinary Extra Attack grant rather than summing them; subclass exceptions and other attack actions are outside this helper.

History validation is structural and checks supplied snapshots, not proof of a legal character build. The future advancement engine must derive snapshots from approved race, ability and feature choices, and preserve them. Do not trust arbitrary client-supplied scores. Shared Channel Divinity, Unarmored Defense, combined Spellcasting and separate Pact Magic need further integration.

Earlier foundation branches are not yet present in the inspected main. This module is standalone, with no server, Docker, UI or campaign changes. Nine tests authored, not executed here. Run node --test app/tests/multiclass-2014.test.js after checkout.
