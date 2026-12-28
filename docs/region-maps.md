# Region maps

A region map ties drawn rooms together: a coast with a pier and a reef, a town with its houses, a ship and its hold. It has two parts that do not mix.

- **Places** lie inside one another and are drawn as outlines on the map of the place around them. They are for finding one's way. Being inside a place, or looking at it on the map, moves nobody.
- **Ways** lead from a spot in one room to a spot in another. Only a way moves a hero.

The DM draws it on a page of the [map builder](map-builder-draw.md), so it needs a server started with `MAP_BUILDER=1`. Playing one does not: a game keeps its region map, and so does a campaign that brings one.

## Drawing one

1. Draw at least two rooms in one map project and put each [in the game](map-publishing.md).
2. On the drawing page press **Region map**. Add the largest place first, then the places in it. Say which room a place is.
3. **Draw its outline:** press the corners on the map, then **Finish the outline**.
4. **New way:** say what the hero does ("Dive to the reef"), choose the two rooms, and drag over the squares of each spot. A spot in water or empty space can have [a height](swimming-and-drifting.md#ways-at-a-height). **Make the way back** adds the return, which can differ in time and conditions. A way without one goes one way only.
5. **Put it in the game.** The page says first what stands against it, and warns of a room nobody can come to, one with no way back to the start, and one behind a locked door.

| Of a way | What it does |
|---|---|
| Minutes it takes | Told to the players, written in the chat and added to the time of each hero who goes |
| Who goes | Each hero alone, or everybody who stands there once all have agreed |
| It is open | Always, while a door of the room it leaves is open, or once somebody has been in a place. Also [while a ship lies there, while an airlock is shut, or for those who can swim, fly or breathe there](environment-rules.md) |
| On the way they get | Nothing, or something to breathe with |
| Secret | Only a hero who stands at the spot sees it, and it does not say where it leads until that place has been found |

Changing a room and putting it in the game again makes a new map. Put the region map in again too: until then the game goes on with the rooms it had.

## At the table

- A way is a round arrow with its name, as other [ways out](map-exits.md) are. A press says where it leads and how long it takes. **Go here** walks the hero there and takes it. Nobody is taken anywhere by walking over a spot.
- When the rooms have [surroundings](map-surroundings.md), the way also says what it is like there, and first of all when a hero comes into water, out of the air, or back to it. A secret way says nothing of that.
- Heroes can go one by one, so the party may be in several rooms at once. Each player's screen follows its own hero. Companions go with their hero.
- On a way taken together, the first to press waits for the others who stand there. **Go without waiting** leaves with those who said yes, **Stay here** takes the yes back, and whoever steps away is not waited for.
- Those who go arrive on the squares of the spot or up to two squares round it, never through a wall and never on one another. When there is no room for all of them, nobody goes.
- Nobody leaves in the middle of a fight, and changing rooms gives nobody a new turn.
- **Region map** beside the hero's sheet shows the places the party has found, or knew from the start, and the hero's own time and breath. Nothing tells players that there are more.
- **Walk through doors** in the Map tab switches the ways off and on with the other exits.

A journey is on the disk before anybody is told of it. If the answer is lost, pressing again does not go twice. If the disk fails, nobody has moved.

## Files

| File | What it holds |
|---|---|
| `map-atlas.json` in the game's folder | The region maps the game plays |
| `content/atlas/travel.json` in a campaign | The same, for games of that campaign. A game's own file goes before it |
| The project's own file | The region map being drawn; it goes along in `content/atlas/atlas.json` |

What the party has found and who said yes are part of the saved game. The region maps in the game are in its [backups](game-backups.md) too.

## Not there yet

- Limits: 200 places, 400 outlines, 400 spots, 800 ways, 256 KB in all.
- No undo on the region map's page.
- A calendar. **Region map** shows how much time has passed for each hero.
