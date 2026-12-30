# What water and empty space do

[Surroundings](map-surroundings.md) say what a drawn room is like. On the [region map](region-maps.md) the DM can also choose that they count. Until then nobody drowns, and the DM decides what happens.

Choose under **Rules** on the region map page, for the whole region map:

| Under water and without air | What happens |
|---|---|
| Say what it is like, no rules | Nothing. This is how every region map starts |
| Count the breath and warn | The hero's player reads how long the breath lasts, when half is gone, and when it is used up. The rest is the DM's |
| Count the breath, and act when it is gone | The same, and then the hero falls to 0 hit points. Nobody can take a way that lasts longer than their breath. In a fight, swimming takes twice the movement |

The numbers are those of the SRD 5.1. A breath lasts 1 minute and 1 more for each point of the Constitution modifier, at least 30 seconds. After that a hero stands for as many rounds as the modifier, at least one. A foot of swimming takes 1 foot more, 2 more on difficult ground; not for a hero with a swimming speed.

## Whose breath is spent, and when

Each hero has a time of their own, because the party can be split. These move it on, once each:

- a way that takes minutes, and a ship's journey for everybody aboard;
- a round of a fight in that room, 6 seconds;
- a short rest (1 hour) and a long one (8 hours). Nobody can rest where they cannot breathe;
- **Let it pass**, which the DM presses under **Region map**.

The clock on the wall never counts. On a way from air into water, or back into air, the breath is spent only by what comes after it.

## Who can breathe

- Everybody, in a room or a part of a room with air.
- Whoever has the spell Water Breathing on them, under water.
- Whoever took a way on which they get something to breathe with, or a suit. They have it until they are back in the room they got it in.
- Whoever the DM ticks under **Region map**.

## A part of a room

A flooded cave can have an air pocket, and a cabin in space is not empty space. On the drawing page choose **Area**, pick what it is there, and drag over the squares: dry, in the water with the head above it, under water, or empty space. It counts there and nowhere else. Where two overlap the one with the higher order counts; the newest starts on top. It can be limited to some heights, such as below 0 feet. Two that disagree at the same order cannot be put in the game.

Swimmers and those who drift have [a height of their own](swimming-and-drifting.md) in the room.

## Airlocks

**Airlocks** on the region map page names two doors of a room of which only one can stand open. A way can also wait until a door is shut. Only the DM, changing the doors in the Map tab, can open both.

## Ships

A place with a room in it can sail: choose it on the region map page and press **Let it sail**. Name its harbors and mark the helm. Give each way ashore the condition that the ship lies at one of them.

A hero at the helm chooses where to go. The rooms aboard stay what they are and nobody in them moves, so whoever is on board comes along. A yes to going ashore counts for nothing once the ship has left. It does not sail during a fight aboard.

## Conditions of a way

Besides a door and a place that has been found: only for those with a swimming speed, for those who can fly, or for those who can breathe where it leads. On a way taken together this goes for each of them.

## For developers

`app/engine/environment-rules.js` counts breath and time, and `environment.js` says what is round a spot (`at`). Both are pure. What the game keeps is `atlas.heroes`, `atlas.vessels` and `atlas.rounds` of the saved game. The drawing has the kind `zone` ([format](map-scenes.md)), and the region map the optional `rules`, `vessels` and `airlocks` (`atlas.js`). `app/tests/environment-rules.test.js` plays an airlock, a walk in space and a ship.

## Not there yet

- Cold, heat, pressure and weightlessness have no rules, and currents move nobody.
- Fighting under water is as on land.
- Monsters neither hold their breath nor swim slower.
