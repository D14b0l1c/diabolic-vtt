// Run from repository root: node --test app/tests/map-builder.test.js
// The drawing page's rules (client/map-builder-core.js), the art kits (engine/map-kits.js), the DM's own pictures, and who is
// given any of it. The page itself was tried in a browser; docs/map-builder-draw.md says what it does.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const Core = require("../client/map-builder-core.js");
const Kits = require("../engine/map-kits.js");
const Scene = require("../engine/scene-model.js");
const { apply } = require("../engine/scene-commands.js");
const { compile } = require("../engine/scene-compile.js");
const { apiFixture } = require("./api-test-kit.js");
const { HALL, fixture, until } = require("./darkness-kit.js");

const T = 1024, ROOT = path.join(__dirname, "..", "client", "map-kits"), KIT_DIR = path.join(ROOT, "harbor-kit", "1.0.0");
const size = b => ({ width: b.readUInt32BE(16), height: b.readUInt32BE(20) }); // PNG
const load = (root = ROOT) => { const warnings = []; return { kits: Kits.load(root, { size, warn: m => warnings.push(m) }), warnings }; };
const kit = load().kits.find(k => k.id === "harbor-kit"), asset = id => kit.assets.find(a => a.id === id), squaresOf = name => (asset(name.split("/")[1]) || {}).squares;
const blank = () => Scene.validateScene({ schemaVersion: 1, boardId: "b", role: "tactical", grid: { columns: 20, rows: 10, feetPerSquare: 5, pixelsPerSquare: 64 }, frame: { datumId: "ground", originElevationFt: 0, axisSign: 1 }, packRefs: [],
  layers: [{ id: "ground", order: 0 }, { id: "furniture", order: 10 }, { id: "structure", order: 20 }], entities: [] });
const run = (scene, commands) => apply(scene, commands).scene;
const floor = (s, from, to, id = "planks") => run(s, Core.fillFloor(s, kit, id, Core.rectangle(s, from, to)));
const put = (s, id, at, turn = 0) => run(s, Core.placeProp(s, kit, asset(id), Core.propPlace(s, at, asset(id).squares, turn), turn));

test("each kit is whole: every file is there, is the one kit.json describes, and nothing else is", () => {
  const { kits, warnings } = load(); assert.deepEqual(warnings, []); assert.deepEqual(kits.map(k => k.id), ["expedition-kit", "harbor-kit"]);
  for (const kit of kits) {
    assert.deepEqual(fs.readdirSync(path.join(ROOT, kit.id, kit.version)).sort(), ["kit.json", ...kit.assets.map(a => a.id + ".png")].sort());
    assert.ok(Kits.KINDS.every(k => kit.assets.some(a => a.kind === k)));
    assert.ok(kit.license.attribution && kit.license.redistribution === "with-attribution");
  }
  const ids = kits.flatMap(k => k.assets.map(a => a.id)); assert.equal(new Set(ids).size, ids.length, "the page picks art by its id, so two kits share none");
});

test("a kit that is wrong is left out and said, and the others still load", t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-kits-")); t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const made = (id, change) => { const dir = path.join(root, id, "1.0.0"); fs.cpSync(KIT_DIR, dir, { recursive: true }); const k = JSON.parse(fs.readFileSync(path.join(dir, "kit.json"), "utf8")); k.id = id; change(k, dir); fs.writeFileSync(path.join(dir, "kit.json"), JSON.stringify(k)); };
  made("fine", k => { delete k.license.redistribution; });
  made("altered", (k, dir) => fs.appendFileSync(path.join(dir, "rug.png"), "x"));
  made("reaching-out", k => { k.assets[0].file = "../../fine/1.0.0/rug.png"; });
  made("no-license", k => { delete k.license; });
  made("script-link", k => { k.license.url = "javascript:alert(1)"; });
  const { kits, warnings } = load(root);
  assert.deepEqual(kits.map(k => k.id), ["fine"]); assert.equal(kits[0].license.redistribution, "unknown", "not said: private use only"); assert.equal(warnings.length, 4);
});

test("floors cover whole squares, and painting over takes away what is wholly under", () => {
  let s = floor(blank(), [100, 100], [5 * T - 1, 3 * T - 1]);
  assert.deepEqual(s.entities[0].points, [[0, 0], [5 * T, 0], [5 * T, 3 * T], [0, 3 * T]]); assert.deepEqual(s.packRefs, [{ id: "harbor-kit", version: "1.0.0" }]);
  s = floor(s, [T, T], [2 * T, 2 * T], "tiles"); assert.equal(s.entities.length, 2, "a smaller floor lies on the larger one");
  assert.equal(floor(s, [99 * T, 99 * T], [-T, -T], "grass").entities.length, 1); // dragged from outside, over everything
  assert.equal(Core.rectangle(s, [30 * T, 0], [31 * T, 5]), null);
});

