// Run from repository root: node --test app/tests/map-draft-server.test.js
// A server that keeps its maps in the database (BUILDER_STORE=1, docs/map-library.md): the tests of the maps on files once more, and what
// only this has: the files come over at the first start, a server that is killed has lost nothing, and one whose database cannot be used.
"use strict";
process.env.BUILDER_STORE = "1"; // before the tests below look at it; every server they start has it too
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { apiFixture } = require("./api-test-kit.js");
const Beside = require("../storage/beside-files.js");
const Database = require("../engine/map-draft-database.js");
const MapDrafts = require("../engine/map-drafts.js");
for (const n of ["library", "archives", "backups"]) require("./map-" + n + ".test.js");

const T = require("../engine/scene-geometry.js").TICKS, B = "/api/builder/map", page = { "x-screen": "page-0001", "content-type": "application/json" }, GRID = { columns: 8, rows: 8, feetPerSquare: 5, pixelsPerSquare: 32 };
const wall = (id, y) => ({ type: "addEntity", entity: { layerId: "structure", id, kind: "wall", a: [0, y * T], b: [3 * T, y * T] } });
const kit = f => {
  const ask = async (method, p, body, headers = page) => { const r = await fetch(f.base + p, { method, headers, body: body && JSON.stringify(body) }), text = await r.text(); return { status: r.status, body: text && JSON.parse(text) }; };
  const ok = async (...a) => { const r = await ask(...a); assert.ok(r.status < 300, a.slice(0, 2).join(" ") + ": " + JSON.stringify(r.body)); return r.body; };
  const draw = (at, m, i) => ok("POST", at + "/" + m.id + "/commands", { operationId: "w" + i, expectedRevision: i, boardId: m.board, commands: [wall("w" + i, i % 8)] }, m.as);
  const map = async (at, name, as) => { const { id } = await ok("POST", at, { operationId: name.replace(" ", "-"), name }, as), m = { id, as, board: (await ok("POST", at + "/" + id + "/boards", { operationId: "b", name: "Shed", grid: GRID }, as)).id }; await draw(at, m, 0); return m; };
  const walls = async (at, m, as) => (await ok("GET", at + "/" + m.id + "/boards/" + m.board + "/draft", undefined, as)).scene.entities.length;
  return { ask, ok, draw, map, walls };
};

test("what was drawn on files is there after the switch, drawn on, and after the server was killed; the files are as they were", { timeout: 120000 }, async t => {
  const env = { MAP_BUILDER: "1", BUILDER_STORE: "" }, f = await apiFixture(t, { env }), k = kit(f), P = "/api/map-projects", as = async () => ({ "x-connection": (await f.screen("dm", "Ada")).id, "content-type": "application/json" });
  const mine = await k.map(B, "Harbor"), ofGame = await k.map(P, "Pier", await as()); await f.s.stop();
  const root = path.join(f.data, "atlas"), files = () => fs.readdirSync(root, { recursive: true }).sort().filter(n => fs.statSync(path.join(root, n)).isFile()).map(n => n + crypto.createHash("sha256").update(fs.readFileSync(path.join(root, n))).digest("hex")), before = files();
  assert.ok(before.length > 3); env.BUILDER_STORE = "1"; await f.s.start();
  assert.equal(await k.walls(B, mine), 1); ofGame.as = await as(); assert.equal(await k.walls(P, ofGame, ofGame.as), 1);
  for (let i = 1; i <= 5; i++) { await k.draw(B, mine, i); await k.draw(P, ofGame, i); }
  // many at the same time: each is answered when it is saved
  const many = await Promise.all(Array.from({ length: 8 }, (_, i) => k.map(B, "Map " + i)));
  f.s.child.kill("SIGKILL"); await f.s.stop(); await f.s.start(); assert.equal(await k.walls(B, mine), 6); assert.equal(await k.walls(P, ofGame, await as()), 6); for (const m of many) assert.equal(await k.walls(B, m), 1);
  assert.equal((await k.ok("GET", B)).things.length, 9); assert.deepEqual(files(), before);
  await f.s.stop(); env.BUILDER_STORE = ""; await f.s.start(); assert.equal(await k.walls(B, mine), 1, "without the switch the files are used, as they were left");
});

test("a database that cannot be used: no map is shown, nothing goes to the files, and the game is played and backed up", async t => {
  const env = { MAP_BUILDER: "1" }, f = await apiFixture(t, { env }), k = kit(f); await k.map(B, "Harbor"); await f.s.stop();
  const db = path.join(f.data, "db"), away = path.join(f.data, "db-away"); fs.renameSync(db, away); fs.writeFileSync(db, "not a folder"); await f.s.start();
  for (const a of [["GET", B], ["POST", B, { operationId: "x", name: "X" }]]) { const r = await k.ask(...a); assert.deepEqual([r.status, r.body.error.code], [503, "TRY_AGAIN"]); }
  assert.equal(fs.existsSync(path.join(f.data, "atlas")), false); await f.action({ type: "chat", text: "Still here" });
  const dm = await f.screen("dm", "Test DM"), r = await k.ask("POST", "/api/v1/game/backups", undefined, { "x-connection": dm.id }); assert.equal(r.status, 201); assert.match(r.body.warnings.join(), /drawings are not in this backup/);
  fs.rmSync(db); fs.renameSync(away, db); await new Promise(r => setTimeout(r, 3100)); assert.deepEqual((await k.ok("GET", B)).things.map(m => m.name), ["Harbor"], "without a restart");
});

test("an answer waits until its change is saved, and is a refusal when it was not", async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dvtt-maps-")); t.after(() => fs.rmSync(dir, { recursive: true, force: true })); let drafts, fail = false, go = null;
  const open = async () => { const s = await Beside.store(dir); return { ...s, call: async (op, a) => { if (/write/i.test(op) && fail) { await new Promise(r => { go = r; }); throw Object.assign(new Error("full"), { code: "STORAGE_FULL" }); } return s.call(op, a); } }; };
  const store = Database.serve({ dataDir: dir, root: path.join(dir, "atlas"), open, forget: () => drafts.forget(), warn: () => {} }); t.after(() => store.close()); drafts = MapDrafts.create({ store: store.store, warn: () => {} });
  assert.throws(() => drafts.projects(MapDrafts.LIBRARY), { code: "NOT_HERE" }); await store.ready();
  class Res { constructor() { this.told = []; } get headersSent() { return this.told.length > 0; } writeHead(s) { this.told.push(s); } end(b) { this.told.push(b); this.done?.(); } }
  const answered = status => { const res = new Res(), sent = new Promise(r => { res.done = r; }); store.answerAfter(res, e => { res.writeHead(507); res.end(e.code); }); return { res, sent, say: () => { res.writeHead(status); assert.equal(res.headersSent, true); res.end("said"); } }; };
  const make = name => drafts.createProject(MapDrafts.LIBRARY, { operationId: name, name });
  let a = answered(200); a.say(); assert.deepEqual(a.res.told, [200, "said"], "nothing to wait for");
  a = answered(201); make("One"); a.say(); assert.deepEqual(a.res.told, []); await a.sent; assert.deepEqual(a.res.told, [201, "said"]);
  fail = true; a = answered(201); make("Two"); a.say(); while (!go) await new Promise(r => setTimeout(r, 5)); assert.deepEqual(a.res.told, []); go(); await a.sent; assert.deepEqual(a.res.told, [507, "STORAGE_FULL"]);
  fail = false; assert.deepEqual(drafts.projects(MapDrafts.LIBRARY).map(p => p.name), ["One"]);
});
