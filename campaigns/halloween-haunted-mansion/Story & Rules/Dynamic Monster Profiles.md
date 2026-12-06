---
type: rules
audience: dm
---
# Dynamic monster profiles (DM)

Each monster has a level-1 base and level-gated progression through level 20. Highest active hero level is sampled before an expedition and frozen until resolution. Joining/leaving/leveling changes the next expedition. Quantity is independent: one D4 per declared group, summed for matching D20 destinations. No individual monster HP discount for group size. Keep original monster assets and Essence associations.

Machine-readable profiles are stored in app/monster-profiles. Each defines baseAttributes (six scores), attributeIncreases (level-gated additive increments, cap 20), skills (ability keys), saves, abilities (minimum level, name, kind, description), and defenses. Only unlocked abilities apply. Proficiency = 2 + floor((L-1)/4). Profile-specific numeric overrides may be added after balancing. Existing VTT combat formulas are the initial numeric baseline. This format is data only until the VTT loader and round engine are implemented.

Banshee, Vampire, Werewolf and Mummy are the first four profiles. Each preserves its original Essence, art, map and theme. The remaining sixteen are pending individual review. New mechanics in these profiles require playtesting, especially multiple monsters at L1. Original art and maps are not replaced.
