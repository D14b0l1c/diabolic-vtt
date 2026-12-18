---
visibility: dm-only
type: standard
status: established (owner-approved planning recommendation 2026-12-12)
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

| Map | Location | Map type |
|---|---|---|
| 00 | [[Sanctum of the First Star]] | Tactical |
| 01 | [[Winter Wonderland Village]] | Travel overview |
| Library | Archives master navigation map, 153 × 102 on 1536 × 1024 (the 153 × 91 plan plus 11 rows of solid stone) | Navigation only |
| 02–10 | The nine Library rooms, in [[Library Master Floor Plan]] order | One tactical map each |
| 11 | [[Hall of Silent Bells]] | Tactical |
| 12 | [[House of the Hearth]] | Tactical |
| 13 | [[Grand Workshop]] | Tactical |
| 14 | [[Starlit Reindeer Barn]] | Tactical |
| 15 | Underground Passage (to the Crown) | Tactical |
| 16 | [[Crown of Eternal Frost]] - Entrance (courtyard and gates) | Tactical |
| 17 | [[Crown of Eternal Frost]] - Interior (palace hall, five elemental chambers, Forbidden Research Vault) | Tactical |
| 18 | Throne of the First Winter | Tactical |

- Picture: `Lairs/images/NN Title map.webp`; room note: `Lairs/NN Title.md`; map setup: `content/map-configs/nn-title.json` (the title in lower case with hyphens). The Library navigation map is `Lairs/images/Archives of Eternal Winter map.webp`.
- The 153 × 91 Library master plan stays the authoritative geometry. The navigation map follows it room by room and is not used for token-scale fights; each room is fought on its own map. Moving between rooms keeps exploration, encounter states, defeated creatures and boss locks.
- [[Village Layout]] stays the authoritative village geography.
- The final-encounter states use map 00 throughout: the architecture never changes, so no extra Sanctum pictures are made (section 9).
- The village overview gets no combat grid. If the engine needs one to show a map, that is recorded as a VTT integration requirement, not solved by inventing a grid.

## 3. VTT room notes (Lairs/)

A new `Lairs/` folder holds one short note per tactical map. It moves nothing: the location and encounter notes stay authoritative, and the room note only points to them and gives positions. Each room note has:

- the map title and its number;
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
- Raised and sunken ground (Phase 16G): terrain areas with a height or a stair slope, only where the picture shows a real level change; every way on is a ramp unless the room note says it is climbed, no creature starts on a slope or over an edge, and a level over another level waits for the multi-level stage. The heights are listed in each room note under Heights (design review (2026-12-17)).
- Village exits held by the binding are sealed exits (`exitSealed`) until the Chapter VIII trigger removes the seal ([[Final Chapters - DM Procedure]] › Chapter VIII).
- Encounter-state changes never reset unrelated room state, exploration, boss locks or current HP.
- Hidden passages, undiscovered objectives and protected story information stay DM-only until found.
- No setup property the engine doesn't support; anything new is recorded as a VTT requirement.

## 5. Order of making

Sanctum of the First Star (the existing overhead map if it passes); Winter Wonderland Village; Archives navigation map; the nine Library rooms; Hall of Silent Bells; House of the Hearth; Grand Workshop; Starlit Reindeer Barn; Underground Passage; Crown entrance; Crown interior; Throne of the First Winter. 20 map assets, 19 of them new. Covers 09–30 resume only after the whole queue is made, checked and in the ledger. Each map is finished and accepted before the next. The existing Sanctum battle map is kept if it passes the gate below; accepted art is not regenerated without a reason.

Appended to the queue (confirmed in the design review (2026-12-15)): the eleven elf route maps follow the original queue above, which keeps its order and its count of 20. Order: the five outer links clockwise from the Archives (Archives to Bells, Bells to Hearth, Hearth to Workshop, Workshop to Barn, Barn to Archives), then the five inner links (Archives to Hearth, Archives to Workshop, Bells to Workshop, Bells to Barn, Hearth to Barn), then the central Convergence region last, with its access points marked on the route maps. The joins are verified against the labelled village overview before any route map is generated. List and status: [[Map index]]. Where the route maps and the covers fall in the overall work is set by the finish list in the [[Development Tracker]].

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

