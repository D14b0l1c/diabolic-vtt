// Run from repository root: node --test app/tests/one-way-walls-play.test.js
// One-way walls in play: a wall may block sight and light from one side only (engine/one-way.js). Stored as an optional
// field on the wall, worked out for each viewer and each light from where it stands, set in the wall editor. A setup
// without one is read, checked, written and seen exactly as before.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const Vision = require("../engine/vision.js");
const OneWay = require("../engine/one-way.js");
const Runtime = require("../engine/vision-runtime.js");
const Movement = require("../engine/movement.js");
const Exploration = require("../engine/exploration.js");
const CarriedLight = require("../engine/carried-light.js");
const MapConfiguration = require("../engine/map-configuration.js");
const { sightShape } = require("../engine/sight-shape.js");
const { check } = require("../engine/vision-check.js");
const Core = require("../client/map-editor-core.js");
const Editor = require("../client/map-editor.js");
const { DM, HALL, seg, envelope, room, sheet, until, fixture } = require("./darkness-kit.js");

const grid = { squaresAcross: 20, width: 1000, height: 1000 };
// A wall down the middle of the hall, drawn from the top to the bottom: its left is the east half (engine/one-way.js).
// "left": a hero in the east half cannot see through it, a hero in the west half can.
const MIDDLE = seg(0.5, 0, 0.5, 1);
const rail = (blocks = "left") => ({ ...MIDDLE, blocks });
const config = (walls, extra = {}) => ({ ambient: "bright", walls, doors: [], windows: [], lights: [], ...extra });
const west = { x: 0.225, y: 0.525 }, east = { x: 0.775, y: 0.525 };
const viewer = position => ({ position, darkvisionFeet: 0 });
const xs = poly => poly.map(p => p.x);

// ---------- storage ----------
test("storage: the field is optional, left or right, on walls only; a setup without it is the same text as before", () => {
  const old = room("closed", "dark");
  assert.equal(JSON.stringify(MapConfiguration.validateEnvelope(old, HALL)), JSON.stringify(old), "byte for byte");
  assert.equal(JSON.stringify(Vision.validateConfig(old.vision)), JSON.stringify(old.vision));
  assert.equal(JSON.stringify(Core.toEnvelope(Core.create(old), HALL)), JSON.stringify(old), "through the editor's document too");
  for (const blocks of ["left", "right"]) {
    const e = envelope(HALL, { walls: [seg(0.1, 0.1, 0.2, 0.1), rail(blocks)] });
    assert.deepEqual(MapConfiguration.validateEnvelope(e, HALL), e);
    assert.equal(JSON.stringify(MapConfiguration.validateEnvelope(JSON.parse(JSON.stringify(e)), HALL)), JSON.stringify(e), "a round trip");
    assert.deepEqual(OneWay.validate(Vision.validateConfig(e.vision).walls.filter(w => w.blocks)), [rail(blocks)], "in the form the module reads");
    assert.deepEqual(Core.toEnvelope(Core.create(e), HALL), e);
  }
  for (const bad of ["both", "", true, false, null, undefined, 1, ["left"]])
    assert.throws(() => Vision.validateConfig(config([{ ...MIDDLE, blocks: bad }])), /blocks must be left or right/, String(bad));
  assert.throws(() => Vision.validateConfig(config([{ ...MIDDLE, oneWay: true }])), /unknown field/);
  assert.throws(() => Vision.validateConfig(config([], { windows: [rail()] })), /unknown field/, "a window takes no side");
  assert.throws(() => Vision.validateConfig(config([], { doors: [{ ...rail(), state: "closed" }] })), /unknown field/, "nor a door");
  // the module's own limit holds for a stored setup
  const many = n => envelope(HALL, { walls: Array.from({ length: n }, (_, i) => ({ ...seg(0.1, (i + 1) / 200, 0.9, (i + 1) / 200), blocks: "left" })) });
  assert.equal(MapConfiguration.validateEnvelope(many(OneWay.MAX_SEGMENTS), HALL).vision.walls.length, 100);
  assert.throws(() => MapConfiguration.validateEnvelope(many(OneWay.MAX_SEGMENTS + 1), HALL), /At most 100 one-way walls/);
  // a one-way wall counts in the room's budget like any wall
  assert.deepEqual(Vision.complexity(config([rail()])), Vision.complexity(config([MIDDLE])));
});

