// Run from repository root: node --test app/tests/map-draft-database.test.js
// Map projects in the server's database (engine/map-draft-database.js) and the files that are brought over once (map-draft-carry.js): the
// same rules as on files, everything there again after a restart, and nothing left of a change that could not be saved.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const Beside = require("../storage/beside-files.js");
const Library = require("../storage/repositories/library.js");
const Assets = require("../storage/sqlite/assets.js");
const MapDrafts = require("../engine/map-drafts.js");
const Files = require("../engine/map-draft-files.js");
const Database = require("../engine/map-draft-database.js");
const { carry } = require("../engine/map-draft-carry.js");
const Geometry = require("../engine/scene-geometry.js");

const T = Geometry.TICKS, L = MapDrafts.LIBRARY, PICTURE = { bytes: Buffer.from("not looked at here"), mime: "image/png", width: 10, height: 10 };
const wall = (id, y) => ({ type: "addEntity", entity: { layerId: "structure", id, kind: "wall", a: [0, y * T], b: [3 * T, y * T] } }), GRID = { columns: 8, rows: 8, feetPerSquare: 5, pixelsPerSquare: 32 };
const folder = t => { const d = fs.mkdtempSync(path.join(os.tmpdir(), "dvtt-maps-")); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };
async function database(t, dir, { change = m => m, warn = () => {}, now } = {}) {
  const storage = await Beside.store(dir), library = Library.create(storage), pictures = Assets.create(dir); let drafts;
  const db = Database.create({ maps: change(library.maps), files: pictures, forget: () => drafts.forget(), warn, now }); drafts = MapDrafts.create({ store: db.store, warn });
  const close = async () => { await db.close(); await storage.close(); }; t.after(close);
  return { db, drafts, library, pictures, storage, close };
}
let n = 0; const op = () => "op-" + ++n;
const edit = (drafts, owner, id, boardId, expectedRevision, commands) => drafts.run(owner, id, { holder: "page:x", name: "" }, { operationId: op(), expectedRevision, boardId, commands });
function made(drafts, owner = L, name = "Harbor") {
  const { id } = drafts.createProject(owner, { operationId: op(), name }); drafts.addAsset(owner, id, PICTURE, { name: "Plan" });
  const { id: board } = drafts.createBoard(owner, id, { operationId: op(), name: "Shed", grid: GRID }); edit(drafts, owner, id, board, 0, [wall("w1", 2)]); return { id, board };
}
const things = (drafts, owner, id, board) => drafts.draft(owner, id, board, "page:x").scene.entities.map(e => e.id);

test("what is drawn is in the database when it is saved, and there again after a restart, with its undo", async t => {
  let ms = Date.now() + 60000; const now = () => new Date(ms++); // no two readings of this clock are the same
  const dir = folder(t); let d = await database(t, dir, { now }); await d.db.start();
  const { id, board } = made(d.drafts); await d.db.saved(); for (let i = 1; i <= 70; i++) edit(d.drafts, L, id, board, i, [wall("x" + i, i % 8)]);
  await d.db.saved(); const at = d.drafts.listed(L)[0].updatedAt; await d.close();
  d = await database(t, dir); await d.db.start(); assert.deepEqual(d.drafts.projects(L).map(p => [p.name, p.boards.length, p.assets.length]), [["Harbor", 1, 1]]); assert.equal(d.drafts.listed(L)[0].updatedAt, at);
  assert.throws(() => d.drafts.draft(L, id, board, "page:x"), { code: "NOT_HERE" }, "never guessed");
  const letGo = await d.db.hold([id, "map-none"]); assert.equal(things(d.drafts, L, id, board).length, 71); assert.deepEqual(d.drafts.asset(L, id, "sha256:" + crypto.createHash("sha256").update(PICTURE.bytes).digest("hex")).bytes, PICTURE.bytes);
  d.drafts.run(L, id, { holder: "page:x", name: "" }, { operationId: op(), expectedRevision: 71, boardId: board, commands: [{ type: "undo" }] }); assert.equal(things(d.drafts, L, id, board).length, 70);
  const copy = d.drafts.copyProject(L, id, { operationId: op(), name: "Twin" }, "main"); d.drafts.removeProject(L, id, { remove: true }); await d.db.saved(); letGo();
  assert.equal(await d.library.maps.read(id), null); assert.deepEqual((await d.library.maps.projects({ all: true })).map(p => [p.id, p.gameId]), [[copy.id, "main"]]);
});