test("a thing stands in whole squares, is found where it is drawn, and stays on the board", () => {
  let s = put(floor(blank(), [0, 0], [20 * T - 1, 10 * T - 1]), "barrel", [2 * T + 5, 3 * T + 900]);
  const barrel = s.entities.at(-1); assert.deepEqual(barrel.at, [2.5 * T, 3.5 * T]);
  assert.deepEqual(Core.propPlace(s, [5.4 * T, 2.2 * T], [2, 1], 0), [5 * T, 2.5 * T]); assert.deepEqual(Core.propPlace(s, [5.4 * T, 2.2 * T], [2, 1], 90), [5.5 * T, 2 * T]);
  const at = p => (Core.thingAt(s, p, squaresOf) || {}).id;
  assert.equal(at([2.1 * T, 3.9 * T]), barrel.id); assert.equal(at([9 * T, 9 * T]), s.entities[0].id);
  s = run(s, [{ type: "changeLayer", id: "ground", set: { locked: true } }]); assert.equal(at([9 * T, 9 * T]), undefined, "a locked floor is pressed through");
  s = run(s, Core.move(s, barrel, [-99 * T, T])); assert.deepEqual(s.entities.at(-1).at, [0, 4.5 * T]); assert.equal(Core.move(s, s.entities.at(-1), [-T, 0]), null);
  assert.equal(run(s, Core.turn(s.entities.at(-1))).entities.at(-1).turn, 90);
});

test("a wall goes with its doors, and floors and things change nothing in play", () => {
  const wall = { id: "w", kind: "wall", layerId: "structure", a: [T, 5 * T], b: [9 * T, 5 * T] }, door = { id: "d", kind: "opening", layerId: "structure", parentId: "w", offsetTicks: T, widthTicks: T };
  const bare = run(blank(), [wall, door].map(entity => ({ type: "addEntity", entity }))), dressed = put(floor(bare, [0, 0], [9 * T, 9 * T]), "bed", [4 * T, 4 * T]);
  assert.deepEqual(compile(dressed, { map: "/map-uploads/a.png" }), compile(bare, { map: "/map-uploads/a.png" }));
  assert.equal(Core.thingAt(dressed, [2.5 * T, 5 * T], squaresOf).id, "d"); assert.equal(Core.thingAt(dressed, [7 * T, 5 * T], squaresOf).id, "w");
  assert.deepEqual(run(bare, Core.remove(bare, bare.entities[0])).entities, []);
});

const STONE = { kit, wall: "stone-wall" }, square = (x0, y0, x1, y1) => [[x0 * T, y0 * T], [x1 * T, y0 * T], [x1 * T, y1 * T], [x0 * T, y1 * T]];
const of = (s, kind) => s.entities.filter(e => e.kind === kind);

test("rooms side by side share a wall, and a wall is only drawn where none runs yet", () => {
  const one = run(blank(), Core.drawRoom(blank(), square(1, 1, 5, 5), { ...STONE, floor: "planks" }));
  assert.deepEqual([of(one, "wall").length, of(one, "floor").length, one.packRefs.length], [4, 1, 1]);
  assert.equal(Core.drawRoom(one, square(1, 1, 5, 5), STONE), null, "the same walls again");
  const two = run(one, Core.drawRoom(one, square(5, 3, 9, 7), STONE)); // its left side is half the first room's right side
  assert.deepEqual(of(two, "wall").slice(4).map(e => [e.a, e.b]), [[[5 * T, 3 * T], [9 * T, 3 * T]], [[9 * T, 3 * T], [9 * T, 7 * T]], [[9 * T, 7 * T], [5 * T, 7 * T]], [[5 * T, 7 * T], [5 * T, 5 * T]]]);
  compile(two, { map: "/map-uploads/a.png" }); // refuses walls that run over one another
  const gaps = Core.uncovered(two, [0, T], [12 * T, T]); assert.deepEqual(gaps, [[[0, T], [T, T]], [[5 * T, T], [12 * T, T]]], "on both sides of a wall");
  assert.equal(Core.uncovered(two, [T, 0], [5 * T, 4 * T]).length, 1, "a slanting line shares nothing with them");
});

