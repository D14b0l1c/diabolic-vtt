// Run from repository root: node --test app/tests/sight-broadcast.test.js
// Where vision is applied to a room, each player's screen is also sent the shape of what its hero sees there (state.sight):
// polygons and nothing else. The DM is sent none, a room without vision has none, and a shape that cannot be made is one
// that sees nothing. A room of many lamps is sent in the packed form (sight-shape-packed.test.js), not dark.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const SightShape = require("../engine/sight-shape.js");
const { HALL, OTHER, seg, envelope, room, until, fixture } = require("./darkness-kit.js");

const BOUND = 64 * 1024; // bytes of JSON a sight may take: sight-shape.js allows 2000 points in the plain form, 60000 bytes packed
const xs = poly => poly.map(p => p.x);
const SECRET = /"(walls|doors|windows|lights|doorIds|lightIds|brightFeet|dimFeet|position|vision|configuration)"|hall-door|hall-lamp/;

test("two heroes on either side of a wall are sent different shapes, the table both, and nothing of the room's setup", async t => {
  const f = await fixture(t);
  const { one, two, table } = await f.players();
  const a = one.state().sight, b = two.state().sight, both = table.state().sight;
  for (const s of [a, b, both]) assert.deepEqual(Object.keys(s).sort(), ["ambient", "map", "see"]);
  assert.deepEqual([a.map, a.ambient, a.see.length], [HALL, "bright", 1]);
  assert.deepEqual([b.map, b.ambient, b.see.length], [HALL, "bright", 1]);
  assert.notDeepEqual(a.see, b.see);
  assert.ok(a.see[0].length >= 3 && Math.max(...xs(a.see[0])) <= 0.5, "Hero A sees the left half and no further than the wall");
  assert.ok(b.see[0].length >= 3 && Math.min(...xs(b.see[0])) >= 0.5, "Hero B sees the right half");
  for (const p of [...a.see[0], ...b.see[0]]) assert.deepEqual(Object.keys(p), ["x", "y"], "a point is two numbers");
  assert.deepEqual(both.see, [a.see[0], b.see[0]], "no hero chosen: what the heroes in the room see, one shape each");
  // the hello a screen connects with carries it too
  assert.deepEqual(one.hello.state.sight, a);
  // a move is sent to every screen as its own shape
  await f.move("Hero A", 0.125, 0.125);
  await f.sync(one, two, table);
  assert.notDeepEqual(one.state().sight.see, a.see);
  assert.deepEqual(two.state().sight, b, "the other hero's shape is as it was");
  assert.deepEqual(table.state().sight.see, [one.state().sight.see[0], b.see[0]]);
  // everything these screens were ever sent, as text: the keys of the configuration and its ids are not in it
  for (const s of [one, two, table]) {
    assert.ok(s.raw.includes('"sight"'));
    assert.equal(SECRET.test(s.raw), false, s.name + " was sent part of the configuration: " + (s.raw.match(SECRET) || [])[0]);
  }
});

test("the DM is sent no shape; with vision off, or in a room without vision, nobody is", async t => {
  const f = await fixture(t);
  const { one, table } = await f.players();
  assert.ok(one.state().sight && table.state().sight);
  assert.equal(f.watcher.raw.includes('"sight"'), false, "the DM, in the hello and in every state since");
  // the whole party moves to a room without vision
  await f.dm({ type: "map", url: OTHER });
  await f.sync(one, table);
  assert.equal("sight" in one.state(), false);
  assert.equal("sight" in table.state(), false);
  await f.dm({ type: "map", url: HALL });
  await f.sync(one, table);
  assert.equal(one.state().sight.map, HALL);
  await f.config({ type: "toggle", url: HALL, enabled: false });
  await until("vision off", () => !("sight" in one.state()) && !("sight" in table.state()));
  assert.equal(f.watcher.raw.includes('"sight"'), false);
});

test("vision never switched on: no screen is sent the field at all", async t => {
  const f = await fixture(t, { enabled: false });
  const { one, two, table } = await f.players();
  await f.move("Hero A", 0.125, 0.125);
  await f.sync(one, two, table);
  for (const s of [one, two, table, f.watcher]) assert.equal(s.raw.includes('"sight"'), false, s.name);
});

test("a hero without a token in the room, and an empty table, see nothing; a chosen hero changes the shape at once", async t => {
  const f = await fixture(t);
  const s = await f.screen("player", "Player One");
  assert.equal(s.state().sight.see.length, 2, "no hero chosen: the table");
  await s.play("hero-00a");
  await until("Hero A's shape", () => s.state().sight.see.length === 1);
  await f.dm({ type: "remove", id: f.token("Hero A").id });
  await until("no token", () => s.state().sight.see.length === 0);
  assert.deepEqual(s.state().sight, { map: HALL, ambient: "bright", see: [] });
  await f.dm({ type: "remove", id: f.token("Hero B").id });
  const table = await f.screen("player", "Table");
  assert.deepEqual(table.state().sight, { map: HALL, ambient: "bright", see: [] });
});

