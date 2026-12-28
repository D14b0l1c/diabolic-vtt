// Run from repository root: node --test app/tests/map-acceptance.test.js
// What has to hold before the map builder is switched on for everybody (docs/map-builder-release.md): spoiled campaign folders are
// refused whole, a server with the builder switched off plays on what was drawn, and a large drawing stays quick and says so in time.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const Pack = require("../engine/map-atlas-pack.js");
const Geometry = require("../engine/scene-geometry.js");
const SceneModel = global.SceneModel = require("../engine/scene-model.js");
global.SceneGeometry = Geometry; global.MapGrid = require("../engine/map-grid.js");
const SceneDraw = global.SceneDraw = require("../client/scene-draw.js"), Core = require("../client/map-builder-core.js");
const { apiFixture, until } = require("./api-test-kit.js");

const DATABASE = process.env.BUILDER_STORE === "1"; // the maps are in the database (map-draft-server.test.js)

const T = Geometry.TICKS, P = "/api/map-projects", B = "/api/v1/game/backups";
const PLAN = fs.readFileSync(path.join(__dirname, "..", "client", "map-kits", "harbor-kit", "1.0.0", "rug.png")), sum = b => "sha256:" + crypto.createHash("sha256").update(b).digest("hex"); // 192 x 288
const layers = [{ id: "ground", order: 0 }, { id: "structure", order: 1 }];
const board = (n = 1, more = {}) => ({ schemaVersion: 1, boardId: "b", role: "tactical", grid: { columns: 120, rows: 120, feetPerSquare: 5, pixelsPerSquare: 60 }, frame: { datumId: "ground", originElevationFt: 0, axisSign: 1 }, ambient: "bright", packRefs: [{ id: "k", version: "1.0.0" }], layers,
  entities: Array.from({ length: n }, (_, i) => ({ id: "p" + i, kind: "prop", layerId: "ground", at: [(i % 119) * T + T / 2, (Math.floor(i / 119) % 119) * T + T / 2], asset: "k/barrel", turn: 0 })), ...more });
const project = (bytes = PLAN, more = {}) => ({ id: "map-1", name: "Harbor", boards: [{ id: "b", name: "Pier", scene: SceneModel.validateScene(board(3)) }], templates: [{ id: "t", name: "Barrels" }],
  pictures: [{ digest: sum(bytes), mime: "image/png", bytes: bytes.length, width: 192, height: 288, name: "Plan", license: { id: "own", redistribution: "allowed" }, read: () => bytes, ...more }] });