test("a change that cannot be saved is gone, and the next one goes on from what is saved", async t => {
  let fail = false; const dir = folder(t), d = await database(t, dir, { change: maps => ({ ...maps, write: c => fail ? Promise.reject(Object.assign(new Error("no room"), { code: "STORAGE_FULL" })) : maps.write(c) }) }); await d.db.start();
  const { id, board } = made(d.drafts); await d.db.saved(); const letGo = await d.db.hold([id]);
  fail = true; edit(d.drafts, L, id, board, 1, [wall("lost", 3)]); d.drafts.rename(L, id, { name: "Lost" }); await assert.rejects(d.db.saved(), { code: "STORAGE_FULL" });
  assert.deepEqual([d.drafts.projects(L)[0].name, things(d.drafts, L, id, board)], ["Harbor", ["w1"]]);
  fail = false; edit(d.drafts, L, id, board, 1, [wall("kept", 3)]); await d.db.saved(); assert.deepEqual(things(d.drafts, L, id, board), ["w1", "kept"]);
  // what goes with a game that was not saved is not saved either
  d.db.after(Promise.resolve(false), () => 0); d.db.after(Promise.resolve(false), () => d.drafts.rename(L, id, { name: "With the game" })); await assert.rejects(d.db.saved(), { code: "GAME_NOT_SAVED" }); assert.equal(d.drafts.projects(L)[0].name, "Harbor");
  d.db.after(Promise.resolve(false), () => 0); d.db.after(Promise.resolve(true), () => d.drafts.rename(L, id, { name: "With the game" })); await d.db.saved(); letGo(); assert.equal((await d.library.maps.read(id)).name, "With the game");
});

test("the drawings kept as files come over once, whole, and the files stay as they are", async t => {
  const dir = folder(t), root = path.join(dir, "atlas"), files = MapDrafts.create({ store: Files.create({ root }) }), a = made(files, "main", "Of a game"), b = made(files);
  for (let i = 1; i < 70; i++) edit(files, L, b.id, b.board, i, [wall("x" + i, i % 8)]); files.removeProject("main", made(files, "main", "Gone").id, { remove: true });
  const line = path.join(root, a.id, "drafts", a.board, "0.jsonl"); fs.appendFileSync(line, "{\"half"); // cut off by a crash
  const all = () => fs.readdirSync(root, { recursive: true }).sort().filter(f => fs.statSync(path.join(root, f)).isFile()).map(f => [f, crypto.createHash("sha256").update(fs.readFileSync(path.join(root, f))).digest("hex")]), before = all();
  let d = await database(t, dir); const over = () => carry({ root, library: d.library, pictures: d.pictures, warn: m => assert.fail(m) });
  assert.equal(await over(), 2); assert.equal(await over(), 0); assert.deepEqual(all(), before); await d.db.start(); await d.db.hold([a.id, b.id]);
  assert.deepEqual([things(d.drafts, "main", a.id, a.board), things(d.drafts, L, b.id, b.board).length], [["w1"], 70]); assert.deepEqual(d.drafts.projects(L), files.projects(L));
  // deleted here it does not come back; drawn on in the files it comes in beside what is here
  d.drafts.removeProject(L, b.id, { remove: true }); d.drafts.rename("main", a.id, { name: "Changed here" }); await d.db.saved(); assert.equal(await over(), 0);
  files.rename("main", a.id, { name: "Changed there" }); assert.equal(await over(), 1); assert.equal(await over(), 0); await d.db.start();
  assert.deepEqual([d.drafts.projects("main").map(p => p.name).sort(), d.drafts.projects(L)], [["Changed here", "Changed there (from the files)"], []]);
});

test("a stop while the files come over leaves nothing half", async t => {
  const dir = folder(t), root = path.join(dir, "atlas"), files = MapDrafts.create({ store: Files.create({ root }) }), a = made(files), stop = {};
  for (let at = 1, more = true; more; at++) {
    const d = await database(t, dir); let calls = 0; const count = f => async (...x) => { if (++calls === at) throw stop; if (calls > at) throw stop; return f(...x); };
    const broken = { ...d.library, put: count(d.library.put), maps: { ...d.library.maps, write: count(d.library.maps.write) } };
    try { await carry({ root, library: broken, pictures: d.pictures, warn: () => {} }); more = calls >= at; } catch (e) { if (e !== stop) throw e; }
    assert.equal(await carry({ root, library: d.library, pictures: d.pictures, warn: m => assert.fail(m) }), more ? 1 : 0, "stopped at write " + at);
    await d.db.start(); await d.db.hold([a.id]); assert.deepEqual(d.drafts.projects(L), files.projects(L)); assert.deepEqual(things(d.drafts, L, a.id, a.board), ["w1"]);
    await d.close(); fs.rmSync(path.join(dir, "db"), { recursive: true, force: true });
  }
});
