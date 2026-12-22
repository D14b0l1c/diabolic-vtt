---
visibility: dm-only
type: encounter-tables
---
# Corrupted Elf Encounters

How the [[Corrupted Elf]] turns up on the village roads: the dice, the tables, the elemental boundaries and what persists. Routes: [[Elf Routes]], [[Outer Circular Route]], [[Inner Star Routes]]. Numbers: [[Corrupted Elf Scaling]]. Status: proposed design (owner-approved planning recommendation 2026-12-15). The probabilities and tables are proposed homebrew and untested.

This is the explicit local mechanic that allows random events on the roads (see the shared rules in [[Area Events Index]]). It does not roll a destination, run a clock or reset anything: the heroes still choose where to go ([[Winter Wonderland Village]]).

## The table rolls

In the tabletop every roll on this page is made by the app (ruled 2026-12-22, `content/encounters.json`): when a group sets out on a road that takes the journey's roll, and the elves are placed as it arrives, their numbers set by the highest-level hero in the campaign. Nobody, the DM included, reads the result before then. After the reveal the DM may remove an elf or change it. The tables below are what the app follows, and what to roll at a table without it.

## When to roll

Roll once for each **journey**: from leaving a building (the Sanctum or one of the five districts) until arriving at a building. A road is a whole ring link, a whole star road, or the road from the Sanctum's door; crossings cut star roads into stretches and add no roll. The DM's travel map says when the roll is due. Do not roll each combat round, and do not roll each time an elemental boundary is crossed.

Where and how often (decided 2026-12-21, when the village paths were built to match the village picture, so that more stretches do not mean more fights):

- The journey's roll is made on its first road that is not cleared. A group it brings is met on that road.
- A road with a recorded surviving patrol: resume that patrol with its saved state. That is the journey's encounter; do not roll.
- The result stands if the party backtracks, changes road at a crossing or crosses a boundary during the journey.
- The next journey rolls afresh. A cleared road takes no roll and stays cleared.

