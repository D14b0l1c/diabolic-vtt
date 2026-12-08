// Run from repository root: node --test app/tests/ruler-core.test.js
// The arithmetic of the measuring ruler: which square a point is in, and how far it is from one square to another.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const MapGrid = require("../engine/map-grid");
const RulerCore = require("../client/ruler-core");

// 1000 x 800 picture with 50 pixel squares and no offset: 20 squares across, 16 down
const plain = { width: 1000, height: 800, squareSizePx: 50, offsetXPx: 0, offsetYPx: 0 };
// the same picture lined up with its art: 40 pixel squares, shifted 10 right and 15 down
const lined = { width: 1000, height: 800, squareSizePx: 40, offsetXPx: 10, offsetYPx: 15 };

test("a straight line counts its squares, five feet each", () => {
  const across = RulerCore.measure(plain, { x: 60, y: 70 }, { x: 370, y: 80 });
  assert.equal(across.squares, 6); assert.equal(across.feet, 30); assert.equal(across.label, "30 ft (6 squares)");
  assert.deepEqual(across.from, { col: 1, row: 1, x: 75, y: 75 }, "the line starts at the centre of the square that was pressed");
  assert.deepEqual(across.to, { col: 7, row: 1, x: 375, y: 75 });
  const down = RulerCore.measure(plain, { x: 10, y: 10 }, { x: 40, y: 190 });
  assert.equal(down.label, "15 ft (3 squares)");
  assert.equal(RulerCore.measure(plain, { x: 370, y: 80 }, { x: 60, y: 70 }).label, "30 ft (6 squares)", "the same backwards");
});

test("a diagonal step counts as one square", () => {
  assert.equal(RulerCore.measure(plain, { x: 25, y: 25 }, { x: 225, y: 225 }).label, "20 ft (4 squares)");
  assert.equal(RulerCore.measure(plain, { x: 225, y: 25 }, { x: 25, y: 225 }).label, "20 ft (4 squares)");
  assert.equal(RulerCore.measure(plain, { x: 25, y: 25 }, { x: 75, y: 75 }).label, "5 ft (1 square)", "one square is not plural");
});

test("a mixed line is as long as its longer side", () => {
  assert.equal(RulerCore.measure(plain, { x: 25, y: 25 }, { x: 325, y: 125 }).label, "30 ft (6 squares)", "6 across and 2 down");
  assert.equal(RulerCore.measure(plain, { x: 125, y: 525 }, { x: 25, y: 25 }).label, "50 ft (10 squares)", "2 across and 10 up");
});

test("a lined-up grid measures in its own squares, offsets included", () => {
  const m = RulerCore.measure(lined, { x: 12, y: 17 }, { x: 205, y: 100 });
  assert.deepEqual(m.from, { col: 0, row: 0, x: 30, y: 35 });
  assert.deepEqual(m.to, { col: 4, row: 2, x: 190, y: 115 });
  assert.equal(m.label, "20 ft (4 squares)");
  // one pixel either side of a grid line is a different square
  assert.equal(RulerCore.squareAt(lined, { x: 49, y: 54 }).col, 0); assert.equal(RulerCore.squareAt(lined, { x: 51, y: 56 }).col, 1);
  assert.equal(RulerCore.squareAt(lined, { x: 49, y: 54 }).row, 0); assert.equal(RulerCore.squareAt(lined, { x: 51, y: 56 }).row, 1);
  // the squares are the ones tokens stand in
  const grid = MapGrid.createGrid(1000, 800, 20, { squareSizePx: 40, offsetXPx: 10, offsetYPx: 15 });
  for (const p of [{ x: 12, y: 17 }, { x: 205, y: 100 }, { x: 640, y: 480 }, { x: 969, y: 774 }]) {
    const s = RulerCore.squareAt(lined, p);
    assert.deepEqual({ col: s.col, row: s.row }, grid.squareOf(p));
    assert.deepEqual({ x: s.x, y: s.y }, grid.squareCenter(s.col, s.row));
    assert.deepEqual({ x: s.x, y: s.y }, grid.snapPoint(p, 1), "where a token of one square snaps to");
  }
});

