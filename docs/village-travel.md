# Village travel

A campaign pack may describe how a party travels between places, in `content/village-paths.json`. With the file, the DM's Scene panel has a travel box with **Open the travel map**: the campaign's picture, each group's place on it, and only the stops the group can reach next. Without the file nothing is shown. Players are sent none of it.

## At the table

- Click a numbered stop on the picture, or its button. The group, with its companions, moves to the battle map of that path, placed at the end it came from.
- A crossing is reached at once. A building takes one more click, **Arrive at ...**, which moves the group to the building's map.
- **Turn back** / **Undo** takes one step back. **Move them without travelling** puts a group anywhere.
- The road roll is named, never made. A journey runs from a building to the next building and has one road roll, made on its first road that is not marked cleared. Mark a road **cleared** or **a patrol survives** under the road box.
- Groups (the Expedition group numbers) travel separately.
- With no DM at the table, a player whose hero is on a road's map (or on a map whose ways out lead to several buildings) is asked **Pick a place to visit**, with each building as a button. One press takes the hero and everyone of its group on that map into the building. **Stay here** puts the question away; a press on the next-step line above the map brings it back. The journey's road roll is made as for a group that walks, on a road into the place: when it puts something on that road the group lands there with it, and **Keep going to ...** takes them on once the road is clear.

A game reads its own pinned copy of the campaign, so a game started before the campaign had the file shows the travel box only after the file is placed in that game's copy.

## The file

```json
{ "version": 1, "title": "Village travel", "picture": "Artwork/overview.webp", "size": [1536, 1024], "rule": "shown under the steps",
  "stops": [{ "id": "hall", "name": "the Hall", "x": 772, "y": 545, "building": true, "map": "00 Hall", "maps": ["01 Hall upstairs"] }],
  "paths": [{ "ends": ["hall", "fork"], "map": "29 Road", "road": "the hall road", "clockwise": false, "text": "who is met there",
              "enter": { "hall": { "x": [0.5], "y": [0.7, 0.8] } } }] }
```

- `x`, `y`: the stop's place in pixels of the picture, `size` being the picture's width and height. Compass words come from these, north being the top.
- `building: true`: a journey ends there, and a hero on `map` or one of `maps` is there. Any other stop is a crossing.
- `map` names are the campaign's map names. A stop or path naming a map the campaign does not have is left out and said in the server's log.
- `enter`: where on the path's map heroes coming from that end are placed (fractions of the picture; `y` is a first and last row).
- `clockwise`: the path runs clockwise from its first end; the DM is told clockwise or counterclockwise.

The file is read again when it changes; no restart is needed.
