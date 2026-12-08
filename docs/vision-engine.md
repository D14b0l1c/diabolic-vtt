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

Ambient: bright, dim or dark. Door state: open or closed. Windows block movement but not sight. Bright and dim radii are distances from the source, not additive; 0 <= brightFeet <= dimFeet <= 100000. At most 500 total segments and 64 lights. Zero-length segments rejected, overlaps allowed. All numeric inputs finite, no string coercion.

Grid: `{squaresAcross: 30, width: 1500, height: 1000}`, integer columns 5–120, integer image dimensions 1–100000 pixels. Five feet per square. A distance in feet maps to normalized x = feet/(5*columns), y = x*width/height. Coordinates use the same square-pixel convention as the existing VTT grid.

Calibrated grid alternative: `{width:1000,height:500,squareSizePx:32.5,offsetXPx:12.5,offsetYPx:8.25}`. Provide either this exact shape or the legacy shape, not both. Image dimensions remain integer pixels (1–100000). Square size accepts finite decimal pixels in [1,100000]; each offset accepts finite decimal pixels in [0,squareSizePx). These calibration limits match MapGrid. Zero offsets are valid. Effective columns may be fractional, below 5 or above 120; the legacy integer-column constraint applies only to the legacy shape. A radius in feet becomes (feet/5)*squareSizePx/width horizontally and (feet/5)*squareSizePx/height vertically. Offsets translate the drawn grid, not normalized image positions or physical distances, so they do not change light radii, movement geometry or darkvision. No rounding. Validation returns the same input shape as a defensive copy. Full-square arrival policy remains with MapGrid.

## API

- `validateConfig(config)`, `validateGrid(grid)`: validate and return defensive copies or throw a clear error.
- `feetToMapUnits(feet, grid)`: normalized horizontal and vertical radii.
- `lineOfSight(config, from, to)`, `canMove(config, from, to)`: boolean; outside map false.
- `createVision(config, grid)`: prepares reusable geometry and returns `lineOfSight(from,to)`, `canMove(from,to)`, `distanceFeet(from,to)`, `classify(viewer,target)`, and `visibility(viewer)`.
- Viewer: `{position:{x:0.2,y:0.5},darkvisionFeet:60}`. Target is `{x,y}`.

Classification: unseen means outside or occluded; dark means unobstructed but unlit (not actually visible to normal vision). Bright and dim are visible. Darkvision upgrades dark to dim and dim to bright within its range, without seeing through walls. Light is shadowed by walls and closed doors. Source radii are inclusive. A ray touching a barrier endpoint after departure is blocked, but contact only at its origin is ignored; collinear overlap after departure blocks. This deliberately treats a viewer on a wall as able to depart on either side; placement/movement policy can forbid such positions later.

`visibility(viewer)` returns `{polygon, losPolygon, illuminationMasks, singlePolygon, classify}`. Polygon vertices are normalized and ordered by ray angle; close the path when rendering. `losPolygon` is geometric line of sight. When ambient is bright/dim, `illuminationMasks` is null and the entire LOS polygon is visible. In darkness, the visible region is the LOS polygon intersected with the UNION of illuminationMasks (light footprints and darkvision footprint). If no masks, nothing is visible; if darkvision is the only source, polygon is the radius-clipped LOS polygon. For multiple or off-center light sources, polygon is the LOS envelope and singlePolygon is false: disconnected regions/holes cannot generally be encoded by one simple polygon. Render with mask intersection, or use classify for exact point queries. Never treat an envelope alone as proof a point is illuminated.

Circular edges are approximated by 128 physical-angle samples plus segment/circle intersections; endpoint ray offsets approximate occlusion edges. Point classification uses analytic distance and segment tests, not sampled polygons. No fog of war, exploration state, magical darkness, token collision or editor in this stage. Performance depends on segment crossing count and number of light footprints; footprints are cached per engine instance. Timing guard covers 500 segments, not the worst-case 64-light dense crossing scene.