// ---------- the engine ----------
test("sight: each viewer is worked out against the walls that block from its side", () => {
  const c = config([seg(0.1, 0.1, 0.2, 0.1), rail()]), engine = Runtime.prepare(c, grid);
  assert.equal(engine.classify(viewer(west), east), "bright", "from the open side the wall is not there");
  assert.equal(engine.classify(viewer(east), west), "unseen", "from the other side it is a wall");
  assert.equal(engine.lineOfSight(west, east), true); assert.equal(engine.lineOfSight(east, west), false);
  assert.ok(Math.max(...xs(engine.visibility(viewer(west)).losPolygon)) > 0.99);
  assert.ok(Math.min(...xs(engine.visibility(viewer(east)).losPolygon)) >= 0.5 - 1e-9);
  // exactly the engine of a room with that wall, and of a room without it
  const shape = (e, at) => JSON.stringify(sightShape({ engine: e, grid, viewers: [viewer(at)], ambient: "bright" }));
  assert.equal(shape(engine, east), shape(Vision.createVision(config([c.walls[0], MIDDLE]), grid), east));
  assert.equal(shape(engine, west), shape(Vision.createVision(config([c.walls[0]]), grid), west));
  // flipped: the other way round
  const flipped = Runtime.prepare(config([c.walls[0], OneWay.flip(rail())]), grid);
  assert.equal(flipped.classify(viewer(west), east), "unseen"); assert.equal(flipped.classify(viewer(east), west), "bright");
  // the token filter: each hero from its own side, the table from both
  const tokens = [{ id: "a", sheetId: "A", x: west.x, y: west.y }, { id: "b", sheetId: "B", x: east.x, y: east.y }, { id: "w", x: 0.125, y: 0.225 }, { id: "e", x: 0.875, y: 0.225 }];
  const hero = heroId => ({ heroId, darkvisionFeet: 0, companionIds: [] });
  const ids = v => Runtime.visibleTokensFor({ config: c, grid, tokens, isDM: false, enabled: true, ...v }).map(t => t.id);
  assert.deepEqual(ids({ viewer: hero("A") }), ["a", "b", "w", "e"]);
  assert.deepEqual(ids({ viewer: hero("B") }), ["b", "e"]);
  assert.deepEqual(ids({ viewer: hero("B"), engine }), ["b", "e"]);
  assert.deepEqual(ids({ viewer: hero(null), heroes: [hero("B")] }), ["b", "e"]);
  assert.deepEqual(ids({ viewer: hero(null), heroes: [hero("A"), hero("B")] }), ["a", "b", "w", "e"]);
  // explored squares follow
  const seen = at => new Set(Exploration.squaresSeen({ engine, grid, viewer: viewer(at) }));
  assert.equal(seen(west).has(10 * 20 + 15), true); assert.equal(seen(east).size, 200);
  assert.equal(seen(east).has(10 * 20 + 2), false);
});