test("a line of no length is zero feet", () => {
  const m = RulerCore.measure(plain, { x: 130, y: 130 }, { x: 130, y: 130 });
  assert.equal(m.squares, 0); assert.equal(m.feet, 0); assert.equal(m.label, "0 ft (0 squares)");
  assert.deepEqual(m.from, m.to);
  assert.equal(RulerCore.measure(plain, { x: 101, y: 101 }, { x: 149, y: 149 }).squares, 0, "two places in one square");
});

test("points outside the picture count as the nearest square inside it", () => {
  const m = RulerCore.measure(plain, { x: -500, y: -3 }, { x: 5000, y: 9000 });
  assert.deepEqual(m.from, { col: 0, row: 0, x: 25, y: 25 });
  assert.deepEqual(m.to, { col: 19, row: 15, x: 975, y: 775 });
  assert.equal(m.label, "95 ft (19 squares)");
  assert.deepEqual(RulerCore.squareAt(plain, { x: 1000, y: 800 }), { col: 19, row: 15, x: 975, y: 775 }, "the far edge itself is the last square");
  // lined up: the strips at the edges are not whole squares; a square counts when its centre is in the picture
  const far = RulerCore.squareAt(lined, { x: 4000, y: 4000 });
  assert.deepEqual(far, { col: 24, row: 19, x: 990, y: 795 });
  assert.deepEqual(RulerCore.squareAt(lined, { x: -40, y: -40 }), { col: 0, row: 0, x: 30, y: 35 }, "the thin strip before the first line belongs to the first square");
  // an offset of more than half a square leaves a part square with its centre in the picture
  const wide = { ...lined, offsetXPx: 30 };
  assert.deepEqual(RulerCore.squareAt(wide, { x: 2, y: 20 }), { col: -1, row: 0, x: 10, y: 35 });
  for (const g of [plain, lined, wide]) for (const p of [{ x: -1e6, y: -1e6 }, { x: 1e6, y: 1e6 }, { x: 0, y: 800 }, { x: 1000, y: 0 }]) {
    const s = RulerCore.squareAt(g, p);
    assert.ok(s.x >= 0 && s.x <= g.width && s.y >= 0 && s.y <= g.height, "the line never leaves the picture");
  }
});

test("a place on screen becomes a place in the picture at any zoom and pan", () => {
  assert.deepEqual(RulerCore.picturePoint({ left: 0, top: 0, width: 1000, height: 800 }, 1000, 800, 130, 95), { x: 130, y: 95 });
  assert.deepEqual(RulerCore.picturePoint({ left: 120, top: 40, width: 500, height: 400 }, 1000, 800, 185, 87.5), { x: 130, y: 95 }, "half size, moved");
  assert.deepEqual(RulerCore.picturePoint({ left: -300, top: -200, width: 2000, height: 1600 }, 1000, 800, -40, -10), { x: 130, y: 95 }, "double size, partly off screen");
});

test("nothing is measured without a usable grid or point", () => {
  assert.equal(RulerCore.picturePoint({ left: 0, top: 0, width: 0, height: 0 }, 1000, 800, 5, 5), null, "a picture with no box on screen");
  assert.equal(RulerCore.picturePoint(null, 1000, 800, 5, 5), null);
  assert.equal(RulerCore.measure(plain, null, { x: 1, y: 1 }), null);
  assert.equal(RulerCore.measure(plain, { x: NaN, y: 1 }, { x: 1, y: 1 }), null);
  assert.equal(RulerCore.measure({ ...plain, squareSizePx: 0 }, { x: 1, y: 1 }, { x: 1, y: 1 }), null);
  assert.equal(RulerCore.measure({ ...plain, offsetXPx: undefined }, { x: 1, y: 1 }, { x: 1, y: 1 }), null);
  assert.equal(RulerCore.measure(null, { x: 1, y: 1 }, { x: 1, y: 1 }), null);
});
