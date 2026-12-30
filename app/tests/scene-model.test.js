// Run from repository root: node --test app/tests/scene-model.test.js
// The document of a drawn room (engine/scene-model.js), its places and heights (engine/scene-geometry.js), and the room setup
// made from it (engine/scene-compile.js), with the drawings in fixtures/scenes/. The last test plays one on a real server.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Geometry = require("../engine/scene-geometry.js");
const Scene = require("../engine/scene-model.js");
const { compile } = require("../engine/scene-compile.js");
const MapConfiguration = require("../engine/map-configuration.js");
const MapGrid = require("../engine/map-grid.js");
const Movement = require("../engine/movement.js");
const Vision = require("../engine/vision.js");
const { HALL, fixture, until } = require("./darkness-kit.js");

const read = (folder, name) => JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", folder, name + ".json"), "utf8"));
const scene = name => read("scenes", name), NAMES = ["harbor-gate", "start-hall", "far-side-trench"];
const map = "/map-uploads/room.png", T = Geometry.TICKS;
const refused = (drawing, code, ids) => assert.throws(() => Scene.validateScene(drawing), e => {
  assert.ok(e instanceof Scene.SceneError, String(e && e.stack)); assert.equal(e.code, code, e.message); if (ids) assert.deepEqual(e.ids, ids); return true;
}, code);
const changed = (name, change) => { const s = scene(name); change(s, id => s.entities.find(e => e.id === id)); return s; };

test("a drawing is given back whole and always as the same text", () => {
  for (const name of NAMES) {
    const drawn = scene(name), before = JSON.stringify(drawn), text = Scene.sceneText(drawn);
    assert.equal(JSON.stringify(drawn), before, name + ": what was passed in is not touched");
    assert.equal(Scene.sceneText(JSON.parse(text)), text, name);
    const backwards = v => Array.isArray(v) ? v.map(backwards) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).reverse().map(([k, x]) => [k, backwards(x)])) : v;
    assert.equal(Scene.sceneText(backwards(drawn)), text, name + ": the order of the fields does not matter");
  }
  assert.deepEqual(Scene.validateScene(scene("harbor-gate")).entities[1], { id: "gate-a", kind: "opening", layerId: "structure", parentId: "wall-a", offsetTicks: 3072, widthTicks: 1024, type: "door", style: "harbor-kit/oak", initialState: "closed" });
});

test("ticks to the picture and back lose nothing on square, wide, offset and fractional grids", () => {
  const native = (columns, rows, pixelsPerSquare) => ({ columns, rows, pixelsPerSquare });
  const grids = [native(20, 20, 50), native(32, 24, 96), native(7, 113, 17), native(120, 5, 100), scene("far-side-trench").grid,
    { columns: 24, rows: 11, widthPx: 1237, heightPx: 611, squareSizePx: 50.123456789, offsetXPx: 33.3333333, offsetYPx: 49.9 }];
  for (const grid of grids) {
    const space = Geometry.createSpace(grid);
    for (let x = 0; x <= grid.columns * T; x += 331) for (let y = 0; y <= grid.rows * T; y += 1777) {
      const p = space.toPicture([x, y]);
      assert.deepEqual(space.toTicks(p), [x, y]);
      assert.ok(space.inside([x, y]), JSON.stringify(grid) + " " + x + "," + y);
    }
    // the centre of a square is where the game's own grid puts it
    const g = MapGrid.createGrid(space.widthPx, space.heightPx, 30, space.calibration), centre = g.arrivalSquareToPoint(3, 2), mine = space.toPicture([3.5 * T, 2.5 * T]);
    assert.ok(Math.abs(centre.x - mine.x) < 1e-12 && Math.abs(centre.y - mine.y) < 1e-12);
    assert.deepEqual([g.lastCol + 1, g.lastRow + 1], [grid.columns, grid.rows]);
  }
  const at = pps => Geometry.createSpace(native(32, 24, pps)).toPicture([5 * T, 4 * T]);
  assert.deepEqual(at(96), { x: 5 / 32, y: 4 / 24 });
  assert.deepEqual(at(17), at(96), "the size of the picture does not move a wall");
  assert.deepEqual(Geometry.snap([1500, -1500]), [1024, -1024]);
  assert.deepEqual(Geometry.snap([1500, 700], 512), [1536, 512]);
  assert.equal(Geometry.feet([0, 0], [3 * T, 4 * T]), 25);
});

