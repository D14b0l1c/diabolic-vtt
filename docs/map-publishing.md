# From a drawn room to a map of the game

**Put it in the game** on [the drawing page](map-builder-draw.md) makes a new map of the drawing as it is at that moment. The map is then like any map the DM uploads: it is chosen in the Map tab, opens in the Map Builder and is deleted there.

## What players get

- **Nothing before it is played.** A player's screen is not told the map's name or address until the game has been there.
- **A picture without secrets.** It holds floors, things, walls, windows and doorways. A secret door is plain wall in it. Lights, areas of ground and the grid are left out, and a doorway does not show whether its door is open, locked or shut: the game says that where it may.
- **Only what their heroes see**, when that box is ticked (it is, unless the DM unticks it). It needs a wall, a door, a window, a light or a room that is not bright. The game leaves the rest of the room dark on the screen, but the picture itself is one file: somebody who looks for it in the browser finds all of it. Do not draw into it what must stay unknown.

The room setup (walls, doors, lights, areas) stays on the server as for every map.

## Drawing on

A map in the game never changes because its drawing does. Putting the room in again makes another map, "v2", beside the first; whoever plays on the first goes on. Heroes, doors opened and what was explored stay with the map they belong to.

## All of it or nothing

The server checks that the picture belongs to the drawing as it is now and that the game can play it. The room setup and the sight setting are written first and the picture takes its place among the maps last, which is what makes it a map. If anything fails before that, it is taken back. The same request sent again makes no second map.

## Files

| File | What it holds |
|---|---|
| `atlas/<project>/releases/<release>.json` | The drawing, the room setup made from it and the digest of the picture, as they were put in the game. Never changed |
| `atlas/assets/<two digits>/<digest>` | The picture |
| `map-uploads/`, `map-configs/` of the game | The map as the game uses it |
| `map-releases.json` of the game | Which of its maps were drawn, and from which release |

A release's id is made from its project, board and content, so the same content is the same release. The picture is at most 4096 pixels on its longer side; a room drawn on a picture keeps that picture's size, and the file may be 20 MB.
