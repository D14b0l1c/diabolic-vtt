"use strict";
// The builders' library in the database: things, what was added to a game, drawn maps, and the way from one database to another.
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const Beside = require("../../storage/beside-files.js");
const Library = require("../../storage/repositories/library.js");
const Assets = require("../../storage/sqlite/assets.js");
const Collections = require("../../storage/sqlite/collections.js");
const { importFiles } = require("../../storage/compat/import.js");
const { exportFiles, compareFolders } = require("../../storage/compat/export.js");
const { folder, installed, opened, refusal } = require("./storage-kit.js");

const imp = { kind: "monster", id: "ash-imp", name: "Ash Imp", data: { ac: 13, hp: 7, actions: [{ name: "Spark", text: "<b>1</b>" }] }, own: { notes: "Weak to frost" }, origin: { source: "Mine", license: "CC0" }, rev: 0 };
const when = r => { const { createdAt, updatedAt, ...rest } = r; assert.ok(Date.parse(createdAt) <= Date.parse(updatedAt)); return rest; };
async function library(t) { const { dir } = await installed(t), s = await opened(t, dir); return { dir, s, lib: Library.create(s) }; }

test("a thing is made, read, changed on the version that was read, and removed", async t => {
  const { lib, s } = await library(t), [made] = await lib.put([imp]);
  assert.deepEqual(when(made), { ...imp, rev: 1 });
  assert.deepEqual(await lib.get({ kind: "monster", id: "ash-imp" }), made);
  assert.equal(await lib.get({ kind: "item", id: "ash-imp" }), null, "an id is unique within its kind");
  const [next] = await lib.put([{ ...made, name: "Great Ash Imp", dmOnly: true, own: undefined, owner: "ann" }]);
  assert.deepEqual(when(next), { kind: "monster", id: "ash-imp", name: "Great Ash Imp", owner: "ann", dmOnly: true, data: imp.data, origin: imp.origin, rev: 2 });
  assert.equal(next.createdAt, made.createdAt);
  await assert.rejects(lib.put([made]), refusal("REVISION_CONFLICT"));
  await assert.rejects(lib.put([{ ...imp, rev: 0 }]), refusal("REVISION_CONFLICT"));
  await assert.rejects(lib.put([{ ...imp, id: "new-one" }, made]), refusal("REVISION_CONFLICT"));
  assert.equal(await lib.get({ kind: "monster", id: "new-one" }), null, "all of a list or none");
  await assert.rejects(lib.remove({ kind: "monster", id: "ash-imp", rev: 1 }), refusal("REVISION_CONFLICT"));
  assert.deepEqual([await lib.remove({ kind: "monster", id: "ash-imp", rev: 2 }), await lib.remove({ kind: "monster", id: "ash-imp", rev: 2 })], [true, false]);
  for (const bad of [{ id: "Ash Imp" }, { id: "a".repeat(65) }, { data: [] }, { data: { x: "y".repeat(524288) } }, { name: "" }, { origin: "mine" }, { rev: -1 }, { extra: 1 }])
    await assert.rejects(s.call("library.put", { records: [{ ...imp, ...bad }] }), refusal("INVALID_ARGUMENT"), JSON.stringify(bad).slice(0, 60));
});

test("a list has the kinds that are asked for, by name, and what a thing says only when it is wanted", async t => {
  const { lib } = await library(t);
  await lib.put([imp, { kind: "item", id: "lamp", name: "brass Lamp", data: {}, rev: 0 }, { kind: "spell", id: "gust", name: "Gust", data: {}, rev: 0 }]);
  const list = await lib.list({ kinds: ["monster", "item"] });
  assert.deepEqual(list.map(r => [r.kind, r.name, "data" in r, "own" in r]), [["monster", "Ash Imp", false, false], ["item", "brass Lamp", false, false]]);
  assert.deepEqual(list[0].origin, imp.origin);
  assert.deepEqual((await lib.list({ kinds: ["monster"], withData: true }))[0].own, imp.own);
  assert.deepEqual(await lib.list({ kinds: [] }), []);
});