test("heights are counted once, also where up is down", () => {
  const trench = { originElevationFt: -12000, axisSign: 1 }, chamber = { originElevationFt: -12080, axisSign: 1 }, far = scene("far-side-trench").frame;
  assert.equal(Geometry.depthFt(trench, -30), 12030);
  assert.equal(Geometry.absoluteFt(trench, -80), Geometry.absoluteFt(chamber, 0), "a dry room's floor is where the trench's floor is");
  assert.equal(Geometry.absoluteFt(far, 30), -12030);
  assert.equal(Geometry.depthFt({ originElevationFt: 100, axisSign: 1 }, -20), 0);
  for (const frame of [trench, chamber, far]) for (const z of [-500, -80, 0, 7, 500]) assert.equal(Geometry.localFt(frame, Geometry.absoluteFt(frame, z)), z);
});

test("a drawing that is wrong is refused, and the refusal names what is wrong", () => {
  const gate = change => changed("harbor-gate", change), hall = change => changed("start-hall", change);
  for (const bad of [null, [], "x", 3]) refused(bad, "BAD_FIELDS");
  refused(gate(s => { s.schemaVersion = 2; }), "BAD_VERSION");
  refused(gate(s => { s.extra = 1; }), "BAD_FIELDS");
  refused(JSON.parse(JSON.stringify(scene("harbor-gate")).replace('"boardId"', '"__proto__":{"x":1},"boardId"')), "BAD_FIELDS");
  refused(gate(s => { delete s.frame; }), "BAD_FIELDS");
  for (const boardId of ["", "-a", "A", "a b", "a/b", "x".repeat(41), 7]) refused(gate(s => { s.boardId = boardId; }), "BAD_ID");
  refused(gate(s => { s.role = "overview"; }), "BAD_CHOICE");
  for (const columns of [4, 121, 20.5, "20", NaN]) refused(gate(s => { s.grid.columns = columns; }), "BAD_NUMBER");
  refused(gate(s => { s.grid.feetPerSquare = 10; }), "BAD_NUMBER");
  refused(gate(s => { s.grid = { columns: 120, rows: 120, feetPerSquare: 5, pixelsPerSquare: 96 }; }), "TOO_LARGE");
  refused(changed("far-side-trench", s => { s.grid.columns = 20; }), "BAD_GRID");
  refused(changed("far-side-trench", s => { s.grid.offsetXPx = 50.5; }), "BAD_NUMBER");
  refused(gate(s => { s.frame.axisSign = 0; }), "BAD_CHOICE");
  refused(gate(s => { s.frame.originElevationFt = 0.5; }), "BAD_NUMBER");
  refused(gate(s => { s.packRefs[0].version = "latest"; }), "BAD_VERSION");
  refused(gate(s => { s.packRefs = []; }), "MISSING_PACK", ["wall-a"]);
  refused(gate(s => { s.layers.push({ id: "structure", order: 1 }); }), "DUPLICATE_ID");
  refused(gate(s => { s.entities[1].id = "wall-a"; }), "DUPLICATE_ID", ["wall-a"]);
  refused(gate(s => { s.entities[0].layerId = "constructor"; }), "MISSING_LAYER", ["wall-a"]);
  for (const kind of ["constructor", "statue", undefined]) refused(gate(s => { s.entities[0].kind = kind; }), "BAD_KIND");
  refused(gate(s => { s.entities = new Array(2); }), "BAD_KIND");
  refused(gate(s => { s.entities[0].a = [2048.5, 4096]; }), "BAD_POINT", ["wall-a"]);
  refused(gate(s => { s.entities[0].b = [33 * T, 4096]; }), "OUTSIDE", ["wall-a"]);
  refused(gate(s => { s.entities[0].b = [2048, 4096]; }), "ZERO_LENGTH", ["wall-a"]);
  refused(gate(s => { s.entities[0].material = "harbor-kit/../stone"; }), "BAD_ID", ["wall-a"]);
  refused(gate(s => { s.entities[1].parentId = "gate-a"; }), "MISSING_LINK", ["gate-a", "gate-a"]);
  refused(gate(s => { s.entities[1].offsetTicks = 7 * T + 1; }), "OPENING_OUTSIDE", ["gate-a", "wall-a"]);
  refused(gate(s => { s.entities.push({ ...s.entities[1], id: "gate-b", offsetTicks: 2049 }); }), "OPENINGS_OVERLAP", ["gate-b", "gate-a"]);
  refused(hall((s, e) => { e("hidden-panel").initialState = "open"; }), "BAD_CHOICE", ["hidden-panel"]);
  refused(hall((s, e) => { e("hall-lamp").dimFt = 10; }), "BAD_NUMBER", ["hall-lamp"]);
  refused(hall((s, e) => { e("low-wall").blocks = "left"; }), "BAD_CHOICE", ["low-wall"]);
  refused(hall((s, e) => { e("low-wall").onLevel = "ledge"; }), "MISSING_LINK", ["low-wall", "ledge"]);
  refused(hall((s, e) => { e("ledge").slope = e("ramp").slope; }), "BAD_CHOICE", ["ledge"]);
  refused(hall((s, e) => { delete e("ledge").elevationFt; }), "BAD_CHOICE", ["ledge"]);
  // doors side by side, and one that fills its wall to the end, are fine
  assert.equal(Scene.validateScene(gate(s => { s.entities.push({ ...s.entities[1], id: "gate-b", offsetTicks: 4096, widthTicks: 4096 }); })).entities.length, 3);
  const many = n => gate(s => { s.entities = Array.from({ length: n }, (_, i) => ({ id: "w" + i, kind: "light", layerId: "structure", at: [i, 0], brightFt: 0, dimFt: 5 })); });
  assert.equal(Scene.validateScene(many(10000)).entities.length, 10000);
  refused(many(10001), "TOO_MANY");
});

