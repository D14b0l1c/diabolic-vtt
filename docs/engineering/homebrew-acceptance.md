# Homebrew: what was tried, and what is left to a person

For whoever decides whether [the Workshop](../workshop.md) may be switched on. "Test" names a file in `app/tests/`. **Partly** and **Not here** are said as they are.

## What must hold

| | What was tried | Result | Test |
|---|---|---|---|
| 1 | Lists, heroes and creatures of an older game before, with and after the Workshop | the same | `homebrew-acceptance`, `workshop-routes` |
| 2 | The same file twice, and an answer that got lost | one installed version, the same answer | `workshop-library`, `import-staging` |
| 3 | The same collection id from two people, and one of them claiming the other's | two collections; neither is a version of the other | `workshop-library`, `homebrew-creators` |
| 4 | A table with good and bad rows, a corrected unit, a part of it | nothing is written before the approval; what a chosen entry needs is asked for | `homebrew-preview`, `workshop-panel` |
| 5 | Two changes to the same waiting file | the second is refused, the first stays | `import-staging`, `workshop-library` |
| 6 | Another choice after the approval, or another version installed meanwhile | the approval no longer counts; the DM looks again | `workshop-library` |
| 7 | A path before its class may have one, also up to 20 and back down | said at its level, and never given | `workshop-library`, `homebrew-class` |
| 8 | An item is no longer in the game's version | **Partly.** The DM is asked, by hero; its numbers stop counting. A feature that gives an item or a spell of its own is not a thing homebrew can say yet | `workshop-library` |
| 9 | A hero's file with a false owner or numbers | **Not here.** It belongs to hero files | |
| 10 | A hero in a game without its homebrew | **Partly.** The entry's id stays on the hero and counts again when it is back. The list of what is missing belongs to hero files | `workshop-library` |
| 11 | Two creatures of a kind, one hurt and with its power used, and a restart | each keeps its own | `workshop-library` |
| 12 | A stronger version in the middle of a fight | the fight stays as it is, the next creature is new | `workshop-library` |
| 13 | Rooms with doors to each other | **Partly.** Between campaigns and in region maps. A ZIP of rooms leaves exits behind, and says so | `homebrew-rooms` |
| 14 | A room is replaced while somebody moves in it | cannot happen: a room from a file is always one more map | `homebrew-rooms` |
| 15 | What a player hears of rooms, creatures and entries that are the DM's | nothing, on any of these ways | `homebrew-rooms`, `workshop-library`, `homebrew-creators` |
| 16 | Too large, damaged, nested too deep, made to do harm | refused in words, and the table goes on | `homebrew-preview`, `homebrew-rooms`, `import-staging` |
| 17 | The checker is stopped; the server is killed right behind an install | no half of a version; the same request has the same answer | `import-staging`, `workshop-library`, `performance/homebrew-imports` |
| 18 | The table changes game during a check | the file stays with its game; the other game does not see it | `import-staging` |
| 19 | An invitation is taken back | its key opens nothing, also after a restore | `homebrew-creators`, `homebrew-acceptance` |
| 20 | A whole server from its backup on an empty folder, then one game alone | versions, creatures, rooms, invitations are back; the other game does not change by a byte | `homebrew-acceptance`, `workshop-library` |
| 21 | Servers with a part of it switched on | `capabilities` says what there is; the rest is 404 or says why not | `workshop-routes`, `workshop-library`, `workshop-panel` |
| 22 | A thing only a person can do, in a game without a DM | **Not here.** Homebrew creatures and effects are the DM's to place, and a DM is needed for them | |
| 23 | Passing on what may not be passed on | it stays out, by name. A picture you uploaded yourself is yours to know | `homebrew-bundle`, `homebrew-rooms` |
| 24 | The largest files while five people play, and a crash behind an install | see below; everybody is back, nothing is there twice | `performance/homebrew-imports` |
| 25 | An NPC and conditions of a collection in a running game of both shipped campaigns, then another version, none, a restart and a backup | they stay as they were put down and count in the rolls; no player is ever sent the DM's notes | `storage/play-people`, `own-people-conditions` |

And the way from end to end: the [sample files](../homebrew-guide.md) are installed on one server, saved as one ZIP, taken in on an empty one without a network between them, and played there after a crash (`homebrew-acceptance`).

## Measured

On a cloud machine with four cores, 2026-12-28, six screens on the same machine: a file of 9.5 MB with 2,000 entries, a second version of it, and 49 MB of rooms, one behind the other without a pause.

| | |
|---|---|
| A move or a line until all six screens have it, in quiet play | half within 8 ms, 95 of 100 within 18 ms, the slowest 60 ms |
| The same during the imports | half within 15 ms, 95 of 100 within 105 ms, the slowest 250 ms |
| With three of the four cores busy with other work | half within 26 ms, 95 of 100 within 125 ms, the slowest 265 ms |
| Checking, installing and giving to the game 2,000 entries | 0.5 s, 0.5 s, 0.2 s |
| Checking and adding 49 MB of rooms | 1.0 s, 0.3 s |
| An installed version on the disk | 19 to 28 MB for a file of 9.2 MB |

So a large import can be felt once, as a step that takes a quarter of a second. The test allows half of the moves 150 ms and none more than 1 s.

Not measured: a small home computer or a Raspberry Pi, a slow disk, and people who are connected over the internet.

## For a person to try

Do it on a copy ([how](../workshop.md#looking-after-it)), with the samples. Twenty minutes.

1. Switch the Workshop on. Open a game you have played. Is everything where it was?
2. Homebrew panel: choose `lamp-keepers.json`. Can you tell what it would add? Install it, and use it in the game.
3. Choose `lamp-room-gear.csv`. Do you understand what is asked about the columns? Change a weight to `heavy` in the file and choose it again: do you find the row?
4. Choose `lamp-room.zip`, add the room, and go there. Do the walls and the lamp fit the picture? Does the door open?
5. As a player on a second device: build a hero with the background Tower Warden and look for the Gaff Pole. Do you see anything that should be the DM's?
6. Place a Wick Crab, fight a round, close the server and start it again. Is the crab as hurt as it was?
7. Save the homebrew as one file, and take it in on another computer.
8. Take the switches out, start again, and look at the game.
9. Restore the backup into a new volume, once, with your own hands.

## Before it is switched on for everybody

1. All of the above, and the checks of [the system acceptance plan](../system-acceptance-plan.md), are done on the version that will be released.
2. There is a backup from before, and it was tried with `drill`.
3. The first week `WORKSHOP=1` alone, or one game only.
4. When something goes wrong: switch it off first, look second. Nothing that is installed is lost by that.
