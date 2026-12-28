# Drawing a room

For the DM. The drawing page makes a room from nothing, or on a picture of your own. It is new and unfinished: walls and doors come next, and a drawn room cannot be played yet. To set up walls on a map you already have, use the [Map Builder](map-builder-guide.md).

It is off unless the server is started with `MAP_BUILDER=1` (`DVTT_MAP_BUILDER=1` in `.env` with Docker Compose).

1. In a Create session, open the **Map** tab, press **Build**, and press **Open the drawing page**.
2. Name the room. Choose **An empty board** and its size (a square is 5 feet), or **A picture of mine** and how many squares it is across.
3. On a picture, check that the squares line up and change the numbers under **Line up the squares** if they do not. Do this first: the squares are fixed once something is drawn.
4. **Floor:** pick one and drag over the squares it covers, or press **Cover the whole board**.
5. **Place:** pick a thing and press where it goes. **R** turns it.
6. **Choose:** press a thing to choose it, then drag it, move it with the arrow keys, turn it with **R** or remove it with **Delete**.

**Look around** drags the view. Ctrl and the mouse wheel zoom, and **Fit** shows the whole room. **Undo** and **Redo** (Ctrl+Z, Ctrl+Y) reach back 100 changes, also on another day. **Layers** locks the floors, things or walls so that a press goes past them.

Every change is saved at once; the word beside **Close** says so. When the connection drops, the page keeps trying to save. If the room is open on another screen, the page says so and offers **Edit it here**.

A project belongs to the game it was made in. Players see nothing of it.