test("light: each light is worked out from where it stands, whoever looks", () => {
  // a dark room; a lamp in the west half shines through to the east, a lamp in the east half stops at the wall
  const lamp = position => ({ position, brightFeet: 20, dimFeet: 40 });
  const nearWest = { x: 0.425, y: 0.525 }, nearEast = { x: 0.575, y: 0.525 };
  const lit = (blocks, light, at, target) => Runtime.prepare(config([rail(blocks)], { ambient: "dark", lights: [lamp(light)] }), grid).classify(viewer(at), target);
  assert.equal(lit("left", nearWest, west, nearEast), "bright", "the west lamp lights the east, seen from the west");
  assert.equal(lit("left", nearWest, east, nearEast), "bright", "and by a hero standing in the east");
  assert.equal(lit("left", nearEast, east, nearWest), "unseen", "the east hero does not see through");
  assert.equal(lit("left", nearEast, west, nearWest), "dark", "the east lamp does not shine through, though the west hero looks through");
  assert.equal(lit("left", nearEast, west, nearEast), "bright", "and sees what it lights on its own side");
  assert.equal(lit("right", nearWest, east, nearEast), "dark", "flipped: the west lamp stops at the wall");
  // the lit areas of the shape agree with the points
  const e = Runtime.prepare(config([rail()], { ambient: "dark", lights: [lamp(nearWest), lamp(nearEast)] }), grid);
  const [fromWest, fromEast] = e.visibility(viewer(west)).illuminationMasks;
  assert.ok(Math.max(...xs(fromWest)) > 0.6, "the west lamp's area crosses the wall");
  assert.ok(Math.min(...xs(fromEast)) >= 0.5, "the east lamp's does not");
  // a carried light keeps the wall's side and is one more light
  const merged = CarriedLight.merge({ config: config([rail()], { ambient: "dark" }), lights: [lamp(nearEast)] }).config;
  assert.deepEqual(merged.walls, [rail()]);
  assert.equal(Runtime.prepare(merged, grid).classify(viewer(west), nearWest), "dark");
});

test("failing closed: without the module every wall blocks from both sides, and what cannot be worked out is refused", () => {
  const c = config([rail()]);
  for (const e of [Vision.createVision(c, grid), Vision.createVision(c, grid, "left")]) {
    assert.equal(e.classify(viewer(west), east), "unseen"); assert.equal(e.classify(viewer(east), west), "unseen");
  }
  assert.equal(Vision.lineOfSight(c, west, east), false);
  for (const sided of [() => { throw new Error("no"); }, () => null, () => [{ a: 1 }], () => [MIDDLE, MIDDLE], () => [{ a: { x: 0.5, y: NaN }, b: { x: 0.5, y: 1 } }]]) {
    const e = Vision.createVision(c, grid, sided);
    assert.throws(() => e.classify(viewer(west), east)); assert.throws(() => e.visibility(viewer(west))); assert.throws(() => e.lineOfSight(west, east));
  }
  // a token cannot walk through it from either side
  for (const [from, to] of [[west, east], [east, west]])
    assert.deepEqual(Movement.blocked({ config: c, grid, from, to, size: 1 }), Movement.blocked({ config: config([MIDDLE]), grid, from, to, size: 1 }));
  assert.equal(Movement.blocked({ config: c, grid, from: west, to: east, size: 1 }).blocked, true);
});

test("a room with no one-way wall takes the engine's one set of walls: nothing is asked, nothing differs", () => {
  const c = room("closed", "dark").vision;
  let asked = 0;
  const usual = Vision.createVision(c, grid), same = Vision.createVision(c, grid, () => { asked++; throw new Error("not asked"); }), made = Runtime.prepare(c, grid);
  for (const at of [west, east]) {
    const v = { position: at, darkvisionFeet: 60 };
    const shapes = [usual, same, made].map(e => JSON.stringify(sightShape({ engine: e, grid, viewers: [v], ambient: "dark" })));
    assert.equal(shapes[1], shapes[0]); assert.equal(shapes[2], shapes[0]);
    assert.deepEqual(Exploration.squaresSeen({ engine: same, grid, viewer: v }), Exploration.squaresSeen({ engine: usual, grid, viewer: v }));
    assert.equal(same.visibility(v).rayTests, usual.visibility(v).rayTests, "the same work");
  }
  assert.equal(asked, 0);
});

test("the room check says of a one-way wall what it says of any wall", () => {
  const run = walls => check({ config: config(walls), grid, picture: { width: 1000, height: 1000 }, arrival: [west] });
  const usual = run([MIDDLE]);
  assert.deepEqual(usual.findings, []);
  assert.deepEqual(run([rail()]), usual); assert.deepEqual(run([rail("right")]), usual);
  // a one-way wall closing a corner is a join, not a gap
  const corner = [seg(0.2, 0.2, 0.6, 0.2), { ...seg(0.6, 0.2, 0.6, 0.6), blocks: "right" }];
  assert.deepEqual(run(corner), run(corner.map(({ a, b }) => ({ a, b }))));
  assert.equal(run(corner).findings.some(f => f.level === "problem"), false);
});

