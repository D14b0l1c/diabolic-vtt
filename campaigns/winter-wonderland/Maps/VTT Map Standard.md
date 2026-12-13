---
id: vtt-map-standard
visibility: dm-only
type: standard
status: established (owner-approved planning recommendation 2026-12-12, Phase 15A item 15)
---
# VTT Map Standard

**DM only.** How every Winter Wonderland battle map is made and set up so it plays in the tabletop. Christmas follows the same structure as the Halloween pack: artwork, room notes, map setups, room scenes and room checks live in the campaign pack; anything the engine can't do yet is recorded as a separate VTT requirement, never hard-coded for Christmas. No campaign rule changes through maps. Map inventory and status: [[Map index]] and [[Village and Battle Maps]].

## 1. Battle map artwork

- True top-down orthographic, roofless view. No perspective, baked grid, text, labels, characters, creatures or tokens.
- One square is 5 feet.
- Two picture shapes only: 1024 × 1024 (square maps) or 1536 × 1024 (3:2). The grid's columns and rows must match the picture's shape exactly (for example 28 × 28 or 36 × 24), so every square is square.
- Keep the established arena distances, objective positions and encounter geometry wherever possible. An "about" size is adjusted to fit a shape (an arena of about 26 × 24 becomes 26 × 26). An irregular room is padded with solid rock, snow or wall instead of stretching the art, and the padding is marked inaccessible with walls in the map setup.
- WebP, aiming for under 500 KB while staying readable at the table.
- Concept and scene artwork in `Artwork/` stays separate from battle maps and is never replaced by them.

## 2. Map numbers and names

The campaign's map numbers. They stay the same whatever the encounter or restoration state.

| ID | Location | Map type |
|---|---|---|
| 00 | [[Sanctum of the First Star]] | Tactical |
| 01 | [[Winter Wonderland Village]] | Travel overview |
| 02–10 | The nine Library rooms, in [[Library Master Floor Plan]] order | One tactical map each |
| 11 | [[Hall of Silent Bells]] | Tactical |
| 12 | [[House of the Hearth]] | Tactical |
| 13 | [[Grand Workshop]] | Tactical |
| 14 | [[Starlit Reindeer Barn]] | Tactical |
| 15 | Underground Passage (to the Crown) | Tactical |
| 16 | [[Crown of Eternal Frost]] (palace halls) | Tactical |
| 17 | Throne of the First Winter | Tactical |
| 00 variants | Final encounter states of the Sanctum | Only where needed |

- Picture: `Lairs/images/NN Title map.webp`; room note: `Lairs/NN Title.md`; map setup: `content/map-configs/nn-title.json` (the title in lower case with hyphens). A Sanctum state picture uses the same pattern with the state after a dash, for example `00 Sanctum of the First Star - Awakening map.webp`.
- The 153 × 91 Library master plan stays the navigation and DM reference; each room is played on its own map.
- LR32 stays the authoritative village geography ([[Village Layout]]).
- A separate state picture is made only where the room itself visibly changes and the map setup can't show it.
- The village overview gets no combat grid. If the engine needs one to show a map, that is recorded as a VTT integration requirement, not solved by inventing a grid.

## 3. VTT room notes (Lairs/)

A new `Lairs/` folder holds one short note per tactical map. It moves nothing: the location and encounter notes stay authoritative, and the room note only points to them and gives positions. Each room note has:

- the map title and its ID;
- the exact line `Size: C x R squares`;
- named areas with column and row ranges;
- arrival squares, including other entrances;
- creature start squares, with room for Large footprints (2 × 2) where needed;
- fixed light sources and their bright and dim distances;
- walls, doors, windows, locks, secret doors and seals;
- difficult terrain, obscured areas and hazards;
- objective, restoration, ward and encounter control squares;
- retreat routes and which map they lead to;
- the encounter states that apply and how they change;
- links to the authoritative location and encounter notes.

**Coordinates.** Room notes use columns and rows counted from 1 at the upper-left corner. Map setups use fractions of the picture from 0 to 1. Where the engine counts squares from 0, the room note says so when it converts. Room notes repeat established mechanics by link; they never write their own version of a rule.

## 4. Map setups and room data

- `content/map-configs/`: each map's walls, doors, windows, lights, ambient light and terrain.
- `content/room-scenes.json`: arrival positions and one short player line and DM summary per room.
- `content/room-checks.json`: the room's checks with the established DCs, triggers and outcomes.
- Walls follow the actual artwork, including solid obstacles inside the room. Every opening that can be passed is a door or a window with the right sight and movement behaviour.
- Ambient light (bright, dim or dark) suits each place; fixed lights use their established bright and dim distances.
- Difficult, obscured and hazardous terrain are set separately.
- Village exits held by the binding are sealed exits (`exitSealed`) until the Chapter VIII trigger removes the seal ([[Final Chapters - DM Procedure]] › Chapter VIII).
- Encounter-state changes never reset unrelated room state, exploration, boss locks or current HP.
- Hidden passages, undiscovered objectives and protected story information stay DM-only until found.
- No setup property the engine doesn't support; anything new is recorded as a VTT requirement.

## 5. Order of making

Sanctum of the First Star; Winter Wonderland Village; the nine Library rooms; Hall of Silent Bells; House of the Hearth; Grand Workshop; Starlit Reindeer Barn; Underground Passage; Crown of Eternal Frost; Throne of the First Winter; final encounter states. Each map is finished and accepted before the next. The existing Sanctum battle map (A07) is kept if it passes the gate below; accepted art is not regenerated without a reason.

## 6. Map acceptance gate

Every map (checklist items 16–25) passes all twelve before it counts as done:

1. The artwork matches the authoritative location and encounter geometry.
2. The picture size and the grid shape match exactly.
3. The room note and map names resolve correctly.
4. Walls, doors, windows and blocked areas line up with the artwork.
5. Light and sight behave correctly.
6. Terrain and hazards match the established mechanics.
7. Arrival and start squares can be reached.
8. Large creatures fit their footprints.
9. Objectives and control squares can be reached.
10. Retreat routes and the binding's limits work.
11. DM-only information stays protected.
12. The map loads and plays in the tabletop.

## 7. Boundaries

- Campaign branch: artwork, room notes, supported map setups, room scenes and checks.
- VTT development branch: engine features, unsupported setup properties and integration changes.
- No Christmas-specific code in the shared engine; Halloween and future campaigns keep working.
- No change to approved campaign rules through map work.

## VTT requirements found while setting the standard

- The tabletop finds battle maps only under `Lairs/images/` with a ` map.` file name and reads the grid from the room note's `Size:` line; Christmas uses that layout as it is.
- A travel overview without a combat grid (map 01) needs the engine to show a map with no grid; to be checked when the village map is set up.