test("something is added once under its name, waits for a game that is not open, and stays when the thing is gone", async t => {
  const { lib } = await library(t), [made] = await lib.put([imp]), one = { operationId: "op-1", kind: "monster", id: "ash-imp", name: "Ash Imp", target: { type: "game", id: "main" }, copy: made, waiting: true };
  assert.equal(await lib.added({ operationId: "op-1" }), null);
  const first = await lib.add(one);
  assert.deepEqual([first.copy, first.target, first.waiting], [made, one.target, true]);
  assert.deepEqual(await lib.add({ ...one, copy: { ...made, rev: 9 } }), first);
  await assert.rejects(lib.add({ ...one, target: { type: "game", id: "other" } }), refusal("REQUEST_REUSED"));
  await lib.add({ ...one, operationId: "op-2" }); await lib.add({ ...one, operationId: "op-3", target: { type: "campaign", id: "winter" }, waiting: false });
  await assert.rejects(lib.add({ ...one, operationId: "op-4", target: { type: "campaign", id: "winter" } }), refusal("CONSTRAINT"));
  await lib.remove({ kind: "monster", id: "ash-imp", rev: 1 });
  assert.deepEqual((await lib.waiting({ gameId: "main" })).map(a => a.operationId), ["op-1", "op-2"]);
  assert.deepEqual([await lib.arrived({ operationId: "op-1" }), await lib.arrived({ operationId: "op-1" })], [true, false]);
  assert.deepEqual((await lib.waiting({ gameId: "main" })).map(a => a.operationId), ["op-2"]);
  assert.ok((await lib.added({ operationId: "op-1" })).arrivedAt);
});

const PNG = Buffer.from("a picture"), DIGEST = "sha256:" + crypto.createHash("sha256").update(PNG).digest("hex");
function picture(dir) { const from = path.join(folder(), "p.png"); fs.writeFileSync(from, PNG); const a = Assets.create(dir); a.keep(from, { digest: DIGEST, bytes: PNG.length }); a.flush(); }
const drawn = [{ do: "project", id: "p1", name: "Cave", document: { rooms: ["b1"] }, rev: 0 }, { do: "draft", id: "p1", boardId: "b1", revision: 0, document: { walls: [] } }, { do: "edit", id: "p1", boardId: "b1", revision: 1, edit: { wall: 1 } },
  { do: "edit", id: "p1", boardId: "b1", revision: 2, edit: { wall: 2 } }, { do: "asset", id: "p1", digest: DIGEST, bytes: PNG.length, mime: "image/png", width: 2, height: 2 }, { do: "release", id: "p1", releaseId: "r1", document: { done: true } }];

