---
type: rules
audience: dm
---
# Dynamic monster profiles (DM)

Each monster has a level-1 base and level-gated progression through level 20. Highest active hero level is sampled before an expedition and frozen until resolution. Joining/leaving/leveling changes the next expedition. Quantity is independent: one D4 per declared group, summed for matching D20 destinations. No individual monster HP discount for group size. Keep original monster assets and Essence associations.

Machine-readable profiles are stored in app/monster-profiles. Each defines baseAttributes (six scores), attributeIncreases (level-gated additive increments, cap 20), skills (ability keys), saves, abilities (minimum level, name, kind, description), and defenses. Only unlocked abilities apply. Proficiency = 2 + floor((L-1)/4). Profile-specific numeric overrides may be added after balancing. Existing VTT combat formulas are the initial numeric baseline. This format is data only until the VTT loader and round engine are implemented.

Banshee, Vampire, Werewolf, Mummy, Zombie and Ghost are the first six profiles. Each preserves its original Essence, art, map and theme. The remaining fourteen are pending individual review. New mechanics in these profiles require playtesting, especially multiple monsters at L1. Original art and maps are not replaced.

## Numerical overrides
Optional `scaling.hp` contains numeric `base` and `perLevel`: HP = base + perLevel × L. Optional `scaling.ac` contains numeric `base` and positive integer `levelDivisor`: AC = base + floor(L/levelDivisor). Missing overrides use the shared baseline. Zombie uses HP 20 + 12L and AC 8 + floor(L/3); Ghost uses HP 12 + 8L and AC 13 + floor(L/3), before shared Tricks. No executable formulas in profile data. The VTT loader must validate override values; other profile-specific statistics may be introduced in review. These are data contracts, not yet an implemented runtime.
