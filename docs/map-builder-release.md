# Map builder: switching it on, and off again

For whoever runs the server. The map builder is off unless the server is started with `MAP_BUILDER=1` (`DVTT_MAP_BUILDER=1` in `.env` with Docker Compose). While it is off, its page and its addresses are not there, and games and campaigns are as they were.

## Switch it on

1. Between sessions, press **Back up now** in each game that matters, or copy the data folder while the server is stopped.
2. Set `MAP_BUILDER=1` and start the server again.
3. In a Create session of a campaign you can spare: draw two rooms, join them on the [region map](region-maps.md), put all of it in the game, walk a hero from one to the other, export the campaign and import it again.
4. Make a backup and restore it with **Also put the drawings back as they were then**.
5. Draw in campaigns you care about.

## Switch it off

Take the setting away and start the server again. No file has to be changed.

| | With the builder off |
|---|---|
| Drawn rooms that are in a game | Played as before, with their walls, doors and lights |
| Region maps in a game | Travelled as before |
| Drawings | Stay in the data folder, untouched, and are there again when it is switched on |
| Backups | Hold the game and its region maps, not the drawings. A restore without the drawings works |

## Go back to an older version

A version from before the map builder opens the same data folder: drawn rooms are ordinary uploaded maps with an ordinary room setup to it. It has no region maps, so the DM moves the heroes between rooms. It leaves the drawings alone, and a later version finds them again.

Follow the [upgrade guide](upgrade-guide.md#general-steps) in both directions, with a backup first.

## If the power goes

At any moment, the next start finds each of these wholly as before or wholly as after:

| While | What you find | What to do |
|---|---|---|
| Drawing | Every change the page called saved | Go on |
| Putting a room or a region map in the game | It is there, or it is not. The room in play is the same | Put it in the game again. It is there once |
| A hero travels | The hero is in one of the two rooms, and time has passed once or not at all | Travel again if needed |
| Making a backup | The backup is whole, or not in the list | Make it again |
| Restoring a backup | The game and its region map are both old or both restored. Of the drawings, some may be restored and others not | Restore it again |

When the disk is full, the page says that it could not save, and nothing is changed.

## Limits

| | At most |
|---|---|
| Things in one room | 10,000. The page warns from 8,000 |
| Size of one drawing | 8 MB. The page warns from 6.4 MB |
| Board | 120 x 120 squares, and a picture of 16,000 px a side and 64 megapixels |
| Rooms in a project, projects in a game | 100 each |

Large rooms cost the DM's own computer the most. Only what is in sight is painted, so zoom in when a room of many thousand things feels slow.

## Before a release

| Check | Where |
|---|---|
| The power goes at every write of publishing, travelling, backing up and restoring | `app/tests/map-recovery.test.js` |
| Damaged and hostile campaign folders, the builder switched off and on, large drawings | `app/tests/map-acceptance.test.js` |
| Export, import on another server, copies of a game | `app/tests/map-archives.test.js` |
| A whole expedition with no DM and a restart | `app/tests/map-surroundings.test.js` |
| Time to save, and players' waiting time while the DM draws | `app/tests/performance/map-drawing.test.js` |

By hand, in a browser: draw with the mouse, with one finger, and move and zoom with two; use undo and the arrow keys from the keyboard; open the page at the width of a phone; and look at a room of several thousand things.
