---
campaign: "[00 Campaign Home](../00%20Campaign%20Home.md)"
type: "handout"
tags:
  - "dnd/handout"
  - "halloween-mansion"
  - "dnd"
  - "dnd/5e"
  - "campaign/halloween-haunted-mansion"
  - "audience/dm"
audience: dm
---
# Essence

**DM only.** Contains secret boss powers and adjudication. Reveal individual player powers as acquired; do not distribute this complete file.

> **Scaled version:** the Umbraeth Buffs below are the original high-level numbers. At the table, use [[Umbraeth Essence Powers]] (DM reference; never share the complete boss-power table).

> **Power lines:** under each Buff, the `Power:` line is the same power written for the tabletop, which applies it by itself to the hero who absorbed that Essence: what is always on is added to the hero's rolls and damage, and a once-per-day power is a button on that hero's own moves. Change a Buff and its Power line together.

To summon [[Umbraeth, Lord of Shadows|Umbraeth]], you must gather 5 unique, bottled Evil Essences. Each combination of essences dramatically changes Umbraeth, transforming him into a terrifying demon that embodies the specific evils the players have collected. This creates a highly dynamic and replayable encounter, as Umbraeth evolves based on the lairs the Devil's Die sends the players into, morphing to reflect the dark powers they’ve gathered throughout the campaign.

## Collection and corruption

- Alistair gives the party five empty Essence vials in the entrance hall and supplies additional empty vials as needed. Each defeated lair yields one Essence per committed Devil's Die roll. In every lair the Essence is trapped inside one painted object in the room (see the lair note); heroes can release it at any time during the visit, but nobody leaves until all of the lair's monsters are cleared. The reward follows the cleared lair; releasing the painted object is not a separate condition (ruling, design review 2026-12-15). Only distinct bottled types count toward the shared summoning total of five. Absorbed Essences are consumed and removed from the summoning inventory; duplicate bottles are spares. Continue rolling until five distinct types are bottled or ten expedition rounds are resolved at midnight. Each expedition round costs 30 minutes regardless of outcome or number of groups. The tenth round can complete the objective. Summon Umbraeth no later than midnight, then defeat him before dawn; failure at either deadline means the mansion claims the heroes forever.
- The party chooses a collector: any living eligible hero in the hall, not only a member of the group that earned the reward (ruling, design review 2026-12-15). The collector may voluntarily absorb the Essence without a roll, or attempt to contain it with a fixed **DC 15 Wisdom saving throw**. Success bottles it; failure absorbs it. A hero who already absorbed that type cannot absorb it again; assign an eligible collector, or bottle the duplicate without a save if no eligible collector is available (DM fallback to avoid blocking progression).
- Absorbed powers and their marks accumulate across different types, persist through rests and the final battle, and disappear when Umbraeth is defeated (a harmless cosmetic trace may remain). Existing once-per-day limits still apply. Identical powers cannot be absorbed twice by one hero.
- Corruption stages are descriptive only: 0 Uncorrupted; 1 Touched; 2 Marked; 3 Corrupted; 4 Consumed; 5 or more Ascendant. Describe only mutations consistent with the actual Essences; do not add mechanical penalties or new powers.
- At midnight Umbraeth draws an echo of each of the five unique bottled summoning Essences into himself, not their physical substance. Bottles remain with the heroes; absorbed powers remain active. Each bottle of a summoning type (including a spare) may be smashed as an action during the final fight, permanently destroying that copy and suppressing its associated boss power until the end of Umbraeth's next turn. Consumed Essences and extra copies grant Umbraeth no powers. This does not reverse summoning or change the original five-type selection.

### 1. Essence of Dread
![[Essence of Dread.webp|240]]

Monster: [[Banshee]]
Extracted from the haunting wail that embodies fear.

Buff: Permanent advantage on Intimidation checks.

Power: `{"advantage":{"checks":["Intimidation"]}}`

Visual Effect: Eyes become slightly haunted or hollow.