// ---------- the editor ----------
test("the editor's document: make a wall one-way, flip it, make it ordinary again, with undo and redo", () => {
  let d = Core.create(envelope(HALL, { walls: [seg(0.1, 0.1, 0.2, 0.1), MIDDLE] }));
  const at = () => d.current.vision.walls[1];
  d = Core.setOneWay(d, 1, true);
  assert.deepEqual(at(), rail("left"));
  assert.deepEqual(MapConfiguration.validateEnvelope(Core.toEnvelope(d, HALL), HALL), Core.toEnvelope(d, HALL));
  d = Core.flipOneWay(d, 1);
  assert.deepEqual(at(), OneWay.flip(rail("left")), "as the module flips it");
  d = Core.setOneWay(d, 1, true);
  assert.deepEqual(at(), rail("right"), "ticking it again keeps the side");
  // moving and splitting keep it; another kind of line has no side
  assert.equal(Core.moveEndpoint(d, { kind: "wall", index: 1 }, "b", { x: 0.5, y: 0.9 }).current.vision.walls[1].blocks, "right");
  assert.deepEqual(Core.splitSegment(d, { kind: "wall", index: 1 }, 0.5).current.vision.walls.slice(1).map(w => w.blocks), ["right", "right"]);
  assert.deepEqual(Core.convertSegment(d, { kind: "wall", index: 1 }, "window").current.vision.windows, [MIDDLE]);
  d = Core.setOneWay(d, 1, false);
  assert.deepEqual(at(), MIDDLE, "the field is gone, not false");
  assert.equal(d.past.length, 4);
  d = Core.undo(d); assert.deepEqual(at(), rail("right"));
  d = Core.undo(Core.undo(d)); assert.deepEqual(at(), rail("left"));
  d = Core.undo(d); assert.deepEqual(at(), MIDDLE);
  d = Core.redo(d); assert.deepEqual(at(), rail("left"));
  assert.throws(() => Core.flipOneWay(d, 0), /not one-way/);
  assert.throws(() => Core.setOneWay(d, 1, "yes"), /on or off/);
  assert.throws(() => Core.setOneWay(d, 5, true)); assert.throws(() => Core.flipOneWay(d, 5));
});

