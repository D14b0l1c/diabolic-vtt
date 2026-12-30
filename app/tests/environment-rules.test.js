// Run from repository root: node --test app/tests/environment-rules.test.js
// What water and empty space do (engine/environment-rules.js; docs/environment-rules.md): a breath counted once for each thing that takes
// time, parts of a room that are otherwise, airlocks, and a ship that sails with whoever is aboard.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const zlib = require("node:zlib");
const Rules = require("../engine/environment-rules.js");
const Environment = require("../engine/environment.js");
const Atlas = require("../engine/atlas.js");
const Travel = require("../engine/atlas-travel.js");
const Core = require("../client/map-builder-core.js");
const Scene = require("../engine/scene-model.js");
const { compile } = require("../engine/scene-compile.js");
const Geometry = require("../engine/scene-geometry.js");
const { apiFixture, until } = require("./api-test-kit.js");
const T = Geometry.TICKS, box = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

test("a breath is held as long as the rules say, and is spent once for each thing that takes time", () => {
  assert.deepEqual([1, 8, 10, 14, 20, undefined].map(Rules.holds), [30, 30, 60, 180, 360, 60]); assert.deepEqual([8, 10, 16].map(Rules.chokes), [6, 6, 18]);
  const under = { medium: "water", board: "reef" }, o = { level: "apply", con: 10 }; let { hero, news } = Rules.arrive({ seconds: 5 }, under, o);
  assert.deepEqual([hero, news], [{ seconds: 5, air: { left: 60 } }, ["holds"]]); assert.deepEqual(Rules.arrive(hero, under, o), { hero, news: [] }, "looking again counts nothing");
  const spend = (seconds, more = {}) => { const r = Rules.pass(hero, seconds, { ...o, breathing: false, ...more }); hero = r.hero; return r.news; };
  assert.deepEqual([spend(6), spend(24), spend(6), hero.air.left, hero.seconds], [[], ["low"], [], 24, 41]); assert.deepEqual([spend(24), spend(3), spend(3), hero.air.left], [["out"], [], ["down"], -6]);
  assert.deepEqual(Rules.pass({ seconds: 0, air: { left: 5 } }, 600, { level: "warn", con: 10, breathing: false }).news, ["out"], "where the rules only warn nobody falls");
  assert.deepEqual(Rules.pass({ seconds: 0, air: { left: 5 } }, 600, { level: "", con: 10, breathing: false }), { hero: { seconds: 600, air: { left: 5 } }, news: [] });
  assert.deepEqual(Rules.pass({ seconds: 0 }, 600, { ...o, breathing: true }), { hero: { seconds: 600 }, news: [] });
  // air again, or something to breathe with; and it goes back where it came from, not in just any air
  assert.deepEqual(Rules.arrive(hero, { medium: "air", board: "cave" }, o), { hero: { seconds: hero.seconds }, news: ["breathes"] });
  const geared = { seconds: 0, gear: { water: { name: "Bell", board: "pier" } } }; assert.deepEqual(Rules.arrive(geared, under, o).news, []); assert.deepEqual(Rules.arrive(geared, { medium: "vacuum", board: "x" }, o).news, ["holds"]);
  assert.deepEqual(Rules.arrive(geared, { medium: "air", board: "cave" }, o).hero, geared); assert.deepEqual(Rules.arrive(geared, { medium: "air", board: "pier" }, o), { hero: { seconds: 0 }, news: ["returned"] });
  assert.equal(Rules.readHero({ seconds: "1" }), null); assert.deepEqual(Rules.readHero({ seconds: 1, air: { left: NaN }, gear: { fire: { name: "x", board: null } }, script: 1 }), { seconds: 1 });
});

