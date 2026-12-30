# Surroundings of a drawn room

A [drawn room](map-builder-draw.md) can say what is round it: open land, a ship's deck, a sunlit reef, the floor of the deep sea, a mine, a floating island, empty space. The DM picks it under **Surroundings** when making a room, or later under **The whole room**.

It does three things.

- **It gives you a start.** A new, empty room gets its ground and a few things. **Undo** takes them away. The art that suits the place comes first in the lists of floors, walls and things.
- **It sets the light without lamps and how high the room lies**, such as 30 feet below the sea. Both can be changed.
- **It tells the players.** Going there on a [region map](region-maps.md), they read what the place is like, and first of all when they come into water or out of the air. The region map says the same of each place they have found.

It has **no rules** of its own. Nobody drowns, freezes or falls because of it, and nothing is easier or harder to hit. The region map can [count breath and swimming](environment-rules.md) if you choose that. **For the DM** under the choice lists what is round a hero, underfoot, the weight, warmth and pressure, and how one gets about, so that you can decide what it means at your table. Without that choice only the light counts in play.

## What there is

| Where | Surroundings |
|---|---|
| On land | Open land, forest, mountain heights, desert, town street, inside a building, other side of the world |
| At sea | Coast and harbor, on a ship's deck, below a ship's deck, open sea |
| Under water | Sunlit reef, deep water, floor of the deep sea, flooded cave |
| Under the ground | Cave, mine, sea inside the world, fiery depths, upside-down world |
| In the air | Floating island, open sky |
| In space | Inside a ship or station, outside in space, ground of an airless world |

## Heights

Each room is a level of its own: a dive is a way from the room on the water to the room below. Heights inside a room count from its own ground, as always. The room's own height only says where it lies: above or below the sea, the ground, or the sea on the far side of the world. In space there is none. Nothing is measured from one room to another.

In the upside-down world one stands on the ceiling. In play that room is like any other: up is up for whoever is in it.

## For developers

`app/engine/environment.js` holds them, with the art and shapes each starts with. What an id describes stays the same from version to version, because rooms and exported campaigns name it: `environmentId` in the [drawing](map-scenes.md), and `around` in the released region map (`{ boardId: { environment, frame } }`). An id a server does not know is kept, and nothing is told of it. `zones` beside it are the [parts of the room](environment-rules.md#a-part-of-a-room) that are otherwise. A server older than this ignores `around`.

`app/tests/map-surroundings.test.js` travels a test world of 19 rooms, from a space station to the other side of the world and back, with no DM.

## Not there yet

- Rules for thin air, cold or weightlessness.