test("a door goes in the wall nearest the press, one square wide, and not over another", () => {
  let s = run(blank(), Core.drawRoom(blank(), square(1, 1, 5, 5), STONE)); const place = p => Core.openingPlace(s, p.map(v => v * T));
  const o = place([3.4, 1.2]); assert.deepEqual([o.wall.a, o.offsetTicks, o.widthTicks], [[T, T], 2 * T, T]);
  s = run(s, Core.placeOpening(s, o, "door", kit, "oak-door")); assert.equal(place([3.9, 0.9]), null); assert.equal(place([4.1, 0.9]).offsetTicks, 3 * T); assert.equal(place([3, 3]), null, "far from every wall");
  const door = of(s, "opening")[0]; s = run(s, Core.change(door, { initialState: "closed", locked: true, secret: undefined }));
  assert.equal(of(s, "opening")[0].locked, true); assert.equal(Core.change(of(s, "opening")[0], { locked: true }), null);
  s = run(s, Core.change(of(s, "opening")[0], { initialState: "open", locked: undefined })); assert.equal("locked" in of(s, "opening")[0], false);
});

test("two harbor rooms drawn with the page's tools are played: the door holds, and the candle shows who is near it", { timeout: 120000 }, async t => {
  let s = { ...blank(), ambient: "dark", grid: { columns: 20, rows: 20, feetPerSquare: 5, pixelsPerSquare: 50 } };
  const draw = make => { s = run(s, make(s)); };
  draw(s => Core.drawRoom(s, square(2, 7, 10, 14), { ...STONE, floor: "planks" }));
  draw(s => Core.drawRoom(s, square(10, 7, 18, 14), { ...STONE, floor: "flagstones" }));
  draw(s => Core.placeOpening(s, Core.openingPlace(s, [10 * T, 10.5 * T]), "door", kit, "oak-door"));
  draw(s => Core.placeLight(s, [13.2 * T, 10.9 * T], "candle"));
  draw(s => Core.placeLight(s, [8.5 * T, 10.5 * T], "candle")); // by the hero: a door in the dark is not offered
  const { configuration } = compile(s, { map: HALL }), f = await fixture(t, { configuration }), { one } = await f.players();
  const hero = () => f.token("Hero A"), seen = () => one.state().tokens.some(k => k.name === "Hero B"), step = () => f.action({ type: "move", id: hero().id, x: 0.525, y: 0.525 }, "Player One", "player");
  await f.move("Hero A", 0.475, 0.525); await f.move("Hero B", 0.625, 0.525); await f.sync(one, f.watcher);
  assert.equal(seen(), false); assert.match((await step())[1], /A wall is in the way/);
  const marker = () => one.messages.map(m => m.playerDoors || m.state?.playerDoors).filter(Boolean).at(-1)?.markers.find(m => m.tokenId);
  await until("the door is offered", marker);
  assert.deepEqual(await f.action({ type: "playerDoor", connection: one.id, map: HALL, handle: marker().handle, tokenId: hero().id, state: "open" }, "Player One", "player"), [204, ""]);
  await until("Hero B is seen beside the candle", seen);
  await f.move("Hero B", 0.825, 0.425); await f.sync(one, f.watcher); assert.equal(seen(), false, "in line with the door, but beyond the candle's light");
  const [status, said] = await step(); assert.ok([200, 204].includes(status) && !/wall/.test(said), said); await f.sync(f.watcher); assert.equal(hero().x, 0.525);
});

test("art that is not there: refused for a new thing, let be where it was drawn before", () => {
  const s = put(blank(), "barrel", [T, T]), miss = (now, was, kits = [kit]) => Kits.missing(kits, now, was).map(m => m.name);
  assert.deepEqual(miss(s, null), []); assert.deepEqual(miss(s, null, []), ["harbor-kit 1.0.0", "harbor-kit/barrel"]); assert.deepEqual(miss(s, s, []), []);
  const change = asset => ({ ...s, entities: [...s.entities, { ...s.entities[0], id: "x", asset }] });
  assert.deepEqual(miss(change("harbor-kit/dragon"), s), ["harbor-kit/dragon"]); assert.deepEqual(miss(change("harbor-kit/grass"), s), ["harbor-kit/grass"], "ground is not a thing to place");
  assert.deepEqual(miss(change("harbor-kit/crate"), s, []), ["harbor-kit/crate"]);
});