test("a campaign folder spoiled in any way is refused whole, at once, and touches nothing else", t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-abuse-")); t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const root = path.join(dir, "content", "atlas"), fresh = () => Pack.write(dir, [project()]), names = ["atlas.json", "boards/map-1-b.json", "templates/map-1.json", "pictures/" + sum(PLAN).slice(7) + ".png"];
  fresh(); assert.equal(Pack.read(dir).length, 1); const refused = (what, says = /./) => { const from = performance.now(); assert.throws(() => Pack.read(dir), says, what); assert.ok(performance.now() - from < 3000, what + " takes too long"); };
  for (const name of names) {
    const file = path.join(root, ...name.split("/")), whole = fs.readFileSync(file);
    for (const part of [0, .01, .3, .7, .9]) { fs.writeFileSync(file, whole.subarray(0, Math.floor(whole.length * part))); refused(name + " cut off at " + part); }
    if (name.endsWith(".json")) for (const [what, text] of [...(name.startsWith("templates") ? [] : [["deep", "[".repeat(200000) + "]".repeat(200000)]]), ["a number", "7"], ["nothing", "null"], ["a text", "\"x\""]]) { fs.writeFileSync(file, text); refused(name + " is " + what); }
    // sizes are looked at before a byte is read
    fs.writeFileSync(file, whole); fs.truncateSync(file, 26e6); refused(name + " of 26 MB", name.startsWith("pictures") || name.endsWith(".json") ? /at most/ : /./);
    fs.writeFileSync(file, whole); assert.equal(Pack.read(dir).length, 1);
  }
  const change = (name, to) => { fresh(); const f = path.join(root, ...name.split("/")), v = JSON.parse(fs.readFileSync(f, "utf8")); fs.writeFileSync(f, to(v) || JSON.stringify(v)); };
  for (const [what, to] of [["too many projects", a => { a.projects = Array.from({ length: 101 }, (_, i) => ({ ...a.projects[0], id: "m" + i })); }], ["a path for an id", a => { a.projects[0].boards[0].id = "../../state"; }], ["a path in a digest", a => { a.projects[0].pictures[0].digest = "sha256:../../../../state"; }],
    ["the prototype as an id", a => { a.projects[0].id = "__proto__"; }], ["the prototype as a kind of picture", a => { a.projects[0].pictures[0].mime = "constructor"; }], ["markup", a => { a.projects[0].boards[0].name = "<img src=x>"; }], ["the same picture twice", a => { a.projects[0].pictures.push(a.projects[0].pictures[0]); }]]) { change("atlas.json", to); refused(what); }
  for (const [what, to] of [["too many things", () => JSON.stringify(board(10001))], ["too large", s => { s.entities[0].id = "x".repeat(9e6); }], ["the same thing twice", s => { s.entities.push(s.entities[0]); }], ["a thing off the board", s => { s.entities[0].at = [1e9, 1e9]; }], ["no number", s => JSON.stringify(s).replace(/"at":\[\d+/, '"at":[1e999')],
    ["fields nobody knows", s => { s.entities[0].onclick = "x"; }], ["a script for a picture", s => { s.entities[0].asset = "javascript:x"; }], ["a prototype of its own", s => JSON.stringify(s).replace('"boardId"', '"__proto__":{"admin":true},"boardId"')], ["a newer kind of drawing", s => { s.schemaVersion = 2; }]]) { change("boards/map-1-b.json", to); refused(what); }
  assert.equal({}.admin, undefined); assert.deepEqual(fs.readdirSync(dir), ["content"]);
});

test("a picture that is not what it is said to be, or a broken template, is not taken into a game", { timeout: 60000 }, async t => {
  for (const [bytes, more, good, templates] of [[PLAN, {}, true], [Buffer.from("<script>alert(1)</script>"), {}, false], [PLAN, { width: 100 }, false], [PLAN, { mime: "image/webp" }, false], [PLAN.subarray(0, 60), {}, false], [PLAN, {}, false, "[".repeat(200000) + "]".repeat(200000)]]) {
    const f = await apiFixture(t, { env: { MAP_BUILDER: "1" }, setup: content => { Pack.write(content, [{ ...project(bytes, more), templates: templates ? [{}] : [] }]); if (templates) fs.writeFileSync(path.join(content, "content", "atlas", "templates", "map-1.json"), templates); } }), dm = await f.screen("dm", "Test DM"), list = await (await f.get(P, { "x-connection": dm.id })).json();
    assert.equal(list.projects.length, good ? 1 : 0, JSON.stringify([more, list.warning])); assert.equal(!!list.warning, !good); await f.s.stop();
  }
});

