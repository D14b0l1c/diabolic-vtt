# Drawn rooms: the document behind a map drawing

A drawn room is what the DM edits. The game does not play it: it plays the [room setup](map-configuration.md) made from it. Keeping the two apart means a drawing can hold materials, layers and unfinished work, while the setup, its version 1 format and every existing map stay as they are. The setup refuses unknown fields and holds 128 KiB, so a drawing could not live inside it.

The DM draws on [the drawing page](map-builder-draw.md). This is the format and the code that checks, changes and converts it; [map drafts](map-drafts.md) says how drawings are saved.

| Module in `app/engine/` | What it does | Used by |
|---|---|---|
| `scene-model.js` | `validateScene(drawing)` gives back a checked copy or throws a `SceneError` with a `code`, a sentence and the `ids` of what is wrong. `sceneText(drawing)` is the text to keep: the same drawing always gives the same text | page and server |
| `scene-geometry.js` | Ticks to picture points and back, snapping, lengths, heights against the outside | page and server |
| `scene-commands.js` | `apply(drawing, commands)` gives `{ scene, inverse, changedIds }`: the changed drawing, the commands that take it back, and what changed | page and server |
| `scene-compile.js` | `compile(drawing, { map })` gives `{ configuration, sources }`: the room setup, and which drawn thing each wall, window and area came from | server |

## Fields, version 1

| Field | What it holds |
|---|---|
| `schemaVersion` | `1`. Another number is refused, never guessed at |
| `boardId` | The room's own id |
| `role` | `tactical`: a board of five-foot squares |
| `grid` | Drawn from nothing: `columns` and `rows` (5 to 120), `feetPerSquare` (5), `pixelsPerSquare` (16 to 256). Over an imported picture: `columns`, `rows`, `feetPerSquare`, `widthPx`, `heightPx`, `squareSizePx`, `offsetXPx`, `offsetYPx`; the columns and rows must be the whole squares the picture holds |
| `frame` | `datumId`, `originElevationFt`, `axisSign`: where the room's own 0 ft is |
| `environmentId` | Optional: the room's [surroundings](map-surroundings.md). They describe the place and have no rules. A name this version does not know is kept |
| `ambient` | Optional: `bright` (the default), `dim` or `dark` |
| `background` | Optional, over an imported grid: `{ digest }` of the picture drawn on |
| `generated` | Optional: how [the computer made it](map-generators.md#for-developers), so that a part can be made anew. It changes nothing of what is drawn |
| `packRefs` | The [art kits](map-kits.md) used, each `{ id, version }` with one exact version |
| `layers` | `{ id, order, locked, name? }`. The order is for painting only |
| `entities` | Everything drawn, at most 10,000 |

Every entity has an `id`, a `kind` and a `layerId`:

| Kind | Fields |
|---|---|
| `wall` | `a`, `b`; optionally `material`, `heightFt`, `blocksSight`, `blocksMovement`, `blocks` (one-way), `onLevel` (the bridge it stands on) |
| `opening` | `parentId` (its wall), `offsetTicks`, `widthTicks`; optionally `type` (`door`, the default, or `window`), `style`, and for a door `initialState`, `locked`, `secret` |
| `floor` | `points` (3 to 200), `material`; optionally `smooth` (rounded corners). Only for the picture |
| `path` | `points` (2 to 200), `widthTicks`, `material`; optionally `smooth`. A road, a river or a stroke of the brush. Only for the picture |
| `roof` | As `floor`. Left out of the picture players get unless the DM asks for it |
| `prop` | `at` (its middle), `asset`; optionally `turn` (0 to 345 in steps of 15, clockwise), `mirror`, `percent` (its size, 25 to 400). Only for the picture |
| `light` | `at`, `brightFt`, `dimFt`; optionally `heightFt` |
| `zone` | `points` (3 to 32), `place` (`dry`, `surface`, `water` or `space`); optionally `priority` (0 to 99, the higher counts), `fromFt` and `toFt`. A [part of the room](environment-rules.md#a-part-of-a-room) that is otherwise. Not in the room setup |
| `terrain` | `points` (3 to 32) and at least one of `difficultTerrain`, `obscured`, `hazard`, `elevationFt`, `slope`; optionally `label`, and `underFt` for a bridge |

**Ids** are 1 to 40 lower-case letters, digits and hyphens, given once and never changed. A door, light or bridge keeps its id in the room setup, so live state can follow it when a room is drawn again. **`initialState`** is how a door starts, not how it stands in a game.

**The order of entities matters** where areas overlap: the later one decides, as in a room setup. The order of layers never does.

## Commands

A drawing is changed by a list of 1 to 2,500 commands, done in order. Only the drawing they end with has to be right, and if it is not, none of them is done.

| Command | What it does |
|---|---|
| `addEntity` `{ entity, index? }` | Adds a thing, last unless `index` says where |
| `changeEntity` `{ id, set?, unset? }` | Sets or removes fields, but not `id` or `kind` |
| `moveOpening` `{ id, offsetTicks }` | Moves a door or window along its wall |
| `removeEntity` `{ id }` | Removes one thing. A wall's doors must go in the same list, or it is refused |
| `orderEntity` `{ id, index }` | Changes its place in the order |
| `addLayer` `{ layer, index? }`, `changeLayer` `{ id, set?, unset? }`, `removeLayer` `{ id }` | The same for layers. A layer with things on it cannot go |
| `changeRoom` `{ set?, unset? }` | `ambient`, `frame`, `environmentId`, and `grid` and `background` while nothing is drawn |
| `setPacks` `{ packRefs }` | The art packs used |

Things on a locked layer cannot be added, changed, moved or removed.

## Places and heights

A point is `[x, y]` in whole ticks, 1,024 to a square, from the first whole square's top left corner; x grows to the right and y down. Whole numbers mean two walls either meet or they do not. The size of the picture is not part of a place, so a room can be painted larger without moving a wall.

An imported room that is not drawn again is never turned into ticks: its setup stays exactly as saved.

Heights are whole feet above the room's own 0 ft. Outside height = `originElevationFt` + `axisSign` x own height. A trench whose frame starts at -12,000 ft has its floor at own height -80; a swimmer at own height -30 is 12,030 ft deep. `axisSign` -1 is a place where up is the outside's down.

## What making a setup refuses

Nothing is left out to make a room fit. A drawing is refused, with the ids concerned, when:

- two walls run over one another (a door in one would stay shut behind the other);
- a door or window is in a low, one-way, see-through or raised wall, which a room setup cannot hold;
- two zones say different things of the same spot with the same priority;
- the game's own checks refuse the result: too many walls, lights or crossings, or an area that crosses itself.

## Try it

`node --test app/tests/scene-model.test.js` checks the format on the drawings in `app/tests/fixtures/scenes/`. One of them is the campaign room of the [baseline](map-builder-baseline.md) drawn again, and must give the very same setup. The last test plays it on a server with two heroes and a door.