test("the editor: a box and a button for a selected wall, one undo step each, and a tick on the side that cannot see through", () => {
  const env = { grid: { width: 1000, height: 1000, squareSizePx: 50, offsetXPx: 0, offsetYPx: 0 }, rect: { left: 0, top: 0, width: 1000, height: 1000 } };
  const send = (S, ev) => Editor.step(S, ev, env);
  let S = Editor.start(envelope(HALL, { walls: [MIDDLE, seg(0.2, 0.3, 0.4, 0.7)], doors: [{ ...seg(0.1, 0.1, 0.2, 0.1), state: "closed" }] }, { doorIds: ["d"] }), HALL);
  const wall = () => S.doc.current.vision.walls[0], ticks = () => Editor.drawList(S, env).filter(d => d.role === "one-way");
  assert.equal(send(S, { type: "oneWay", value: true }), S, "nothing selected: nothing changes");
  S = send(S, { type: "pick", kind: "door", index: 0 });
  assert.equal(Editor.panelModel(S).selection.wall, null, "a door has no such box");
  assert.equal(send(S, { type: "oneWay", value: true }), S); assert.equal(send(S, { type: "flip" }), S);
  S = send(S, { type: "pick", kind: "wall", index: 0 });
  assert.deepEqual(Editor.panelModel(S).selection.wall, { oneWay: false, blocksSight: true, blocksMovement: true });
  assert.equal(Editor.panelModel(S).selection.label, "Wall selected");
  assert.equal(send(S, { type: "flip" }), S, "an ordinary wall has no side to flip");
  assert.equal(send(S, { type: "oneWay", value: false }), S);
  assert.deepEqual(ticks(), []);
  const before = Editor.drawList(S, env);
  S = send(S, { type: "oneWay", value: true });
  assert.deepEqual(wall(), rail("left")); assert.equal(S.doc.past.length, 1); assert.equal(Editor.dirty(S), true);
  assert.equal(send(S, { type: "oneWay", value: true }), S, "already set: no new undo step");
  assert.deepEqual(Editor.panelModel(S).selection.wall, { oneWay: true, blocksSight: true, blocksMovement: true });
  assert.equal(Editor.panelModel(S).selection.label, "Wall selected (one-way)");
  assert.deepEqual(Editor.drawList(S, env).filter(d => d.role !== "one-way"), before, "everything else is drawn as it was");
  // the tick starts on the wall's middle and ends on the side that cannot see through
  const end = t => ({ x: t.x2 / 1000, y: t.y2 / 1000 });
  let [tick] = ticks();
  assert.equal(ticks().length, 1);
  assert.deepEqual([tick.x1, tick.y1, tick.index, tick.stroke, tick.dash], [500, 500, 0, Editor.COLOURS.wall, ""]);
  assert.equal(OneWay.sideOf(wall(), end(tick)), "left");
  assert.deepEqual(OneWay.wallsFor({ oneWay: [wall()], point: end(tick) }), [MIDDLE], "a hero standing there is blocked");
  S = send(S, { type: "flip" });
  assert.deepEqual(wall(), rail("right")); assert.equal(S.doc.past.length, 2);
  [tick] = ticks();
  assert.equal(OneWay.sideOf(wall(), end(tick)), "right");
  assert.ok(tick.x2 < 500 && tick.y2 === 500, "now on the west side");
  S = send(S, { type: "undo" });
  assert.deepEqual(wall(), rail("left"));
  S = send(S, { type: "undo" });
  assert.deepEqual(wall(), MIDDLE); assert.equal(Editor.dirty(S), false);
  S = send(send(S, { type: "redo" }), { type: "redo" });
  assert.deepEqual(wall(), rail("right"));
  // a slanted wall, either side: the tick is on the side the module names
  S = send(S, { type: "pick", kind: "wall", index: 1 });
  S = send(S, { type: "oneWay", value: true });
  for (const side of ["left", "right"]) {
    const t = ticks().find(d => d.index === 1);
    assert.equal(S.doc.current.vision.walls[1].blocks, side);
    assert.equal(OneWay.sideOf(S.doc.current.vision.walls[1], end(t)), side);
    assert.ok(Math.abs(Math.hypot(t.x2 - t.x1, t.y2 - t.y1) - 14) < 1e-9, "a short tick");
    S = send(S, { type: "flip" });
  }
  const svg = Editor.svgMarkup(Editor.drawList(S, env));
  assert.doesNotMatch(svg, /filter|gradient|opacity|<animate|url\(/);
  for (const d of Editor.drawList(S, env)) assert.ok(Object.values(Editor.COLOURS).includes(d.stroke), d.stroke);
  // the page has the box, the button and the words
  const html = fs.readFileSync(path.join(__dirname, "../client/index.html"), "utf8");
  assert.match(html, /<label><input type="checkbox" id="mapEditorOneWay"> One-way wall<\/label>/);
  assert.match(html, /<button class="mini" id="mapEditorFlip" data-action="flip">Flip side<\/button>/);
  assert.match(html, /Heroes on the side with the tick cannot see through; heroes on the other side can\./);
});

// ---------- the server ----------
const LEAK = /"(walls|doors|windows|lights|doorIds|lightIds|vision|configuration|blocks)"/;
const names = screen => screen.state().tokens.filter(k => k.map === HALL).map(k => k.name).sort();
async function preview(f, hero) {
  const r = await fetch(f.base + "/api/hero-preview?map=" + encodeURIComponent(HALL) + "&hero=" + hero, { headers: DM });
  assert.equal(r.status, 200);
  return r.json();
}
const tokenNames = (f, seen) => seen.tokenIds.map(id => f.watcher.state().tokens.find(k => k.id === id).name).sort();
const squares = screen => Exploration.decode(screen.state().explored, grid);
// Hero A stands in the west half (square 4,10), Hero B in the east half (15,10). A ghoul beside each.
async function ghouls(f) {
  await f.dm({ type: "add", name: "Ghoul West", kind: "monster", map: HALL, x: 0.125, y: 0.225, hpMax: 10, url: "" });
  await f.dm({ type: "add", name: "Ghoul East", kind: "monster", map: HALL, x: 0.875, y: 0.225, hpMax: 10, url: "" });
  await f.sync(f.watcher);
}

test("server: two heroes either side of a one-way wall are sent different tokens, sight and explored squares; flipping swaps them", async t => {
  const f = await fixture(t, { configuration: envelope(HALL, { walls: [rail("left")] }) });
  await ghouls(f);
  const { one, two, table } = await f.players();
  // Hero A, on the open side, is sent the far ghoul and the far hero; Hero B is not
  assert.deepEqual(names(one), ["Ghoul East", "Ghoul West", "Hero A", "Hero B"]);
  assert.deepEqual(names(two), ["Ghoul East", "Hero B"]);
  assert.equal(one.raw.includes("Ghoul East"), true);
  assert.equal(two.raw.includes("Ghoul West"), false, "not anywhere in what Player Two was sent");
  assert.deepEqual(names(table), ["Ghoul East", "Ghoul West", "Hero A", "Hero B"], "the table sees what the heroes see between them");
  assert.ok(Math.max(...xs(one.state().sight.see[0])) > 0.99 && Math.min(...xs(one.state().sight.see[0])) < 0.01, "Hero A sees the whole hall");
  assert.ok(Math.min(...xs(two.state().sight.see[0])) >= 0.5, "Hero B sees no further than the wall");
  // explored: Hero A both halves, Hero B its own
  assert.equal(Exploration.count(squares(one)), 400); assert.equal(Exploration.count(squares(two)), 200);
  assert.equal(Exploration.has(squares(one), 4 * 20 + 17), true); assert.equal(Exploration.has(squares(two), 4 * 20 + 2), false);
  for (const s of [one, two, table]) assert.equal(LEAK.test(s.raw), false, s.name + ": nothing of the walls is sent");
  // the DM's "See the map as" agrees with each player
  for (const [hero, screen] of [["hero-00a", one], ["hero-00b", two]]) {
    const seen = await preview(f, hero);
    assert.equal(seen.ok, true);
    assert.deepEqual(tokenNames(f, seen), names(screen));
    assert.deepEqual(seen.sight, { ambient: screen.state().sight.ambient, see: screen.state().sight.see });
    assert.equal(seen.explored, screen.state().explored);
  }
  // the stored file has the field, and the DM reads it back
  assert.deepEqual(JSON.parse(fs.readFileSync(f.configFile(HALL), "utf8")).vision.walls, [rail("left")]);

  // the DM flips the wall: new screens, so that what is sent from here on is all there is to read
  await f.config({ type: "save", url: HALL, configuration: envelope(HALL, { walls: [OneWay.flip(rail("left"))] }) });
  const again = await f.players();
  assert.deepEqual(names(again.one), ["Ghoul West", "Hero A"]);
  assert.deepEqual(names(again.two), ["Ghoul East", "Ghoul West", "Hero A", "Hero B"]);
  assert.equal(again.one.raw.includes("Ghoul East"), false, "not anywhere in what Player One is sent now");
  assert.equal(again.two.raw.includes("Ghoul West"), true);
  assert.ok(Math.max(...xs(again.one.state().sight.see[0])) <= 0.5);
  assert.ok(Math.min(...xs(again.two.state().sight.see[0])) < 0.01);
  assert.equal(Exploration.count(squares(again.two)), 400, "Hero B has now seen the west half too");
  for (const [hero, screen] of [["hero-00a", again.one], ["hero-00b", again.two]]) {
    const seen = await preview(f, hero);
    assert.deepEqual(tokenNames(f, seen), names(screen));
    assert.deepEqual(seen.sight.see, screen.state().sight.see);
  }
  // a hero who walks round to the other side is worked out from there
  await f.move("Hero A", 0.775, 0.725);
  await until("Hero A sees from the east", () => names(again.one).length === 4);
  assert.ok(Math.min(...xs(again.one.state().sight.see[0])) < 0.01);
  await f.move("Hero A", 0.225, 0.525);
  await until("Hero A is back in the west", () => names(again.one).length === 2);
  assert.equal(f.output.includes("could not be"), false, f.output);
});

test("server: a carried torch shines through a one-way wall from its open side only", async t => {
  const f = await fixture(t, { configuration: envelope(HALL, { ambient: "dark", walls: [rail("left")] }) });
  // Hero A stands close to the wall on its west side and lights a torch: 40 feet, eight squares
  await f.move("Hero A", 0.425, 0.525);
  const { one, two } = await f.players();
  const lit = screen => screen.state().sight.see.flatMap(r => r.lit);
  assert.deepEqual([one, two].map(s => s.state().sight.see), [[], []], "dark, and nobody sees anything");
  assert.deepEqual(await f.action({ type: "carryLight", id: "hero-00a", source: "torch" }, "Player One", "player"), [204, ""]);
  await until("the torch is seen", () => lit(one).length === 1 && lit(two).length === 1);
  await f.sync(one, two);
  // from the west the wall is open: the torch lights both sides, and Hero B, standing in its light, sees that much of its own side
  assert.ok(Math.max(...xs(lit(one)[0])) > 0.7 && Math.min(...xs(lit(one)[0])) < 0.2, "the light crosses the wall");
  assert.deepEqual(lit(two), lit(one), "one light, the same area for both");
  assert.ok(Math.min(...xs(two.state().sight.see[0].los)) >= 0.5, "but Hero B's line of sight stops at the wall");
  assert.deepEqual(names(one), ["Hero A", "Hero B"]); assert.deepEqual(names(two), ["Hero B"], "the bearer is not seen through it");
  assert.equal(Exploration.has(squares(two), 10 * 20 + 9), false); assert.equal(Exploration.has(squares(two), 10 * 20 + 11), true);
  assert.deepEqual((await preview(f, "hero-00b")).sight.see, two.state().sight.see);

  // flipped: the torch now stands on the side the wall blocks from. Its light stops there, and Hero B looks through at it
  await f.config({ type: "save", url: HALL, configuration: envelope(HALL, { ambient: "dark", walls: [rail("right")] }) });
  await until("the light stops at the wall", () => lit(one).length === 1 && Math.max(...xs(lit(one)[0])) <= 0.5);
  await f.sync(one, two);
  assert.deepEqual(lit(two), lit(one));
  assert.ok(Math.max(...xs(one.state().sight.see[0].los)) <= 0.5);
  assert.ok(Math.min(...xs(two.state().sight.see[0].los)) < 0.01, "Hero B's line of sight goes through");
  assert.deepEqual(names(one), ["Hero A"]); assert.deepEqual(names(two), ["Hero A", "Hero B"]);
  assert.deepEqual((await preview(f, "hero-00a")).sight.see, one.state().sight.see);
  assert.deepEqual((await preview(f, "hero-00b")).sight.see, two.state().sight.see);
  assert.equal(f.output.includes("could not be"), false, f.output);
});

// What the players of a room with no one-way wall are sent of their sight, worked out on the revision before one-way walls
// went into play (the same steps, the hash of the same text). It must not change.
const BEFORE = "c859cfc77edf1023d16e50ab5b9f06f34263e5fabcab9f3934e8433c987435ff:29634";
test("server: a room without one-way walls is sent the same sight, to the byte, as before one-way walls", async t => {
  const f = await fixture(t, { configuration: room("open", "dark") });
  await ghouls(f);
  const { one, two, table } = await f.players();
  assert.deepEqual(await f.action({ type: "carryLight", id: "hero-00b", source: "torch" }, "Player Two", "player"), [204, ""]);
  await until("the torch is seen", () => two.state().sight.see.length === 1);
  await f.sync(one, two, table);
  const sent = JSON.stringify([one, two, table].map(s => [s.state().sight, s.state().explored, names(s)]));
  assert.ok(sent.length > 2000, "there is something to compare");
  assert.equal(crypto.createHash("sha256").update(sent).digest("hex") + ":" + sent.length, BEFORE);
});
