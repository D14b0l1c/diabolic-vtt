# Vision engine — stage 1

Pure dependency-free module: CommonJS `require("./app/engine/vision")` or a plain browser script exposing `Vision`. No server, client, artwork or campaign integration.

## Configuration

All fields are required, unknown fields rejected. Coordinates are normalized image fractions with (0,0) top-left and (1,1) bottom-right.

```json
{
  "ambient": "dark",
  "walls": [{"a":{"x":0.5,"y":0},"b":{"x":0.5,"y":0.4}}],
  "doors": [{"a":{"x":0.5,"y":0.4},"b":{"x":0.5,"y":0.6},"state":"closed"}],
  "windows": [{"a":{"x":0.5,"y":0.6},"b":{"x":0.5,"y":0.8}}],
  "lights": [{"position":{"x":0.2,"y":0.5},"brightFeet":20,"dimFeet":40}]
}
```

Ambient: bright, dim or dark. Door state: open or closed. A door may also have `locked: true` and `secret: true` (optional booleans, kept only when true); they do not change sight, light or movement. Windows block movement but not sight. Bright and dim radii are distances from the source, not additive; 0 <= brightFeet <= dimFeet <= 100000. At most 500 total segments and 64 lights, subject to the combined complexity limit below. Zero-length segments rejected, overlaps allowed. All numeric inputs finite, no string coercion.

Grid: `{squaresAcross: 30, width: 1500, height: 1000}`, integer columns 5–120, integer image dimensions 1–100000 pixels. Five feet per square. A distance in feet maps to normalized x = feet/(5*columns), y = x*width/height. Coordinates use the same square-pixel convention as the existing VTT grid.

Calibrated grid alternative: `{width:1000,height:500,squareSizePx:32.5,offsetXPx:12.5,offsetYPx:8.25}`. Provide either this exact shape or the legacy shape, not both. Image dimensions remain integer pixels (1–100000). Square size accepts finite decimal pixels in [1,100000]; each offset accepts finite decimal pixels in [0,squareSizePx). These calibration limits match MapGrid. Zero offsets are valid. Effective columns may be fractional, below 5 or above 120; the legacy integer-column constraint applies only to the legacy shape. A radius in feet becomes (feet/5)*squareSizePx/width horizontally and (feet/5)*squareSizePx/height vertically. Offsets translate the drawn grid, not normalized image positions or physical distances, so they do not change light radii, movement geometry or darkvision. No rounding. Validation returns the same input shape as a defensive copy. Full-square arrival policy remains with MapGrid.

## API

- `validateConfig(config)`, `validateGrid(grid)`: validate and return defensive copies or throw a clear error.
- `feetToMapUnits(feet, grid)`: normalized horizontal and vertical radii.
- `lineOfSight(config, from, to)`, `canMove(config, from, to)`: boolean; outside map false.
- `createVision(config, grid)`: prepares reusable geometry and returns `lineOfSight(from,to)`, `canMove(from,to)`, `distanceFeet(from,to)`, `classify(viewer,target)`, and `visibility(viewer)`.
- `createVision(config, grid, sided)`: for a room with one-way walls (a wall with `blocks: "left"` or `"right"`), `sided(point)` gives the one-way walls that block from that point as ordinary walls (`OneWay.wallsFor` of engine/one-way.js). Each viewer and each light is then worked out against the walls that block from where it stands. Without `sided` a one-way wall blocks from both sides.
- Viewer: `{position:{x:0.2,y:0.5},darkvisionFeet:60}`. Target is `{x,y}`.

Classification: unseen means outside or occluded; dark means unobstructed but unlit (not actually visible to normal vision). Bright and dim are visible. Darkvision upgrades dark to dim and dim to bright within its range, without seeing through walls. Light is shadowed by walls and closed doors. Source radii are inclusive. A barrier touching only the origin or only the target does not block; contact anywhere in the interior of the sight line blocks, including contact with a barrier endpoint. Collinear overlap of positive length blocks. This symmetric rule applies to sight, light propagation and the geometry-only movement query. The engine uses a normalized distance tolerance of 1e-10, scaled by segment length for cross-product contact tests, and canonicalizes point-query endpoint order. An origin on a wall or wall end can therefore see either side unless another barrier intervenes. For polygon rays, the containing segment is omitted: it cannot cast a positive-area shadow under this rule. The zero-area collinear shadow is still tested by exact point queries. Placement policy may prohibit on-wall positions independently. In plain words, a token standing exactly on a wall or closed door has line of sight to and from both sides, unless another barrier or lighting prevents visibility. Put walls on grid lines and tokens on square centres.

