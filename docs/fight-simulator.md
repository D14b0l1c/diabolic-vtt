# Fight simulator

How hard is a group of creatures? The simulator plays the same fight many times with dice and counts what happened. It takes creatures of any origin: a campaign's creature profiles, the free 5e monsters, homebrew stat blocks and profiles, and the Halloween scaling profiles. Each walks at its own speed; for a Halloween creature that is the `speed` line of its note, such as 20 feet for a Zombie.

It compares numbers. It does not foretell an evening: the heroes are a model with sensible habits and no magic items, on open ground.

## Running it

From the repository root:

```sh
node tools/fight_simulator.js --monster srd:ogre --count 2 --level 4 --heroes all
node tools/fight_simulator.js --monster my-monsters.json --level 6 --state tired
node tools/fight_simulator.js --campaign winter-wonderland --level 10 --per-hero 1.5
node tools/fight_simulator.js --campaign winter-wonderland --level 10 --series 4 --rests short
```

| Option | What it sets |
|---|---|
| `--heroes` | One to six, or `all` |
| `--party` | `balanced`, `martial` or `casters` |
| `--state` | `fresh`; `tired` (60% of the hit points, no spell slots, Action Surge or Second Wind); `depleted` (30%) |
| `--potions` | Healing potions each hero carries |
| `--play` | `app` or `rules`, see below |
| `--no-dm` | One or two heroes meet weaker creatures and a guardian strikes after its power, as at a table without a Dungeon Master |
| `--surprise` | `heroes` or `foes` lose their first turn |
| `--die`, `--divide`, `--round`, `--per-hero`, `--most`, `--count` | How many come, with the rules of `app/engine/encounter-spawn.js` |
| `--series`, `--rests` | Fights one after another, with rests `none`, `short`, `major` (a long rest before a fight marked major) or `needed`. In code also `places`: only where a fight's `rest` allows it |
| `--fights`, `--seed`, `--json` | How many fights, another set of dice, every number as JSON |

The same command always gives the same numbers, because the dice come from a seed. With 1,000 fights, a share of fights won is right to about 3 points either way.

## What is counted

Fights won; all heroes down at once; heroes knocked out during the fight and down at its end; deaths; average rounds and the 95th percentile; hit points, spell slots and healing potions used; how many creatures came and how often; damage a round on both sides; for fights one after another, how many parties are still going after each, and how many rests they took. After the table the tool lists what of a creature it does not play.

## How a fight goes

The order of combat of the System Reference Document 5.1:

1. **Surprise.** Whoever is surprised has no turn in the first round and no reaction before it.
2. **Places.** An open room of 16 by 12 squares. The heroes come in together, the creatures stand at least five squares away.
3. **Initiative.** One d20 for each hero and one for all creatures of a name. Ties go to the higher modifier, then by name, as in the app.
4. **Turns.** Movement, one action, a bonus action, and one reaction until the next turn. Leaving an enemy's reach draws an opportunity attack. Shooting beside an enemy has disadvantage.
5. **The next round**, until one side is down, for at most 30 rounds.

| Action | Heroes | Creatures |
|---|---|---|
| Attack | yes, with Extra Attack | yes, with Multiattack |
| Cast a Spell | yes; beside a bonus action spell only a cantrip | their saving throw powers; spells of a spell list are not played |
| Disengage | the rogue, as a bonus action | no |
| Help | stabilizing an ally who is about to die | no |
| Use an Object | a healing potion for a dying ally | no |
| Dash | no | when a creature reaches nobody |
| Dodge, Hide, Ready, Search | no | no: no simulated hero hides, so nothing has to search |

**`--play app`** (the default) lets creatures do what the app makes them do by itself: a power with a saving throw as soon as it reaches somebody, only one creature of a kind using it in a round, else all attacks with the first weapon on one hero, the nearest. What is left when that hero falls is lost. No legendary actions.

A long rest gives every Hit Die back, as in the app; with `rules` half of them.

**`--play rules`** lets them do what a Dungeon Master may: the weapons a Multiattack names, attacks that go on to the next hero, powers when they are worth the turn, powers with an attack roll, recharge, Regeneration, Magic Resistance, Legendary Resistance and legendary actions as attacks.

Not played in either: walls, cover, light and stealth, flying out of reach, prone, vulnerabilities to a material, and what a hit does beside its damage.

## In code

`app/engine/fight-simulator.js` reads no file and uses no clock. `creature(source, level, { heroes, speed })` takes any monster (`speed`: the speed line, for a profile that names none), `measure({ party, foes, fights, seed })` answers the counts, `series(...)` plays fights in a row. How many come is the business of `encounter-spawn.js` and what a creature's numbers are is the business of its profile and `monster-scaling.js`; the simulator only measures.

`tools/winter_attrition.js` is the older simulation behind the Winter Wonderland planning note. It has no places or initiative order, so its numbers differ.
