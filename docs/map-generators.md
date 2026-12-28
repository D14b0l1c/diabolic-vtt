# Making a map

For the DM. On [the drawing page](map-builder-draw.md), **Make a map** lets the computer draw one. What it draws are ordinary floors, walls, doors, lights and things, so you change them like your own.

1. Make a new room on an empty board, or open one, and press **Make a map**.
2. Pick the kind of map and its choices, and press **Make it**. **Stop** ends it.
3. The board shows what it would become. Tick **Show the board as it is now** to compare. **Keep it**, ask for **Another one**, or **Leave it**. Nothing is saved before you keep it, and **Undo** takes it back in one step.

| Kind | What comes out |
|---|---|
| Continent or islands | A map to look at: seas, coasts, mountains, deserts, woods and rivers |
| Coast or countryside | Settlements joined by roads, with bridges, rivers, hills, beaches and cliffs |
| Village or town | Houses with doors, windows and furniture along two streets; a wall with gates if you like |
| Dungeon | Rooms, corridors, doors and stairs; extra corridors, also with secret doors |
| Cave or mine | Winding rock with ways in from the edge and pools; a mine has a track, props and a cart |
| Sea or sea bed | Reefs, sea bed and trenches at their own depths. The surface and the bed of the same number and board size have the same places to dive |
| Sky islands or asteroids | Islands with bridges, or rocks in empty space with landing places |

## Its number

The same number and choices give the same map on a board of the same size, so you can tell somebody a number. The number is kept with the room.

## Changing a part of it

- **Other furnishings** changes what lies about, the lights and the chests. Rooms and ways stay.
- **Choose an area**, drag over at least 6 x 6 squares and press **Make this area anew**. What lies wholly in it is made again and joined to the rest. Outside of it things stay, except that a rock wall running on may get other corners, furniture makes way for a new door, and lights may go or come back where there are very many walls. Stairs, dives, settlements and streets stay where they are.
- What you changed, added or took away yourself stays so, and so does everything on a locked layer. If that leaves a way in cut off, the page says so.

## What is checked

Every stairs, gate, mouth, landing and room of a new map can be come to on foot (in water, in space and between islands without bridges: by swimming or flying), and no locked or secret door is needed for it. In a wide dungeon that holds for a Large creature. If a throw of the dice comes to nothing the next is tried, up to 24 times; then the page says what was in the way. **Can it be played?** looks again later, when you have drawn walls of your own.

The names on the board (Stairs 1, West gate, Dive 2) are a help for placing spots on the [region map](region-maps.md); they are not put there by themselves.

## For developers

- `app/engine/map-generators.js`: `LIST` (the kinds and their choices) and `propose(scene, ask, kits, progress)`, which answers `{ commands, scene, record, counts, notes }`. `map-noise.js` has the dice, noise, outlines and ways, in whole numbers only; `map-reach.js` says which squares can be reached.
- The page runs it in `app/client/map-generator-worker.js`. The commands go to the server as any edit does and are checked as one.
- Rooms, furnishings and chests take their dice from streams of their own, so one never changes another.
- The drawing keeps how it was made in `generated`: `{ generator, version, seed, params, things?, try?, parts?, size, free, spots, packs }`. What is drawn does not depend on it: a room opens and plays the same when its generator has changed. Then only the whole map can be made anew.
- **When you change what a generator draws, raise its `version`.** `app/tests/map-generators.test.js` holds the fingerprint of some maps and fails otherwise.
