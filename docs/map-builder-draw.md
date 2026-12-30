# Drawing a room

For the DM. The drawing page makes a room from nothing, or on a picture of your own. To set up walls on a map you already have, use the [Map Builder](map-builder-guide.md).

It is off unless the server is started with `MAP_BUILDER=1` (`DVTT_MAP_BUILDER=1` in `.env` with Docker Compose), or with `BUILDERS=1`, which switches on all the builders and [keeps the maps in the database](map-library.md#in-the-database). [Switching it on and off](map-builder-release.md) says how to try it safely.

You can draw in a game, as below, or without one on [the Map Builder's own page](map-library.md). The tools are the same.

1. In a Create session, open the **Map** tab, press **Build**, and press **Open the drawing page**. If the room on your screen was drawn there, the page opens on it.
2. Name the room. Choose **An empty board** and its size (a square is 5 feet), or **A picture of mine** and how many squares it is across. **Surroundings** says what the place is like, from a forest to the floor of the sea, and lays the ground for it. [More](map-surroundings.md).
3. On a picture, check that the squares line up and change the numbers under **Line up the squares** if they do not. Do this first: the squares are fixed once something is drawn.
4. **Floor or path:** pick one, and how to draw it: drag over squares, press its corners (a pond, a coast), paint with a brush (a river), or press along a path (a road). Rounded corners make it look less square. **Cover the whole board** lays it everywhere.
5. **Place:** pick a thing and press where it goes. **R** turns it a quarter, **Shift+R** a little, **M** mirrors it, and it can be made larger or smaller. **Strew many while dragging** lays a wood or a field of rocks, each a little different.
6. **Room:** pick a wall and a floor, then drag over the squares inside it. A room beside another shares the wall between them, so a door there serves both.
7. **Wall:** drag from one crossing of the squares to another, also slanting. A low wall (3 feet) is seen over, and a railing is seen through.
8. **Door or window:** press on a wall. Each is one square wide.
9. **Light:** pick a candle, a torch or a lantern and press where it stands. The circles are its bright and dim light, before walls stop it.
10. **Area:** say what the ground does (difficult to walk on, hard to see into, dangerous, higher or lower, a slope, a bridge), then drag over the squares or press its corners.
11. **Choose:** press a thing to choose it, then drag it, move it with the arrow keys, turn it with **R** or remove it with **Delete**. Drag over an empty spot, or press more things with **Shift**, to choose several; they then move, turn and are mirrored together, and **Ctrl+D** copies them. Corners of floors, paths, areas and walls can be dragged; a small dot between two makes a new one. What can be changed of it is listed beside the board: whether a door starts closed, open, locked or secret, the kind of a wall, how far a light reaches. Removing a wall removes its doors and windows.

**The whole room** says what is round it, how high it lies and how light it is without lamps. **Can it be played?** checks the drawing against what the game can play: it names what is wrong, and **Show** chooses the thing concerned.

12. **See as a hero:** press where a hero stands. What the hero cannot see from there turns dark.
13. **Put it in the game:** the room becomes one of the game's maps. Choose it in the Map tab to play on it. [What players get of it](map-publishing.md).
14. **Region map:** ties the rooms of the project together, so that heroes can go from one to another. [How](region-maps.md).

To start from a map the computer draws, press **Make a map**: [a dungeon, a town, a cave, a coast and more](map-generators.md).

## Roofs, templates, layers and your own pictures

- **Roof:** covers a building as seen from above. While drawing it is half see-through, and **Hide** under **Layers** puts it out of sight. Players do not get it. To show a village from outside, tick **Draw the roofs too** when you put the room in the game. That map then has its roofs for good; put the room in again without them for a map to walk inside.
- **Templates:** choose some things, give them a name and press **Keep**. Under **Templates** you put them down again, in this room or another of the project, as often as you like. Changing one copy leaves the others alone.
- **My pictures:** add a PNG, WebP or JPEG, say what it is (a thing, a floor, a ground, a wall, a door, a window) and how many squares it covers. It is then offered beside the other art, in every room of the project. While a room is drawn with it, its kind and size cannot change.
- **Erase:** press on things or drag over them.
- **Layers:** lock, hide, reorder and add layers, and choose which one new floors, paths and things go on. This changes how the picture is painted. Walls, light and areas do the same in play whatever the order.

**Look around** drags the view. On a touch screen one finger draws, and two move the board and make it larger or smaller. Ctrl and the mouse wheel zoom to where the pointer is, and **Fit** shows the whole room. **Undo** and **Redo** (Ctrl+Z, Ctrl+Y) reach back 100 changes, also on another day. A locked or hidden layer is pressed through.

Every change is saved at once; the word beside **Close** says so. When the connection drops, the page keeps trying to save. If the room is open on another screen, the page says so and offers **Edit it here**.

**Rename, copy or delete** does that for this room or the whole project, and **Save as a picture** saves the room as it is drawn.

A project belongs to the game it was made in, or to [your own maps](map-library.md) when it was made there. Players see nothing of it until a room of it is played.
