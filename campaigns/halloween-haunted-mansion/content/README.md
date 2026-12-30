# Halloween Haunted Mansion room data

These files give the tabletop its Halloween colors and help the DM run lairs. Use the [lair notes](../Locations/00%20Haunted%20Mansion%20Locations.md) for the full rules. The DM decides when to call for checks and when to apply their results.

| File | What it does |
| --- | --- |
| [Theme](theme.json) | Sets the campaign colors after you join |
| [Room checks](room-checks.json) | Offers ability checks and saving throws for each lair |
| [Room scenes](room-scenes.json) | Provides player descriptions, DM summaries, damage dice and arrival positions |
| [Map exits](map-exits.json) | Each lair's way back to the hall: a player who walks a hero out goes there. The hall's numbered doors are not linked |
| [Room materials](room-materials.json) | What belongs to each map: the DM's screen shows only that map's materials |
| [Trick-or-Treat tables](candy.json) | Looks up candy outcomes and tracks heroes' Treats and the party's Tricks |
| [Counterplay](counterplay.json) | Gives the DM step-by-step checklists for eight lairs |
| [Rules catalog](rules-catalog.json) | The campaign's own items for the character builder: the Treats and Tricks of the candy tables |
| [Collection](collection.json) | What the notes have, for the content collection in the database, by the categories of the 5e rules. See [the collection](#the-collection) |
| [Game start](game-start.json) | What a new game starts with: the DM's sheets for Alistair Drevan and Shadeclaw, and their tokens in the hall |
| [The night with no DM](no-dm-night.json) | What the table says and does by itself when nobody is the DM: the welcome, the die, the Essences, the clues, the clock and the endings |
| [Villain powers](villain-powers.json) | What each Essence used for the summoning gives Umbraeth in a final fight the table runs by itself |
| Map configurations (`map-configs/`) | One file for each of the 21 maps (walls, doors, lights, ambient light and terrain as fractions of the picture) |

[Dungeon Master's Guide (spoilers)](../DM%20Secrets/Dungeon%20Master%27s%20Guide.md) · [Start screen and themes guide](https://github.com/D14b0l1c/diabolic-vtt/blob/main/docs/start-screen-and-themes.md)

<details>
<summary>File formats and table behavior (DM spoilers)</summary>

## theme.json

The campaign's colours: version 1, an optional `name` and `colors`, each a hex colour for one of the tabletop's colour names (see the app's start-screen and themes guide). The tabletop shows them once a player or the DM has joined; the join screen keeps the app's own colours. This campaign keeps its Halloween look: pumpkin orange `#ff7a1a` for buttons and highlights on deep purple-black (`#120d16` page, `#1d1624` panels, `#3a2c44` lines), parchment text `#eee6d8`, lavender-grey hints `#a898b4`, amber `#ffb020` and blood red `#b3122e`.

## room-checks.json

Version 1, keyed by lair map name. Each row has a label, kind (check or save), default ability, optional skill alternatives, difficulty, trigger, success and failure text. Difficulty is a tier for the locked expedition level L (easy 10 + floor(L/4), medium 12 + floor(L/3), hard 14 + floor(L/2)) or a fixed number, or `monster`: the save DC of the room's lair monster at L, from its profile (10 + floor(L/2) for most, 11 + floor(L/2) for the Demon, Grim Reaper, Haunted Doll, Scarecrow, Sinister Clown and Witch). H = ceil(L/2). When a skill is chosen its normal ability is used, unless the row sets `fixedAbility` (Blood Waltz uses Dexterity for either skill). Rows under `*` are offered in every lair (bottling an Essence).

The 108 rows cover the checks and saves the lair notes state with a difficulty, including each lair's repeat-visit trap where the note gives one and the check that releases the lair's Essence ("Release the Essence"). Five lairs release their Essence with a plain action and no roll (ruling, design review 2026-12-17), so they have no such row: 12 (scatter the seated skeleton's bones), 13 (lift the heart once the north-west switch is grounded), 15 (open the chest), 16 (cut the sack open) and 20 (break the pot with fire or acid). The 23 twist rows (20 saves and three checks) give `monster` as their difficulty; their trigger names the twist's d6 result, and the DM uses a row only when that twist was rolled. The DM confirms the trigger, repeat-visit eligibility, advantage and consequences. Nothing is rolled or applied automatically.

With no DM a hero's search rolls a room's checks by itself (design review 2026-12-23). Only what a look round can find is rolled: the check that finds the lair's Essence, and the bear trap and open grave a careful hero can spot. Those rows carry `say`, the line the players are told. Every other check row has `search: false`: it belongs to a moment of its own (a twist, a repeat visit, an object a hero must work) and stays in the DM's list. An Essence found this way is told to everyone; it is awarded when every monster is down, found or not.

## room-scenes.json

Version 1, keyed by lair map name. Each room may have `player` (one line shown to players in that room, with no numbers or secrets), `dm` (a short summary for the DM), `rolls` (damage dice the room's own traps and twists use, written with H), and `arrival` (where arriving heroes stand, as fractions of the map image from 0 to 1: `x` preferred columns measured across the width, `y` first and last row measured down the height; never above 1). A room under the open sky has `ground`: `outdoors`, and the Troll Cave has `ground`: `cave`: with no DM a hero may look for tracks there (the courtyard, the hunting grounds, the graveyard, the crossroad, the field, the pumpkin patch and the cave; the hall and the stable are indoors). Rooms without an entry behave as before.

The hall (00 Start) also has `villain`: the middle of the villain's 2 by 2 token as fractions of the map, at the altar on the central rug (columns 14–15, rows 11–12, just north of the altar token at column 14, row 13). The villain's encounter and the Fifth Toll place him there, hidden.

## candy.json

Version 1. The Trick-or-Treat tables of [Trick-or-Treats handout](../Handouts/Tricks-or-Treats.md) as rows the tabletop reads: `treats` and `tricks`, each row a d20 range (`lo`, `hi`), the candy's `name`, what it changes (`stat`: str, dex, con, int, wis, cha, speed, ac, attack, crit; `random` for Rotten Trick, which takes a d6) and by how much (`delta`). A d4 of 1 or 3 picks the Trick table, 2 or 4 the Treat table; the hidden opening reward rolls Treats with no d4. The tabletop keeps each hero's Treats and the party's shared Tricks; the DM applies them as [Candy Adjudication](../Story%20%26%20Rules/Candy%20Adjudication.md) says.

## counterplay.json

Version 1, keyed by lair map name. The DM's counterplay checklist for the eight lairs whose counterplay is completed one step at a time: the Skeleton nameplates, the Demon's furnace seals, the Frankenstein circuit switches, the Headless Horseman's plaques and bridle, the Ghoul's pantry tins, the Troll's sour stew jars and pot, the Doll House threads (or the music box) and the Pumpkin roots. Each lair has a `title`, its `steps` (`id`, `label`, optional `after`: steps that must be done first, and `round`: a step that holds for one round of the fight only, as one Ghoul distracted per round), `complete` (each list is one way to complete it; none for the tins, which are only counted), optional `counted` (the steps counted in "n of m"), the `noun` for that count and `done`: what completing it does, as the lair note says. The tabletop shows the DM the box for the room on screen, keeps the ticks for the lair's current visit (a repeat visit starts fresh) and clears them with a campaign reset. It applies nothing: the DM applies the effect. Players never see it. The Scarecrow's Lantern Trail, traps, twists and every other situational rule stay with the DM and the lair notes.

## no-dm-night.json

Version 1. Used only while no DM is connected (a DM who joins takes the night back in hand). `host` is who speaks, `hall` the map the night starts and ends on, and `die` where the Devil's Die stands on it (`x` and `y` as fractions of the map, with a `title` and `note` for its pin). `bottle` names the saving throw (`ability`) that picks who carries a won Essence: the hero in the hall with the best bonus. Nothing is rolled and its `dc` is not used; leave it out and the first hero standing in the hall carries the bottle. `opening` is told to each hero who enters the hall, `clues` are the five clues in order, `hours` are lines for the clock by number of rounds played, `words` are the short lines of the table (`{hero}`, `{essence}` and `{count}` are filled in), and `endings` are the words of victory, midnight, dawn and defeat.

How the night goes: each hero is welcomed and rolls a first candy. When every hero on their feet stands within two squares of the die, the table rolls it: the door is told to the players, the number of creatures and the twist number are rolled out of sight and are new in every game. The lair behind the door is filled with its own creature at the heroes' average level. When the creatures are beaten and the heroes have walked out, the lair's Essence is always bottled, with no roll, and the hero in the hall with the best save carries it. That hero's player may use it (the hero takes its power and the bottle is consumed) or store it; a hero holds the power of one Essence. A hero who died is brought back for one bottle, a spare one first. Each new count of different bottled Essences gives the next clue and one level to every hero. Heroes who won roll a candy and take a short rest, and the clock strikes once. A lair that was lost costs its round and brings nothing. With five different Essences bottled, gathering at the die wakes the master of the house; with fewer after ten rounds the night ends at midnight.

Also done by the table (rulings of 2026-12-23, written out in [Umbraeth Essence Powers](../Villain/Umbraeth%20Essence%20Powers.md) under "Fights the table runs"): a torch for a hero who cannot see in a pitch-dark lair, the lair's twist in round 2 and its hard trap in round 3 (their saves are the lair's entries in room-checks.json with `dc` "monster" and "hard"), groups the players choose themselves (each with its own door and its own fight), a group with nobody left standing carried back to the hall, the rests of the night, Alistair's hints by trust and his and Shadeclaw's help in the final fight. For these the file has more `words` (`torch`, `twist`, `trap`, `wiped`, `woke`, `claimed`, `shortRest`, `longRest`, `hint`, and `now.wait` for a hero waiting in the hall), `hints` (for each lair, up to two things Alistair says about it: one when he trusts the heroes, two when he is devoted) and `aid` (the lines of the `host` when he ends a condition, lets in the light, joins, is made to blast and falls, and the `companion`'s `name` and his lines when he guards a hero).

Still not done by the table: the lairs' own counterplay steps, and trust earned by roleplay (it changes only by the choices on Alistair's cards). A DM can join at any time to run those.

## villain-powers.json

Version 1, keyed by Essence. Used once the toll has rung, for the five Essences the villain was summoned with, when the table runs his fight (no DM). `shape` is the public line of his taking shape (`{name}` is filled in) and each Essence's `form` is what the heroes see of it; no number is told. Each Essence has the name of its `power` and what the table plays of it: `move` (the heroes' saving throw `save`, `feet`, and `dice` with a damage `type`, a condition `cond`, or both; `half` on a success, `area` for everyone in reach, `targets` for a number of heroes, `once` for one use), `rider` (more damage on one hit each round; with several, they take turns), `heal` (health back when the rider lands), `ranged` (an attack from afar), `reach` (feet added to his claws), `regen` (health back at the start of his turn) and `returns` (how often a Constitution save of 5 + the damage keeps him at 1 hit point). A value may be one number or three for his tier (levels 1–4, 5–10, 11–20); in dice and amounts H is half his level rounded up and L his level. Health given back in one round never passes L, 2L or 3L by tier.

An Essence may also give `frenzy` (his first claw of a turn against a wounded hero is rolled twice; `heal` then comes on a critical hit), `strike` (one hit a round also asks a saving throw `save`, or the hero has the condition `cond` for a round), `summon` (a `monster` of this campaign rises beside him, `uses` times, one at a time), `copies` (false shapes that may take a blow instead of him) and `luck` (the first attack on him each round from within `feet` loses a `die`).

The powers and their tiers follow [Umbraeth Essence Powers](../Villain/Umbraeth%20Essence%20Powers.md); every one of the twenty is played. In a fight the table runs, the amounts are held to the fair-fight limits written there under "Fights the table runs". A `rider` may also ask a saving throw (`save`) or the hero has a condition (`cond`, by tier) for a round; `back` is what a close hit on him costs the hero once a round (`dice` by tier, `type`, `save` for half); `weapons` says by tier whether plain weapons do half damage; `stops` lists the damage types that stop his `regen` for a turn. A hero can smash a bottled vial of a summoning kind at him to stop its power until the end of his next turn. Left to a DM: the lowered maximum of Rotting Touch, and a possessed hero's own attack (Spectral Terror is played as a blow and one charmed round).

</details>

## Things on the maps

`map-things.json` places the lair objects on the squares their room notes give, for a hero next to one to read and take. Objects found by a search, a trap or a puzzle check start hidden until the DM shows them; each has a `find` number (10), so with no DM a hero's search beside it turns it up. It also holds the player-safe line of Alistair's and Shadeclaw's cards and the questions a hero can ask them in the hall: three for Alistair, two for Shadeclaw, each answered in one short line. `game-start.json` stands the two of them beside the grandfather clock, so a new game has them to click. Alistair's pocket watch is a gift, so it is not placed.

## The collection

`collection.json` is what the database has of this campaign beside its monsters. Each entry names the file it comes from in `from`, and says in `effects` what it gives or takes. The tabletop does not read it: it plays from the other files here. After changing a number in one of them, change it here too; `app/tests/campaign-categories.test.js` says where they differ. Then raise the campaign's version in `app/engine/built-in-packs.js`.

| In the rules | Kind | What |
|---|---|---|
| Magic items | `magic-item` | The 11 Treats, which are used up; the 20 Essences, for the DM only |
| Features | `ability` | Umbraeth's 20 powers; three aids and the Sacrifice of Shadeclaw; three things Alistair does in the final battle |
| Traps | `trap` | Every trap and hazard of the lairs that rolls damage, a condition or a loss, from `room-checks.json` |
| NPCs, equipment | `npc`, `item` | Umbraeth and Mara; the vial, the keepsakes and the props (from the other files) |
| Not in the rules | `mechanic` | The 11 Tricks, corruption stages, bottling and spending Essences, milestones, trust, the clocks, and what counterplay and twists change in a lair |

- Treats, Tricks and Essences were of the kind `item` in version 1.1.0. Those entries are still made from `rules-catalog.json`, so a game or a file that names `halloween-haunted-mansion:item:candy-of-strength` finds it. The entry of the right kind names it in `replaces`, and lists have only that one.
- The notes give no rarity for candy and Essences, so none is written.
- Every entry of `collection.json` but the Treats and Tricks is `dmOnly`.
