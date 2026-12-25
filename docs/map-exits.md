# Map exits

A campaign pack may say where its doors and road ends lead, in `content/map-exits.json`. With the file, a player who moves a hero's token into an exit goes to that map: the hero and its companions are placed just inside the matching entrance, and the player's screen changes to that map and hero. The DM's view stays where it is, and the chat says where the hero went. Without the file nothing changes.

## At the table

- Each way out is a named travel point on the player's map: a round arrow with its name under it. A press says where it leads and offers **Go here**, which walks the hero there round the walls. A way that is still shut says why. A hidden passage is not shown until it has opened.
- A hero who walks out while something to take lies in plain sight on the map is told once, with **Take it** and **Leave without it**.
- A closed or locked door keeps the hero in: open it first. The lair exit seal holds as it always does.
- In a fight the hero leaves the room's initiative, as when the DM sends a hero to another room.
- Only a player's move does this. The DM's own drags place tokens, and the DM's room controls work as before.
- Companions follow their hero. Moving a companion's token alone takes nobody anywhere.
- **Map** tab: **Show exits** outlines the exits of the map on screen; **Walk through doors** switches the whole thing off or on (kept with the game).
- On a campaign with [village travel](village-travel.md), walking keeps each hero's place on the village paths, and on reaching a road the DM is told whether this journey's road roll is due.

A game reads its own pinned copy of the campaign, so a game started before the campaign had the file has no exits until the file is placed in that game's copy.

## The file

```json
{ "version": 1, "exits": [
  { "map": "00 Hall", "name": "South door", "area": [0.4, 0.95, 0.6, 1], "to": "01 Street",
    "door": [0.5, 0.93], "arrive": { "x": [0.45, 0.55], "y": [0.1, 0.15] }, "stop": "hall",
    "closed": { "door": [0.5, 0.05], "to": "02 Yard", "arrive": { "x": [0.5], "y": [0.5, 0.6] } } }
] }
```

- `area`: left, top, right, bottom as fractions of the map's picture. A token whose move ends inside, from outside it, leaves. A hero who arrives in an area stays until it steps out and in again.
- `map`, `to`: the campaign's map names. An exit naming a map the campaign does not have is left out and said in the server's log.
- `door`: the middle of a door of `map`'s setup that must be open.
- `arrive`: preferred columns (`x`) and a first and last row (`y`) on `to`. Without it, the room's own arrival squares. Keep these off `to`'s exit areas.
- `after`: the id of a step of the [ending](campaign-authoring.md#an-ending-that-plays-itself). There is no way here until that step has played: a hidden passage.
- `stop`: the [village path](village-travel.md) stop the hero is then at.
- `closed`: while the door of `to` at `closed.door` is shut, the hero goes to `closed.to` instead (outside a building, say).

The file is read again when it changes; no restart is needed.