Umbraeth Buff:  Aura of Dread  – A 40 foot radius around Umbraeth causes creatures to be Paralyzed with fear if they fail a DC 23 Wisdom saving throw. Creatures within this aura are Frightened, and if they fail 3 saves in a row, they suffer 4d10 psychic damage and become incapacitated for 1 minute.

### 2. Essence of Corruption
![[Essence of Corruption.webp|240]]

Monster: [[Vampire]]
Drawn from the seductive and dark power of the undead.

Buff: Resistance to necrotic damage.

Power: `{"resist":["necrotic"]}`

Visual Effect: Skin becomes unnaturally pale, with dark veins visible.

Umbraeth Buff:  Corrupting Bite  – Umbraeth’s bite deals 10d6 necrotic damage, and the target's Strength and Dexterity are reduced by 1d4 for 1 minute. Those reduced to 0 in either stat become thralls of Umbraeth.

### 3. Essence of Frenzy
![[Essence of Frenzy.webp|240]]

Monster: [[Werewolf]]
Reflects the primal, uncontrollable rage within the beast.

Buff: Once per day, you can reroll a failed attack roll.

Power: `{"button":{"kind":"reroll","per":"day"}}`

Visual Effect: Slightly sharper teeth and nails.

Umbraeth Buff:  Blood Frenzy  – Umbraeth gains advantage on melee attack rolls against creatures that aren’t at full health. Critical hits allow him to regain hit points equal to half the damage dealt.

### 4. Essence of Decay
![[Essence of Decay.webp|240]]

Monster: [[Mummy]]
Symbolizes the rot and decay of those who refuse to rest in death.

Buff: Your attacks deal an additional 1d4 necrotic damage.

Power: `{"damage":{"dice":"1d4","type":"necrotic"}}`

Visual Effect: Fingers appear slightly withered or cracked.

Umbraeth Buff:  Rotting Touch  – Umbraeth’s melee attacks deal an additional 6d8 necrotic damage. Any target hit must succeed on a DC 22 Constitution saving throw or suffer the *Mummy Rot* curse, reducing healing magic effectiveness by half.

### 5. Essence of Suffering
![[Essence of Suffering.webp|240]]

Monster: [[Zombie]]
Reflects the pain and torment of a life prolonged unnaturally.

Buff: Advantage on death saving throws.

Power: `{"advantage":{"deathSaves":true}}`

Visual Effect: A faint, sickly aura surrounds you.

Umbraeth Buff:  Undying Resilience  – Umbraeth gains resistance to all non magical damage and can make a Constitution saving throw (DC 15) when reduced to 0 hit points to drop to 1 hit point instead, up to 3 times per encounter.

### 6. Essence of Terror
![[Essence of Terror.webp|240]]

Monster: [[Ghost]]
Captured from the unrelenting fear that the spirit brings.

Buff: Gain the ability to cast *Fear* once per day.

Power: `{"button":{"kind":"spell","spell":"fear","per":"day"}}`

Visual Effect: A ghostly shimmer clings to your shadow.

Umbraeth Buff:  Spectral Terror  – Umbraeth can phase through solid objects. Once per turn, he can also cause a creature to make a DC 22 Charisma saving throw or be possessed by his spirit for 1 minute.

### 7. Essence of Witchcraft
![[Essence of Witchcraft.webp|240]]

Monster: [[Witch]]
Drawn from the arcane and sinister magic that fuels dark sorcery.

Buff: Learn one additional spell from any school of magic (1st level or lower).

Power: `{"button":{"kind":"learn","maxLevel":1}}`

Visual Effect: Eyes sparkle with arcane energy.

Umbraeth Buff:  Dark Arcana  – Umbraeth can cast spells like *Finger of Death*, *Chain Lightning*, *True Seeing*, and *Disintegrate*. Additionally, he has advantage on all saving throws against magic.

### 8. Essence of Mortality
![[Essence of Mortality.webp|240]]

