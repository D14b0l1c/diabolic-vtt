---
type: rules
audience: dm
---
# Dynamic monster profiles (DM)

Each monster has a level-1 base and level-gated progression through level 20. Highest active hero level is sampled before an expedition and frozen until resolution. Joining/leaving/leveling changes the next expedition. Quantity is independent: one D4 per declared group, summed for matching D20 destinations. No individual monster HP discount for group size. Keep original monster assets and Essence associations.

Machine-readable profiles are stored in app/monster-profiles. Each defines baseAttributes (six scores), attributeIncreases (level-gated additive increments, cap 20), skills (ability keys), saves, abilities (minimum level, name, kind, description), and defenses. Only unlocked abilities apply. Proficiency = 2 + floor((L-1)/4). Profile-specific numeric overrides may be added after balancing. The shared baseline applies only where a profile supplies no numerical override. The VTT now loads these profiles through `app/client/scaling.js`, computes level-gated statistics, and uses the expedition builder to lock the level and sum committed D4 quantities. Ability descriptions remain DM-adjudicated unless an explicit runtime feature implements them.

All twenty monster profiles and associated lair runbooks are authored. Each preserves its original Essence association, artwork, token and map. Profiles 9–20 were completed under batch approval; their exact mechanics remain subject to playtesting. The JSON is descriptive data consumed by the VTT scaling engine; it does not automatically adjudicate every ability.

## Numerical overrides
Optional `scaling.hp` contains numeric `base` and `perLevel`: HP = base + perLevel × L. Optional `scaling.ac` contains numeric `base` and positive integer `levelDivisor`: AC = base + floor(L/levelDivisor). Missing overrides use the shared baseline. Zombie uses HP 20 + 12L and AC 8 + floor(L/3); Ghost uses HP 12 + 8L and AC 13 + floor(L/3), before shared Tricks. No executable formulas in profile data. The VTT loader must validate override values; other profile-specific statistics may be introduced in review. The current scaling engine implements these numerical overrides.

## Spellcaster overrides
Optional `scaling.dc` uses numeric `base` and positive integer `levelDivisor`; DC = base + floor(L/divisor). Optional `scaling.attacks.fixed` is a positive integer overriding Attack action count. Witch HP 10 + 8L, AC 11 + floor(L/3), DC 11 + floor(L/2), one attack or spell per action. Optional `spellcasting` declares ability, ascending budget rows (`level`, `maxSpellLevel`, `uses`), spell entries (`name`, `spellLevel`, `level`), concentrationLimit and sharedControlLimit. Select latest applicable budget row and filter spells by both level gates. The scaling engine selects the applicable budget row and filters eligible spells. The DM must track expenditure, concentration and shared control limits unless separately automated. See Witch note for campaign spell modifications.

## Weapon damage override
Optional `scaling.damage.dieSides` is a positive supported die size (e.g. 10); normal damage remains (1 + floor(L/4)) dice + H. Grim Reaper uses d10, HP 18 + 11L and DC 11 + floor(L/2), with baseline AC and attack count. Its scythe has 10-ft. reach and split damage types described in its profile. The scaling engine supports this damage-die override; the DM adjudicates reach and split damage types.
