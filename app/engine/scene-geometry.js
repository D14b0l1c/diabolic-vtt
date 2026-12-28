"use strict";
// Places and heights in a drawn room (engine/scene-model.js), and what they are in the picture the game plays on. Pure, and
// the same code in the page and on the server, so both agree on every point.
//
// A drawn point is [x, y] in whole ticks, 1024 to a square, from the first full square's top left corner: x to the right, y
// down. The picture's points (engine/map-configuration.js) are fractions of its width and height. Heights are whole feet above
// the room's own 0 ft; a frame says where that 0 ft is against something outside the room, such as the sea.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./map-grid.js"));
  else root.SceneGeometry = factory(root.MapGrid);
})(typeof globalThis === "object" ? globalThis : this, function (MapGrid) {
  const TICKS = 1024, FEET_PER_SQUARE = 5;

  // grid: a checked grid of a scene. Two kinds: a room drawn from nothing ({ columns, rows, pixelsPerSquare }: the picture is
  // exactly its squares) and a room over an imported picture ({ widthPx, heightPx, squareSizePx, offsetXPx, offsetYPx }).
  const PICTURE_PX = 4096;
  function createSpace(grid) {
    const imported = grid.squareSizePx !== undefined;
    const square = imported ? grid.squareSizePx : grid.pixelsPerSquare;
    const width = imported ? grid.widthPx : grid.columns * square, height = imported ? grid.heightPx : grid.rows * square;
    const offsetX = imported ? grid.offsetXPx : 0, offsetY = imported ? grid.offsetYPx : 0;
    // A drawn room divides once, by whole numbers, so a crossing is the same fraction at every picture size.
    const axis = (ticks, count, offset, length) => imported ? (offset + ticks * square / TICKS) / length : ticks / (count * TICKS);
    const back = (part, count, offset, length) => imported ? (part * length - offset) * TICKS / square : part * count * TICKS;
    const toPicture = ([x, y]) => ({ x: axis(x, grid.columns, offsetX, width), y: axis(y, grid.rows, offsetY, height) });
    // The nearest tick. Only for new points: an imported room's own walls are never put through this.
    const toTicks = ({ x, y }) => [Math.round(back(x, grid.columns, offsetX, width)) || 0, Math.round(back(y, grid.rows, offsetY, height)) || 0];
    const inside = point => { const p = toPicture(point); return p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1; };
    // the grid of the room setup, which the game snaps, measures and moves by
    const calibration = { squareSizePx: square, offsetXPx: offsetX, offsetYPx: offsetY };
    return Object.freeze({ widthPx: width, heightPx: height, calibration: Object.freeze(calibration), toPicture, toTicks, inside });
  }
  // The grid of the picture a room is played on: a drawn room's is at most 4096 pixels on its longer side, a room on a picture
  // keeps that picture's size.
  const playGrid = grid => grid.squareSizePx !== undefined ? grid : { ...grid, pixelsPerSquare: Math.max(1, Math.min(grid.pixelsPerSquare, Math.floor(PICTURE_PX / Math.max(grid.columns, grid.rows)))) };
  // How many whole squares an imported picture holds: { columns, rows }, 0 when it holds none.
  function fullSquares({ widthPx, heightPx, squareSizePx, offsetXPx, offsetYPx }) {
    const g = MapGrid.createGrid(widthPx, heightPx, 30, { squareSizePx, offsetXPx, offsetYPx });
    return { columns: Math.max(0, g.lastCol + 1), rows: Math.max(0, g.lastRow + 1) };
  }
  // The nearest multiple of step ticks: 1024 for crossings, 512 for half squares.
  function snap([x, y], step = TICKS) {
    if (!Number.isInteger(step) || step < 1) throw new RangeError("A snapping step is a whole number of ticks.");
    const near = v => Math.round(v / step) * step || 0;
    return [near(x), near(y)];
  }
  const length = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
  const feet = (a, b) => length(a, b) / TICKS * FEET_PER_SQUARE;
  // The point so many ticks along the way from a to b. The two ends are given back exactly.
  function along(a, b, ticks) {
    const whole = length(a, b);
    if (ticks === 0) return [a[0], a[1]];
    if (ticks === whole) return [b[0], b[1]];
    return [a[0] + (b[0] - a[0]) * ticks / whole, a[1] + (b[1] - a[1]) * ticks / whole];
  }

  // ----- heights -----
  // frame: { originElevationFt, axisSign }. axisSign -1 is a place whose own up is the outside's down (the far side of a world).
  const absoluteFt = (frame, localFt) => frame.originElevationFt + frame.axisSign * localFt;
  const localFt = (frame, elevationFt) => (elevationFt - frame.originElevationFt) * frame.axisSign || 0;
  const depthFt = (frame, z) => Math.max(0, -absoluteFt(frame, z)) || 0; // below the frame's 0, such as the sea's surface

  return Object.freeze({ TICKS, FEET_PER_SQUARE, createSpace, playGrid, fullSquares, snap, length, feet, along, absoluteFt, localFt, depthFt });
});