Monster: [[Grim Reaper]]
Represents the inevitable power of death and the soul's passage.

Buff: Once per day, you can stabilize a dying creature within 30 feet as a reaction.

Power: `{"button":{"kind":"stabilize","feet":30,"per":"day"}}`

Visual Effect: A subtle black mist surrounds you.

Umbraeth Buff:  Reaper’s Scythe  – Umbraeth wields a spectral scythe. Creatures reduced to 0 hit points by it must make a DC 22 Wisdom saving throw or be instantly killed, with their souls trapped by Umbraeth.

### 9. Essence of Madness
![[Essence of Madness.webp|240]]

Monster: [[Haunted Doll]]
Reflects the twisted, fractured mind, instilling terror through innocence warped.

Buff: Gain resistance to psychic damage.

Power: `{"resist":["psychic"]}`

Visual Effect: Eyes occasionally shift unnaturally.

Umbraeth Buff:  Mind Shatter  – Umbraeth’s presence warps reality. Any creature within 20 feet of him must succeed on a DC 22 Intelligence saving throw or suffer 3d10 psychic damage and become Confused as if affected by the *Confusion* spell.

### 10. Essence of Despair
![[Essence of Despair.webp|240]]

Monster: [[Headless Horseman]]
Symbolizes the endless search for what is lost and the despair it breeds.

Buff: Once per day, cause an enemy to be frightened of you for 1 minute.

Power: `{"button":{"kind":"condition","cond":"frightened","rounds":10,"feet":30,"per":"day"}}`

Visual Effect: Your voice takes on a faint echo of sorrow.

Umbraeth Buff:  Despairing Strike  – Umbraeth’s attacks cause mental anguish. Any creature hit must succeed on a DC 22 Charisma saving throw or have disadvantage on attack rolls and saving throws for 1 minute.

### 11. Essence of Annihilation
![[Essence of Annihilation.webp|240]]

Monster: [[Demon]]
Represents pure destruction and chaos, born from infernal realms.

Buff: Once per day, deal an extra 2d6 fire damage on an attack.

Power: `{"button":{"kind":"damage","dice":"2d6","type":"fire","per":"day"}}`

Visual Effect: Faint embers flicker around your hands.

Umbraeth Buff:  Infernal Annihilation  – Umbraeth’s attacks deal an extra 4d10 fire or necrotic damage. Once per round, he can release a burst of chaotic energy dealing 10d8 fire and necrotic damage in a 30 foot radius.

### 12. Essence of Undeath
![[Essence of Undeath.webp|240]]

Monster: [[Skeleton]]
Embodies the eternal, unnatural existence of animated remains.

Buff: Resistance to poison damage.

Power: `{"resist":["poison"]}`

Visual Effect: Your bones occasionally crackle with energy.

Umbraeth Buff:  Raise Undead  – Umbraeth can animate up to 10 skeletons or zombies within 120 feet. These undead remain under his control for 1 hour or until destroyed.

### 13. Essence of Malice
![[Essence of Malice.webp|240]]

