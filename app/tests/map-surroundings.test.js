// Run from repository root: node --test app/tests/map-surroundings.test.js
// What is round a drawn room (engine/environment.js; docs/map-surroundings.md): the surroundings hold together and can be drawn, and
// Sounding Reach, a test world of 19 rooms from a space station to the other side of the world, is travelled there and back with no DM.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");
const Environment = require("../engine/environment.js");
const Travel = require("../engine/atlas-travel.js");
const Atlas = require("../engine/atlas.js");
const Scene = require("../engine/scene-model.js");
const Core = require("../client/map-builder-core.js");
const Kits = require("../engine/map-kits.js");
const { apply } = require("../engine/scene-commands.js");
const { compile } = require("../engine/scene-compile.js");
const { apiFixture, until } = require("./api-test-kit.js");

const { kindOfName } = require("../engine/improvised-actions.js");
const T = 1024, kits = Kits.load(path.join(__dirname, "..", "client", "map-kits"), { size: b => ({ width: b.readUInt32BE(16), height: b.readUInt32BE(20) }) });
const board = (columns, rows, more = {}) => Scene.validateScene({ schemaVersion: 1, boardId: "b", role: "tactical", grid: { columns, rows, feetPerSquare: 5, pixelsPerSquare: 20 }, frame: { datumId: "ground", originElevationFt: 0, axisSign: 1 }, packRefs: [],
  layers: [{ id: "ground", order: 0 }, { id: "furniture", order: 10 }, { id: "structure", order: 20 }], entities: [], ...more });

test("every surroundings can be drawn, on the smallest board and on a large one, and changes nothing in play but the light and what heroes can use", () => {
  assert.equal(new Set(Environment.PRESETS.map(p => p.id)).size, Environment.PRESETS.length);
  for (const g of Environment.GROUPS) assert.ok(Environment.PRESETS.some(p => p.group === g), g);
  const art = new Set(kits.flatMap(k => k.assets.map(a => k.id + "/" + a.id)));
  for (const p of Environment.PRESETS) for (const [columns, rows] of [[5, 5], [40, 25]]) {
    for (const name of [p.ground, p.floor, p.wall, p.door, ...p.props]) assert.ok(art.has(name), p.id + " wants " + name);
    const empty = board(columns, rows, { environmentId: p.id, ambient: p.light, frame: Environment.frameOf(p) }), { scene } = apply(empty, Core.starter(empty, p, kits));
    assert.deepEqual(Kits.missing(kits, scene, null), [], p.id); assert.equal(scene.entities.length, 1 + p.shapes.length + p.things.length);
    for (const e of scene.entities.filter(e => e.kind === "prop")) for (const q of Core.outline(scene, e, n => kits.flatMap(k => k.assets.map(a => [k.id + "/" + a.id, a.squares])).find(x => x[0] === n)[1])) assert.ok(q[0] >= 0 && q[1] >= 0 && q[0] <= columns * T && q[1] <= rows * T, p.id + ": " + e.asset + " reaches off the board");
    const setup = s => compile(s, { map: "/map-uploads/a.png" }).configuration, { usable = [], ...drawn } = setup(scene); assert.deepEqual(drawn, setup(board(columns, rows, { ambient: p.light })), p.id);
    // a barrel that stands on the board is a barrel heroes can use (docs/improvised-actions.md); it blocks nothing and lights nothing
    assert.deepEqual(usable.map(u => u.id), scene.entities.filter(e => e.kind === "prop" && kindOfName(e.asset.split("/")[1].replace(/-/g, " "))).map(e => "drawn-" + e.id), p.id);
    assert.ok(Environment.PRESETS.length < 60 && Environment.tell({ environment: p.id, frame: scene.frame }).startsWith(p.words));
  }
  assert.deepEqual(Core.starter(board(5, 5), Environment.of("reef"), []), null, "a server without the art draws nothing");
});

