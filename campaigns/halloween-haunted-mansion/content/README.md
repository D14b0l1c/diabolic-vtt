# Structured room data

Two optional files let the tabletop offer this campaign's own checks and room summaries. The lair notes remain authoritative; these files only repeat what the notes say.

## room-checks.json

Version 1, keyed by lair map name. Each row has a label, kind (check or save), default ability, optional skill alternatives, difficulty, trigger, success and failure text. Difficulty is a tier for the locked expedition level L (easy 10 + floor(L/4), medium 12 + floor(L/3), hard 14 + floor(L/2)) or a fixed number. H = ceil(L/2). When a skill is chosen its normal ability is used, unless the row sets `fixedAbility` (Blood Waltz uses Dexterity for either skill). Rows under `*` are offered in every lair (bottling an Essence).

The 69 rows cover the checks and saves the lair notes state with a difficulty, including each lair's repeat-visit trap where the note gives one. Twist saves that the notes give without a difficulty are not included; the DM sets those from the note. The DM confirms the trigger, repeat-visit eligibility, advantage and consequences. Nothing is rolled or applied automatically.

## room-scenes.json

Version 1, keyed by lair map name. Each room may have `player` (one line shown to players in that room, with no numbers or secrets), `dm` (a short summary for the DM), `rolls` (damage dice the room's own traps and twists use, written with H), and `arrival` (where arriving heroes stand, as fractions of the map image from 0 to 1: `x` preferred columns measured across the width, `y` first and last row measured down the height; never above 1). Rooms without an entry behave as before.