Monster: [[Frankenstein's Monster|Frankenstein’s Monster]]
Represents the anger and hatred born from rejection and isolation.

Buff: Advantage on all Strength checks.

Power: `{"advantage":{"checks":["str"]}}`

Visual Effect: Muscles seem slightly overgrown or strained.

Umbraeth Buff:  Charged Malice  – Umbraeth’s attacks deal an additional 3d10 lightning or necrotic damage. If struck with a melee attack, the attacker takes 2d10 lightning damage in retaliation.

### 14. Essence of Torment
![[Essence of Torment.webp|240]]

Monster: [[Ghoul]]
Drawn from the never ending hunger and torment of the ghoul’s existence.

Buff: Advantage on saving throws against becoming frightened and resistance to necrotic damage.

Power: `{"advantage":{"saves":["frightened"]},"resist":["necrotic"]}`

Visual Effect: Dark circles under eyes, as if haunted by hunger.

Umbraeth Buff:  Tormented Hunger  – Umbraeth gains a hunger for flesh, dealing an extra 4d8 psychic damage with his attacks. Any creature he bites must succeed on a DC 22 Constitution saving throw or be Paralyzed for 1 minute.

### 15. Essence of Trickery
![[Essence of Trickery.webp|240]]

Monster: [[Goblin]]
Drawn from their mischievous and deceptive nature.

Buff: Gain the ability to cast *Invisibility* once per day.

Power: `{"button":{"kind":"spell","spell":"invisibility","per":"day"}}`

Visual Effect: A mischievous grin is often present.

Umbraeth Buff:  Master of Deception  – Umbraeth can create up to 3 illusory duplicates of himself as per the *Mirror Image* spell. These duplicates last for 1 minute and can be re cast as a bonus action.

### 16. Essence of Fear
![[Essence of Fear.webp|240]]

Monster: [[Scarecrow]]
Represents fear manifesting in the heart of those who witness its eerie presence.

Buff: Immunity to the frightened condition and supernatural fear effects.

Power: `{"immune":["frightened"]}`

Visual Effect: Your features become slightly more rigid and lifeless.

Umbraeth Buff:  Fearful Gaze  – Umbraeth can target one creature within 60 feet. That creature must succeed on a DC 22 Wisdom saving throw or be Frightened for 1 minute. A Frightened creature must use its turn to move away from Umbraeth.

### 17. Essence of Deception
![[Essence of Deception.webp|240]]

Monster: [[Sinister Clown]]
Drawn from the twisted, misleading facade that clowns present.

Buff: Gain proficiency in Deception if not already proficient.

Power: `{"proficient":["Deception"]}`

Visual Effect: Your smile becomes unnervingly wide.

Umbraeth Buff:  Illusions of Madness  – Umbraeth can cast *Phantasmal Killer* at will. Creatures affected must make a DC 23 Intelligence saving throw or be Confused and frightened for 1 minute, taking psychic damage each turn.

### 18. Essence of Mischief
![[Essence of Mischief.webp|240]]

Monster: [[Black Cat]]
Symbolizes bad luck, superstition, and the subtle workings of chaos.

Buff: Advantage on Sleight of Hand checks.

Power: `{"advantage":{"checks":["Sleight of Hand"]}}`

Visual Effect: Subtle cat like pupils in your eyes.

Umbraeth Buff:  Bad Luck Aura  – Creatures within 20 feet of Umbraeth have disadvantage on attack rolls, saving throws, and skill checks.

### 19. Essence of Harvest
![[Essence of Harvest.webp|240]]

Monster: [[Pumpkin-Headed Monster]]
Embodies the dark, sinister power of a cursed harvest.

Buff: Your critical hits deal an additional die of damage.

Power: `{"critDice":1}`

Visual Effect: Your skin has an orange tint, and your scent has a faint pumpkin spice.

Umbraeth Buff:  Harvest Reaper  – Umbraeth can summon a swarm of cursed pumpkin creatures once per round as a lair action. These creatures attack targets in the area, dealing 2d10 slashing damage each.

### 20. Essence of Regeneration
![[Essence of Regeneration.webp|240]]

Monster: [[Troll]]
Torn from the troll's endless hunger to heal and keep fighting.

Buff: Once per day, as a bonus action, you regenerate 1d4 hit points at the start of each of your turns for 1 minute (only while you have at least 1 hit point).

Power: `{"button":{"kind":"regen","dice":"1d4","rounds":10,"per":"day"}}`

Visual Effect: A faint greenish tint creeps into your skin, and small cuts close on their own.

Umbraeth Buff: Unending Regeneration – Umbraeth regains 20 hit points at the start of each of his turns. If he takes fire or acid damage, this does not work on his next turn.

A bottled Essence may be sacrificed to resurrect a dead hero through Alistair. Only losing the last bottle of a type reduces summoning progress. Confirmed death removes absorbed powers and marks; resurrection does not restore them. See [[Dungeon Master's Guide]].
