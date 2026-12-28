# Drawing a room

For the DM. The drawing page makes a room from nothing, or on a picture of your own. To set up walls on a map you already have, use the [Map Builder](map-builder-guide.md).

It is off unless the server is started with `MAP_BUILDER=1` (`DVTT_MAP_BUILDER=1` in `.env` with Docker Compose).

1. In a Create session, open the **Map** tab, press **Build**, and press **Open the drawing page**.
2. Name the room. Choose **An empty board** and its size (a square is 5 feet), or **A picture of mine** and how many squares it is across. **Surroundings** says what the place is like, from a forest to the floor of the sea, and lays the ground for it. [More](map-surroundings.md).
3. On a picture, check that the squares line up and change the numbers under **Line up the squares** if they do not. Do this first: the squares are fixed once something is drawn.
4. **Floor:** pick one and drag over the squares it covers, or press **Cover the whole board**.
5. **Place:** pick a thing and press where it goes. **R** turns it.
6. **Room:** pick a wall and a floor, then drag over the squares inside it. A room beside another shares the wall between them, so a door there serves both.
7. **Wall:** drag from one crossing of the squares to another, also slanting. A low wall (3 feet) is seen over, and a railing is seen through.
8. **Door or window:** press on a wall. Each is one square wide.
9. **Light:** pick a candle, a torch or a lantern and press where it stands. The circles are its bright and dim light, before walls stop it.
10. **Area:** say what the ground does (difficult to walk on, hard to see into, dangerous, higher or lower), then drag over the squares.
11. **Choose:** press a thing to choose it, then drag it, move it with the arrow keys, turn it with **R** or remove it with **Delete**. What can be changed of it is listed beside the board: whether a door starts closed, open, locked or secret, the kind of a wall, how far a light reaches. Removing a wall removes its doors and windows.

**The whole room** says what is round it, how high it lies and how light it is without lamps. **Can it be played?** checks the drawing against what the game can play: it names what is wrong, and **Show** chooses the thing concerned.

12. **See as a hero:** press where a hero stands. What the hero cannot see from there turns dark.
13. **Put it in the game:** the room becomes one of the game's maps. Choose it in the Map tab to play on it. [What players get of it](map-publishing.md).
14. **Region map:** ties the rooms of the project together, so that heroes can go from one to another. [How](region-maps.md).

**Look around** drags the view. Ctrl and the mouse wheel zoom, and **Fit** shows the whole room. **Undo** and **Redo** (Ctrl+Z, Ctrl+Y) reach back 100 changes, also on another day. **Layers** locks the floors, things or walls so that a press goes past them.

Every change is saved at once; the word beside **Close** says so. When the connection drops, the page keeps trying to save. If the room is open on another screen, the page says so and offers **Edit it here**.

A project belongs to the game it was made in. Players see nothing of it until a room of it is played.