test("with the builder switched off again the game plays on, is backed up and put back, and the drawings wait", { timeout: 120000 }, async t => {
  const order = { on: "1" }, f = await apiFixture(t, { env: { get MAP_BUILDER() { return order.on; } } }); let dm = await f.screen("dm", "Test DM"), ada;
  const json = async r => ({ status: r.status, body: r.status === 204 ? {} : await r.json() }), as = s => ({ "x-connection": s.id, "x-role": s === dm ? "dm" : "player", "x-name": s.name, "content-type": "application/json" });
  const call = async (p, b, s = dm) => json(b === undefined ? await f.get(p, as(s)) : await f.post(p, b, as(s))), good = async (...a) => { const r = await call(...a); assert.ok(r.status < 300, a[0] + " " + JSON.stringify(r.body)); return r.body; };
  const base = P + "/" + (await good(P, { operationId: "p", name: "Coast" })).id, ids = {}, urls = {}; await fetch(f.base + base + "/assets?name=Plan", { method: "POST", body: PLAN, headers: { "x-connection": dm.id } });
  const put = async (name, operationId, revision) => { const r = await json(await fetch(f.base + base + "/publish?" + new URLSearchParams({ operationId, boardId: ids[name], expectedRevision: revision }), { method: "POST", body: PLAN, headers: { "x-connection": dm.id } })); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
  const wall = [{ id: "rail", kind: "wall", layerId: "structure", a: [3 * T, 0], b: [3 * T, 9 * T] }];
  for (const name of ["Pier", "Reef"]) { ids[name] = (await good(base + "/boards", { operationId: name, name, background: { digest: sum(PLAN) }, grid: { squareSizePx: 32, offsetXPx: 0, offsetYPx: 0 } })).id; await good(base + "/commands", { operationId: "c" + name, expectedRevision: 0, boardId: ids[name], commands: wall.map(entity => ({ type: "addEntity", entity })) }); urls[name] = (await put(name, "put-" + name, 1)).url; }
  await good(base + "/atlas", { operationId: "a", expectedRevision: 0, atlas: { schemaVersion: 1, places: [], regions: [], anchors: [{ id: "ladder", boardId: ids.Pier, name: "Ladder", at: [1, 4], size: [1, 1] }, { id: "water", boardId: ids.Reef, name: "Water", at: [1, 1], size: [1, 1] }],
    links: [{ id: "dive", from: "ladder", to: "water", name: "Dive", minutes: 5, party: "one" }, { id: "climb", from: "water", to: "ladder", name: "Climb", minutes: 5, party: "one" }], start: "ladder" } }); await good(base + "/atlas/publish", { operationId: "g", expectedRevision: 1 });
  const act = async a => call("/api/action", { ...a, connection: ada.id }, ada), saved = () => JSON.parse(fs.readFileSync(f.stateFile, "utf8")), token = () => fs.existsSync(f.stateFile) && saved().tokens.find(x => x.sheetId === "hero-ada");
  ada = await f.screen("player", "Ada"); await act({ type: "sheet", sheet: { id: "hero-ada", name: "Ada the Brave", owner: "Ada", hp: 10, hpMax: 10 } }); await act({ type: "playing", id: "hero-ada" }); await f.action({ type: "map", url: urls.Pier });
  const at = await until("a token", token); await f.action({ type: "move", id: at.id, x: 1.5 / 6, y: 4.5 / 9 }); await until("saved", () => token().y === 0.5);
  const travel = async (name, requestId) => { const way = await until(name, async () => ((await act({ type: "playerDoorMarkers" })).body.playerExits || { exits: [] }).exits.find(x => x.name === name && x.travel)); return (await act({ type: "atlasTravel", heroId: "hero-ada", id: way.travel.id, requestId })).body; };
  const kept = await good(B, {}); assert.deepEqual(kept.parts, ["drawings", "region-maps"]);
  const store = path.join(f.data, "atlas"), print = () => DATABASE ? [] : fs.readdirSync(store, { recursive: true, withFileTypes: true }).filter(e => e.isFile()).map(e => path.join(e.parentPath || e.path, e.name)).sort().map(p => p + sum(fs.readFileSync(p)));
  const restart = async on => { await f.s.stop(); order.on = on; await f.s.start(); dm = await f.screen("dm", "Test DM"); ada = await f.screen("player", "Ada"); await act({ type: "playing", id: "hero-ada" }); };

  await restart(""); const drawings = print(); if (!DATABASE) assert.ok(drawings.length > 3);
  assert.equal((await call(P)).status, 404); assert.equal(dm.hello.game.mapBuilder, undefined); assert.equal(dm.hello.state.map, urls.Pier);
  assert.equal((await good("/api/map-configuration?map=" + encodeURIComponent(urls.Pier))).configuration.vision.walls.length, 1); assert.ok(Buffer.from(await (await f.get(urls.Pier, as(ada))).arrayBuffer()).equals(PLAN));
  await f.action({ type: "move", id: token().id, x: 1.5 / 6, y: 3.5 / 9 }); await f.action({ type: "move", id: token().id, x: 1.5 / 6, y: 4.5 / 9 });
  assert.deepEqual(await travel("Dive", "d1"), { went: "hero-ada" }); assert.equal(token().map, urls.Reef); assert.deepEqual(await travel("Climb", "d2"), { went: "hero-ada" });
  const plain = await good(B, {}); assert.deepEqual(plain.parts, ["region-maps"]); assert.equal((await call(B + "/" + kept.id + "/restore?drawings=yes", {})).body.error.code, "MAP_BUILDER_OFF");
  await good(B + "/" + kept.id + "/restore", {}); assert.equal(token().map, urls.Pier); await act({ type: "playing", id: "hero-ada" }); assert.deepEqual(await travel("Dive", "d3"), { went: "hero-ada" });
  assert.deepEqual(print(), drawings, "not a byte of the drawings changed");

  await restart("1"); const list = await good(P); assert.deepEqual([list.warning, list.projects.map(p => p.boards.length)], [undefined, [2]]); assert.equal(token().map, urls.Reef);
  await good(base + "/commands", { operationId: "more", expectedRevision: 1, boardId: ids.Pier, commands: [{ type: "addEntity", entity: { id: "w2", kind: "wall", layerId: "structure", a: [0, 6 * T], b: [2 * T, 6 * T] } }] }); assert.equal((await put("Pier", "v2", 2)).version, 2);
  assert.equal((await good("/api/map-configuration?map=" + encodeURIComponent(urls.Pier))).configuration.vision.walls.length, 1, "the room in play is the one it was");
});

test("a large drawing: only what is in sight is painted, and what is under the pointer is found at once", () => {
  const scene = SceneModel.validateScene(board(10000)); let images = 0; const ctx = new Proxy({}, { get: (o, k) => k in o ? o[k] : (...a) => { if (k === "drawImage") images++; return k === "createPattern" || k === "createRadialGradient" ? { addColorStop() {}, setTransform() {} } : undefined; }, set: (o, k, v) => { o[k] = v; return true; } });
  const art = () => ({ ready: true, image: { width: 60, height: 60 }, squares: [1, 1], kind: "prop" }), count = window => { images = 0; SceneDraw.draw(ctx, scene, { square: 40, art, editing: true, window }); return images; };
  assert.equal(count(null), 10000); const some = count([400, 400, 1200, 800]); assert.ok(some >= 20 * 10 && some <= 24 * 14, some + " painted"); // 20 x 10 squares, and those at the edges
  assert.equal(count([-900, -900, -100, -100]), 0);
  const from = performance.now(); for (let i = 0; i < 50; i++) assert.equal(Core.thingAt(scene, [(i + .5) * T, 10.5 * T], () => [1, 1]).id, "p" + (1190 + i)); assert.ok(performance.now() - from < 1000);
  // a changed drawing is a new one: nothing old is remembered for it
  const next = SceneModel.validateScene({ ...scene, entities: scene.entities.slice(1) }); assert.equal(Core.thingAt(next, [T / 2, T / 2], () => [1, 1]), null); assert.equal(Core.thingAt(scene, [T / 2, T / 2], () => [1, 1]).id, "p0");
});

test("the DM is told before a drawing is full", { timeout: 60000 }, async t => {
  const f = await apiFixture(t, { env: { MAP_BUILDER: "1" } }), dm = await f.screen("dm", "Test DM"), call = async (p, b) => { const r = await f.post(P + p, b, { "x-connection": dm.id }), j = await r.json(); assert.ok(r.status < 300, JSON.stringify(j)); return j; };
  const p = "/" + (await call("", { operationId: "p", name: "Big" })).id, id = (await call(p + "/boards", { operationId: "b", name: "Big", grid: { columns: 120, rows: 120, feetPerSquare: 5, pixelsPerSquare: 60 } })).id, all = board(8000).entities.map(e => ({ type: "addEntity", entity: { ...e, asset: "harbor-kit/barrel" } }));
  let revision = (await call(p + "/commands", { operationId: "k", expectedRevision: 0, boardId: id, commands: [{ type: "setPacks", packRefs: [{ id: "harbor-kit", version: "1.0.0" }] }] })).revision; const codes = async () => (await call(p + "/validate", { boardId: id })).findings.map(x => x.code);
  const send = async commands => { for (let i = 0; i < commands.length; i += 2000) revision = (await call(p + "/commands", { operationId: "c" + revision, expectedRevision: revision, boardId: id, commands: commands.slice(i, i + 2000) })).revision; };
  await send(all.slice(0, 7999)); assert.ok(!(await codes()).includes("NEARLY_FULL")); await send(all.slice(7999)); assert.ok((await codes()).includes("NEARLY_FULL"));
});