A patrol keeps to its own road (or the Sanctum's forecourt). At a crossing it never turns onto the other road: a wandering or moving group walks along its road, a guarding group stands at the boundary or the crossing drawn on the road's map, and an ambush uses nearby cover.

The elf's form is not rolled. Geography decides it ([[Corrupted Elf#Transformation]]); the dice decide whether, how many, how they behave and, for the center, which element is dominant.

## d20: does an encounter happen?

| Roll | Outcome | Chance |
|---:|---|---:|
| 1–8 | No encounter | 40% |
| 9–12 | Environmental corruption event | 20% |
| 13–16 | Corrupted Elf patrol | 20% |
| 17–19 | Corrupted Elf ambush | 15% |
| 20 | Enhanced corruption encounter | 5% |

The environmental corruption event and the enhanced corruption encounter are written below, confirmed in the design review (2026-12-15). A patrol is met out in the open; an ambush is prepared against the party (see the behavior die).

### Environmental corruption event (d20 9–12)

A sign, not a fight. The DM reads a short atmospheric clue that fits the form the elves wear on that stretch of road (a hush and pale violet light for Spirit, wind-chimes and sudden quiet for Air, scorched stone and heat for Fire, gilded scraps and chain marks for Earth, rimed ice and a bitter chill for Water, all of them mingling in the center). The sign reveals the identified form's countermeasure ([[Corrupted Elf - Powers]]): a successful DC 12 Wisdom (Perception) or Intelligence (Investigation) check, made by any hero, links the sign to the form to expect on that stretch of road. A hero who has read [[The Five Faces of Corruption]] makes this check with advantage (that hero only, permanently, with no preparation or action; design decision, design review 2026-12-16). In the central region the DM picks one influence evident in the sign and reveals its countermeasure. A failure reveals nothing more. The sign is harmless (no damage, no penalty, no elf), and essential progress never depends on the check ([[Area Events Index]]). Confirmed in the design review (2026-12-15).

### Enhanced corruption encounter (d20 20)

For a fresh encounter, run it as a patrol or ambush, rolling the d4 and d6 below as usual, with one extra elf added, up to the cap in the d4 section. The group starts at full spell points ([[Corrupted Elf - Corruption Rules]]). A previously encountered patrol is not refreshed: it keeps its recorded spell points and other state. Nothing else changes: the numbers are those of [[Corrupted Elf Scaling]]. Confirmed in the design review (2026-12-15).

## d4: how many elves?

Roll the d4 for each fresh patrol, ambush or enhanced encounter. How the roll becomes a number of elves depends on the highest-level hero in the party.

| Highest-level hero | Roll | Elves |
|---|---:|---:|
| Level 1 or 2 | 1 or 2 | 1 |
| Level 1 or 2 | 3 or 4 | 2 |
| Level 3 through 20 | 1, 2, 3 or 4 | the number rolled, capped at one elf per hero |

The cap counts the heroes who enter that segment when the encounter is generated; heroes elsewhere do not count, and later arrivals or departures do not change the group (design review 2026-12-16). A fresh road roll of 20 (the enhanced encounter) adds one more elf, up to the same cap: two elves while the highest-level hero is level 1 or 2, one per hero from level 3. Every elf has full HP and its own state ([[Corrupted Elf Scaling]]).

Worked examples. Four heroes at level 5 roll a 4: four elves (the cap of four heroes allows it). Three heroes at level 5 roll a 4: three elves, because the cap is one per hero. Three heroes at level 1 roll a 4: two elves.

The roll applies only to fresh patrols, ambushes and enhanced encounters. A scripted story scene keeps the number of elves it states; never replace it with this roll.

## d6: what are they doing?

| Roll | Behavior |
|---:|---|
| 1 | Wandering |
| 2 | Guarding the route |
| 3 | Investigating magical activity |
| 4 | Hunting the heroes |
| 5 | Preparing an ambush |
| 6 | Moving toward another elemental region |

A 6 lets the heroes watch an elf change form before any fight starts.

## d6: the center's dominant element

In the central region the Convergence elves share one dominant influence.

| Roll | Influence |
|---:|---|
| 1 | Spirit — Despair |
| 2 | Air — Sorrow |
| 3 | Fire — Wrath |
| 4 | Earth — Greed |
| 5 | Water — Hatred |
| 6 | Perfect Convergence (the DM chooses one of the five) |

During a fight each Convergence elf rolls its own affinity d6 at the start of its turn ([[Corrupted Elf - Powers]]).

## Elemental boundaries

| Rule | Standard |
|---|---|
| Where | A fixed boundary on each route, set by the DM before play. By default just past the midpoint between two districts, toward the district ahead |
| Why fixed | One boundary for both directions of travel, not a change point that moves with the heroes |
| Center | Entering the central mixed-element region makes the elf Convergence at once, with a d6 for its first influence |
| In combat | A change can happen mid-fight; it is immediate, costs nothing and keeps the elf's whole combat state ([[Corrupted Elf#Combat state]]) |

Use the district's element for the form of an elf that is nearer that district than any boundary: Spirit by the Archives, Air by the Hall of Silent Bells, Fire by the House of the Hearth, Earth by the Grand Workshop, Water by the Starlit Reindeer Barn.

In the tabletop the boundaries are regions of each road map (between columns 20 and 21; on the Central Convergence map the crossroads around the Sanctum is Convergence and each road arm beyond it takes its district's element). An elf token that ends a move across one changes form by itself on the same token, keeping its hit points, conditions and effects; the DM's log gets the change and, for Convergence, the d6. A defeated elf (0 hit points) keeps the form it fell in. For a Convergence elf in initiative the tabletop rolls the affinity d6 at the start of each of its turns and writes it in the DM's log; players whose heroes are on that map and can see the elf read the change and the influence by name, never the die (design review 2026-12-16). On the elf's token card the DM can pick a form by hand or untick **Change form by region**, and move a boundary in the Map Builder's Regions.

## Regional threat

| Region | Form | Primary threat |
|---|---|---|
| Library approaches | Spirit | Advanced spellcasters and magical disruption |
| Bell Hall approaches | Air | Ranged attacks and displacement |
| Hearth approaches | Fire | High offensive damage |
| Workshop approaches | Earth | Physical combat and restraint |
| Reindeer Barn approaches | Water | Movement restriction and terrain control |
| Central convergence | Convergence | Unpredictable elemental adaptation |

The most magically advanced elves are around the Archives, where manuscripts and the Spirit element are strongest. Both route networks follow the same regional influences.

## Persistence

- Defeated patrols stay defeated. They do not respawn when the heroes return to the road, so clearing a route matters.
- A group the heroes retreat from keeps its state (current HP, spent charges and spell points, used powers, position on the route) if they meet it again.
- A form change never heals an elf or restores anything it has used.
- Design review (2026-12-16): a group never leaves its own road segment or the Central Convergence to follow the heroes onto another map. Its scaling lock is the one set when initiative was first rolled for it (the highest-level hero present on that map then) and never changes, even if the heroes return at a higher level. Nothing restores a surviving elf's HP, charges, spell points or used powers: not a hero rest, not days passing, not leaving the roads. Details: [[Corrupted Elf#Defeat, rewards and persistence]].
- Record each group on the route sheet: segment, elves, their current HP and form, and status.

## Running it (first-time DM)

1. Roll the d20 when the party enters a new segment. On 9–12 read the clue and call for the DC 12 check; on 20, for a fresh encounter, add one elf (up to the cap under the d4 table) and start the group at full spell points. On a later trip follow the rule under When to roll.
2. On a patrol, ambush or enhanced encounter, roll the d4 for the number (one or two elves while the highest-level hero is level 1 or 2; the number rolled from level 3, capped at one per hero) and the d6 for behavior.
3. Lock the scaling when initiative is rolled ([[Corrupted Elf Scaling]]) and set each elf's form from where it stands.
4. Describe the elf's look before the fight; say what the powers do before they are used. Telegraph delayed hazards.
5. Keep the countermeasures in view ([[Corrupted Elf - Powers]]): none needs a check, relic or manuscript except as stated.
6. If the party retreats, write down the state. If the elves are defeated, mark the segment cleared.

The mechanic works without Diabolic VTT; the tabletop needs only the dice, the form tables and a route sheet.

## Rewards

Confirmed in the design review (2026-12-15): Corrupted Elves drop no items, and the campaign advances by milestones, so there is no per-kill XP. Defeating an elf is its own reward: a safer road. The first actual elf encounter also brings Eldrivar's guaranteed gift of a manuscript ([[The Five Faces of Corruption]]).

## Not yet settled

- Encounter difficulty for each group size and level, and a check of each form's strongest three-round routine against the Challenge Rating planning estimates in [[Corrupted Elf Scaling]] (design review (2026-12-16)).