test("a place is told in plain words, its height once and from the right sea", () => {
  const room = (id, heightFt) => ({ environment: id, frame: Environment.frameOf(Environment.of(id), heightFt) });
  assert.equal(Environment.tell(room("reef")), "Under water, where the sunlight still reaches. 30 feet below the sea."); assert.match(Environment.tell(room("sea-floor", -12080)), / 12,080 feet below the sea\.$/);
  assert.match(Environment.tell(room("far-side", 1)), / 1 foot above the far side's sea\.$/); assert.ok(!/feet/.test(Environment.tell(room("open-space", 500)) + Environment.tell(room("open-land", 0))));
  assert.equal(Environment.tell({ environment: "cellar", frame: { datumId: "ground", originElevationFt: -10 } }), "", "a name this version does not know"); assert.equal(Environment.tell(null), "");
  assert.equal(Environment.change(room("coast"), room("reef")), "You will be under water there."); assert.equal(Environment.change(room("flooded-cave"), room("cave")), "There is air to breathe there.");
  assert.equal(Environment.change(room("space-station"), room("open-space")), "There is no air to breathe there."); assert.equal(Environment.change(room("reef"), room("sea-floor")), ""); assert.equal(Environment.change(null, room("cave")), "");
});

// ----- Sounding Reach: [id, name, surroundings, height, kind, the way on, the way back (null: none), a closed door before the way on] -----
const REACH = [["chart", "Chart Room", "space-station", 0, "station", "Dock at the station", "Return to the chart room"], ["station", "Harbor Station", "space-station", 0, "station", "Step out through the airlock", "Go back into the station", true], ["hull", "Outer Hull", "open-space", 0, "other", "Board the shuttle", "Climb out on the hull"],
  ["shuttle", "Shuttle", "space-station", 0, "vessel", "Fly down to the island", "Board the shuttle"], ["island", "Cloud Island", "cloud-island", 5000, "sky", "Glide down to the mountain", null], ["peak", "Mountain", "mountain", 4000, "region", "Follow the road down", "Climb the mountain"],
  ["wood", "Forest", "forest", 300, "region", "Go through the gate", "Take the forest road", true], ["harbor", "Harbor", "coast", 0, "settlement", "Go aboard", "Go ashore"], ["ship", "Ship", "ship-deck", 10, "vessel", "Jump into the sea", "Climb aboard"], ["sea", "Open Sea", "sea-surface", 0, "ocean", "Dive to the reef", "Swim up"],
  ["reef", "Reef", "reef", -40, "ocean", "Dive into the trench", "Swim up to the reef"], ["trench", "Trench", "deep-water", -2000, "ocean", "Sink to the bottom", "Swim up the trench"], ["bottom", "Sea Bed", "sea-floor", -12080, "ocean", "Go in by the hatch", "Leave by the hatch", true], ["shaft", "Flooded Shaft", "flooded-cave", -12080, "cave", "Come up in the cave", "Dive into the shaft"],
  ["cavern", "Dry Cavern", "cave", -12080, "cave", "Climb to the mine", "Climb down to the cavern"], ["mine", "Mine", "mine", -11000, "cave", "Take the deep lift", "Take the lift up"], ["inner", "Inner Sea", "inner-sea", -20000, "ocean", "Turn over with the world", "Turn back over"], ["town", "Hanging Town", "upside-down", -20000, "settlement", "Take the passage through the world", "Go back through the world"], ["far", "Far Shore", "far-side", 5, "region"]];
const MIDDLE = 5, WEST = { at: [1, MIDDLE], size: [1, 2] }, EAST = { at: [10, MIDDLE], size: [1, 2] };
function world(ids) {
  const atlas = { schemaVersion: 1, places: [{ id: "reach", kind: "system", name: "Sounding Reach", discovery: "known" }], regions: [], anchors: [], links: [], start: "chart-east" };
  REACH.forEach(([id, name, , , kind, on, back, door], i) => {
    atlas.places.push({ id, parentId: "reach", kind, name, discovery: "visit", boardId: ids[id] }); atlas.anchors.push({ id: id + "-west", boardId: ids[id], name: "West", ...WEST }, { id: id + "-east", boardId: ids[id], name: "East", ...EAST });
    if (on) atlas.links.push({ id: id + "-on", from: id + "-east", to: REACH[i + 1][0] + "-west", name: on, minutes: 10, party: "one", ...(door ? { needs: [{ kind: "doorOpen", doorId: "door-" + id }] } : {}) });
    if (back) atlas.links.push({ id: id + "-back", from: REACH[i + 1][0] + "-west", to: id + "-east", name: back, minutes: 10, party: "one" });
  });
  // nobody can fly up from the mountain by themselves: the shuttle comes for them
  atlas.anchors.push({ id: "landing", boardId: ids.peak, name: "Landing place", at: [1, 1], size: [2, 1] }); atlas.links.push({ id: "pickup", from: "landing", to: "shuttle-east", name: "Call the shuttle", minutes: 60, party: "one" });
  return atlas;
}

function png(size) {
  const chunk = (type, data) => { const head = Buffer.alloc(4), end = Buffer.alloc(4), body = Buffer.concat([Buffer.from(type), data]); head.writeUInt32BE(data.length); end.writeUInt32BE(zlib.crc32(body)); return Buffer.concat([head, body, end]); };
  const head = Buffer.alloc(13); head.writeUInt32BE(size, 0); head.writeUInt32BE(size, 4); head[8] = 8; const row = Buffer.alloc(size + 1, 90); row[0] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", zlib.deflateSync(Buffer.concat(Array(size).fill(row)))), chunk("IEND", Buffer.alloc(0))]);
}

test("the expedition through Sounding Reach and back, with no DM, through a restart", { timeout: 240000 }, async t => {
  const f = await apiFixture(t, { env: { MAP_BUILDER: "1" } }), P = "/api/map-projects", as = s => ({ "x-connection": s.id, "content-type": "application/json" }), dm = await f.screen("dm", "Test DM");
  const call = async (p, b, s = dm) => { const r = b === undefined ? await f.get(p, as(s)) : await f.post(p, b, as(s)); return { status: r.status, body: r.status === 204 ? {} : await r.json() }; };
  const good = async (p, b, s) => { const r = await call(p, b, s); assert.ok(r.status < 300, p + " " + JSON.stringify(r.body)); return r.body; };
  const base = P + "/" + (await good(P, { operationId: "p", name: "Sounding Reach" })).id, ids = {}, urls = {}, picture = png(240);
  for (const [id, name, around, heightFt, , , , door] of REACH) {
    const preset = Environment.of(around);
    ids[id] = (await good(base + "/boards", { operationId: id, name, grid: { columns: 12, rows: 12, feetPerSquare: 5, pixelsPerSquare: 20 }, environmentId: around, ambient: preset.light, frame: Environment.frameOf(preset, heightFt) })).id;
    const { scene } = await good(base + "/boards/" + ids[id] + "/draft"); assert.equal(scene.environmentId, around);
    const commands = Core.starter(scene, preset, kits); // a wall right across the room, with a closed door in it and a lamp by it: in the dark nobody finds it
    if (door) commands.push({ type: "addEntity", entity: { id: "wall-" + id, kind: "wall", layerId: "structure", a: [9 * T, 0], b: [9 * T, 12 * T] } }, { type: "addEntity", entity: { id: "door-" + id, kind: "opening", layerId: "structure", parentId: "wall-" + id, offsetTicks: MIDDLE * T, widthTicks: T, type: "door" } }, { type: "addEntity", entity: { id: "lamp-" + id, kind: "light", layerId: "structure", at: [8.5 * T, 3.5 * T], brightFt: 20, dimFt: 40 } });
    await good(base + "/commands", { operationId: "c" + id, expectedRevision: 0, boardId: ids[id], commands });
    const r = await fetch(f.base + base + "/publish?" + new URLSearchParams({ operationId: "put" + id, boardId: ids[id], expectedRevision: 1 }), { method: "POST", body: picture, headers: { "x-connection": dm.id } }), b = await r.json(); assert.equal(r.status, 200, JSON.stringify(b)); urls[id] = b.url;
  }
  const drawn = await good(base + "/atlas", { operationId: "a", expectedRevision: 0, atlas: world(ids) }); assert.deepEqual(drawn.findings, []);
  await good(base + "/atlas/publish", { operationId: "go", expectedRevision: 1 });

  const players = {}, hero = { Ada: "hero-ada", Brin: "hero-brin" }, act = async (who, a) => (await call("/api/action", { ...a, connection: players[who].id }, players[who]));
  const saved = () => JSON.parse(fs.readFileSync(f.stateFile, "utf8")), token = who => saved().tokens.find(x => x.sheetId === hero[who]), square = who => { const k = token(who); return [Math.floor(k.x * 12), Math.floor(k.y * 12)]; };
  const join = async who => { players[who] = await f.screen("player", who); assert.ok((await act(who, { type: "playing", id: hero[who] })).status < 300); };
  for (const who of ["Ada", "Brin"]) { players[who] = await f.screen("player", who); assert.ok((await act(who, { type: "sheet", sheet: { id: hero[who], name: who + " the Brave", owner: who, hp: 10, hpMax: 10, speed: 30 } })).status < 300); await act(who, { type: "playing", id: hero[who] }); }
  await f.action({ type: "map", url: urls.chart });
  for (const [who, row] of [["Ada", 5], ["Brin", 6]]) { const k = await until("a token", () => token(who)); await f.action({ type: "move", id: k.id, x: 9.5 / 12, y: (row + 0.5) / 12 }); }
  dm.res.destroy();

  // from here on only the players' own screens do anything
  const latest = who => players[who].messages.filter(x => x.state || x.type === "playerDoorMarkers").map(x => x.state || x).at(-1), state = who => players[who].messages.filter(x => x.state).at(-1).state;
  const walk = async (who, c, r) => { const k = token(who), a = await act(who, { type: "move", id: k.id, x: (c + 0.5) / 12, y: (r + 0.5) / 12 }); assert.ok(a.status < 300, JSON.stringify(a.body)); await until(who + " stands on " + [c, r] + " and not on " + square(who), () => square(who).join() === [c, r].join()); await until("the screen of " + who + " shows it", () => { const own = state(who).tokens.find(x => x.id === k.id); return own && [Math.floor(own.x * 12), Math.floor(own.y * 12)].join() === [c, r].join(); }); };
  const wayOf = (who, name) => until(who + " sees: " + name, () => (((latest(who).playerExits || {}).exits) || []).find(x => x.name === name && x.travel.here));
  let n = 0; const go = async (who, name, to) => {
    const way = await wayOf(who, name), id = "r" + ++n, told = Environment.tell({ environment: REACH.find(r => r[0] === to)[2], frame: { ...Environment.frameOf(Environment.of(REACH.find(r => r[0] === to)[2])), originElevationFt: REACH.find(r => r[0] === to)[3] } });
    assert.ok(way.travel.about.endsWith(told), way.travel.about); const ask = { type: "atlasTravel", heroId: hero[who], id: way.travel.id, requestId: id };
    assert.deepEqual((await act(who, ask)).body, { went: hero[who] }); assert.equal(token(who).map, urls[to]); if (n % 9 === 0) assert.equal((await act(who, ask)).body.repeated, true); return way;
  };
  const open = async (who, id) => {
    await walk(who, 8, MIDDLE); assert.ok(!(((latest(who).playerExits || {}).exits) || []).some(x => x.travel && x.travel.here), "a closed door keeps everybody from the way");
    const marker = await until("the door is seen", () => ((latest(who).playerDoors || {}).markers || [])[0]), r = await act(who, { type: "playerDoor", map: urls[id], handle: marker.handle, tokenId: marker.tokenId, state: "open" }); assert.ok(r.status < 300, JSON.stringify(r.body));
    await until("the door is open", () => (((latest(who).playerDoors || {}).markers || [])[0] || {}).state === "open");
  };
  const on = async (who, from, to) => {
    for (let i = REACH.findIndex(r => r[0] === from); REACH[i][0] !== to; i++) {
      const [id, , , , , name, , door] = REACH[i], row = who === "Ada" ? 5 : 6;
      if (door && who === "Ada") await open(who, id); if (door) { if (square(who)[0] < 9) await walk(who, 8, MIDDLE); await walk(who, 9, MIDDLE); } await walk(who, 10, door ? MIDDLE : row);
      const way = await go(who, name, REACH[i + 1][0]);
      if (id === "station") assert.match(way.travel.about, /^There is no air to breathe there\./); if (id === "sea") assert.match(way.travel.about, /^You will be under water there\./); if (id === "shaft") assert.match(way.travel.about, /^There is air to breathe there\./); if (id === "reef") assert.match(way.travel.about, /^Deep under water/);
    }
  };
  await on("Ada", "chart", "sea"); await on("Brin", "chart", "sea"); const stays = square("Brin"); // the doors Ada opened are open for Brin
  await on("Ada", "sea", "bottom");
  assert.ok(!state("Brin").tokens.some(k => k.sheetId === hero.Ada), "who is on the water sees nobody at the bottom of the sea");
  await f.s.stop(); await f.s.start(); await join("Ada"); await join("Brin"); assert.deepEqual([token("Ada").map, token("Brin").map], [urls.bottom, urls.sea]);
  await on("Ada", "bottom", "far");
  const { maps } = await good("/api/play/atlas", undefined, players.Ada), place = maps[0].places; assert.equal(place.length, 20); assert.equal(place.find(p => p.name === "Sea Bed").about, "On the bottom of the sea, where no daylight comes. 12,080 feet below the sea."); assert.equal(place.find(p => p.here && p.name !== "Sounding Reach").name, "Far Shore");

  // and back: what was opened is open still, and the island is reached by the shuttle only
  const back = async (from, to) => { for (let i = REACH.findIndex(r => r[0] === from); REACH[i][0] !== to; i--) { await walk("Ada", 1, 5); await go("Ada", REACH[i - 1][6], REACH[i - 1][0]); if (REACH[i - 1][7]) await walk("Ada", 9, 5), await walk("Ada", 8, 5); } };
  await back("far", "peak"); await walk("Ada", 1, 5); assert.ok(!latest("Ada").playerExits.exits.some(x => x.to === "Cloud Island"), "a way that is not drawn is not there");
  await walk("Ada", 1, 1); await go("Ada", "Call the shuttle", "shuttle"); await back("shuttle", "chart");
  assert.deepEqual([token("Ada").map, token("Brin").map, square("Brin")], [urls.chart, urls.sea, stays], "nobody else was moved");

  // what a campaign brings is checked, and a region map without surroundings is read as before
  const file = JSON.parse(fs.readFileSync(path.join(f.data, Travel.FILE), "utf8")), one = file.atlases[0]; assert.equal(Object.keys(one.around).length, 19); assert.deepEqual(Travel.read(file)[0], one);
  const { around: _around, ...plain } = one; assert.deepEqual(Travel.read({ ...file, atlases: [plain] }), [plain]);
  for (const bad of [[], "x", { [ids.reef]: { environment: "<b>", frame: one.around[ids.reef].frame } }, { [ids.reef]: { environment: "reef" } }, { nowhere: one.around[ids.reef] }]) assert.throws(() => Travel.read({ ...file, atlases: [{ ...plain, around: bad }] }), /surroundings/);
  assert.deepEqual(Atlas.validate(one.atlas, new Map(Object.keys(one.maps).map(id => [id, { columns: 12, rows: 12 }]))), one.atlas);
});