test("a part of a room says what is round a spot, the highest order first, and never leaks past its edge or height", () => {
  const room = { environment: "open-space", zones: [{ id: "cabin", place: "dry", priority: 1, points: box(.2, .2, .6, .6) }, { id: "tank", place: "water", priority: 2, points: box(.3, .3, .4, .4), toFt: 10 }] }, at = (x, y, h) => { const e = Environment.at(room, [x, y], h); return [e.medium, e.zone]; };
  assert.deepEqual([at(.1, .1), at(.25, .25), at(.35, .35), at(.35, .35, 10), at(.6, .3)], [["vacuum", null], ["air", "cabin"], ["water", "tank"], ["air", "cabin"], ["vacuum", null]]);
  assert.deepEqual(Environment.at(null, [0, 0]), { medium: "air", support: "solid", zone: null });
  const a = { id: "a", place: "dry", points: box(0, 0, 4, 4) }, b = { id: "b", place: "water", points: box(1, 1, 2, 2) };
  assert.deepEqual(Environment.clash([a, b]), ["a", "b"], "one inside the other"); assert.deepEqual(Environment.clash([a, { ...b, points: box(3, 3, 6, 6) }]), ["a", "b"]); assert.deepEqual(Environment.clash([a, { ...b, points: a.points }]), ["a", "b"]);
  for (const other of [{ ...b, priority: 1 }, { ...b, place: "dry" }, { ...b, points: box(4, 0, 6, 4) }]) assert.equal(Environment.clash([a, other]), null);
  assert.equal(Environment.clash([{ ...a, toFt: 0 }, { ...b, fromFt: 0 }]), null);
  // drawn on the page: the newest lies on top, and a drawing where two clash is not played
  let scene = { schemaVersion: 1, boardId: "r", role: "tactical", grid: { columns: 10, rows: 10, feetPerSquare: 5, pixelsPerSquare: 20 }, frame: { datumId: "sea", originElevationFt: 0, axisSign: 1 }, packRefs: [], layers: [{ id: "ground", order: 0 }], entities: [] };
  for (const place of ["water", "dry"]) scene = { ...scene, entities: [...scene.entities, Core.placeZone(scene, box(T, T, 5 * T, 5 * T), place)[0].entity] };
  assert.deepEqual(Scene.validateScene(scene).entities.map(e => e.priority), [undefined, 1]); assert.ok(!JSON.stringify(compile(scene, { map: "/map-uploads/x.png" })).includes("zone"), "the room setup is as it was");
  delete scene.entities[1].priority; assert.throws(() => compile(scene, { map: "/map-uploads/x.png" }), { code: "ZONES_CLASH" }); scene.entities[1].place = "lava"; assert.throws(() => Scene.validateScene(scene), { code: "BAD_CHOICE" });
});

const GRID = { columns: 10, rows: 10 }, spot = (id, boardId, at) => ({ id, boardId, name: id, at, size: [1, 1] });
const WORLD = b => ({ schemaVersion: 1, regions: [], start: "hatch", rules: "apply",
  places: [{ id: "space", kind: "system", name: "Space", discovery: "known" }, { id: "gull", parentId: "space", kind: "vessel", name: "The Gull", discovery: "known" }, { id: "cabin", parentId: "gull", kind: "room", name: "Cabin", discovery: "visit", boardId: b.Cabin }, { id: "hull", parentId: "space", kind: "other", name: "Hull", discovery: "visit", boardId: b.Hull }, { id: "moon", parentId: "space", kind: "other", name: "Moon base", discovery: "visit", boardId: b.Moon }],
  anchors: [spot("hatch", b.Cabin, [8, 4]), spot("outside", b.Hull, [1, 1]), spot("wheel", b.Cabin, [1, 1]), spot("ramp", b.Cabin, [1, 8]), spot("pad", b.Moon, [5, 5])],
  links: [{ id: "out", from: "hatch", to: "outside", name: "Step outside", minutes: 0, party: "one", needs: [{ kind: "doorShut", doorId: "inner" }] }, { id: "suited", from: "hatch", to: "outside", name: "Put on a suit and step outside", minutes: 5, party: "one", gives: "vacuum" }, { id: "in", from: "outside", to: "hatch", name: "Back inside", minutes: 0, party: "one" },
    { id: "far", from: "outside", to: "hatch", name: "The long way round", minutes: 30, party: "one" }, { id: "down", from: "ramp", to: "pad", name: "Walk down the ramp", minutes: 1, party: "together", needs: [{ kind: "vesselAt", vesselId: "ship", stopId: "luna" }] }, { id: "up", from: "pad", to: "ramp", name: "Walk aboard", minutes: 1, party: "one", needs: [{ kind: "vesselAt", vesselId: "ship", stopId: "luna" }] }],
  vessels: [{ id: "ship", placeId: "gull", helm: "wheel", start: "dock", stops: [{ id: "dock", name: "Star dock", minutes: 90 }, { id: "luna", name: "The Moon", minutes: 120 }] }], airlocks: [{ id: "lock", boardId: b.Cabin, doors: ["inner", "outer"] }] });