test("a drawn map: strokes on a drawing, the newest drawings kept with the strokes they need, finished maps that do not change", async t => {
  const { lib: { maps }, dir, s } = await library(t);
  picture(dir);
  assert.deepEqual(await maps.write(drawn), { p1: 1 });
  let p = await maps.read("p1");
  assert.deepEqual([p.name, p.gameId, p.rev, p.document, p.drafts.map(d => d.revision), p.edits.map(e => [e.revision, e.edit]), p.releases.map(r => r.releaseId), p.assets.map(a => a.digest)], ["Cave", null, 1, { rooms: ["b1"] }, [0], [[1, { wall: 1 }], [2, { wall: 2 }]], ["r1"], [DIGEST]]);
  await assert.rejects(maps.write([{ do: "project", id: "p1", name: "Lost", document: {}, rev: 1 }, { do: "edit", id: "p1", boardId: "b1", revision: 2, edit: {} }]), refusal("REVISION_CONFLICT"));
  assert.equal((await maps.read("p1")).name, "Cave", "all of a list or none");
  await maps.write([{ do: "draft", id: "p1", boardId: "b1", revision: 2, document: { walls: [1, 2] } }]);
  assert.deepEqual((await maps.read("p1")).edits.map(e => e.revision), [1, 2], "the older drawing still needs them");
  await maps.write([{ do: "edit", id: "p1", boardId: "b1", revision: 3, edit: {} }, { do: "draft", id: "p1", boardId: "b1", revision: 3, document: {} }]);
  p = await maps.read("p1");
  assert.deepEqual([p.drafts.map(d => d.revision), p.edits.map(e => e.revision)], [[2, 3], [3]]);
  await assert.rejects(maps.write([{ do: "release", id: "p1", releaseId: "r1", document: {} }]), refusal("CONSTRAINT"));
  assert.deepEqual(await maps.release("p1", "r1"), { done: true });
  await maps.write([{ do: "project", id: "p2", gameId: "main", name: "Attic", document: { attic: 1 }, rev: 0 }, { ...drawn[4], id: "p2" }]);
  assert.deepEqual((await maps.projects({ gameId: "main", documents: true })).map(x => x.document), [{ attic: 1 }], "and a picture may be in two projects");
  assert.deepEqual([(await maps.projects()).map(x => x.id), (await maps.projects({ gameId: "main" })).map(x => x.id), (await maps.projects({ all: true })).map(x => x.id)], [["p1"], ["p2"], ["p2", "p1"]]);
  await maps.write([{ do: "removeBoard", id: "p1", boardId: "b1" }]);
  assert.deepEqual([(await maps.read("p1")).drafts, (await maps.read("p1")).edits], [[], []]);
  await assert.rejects(maps.write([{ do: "removeProject", id: "p1", rev: 9 }]), refusal("REVISION_CONFLICT"));
  assert.deepEqual(await maps.write([{ do: "removeProject", id: "p1", rev: 1 }]), {});
  assert.equal(await maps.read("p1"), null);
  await assert.rejects(s.call("map.write", { changes: [{ do: "drop", id: "p1" }] }), refusal("INVALID_ARGUMENT"));
  assert.equal((await s.call("database.check")).ok, true);
});

test("games in files: opened once for all who use it, and the library goes along when the games move into the database, and back", async t => {
  const data = folder(), a = await Beside.store(data), b = await Beside.store(data), lib = Library.create(a);
  await lib.put([imp]); await lib.add({ operationId: "op-1", kind: "monster", id: "ash-imp", name: "Ash Imp", target: { type: "game", id: "main" }, copy: { a: 1 }, waiting: true });
  picture(data); await lib.maps.write(drawn);
  assert.equal((await Library.create(b).get({ kind: "monster", id: "ash-imp" })).name, "Ash Imp");
  await a.close(); await a.close();
  assert.equal(b.health().state, "open");
  await b.close();
  fs.writeFileSync(path.join(data, "state.json"), JSON.stringify({ tokens: [], sheets: [], chat: [] }));
  const to = path.join(folder(), "db"), back = path.join(folder(), "files");
  const report = await importFiles(data, to, { activate: true });
  assert.equal(report.status, "imported", JSON.stringify(report).slice(0, 500));
  const s = await opened(t, to), moved = Library.create(s);
  assert.deepEqual((await moved.get({ kind: "monster", id: "ash-imp" })).data, imp.data);
  assert.equal((await moved.waiting({ gameId: "main" })).length, 1);
  assert.deepEqual((await moved.maps.read("p1")).edits.length, 2);
  assert.ok(Assets.create(to).sound(DIGEST, PNG.length));
  await s.close();
  await exportFiles(to, back);
  assert.deepEqual(compareFolders(data, back).different.concat(compareFolders(data, back).missing), []);
  assert.deepEqual(Collections.look(back, []), Collections.look(data, []));
  const again = await Beside.store(back);
  assert.equal((await Library.create(again).list({ kinds: ["monster"] })).length, 1);
  const last = again.close(), next = Beside.store(back); await last; await (await next).close();
});