## 8. Generation specs, one line per map

Settled 2026-12-12 (owner-approved planning recommendation). Every request also carries the shared wording: true top-down orthographic, roofless architectural battle map; no perspective, baked grid, text, labels, numbers, creatures or tokens; consistent 5-foot-square scale; clear floor and open movement; matches the location's concept art and its element's colours; keeps canonical entrances, exits, controls, objectives and hazards; no temporary combat effects or active magic drawn in (the DM shows those in the tabletop). One request per map, checked against section 6, then logged in the [[Art Direction]] ledger; a map is only requested again if it fails the gate.

| Map | Grid | Picture | Spec |
|---|---|---|---|
| 00 Sanctum of the First Star | 28 × 28 | 1024 × 1024 | Keep the existing overhead map if it passes. Central manifestation circle and ritual dais; five relic pedestals and point controls oriented Spirit north, Air northeast, Fire southeast, Earth southwest, Water northwest; faint ash circle; protected observation alcove; 15–20-ft. circulation lanes; south exit to the village. |
| 01 Winter Wonderland Village | none | 1024 × 1024 | Snowy village overview following [[Village Layout]] exactly: Sanctum at the centre, Archives north, Bells northeast, Hearth southeast, Workshop southwest, Barn northwest; pentacle star roads inside a circular outer road; cottages; each district's entrance recognisable; no tactical grid. |
| Archives of Eternal Winter (navigation) | 153 × 102 | 1536 × 1024 | The [[Library Master Floor Plan]] room by room (positions, corridors, doors as established there), 11 extra rows of solid stone; navigation only. The generator is not trusted to be exact: every room and connection is checked against the plan. |
| 02 Entrance Courtyard | 16 × 14 → 16 × 16 | 1024 × 1024 | Twilight walled courtyard: village gate south and Library doors north (columns 7–10), central walkway, celestial fountain (7–10, rows 6–8), west and east gardens, two memorials, four lanterns; 2 rows of padding. |
| 03 Grand Reception | 18 × 14 → 21 × 14 | 1536 × 1024 | Public hall with floating candles: courtyard entrance south, central catalog desk (7–12, rows 4–6), west and east reading areas, directory cabinets, celestial mosaic, internal corridor north, passages west and east; 3 columns of padding. |
| 04 Hall of Chronicles | 20 × 18 → 20 × 20 | 1024 × 1024 | Historical hall: entrance south and corridor exit north on the central aisle (9–12), historical mosaic, four shelf banks, two reading alcoves, historical lectern, two guardian alcoves; 2 rows of padding. |
| 05 Arcane Athenaeum | 24 × 18 → 27 × 18 | 1536 × 1024 | Research hall with crystals: 15-ft. west entrance, south exit, flush central research platform with the convergence apparatus, four shelf banks, research tables, northern arcane lectern, four crystal conduits, ward station; 3 columns of padding. |
| 06 Bestiary Chambers | 22 × 20 → 22 × 22 | 1024 × 1024 | Exhibition hall: south entrance and north exit (10–13), central exhibition floor and classification table, five element collections, two examination tables, guardian exhibition, two celestial displays; 2 rows of padding. |
| 07 Hall of Sacred Relics | 26 × 22 → 26 × 26 | 1024 × 1024 | Golden instructional gallery: south entrance and north exit (12–15), central sacred mosaic and lectern, five element exhibits in the village orientation with their manuscript lecterns, guardian alcoves, seating; 4 rows of padding. |
| 08 Eldrivar's Study | 14 × 12 → 14 × 14 | 1024 × 1024 | Warm private study: south corridor entrance, fireplace north, village map and celestial chart on the north wall, desk, two shelf blocks, copying station, records cabinet, instruction table, two alcoves; 2 rows of padding. |
| 09 Restricted Archives | 24 × 20 → 24 × 24 | 1024 × 1024 | Sealed dim archive: warded south entrance with inspection area and two ward panels, central research floor and lectern, five protected shelf collections, guardian alcoves, reading stations, northern inscription, four containment pillars; 4 rows of padding. |
| 10 Celestial Vault | 24 × 24 | 1024 × 1024 | Sacred sanctuary: sealed south entrance and assembly area, 12 × 12 central celestial mosaic, guardian start (12–13, rows 11–12), five element braziers in the village orientation, Star of Hope pedestal and altar north, wall inscriptions, four pillars. |
| 11 Hall of Silent Bells | 26 × 26 | 1024 × 1024 | Frosted silver-blue bell hall: 20-ft. south entrance, central Conductor's Lectern, four compass-sector mechanisms about 30 ft. from it, Grand Resonance Bell, west and east auxiliary bells, six fixed anchors, bell-sequence doors, open southern retreat. |
| 12 House of the Hearth | 24 × 24 | 1024 × 1024 | Corrupted amber-red, blackened hearth hall: 20-ft. south entrance, furnace and protected Lantern alcove north, four vents in the west and east aisles, four supports, three 20 × 5-ft. conduit segments with safety controls, four corner controls, household fireplaces. |
| 13 Grand Workshop | 24 × 24 | 1024 × 1024 | Tarnished gold and emerald-black workshop: 20-ft. south entrance, raised central platform reachable on foot, Gift alcove north, four corner subsystem controls, three 20 × 5-ft. distribution lanes with gate controls, four destination indicators, chained machinery, workbenches, toy lines. |
| 14 Starlit Reindeer Barn | 36 × 24 | 1536 × 1024 | Glacial-cyan and frosted-timber stable complex: western 10 columns of stables and a protected reindeer area, eastern 26 × 24 healing sanctuary with central confluence platform, Heart alcove north, four basins, three 20 × 10-ft. frozen-path footprints, shallow water channels, 20-ft. south entrance. |
| 15 Underground Passage | 36 × 24 | 1536 × 1024 | Ancient descending stone passage from the Sanctum stair (west) to the Crown entrance (east): silver inscriptions under frost, two widened landings, continuous walkable floor, solid rock around it, no permanent hazards. |
| 16 Crown of Eternal Frost - Entrance | 30 × 30 (working) | 1024 × 1024 | Monumental frozen underground courtyard matching the entrance scene art: descending entrance passage, black-ice stone floor, silver inscriptions, perimeter pillars, ceremonial palace gates, room for the spectral protector encounter, clear approach and retreat. |
| 17 Crown of Eternal Frost - Interior | 36 × 24 (working) | 1536 × 1024 | Ancient palace hall matching the interior scene art: carved palace relief, five elemental sigils, silver lines converging into the floor, galleries to the five elemental chambers and the Forbidden Research Vault, rooms clearly separated by walkable corridors. |
| 18 Throne of the First Winter | 26 × 26 | 1024 × 1024 | Black-ice throne chamber matching the inner chamber scene art: throne and dais north, central Convergence, four crystal ward controls, two final controls, broken stone bastions, clear floor for three 20 × 5-ft. Bastion and three 20 × 10-ft. Whiteout footprints, 15–20-ft. lanes, southern retreat. |