test("ships, airlocks and conditions that do not hold together are refused", () => {
  const b = { Cabin: "cabin-b", Hull: "hull-b", Moon: "moon-b" }, boards = new Map(Object.values(b).map(id => [id, GRID])), good = WORLD(b), code = change => { const a = structuredClone(good); change(a); try { Atlas.validate(a, boards); return null; } catch (e) { return e.code; } };
  assert.deepEqual(Atlas.validate(good, boards), good); const { rules, vessels, airlocks, ...plain } = good; plain.links = plain.links.slice(1, 4); assert.deepEqual(Object.keys(Atlas.validate(plain, boards)), Object.keys(Atlas.EMPTY), "a region map without any is as it was");
  for (const [want, change] of [["BAD_ATLAS", a => { a.rules = "kill"; }], ["BAD_ATLAS", a => { a.vessels[0].start = "mars"; }], ["BAD_ATLAS", a => { a.vessels[0].stops.pop(); }], ["NO_ANCHOR", a => { a.vessels[0].helm = "gone"; }], ["NO_PLACE", a => { a.vessels[0].placeId = "gone"; }], ["TWICE", a => { a.airlocks[0].doors = ["inner", "inner"]; }],
    ["BAD_ATLAS", a => { a.links[4].needs[0].stopId = "mars"; }], ["BAD_ATLAS", a => { a.links[1].gives = "gold"; }], ["BAD_ATLAS", a => { a.links[0].needs = [{ kind: "canSwim", run: "x" }]; }]]) assert.equal(code(change), want, change.toString());
  const ashore = structuredClone(good); ashore.vessels[0].helm = "pad"; assert.deepEqual(Atlas.findings(ashore, id => id).map(f => f.code), ["HELM_ASHORE"]); assert.deepEqual(Atlas.findings(good, id => id), []);
  // and a file from elsewhere is read as strictly
  const release = { id: "p", releaseId: "atl_" + "0".repeat(32), name: "Space", atlas: good, maps: Object.fromEntries(Object.values(b).map(id => [id, "/content/" + id + ".png"])), areas: Object.fromEntries(good.anchors.map(a => [a.id, [.1, .1, .2, .2]])), doors: { inner: [.5, .5], outer: [.7, .5] },
    around: { "hull-b": { frame: { datumId: "space", originElevationFt: 0, axisSign: 1 }, zones: [{ id: "z", place: "dry", priority: 0, points: box(0, 0, .5, .5) }] } } }, file = JSON.parse(Travel.write([release]));
  assert.deepEqual(Travel.read(file), [release]); assert.deepEqual(Travel.otherDoor(release, "/content/cabin-b.png", [.5, .5]), [.7, .5]); assert.equal(Travel.otherDoor(release, "/content/hull-b.png", [.5, .5]), null);
  for (const change of [z => { z.place = "lava"; }, z => { z.points[0] = [2, 0]; }, z => { z.priority = -1; }, z => { z.toFt = 1e9; }]) { const bad = structuredClone(file); change(bad.atlases[0].around["hull-b"].zones[0]); assert.throws(() => Travel.read(bad), /surroundings/); }
});

