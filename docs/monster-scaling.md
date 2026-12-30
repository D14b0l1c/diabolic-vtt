# Monster scaling and encounters

Any monster can follow the party's level: one of the free rules, a campaign's, a homebrew collection's, or one you made. It is off until you turn it on, and the monster itself is never changed. How strong a monster is and how many come are two separate things.

## For the DM

**Combat tab → Scaling and difficulty.** The settings are for this saved game, or for the map on your screen alone. A map's settings go before the saved game's, and those before the campaign's.

- **Scaling** is *off, except for monsters made with scaling* until you choose. *On, with my settings* uses everything below. *Off for every monster* also ignores what a monster's maker wrote. The Halloween and Christmas monsters keep growing with the party as they always did, until you give one numbers of your own.
- **Difficulty** changes how many come, hit points and damage. Armor class, attack bonus, save DC and the number of attacks stay.

  | | Story | Standard | Hard |
  |---|---|---|---|
  | How many come | 75% | 100% | 125% |
  | Hit points | 80% | 100% | 115% |
  | Damage | 80% | 100% | 110% |
  | At most, per hero | 1 | 1.5 | 2 |

  You can change each number. They multiply each other, and they are a start: they still have to be tried in play. The limit is rounded up for the whole party and holds where a monster has no limit of its own; a limit written for a monster, an exact number and a boss go before it.
- **One monster:** choose it, then **Fill in recommended numbers** and change what you like. The numbers are worked out from the monsters of the free rules (SRD 5.1). A number goes on until the next level that has one; nothing between two levels is made up. An empty box leaves the monster's own number, and `original` goes back to it from that level on.
- **Its token card → Change its numbers** changes one creature now. Damage it has taken stays.

A creature takes its numbers when its fight begins, or when you build the encounter, and keeps them: through a restart, another level and other settings. Scaling never heals, raises or gives back a used power.

**Combat tab → Build an encounter.** Add any mix of monsters. Each kind has its own rule for how many come, with the exact chances for your party. The server rolls when you press **Build this encounter here**, and tells you the dice in your secret chat.

**An encounter that waits on a map.** Below it, **Save as this map's encounter** keeps the mix, its rules and its difficulty for the map on your screen. It comes by itself when the first heroes get there, or only when you build it. One that comes by itself:

- comes once, takes the place of what the campaign's own table rolls on that map, and also comes when the game is played without a DM;
- grows when a hero gets there later: that hero's dice are rolled too, up to the limit for all of them. An exact number and dice for the whole group stay as they are;
- does not come while **Monsters and fights come by themselves** is off, like every other encounter.

**For every new game of a campaign:** in a Create session, open **Map tab → Map encounter**, or **Creator → Encounter → Monster scaling**. What you set there is the campaign's, and every new game starts with it. From a game you play, the last step of **Add or change** offers **Monster scaling and encounters**, to put this game's into the campaign.

## For a monster's maker

The [Monster Builder](monster-builder.md) has a **Scaling** tab. What you fill in there goes with the monster, into campaigns, games and files, and counts wherever scaling is not switched off. **Save this scaling as a file** and **Use a scaling file** take it from one monster to another.

## The format

`scaling` in a monster's data (or in a [creature profile](campaign-authoring.md#creature-profiles)):

```json
{ "schemaVersion": 1, "enabled": true, "method": "level", "minimumLevel": 1, "maximumLevel": 20, "missingValuePolicy": "inheritBase",
  "scalableProperties": ["maxHp", "armorClass", "attackBonus", "damageDice", "damageModifier"],
  "levels": { "5": { "maxHp": 24, "armorClass": 14, "attacks": { "scimitar": { "attackBonus": 5, "damageDice": { "count": 2, "sides": 6 }, "damageModifier": 3 } } } } }
```

- `method`: `fixed`, `level`, or `budget` (the hit points of one monster for each hero are shared among all that come; more of them than heroes each hit less hard).
- The properties: `maxHp`, `armorClass`, `attackBonus`, `damageDice`, `damageModifier`, `saveDc`, `abilityScores`, `multiattack`, `specialAbilities`, `spellcasting`, `movementSpeed`, `legendaryActions`, `legendaryResistances`, `regeneration`. A value counts when its property is in `scalableProperties` and the value is there. 0 is a value; null is the original again.
- A level is `"5"` or a band `"5-9"`; a band's numbers go on after it too.
- Attacks and powers go by their `id`, or by their name in small letters with hyphens. One the monster does not have is refused: scaling never adds any.
- `attackBonus`, `damageDice` and `damageModifier` beside `attacks` are for all of them. `saveDc` moves every save DC of the monster by the same amount, so that they keep their distance from each other; `specialAbilities.<id>.saveDc` sets one.
- Numbers only. There are no formulas, and nothing in a file is run.

Settings (`content/scaling.json` of a campaign; the saved game keeps the same): `{ schemaVersion: 1, mode: "authored" | "custom" | "off", difficulty, presets, monsters: { "<monster id>": { mode, scaling, spawn } }, encounters: { "<map name>": { entries: [{ monster, spawn, fixed }], difficulty, start: "arrive" | "dm" } } }`. An encounter has 12 kinds of monsters at most; the saved game's goes before the campaign's for the same map. Monster ids: `srd-5-1:monster:goblin`, `hb-<collection>:monster:<id>`, `campaign:monster:<name>`.

### How many come

```json
{ "schemaVersion": 1, "spawn": { "mode": "dice", "dice": { "count": 1, "sides": 4 }, "rollPer": "hero", "divisor": 2, "divide": "total", "rounding": "floor", "minimum": 1, "maximum": { "type": "perHero", "count": 1.5 } } }
```

`rollPer` is `hero` or `group`. `divide` is `total` (the dice are added, then divided) or `each` (every die is divided and rounded by itself, as the campaigns' own encounter tables do). `rounding` is `floor`, `ceil` or `round`. `maximum` is `none`, `fixed` or `perHero`; per hero it may be a part of a monster, which is rounded up for the whole party. It may have `levels`: `{ "5": 2, "11": 3 }`. An exact number is `{ "mode": "fixed", "count": 3 }`.

A campaign's own encounter tables (`content/encounters.json`) can hold such rules for some levels, in a list `spawn` beside `tables` for the whole file, or in one table, which then counts instead of the file's:

```json
"spawn": [ { "levels": "1-3", "schemaVersion": 1, "spawn": { "mode": "dice", "dice": { "count": 1, "sides": 4 }, "rollPer": "hero", "divisor": 2, "rounding": "floor", "minimum": 1, "maximum": { "type": "perHero", "count": 1.5, "levels": { "1": 0.5, "2": 1, "3": 1.5 } } } } ]
```

A level in none of them keeps the table's own dice. A rule that cannot be read is said in the server's window and left out. What a DM sets for a monster goes before the campaign's rule, and a difficulty's count and limit apply to it. A creature that keeps to an area, and a guardian of which there is exactly one, follow no rule. A hero who comes later brings their share only up to what the rule lets come for everybody counted.

## Where it is in the code

`app/engine/monster-scaling.js` reads and resolves a scaling profile, and holds the difficulties (`PRESETS`). `app/engine/encounter-spawn.js` is the dice: `validate(raw).spawn`, `roll(rule, { heroes, level, times, most }, die).count`, `preview(rule, ...)`. Both are pure and used by the server and the screens. `resolve` answers an ordinary creature profile, which the combat rules use like any other. The saved game keeps it in `scaledCreatures` under its hash, and the token names it in `scaled`; players are sent neither. It needs no table of its own in the database.