test("a picture of the DM's own: kept once, drawn on, and given to nobody else", async t => {
  const f = await apiFixture(t, { env: { MAP_BUILDER: "1" } }), dm = await f.screen("dm", "Test DM"), player = await f.screen("player", "Brin");
  assert.equal(dm.hello.game.mapBuilder, true); assert.equal("mapBuilder" in player.hello.game, false);
  const as = s => ({ "x-connection": s.id }), rug = fs.readFileSync(path.join(KIT_DIR, "rug.png")), digest = "sha256:" + crypto.createHash("sha256").update(rug).digest("hex");
  const post = async (p, b, h = as(dm)) => { const r = await f.post("/api/map-projects" + p, b, h); return { status: r.status, body: await r.json() }; };
  const send = async (bytes, q, h = as(dm)) => { const r = await fetch(f.base + "/api/map-projects/" + project + "/assets?" + new URLSearchParams(q), { method: "POST", body: bytes, headers: h }); return { status: r.status, body: await r.json() }; };
  const project = (await post("", { operationId: "p", name: "Harbor" })).body.id;
  assert.equal((await send(rug, { name: "Rug" }, as(player))).status, 403);
  for (const [bytes, q, code] of [["<svg onload=alert(1)>", { name: "x" }, "BAD_PICTURE"], [rug.subarray(0, 300), { name: "x" }, "BAD_PICTURE"], [rug, { name: "" }, "BAD_NAME"], [rug, { name: "x", redistribution: "sure" }, "BAD_LICENSE"]]) assert.equal((await send(bytes, q)).body.error.code, code);
  const kept = await send(rug, { name: "My floor plan" }); assert.equal(kept.status, 201);
  assert.deepEqual(kept.body, { digest, mime: "image/png", bytes: rug.length, width: 192, height: 288, name: "My floor plan", license: { id: "not stated", redistribution: "unknown" } });
  assert.deepEqual((await send(rug, { name: "Again" })).body, kept.body);
  const got = p => f.get("/api/map-projects/" + p + "/assets/" + digest.slice(7), as(dm));
  assert.deepEqual(Buffer.from(await (await got(project)).arrayBuffer()), rug);
  const other = (await post("", { operationId: "q", name: "Other" })).body.id; assert.equal((await got(other)).status, 404, "another project does not have it");
  assert.equal((await f.get("/api/map-projects/" + project + "/assets/" + digest.slice(7), as(player))).status, 403);
  const make = (project, operationId, grid) => post("/" + project + "/boards", { operationId, name: "Plan", background: { digest }, grid }), g = { squareSizePx: 30, offsetXPx: 6, offsetYPx: 10 };
  assert.equal((await make(other, "b", g)).body.error.code, "NO_PICTURE"); assert.equal((await make(project, "x", { ...g, widthPx: 5 })).body.error.code, "BAD_GRID"); assert.equal((await make(project, "y", { ...g, squareSizePx: 900 })).status, 422);
  const board = (await make(project, "b", g)).body.id, draft = async () => (await f.get("/api/map-projects/" + project + "/boards/" + board + "/draft", as(dm))).json();
  const { scene } = await draft(); assert.deepEqual([scene.grid.columns, scene.grid.rows, scene.background.digest], [6, 9, digest]);
  const edit = (operationId, expectedRevision, commands) => post("/" + project + "/commands", { operationId, expectedRevision, boardId: board, commands });
  assert.equal((await edit("c1", 0, Core.placeProp(scene, kit, { id: "dragon" }, [T, T], 0))).body.error.code, "NO_SUCH_ART");
  assert.equal((await edit("c2", 0, [{ type: "changeRoom", set: { background: { digest: "sha256:" + "0".repeat(64) } } }])).body.error.code, "NO_PICTURE");
  assert.equal((await edit("c3", 0, Core.placeProp(scene, kit, asset("barrel"), [T, T], 0))).body.revision, 1);
  assert.equal((await edit("c4", 1, [{ type: "changeRoom", unset: ["background"] }])).body.error.code, "GRID_IN_USE");
  const check = async (h, b = { boardId: board }) => post("/" + project + "/validate", b, h);
  assert.equal((await check(as(player))).status, 403); assert.equal((await check(as(dm), { boardId: board, map: "x" })).status, 400); assert.equal((await check(as(dm), { boardId: "none" })).status, 404);
  assert.deepEqual((await check()).body, { playable: true, revision: 1, findings: [], uses: { walls: 0, doors: 0, windows: 0, lights: 0, bytes: (await check()).body.uses.bytes } });
  const wall = (id, x) => ({ type: "addEntity", entity: { id, kind: "wall", layerId: "structure", a: [0, 0], b: [x * T, 0] } });
  assert.equal((await edit("c5", 1, [wall("w1", 3), wall("w2", 2), { type: "changeRoom", set: { ambient: "dark" } }])).status, 200);
  const bad = (await check()).body; assert.deepEqual([bad.playable, bad.revision, bad.uses, bad.findings.map(x => [x.severity, x.code, x.ids])], [false, 2, null, [["error", "WALLS_OVERLAP", ["w1", "w2"]], ["warning", "NO_LIGHT", []]]]);
  const before = (await draft()).scene; await f.s.stop(); await f.s.start(); const back = await f.screen("dm", "Test DM");
  assert.deepEqual((await (await f.get("/api/map-projects/" + project + "/boards/" + board + "/draft", as(back))).json()).scene, before, "opened again, everything is where it was");
});