function png(size) {
  const table = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; }), crc = b => { let c = 0xffffffff; for (const x of b) c = table[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const head = Buffer.alloc(4), end = Buffer.alloc(4), body = Buffer.concat([Buffer.from(type), data]); head.writeUInt32BE(data.length); end.writeUInt32BE(crc(body)); return Buffer.concat([head, body, end]); };
  const head = Buffer.alloc(13); head.writeUInt32BE(size, 0); head.writeUInt32BE(size, 4); head[8] = 8; const row = Buffer.alloc(size + 1, 90); row[0] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", zlib.deflateSync(Buffer.concat(Array(size).fill(row)))), chunk("IEND", Buffer.alloc(0))]);
}

test("out of an airlock, through empty space and to the Moon: every effect once, and only where it belongs", { timeout: 120000 }, async t => {
  const f = await apiFixture(t, { env: { MAP_BUILDER: "1" } }), as = s => ({ "x-connection": s.id, "content-type": "application/json" }), dm = await f.screen("dm", "Test DM");
  const call = async (p, b, s = dm) => { const r = b === undefined ? await f.get(p, as(s)) : await f.post(p, b, as(s)); return { status: r.status, body: r.status === 204 ? {} : await r.json() }; };
  const base = "/api/map-projects/" + (await call("/api/map-projects", { operationId: "p", name: "Space" })).body.id, boards = {}, urls = {}, frame = { datumId: "space", originElevationFt: 0, axisSign: 1 };
  const wall = (id, x) => ({ id, kind: "wall", layerId: "structure", a: [x * T, 0], b: [x * T, 10 * T] }), door = (id, parentId, initialState) => ({ id, kind: "opening", layerId: "structure", parentId, offsetTicks: 4 * T, widthTicks: T, type: "door", initialState });
  const things = { Cabin: [wall("w1", 4), wall("w2", 7), door("inner", "w1", "open"), door("outer", "w2", "closed")], Hull: [{ id: "pod", kind: "zone", layerId: "ground", place: "dry", points: box(6 * T, 6 * T, 9 * T, 9 * T) }], Moon: [] };
  for (const name of ["Cabin", "Hull", "Moon"]) {
    boards[name] = (await call(base + "/boards", { operationId: name, name, grid: { ...GRID, feetPerSquare: 5, pixelsPerSquare: 20 } })).body.id;
    const done = await call(base + "/commands", { operationId: "c" + name, expectedRevision: 0, boardId: boards[name], commands: [{ type: "changeRoom", set: { environmentId: { Cabin: "space-station", Hull: "open-space", Moon: "space-station" }[name], frame } }, ...things[name].map(entity => ({ type: "addEntity", entity }))] }); assert.equal(done.status, 200, JSON.stringify(done.body));
    const r = await fetch(f.base + base + "/publish?" + new URLSearchParams({ operationId: "put" + name, boardId: boards[name], expectedRevision: 1 }), { method: "POST", body: png(200), headers: { "x-connection": dm.id } }), b = await r.json(); assert.equal(r.status, 200, JSON.stringify(b)); urls[name] = b.url || b.map;
  }
  const saves = await call(base + "/atlas", { operationId: "a", expectedRevision: 0, atlas: WORLD(boards) }); assert.deepEqual([saves.status, saves.body.findings], [200, []], JSON.stringify(saves.body)); assert.equal((await call(base + "/atlas/publish", { operationId: "go", expectedRevision: 1 })).status, 200);
  const hero = { Ada: "hero-ada", Brin: "hero-brin" }, screen = {}, act = async (who, a) => (await call("/api/action", { ...a, connection: screen[who].id }, screen[who])).body;
  for (const who of ["Ada", "Brin"]) { screen[who] = await f.screen("player", who); await act(who, { type: "sheet", sheet: { id: hero[who], name: who, owner: who, hp: 10, hpMax: 10, abil: { con: 10 } } }); await act(who, { type: "playing", id: hero[who] }); }
  await f.action({ type: "map", url: urls.Cabin });
  const saved = () => JSON.parse(fs.readFileSync(f.stateFile, "utf8")), token = who => saved().tokens.find(x => x.sheetId === hero[who]), record = who => ((saved().atlas || {}).heroes || {})[hero[who]] || {}, sheet = who => saved().sheets.find(s => s.id === hero[who]);
  const stand = async (who, c, r) => { const k = await until("a token", () => token(who)); await f.action({ type: "move", id: k.id, x: (c + 0.5) / 10, y: (r + 0.5) / 10 }); await until("saved", () => { const n = token(who); return Math.floor(n.x * 10) === c && Math.floor(n.y * 10) === r; }); };
  const view = who => { const m = screen[who].messages.filter(x => x.state || x.type === "playerDoorMarkers").map(x => x.state || x).at(-1); return m; }, way = (who, name) => until(who + " sees " + name, () => ((view(who).playerExits || {}).exits || []).find(x => x.name === name && x.travel.here));
  let n = 0; const go = (who, x, more = {}) => act(who, { type: "atlasTravel", heroId: hero[who], id: x.travel.id, requestId: "r" + n++, ...more }), told = (who, words) => until(words, () => saved().chat.some(e => (e.to || []).includes(who) && (e.text || "").includes(words)));

  // the airlock: the way out waits for the inner door, and the outer one stays shut while the inner stands open
  await stand("Ada", 8, 4); const out = await way("Ada", "Step outside"); assert.equal(out.shut, "The other door of the airlock is open. Close it first."); assert.match(out.travel.about, /no air to breathe there.*hold your breath for 1 minute/s);
  await stand("Ada", 6, 4); const doors = await until("the outer door", () => { const d = (view("Ada").playerDoors || {}).markers || view("Ada").doors || []; return d.length ? d : null; }), press = async (d, state) => act("Ada", { type: "playerDoor", map: urls.Cabin, handle: d.handle, tokenId: token("Ada").id, state });
  const replies = []; for (const d of doors) replies.push((await press(d, "open")).message); assert.ok(replies.includes("The other door of the airlock is open. Close it first."), JSON.stringify([doors, replies]));
  const config = (await call("/api/map-configuration?map=" + encodeURIComponent(urls.Cabin))).body, c = structuredClone(config.configuration); c.vision.doors.forEach(d => { d.state = "closed"; });
  assert.ok((await fetch(f.base + "/api/map-configuration", { method: "POST", headers: as(dm), body: JSON.stringify({ type: "save", url: urls.Cabin, configuration: c, revision: config.revision }) })).status < 300);
  await stand("Ada", 8, 4); await until("the way is open", () => ((view("Ada").playerExits || {}).exits || []).some(x => x.name === "Step outside" && !x.shut));

  // outside: her breath counts there and only for her. Moving about, or asking twice, takes nothing of it
  assert.deepEqual(await go("Ada", out), { went: hero.Ada }); assert.deepEqual([record("Ada").air, record("Brin").air], [{ left: 60 }, undefined]); await told("Ada", "holds their breath: 1 minute at most");
  await stand("Ada", 2, 3); assert.equal(record("Ada").air.left, 60); assert.match((await act("Ada", { type: "sheetRest", id: hero.Ada })).message, /no air to breathe/);
  await stand("Ada", 7, 7); assert.equal(record("Ada").air, undefined, "the pod is sealed"); await stand("Ada", 1, 1); await until("again", () => record("Ada").air);
  assert.match((await go("Ada", await way("Ada", "The long way round"))).message === undefined ? "went" : "", /went/, "from no air into air: the way itself takes no breath");
  assert.equal(record("Ada").air, undefined); assert.equal(record("Ada").seconds, 1800);

  // time the DM lets pass: Ada outside runs out of it and falls once, Brin inside is as well as before
  await go("Ada", await way("Ada", "Step outside")); assert.equal((await call("/api/action", { type: "atlasSet", op: "time", minutes: 1 }, screen.Ada)).status, 403); await f.action({ type: "atlasSet", op: "time", minutes: 1 }); await told("Ada", "needs air now"); assert.deepEqual([record("Ada").air.left, sheet("Ada").hp], [0, 10]);
  await f.action({ type: "atlasSet", op: "time", minutes: 1 }); await until("down", () => sheet("Ada").hp === 0); assert.equal(sheet("Brin").hp, 10); assert.equal(saved().chat.filter(e => /no air left/.test(e.text || "")).length, 1);
  await f.action({ type: "sheetHp", id: hero.Ada, mode: "heal", amount: 10 }); const shown = (await call("/api/play/atlas")).body.maps[0]; assert.deepEqual(shown.heroes.map(h => [h.name, h.round, h.air]), [["Ada", "vacuum", 0], ["Brin", "air", undefined]]); assert.deepEqual((await call("/api/play/atlas", undefined, screen.Brin)).body.maps[0].heroes.map(h => h.name), ["Brin"]);
  await stand("Ada", 7, 7); await told("Ada", "can breathe again"); await stand("Ada", 1, 1); await until("hp", () => sheet("Ada").hp > 0); assert.deepEqual(await go("Ada", await way("Ada", "Back inside")), { went: hero.Ada });
  // a suit lasts until it is back where it came from
  assert.deepEqual(await go("Ada", await way("Ada", "Put on a suit and step outside")), { went: hero.Ada }); await f.action({ type: "atlasSet", op: "time", minutes: 60 }); await until("saved", () => record("Ada").gear); assert.equal(record("Ada").air, undefined);
  await go("Ada", await way("Ada", "Back inside")); assert.equal(record("Ada").gear, undefined);

  // the ship: the ramp opens where it lies. A yes given before it left counts for nothing, and the same request sails once
  await stand("Ada", 1, 8); await stand("Brin", 2, 8); const ramp = await way("Ada", "Walk down the ramp"); assert.equal(ramp.shut, "The ship is not here now.");
  await stand("Brin", 1, 1); const helm = await way("Brin", "Steer the ship"); assert.deepEqual([helm.travel.lies, helm.travel.stops], ["Star dock", [{ id: "luna", name: "The Moon", minutes: 120 }]]); assert.equal((await go("Ada", helm, { stop: "luna" })).message, "Walk closer first.");
  const before = [record("Ada").seconds, record("Brin").seconds], sail = { type: "atlasTravel", heroId: hero.Brin, id: helm.travel.id, stop: "luna", requestId: "sail" };
  assert.deepEqual(await act("Brin", sail), { sailed: "The Moon" }); assert.deepEqual(await act("Brin", sail), { sailed: "The Moon", repeated: true }); assert.deepEqual([record("Ada").seconds, record("Brin").seconds].map((s, i) => s - before[i]), [7200, 7200]); assert.equal(token("Ada").map, urls.Cabin);
  await stand("Brin", 2, 8); await until("the ramp is down", () => view("Ada").playerExits.exits.some(x => x.name === "Walk down the ramp" && !x.shut)); assert.equal((await go("Ada", ramp)).waiting, true);
  await stand("Brin", 1, 1); const back = await way("Brin", "Steer the ship"); assert.equal(back.travel.lies, "The Moon"); assert.deepEqual(await go("Brin", back, { stop: "dock" }), { sailed: "Star dock" });
  assert.equal((await go("Ada", ramp)).message, "The ship is not here now."); assert.deepEqual(saved().atlas.ready, {});
  await f.s.stop(); await f.s.start(); for (const who of ["Ada", "Brin"]) { screen[who] = await f.screen("player", who); await act(who, { type: "playing", id: hero[who] }); }
  assert.match((await call("/api/play/atlas", undefined, screen.Ada)).body.maps[0].places.find(p => p.name === "The Gull").about, /lies at Star dock/);
});