test("the wall with a gate becomes two walls and a door, which a new floor or picture size does not change", () => {
  const { configuration, sources } = compile(scene("harbor-gate"), { map });
  const y = 4 / 24, seg = (a, b) => ({ a: { x: a / 32, y }, b: { x: b / 32, y } });
  assert.deepEqual(configuration, { version: 1, wallArt: .5, map, vision: { ambient: "bright", walls: [seg(2, 5), seg(6, 10)], doors: [{ ...seg(5, 6), state: "closed" }], windows: [], lights: [] }, doorIds: ["gate-a"], lightIds: [], grid: { squareSizePx: 96, offsetXPx: 0, offsetYPx: 0 } });
  assert.deepEqual(sources, { walls: ["wall-a", "wall-a"], windows: [], terrain: [] });
  assert.deepEqual(compile(scene("harbor-gate"), { map }).configuration, configuration);
  assert.deepEqual(compile(changed("harbor-gate", s => { s.entities[0].material = "harbor-kit/brick"; }), { map }).configuration, configuration);
  const larger = compile(changed("harbor-gate", s => { s.grid.pixelsPerSquare = 128; }), { map }).configuration;
  assert.deepEqual([larger.vision, larger.doorIds], [configuration.vision, configuration.doorIds]);

  // the closed gate stops a step and a lamp's light; the open one lets both through
  const grid = { width: 3072, height: 2304, ...configuration.grid }, from = { x: 5.5 / 32, y: 3.5 / 24 }, to = { x: 5.5 / 32, y: 4.5 / 24 };
  const lamp = state => compile(changed("harbor-gate", (s, e) => { s.ambient = "dark"; e("gate-a").initialState = state; s.entities.push({ id: "torch", kind: "light", layerId: "structure", at: [5.5 * T, 3.5 * T], brightFt: 20, dimFt: 40 }); }), { map }).configuration.vision;
  const crosses = state => [Movement.blocked({ config: lamp(state), grid, from, to }).blocked, Vision.createVision(lamp(state), grid).illuminationAt(to)];
  assert.deepEqual(crosses("closed"), [true, "dark"]);
  assert.deepEqual(crosses("open"), [false, "bright"]);
});

test("a room set up by hand, drawn again, is the same room to the game", () => {
  const byHand = read("maps", "campaign-room"), { regions, ...rest } = byHand;
  const { grid, ...drawn } = compile(scene("start-hall"), { map: byHand.map }).configuration;
  assert.deepEqual(drawn, { ...rest, wallArt: .5 }); // a drawn wall is thin
  assert.deepEqual(grid, { squareSizePx: 50, offsetXPx: 0, offsetYPx: 0 });
});