The Library sizes come from each room's Layout table and are padded to a picture shape with solid stone (or the corridor stub where a door opens); the room note records the offset. The Crown entrance and interior sizes are working sizes: the location notes give none, so they are confirmed when the map is checked.

## 9. Final-encounter states on map 00

No extra Sanctum pictures. The chamber's architecture never changes, so every stage uses map 00 with DM-controlled states; the cinematic moments already have scene art (The Rite, The Awakening, the Sanctum concept and The Departure).

| State | Shown by |
|---|---|
| Initial discovery | The base map |
| Relics placed | Relic markers on the pedestals |
| The Rite | Active controls, golden light |
| The Awakening | Boss token, corrupted relic markers, crimson and violet light |
| Active encounter | Hazards, weapons, objectives and tokens as runtime state |
| Containment | Suspension and control-state markers |
| Cleansing | Purified relic markers, restored light |
| Banishment | Boss token removed, network state updated |
| Village freed | The binding's seals released |
| Departure | Gateway markers, restored network light |

Floating weapons, Nicholas, active hazards and gateways are never drawn into the map.

## VTT requirements found while setting the standard

- The tabletop finds battle maps only under `Lairs/images/` with a ` map.` file name and reads the grid from the room note's `Size:` line; Christmas uses that layout as it is.
- A travel overview without a combat grid (map 01) needs the engine to show a map with no grid; to be checked when the village map is set up.
