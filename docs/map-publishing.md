# From a drawn room to a map of the game

**Put it in the game** on [the drawing page](map-builder-draw.md) makes a new map of the drawing as it is at that moment. The map is then like any map the DM uploads: it is chosen in the Map tab, opens in the Map Builder and is deleted there.

## What players get

- **Nothing before it is played.** A player's screen is not told the map's name or address until the game has been there.
- **A picture without secrets.** It holds floors, things, walls, windows and doorways. A secret door is plain wall in it. Lights, areas of ground, the grid and roofs are left out (roofs come in when the DM ticks **Draw the roofs too**, and then stay: they do not lift in play), and a doorway does not show whether its door is open, locked or shut: the game says that where it may.
- **Only what their heroes see**, when that box is ticked (it is, unless the DM unticks it). It needs a wall, a door, a window, a light or a room that is not bright. The game leaves the rest of the room dark on the screen, but the picture itself is one file: somebody who looks for it in the browser finds all of it. Do not draw into it what must stay unknown.

The room setup (walls, doors, lights, areas) stays on the server as for every map.

## Drawing on

A map in the game never changes by itself because its drawing does. When you want it to, there are two buttons.

## Bringing a change into the game

**Update the map in the game** gives the map that is there the new drawing. It stays the same map: heroes, pins, ways out and what was explored stay where they are, and the players on it see the new picture at once.

- **Doors** stay as they are at the table, open, locked or found, unless you changed that door in the drawing itself.
- **Changed in the game?** When the walls or lights of the map were changed with **Edit walls and lights** in the game, or the map comes from an earlier version, the page asks first: the drawing's walls and lights take their place. Your yes counts for what is there when it asks. When somebody changes the walls while the question stands, it asks again.
- **Another size?** A room with other squares than the map there cannot take its place, as what stands on it would move. Put it in as a new map.

**Put it in as a new map** makes another map, "v2", beside the first; whoever plays on the first goes on. Later updates go to the one put in last.

### Going back

An update replaces the picture and the walls. There is no button that puts the map back as it was, but there are ways:

- **Your drawing:** press **Undo** on the drawing page until it is as before, then update the map again. The last 100 changes can be undone, also after a restart.
- **A backup of the game** does not hold maps, so restoring one leaves the updated map in place. When it was made with your drawings, tick **Also put the drawings back as they were then**, then update the map from the earlier drawing.
- **Walls you made in the game itself** are in no drawing. Before you say yes to losing them, use **Save all room setups to a file** ([how](map-builder-guide.md#carry-room-setups-to-another-game)); loading that file brings them back.
- [The backup of the whole installation](backup-and-restore.md) holds everything, maps and walls too.

When in doubt, use **Put it in as a new map**: the earlier one stays.

A map from [the Map Builder's own page](map-library.md) is updated from there: add it to the open game again and choose to update it. A small change to one wall, door or light needs no drawing: **Change this room** in the Map tab ([how](map-builder-guide.md#in-a-game-being-played)).

## All of it or nothing

The server checks that the picture belongs to the drawing as it is now and that the game can play it. The room setup and the sight setting are written first and the picture takes its place among the maps last, which is what makes it a map. If anything fails before that, it is taken back. The same request sent again makes no second map. An update that fails leaves the map, its walls and its picture as they were, also when the server is stopped in the middle of it: it is taken back at the next start.

## In a campaign

**Save to library** in a Create session writes the drawings into the campaign beside its maps, and **Export** puts them in the ZIP. Imported on another server, the rooms can be played at once, and in a Create session of that campaign the drawing page opens the same drawings. No internet is needed. What does not go along is the undo history, and the art kits: a server that lacks one shows plain shapes while drawing, and the maps already made look as they did.

A picture of the DM's own goes along only when it may. While somebody has said "No" or "I don't know" of one, the campaign can be saved to the library but not exported. Say it on the drawing page under **Your picture** or **My pictures** and save to the library again.

An exported campaign is for another DM. It holds every secret of it, drawings included, so it is nothing to give to players. In a game nobody can load the drawings from the campaign's files, the DM neither.

| File in the campaign | What it holds |
|---|---|
| `content/atlas/atlas.json` | The projects, their boards, which map was made of each, and what is known of the pictures |
| `content/atlas/boards/*.json` | The [drawings](map-scenes.md) |
| `content/atlas/templates/*.json` | The templates of each project |
| `content/atlas/travel.json` | The [region maps](region-maps.md) its games play |
| `content/atlas/pictures/*` | The DM's own pictures, by digest |

These files are checked whole before a campaign is imported or its drawings opened. A server older than this ignores them, and plays the maps.

## Files

| File | What it holds |
|---|---|
| `atlas/<project>/releases/<release>.json` | The drawing, the room setup made from it and the digest of the picture, as they were put in the game. Never changed |
| `atlas/assets/<two digits>/<digest>` | The picture |
| `map-uploads/`, `map-configs/` of the game | The map as the game uses it |
| `map-releases.json` of the game | Which of its maps were drawn, and from which release |

A release's id is made from its project, board and content, so the same content is the same release. The picture is at most 4096 pixels on its longer side; a room drawn on a picture keeps that picture's size, and the file may be 20 MB.