test("in a fight under water a round takes six seconds of breath and swimming takes twice the movement; an old game is not touched", { timeout: 60000 }, async t => {
  const f = await apiFixture(t, { rooms: ["01 Pool", "02 Cave"], setup: content => { for (const n of ["01 Pool", "02 Cave"]) fs.writeFileSync(content + "/Lairs/images/" + n + " map.png", png(600)); } }), dm = await f.screen("dm", "Test DM"), ada = await f.screen("player", "Ada");
  const act = async a => { const r = await f.post("/api/action", { ...a, connection: ada.id }, { "x-connection": ada.id, "content-type": "application/json" }); return r.status === 204 ? {} : r.json(); }, saved = () => JSON.parse(fs.readFileSync(f.stateFile, "utf8"));
  const [pool, cave] = ["Pool", "Cave"].map(n => dm.hello.catalog.maps.find(m => m.url.includes(n)).url), token = () => saved().tokens.find(x => x.sheetId === "hero-ada"), left = () => ((saved().atlas || {}).heroes || {})["hero-ada"].air.left;
  await act({ type: "sheet", sheet: { id: "hero-ada", name: "Ada", owner: "Ada", hp: 10, hpMax: 10, speed: 30, abil: { con: 10 } } }); await act({ type: "playing", id: "hero-ada" }); await f.action({ type: "map", url: pool }); const k = await until("a token", () => fs.existsSync(f.stateFile) && token());
  await f.action({ type: "move", id: k.id, x: .2, y: .5 }); await until("saved", () => Math.abs(token().x - .2) < .01); assert.equal(saved().atlas, undefined, "without a region map nothing is counted");
  // 30 squares across: a square is 1/30 of the map. The right side of the pool is dry
  const atlas = { schemaVersion: 1, places: [], regions: [], anchors: [spot("a", "pool", [0, 0]), spot("b", "cave", [0, 0])], links: [{ id: "w", from: "a", to: "b", name: "Climb out", minutes: 1, party: "one" }], start: "a", rules: "apply" };
  fs.writeFileSync(f.data + "/map-atlas.json", Travel.write([{ id: "p", releaseId: "atl_" + "0".repeat(32), name: "Deep", atlas, maps: { pool, cave }, areas: { a: [0, 0, .04, .04], b: [0, 0, .04, .04] }, doors: {}, around: { pool: { environment: "reef", frame: { datumId: "sea", originElevationFt: -30, axisSign: 1 }, zones: [{ id: "dry", place: "dry", priority: 0, points: box(.6, 0, 1, 1) }] } } }]));
  await f.action({ type: "initRoll", map: pool }); await until("the breath counts", () => saved().atlas); assert.equal(left(), 60);
  const swim = squares => act({ type: "move", id: k.id, x: .2 + squares / 30, y: .5 }); assert.match((await swim(4)).message, /can only move 30 more feet/); assert.match((await swim(3)).message, /swimming|Swimming/); await until("moved", () => Math.abs(token().x - .3) < .01);
  assert.match((await act({ type: "move", id: k.id, x: .3 + 1 / 30, y: .5 })).message, /no movement left/);
  for (const [type, want] of [["initNext", 54], ["initPrev", 54], ["initNext", 54], ["initNext", 48]]) { await f.action({ type, map: pool }); await until(type + " " + want, () => left() === want); }
  await f.action({ type: "move", id: k.id, x: .8, y: .5 }); await until("dry", () => !saved().atlas.heroes["hero-ada"].air); await f.action({ type: "initNext", map: pool }); await until("time goes on", () => saved().atlas.heroes["hero-ada"].seconds === 18);
  assert.doesNotMatch((await act({ type: "move", id: k.id, x: .8 + 6 / 30, y: .5 })).message || "", /only move/, "on dry ground the whole speed");
});
