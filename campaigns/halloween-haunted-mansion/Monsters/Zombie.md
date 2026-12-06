---
campaign: "[[00 Campaign Home]]"
type: "monster"
tags:
  - "dnd/monster"
  - "halloween-mansion"
  - "dnd"
  - "dnd/5e"
  - "campaign/halloween-haunted-mansion"
  - "audience/dm"
  - "halloween-mansion/zombie"
cr: 0.25
creature: "Medium Undead, Neutral Evil"
ac: 8
hp: 22
speed: "20 ft."
lair: "[[04 Zombie Graveyard]]"
essence:
  - "Essence of Suffering"
image: "[[Zombie.webp]]"
audience: dm
---
# Zombie

![[Zombie.webp|320]]  ![[Zombie token.png|120]]

**Lair:** [[04 Zombie Graveyard]] · **Drops:** Essence of Suffering (see [[Essence]])

*Medium Undead, Neutral Evil*

| AC | HP | Speed | CR | XP |
|---|---|---|---|---|
| 8  | 22 (3d8+9) | 20 ft. | 1/4 | 50 |

| STR | DEX | CON | INT | WIS | CHA |
|---|---|---|---|---|---|
| 13 | 6 | 16 | 3 | 6 | 5 |

- **Senses:** Darkvision 60 ft., Passive Perception 8 
- **Languages:** Understands the languages it knew in life but cannot speak
- **Damage immunities:** Poison
- **Resistances:** Necrotic 
- **Condition immunities:** Charmed, Exhaustion, Frightened, Paralyzed, Poisoned 

## Traits

- **Undead Fortitude** — If damage reduces the zombie to 0 hit points, it must make a Constitution saving throw with a DC of 5 + the damage taken unless the damage is radiant or from a critical hit. On a success, the zombie drops to 1 hit point instead.
- **Relentless Hunger** — If the zombie starts its turn within 30 feet of a living creature with 0 hit points, it automatically moves toward the nearest downed creature and attempts to bite it.

## Actions

- **Multiattack** — The zombie makes two attacks: one with its slam and one with its bite.
- **Slam** (attack_tohit: +3; attack_damage: 1d10+2; attack_damagetype: bludgeoning; attack_range: 5 ft.)
- **Bite** (attack_tohit: +3; attack_damage: 1d8+2; attack_damagetype: piercing; attack_range: 5 ft) — If the target is a humanoid, it must succeed on a DC 12 Constitution saving throw or contract Zombie Rot. The target cannot regain hit points while afflicted with Zombie Rot and takes 1d4 necrotic damage at the start of each of its turns. The disease can be cured with a lesser restoration or remove curse spell.
- **Lair Actions** — If the zombie is part of a necromancer’s lair or an undeadinfested area, it can use the following lair actions on initiative count 20 (losing ties): Rising Dead: The zombie can animate corpses in the lair. 1d4 zombies rise from nearby corpses and join the fight, acting on the zombie’s initiative count.