test("bridges, slanting walls and an imported grid", () => {
  const { configuration: c, sources } = compile(scene("far-side-trench"), { map });
  assert.deepEqual([c.terrain[0].elevation, c.terrain[0].underFt, c.terrain[0].levelId], [20, 15, "bridge"]);
  assert.deepEqual([c.vision.walls[0].height, c.vision.walls[0].onLevel], [3, "bridge"]);
  assert.deepEqual(sources, { walls: ["rail", "slant", "slant"], windows: ["arrow-slit"], terrain: ["bridge"] });
  assert.deepEqual([c.vision.walls[1].b, c.vision.windows[0].b], [c.vision.windows[0].a, c.vision.walls[2].a], "the pieces meet exactly");
  assert.deepEqual(c.grid, { squareSizePx: 50.5, offsetXPx: 12.25, offsetYPx: 7.75 });
  assert.ok(Math.abs(c.vision.walls[0].a.x - (12.25 + 4 * 50.5) / 1000) < 1e-15);
});

test("a drawing the game cannot play as drawn is refused, not trimmed", () => {
  const no = (drawing, code, ids) => assert.throws(() => compile(drawing, { map }), e => { assert.equal(e.code, code, e.stack); if (ids) assert.deepEqual(e.ids, ids); return true; });
  const wall = (id, a, b, more) => ({ id, kind: "wall", layerId: "structure", a, b, ...more });
  const plus = (...walls) => changed("harbor-gate", s => { s.entities.push(...walls); });
  // a second wall over the gate would keep it shut
  no(plus(wall("wall-b", [12 * T, 4 * T], [4 * T, 4 * T])), "WALLS_OVERLAP", ["wall-a", "wall-b"]);
  for (const fine of [wall("end-to-end", [10 * T, 4 * T], [12 * T, 4 * T]), wall("t-junction", [3 * T, 4 * T], [3 * T, 9 * T]), wall("beside", [2 * T, 4 * T + 1], [10 * T, 4 * T + 1])])
    assert.equal(compile(plus(fine), { map }).configuration.vision.walls.length, 3, fine.id);
  no(changed("harbor-gate", (s, e) => { e("wall-a").heightFt = 4; }), "OPENING_UNSUPPORTED", ["gate-a", "wall-a"]);
  const lights = n => changed("harbor-gate", s => { for (let i = 0; i < n; i++) s.entities.push({ id: "l" + i, kind: "light", layerId: "structure", at: [i * 100, 0], brightFt: 5, dimFt: 5 }); });
  assert.equal(compile(lights(64), { map }).configuration.lightIds.length, 64);
  no(lights(65), "NOT_PLAYABLE");
  const posts = n => changed("harbor-gate", s => { s.entities = Array.from({ length: n }, (_, i) => wall("p" + i, [i * 60, 0], [i * 60, 100])); });
  assert.equal(compile(posts(500), { map }).configuration.vision.walls.length, 500);
  no(posts(501), "NOT_PLAYABLE");
  no(changed("start-hall", (s, e) => { e("ledge").points = [[0, 0], [T, T], [T, 0], [0, T]]; }), "NOT_PLAYABLE");
  assert.throws(() => compile(scene("harbor-gate"), { map: "https://example.com/x.png" }), { code: "NOT_PLAYABLE" });
});

test("a drawn room is played: its door hides and holds, and opens for the hero beside it", { timeout: 120000 }, async t => {
  const { configuration } = compile(scene("start-hall"), { map: HALL });
  const f = await fixture(t, { configuration });
  const { one } = await f.players();
  const seen = () => one.state().tokens.some(k => k.name === "Hero B"), hero = () => f.token("Hero A");
  await f.move("Hero A", 0.475, 0.525);
  await f.move("Hero B", 0.675, 0.525); // on the ledge: behind it, its edge would hide the hero from the ground
  await f.sync(one, f.watcher);
  assert.equal(seen(), false);
  const step = () => f.action({ type: "move", id: hero().id, x: 0.525, y: 0.525 }, "Player One", "player");
  assert.match((await step())[1], /A wall is in the way/);
  const marker = () => one.messages.map(m => m.playerDoors || m.state?.playerDoors).filter(Boolean).at(-1)?.markers.find(m => m.tokenId);
  await until("the door is offered", marker);
  assert.deepEqual(await f.action({ type: "playerDoor", connection: one.id, map: HALL, handle: marker().handle, tokenId: hero().id, state: "open" }, "Player One", "player"), [204, ""]);
  await until("Hero B is seen", seen);
  const [status, said] = await step();
  assert.ok([200, 204].includes(status) && !/wall/.test(said), said);
  await f.sync(f.watcher);
  assert.equal(hero().x, 0.525);
  assert.equal(MapConfiguration.validateEnvelope(configuration, HALL).vision.doors[0].state, "closed", "the drawing's own setup is not touched");
});