test("opening a door changes the next shape", async t => {
  const f = await fixture(t);
  const { one, two } = await f.players();
  const before = one.state().sight;
  assert.ok(Math.max(...xs(before.see[0])) <= 0.5);
  await f.config({ type: "save", url: HALL, configuration: room("open") });
  await until("the open door", () => Math.max(...xs(one.state().sight.see[0])) > 0.9);
  await until("the open door from the other side", () => Math.min(...xs(two.state().sight.see[0])) < 0.1); // each screen is sent its own
  await f.config({ type: "save", url: HALL, configuration: room("closed") });
  await until("the closed door", () => { assert.deepEqual(one.state().sight, before); return true; });
});

test("in a dark room the shape is line of sight with the lit areas, and still no light is named", async t => {
  const f = await fixture(t, { configuration: room("closed", "dark") });
  const { one, two } = await f.players();
  const a = one.state().sight, b = two.state().sight;
  assert.equal(a.ambient, "dark");
  assert.deepEqual(Object.keys(a.see[0]).sort(), ["lit", "los"]);
  assert.equal(a.see[0].lit.length, 1);
  assert.ok(Math.max(...xs(a.see[0].los), ...xs(a.see[0].lit[0])) <= 0.5);
  // Hero B has no light on its side: its line of sight and the lamp's area do not meet
  assert.ok(Math.min(...xs(b.see[0].los)) >= 0.5 && Math.max(...xs(b.see[0].lit[0])) <= 0.5);
  for (const s of [one, two]) assert.equal(SECRET.test(s.raw), false);
});

test("a configuration that cannot be read: the shape sees nothing, the field is still sent", async t => {
  const f = await fixture(t);
  const { one, two, table } = await f.players();
  fs.writeFileSync(f.configFile(HALL), "{ not a configuration");
  await f.move("Hero A", 0.125, 0.275);
  await f.sync(one, two, table);
  for (const s of [one, two, table]) assert.deepEqual(s.state().sight, { map: HALL, ambient: "dark", see: [] }, s.name);
  assert.deepEqual(one.state().tokens.map(k => k.name), ["Hero A"], "and the tokens are its own only, as before");
  assert.equal("sight" in f.watcher.state(), false);
  // repaired: a real shape again
  await f.config({ type: "save", url: HALL, configuration: room("closed") });
  await until("a shape again", () => one.state().sight.see.length === 1);
});

test("a dark room of 40 lamps: every screen is sent what its hero sees, each lamp's area once, and nothing is logged", async t => {
  // every lamp's area is part of every hero's shape, about 130 points each: more than the plain form holds
  const lights = Array.from({ length: 40 }, (x, i) => ({ position: { x: 0.05 + 0.1 * (i % 10), y: 0.1 + 0.2 * Math.floor(i / 10) }, brightFeet: 5, dimFeet: 10 }));
  const f = await fixture(t, { configuration: envelope(HALL, { ambient: "dark", lights }, { lightIds: lights.map((l, i) => "lamp-" + i) }) });
  const { one, two, table } = await f.players();
  function check() {
    for (const [screen, heroes] of [[one, ["Hero A"]], [two, ["Hero B"]], [table, ["Hero A", "Hero B"]]]) {
      const state = screen.state(), sight = state.sight;
      assert.deepEqual(Object.keys(sight), ["map", "ambient", "see", "areas"], screen.name + ": packed, and not reduced");
      assert.deepEqual([sight.map, sight.ambient, sight.see.length, sight.areas.length], [HALL, "dark", heroes.length, 40], screen.name);
      for (const r of sight.see) {
        assert.deepEqual(Object.keys(r), ["los", "lit"]);
        assert.match(r.los, /^([A-Za-z0-9_-]{5}){3,}$/);
        assert.deepEqual(r.lit, Array.from({ length: 40 }, (x, i) => i), "an open room: every lamp's area, by its place in areas");
      }
      for (const area of sight.areas) assert.match(area, /^([A-Za-z0-9_-]{5}){3,}$/);
      assert.ok(Buffer.byteLength(JSON.stringify(sight)) < BOUND);
      assert.equal(SECRET.test(screen.raw), false, screen.name + " was sent part of the configuration: " + (screen.raw.match(SECRET) || [])[0]);
      assert.equal(/lamp-d+/.test(screen.raw), false);
      assert.ok(heroes.every(name => state.tokens.some(k => k.name === name)), screen.name + " keeps its own token");
    }
    assert.deepEqual(table.state().sight.areas, one.state().sight.areas, "two heroes, and each lamp's area still once");
    assert.doesNotMatch(f.output, /What is seen|Vision could not be worked out|Exploration is not recorded|Error|Unhandled/);
  }
  check();
  await f.move("Hero A", 0.125, 0.275);
  await f.move("Hero A", 0.125, 0.325);
  await f.sync(one, two, table);
  check();
  assert.equal(one.state().sight.see[0].los.length, 4 * 5, "no walls: the line of sight is the picture's four corners");
  assert.deepEqual(one.state().tokens.map(k => k.name).sort(), ["Hero A", "Hero B"], "tokens follow the token rule: the lamps light both");
});

