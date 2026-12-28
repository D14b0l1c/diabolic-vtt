// Run from repository root: node --test app/tests/map-from-setup.test.js
// What a Universal VTT file brings becomes things of a drawing (client/map-from-setup.js): they stand where they stood, the game can play
// them, and the picture is not painted over.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const Import = require("../client/map-import.js");
const From = require("../client/map-from-setup.js");
const Commands = require("../engine/scene-commands.js");
const Compile = require("../engine/scene-compile.js");
const Model = require("../engine/scene-model.js");
const Draw = require("../client/scene-draw.js");

const room = (w, h, square) => Model.validateScene({ schemaVersion: Model.SCHEMA_VERSION, boardId: "b", role: "tactical", grid: { feetPerSquare: 5, widthPx: w, heightPx: h, squareSizePx: square, offsetXPx: 0, offsetYPx: 0, columns: Math.floor(w / square), rows: Math.floor(h / square) }, frame: { datumId: "ground", originElevationFt: 0, axisSign: 1 }, ambient: "dark",
  background: { digest: "sha256:" + "0".repeat(64) }, packRefs: [], layers: [{ id: "ground", order: 0 }, { id: "structure", order: 20 }], entities: [] });
const point = (x, y) => ({ x, y });
const file = JSON.stringify({ format: 0.3, resolution: { map_origin: point(0, 0), map_size: point(10, 6), pixels_per_grid: 50 }, image: Buffer.from("x").toString("base64"),
  line_of_sight: [[point(0, 0), point(10, 0), point(10, 6), point(0, 6), point(0, 0)], [point(4.5, 0), point(4.5, 2)], [point(4.5, 3), point(4.5, 6)]], portals: [{ bounds: [point(4.5, 2), point(4.5, 3)], closed: true }, { bounds: [point(10, 1), point(10, 2)], closed: false }], lights: [{ position: point(2, 2), range: 4 }] });

test("walls, a door, a window and a light stand where the file has them, and the game plays them", () => {
  const scene = room(500, 300, 50), found = Import.universal(file), after = Commands.apply(scene, From.commands(scene, found)).scene, kinds = k => after.entities.filter(e => e.kind === k);
  assert.deepEqual([kinds("wall").length, kinds("opening").map(e => e.type), kinds("light").length], [found.walls.length + 3, ["door", "window"], 1], "the wall behind the window is in two");
  const { configuration: c } = Compile.compile(after, { map: "/map-uploads/x.png" }), near = (a, b) => assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < 1e-3, JSON.stringify([a, b]));
  assert.deepEqual([c.vision.doors.length, c.vision.windows.length, c.vision.lights.length, c.vision.ambient], [1, 1, 1, "dark"]); near(c.vision.doors[0].a, point(.45, 2 / 6)); near(c.vision.doors[0].b, point(.45, .5)); near(c.vision.lights[0].position, point(.2, 2 / 6));
  assert.deepEqual([c.vision.lights[0].brightFeet, c.vision.lights[0].dimFeet], [10, 20]);
});

test("a wall drawn through a door does not stand behind it, and one drawn twice is one", () => {
  const scene = room(500, 300, 50), line = (x1, y1, x2, y2, more) => ({ a: point(x1, y1), b: point(x2, y2), ...more });
  const play = setup => Compile.compile(Commands.apply(scene, From.commands(scene, setup)).scene, { map: "/map-uploads/x.png" }).configuration.vision;
  const v = play({ doors: [line(.4, .5005, .5, .5005)], walls: [line(0, .5, 1, .5), line(.2, .5, .9, .5), line(.1, .1, .8, .9), line(.8, .9, .1, .1)] });
  assert.deepEqual([v.doors.length, v.walls.length], [1, 3]); for (const w of v.walls.filter(w => w.a.y === w.b.y || Math.abs(w.a.y - w.b.y) < .01)) assert.ok(Math.max(w.a.x, w.b.x) <= .4001 || Math.min(w.a.x, w.b.x) >= .4999, JSON.stringify(w));
  const rail = play({ walls: [line(0, .5, .5, .5), line(.25, .5, 1, .5, { blocksSight: false })] }); assert.deepEqual(rail.walls.map(w => [w.blocksSight === false, w.b.x - w.a.x]), [[false, .5], [true, .5]]);
});

test("a picture that is not whole squares, and points at its very edge, still make a room", () => {
  for (const [w, h, s] of [[501, 307, 33.7], [1999, 1001, 71.123], [640, 480, 640 / 13]]) {
    const scene = room(w, h, s), edge = [point(0, 0), point(1, 0), point(1, 1), point(0, 1)], walls = edge.map((a, i) => ({ a, b: edge[(i + 1) % 4] }));
    assert.equal(Commands.apply(scene, From.commands(scene, { walls: [...walls, { a: point(.5, .5), b: point(.5, .5) }] })).scene.entities.length, 4, "what has no length is left out");
  }
});

test("the picture players get is not painted over; the DM sees the lines", () => {
  const scene = room(500, 300, 50), after = Commands.apply(scene, From.commands(scene, Import.universal(file))).scene, strokes = how => { let n = 0; const ctx = new Proxy({}, { get: (o, k) => k in o ? o[k] : k === "stroke" || k === "fillRect" ? () => { n++; } : () => {}, set: (o, k, v) => { o[k] = v; return true; } }); Draw.draw(ctx, after, { square: 50, background: {}, grid: false, ...how }); return n; };
  assert.equal(strokes({ play: true }), 1, "only the paper under the picture"); assert.ok(strokes({ editing: true }) > 10);
});