`visibility(viewer)` returns `{polygon, losPolygon, illuminationMasks, singlePolygon, classify}`. Polygon vertices are normalized and ordered by ray angle; close the path when rendering. `losPolygon` is geometric line of sight. When ambient is bright/dim, `illuminationMasks` is null and the entire LOS polygon is visible. In darkness, the visible region is the LOS polygon intersected with the UNION of illuminationMasks (light footprints and darkvision footprint). If no masks, nothing is visible; if darkvision is the only source, polygon is the radius-clipped LOS polygon. For multiple or off-center light sources, polygon is the LOS envelope and singlePolygon is false: disconnected regions/holes cannot generally be encoded by one simple polygon. Render with mask intersection, or use classify for exact point queries. Never treat an envelope alone as proof a point is illuminated.

Circular edges are approximated by 128 physical-angle samples plus segment/circle intersections; endpoint ray offsets approximate occlusion edges. Point classification uses analytic distance and segment tests, not sampled polygons. No fog of war, exploration state, magical darkness, token collision or editor in this stage. Light footprints are cached per engine instance. To bound cold visibility work, validation counts proper crossings with every door closed (windows do not block sight), rejecting more than 128. It also rejects configurations whose conservative ray/segment test bound `(8*N + 156 + 2*C) * N * (L + 2)` exceeds 4,500,000, where N is walls plus all doors, C is proper crossings, and L is the number of lights. The two additional footprints reserve viewer LOS and darkvision. These are joint limits, not permission to combine 500 walls and 64 lights arbitrarily. No occluders or intersections are silently discarded. The timing regression measures cold engine construction plus visibility at 70 segments, 128 crossings and 64 lights (4,490,640 budgeted tests), and at 500 segments, 128 crossings and no lights. Wall-clock timings are printed diagnostics only; the regression asserts actual ray/segment tests against the deterministic budget. `Vision.complexity(config)` reports the same budget used by validation (including maximum lights), and `visibility(viewer).rayTests` reports actual ray/segment intersection tests for that call, excluding already-cached footprints. Neither counter includes point queries or crossing enumeration. Dense over-budget input is rejected explicitly before polygon generation.

### Worked capacity examples

For N > 0, maximum lights = min(64, floor(4500000 / ((8*N + 156 + 2*C)*N)) - 2). For N = 0, up to 64 lights fit. N counts walls and all doors, not windows; C counts proper crossings with all doors closed.

| Sight-blocking segments | Lights with 0 crossings | Lights with 128 crossings |
|---:|---:|---:|
| 100 | 45 | 35 |
| 200 | 10 | 9 |
| 300 | 3 | 3 |
| 500 | 0 | 0 |

For example, 100 segments without crossings cost 95,600 tests per reserved footprint, so floor(4,500,000 / 95,600) - 2 = 45 lights. A typical room with 80 walls, 6 doors, 8 lights and no proper crossings reserves 725,840 tests (about 16.1% of the budget). The refusal message reports the room's segment and light counts and its allowed light count.

## Painted walls

Walls are traced at the foot of the drawn walls, so the engine's sight stops there. `app/engine/wall-art.js` works out from the walls, windows and doors which half squares are the painted wall behind a wall's foot (and the narrow strip of floor along an outer wall, whose small shadows it fills outside dark rooms). A player's `sight` gains `art`, rectangles `[x0, y0, x1, y1]` in fractions of the picture that are drawn like what is seen, and the `explored` sent gains the squares of the art of what was explored. It changes the drawing only: tokens, line of sight, movement, the stored exploration and the engine are as before. An enclosed area with a door that does not reach the picture's edge is a room and is never art, nor is what lies straight behind a door.