test("a setup the engine refuses: every shape sees nothing, it is logged once, and the game goes on", async t => {
  const f = await fixture(t);
  const { one, two, table } = await f.players();
  // a zero-length wall, written past the check a save goes through
  fs.writeFileSync(f.configFile(HALL), JSON.stringify(envelope(HALL, { walls: [seg(0.5, 0.5, 0.5, 0.5)] })));
  await f.move("Hero A", 0.125, 0.275);
  await f.move("Hero A", 0.125, 0.325);
  await f.sync(one, two, table);
  for (const s of [one, two, table]) assert.deepEqual(s.state().sight, { map: HALL, ambient: "dark", see: [] }, s.name);
  assert.deepEqual(one.state().tokens.map(k => k.name), ["Hero A"]);
  assert.deepEqual(two.state().tokens.map(k => k.name), ["Hero B"]);
  assert.equal((f.output.match(/Vision could not be worked out/g) || []).length, 1, "logged once: " + f.output);
  await f.config({ type: "save", url: HALL, configuration: room("closed") });
  await until("a shape again", () => one.state().sight.see.length === 1);
});

test("the largest shape stays under 64 KiB of JSON", async t => {
  // the most a shape may hold, every number with all four decimals
  let n = 0;
  const point = () => ({ x: 0.1111 + (n++ % 8) * 0.1111, y: 0.8889 - (n % 8) * 0.1111 });
  const poly = k => Array.from({ length: k }, point);
  const engine = { visibility: () => ({ losPolygon: poly(1000), illuminationMasks: [poly(500), poly(500)], singlePolygon: false, polygon: [] }) };
  const grid = { squaresAcross: 20, width: 1000, height: 1000 }, viewer = { position: { x: 0.5, y: 0.5 }, darkvisionFeet: 0 };
  const most = SightShape.sightShape({ engine, grid, viewers: [viewer], ambient: "dark" });
  assert.equal(most.see[0].los.length + most.see[0].lit[0].length + most.see[0].lit[1].length, SightShape.MAX_POINTS);
  const worst = Buffer.byteLength(JSON.stringify({ map: "/map-uploads/" + "m".repeat(200) + ".png", ...most }));
  assert.ok(worst < BOUND, "2000 points: " + worst + " bytes");
  // one point more is the packed form, and the most that holds is under the bound too: points that are all needed, five characters each
  const ring = k => Array.from({ length: k }, (x, i) => ({ x: 0.5 + 0.45 * Math.cos(2 * Math.PI * i / k), y: 0.5 + 0.45 * Math.sin(2 * Math.PI * i / k) }));
  const full = SightShape.sightShape({ engine: { visibility: () => ({ losPolygon: ring(3000), illuminationMasks: Array.from({ length: 64 }, () => ring(3000)), singlePolygon: false, polygon: [] }) }, grid, viewers: Array.from({ length: 6 }, () => viewer), ambient: "dark" });
  const packed = Buffer.byteLength(JSON.stringify({ map: "/map-uploads/" + "m".repeat(200) + ".png", ...full }));
  assert.equal(full.reduced, "dropped");
  assert.ok(JSON.stringify(full).length > SightShape.MAX_PACKED_BYTES - 15000 && JSON.stringify(full).length <= SightShape.MAX_PACKED_BYTES && packed < BOUND, "packed: " + packed + " bytes");
  // and on a running server: a room full of pillars, close to what one shape may hold
  const walls = [];
  for (let i = 0; i < 160; i++) { const x = 0.03 + 0.06 * (i % 16), y = 0.05 + 0.09 * Math.floor(i / 16); walls.push(seg(x, y, x + 0.02, y + 0.013)); }
  const f = await fixture(t, { configuration: envelope(HALL, { walls }) });
  const one = await f.screen("player", "Player One", "hero-00a"), table = await f.screen("player", "Table");
  const points = one.state().sight.see.reduce((sum, p) => sum + p.length, 0), bytes = Buffer.byteLength(JSON.stringify(one.state().sight));
  t.diagnostic("160 pillars: " + points + " points, " + bytes + " bytes for one hero; table " + Buffer.byteLength(JSON.stringify(table.state().sight)) + " bytes");
  assert.ok(points > 500 && points <= SightShape.MAX_POINTS, points + " points");
  assert.ok(bytes < BOUND);
  assert.ok(Buffer.byteLength(JSON.stringify(table.state().sight)) < BOUND);
});
