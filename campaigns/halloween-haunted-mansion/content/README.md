# Structured room checks

The content/room-checks.json file is version 1 and keyed by existing lair map names, not Devil's Die destination numbers. Each row provides a label, kind (check/save), default ability, optional skill alternatives, difficulty (easy/medium/hard), trigger, success and failure text. Skill alternatives ordinarily use their normal ability except where the room explicitly specifies another ability (Blood Waltz uses Dexterity for either skill).

These 63 entries are an initial transcription of explicit difficulty checks across twenty lairs. They do not enumerate every twist, creature action, attack, damage roll, optional investigation, or final battle power. Profile-based DCs and monster-targeted checks are not yet represented. The DM confirms triggers, repeat eligibility, actual skill/ability, advantage, and consequences against the complete room note. No new campaign rules or automatic consequences are introduced.

Use locked expedition level L for DCs: easy 10 + floor(L/4), medium 12 + floor(L/3), hard 14 + floor(L/2). H = ceil(L/2). This data is DM-only by convention under the existing trusted-group deployment model.

The shared VTT loader and controls are a separate development branch. The original lair notes remain authoritative.
