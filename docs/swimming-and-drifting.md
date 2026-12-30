# Up and down in one room

In a drawn room of the [region map](region-maps.md) that is under water, has water in it, or lies in empty space, everybody has a height of their own. A diver is below the boat, not beside it. Rooms that are neither stay as they were, and so does every other map.

## Going up and down

Press your token. Its card says **Swimming at -15 ft** or **Drifting at 40 ft**. Use **Up 5 ft** and **Down 5 ft**, or type a height and press **Swim** or **Drift**. **To the bottom** goes to the floor. Heights are feet above the room's own 0, as a flying height is. Nobody needs a flying speed for it.

- Water ends at its surface. In a room 30 feet below the sea that is 30 feet up. A swimmer comes up to it and no further.
- A bridge, a sheet of ice or a ceiling stops whoever comes from below. From above one lands on it. Every foot of the way counts, so nothing is passed through.
- In a fight, a player's own turn pays for the way up or down, like any other movement. With the rule "Count the breath, and act when it is gone", it costs twice as much without a swimming speed.

## Moving across

- A move keeps the height. From the shore into deep water a hero swims at the surface and does not fall to the bottom. From a pier 10 feet up or higher it is a fall, as far as the water.
- Out of the water one walks ashore where the ground is at most 5 feet higher. Deeper down the ground is in the way, and the card says to go up first. The DM can move a token there all the same.
- A low wall is passed at the height of its top or above it. This also goes for flyers in a drawn room. A wall without a height reaches all the way up.
- Leaving the side of the water in the air is a fall, once.

## Who sees and reaches whom

- Creatures under the water are not shown to a player whose hero has their head above it, nor those above to a diver, unless they are within 5 feet. They are not sent to that screen at all. No fight starts with a creature nobody can see. Heroes and their companions always see one another.
- Sight, light, cover and areas count heights as they do for flyers. Weapons and spells count the longer of the way across and the way up. A creature next to a hero but 15 feet above swims down before it can bite.
- The picture of a room is one picture. What a hero has explored is kept for the room, not for each depth, and it never shows a creature.

## Ways at a height

On the region map page a spot can have a **height in feet**. A hero arrives there swimming or drifting, and can take the way only within 5 feet of it. Without one the spot is on the ground, and whoever is off the ground must come within 5 feet of it.

## For developers

`app/engine/vertical-movement.js` says what holds a creature up, how far it comes up or down, and where it is after a move. It is pure. A token that swims or drifts has its height in `fly`, as a flyer does, and `afloat` (`swim` or `drift`), which says that nothing has to fly for it. A saved game without `afloat` is read as before; an older server would treat the token as one that flies. A player is sent `floats` on their own tokens, and the DM on all of them, where the token can go up or down. A spot has the optional `heightFt` (`atlas.js`). `app/tests/vertical-movement.test.js` plays the sea with ice, walls and a shore, and empty space.

## Not there yet

- One map picture and one record of what was explored for all depths of a room.
- Swimmers do not sink or float up by themselves, and currents move nobody.
- Large creatures are measured at the middle of their token when something hangs above them.
